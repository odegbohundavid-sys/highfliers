"use server";

import { revalidatePath } from "next/cache";
import { generateTemporaryPassword } from "@/lib/auth/password";
import { requireAdmin } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Application, ApplicationStatus } from "@/types/database";

export interface RegistrationAdminState {
  status: "idle" | "error" | "success";
  message?: string;
  tempPassword?: string;
}

const VALID_STATUSES = new Set<ApplicationStatus>([
  "pending",
  "shortlisted",
  "accepted",
  "rejected",
]);

function parseLagosLocalToISO(localVal: string): string | null {
  const trimmed = localVal.trim();
  if (!trimmed) return null;
  const parsed = new Date(`${trimmed}:00+01:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export async function updateRegistrationSettingsAction(
  _prevState: RegistrationAdminState,
  formData: FormData
): Promise<RegistrationAdminState> {
  const { user } = await requireAdmin();

  const cohort = Number(formData.get("registration_cohort"));
  const isOpen = formData.get("registration_is_open") === "on";
  const opensRaw = String(formData.get("registration_opens_at") ?? "");
  const closesRaw = String(formData.get("registration_closes_at") ?? "");

  if (!Number.isInteger(cohort) || cohort < 1) {
    return {
      status: "error",
      message: "Cohort number must be a positive integer.",
    };
  }

  const opensAt = parseLagosLocalToISO(opensRaw);
  const closesAt = parseLagosLocalToISO(closesRaw);

  if (opensRaw.trim() && !opensAt) {
    return { status: "error", message: "Invalid opening date/time." };
  }
  if (closesRaw.trim() && !closesAt) {
    return { status: "error", message: "Invalid closing date/time." };
  }
  if (opensAt && closesAt && new Date(closesAt) <= new Date(opensAt)) {
    return {
      status: "error",
      message: "Closing date/time must be after opening date/time.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("program_settings").upsert({
    id: 1,
    registration_cohort: cohort,
    registration_is_open: isOpen,
    registration_opens_at: opensAt,
    registration_closes_at: closesAt,
    updated_by: user.id,
  });

  if (error) {
    return {
      status: "error",
      message: "Could not update registration settings.",
    };
  }

  revalidatePath("/admin/registration");
  revalidatePath("/admin");
  revalidatePath("/register");
  revalidatePath("/");

  return {
    status: "success",
    message: `Cohort ${cohort} registration settings saved (${isOpen ? "Open" : "Closed"}).`,
  };
}

export async function updateApplicationStatusAction(
  formData: FormData
): Promise<void> {
  const { user } = await requireAdmin();

  const applicationId = String(formData.get("application_id") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim() as ApplicationStatus;

  if (!applicationId || !VALID_STATUSES.has(status)) {
    return;
  }

  const supabase = await createClient();
  await supabase
    .from("applications")
    .update({
      status,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", applicationId);

  revalidatePath("/admin/registration");
}

export async function acceptAndCreateLoginAction(
  _prevState: RegistrationAdminState,
  formData: FormData
): Promise<RegistrationAdminState> {
  const { user: adminUser } = await requireAdmin();

  const applicationId = String(formData.get("application_id") ?? "").trim();
  if (!applicationId) {
    return { status: "error", message: "Missing application ID." };
  }

  const adminClient = createAdminClient();
  const { data: app, error: fetchError } = await adminClient
    .from("applications")
    .select("*")
    .eq("id", applicationId)
    .maybeSingle<Application>();

  if (fetchError || !app) {
    return { status: "error", message: "Application not found." };
  }

  const { error: statusError } = await adminClient
    .from("applications")
    .update({
      status: "accepted",
      reviewed_by: adminUser.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", app.id);

  if (statusError) {
    return { status: "error", message: "Could not mark applicant accepted." };
  }

  const { error: allowError } = await adminClient
    .from("approved_emails")
    .upsert(
      {
        email: app.email,
        full_name: app.full_name,
        role: "participant",
        cohort: app.cohort,
        is_active: true,
        added_by: adminUser.id,
      },
      { onConflict: "email" }
    );

  if (allowError) {
    return {
      status: "error",
      message: "Accepted, but could not add to approved_emails.",
    };
  }

  const { data: existingUser } = await adminClient
    .from("users")
    .select("id")
    .eq("email", app.email)
    .maybeSingle<{ id: string }>();

  if (existingUser) {
    revalidatePath("/admin/registration");
    revalidatePath("/admin");
    return {
      status: "success",
      message: `${app.full_name} accepted for Cohort ${app.cohort} (login account already exists).`,
    };
  }

  const tempPassword = generateTemporaryPassword(12);
  const { data: createdAuth, error: authError } =
    await adminClient.auth.admin.createUser({
      email: app.email,
      password: tempPassword,
      email_confirm: true,
    });

  if (authError || !createdAuth.user) {
    return {
      status: "error",
      message:
        authError?.message ||
        "Added to approved_emails, but could not create auth login.",
    };
  }

  await adminClient
    .from("users")
    .update({
      must_change_password: true,
      role: "participant",
      is_active: true,
    })
    .eq("id", createdAuth.user.id);

  await adminClient
    .from("profiles")
    .update({
      full_name: app.full_name,
      phone_number: app.phone_whatsapp,
      whatsapp_number: app.phone_whatsapp,
      faculty: app.faculty,
      department: app.department,
      level: app.level,
      cohort: app.cohort,
    })
    .eq("user_id", createdAuth.user.id);

  revalidatePath("/admin/registration");
  revalidatePath("/admin");

  return {
    status: "success",
    message: `${app.full_name} accepted for Cohort ${app.cohort} and login created. One-time temporary password (forced change at first sign-in):`,
    tempPassword,
  };
}
