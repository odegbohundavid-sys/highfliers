"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { calculateSemesterSummary, DEFAULT_GRADE_SCALE } from "@/lib/gpa/calculator";
import { createClient } from "@/lib/supabase/server";
import type { CourseTarget, ProgramSetting, StudyDaySlot } from "@/types/database";

export interface OnboardingActionState {
  status: "idle" | "error" | "success";
  message?: string;
  nextStep?: number;
}

const VALID_LEVELS = new Set([100, 200, 300, 400, 500, 600]);
const VALID_DAYS = new Set([
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
]);

async function getAuthedClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/sign-in");
  }

  return { supabase, userId: user.id };
}

async function advanceOnboardingStep(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  targetStep: number
) {
  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_step")
    .eq("user_id", userId)
    .maybeSingle<{ onboarding_step: number }>();

  const nextStep = Math.max(profile?.onboarding_step ?? 1, targetStep);
  const { error } = await supabase
    .from("profiles")
    .update({ onboarding_step: Math.min(nextStep, 7) })
    .eq("user_id", userId);

  return error;
}

export async function completeStep1Action(): Promise<OnboardingActionState> {
  const { supabase, userId } = await getAuthedClient();
  const error = await advanceOnboardingStep(supabase, userId, 2);

  if (error) {
    return { status: "error", message: "Could not save progress. Try again." };
  }

  revalidatePath("/onboarding");
  return { status: "success", nextStep: 2 };
}

export async function completeStep2Action(
  _prevState: OnboardingActionState,
  formData: FormData
): Promise<OnboardingActionState> {
  const acceptSeat = formData.get("accept_seat") === "on";
  const consentData = formData.get("consent_data") === "on";

  if (!acceptSeat || !consentData) {
    return {
      status: "error",
      message:
        "You must accept your seat and consent to data use to continue.",
    };
  }

  const { supabase, userId } = await getAuthedClient();
  const now = new Date().toISOString();

  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_step")
    .eq("user_id", userId)
    .maybeSingle<{ onboarding_step: number }>();

  const { error } = await supabase
    .from("profiles")
    .update({
      seat_accepted_at: now,
      data_consent_at: now,
      onboarding_step: Math.max(profile?.onboarding_step ?? 1, 3),
    })
    .eq("user_id", userId);

  if (error) {
    return { status: "error", message: "Could not save consent. Try again." };
  }

  revalidatePath("/onboarding");
  return { status: "success", nextStep: 3 };
}

export async function completeStep3Action(
  _prevState: OnboardingActionState,
  formData: FormData
): Promise<OnboardingActionState> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phoneNumber = String(formData.get("phone_number") ?? "").trim();
  const faculty = String(formData.get("faculty") ?? "").trim();
  const department = String(formData.get("department") ?? "").trim();
  const level = Number(formData.get("level"));

  if (!fullName || !phoneNumber || !faculty || !department) {
    return {
      status: "error",
      message: "Please fill in your name, phone, faculty, and department.",
    };
  }
  if (!VALID_LEVELS.has(level)) {
    return {
      status: "error",
      message: "Select a valid academic level (100–600).",
    };
  }

  const { supabase, userId } = await getAuthedClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_step")
    .eq("user_id", userId)
    .maybeSingle<{ onboarding_step: number }>();

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      phone_number: phoneNumber,
      whatsapp_number: phoneNumber,
      faculty,
      department,
      level,
      onboarding_step: Math.max(profile?.onboarding_step ?? 1, 4),
    })
    .eq("user_id", userId);

  if (error) {
    return { status: "error", message: "Could not save profile. Try again." };
  }

  revalidatePath("/onboarding");
  return { status: "success", nextStep: 4 };
}

