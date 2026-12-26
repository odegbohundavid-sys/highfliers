import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireAuth } from "@/lib/auth/session";
import { DEFAULT_GRADE_SCALE } from "@/lib/gpa/calculator";
import { createClient } from "@/lib/supabase/server";
import type { Goal, ProgramSetting, StudyPlan } from "@/types/database";
import { OnboardingWizard } from "./onboarding-wizard";

export const metadata: Metadata = {
  title: "Participant Onboarding",
  description: "Complete your HIGHFLIERS participant onboarding.",
};

async function OnboardingContent() {
  const { user, profile } = await requireAuth();

  if (profile?.onboarding_completed) {
    redirect("/dashboard");
  }

  const supabase = await createClient();

  const [{ data: activeGoal }, { data: activeStudyPlan }, { data: settings }] =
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
        .select("*")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle<StudyPlan>(),
      supabase
        .from("program_settings")
        .select("whatsapp_group_link, grade_scale")
        .eq("id", 1)
        .maybeSingle<Pick<ProgramSetting, "whatsapp_group_link" | "grade_scale">>(),
    ]);

  const gradeScale =
    settings?.grade_scale && settings.grade_scale.length > 0
      ? settings.grade_scale
      : DEFAULT_GRADE_SCALE;

  return (
    <OnboardingWizard
      userId={user.id}
      profile={profile}
      activeGoal={activeGoal ?? null}
      activeStudyPlan={activeStudyPlan ?? null}
      whatsappGroupLink={settings?.whatsapp_group_link ?? null}
      gradeScale={gradeScale}
    />
  );
}

export default function OnboardingPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="mx-auto h-96 max-w-3xl rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <OnboardingContent />
        </Suspense>
      </div>
    </section>
  );
}
