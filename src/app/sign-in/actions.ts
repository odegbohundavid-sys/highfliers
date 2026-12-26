"use server";

import { redirect } from "next/navigation";
import { diagnoseSignInFailure } from "@/lib/auth/password";
import { getHomeRouteForRole, normalizeEmail } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { UserRecord } from "@/types/database";

export interface SignInActionState {
  status: "idle" | "error" | "success";
  message?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

async function diagnoseApprovedUserAuth(
  email: string,
  authErrorMessage?: string
): Promise<string> {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return diagnoseSignInFailure({
      authErrorMessage,
      authUserExists: true,
      emailConfirmed: true,
      userRecordActive: null,
    });
  }

  try {
    const adminClient = createAdminClient();
    const { data: userRow } = await adminClient
      .from("users")
      .select("id, is_active")
      .eq("email", email)
      .maybeSingle<Pick<UserRecord, "id" | "is_active">>();

    if (!userRow) {
      return diagnoseSignInFailure({
        authErrorMessage,
        authUserExists: false,
        emailConfirmed: false,
        userRecordActive: null,
      });
    }

    const { data: authData } = await adminClient.auth.admin.getUserById(
      userRow.id
    );
    const authUser = authData?.user ?? null;

    return diagnoseSignInFailure({
      authErrorMessage,
      authUserExists: Boolean(authUser),
      emailConfirmed: Boolean(authUser?.email_confirmed_at),
      userRecordActive: userRow.is_active,
    });
  } catch {
    return "Incorrect email or password. Try again or use Forgot password?.";
  }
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
    const diagnosed = await diagnoseApprovedUserAuth(email, error?.message);
    return {
      status: "error",
      message: diagnosed,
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
      message: "Your account is inactive or blocked. Contact an admin.",
    };
  }

  if (userRecord.must_change_password) {
    redirect("/change-password");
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
