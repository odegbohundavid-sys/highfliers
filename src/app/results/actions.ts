"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ResultCourseEntry, SemesterResult } from "@/types/database";

export interface ResultsActionState {
  status: "idle" | "error" | "success";
  message?: string;
}

const VALID_LEVELS = new Set([100, 200, 300, 400, 500, 600]);
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function saveProgrammeTargetAction(
  _prevState: ResultsActionState,
  formData: FormData
): Promise<ResultsActionState> {
  const { user } = await requireAuth();

  const totalUnitsRaw = String(formData.get("programme_total_units") ?? "").trim();
  const targetCgpaRaw = String(formData.get("target_cgpa") ?? "").trim();
  const school = String(formData.get("school") ?? "").trim();

  const totalUnits = Number(totalUnitsRaw);
  const targetCgpa = Number(targetCgpaRaw);

  if (!totalUnitsRaw || Number.isNaN(totalUnits) || totalUnits <= 0) {
    return {
      status: "error",
      message: "Enter total units in your programme (greater than 0).",
    };
  }
  if (
    !targetCgpaRaw ||
    Number.isNaN(targetCgpa) ||
    targetCgpa < 0 ||
    targetCgpa > 5
  ) {
    return {
      status: "error",
      message: "Target CGPA must be between 0.00 and 5.00.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      programme_total_units: Number(totalUnits.toFixed(2)),
      target_cgpa: Number(targetCgpa.toFixed(2)),
      school: school || null,
    })
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "Could not save programme targets.",
    };
  }

  revalidatePath("/results");
  return { status: "success", message: "Programme units and target CGPA saved." };
}

export async function saveSemesterResultAction(
  _prevState: ResultsActionState,
  formData: FormData
): Promise<ResultsActionState> {
  const { user } = await requireAuth();

  const semesterLabel = String(formData.get("semester_label") ?? "").trim();
  const level = Number(formData.get("level"));
  const coursesRaw = String(formData.get("courses_json") ?? "[]");
  const filePath = String(formData.get("result_file_path") ?? "").trim();
  const fileName = String(formData.get("result_file_name") ?? "").trim();
  const fileSizeRaw = String(formData.get("result_file_size_bytes") ?? "").trim();
  const matchesConfirmed = formData.get("matches_upload_confirmed") === "on";
  const consentConfirmed = formData.get("consent_confirmed") === "on";

  if (!semesterLabel) {
    return { status: "error", message: "Enter a semester label (e.g. 2024/2025 Harmattan)." };
  }
  if (!VALID_LEVELS.has(level)) {
    return { status: "error", message: "Select a valid level (100–600)." };
  }
  if (!filePath || !fileName) {
    return {
      status: "error",
      message: "Upload your semester result (PDF or image, max 10 MB).",
    };
  }

  // Ensure uploaded path belongs to this user
  if (!filePath.startsWith(`${user.id}/`)) {
    return { status: "error", message: "Invalid result file path." };
  }

  const fileSizeBytes = Number(fileSizeRaw);
  if (
    !Number.isFinite(fileSizeBytes) ||
    fileSizeBytes <= 0 ||
    fileSizeBytes > MAX_FILE_BYTES
  ) {
    return {
      status: "error",
      message: "Uploaded file must be between 1 byte and 10 MB.",
    };
  }

  if (!matchesConfirmed) {
    return {
      status: "error",
      message: "Confirm that your course entries match the uploaded result.",
    };
  }
  if (!consentConfirmed) {
    return {
      status: "error",
      message: "Confirm consent so admins can view and verify your result.",
    };
  }

  let courses: ResultCourseEntry[] = [];
  try {
    const parsed = JSON.parse(coursesRaw);
    if (Array.isArray(parsed)) {
      courses = parsed
        .map((c) => ({
          code: String(c?.code ?? "").trim().toUpperCase(),
          title: String(c?.title ?? "").trim(),
          units: Number(c?.units) || 0,
          grade: String(c?.grade ?? "").trim().toUpperCase(),
          is_repeated: Boolean(c?.is_repeated),
        }))
        .filter((c) => c.code.length > 0 && c.units > 0 && c.grade.length > 0);
    }
  } catch {
    return { status: "error", message: "Invalid courses list." };
  }

  if (courses.length === 0) {
    return {
      status: "error",
      message: "Add at least one course with code, units, and grade.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("semester_results").insert({
    user_id: user.id,
    semester_label: semesterLabel,
    level,
    courses,
    result_file_path: filePath,
    result_file_name: fileName,
    result_file_size_bytes: Math.round(fileSizeBytes),
    matches_upload_confirmed: true,
    consent_confirmed: true,
    verification_status: "pending",
  });

  if (error) {
    return {
      status: "error",
      message: "Could not save semester result. Please try again.",
    };
  }

  await supabase
    .from("profiles")
    .update({ results_consent_confirmed: true })
    .eq("user_id", user.id);

  revalidatePath("/results");
  revalidatePath("/admin/results");
  return {
    status: "success",
    message: `${semesterLabel} result saved and queued for admin verification.`,
  };
}

export async function deleteSemesterResultAction(
  formData: FormData
): Promise<void> {
  const { user } = await requireAuth();
  const resultId = String(formData.get("result_id") ?? "").trim();
  if (!resultId) return;

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("semester_results")
    .select("id, user_id, result_file_path")
    .eq("id", resultId)
    .eq("user_id", user.id)
    .maybeSingle<Pick<SemesterResult, "id" | "user_id" | "result_file_path">>();

  if (!existing) return;

  if (existing.result_file_path) {
    await supabase.storage
      .from("semester-results")
      .remove([existing.result_file_path]);
  }

  await supabase
    .from("semester_results")
    .delete()
    .eq("id", existing.id)
    .eq("user_id", user.id);

  revalidatePath("/results");
  revalidatePath("/admin/results");
}
