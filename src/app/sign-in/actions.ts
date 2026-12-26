"use server";

import { redirect } from "next/navigation";
import { getHomeRouteForRole, normalizeEmail } from "@/lib/auth/session";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { UserRecord } from "@/types/database";

export interface SignInActionState {
  status: "idle" | "error" | "success";
  message?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}

async function isEmailApproved(email: string): Promise<{
  approved: boolean;
  errorMessage?: string;
}> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("check_approved_email", {
    p_email: email,
  });

  if (error) {
    return {
      approved: false,
      errorMessage:
        "Unable to verify your email right now. Please try again shortly.",
    };
  }

  return { approved: Boolean(data) };
}

export async function sendMagicLinkAction(
  _prevState: SignInActionState,
  formData: FormData
): Promise<SignInActionState> {
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return {
      status: "error",
      message:
        "Supabase is not configured yet. Add your Supabase keys to .env.local.",
    };
  }

  const rawEmail = String(formData.get("email") ?? "");
  const email = normalizeEmail(rawEmail);

  if (!EMAIL_REGEX.test(email)) {
    return {
      status: "error",
      message: "Enter a valid email address.",
    };
  }

  const { approved, errorMessage } = await isEmailApproved(email);
  if (errorMessage) {
    return { status: "error", message: errorMessage };
  }
  if (!approved) {
    return {
      status: "error",
      message:
        "This email is not on the approved HIGHFLIERS list. Contact your program host if you need access.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: `${getAppUrl()}/auth/callback`,
    },
  });

  if (error) {
    return {
      status: "error",
      message: error.message || "Could not send sign-in link.",
    };
  }

  return {
    status: "success",
    message: `Sign-in link sent to ${email}. Check your inbox to continue.`,
  };
}

export async function signInWithPasswordAction(
  _prevState: SignInActionState,
  formData: FormData
): Promise<SignInActionState> {
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return {
      status: "error",
      message:
        "Supabase is not configured yet. Add your Supabase keys to .env.local.",
    };
  }

  const rawEmail = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const email = normalizeEmail(rawEmail);

  if (!EMAIL_REGEX.test(email)) {
    return {
      status: "error",
      message: "Enter a valid email address.",
    };
  }
  if (!password) {
    return {
      status: "error",
      message: "Enter your password.",
    };
  }

  const { approved, errorMessage } = await isEmailApproved(email);
  if (errorMessage) {
    return { status: "error", message: errorMessage };
  }
  if (!approved) {
    return {
      status: "error",
      message:
        "This email is not on the approved HIGHFLIERS list. Contact your program host if you need access.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    return {
      status: "error",
      message: "Invalid email or password.",
    };
  }

  const { data: userRecord } = await supabase
    .from("users")
    .select("*")
    .eq("id", data.user.id)
    .maybeSingle<UserRecord>();

  if (!userRecord || !userRecord.is_active) {
    await supabase.auth.signOut();
    return {
      status: "error",
      message: "Your account is inactive or not approved for access.",
    };
  }

  redirect(getHomeRouteForRole(userRecord.role));
}

export async function signOutAction(): Promise<void> {
  const { isConfigured } = getSupabaseEnv();
  if (isConfigured) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/sign-in");
}
