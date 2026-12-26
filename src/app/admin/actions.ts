"use server";

import { revalidatePath } from "next/cache";
import { generateTemporaryPassword } from "@/lib/auth/password";
import { normalizeEmail, requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { AttendanceStatus, GradeScaleEntry, UserRole } from "@/types/database";

export interface AdminSettingState {
  status: "idle" | "error" | "success";
  message?: string;
  tempPassword?: string;
}

export async function updateWhatsAppLinkAction(
  _prevState: AdminSettingState,
  formData: FormData
): Promise<AdminSettingState> {
  const { user } = await requireAdmin();
  const rawLink = String(formData.get("whatsapp_group_link") ?? "").trim();

  if (rawLink && !/^https:\/\/\S+$/i.test(rawLink)) {
    return {
      status: "error",
      message: "Enter a valid https:// WhatsApp group invite link.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("program_settings")
    .upsert({
      id: 1,
      whatsapp_group_link: rawLink || null,
      updated_by: user.id,
    });

  if (error) {
    return {
      status: "error",
      message: "Could not update WhatsApp group link.",
    };
  }

  revalidatePath("/admin");
  revalidatePath("/onboarding");

  return {
    status: "success",
    message: rawLink
      ? "WhatsApp group link saved. Only signed-in members can see it."
      : "WhatsApp group link cleared.",
  };
}

export async function createSessionAction(
  _prevState: AdminSettingState,
  formData: FormData
): Promise<AdminSettingState> {
  const { user } = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const weekRaw = String(formData.get("week_number") ?? "").trim();
  const scheduledLocal = String(formData.get("scheduled_at") ?? "").trim();
  const durationMinutes = Number(formData.get("duration_minutes") ?? 60);
  const meetingLink = String(formData.get("meeting_link") ?? "").trim();
  const hostName = String(formData.get("host_name") ?? "").trim();

  if (!title || !scheduledLocal) {
    return {
      status: "error",
      message: "Session title and date/time are required.",
    };
  }

  // Interpret admin datetime-local input in Africa/Lagos (+01:00)
  const scheduledDate = new Date(`${scheduledLocal}:00+01:00`);
  if (Number.isNaN(scheduledDate.getTime())) {
    return { status: "error", message: "Enter a valid date and time." };
  }

  const weekNumber = weekRaw ? Number(weekRaw) : null;
  if (
    weekNumber !== null &&
    (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 12)
  ) {
    return { status: "error", message: "Week number must be between 1 and 12." };
  }

  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    return { status: "error", message: "Duration must be greater than 0." };
  }

  if (meetingLink && !/^https:\/\/\S+$/i.test(meetingLink)) {
    return {
      status: "error",
      message: "Meeting link must start with https://",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("sessions").insert({
    title,
    description: description || null,
    week_number: weekNumber,
    scheduled_at: scheduledDate.toISOString(),
    duration_minutes: Math.round(durationMinutes),
    meeting_link: meetingLink || null,
    host_name: hostName || null,
    created_by: user.id,
  });

  if (error) {
    return { status: "error", message: "Could not create session." };
  }

  revalidatePath("/admin");
  revalidatePath("/sessions");
  revalidatePath("/dashboard");

  return { status: "success", message: `Session "${title}" created.` };
}

export async function createAnnouncementAction(
  _prevState: AdminSettingState,
  formData: FormData
): Promise<AdminSettingState> {
  const { user } = await requireAdmin();

  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const isPinned = formData.get("is_pinned") === "on";

  if (!title || !body) {
    return {
      status: "error",
      message: "Announcement title and message are required.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("announcements").insert({
    title,
    body,
    is_pinned: isPinned,
    created_by: user.id,
  });

  if (error) {
    return { status: "error", message: "Could not publish announcement." };
  }

  revalidatePath("/admin");
  revalidatePath("/announcements");
  revalidatePath("/dashboard");

  return { status: "success", message: `Announcement "${title}" published.` };
}

export async function updateGradeScaleAction(
  _prevState: AdminSettingState,
  formData: FormData
): Promise<AdminSettingState> {
  const { user } = await requireAdmin();
  const rawScale = String(formData.get("grade_scale_json") ?? "[]");

  let gradeScale: GradeScaleEntry[] = [];
  try {
    const parsed = JSON.parse(rawScale);
    if (Array.isArray(parsed)) {
      gradeScale = parsed
        .map((item) => ({
          grade: String(item?.grade ?? "").trim().toUpperCase(),
          points: Number(item?.points),
          min_score: Number(item?.min_score),
          max_score: Number(item?.max_score),
        }))
        .filter(
          (g) =>
            g.grade.length > 0 &&
            Number.isFinite(g.points) &&
            g.points >= 0 &&
            Number.isFinite(g.min_score) &&
            Number.isFinite(g.max_score)
        );
    }
  } catch {
    return { status: "error", message: "Invalid grade scale format." };
  }

  if (gradeScale.length === 0) {
    return {
      status: "error",
      message: "Provide at least one valid grade entry.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("program_settings").upsert({
    id: 1,
    grade_scale: gradeScale,
    updated_by: user.id,
  });

  if (error) {
    return { status: "error", message: "Could not update grade scale." };
  }

  revalidatePath("/admin");
  revalidatePath("/planner");
  revalidatePath("/onboarding");

  return {
    status: "success",
    message: "Grade points scale updated across the program.",
  };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function addApprovedEmailAction(
  _prevState: AdminSettingState,
  formData: FormData
): Promise<AdminSettingState> {
  const { user } = await requireAdmin();

  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const fullName = String(formData.get("full_name") ?? "").trim();
  const roleRaw = String(formData.get("role") ?? "participant");
  const role: UserRole = roleRaw === "admin" ? "admin" : "participant";

  if (!EMAIL_REGEX.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("approved_emails").upsert(
    {
      email,
      full_name: fullName || null,
      role,
      cohort: 1,
      is_active: true,
      added_by: user.id,
    },
    { onConflict: "email" }
  );

  if (error) {
    return { status: "error", message: "Could not add email to allowlist." };
  }

  const adminClient = createAdminClient();
  const { data: existingUser } = await adminClient
    .from("users")
    .select("id")
    .eq("email", email)
    .maybeSingle<{ id: string }>();

  if (existingUser) {
    revalidatePath("/admin");
    return {
      status: "success",
      message: `${email} updated on the approved list (login already exists).`,
    };
  }

  const tempPassword = generateTemporaryPassword(12);
  const { data: createdAuth, error: authError } =
    await adminClient.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
    });

  if (authError || !createdAuth.user) {
    return {
      status: "error",
      message:
        authError?.message ||
        "Approved email saved, but could not create auth login.",
    };
  }

  await adminClient
    .from("users")
    .update({ must_change_password: true, role, is_active: true })
    .eq("id", createdAuth.user.id);

  revalidatePath("/admin");
  return {
    status: "success",
    message: `Login created for ${email}. Share this one-time temporary password (forced change at first sign-in):`,
    tempPassword,
  };
}

export async function createLoginForApprovedEmailAction(
  _prevState: AdminSettingState,
  formData: FormData
): Promise<AdminSettingState> {
  await requireAdmin();

  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const roleRaw = String(formData.get("role") ?? "participant");
  const role: UserRole = roleRaw === "admin" ? "admin" : "participant";

  if (!EMAIL_REGEX.test(email)) {
    return { status: "error", message: "Invalid email address." };
  }

  const adminClient = createAdminClient();
  const { data: existingUser } = await adminClient
    .from("users")
    .select("id")
    .eq("email", email)
    .maybeSingle<{ id: string }>();

  if (existingUser) {
    return {
      status: "error",
      message: "A login account already exists for this email.",
    };
  }

  const tempPassword = generateTemporaryPassword(12);
  const { data: createdAuth, error: authError } =
    await adminClient.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
    });

  if (authError || !createdAuth.user) {
    return {
      status: "error",
      message: authError?.message || "Could not create login account.",
    };
  }

  await adminClient
    .from("users")
    .update({ must_change_password: true, role, is_active: true })
    .eq("id", createdAuth.user.id);

  revalidatePath("/admin");
  return {
    status: "success",
    message: `Login created for ${email}. Share this one-time temporary password:`,
    tempPassword,
  };
}

export async function resetUserPasswordAction(
  _prevState: AdminSettingState,
  formData: FormData
): Promise<AdminSettingState> {
  await requireAdmin();

  const targetUserId = String(formData.get("user_id") ?? "").trim();
  if (!targetUserId) {
    return { status: "error", message: "Missing user ID." };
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

  revalidatePath("/admin");
  revalidatePath(`/admin/participants/${targetUserId}`);

  return {
    status: "success",
    message: "Temporary password reset (shown once; forced change at next sign-in):",
    tempPassword,
  };
}

const VALID_ATTENDANCE = new Set<AttendanceStatus>([
  "present",
  "late",
  "excused",
  "absent",
]);

export async function markAttendanceAction(
  _prevState: AdminSettingState,
  formData: FormData
): Promise<AdminSettingState> {
  const { user } = await requireAdmin();

  const sessionId = String(formData.get("session_id") ?? "").trim();
  const participantId = String(formData.get("user_id") ?? "").trim();
  const statusRaw = String(formData.get("status") ?? "present") as AttendanceStatus;
  const notes = String(formData.get("notes") ?? "").trim();

  if (!sessionId || !participantId || !VALID_ATTENDANCE.has(statusRaw)) {
    return {
      status: "error",
      message: "Select a session, participant, and valid attendance status.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("attendance").upsert(
    {
      session_id: sessionId,
      user_id: participantId,
      status: statusRaw,
      notes: notes || null,
      marked_by: user.id,
      check_in_at:
        statusRaw === "present" || statusRaw === "late"
          ? new Date().toISOString()
          : null,
    },
    { onConflict: "session_id,user_id" }
  );

  if (error) {
    return { status: "error", message: "Could not save attendance record." };
  }

  revalidatePath("/admin");
  revalidatePath(`/admin/participants/${participantId}`);
  revalidatePath("/sessions");

  return { status: "success", message: `Attendance marked as ${statusRaw}.` };
}
