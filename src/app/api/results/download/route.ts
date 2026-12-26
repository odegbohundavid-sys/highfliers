import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { SemesterResult, UserRecord } from "@/types/database";

export async function GET(request: NextRequest) {
  const resultId = request.nextUrl.searchParams.get("id")?.trim();
  if (!resultId) {
    return NextResponse.json({ error: "Missing result id" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [{ data: userRecord }, { data: result }] = await Promise.all([
    supabase
      .from("users")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle<Pick<UserRecord, "role" | "is_active">>(),
    supabase
      .from("semester_results")
      .select("id, user_id, result_file_path, result_file_name")
      .eq("id", resultId)
      .maybeSingle<
        Pick<
          SemesterResult,
          "id" | "user_id" | "result_file_path" | "result_file_name"
        >
      >(),
  ]);

  if (!userRecord || !userRecord.is_active) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!result || !result.result_file_path) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  if (userRecord.role !== "admin" && result.user_id !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data: signed, error } = await supabase.storage
    .from("semester-results")
    .createSignedUrl(result.result_file_path, 60, {
      download: result.result_file_name || true,
    });

  if (error || !signed?.signedUrl) {
    return NextResponse.json(
      { error: "Could not generate download link" },
      { status: 500 }
    );
  }

  return NextResponse.redirect(signed.signedUrl);
}
