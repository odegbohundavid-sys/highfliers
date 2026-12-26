import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PortalNav } from "@/components/layout/portal-nav";
import { requireAuth } from "@/lib/auth/session";
import { getLagosDateISO } from "@/lib/date/lagos";
import { DEFAULT_GRADE_SCALE } from "@/lib/gpa/calculator";
import { createClient } from "@/lib/supabase/server";
import type {
  Goal,
  ProgramSetting,
  ResultComment,
  SemesterResult,
  StudyPlan,
} from "@/types/database";
import { ResultsClient } from "./results-client";

export const metadata: Metadata = {
  title: "Results & CGPA",
};

async function ResultsContent() {
  const { user, profile } = await requireAuth();
  if (user.role === "participant" && !profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  const supabase = await createClient();
  const [
    { data: settings },
    { data: semesters },
    { data: comments },
    { data: activeGoal },
    { data: activePlan },
  ] = await Promise.all([
    supabase
      .from("program_settings")
      .select("grade_scale, repeated_course_policy")
      .eq("id", 1)
      .maybeSingle<
        Pick<ProgramSetting, "grade_scale" | "repeated_course_policy">
      >(),
    supabase
      .from("semester_results")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .returns<SemesterResult[]>(),
    supabase
      .from("result_comments")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true })
      .returns<ResultComment[]>(),
    supabase
      .from("goals")
      .select("courses")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<Pick<Goal, "courses">>(),
    supabase
      .from("study_plans")
      .select("planned_hours")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<Pick<StudyPlan, "planned_hours">>(),
  ]);

  const gradeScale =
    settings?.grade_scale && settings.grade_scale.length > 0
      ? settings.grade_scale
      : DEFAULT_GRADE_SCALE;
  const repeatedPolicy = settings?.repeated_course_policy ?? "latest_replaces";

  const commentsByResultId: Record<string, ResultComment[]> = {};
  for (const c of comments ?? []) {
    if (!commentsByResultId[c.semester_result_id]) {
      commentsByResultId[c.semester_result_id] = [];
    }
    commentsByResultId[c.semester_result_id].push(c);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
          Results &amp; CGPA
        </h1>
        <p className="mt-1 text-sm text-neutral-700">
          Track semester GPAs, overall CGPA, needed GPA on remaining units, and
          your exam revision plan.
        </p>
      </div>

      <PortalNav />

      <ResultsClient
        userId={user.id}
        profile={profile}
        gradeScale={gradeScale}
        repeatedPolicy={repeatedPolicy}
        semesters={semesters ?? []}
        commentsByResultId={commentsByResultId}
        currentPlannedCourses={
          Array.isArray(activeGoal?.courses) ? activeGoal.courses : []
        }
        weeklyHoursBudget={
          activePlan?.planned_hours && activePlan.planned_hours > 0
            ? Number(activePlan.planned_hours)
            : 12
        }
        todayISO={getLagosDateISO()}
      />
    </div>
  );
}

export default function ResultsPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <ResultsContent />
        </Suspense>
      </div>
    </section>
  );
}
