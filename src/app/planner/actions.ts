"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/session";
import { calculateSemesterSummary, DEFAULT_GRADE_SCALE } from "@/lib/gpa/calculator";
import { createClient } from "@/lib/supabase/server";
import type { CourseTarget, ProgramSetting } from "@/types/database";

export interface PlannerSaveState {
  status: "idle" | "error" | "success";
  message?: string;
}

export async function saveSemesterPlannerAction(
  _prevState: PlannerSaveState,
  formData: FormData
): Promise<PlannerSaveState> {
  const { user } = await requireAuth();

  const targetGpaRaw = String(formData.get("target_gpa") ?? "").trim();
  const currentCgpaRaw = String(formData.get("current_cgpa") ?? "").trim();
  const completedUnitsRaw = String(formData.get("completed_units") ?? "").trim();
  const registrationFormPath =
    String(formData.get("registration_form_path") ?? "").trim() || null;
  const coursesRaw = String(formData.get("courses_json") ?? "[]");

  const targetGpa = Number(targetGpaRaw);
  if (!targetGpaRaw || Number.isNaN(targetGpa) || targetGpa < 0 || targetGpa > 5) {
    return {
      status: "error",
      message: "Enter a valid target GPA between 0.00 and 5.00.",
    };
  }

  const currentCgpa =
    currentCgpaRaw !== "" ? Number(currentCgpaRaw) : null;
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
          actual_grade: item?.actual_grade
            ? String(item.actual_grade).trim().toUpperCase()
            : null,
          is_repeated: Boolean(item?.is_repeated),
          allocated_weekly_hours:
            Number(item?.allocated_weekly_hours) || 0,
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

  const supabase = await createClient();
  const [{ data: settings }, { data: existingGoal }] = await Promise.all([
    supabase
      .from("program_settings")
      .select("grade_scale")
      .eq("id", 1)
      .maybeSingle<Pick<ProgramSetting, "grade_scale">>(),
    supabase
      .from("goals")
      .select("id")
      .eq("user_id", user.id)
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

  const payload = {
    user_id: user.id,
    title: `Semester Plan — Target GPA ${targetGpa.toFixed(2)}`,
    description: `${courses.length} courses (${summary.totalUnits} units) • Expected GPA ${summary.expectedGpa.toFixed(2)}`,
    target_metric: `GPA ${targetGpa.toFixed(2)}`,
    target_gpa: Number(targetGpa.toFixed(2)),
    target_cgpa: summary.projectedCgpa ?? Number(targetGpa.toFixed(2)),
    current_cgpa: currentCgpa !== null ? Number(currentCgpa.toFixed(2)) : null,
    completed_units: completedUnits,
    registration_form_path: registrationFormPath,
    courses,
    status: "active" as const,
  };

  const result = existingGoal
    ? await supabase
        .from("goals")
        .update(payload)
        .eq("id", existingGoal.id)
    : await supabase.from("goals").insert(payload);

  if (result.error) {
    return {
      status: "error",
      message: "Could not save your semester plan. Try again.",
    };
  }

  revalidatePath("/planner");
  revalidatePath("/dashboard");

  return {
    status: "success",
    message: "Semester course plan, GPA targets, and study split saved.",
  };
}
