"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  RECOVERY_COOKIE_NAME,
  validateNewPassword,
} from "@/lib/auth/password";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface ResetPasswordState {
  status: "idle" | "error";
  message?: string;
}

export async function completePasswordResetAction(
  _prevState: ResetPasswordState,
  formData: FormData
): Promise<ResetPasswordState> {
  const newPassword = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");

  const validation = validateNewPassword(newPassword, confirmPassword);
  if (!validation.valid) {
    return { status: "error", message: validation.message };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const cookieStore = await cookies();
  const verifiedUserId = cookieStore.get(RECOVERY_COOKIE_NAME)?.value;

  if (!user || !verifiedUserId || verifiedUserId !== user.id) {
    return {
      status: "error",
      message:
        "Your recovery session is missing or expired. Request a new password reset link.",
    };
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

  // Clear forced-change flag on the server using service role
  const adminClient = createAdminClient();
  await adminClient
    .from("users")
    .update({ must_change_password: false })
    .eq("id", user.id);

  cookieStore.delete(RECOVERY_COOKIE_NAME);
  await supabase.auth.signOut();

  redirect("/sign-in?message=password-reset");
}
