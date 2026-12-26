import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOutAction } from "@/app/sign-in/actions";
import { PortalNav } from "@/components/layout/portal-nav";
import { ParticipantHomeClient } from "@/components/study/participant-home-client";
import { Button, StatusBadge } from "@/components/ui";
import { requireAuth } from "@/lib/auth/session";
import {
  formatLagosDateTime,
  getLagosDateISO,
  getLagosWeekBounds,
  getLagosWeekday,
} from "@/lib/date/lagos";
import { createClient } from "@/lib/supabase/server";
import type {
  Announcement,
  Goal,
  Session,
  StudyDaySlot,
  StudyLog,
  StudyPlan,
} from "@/types/database";

export const metadata: Metadata = {
  title: "Participant Home",
};

const statusLabelMap = {
  green: "On Track",
  amber: "Needs Attention",
  red: "At Risk",
} as const;

async function DashboardContent() {
  const { user, profile } = await requireAuth();
  if (user.role === "participant" && !profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  const supabase = await createClient();
  const nowISO = new Date().toISOString();
  const todayISO = getLagosDateISO();
  const todayWeekday = getLagosWeekday();
  const { weekStartISO, weekEndISO } = getLagosWeekBounds();

  const [
    { data: logs },
    { data: activePlan },
    { data: activeGoal },
    { data: nextSessionRow },
    { data: announcementRow },
  ] = await Promise.all([
    supabase
      .from("study_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("log_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(25)
      .returns<StudyLog[]>(),
    supabase
      .from("study_plans")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<StudyPlan>(),
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", user.id)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<Goal>(),
    supabase
      .from("sessions")
      .select("*")
      .gte("scheduled_at", nowISO)
      .order("scheduled_at", { ascending: true })
      .limit(1)
      .maybeSingle<Session>(),
    supabase
      .from("announcements")
      .select("title, body")
      .order("is_pinned", { ascending: false })
      .order("published_at", { ascending: false })
      .limit(1)
      .maybeSingle<Pick<Announcement, "title" | "body">>(),
  ]);

  const scheduleDays = Array.isArray(activePlan?.schedule?.days)
    ? (activePlan.schedule.days as StudyDaySlot[])
    : [];
  const todaySlot =
    scheduleDays.find((slot) => slot.day === todayWeekday) ?? null;

  const plannedCourses = Array.isArray(activeGoal?.courses)
    ? activeGoal.courses
    : [];

  const nextSession = nextSessionRow
    ? {
        title: nextSessionRow.title,
        scheduledAtLabel: formatLagosDateTime(nextSessionRow.scheduled_at),
        durationMinutes: nextSessionRow.duration_minutes,
        meetingLink: nextSessionRow.meeting_link,
        weekNumber: nextSessionRow.week_number,
      }
    : null;

  const status = profile?.status ?? "green";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-block rounded-lg bg-hf-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
              HIGHFLIERS • {user.role}
            </span>
            <StatusBadge status={status} label={statusLabelMap[status]} />
          </div>
          <h1 className="mt-2 font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
            {profile?.full_name
              ? `Welcome, ${profile.full_name}`
              : "Participant Home"}
          </h1>
          <p className="mt-1 text-sm text-neutral-700">{user.email}</p>
        </div>

        <div className="flex items-center gap-3">
          {user.role === "admin" ? (
            <Link
              href="/admin"
              className="text-sm font-semibold text-hf-blue hover:underline"
            >
              Open Admin Portal
            </Link>
          ) : null}
          <form action={signOutAction}>
            <Button type="submit" variant="outline" size="sm">
              Sign Out
            </Button>
          </form>
        </div>
      </div>

      <PortalNav />

      <ParticipantHomeClient
        initialLogs={logs ?? []}
        weekStartISO={weekStartISO}
        weekEndISO={weekEndISO}
        todayISO={todayISO}
        todayWeekday={todayWeekday}
        todaySlot={todaySlot}
        studyPlanId={activePlan?.id ?? null}
        plannedCourses={plannedCourses}
        nextSession={nextSession}
        latestAnnouncement={announcementRow ?? null}
      />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <DashboardContent />
        </Suspense>
      </div>
    </section>
  );
}
