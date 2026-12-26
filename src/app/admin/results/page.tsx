import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { DEFAULT_GRADE_SCALE } from "@/lib/gpa/calculator";
import { createClient } from "@/lib/supabase/server";
import type {
  Profile,
  ProgramSetting,
  ResultComment,
  SemesterResult,
  UserRecord,
} from "@/types/database";
import { ResultsAdminClient } from "./results-admin-client";

export const metadata: Metadata = {
  title: "Review Results & CGPA",
};

async function AdminResultsContent() {
  await requireAdmin();
  const supabase = await createClient();

  const [
    { data: settings },
    { data: users },
    { data: profiles },
    { data: results },
    { data: comments },
  ] = await Promise.all([
    supabase
      .from("program_settings")
      .select("grade_scale, repeated_course_policy")
      .eq("id", 1)
      .maybeSingle<
        Pick<ProgramSetting, "grade_scale" | "repeated_course_policy">
      >(),
    supabase.from("users").select("id, email").returns<Pick<UserRecord, "id" | "email">[]>(),
    supabase
      .from("profiles")
      .select("*")
      .order("full_name", { ascending: true })
      .returns<Profile[]>(),
    supabase
      .from("semester_results")
      .select("*")
      .order("created_at", { ascending: true })
      .returns<SemesterResult[]>(),
    supabase
      .from("result_comments")
      .select("*")
      .order("created_at", { ascending: true })
      .returns<ResultComment[]>(),
  ]);

  const emailById = new Map((users ?? []).map((u) => [u.id, u.email]));

  const resultsByUserId: Record<string, SemesterResult[]> = {};
  for (const r of results ?? []) {
    if (!resultsByUserId[r.user_id]) resultsByUserId[r.user_id] = [];
    resultsByUserId[r.user_id].push(r);
  }

  const commentsByResultId: Record<string, ResultComment[]> = {};
  for (const c of comments ?? []) {
    if (!commentsByResultId[c.semester_result_id]) {
      commentsByResultId[c.semester_result_id] = [];
    }
    commentsByResultId[c.semester_result_id].push(c);
  }

  const participants = (profiles ?? []).map((p) => ({
    userId: p.user_id,
    email: emailById.get(p.user_id) ?? "",
    profile: p,
  }));

  const gradeScale =
    settings?.grade_scale && settings.grade_scale.length > 0
      ? settings.grade_scale
      : DEFAULT_GRADE_SCALE;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin"
          className="text-xs font-semibold uppercase tracking-wider text-hf-blue hover:underline"
        >
          ← Back to Admin Dashboard
        </Link>
        <h1 className="mt-2 font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
          Results &amp; CGPA Review
        </h1>
      </div>

      <ResultsAdminClient
        gradeScale={gradeScale}
        initialPolicy={settings?.repeated_course_policy ?? "latest_replaces"}
        participants={participants}
        resultsByUserId={resultsByUserId}
        commentsByResultId={commentsByResultId}
      />
    </div>
  );
}

export default function AdminResultsPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <AdminResultsContent />
        </Suspense>
      </div>
    </section>
  );
}
