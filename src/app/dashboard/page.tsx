import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOutAction } from "@/app/sign-in/actions";
import { ParticipantHomeClient } from "@/components/study/participant-home-client";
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
  const participantName = profile?.full_name || user.email;

  return (
    <div className="space-y-5">
      {/* Stitch Mobile-First Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full bg-hf-blue"
            aria-hidden="true"
          />
          <span className="text-xs font-bold uppercase tracking-widest text-hf-black">
            HIGHFLIERS
          </span>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/notifications"
            className="text-xs font-semibold text-hf-muted hover:text-hf-black"
          >
            Alerts
          </Link>
          <Link
            href="/change-password"
            className="text-xs font-semibold text-hf-muted hover:text-hf-black"
          >
            Password
          </Link>
          {user.role === "admin" ? (
            <Link
              href="/admin"
              className="text-xs font-bold text-hf-blue hover:underline"
            >
              Admin
            </Link>
          ) : null}
          <form action={signOutAction}>
            <button
              type="submit"
              className="cursor-pointer text-xs font-semibold text-hf-muted hover:text-hf-black"
            >
              Sign Out
            </button>
          </form>
        </div>
      </div>

      <ParticipantHomeClient
        participantName={participantName}
        participantStatus={status}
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
    <section className="min-h-screen bg-hf-white py-6">
      <div className="mx-auto max-w-md px-5">
        <Suspense
          fallback={
            <div className="h-96 rounded-[20px] border border-hf-border bg-hf-grey p-6" />
          }
        >
          <DashboardContent />
        </Suspense>
      </div>
    </section>
  );
}