export async function completeStep4Action(
  _prevState: OnboardingActionState,
  formData: FormData
): Promise<OnboardingActionState> {
  const targetGpaRaw = String(formData.get("target_gpa") ?? "").trim();
  const currentCgpaRaw = String(formData.get("current_cgpa") ?? "").trim();
  const completedUnitsRaw = String(formData.get("completed_units") ?? "").trim();
  const registrationFormPath =
    String(formData.get("registration_form_path") ?? "").trim() || null;
  const targetGpa = Number(targetGpaRaw);
  const signedName = String(formData.get("contract_signed_name") ?? "").trim();
  const contractConfirmed = formData.get("contract_confirmed") === "on";
  const coursesRaw = String(formData.get("courses_json") ?? "[]");

  if (
    !targetGpaRaw ||
    Number.isNaN(targetGpa) ||
    targetGpa < 0 ||
    targetGpa > 5
  ) {
    return {
      status: "error",
      message: "Enter a valid target semester GPA between 0.00 and 5.00.",
    };
  }

  const currentCgpa = currentCgpaRaw !== "" ? Number(currentCgpaRaw) : null;
  if (
    currentCgpa !== null &&
    (Number.isNaN(currentCgpa) || currentCgpa < 0 || currentCgpa > 5)
  ) {
    return {
      status: "error",
      message: "Current CGPA must be between 0.00 and 5.00.",
    };
  }

  const completedUnits =
    completedUnitsRaw !== "" ? Number(completedUnitsRaw) : null;
  if (
    completedUnits !== null &&
    (Number.isNaN(completedUnits) || completedUnits < 0)
  ) {
    return {
      status: "error",
      message: "Completed units must be 0 or greater.",
    };
  }

  let courses: CourseTarget[] = [];
  try {
    const parsed = JSON.parse(coursesRaw);
    if (Array.isArray(parsed)) {
      courses = parsed
        .map((item) => ({
          code: String(item?.code ?? "").trim().toUpperCase(),
          title: String(item?.title ?? "").trim(),
          units: Number(item?.units) || 0,
          target_grade: String(item?.target_grade ?? "").trim().toUpperCase(),
          is_repeated: Boolean(item?.is_repeated),
          allocated_weekly_hours: Number(item?.allocated_weekly_hours) || 0,
        }))
        .filter((c) => c.code.length > 0 && c.units > 0 && c.target_grade.length > 0);
    }
  } catch {
    return { status: "error", message: "Invalid courses list." };
  }

  if (courses.length === 0) {
    return {
      status: "error",
      message: "Add at least one course with code, units, and target grade.",
    };
  }

  if (!signedName || !contractConfirmed) {
    return {
      status: "error",
      message:
        "Please type your full name and check the box to sign your Semester Contract.",
    };
  }

  const { supabase, userId } = await getAuthedClient();
  const now = new Date().toISOString();

  const [{ data: settings }, { data: existingGoal }] = await Promise.all([
    supabase
      .from("program_settings")
      .select("grade_scale")
      .eq("id", 1)
      .maybeSingle<Pick<ProgramSetting, "grade_scale">>(),
    supabase
      .from("goals")
      .select("id")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{ id: string }>(),
  ]);

  const gradeScale =
    settings?.grade_scale && settings.grade_scale.length > 0
      ? settings.grade_scale
      : DEFAULT_GRADE_SCALE;

  const summary = calculateSemesterSummary(courses, gradeScale, {
    targetGpa,
    currentCgpa,
    completedUnits,
  });

  const goalPayload = {
    user_id: userId,
    title: `Semester Contract — Target GPA ${targetGpa.toFixed(2)}`,
    description: `${courses.length} course(s) (${summary.totalUnits} units) signed by ${signedName}`,
    target_metric: `GPA ${targetGpa.toFixed(2)}`,
    target_gpa: Number(targetGpa.toFixed(2)),
    target_cgpa: summary.projectedCgpa ?? Number(targetGpa.toFixed(2)),
    current_cgpa: currentCgpa !== null ? Number(currentCgpa.toFixed(2)) : null,
    completed_units: completedUnits,
    registration_form_path: registrationFormPath,
    courses,
    contract_signed_name: signedName,
    contract_signed_at: now,
    status: "active" as const,
  };

  const goalResult = existingGoal
    ? await supabase
        .from("goals")
        .update(goalPayload)
        .eq("id", existingGoal.id)
    : await supabase.from("goals").insert(goalPayload);

  if (goalResult.error) {
    return {
      status: "error",
      message: "Could not save your Semester Contract. Try again.",
    };
  }

  const stepError = await advanceOnboardingStep(supabase, userId, 5);
  if (stepError) {
    return { status: "error", message: "Could not advance step. Try again." };
  }

  revalidatePath("/onboarding");
  return { status: "success", nextStep: 5 };
}

