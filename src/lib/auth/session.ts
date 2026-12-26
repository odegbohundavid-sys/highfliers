import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRecord } from "@/types/database";

export interface AuthContext {
  authUser: User;
  user: UserRecord;
  profile: Profile | null;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getHomeRouteForRole(role: UserRecord["role"]): string {
  return role === "admin" ? "/admin" : "/dashboard";
}

/**
 * Fetches the authenticated Supabase user, their `public.users` record (role & active flag),
 * and their `public.profiles` record. Returns null if unauthenticated or unconfigured.
 */
export async function getCurrentAuthContext(): Promise<AuthContext | null> {
  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return null;
  }

  const supabase = await createClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) {
    return null;
  }

  const [{ data: userRecord }, { data: profile }] = await Promise.all([
    supabase
      .from("users")
      .select("*")
      .eq("id", authUser.id)
      .maybeSingle<UserRecord>(),
    supabase
      .from("profiles")
      .select("*")
      .eq("user_id", authUser.id)
      .maybeSingle<Profile>(),
  ]);

  if (!userRecord || !userRecord.is_active) {
    return null;
  }

  return {
    authUser,
    user: userRecord,
    profile: profile ?? null,
  };
}

/**
 * Ensures the caller is an active authenticated user.
 * Enforces forced password change on the server unless `allowForcedPasswordChange` is true.
 */
export async function requireAuth(options?: {
  allowForcedPasswordChange?: boolean;
}): Promise<AuthContext> {
  const ctx = await getCurrentAuthContext();
  if (!ctx) {
    redirect("/sign-in");
  }

  if (ctx.user.must_change_password && !options?.allowForcedPasswordChange) {
    redirect("/change-password");
  }

  return ctx;
}

/**
 * Ensures the caller is an active admin; redirects non-admins to /dashboard.
 */
export async function requireAdmin(): Promise<AuthContext> {
  const ctx = await requireAuth();
  if (ctx.user.role !== "admin") {
    redirect("/dashboard");
  }
  return ctx;
}
