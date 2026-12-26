import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  StatusBadge,
} from "@/components/ui";
import { computeParticipantMissStatus } from "@/lib/admin/status";
import { requireAdmin } from "@/lib/auth/session";
import { formatLagosDateTime } from "@/lib/date/lagos";
import { calculateSemesterSummary, DEFAULT_GRADE_SCALE } from "@/lib/gpa/calculator";
import { createClient } from "@/lib/supabase/server";
import type {
  Attendance,
  Goal,
  Miss,
  Profile,
  ProgramSetting,
  RestDay,
  Review,
  Session,
  StudyDaySlot,
  StudyLog,
  StudyPlan,
  UserRecord,
} from "@/types/database";
import { clearMissAction, saveMentorFeedbackAction } from "./actions";
import { ParticipantManageClient } from "./participant-manage-client";

export const metadata: Metadata = {
  title: "Participant Details",
};

const statusLabelMap = {
  green: "Green (No miss)",
  amber: "Amber (1 miss)",
  red: "Red (2+ in a row)",
} as const;

async function ParticipantDetailContent({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  await requireAdmin();
  const { userId } = await params;
  const supabase = await createClient();

  const [
    { data: userRecord },
    { data: profile },
    { data: activeGoal },
    { data: activePlan },
    { data: logs },
    { data: reviews },
    { data: attendanceRows },
    { data: sessions },
    { data: misses },
    { data: restDays },
    { data: settings },
  ] = await Promise.all([
    supabase
      .from("users")
      .select("*")
      .eq("id", userId)
      .maybeSingle<UserRecord>(),
    supabase
      .from("profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle<Profile>(),
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<Goal>(),
    supabase
      .from("study_plans")
      .select("*")
      .eq("user_id", userId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<StudyPlan>(),
    supabase
      .from("study_logs")
      .select("*")
      .eq("user_id", userId)
      .order("log_date", { ascending: false })
      .limit(20)
      .returns<StudyLog[]>(),
    supabase
      .from("reviews")
      .select("*")
      .eq("user_id", userId)
      .order("week_number", { ascending: false })
      .returns<Review[]>(),
    supabase
      .from("attendance")
      .select("*")
      .eq("user_id", userId)
      .returns<Attendance[]>(),
    supabase.from("sessions").select("*").returns<Session[]>(),
    supabase
      .from("misses")
      .select("*")
      .eq("user_id", userId)
      .order("missed_date", { ascending: false })
      .returns<Miss[]>(),
    supabase
      .from("rest_days")
      .select("*")
      .eq("user_id", userId)
      .order("rest_date", { ascending: false })
      .returns<RestDay[]>(),
    supabase
      .from("program_settings")
      .select("grade_scale")
      .eq("id", 1)
      .maybeSingle<Pick<ProgramSetting, "grade_scale">>(),
  ]);

  if (!userRecord || !profile) {
    notFound();
  }

  const gradeScale =
    settings?.grade_scale && settings.grade_scale.length > 0
      ? settings.grade_scale
      : DEFAULT_GRADE_SCALE;

  const courses = Array.isArray(activeGoal?.courses) ? activeGoal.courses : [];
  const gpaSummary = activeGoal
    ? calculateSemesterSummary(courses, gradeScale, {
        targetGpa: activeGoal.target_gpa ?? activeGoal.target_cgpa,
        currentCgpa: activeGoal.current_cgpa,
        completedUnits: activeGoal.completed_units,
      })
    : null;

  const missStatus = computeParticipantMissStatus(misses ?? []);
  const sessionById = new Map((sessions ?? []).map((s) => [s.id, s]));
  const scheduleDays = Array.isArray(activePlan?.schedule?.days)
    ? (activePlan.schedule.days as StudyDaySlot[])
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="text-xs font-semibold uppercase tracking-wider text-hf-blue hover:underline"
          >
            ← Back to Admin Dashboard
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-heading text-2xl font-bold text-hf-black sm:text-3xl">
              {profile.full_name || userRecord.email}
            </h1>
            <StatusBadge
              status={missStatus.status}
              label={statusLabelMap[missStatus.status]}
            />
            {!userRecord.is_active ? (
              <StatusBadge status="red" label="Access Blocked" />
            ) : null}
          </div>
          <p className="mt-1 text-sm text-neutral-700">
            {userRecord.email}
            {profile.phone_number ? ` • ${profile.phone_number}` : ""}
            {profile.faculty || profile.department
              ? ` • ${[profile.faculty, profile.department, profile.level ? `${profile.level}L` : null].filter(Boolean).join(", ")}`
              : ""}
          </p>
        </div>
      </div>

      {/* Goals & GPA Summary */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Semester Goals, Courses &amp; GPA</CardTitle>
          <CardDescription>
            {activeGoal?.contract_signed_name
              ? `Contract signed by ${activeGoal.contract_signed_name}`
              : "No signed contract yet"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {gpaSummary ? (
            <div className="flex flex-wrap gap-4 text-sm font-semibold">
              <span>Units: {gpaSummary.totalUnits}</span>
              <span className="text-hf-blue">
                Expected GPA: {gpaSummary.expectedGpa.toFixed(2)}
              </span>
              {gpaSummary.targetComparison ? (
                <span>
                  Target GPA: {gpaSummary.targetComparison.targetGpa.toFixed(2)}
                </span>
              ) : null}
              {gpaSummary.projectedCgpa !== null ? (
                <span>Projected CGPA: {gpaSummary.projectedCgpa.toFixed(2)}</span>
              ) : null}
              {gpaSummary.actualGpa !== null ? (
                <span className="text-status-green">
                  Actual GPA: {gpaSummary.actualGpa.toFixed(2)}
                </span>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">No semester goals yet.</p>
          )}

          {courses.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {courses.map((c, idx) => (
                <span
                  key={`${c.code}-${idx}`}
                  className="rounded-lg border border-hf-border bg-hf-grey px-3 py-1.5 text-xs font-medium text-hf-black"
                >
                  {c.code} ({c.units}u • Target: {c.target_grade}
                  {c.actual_grade ? ` • Actual: ${c.actual_grade}` : ""}
                  {c.is_repeated ? " • Repeated" : ""})
                </span>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Management Forms */}
      <ParticipantManageClient
        targetUserId={userId}
        email={userRecord.email}
        isActive={userRecord.is_active}
        profile={profile}
        targetGpa={activeGoal?.target_gpa ?? activeGoal?.target_cgpa ?? null}
        initialSlots={scheduleDays}
      />

      {/* Missed Days & Rest Days */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card tone="white">
          <CardHeader>
            <CardTitle>Missed Days</CardTitle>
            <CardDescription>
              Clear a wrong miss to immediately update participant status.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {misses && misses.length > 0 ? (
              <ul className="divide-y divide-hf-border text-sm">
                {misses.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-hf-black">
                        {m.missed_date} ({m.miss_type})
                      </p>
                      {m.reason ? (
                        <p className="text-xs text-neutral-600">{m.reason}</p>
                      ) : null}
                    </div>
                    {m.resolved ? (
                      <StatusBadge status="green" label="Cleared" />
                    ) : (
                      <form action={clearMissAction}>
                        <input type="hidden" name="miss_id" value={m.id} />
                        <input
                          type="hidden"
                          name="target_user_id"
                          value={userId}
                        />
                        <Button type="submit" variant="outline" size="sm">
                          Clear Miss
                        </Button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-neutral-600">No missed days recorded.</p>
            )}
          </CardContent>
        </Card>

        <Card tone="white">
          <CardHeader>
            <CardTitle>Granted Rest Days</CardTitle>
          </CardHeader>
          <CardContent>
            {restDays && restDays.length > 0 ? (
              <ul className="divide-y divide-hf-border text-sm">
                {restDays.map((r) => (
                  <li key={r.id} className="py-2.5">
                    <p className="font-semibold text-hf-black">{r.rest_date}</p>
                    {r.reason ? (
                      <p className="text-xs text-neutral-600">{r.reason}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-neutral-600">No rest days granted.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Study Logs & Attendance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card tone="white">
          <CardHeader>
            <CardTitle>Recent Study Logs</CardTitle>
          </CardHeader>
          <CardContent>
            {logs && logs.length > 0 ? (
              <ul className="divide-y divide-hf-border text-sm">
                {logs.map((log) => (
                  <li key={log.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-hf-black">
                        {log.course_or_topic} ({log.duration_minutes} min)
                      </span>
                      <span className="text-xs text-neutral-600">
                        {log.log_date}
                      </span>
                    </div>
                    {log.notes ? (
                      <p className="mt-1 text-xs text-neutral-700">
                        {log.notes}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-neutral-600">No study logs yet.</p>
            )}
          </CardContent>
        </Card>

        <Card tone="white">
          <CardHeader>
            <CardTitle>Session Attendance</CardTitle>
          </CardHeader>
          <CardContent>
            {attendanceRows && attendanceRows.length > 0 ? (
              <ul className="divide-y divide-hf-border text-sm">
                {attendanceRows.map((a) => {
                  const s = sessionById.get(a.session_id);
                  return (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div>
                        <p className="font-semibold text-hf-black">
                          {s?.title ?? "Session"}
                        </p>
                        {s ? (
                          <p className="text-xs text-neutral-600">
                            {formatLagosDateTime(s.scheduled_at)}
                          </p>
                        ) : null}
                      </div>
                      <StatusBadge
                        status={
                          a.status === "present"
                            ? "green"
                            : a.status === "absent"
                              ? "red"
                              : "amber"
                        }
                        label={a.status}
                      />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-neutral-600">
                No attendance records yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sunday Reviews & Mentor Feedback */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Sunday Reviews &amp; Mentor Feedback</CardTitle>
        </CardHeader>
        <CardContent>
          {reviews && reviews.length > 0 ? (
            <div className="space-y-4">
              {reviews.map((review) => (
                <div
                  key={review.id}
                  className="rounded-xl border border-hf-border bg-hf-grey p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-heading text-base font-bold text-hf-black">
                      Week {review.week_number} •{" "}
                      {Number(review.hours_achieved).toFixed(1)} hrs
                    </span>
                    <StatusBadge
                      status={review.status}
                      label={review.status.toUpperCase()}
                    />
                  </div>
                  {review.work_completed ? (
                    <p className="text-sm text-neutral-800">
                      {review.work_completed}
                    </p>
                  ) : null}
                  {Array.isArray(review.next_week_tasks) &&
                  review.next_week_tasks.length > 0 ? (
                    <ol className="list-decimal pl-5 text-xs text-neutral-700">
                      {review.next_week_tasks.map((t, i) => (
                        <li key={i}>{t}</li>
                      ))}
                    </ol>
                  ) : null}

                  <form
                    action={async (formData) => {
                      "use server";
                      await saveMentorFeedbackAction({ status: "idle" }, formData);
                    }}
                    className="flex flex-wrap items-center gap-2 pt-1"
                  >
                    <input type="hidden" name="review_id" value={review.id} />
                    <input
                      type="hidden"
                      name="target_user_id"
                      value={userId}
                    />
                    <Input
                      name="mentor_feedback"
                      defaultValue={review.mentor_feedback ?? ""}
                      placeholder="Add mentor feedback..."
                      className="flex-1"
                    />
                    <Button type="submit" variant="primary" size="sm">
                      Save Feedback
                    </Button>
                  </form>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              No Sunday reviews submitted yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ParticipantDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <ParticipantDetailContent params={params} />
        </Suspense>
      </div>
    </section>
  );
}
