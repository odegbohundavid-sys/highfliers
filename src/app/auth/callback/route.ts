import { NextResponse, type NextRequest } from "next/server";
import { getHomeRouteForRole } from "@/lib/auth/session";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { UserRecord } from "@/types/database";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");

  const { isConfigured } = getSupabaseEnv();
  if (!isConfigured || !code) {
    return NextResponse.redirect(
      new URL("/sign-in?error=auth-failed", requestUrl.origin)
    );
  }

  const supabase = await createClient();
  const { error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(
      new URL("/sign-in?error=auth-failed", requestUrl.origin)
    );
  }

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return NextResponse.redirect(
      new URL("/sign-in?error=auth-failed", requestUrl.origin)
    );
  }

  const { data: userRecord } = await supabase
    .from("users")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle<UserRecord>();

  if (!userRecord || !userRecord.is_active) {
    await supabase.auth.signOut();
    return NextResponse.redirect(
      new URL("/sign-in?error=not-approved", requestUrl.origin)
    );
  }

  return NextResponse.redirect(
    new URL(getHomeRouteForRole(userRecord.role), requestUrl.origin)
  );
}
