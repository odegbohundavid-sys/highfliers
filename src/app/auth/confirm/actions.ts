"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RECOVERY_COOKIE_NAME } from "@/lib/auth/password";
import { createClient } from "@/lib/supabase/server";

export interface ConfirmRecoveryState {
  status: "idle" | "error";
  message?: string;
}

export async function confirmRecoveryAction(
  _prevState: ConfirmRecoveryState,
  formData: FormData
): Promise<ConfirmRecoveryState> {
  const tokenHash = String(formData.get("token_hash") ?? "").trim();
  const type = String(formData.get("type") ?? "").trim();

  if (!tokenHash || type !== "recovery") {
    return {
      status: "error",
      message:
        "This password reset link is invalid or incomplete. Please request a new reset link.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type: "recovery",
  });

  if (error || !data.user) {
    return {
      status: "error",
      message:
        "This password reset link has expired or has already been used. Please request a new one.",
    };
  }

  const cookieStore = await cookies();
  cookieStore.set(RECOVERY_COOKIE_NAME, data.user.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 15 * 60, // 15 minutes
  });

  redirect("/reset-password");
}
