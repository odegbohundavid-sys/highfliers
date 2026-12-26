import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PortalNav } from "@/components/layout/portal-nav";
import { requireAuth } from "@/lib/auth/session";
import { DEFAULT_GRADE_SCALE } from "@/lib/gpa/calculator";
import { createClient } from "@/lib/supabase/server";
import type { Goal, ProgramSetting, StudyPlan } from "@/types/database";
import { PlannerClient } from "./planner-client";

export const metadata: Metadata = {
  title: "GPA & Course Planner",
};

async function PlannerContent() {
  const { user, profile } = await requireAuth();
  if (user.role === "participant" && !profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  const supabase = await createClient();
  const [{ data: activeGoal }, { data: activePlan }, { data: settings }] =
    await Promise.all([
      supabase
        .from("goals")
        .select("*")
        .eq("user_id", user.id)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle<Goal>(),
      supabase
        .from("study_plans")
        .select("planned_hours")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle<Pick<StudyPlan, "planned_hours">>(),
      supabase
        .from("program_settings")
        .select("grade_scale")
        .eq("id", 1)
        .maybeSingle<Pick<ProgramSetting, "grade_scale">>(),
    ]);

  const gradeScale =
    settings?.grade_scale && settings.grade_scale.length > 0
      ? settings.grade_scale
      : DEFAULT_GRADE_SCALE;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
          Semester GPA &amp; Course Planner
        </h1>
        <p className="mt-1 text-sm text-neutral-700">
          Plan your target GPA, split weekly study hours across courses, and
          compare actual vs expected GPA.
        </p>
      </div>

      <PortalNav />

      <PlannerClient
        userId={user.id}
        gradeScale={gradeScale}
        activeGoal={activeGoal ?? null}
        weeklyHoursBudget={
          activePlan?.planned_hours && activePlan.planned_hours > 0
            ? Number(activePlan.planned_hours)
            : 12
        }
      />
    </div>
  );
}

export default function PlannerPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <PlannerContent />
        </Suspense>
      </div>
    </section>
  );
}
