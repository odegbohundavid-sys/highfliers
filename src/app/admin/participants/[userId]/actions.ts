"use server";

import { revalidatePath } from "next/cache";
import { computeParticipantMissStatus } from "@/lib/admin/status";
import { generateTemporaryPassword } from "@/lib/auth/password";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Miss, MissType, StudyDaySlot } from "@/types/database";

export interface ParticipantAdminState {
  status: "idle" | "error" | "success";
  message?: string;
  tempPassword?: string;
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

async function syncParticipantMissStatus(
  supabase: Awaited<ReturnType<typeof createClient>>,
  targetUserId: string
) {
  const { data: misses } = await supabase
    .from("misses")
    .select("missed_date, resolved")
    .eq("user_id", targetUserId)
    .returns<Pick<Miss, "missed_date" | "resolved">[]>();

  const computed = computeParticipantMissStatus(misses ?? []);
  await supabase
    .from("profiles")
    .update({ status: computed.status })
    .eq("user_id", targetUserId);
}

function revalidateParticipantPaths(targetUserId: string) {
  revalidatePath("/admin");
  revalidatePath(`/admin/participants/${targetUserId}`);
  revalidatePath("/dashboard");
}

export async function updateParticipantProfileAction(
  _prevState: ParticipantAdminState,
  formData: FormData
): Promise<ParticipantAdminState> {
  await requireAdmin();

  const targetUserId = String(formData.get("target_user_id") ?? "").trim();
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phoneNumber = String(formData.get("phone_number") ?? "").trim();
  const faculty = String(formData.get("faculty") ?? "").trim();
  const department = String(formData.get("department") ?? "").trim();
  const levelRaw = String(formData.get("level") ?? "").trim();
  const level = levelRaw ? Number(levelRaw) : null;

  if (!targetUserId || !fullName) {
    return { status: "error", message: "Full name is required." };
  }
  if (level !== null && !VALID_LEVELS.has(level)) {
    return { status: "error", message: "Select a valid level (100–600)." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      phone_number: phoneNumber || null,
      whatsapp_number: phoneNumber || null,
      faculty: faculty || null,
      department: department || null,
      level,
    })
    .eq("user_id", targetUserId);

  if (error) {
    return { status: "error", message: "Could not update participant profile." };
  }

  revalidateParticipantPaths(targetUserId);
  return { status: "success", message: "Participant details updated." };
}

export async function updateParticipantTargetsAction(
  _prevState: ParticipantAdminState,
  formData: FormData
): Promise<ParticipantAdminState> {
  await requireAdmin();

  const targetUserId = String(formData.get("target_user_id") ?? "").trim();
  const targetGpaRaw = String(formData.get("target_gpa") ?? "").trim();
  const scheduleRaw = String(formData.get("schedule_json") ?? "[]");

  let slots: StudyDaySlot[] = [];
  try {
    const parsed = JSON.parse(scheduleRaw);
    if (Array.isArray(parsed)) {
      slots = parsed.filter((s) => VALID_DAYS.has(String(s?.day)));
    }
  } catch {
    return { status: "error", message: "Invalid study schedule." };
  }

  let totalHours = 0;
  for (const slot of slots) {
    if (!slot.enabled) continue;
    const [sh, sm] = slot.start_time.split(":").map(Number);
    const [eh, em] = slot.end_time.split(":").map(Number);
    const diff = eh * 60 + em - (sh * 60 + sm);
    if (Number.isNaN(diff) || diff <= 0) {
      return {
        status: "error",
        message: `End time must be after start time for ${slot.day}.`,
      };
    }
    totalHours += diff / 60;
  }

  const supabase = await createClient();

  if (targetGpaRaw !== "") {
    const targetGpa = Number(targetGpaRaw);
    if (Number.isNaN(targetGpa) || targetGpa < 0 || targetGpa > 5) {
      return {
        status: "error",
        message: "Target GPA must be between 0.00 and 5.00.",
      };
    }

    const { data: activeGoal } = await supabase
      .from("goals")
      .select("id")
      .eq("user_id", targetUserId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<{ id: string }>();

    if (activeGoal) {
      await supabase
        .from("goals")
        .update({
          target_gpa: Number(targetGpa.toFixed(2)),
          target_metric: `GPA ${targetGpa.toFixed(2)}`,
        })
        .eq("id", activeGoal.id);
    }
  }

  const { data: activePlan } = await supabase
    .from("study_plans")
    .select("id")
    .eq("user_id", targetUserId)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<{ id: string }>();

  const planPayload = {
    user_id: targetUserId,
    title: "Weekly Study Schedule",
    planned_hours: Number(totalHours.toFixed(2)),
    schedule: { days: slots },
    is_active: true,
  };

  const planRes = activePlan
    ? await supabase
        .from("study_plans")
        .update(planPayload)
        .eq("id", activePlan.id)
    : await supabase.from("study_plans").insert(planPayload);

  if (planRes.error) {
    return { status: "error", message: "Could not update study schedule." };
  }

  revalidateParticipantPaths(targetUserId);
  return {
    status: "success",
    message: `Study days (${totalHours.toFixed(1)}h/wk) and targets updated.`,
  };
}

export async function grantRestDayAction(
  _prevState: ParticipantAdminState,
  formData: FormData
): Promise<ParticipantAdminState> {
  await requireAdmin();

  const targetUserId = String(formData.get("target_user_id") ?? "").trim();
  const restDate = String(formData.get("rest_date") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  if (!targetUserId || !/^\d{4}-\d{2}-\d{2}$/.test(restDate)) {
    return { status: "error", message: "Select a valid rest date." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("rest_days").upsert(
    {
      user_id: targetUserId,
      rest_date: restDate,
      reason: reason || "Granted by admin",
    },
    { onConflict: "user_id,rest_date" }
  );

  if (error) {
    return { status: "error", message: "Could not grant rest day." };
  }

  // Resolve any miss on that date
  await supabase
    .from("misses")
    .update({ resolved: true, resolved_at: new Date().toISOString() })
    .eq("user_id", targetUserId)
    .eq("missed_date", restDate)
    .eq("resolved", false);

  await syncParticipantMissStatus(supabase, targetUserId);
  revalidateParticipantPaths(targetUserId);

  return { status: "success", message: `Rest day granted for ${restDate}.` };
}

export async function recordMissAction(
  _prevState: ParticipantAdminState,
  formData: FormData
): Promise<ParticipantAdminState> {
  const { user: adminUser } = await requireAdmin();

  const targetUserId = String(formData.get("target_user_id") ?? "").trim();
  const missedDate = String(formData.get("missed_date") ?? "").trim();
  const missType = String(formData.get("miss_type") ?? "study") as MissType;
  const reason = String(formData.get("reason") ?? "").trim();

  if (!targetUserId || !/^\d{4}-\d{2}-\d{2}$/.test(missedDate)) {
    return { status: "error", message: "Select a valid date." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("misses").insert({
    user_id: targetUserId,
    missed_date: missedDate,
    miss_type: missType,
    reason: reason || null,
    resolved: false,
    recorded_by: adminUser.id,
  });

  if (error) {
    return { status: "error", message: "Could not record miss." };
  }

  await syncParticipantMissStatus(supabase, targetUserId);
  revalidateParticipantPaths(targetUserId);

  return { status: "success", message: `Miss recorded for ${missedDate}.` };
}

export async function clearMissAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const missId = String(formData.get("miss_id") ?? "").trim();
  const targetUserId = String(formData.get("target_user_id") ?? "").trim();
  if (!missId || !targetUserId) return;

  const supabase = await createClient();
  await supabase
    .from("misses")
    .update({
      resolved: true,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", missId)
    .eq("user_id", targetUserId);

  await syncParticipantMissStatus(supabase, targetUserId);
  revalidateParticipantPaths(targetUserId);
}

export async function blockParticipantAction(formData: FormData): Promise<void> {
  await requireAdmin();

  const targetUserId = String(formData.get("target_user_id") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!targetUserId) return;

  const supabase = await createClient();
  await supabase
    .from("users")
    .update({ is_active: false })
    .eq("id", targetUserId);

  if (email) {
    await supabase
      .from("approved_emails")
      .update({ is_active: false })
      .eq("email", email);
  }

  revalidateParticipantPaths(targetUserId);
}

export async function restoreParticipantAction(
  formData: FormData
): Promise<void> {
  await requireAdmin();

  const targetUserId = String(formData.get("target_user_id") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!targetUserId) return;

  const supabase = await createClient();
  await supabase
    .from("users")
    .update({ is_active: true })
    .eq("id", targetUserId);

  if (email) {
    await supabase
      .from("approved_emails")
      .update({ is_active: true })
      .eq("email", email);
  }

  revalidateParticipantPaths(targetUserId);
}

export async function saveMentorFeedbackAction(
  _prevState: ParticipantAdminState,
  formData: FormData
): Promise<ParticipantAdminState> {
  const { user: adminUser } = await requireAdmin();

  const reviewId = String(formData.get("review_id") ?? "").trim();
  const targetUserId = String(formData.get("target_user_id") ?? "").trim();
  const feedback = String(formData.get("mentor_feedback") ?? "").trim();

  if (!reviewId || !targetUserId) {
    return { status: "error", message: "Missing review ID." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("reviews")
    .update({
      mentor_feedback: feedback || null,
      reviewer_id: adminUser.id,
    })
    .eq("id", reviewId)
    .eq("user_id", targetUserId);

  if (error) {
    return { status: "error", message: "Could not save mentor feedback." };
  }

  revalidateParticipantPaths(targetUserId);
  revalidatePath("/reviews");
  return { status: "success", message: "Mentor feedback saved." };
}

export async function resetParticipantPasswordAction(
  _prevState: ParticipantAdminState,
  formData: FormData
): Promise<ParticipantAdminState> {
  await requireAdmin();

  const targetUserId = String(formData.get("target_user_id") ?? "").trim();

  if (!targetUserId) {
    return { status: "error", message: "Missing participant ID." };
  }

  const tempPassword = generateTemporaryPassword(12);
  const adminClient = createAdminClient();
  const { error: authError } = await adminClient.auth.admin.updateUserById(
    targetUserId,
    {
      password: tempPassword,
      email_confirm: true,
    }
  );

  if (authError) {
    return {
      status: "error",
      message: authError.message || "Could not reset password.",
    };
  }

  await adminClient
    .from("users")
    .update({ must_change_password: true })
    .eq("id", targetUserId);

  revalidateParticipantPaths(targetUserId);
  return {
    status: "success",
    message:
      "Temporary password generated (shown once; participant will be forced to change it at next sign-in):",
    tempPassword,
  };
}