function calculateSlotHours(slot: StudyDaySlot): number {
  if (!slot.enabled) return 0;
  const [sh, sm] = slot.start_time.split(":").map(Number);
  const [eh, em] = slot.end_time.split(":").map(Number);
  if (
    Number.isNaN(sh) ||
    Number.isNaN(sm) ||
    Number.isNaN(eh) ||
    Number.isNaN(em)
  ) {
    return -1;
  }
  const startMinutes = sh * 60 + sm;
  const endMinutes = eh * 60 + em;
  if (endMinutes <= startMinutes) return -1;
  return (endMinutes - startMinutes) / 60;
}

export async function completeStep5Action(
  _prevState: OnboardingActionState,
  formData: FormData
): Promise<OnboardingActionState> {
  const scheduleRaw = String(formData.get("schedule_json") ?? "[]");

  let slots: StudyDaySlot[] = [];
  try {
    const parsed = JSON.parse(scheduleRaw);
    if (Array.isArray(parsed)) {
      slots = parsed.filter((s) => VALID_DAYS.has(String(s?.day)));
    }
  } catch {
    return { status: "error", message: "Invalid study schedule format." };
  }

  const enabledSlots = slots.filter((s) => s.enabled);
  if (enabledSlots.length === 0) {
    return {
      status: "error",
      message: "Select at least one study day and time.",
    };
  }

  let totalHours = 0;
  for (const slot of enabledSlots) {
    const hours = calculateSlotHours(slot);
    if (hours <= 0) {
      return {
        status: "error",
        message: `End time must be after start time for ${slot.day}.`,
      };
    }
    totalHours += hours;
  }

  const { supabase, userId } = await getAuthedClient();

  const { data: existingPlan } = await supabase
    .from("study_plans")
    .select("id")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ id: string }>();

  const planPayload = {
    user_id: userId,
    title: "Weekly Study Schedule",
    planned_hours: Number(totalHours.toFixed(2)),
    schedule: { days: slots },
    is_active: true,
  };

  const planResult = existingPlan
    ? await supabase
        .from("study_plans")
        .update(planPayload)
        .eq("id", existingPlan.id)
    : await supabase.from("study_plans").insert(planPayload);

  if (planResult.error) {
    return {
      status: "error",
      message: "Could not save your study schedule. Try again.",
    };
  }

  const stepError = await advanceOnboardingStep(supabase, userId, 6);
  if (stepError) {
    return { status: "error", message: "Could not advance step. Try again." };
  }

  revalidatePath("/onboarding");
  return { status: "success", nextStep: 6 };
}

export async function completeStep6Action(
  _prevState: OnboardingActionState,
  formData: FormData
): Promise<OnboardingActionState> {
  const notificationsEnabled =
    formData.get("notifications_enabled") === "true";
  const pwaAcknowledged = formData.get("pwa_acknowledged") === "on";

  if (!pwaAcknowledged) {
    return {
      status: "error",
      message:
        "Please confirm you have reviewed the Add to Home Screen instructions.",
    };
  }

  const { supabase, userId } = await getAuthedClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_step")
    .eq("user_id", userId)
    .maybeSingle<{ onboarding_step: number }>();

  const { error } = await supabase
    .from("profiles")
    .update({
      notifications_enabled: notificationsEnabled,
      pwa_installed_acknowledged: true,
      onboarding_step: Math.max(profile?.onboarding_step ?? 1, 7),
    })
    .eq("user_id", userId);

  if (error) {
    return {
      status: "error",
      message: "Could not save preferences. Try again.",
    };
  }

  revalidatePath("/onboarding");
  return { status: "success", nextStep: 7 };
}

export async function completeStep7Action(): Promise<OnboardingActionState> {
  const { supabase, userId } = await getAuthedClient();

  const { error } = await supabase
    .from("profiles")
    .update({
      whatsapp_joined_at: new Date().toISOString(),
      onboarding_completed: true,
      onboarding_step: 7,
    })
    .eq("user_id", userId);

  if (error) {
    return {
      status: "error",
      message: "Could not complete onboarding. Try again.",
    };
  }

  revalidatePath("/onboarding");
  revalidatePath("/dashboard");
  redirect("/dashboard");
}
