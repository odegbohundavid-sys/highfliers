"use server";

import { redirect } from "next/navigation";
import { validateNewPassword } from "@/lib/auth/password";
import { getHomeRouteForRole, requireAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface ChangePasswordState {
  status: "idle" | "error" | "success";
  message?: string;
}

export async function changePasswordAction(
  _prevState: ChangePasswordState,
  formData: FormData
): Promise<ChangePasswordState> {
  const { user, profile } = await requireAuth({
    allowForcedPasswordChange: true,
  });

  const currentPassword = String(formData.get("current_password") ?? "");
  const newPassword = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");

  const validation = validateNewPassword(newPassword, confirmPassword);
  if (!validation.valid) {
    return { status: "error", message: validation.message };
  }

  const supabase = await createClient();

  // Voluntary password changes require verifying the current password
  if (!user.must_change_password) {
    if (!currentPassword) {
      return {
        status: "error",
        message: "Enter your current password.",
      };
    }

    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });

    if (verifyError) {
      return {
        status: "error",
        message: "Current password is incorrect.",
      };
    }
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    return {
      status: "error",
      message: updateError.message || "Could not update password.",
    };
  }

  if (user.must_change_password) {
    const adminClient = createAdminClient();
    await adminClient
      .from("users")
      .update({ must_change_password: false })
      .eq("id", user.id);

    if (user.role === "participant" && !profile?.onboarding_completed) {
      redirect("/onboarding");
    }
    redirect(getHomeRouteForRole(user.role));
  }

  return {
    status: "success",
    message: "Your password has been updated.",
  };
}
