import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PortalNav } from "@/components/layout/portal-nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatusBadge,
} from "@/components/ui";
import { requireAuth } from "@/lib/auth/session";
import { formatLagosDateTime } from "@/lib/date/lagos";
import { createClient } from "@/lib/supabase/server";
import type { Attendance, Session } from "@/types/database";

export const metadata: Metadata = {
  title: "Sessions & Attendance",
};

const attendanceToneMap = {
  present: { tone: "green", label: "Present" },
  late: { tone: "amber", label: "Late" },
  excused: { tone: "amber", label: "Excused" },
  absent: { tone: "red", label: "Absent" },
} as const;

async function SessionsContent() {
  const { user, profile } = await requireAuth();
  if (user.role === "participant" && !profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  const supabase = await createClient();
  const nowISO = new Date().toISOString();

  const [{ data: sessions }, { data: attendanceRows }] = await Promise.all([
    supabase
      .from("sessions")
      .select("*")
      .order("scheduled_at", { ascending: true })
      .returns<Session[]>(),
    supabase
      .from("attendance")
      .select("*")
      .eq("user_id", user.id)
      .returns<Attendance[]>(),
  ]);

  const attendanceBySession = new Map(
    (attendanceRows ?? []).map((row) => [row.session_id, row])
  );

  const upcomingSessions = (sessions ?? []).filter(
    (s) => s.scheduled_at >= nowISO
  );
  const pastSessions = (sessions ?? [])
    .filter((s) => s.scheduled_at < nowISO)
    .reverse();

  const attendedCount = (attendanceRows ?? []).filter(
    (a) => a.status === "present" || a.status === "late"
  ).length;
  const markedTotal = attendanceRows?.length ?? 0;
  const attendancePct =
    markedTotal > 0 ? Math.round((attendedCount / markedTotal) * 100) : 100;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
          Sessions &amp; Attendance
        </h1>
        <p className="mt-1 text-sm text-neutral-700">
          Upcoming virtual session links, schedule in Africa/Lagos (WAT), and
          your attendance record (80% minimum).
        </p>
      </div>

      <PortalNav />

      {/* Attendance Summary */}
      <Card tone="white">
        <CardHeader className="mb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardDescription>Overall Attendance</CardDescription>
              <CardTitle className="text-2xl text-hf-blue">
                {markedTotal > 0
                  ? `${attendancePct}% (${attendedCount}/${markedTotal} sessions)`
                  : "No sessions marked yet"}
              </CardTitle>
            </div>
            <StatusBadge
              status={
                markedTotal === 0 || attendancePct >= 80
                  ? "green"
                  : attendancePct >= 60
                    ? "amber"
                    : "red"
              }
              label={
                markedTotal === 0
                  ? "Target: 80%"
                  : attendancePct >= 80
                    ? "Meets 80% target"
                    : "Below 80% target"
              }
            />
          </div>
        </CardHeader>
      </Card>

      {/* Upcoming Sessions */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Upcoming Sessions</CardTitle>
          <CardDescription>
            Join on time using the session link below.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {upcomingSessions.length > 0 ? (
            <div className="space-y-4">
              {upcomingSessions.map((session) => (
                <div
                  key={session.id}
                  className="flex flex-col gap-3 rounded-xl border border-hf-border bg-hf-grey p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {session.week_number ? (
                        <span className="rounded-lg bg-hf-black px-2 py-0.5 text-xs font-bold text-hf-white">
                          Week {session.week_number}
                        </span>
                      ) : null}
                      <h3 className="font-heading text-base font-bold text-hf-black">
                        {session.title}
                      </h3>
                    </div>
                    <p className="text-sm font-medium text-neutral-800">
                      {formatLagosDateTime(session.scheduled_at)} •{" "}
                      {session.duration_minutes} min
                      {session.host_name ? ` • Host: ${session.host_name}` : ""}
                    </p>
                    {session.description ? (
                      <p className="text-sm text-neutral-700">
                        {session.description}
                      </p>
                    ) : null}
                  </div>

                  {session.meeting_link ? (
                    <a
                      href={session.meeting_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-hf-blue px-4 py-2 text-sm font-semibold text-hf-white transition-colors hover:bg-hf-blue-hover"
                    >
                      Join Session
                    </a>
                  ) : (
                    <span className="text-xs font-semibold text-neutral-500">
                      Link coming soon
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              No upcoming sessions scheduled yet.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Past Sessions & Attendance */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Past Sessions &amp; Attendance</CardTitle>
        </CardHeader>
        <CardContent>
          {pastSessions.length > 0 ? (
            <ul className="divide-y divide-hf-border">
              {pastSessions.map((session) => {
                const record = attendanceBySession.get(session.id);
                const badge = record
                  ? attendanceToneMap[record.status]
                  : null;
                return (
                  <li
                    key={session.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="font-heading text-sm font-bold text-hf-black">
                        {session.week_number ? `Week ${session.week_number}: ` : ""}
                        {session.title}
                      </p>
                      <p className="text-xs text-neutral-600">
                        {formatLagosDateTime(session.scheduled_at)}
                      </p>
                    </div>
                    {badge ? (
                      <StatusBadge status={badge.tone} label={badge.label} />
                    ) : (
                      <span className="text-xs font-semibold text-neutral-500">
                        Not marked
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-neutral-600">No past sessions yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function SessionsPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <SessionsContent />
        </Suspense>
      </div>
    </section>
  );
}
