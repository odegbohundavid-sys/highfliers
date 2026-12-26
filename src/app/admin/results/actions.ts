"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { sendDeduplicatedAlert } from "@/lib/notifications/dispatch";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type {
  RepeatedCoursePolicy,
  ResultVerificationStatus,
  UserRecord,
} from "@/types/database";

export interface AdminResultsState {
  status: "idle" | "error" | "success";
  message?: string;
}

const VALID_POLICIES = new Set<RepeatedCoursePolicy>([
  "latest_replaces",
  "all_attempts_count",
]);
const VALID_STATUSES = new Set<ResultVerificationStatus>([
  "pending",
  "verified",
  "needs_correction",
]);

export async function updateRepeatedCoursePolicyAction(
  _prevState: AdminResultsState,
  formData: FormData
): Promise<AdminResultsState> {
  const { user } = await requireAdmin();
  const policy = String(
    formData.get("repeated_course_policy") ?? "latest_replaces"
  ) as RepeatedCoursePolicy;

  if (!VALID_POLICIES.has(policy)) {
    return { status: "error", message: "Invalid repeated course policy." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("program_settings").upsert({
    id: 1,
    repeated_course_policy: policy,
    updated_by: user.id,
  });

  if (error) {
    return { status: "error", message: "Could not update policy." };
  }

  revalidatePath("/admin/results");
  revalidatePath("/results");
  return { status: "success", message: "Repeated/failed course policy updated." };
}

export async function verifySemesterResultAction(
  formData: FormData
): Promise<void> {
  const { user: adminUser } = await requireAdmin();

  const resultId = String(formData.get("result_id") ?? "").trim();
  const status = String(
    formData.get("verification_status") ?? ""
  ).trim() as ResultVerificationStatus;

  if (!resultId || !VALID_STATUSES.has(status)) return;

  const supabase = await createClient();
  await supabase
    .from("semester_results")
    .update({
      verification_status: status,
      verified_by: adminUser.id,
      verified_at: new Date().toISOString(),
    })
    .eq("id", resultId);

  revalidatePath("/admin/results");
  revalidatePath("/results");
}

export async function addResultCommentAction(
  _prevState: AdminResultsState,
  formData: FormData
): Promise<AdminResultsState> {
  const { user: adminUser } = await requireAdmin();

  const resultId = String(formData.get("semester_result_id") ?? "").trim();
  const participantUserId = String(formData.get("user_id") ?? "").trim();
  const semesterLabel = String(formData.get("semester_label") ?? "").trim();
  const comment = String(formData.get("comment") ?? "").trim();

  if (!resultId || !participantUserId || !comment) {
    return { status: "error", message: "Enter a comment." };
  }

  const supabase = await createClient();
  const { data: inserted, error } = await supabase
    .from("result_comments")
    .insert({
      semester_result_id: resultId,
      user_id: participantUserId,
      author_id: adminUser.id,
      comment,
    })
    .select("id")
    .maybeSingle<{ id: string }>();

  if (error || !inserted) {
    return { status: "error", message: "Could not add comment." };
  }

  // Notify participant about the new admin comment
  try {
    const adminClient = createAdminClient();
    const { data: targetUser } = await adminClient
      .from("users")
      .select("email")
      .eq("id", participantUserId)
      .maybeSingle<Pick<UserRecord, "email">>();

    await sendDeduplicatedAlert(adminClient, {
      userId: participantUserId,
      recipientEmail: targetUser?.email ?? null,
      title: `Result Review Comment${semesterLabel ? ` (${semesterLabel})` : ""}`,
      body: comment,
      type: "info",
      link: "/results",
      dedupeKey: `result-comment:${inserted.id}`,
    });
  } catch {
    // Non-blocking notification failure
  }

  revalidatePath("/admin/results");
  revalidatePath("/results");
  return { status: "success", message: "Comment added and participant notified." };
}

export async function editResultCommentAction(
  _prevState: AdminResultsState,
  formData: FormData
): Promise<AdminResultsState> {
  await requireAdmin();

  const commentId = String(formData.get("comment_id") ?? "").trim();
  const comment = String(formData.get("comment") ?? "").trim();

  if (!commentId || !comment) {
    return { status: "error", message: "Comment cannot be empty." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("result_comments")
    .update({ comment })
    .eq("id", commentId);

  if (error) {
    return { status: "error", message: "Could not update comment." };
  }

  revalidatePath("/admin/results");
  revalidatePath("/results");
  return { status: "success", message: "Comment updated." };
}

export async function deleteResultCommentAction(
  formData: FormData
): Promise<void> {
  await requireAdmin();

  const commentId = String(formData.get("comment_id") ?? "").trim();
  if (!commentId) return;

  const supabase = await createClient();
  await supabase.from("result_comments").delete().eq("id", commentId);

  revalidatePath("/admin/results");
  revalidatePath("/results");
}
