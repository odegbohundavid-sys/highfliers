import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { signOutAction } from "@/app/sign-in/actions";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatusBadge,
} from "@/components/ui";
import { computeParticipantMissStatus } from "@/lib/admin/status";
import { requireAdmin } from "@/lib/auth/session";
import { calculateSemesterSummary, DEFAULT_GRADE_SCALE } from "@/lib/gpa/calculator";
import { createClient } from "@/lib/supabase/server";
import type {
  ApprovedEmail,
  Goal,
  Miss,
  Profile,
  ProgramSetting,
  Session,
  UserRecord,
} from "@/types/database";
import {
  AddParticipantForm,
  CreateAnnouncementForm,
  CreateLoginInlineForm,
  CreateSessionForm,
  GradeScaleForm,
  MarkAttendanceForm,
  ResetPasswordInlineButton,
} from "./admin-content-forms";
import { WhatsAppLinkForm } from "./whatsapp-link-form";

export const metadata: Metadata = {
  title: "Admin Portal",
};

const statusLabelMap = {
  green: "Green (No miss)",
  amber: "Amber (1 miss)",
  red: "Red (2+ in a row)",
} as const;

async function AdminContent() {
  const { user, profile } = await requireAdmin();
  const supabase = await createClient();

  const [
    { data: approvedEmails },
    { data: settings },
    { data: allUsers },
    { data: participantProfiles },
    { data: participantGoals },
    { data: allMisses },
    { data: sessions },
  ] = await Promise.all([
    supabase
      .from("approved_emails")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30)
      .returns<ApprovedEmail[]>(),
    supabase
      .from("program_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle<ProgramSetting>(),
    supabase.from("users").select("*").returns<UserRecord[]>(),
    supabase
      .from("profiles")
      .select("*")
      .order("full_name", { ascending: true })
      .returns<Profile[]>(),
    supabase
      .from("goals")
      .select("*")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .returns<Goal[]>(),
    supabase
      .from("misses")
      .select("user_id, missed_date, resolved")
      .returns<Pick<Miss, "user_id" | "missed_date" | "resolved">[]>(),
    supabase
      .from("sessions")
      .select("*")
      .order("scheduled_at", { ascending: false })
      .limit(20)
      .returns<Session[]>(),
  ]);

  const gradeScale =
    settings?.grade_scale && settings.grade_scale.length > 0
      ? settings.grade_scale
      : DEFAULT_GRADE_SCALE;

  const userById = new Map((allUsers ?? []).map((u) => [u.id, u]));
  const userByEmail = new Map((allUsers ?? []).map((u) => [u.email, u]));

  const goalByUserId = new Map<string, Goal>();
  for (const goal of participantGoals ?? []) {
    if (!goalByUserId.has(goal.user_id)) {
      goalByUserId.set(goal.user_id, goal);
    }
  }

  const missesByUserId = new Map<
    string,
    Pick<Miss, "missed_date" | "resolved">[]
  >();
  for (const miss of allMisses ?? []) {
    const existing = missesByUserId.get(miss.user_id) ?? [];
    existing.push(miss);
    missesByUserId.set(miss.user_id, existing);
  }

  const participantRows = (participantProfiles ?? []).map((p) => {
    const u = userById.get(p.user_id);
    const missStatus = computeParticipantMissStatus(
      missesByUserId.get(p.user_id) ?? []
    );
    const goal = goalByUserId.get(p.user_id);
    const courses = Array.isArray(goal?.courses) ? goal.courses : [];
    const gpa = goal
      ? calculateSemesterSummary(courses, gradeScale, {
          targetGpa: goal.target_gpa ?? goal.target_cgpa,
          currentCgpa: goal.current_cgpa,
          completedUnits: goal.completed_units,
        })
      : null;

    return {
      profile: p,
      userRecord: u ?? null,
      missStatus,
      goal: goal ?? null,
      gpa,
      courses,
    };
  });

  const greenCount = participantRows.filter(
    (r) => r.missStatus.status === "green"
  ).length;
  const amberCount = participantRows.filter(
    (r) => r.missStatus.status === "amber"
  ).length;
  const redCount = participantRows.filter(
    (r) => r.missStatus.status === "red"
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-block rounded-lg bg-hf-black px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-white">
            Admin Portal
          </span>
          <h1 className="mt-2 font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
            {profile?.full_name
              ? `Welcome, ${profile.full_name}`
              : "HIGHFLIERS Admin"}
          </h1>
          <p className="mt-1 text-sm text-neutral-700">{user.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/admin/registration"
            className="text-sm font-semibold text-hf-blue hover:underline"
          >
            Registration
          </Link>
          <Link
            href="/admin/results"
            className="text-sm font-semibold text-hf-blue hover:underline"
          >
            Results &amp; CGPA
          </Link>
          <Link
            href="/admin/testimonials"
            className="text-sm font-semibold text-hf-blue hover:underline"
          >
            Testimonials
          </Link>
          <Link
            href="/resources"
            className="text-sm font-semibold text-hf-blue hover:underline"
          >
            Resource Library
          </Link>
          <Link
            href="/notifications"
            className="text-sm font-semibold text-hf-blue hover:underline"
          >
            Notifications
          </Link>
          <Link
            href="/change-password"
            className="text-sm font-semibold text-hf-blue hover:underline"
          >
            Change Password
          </Link>
          <Link
            href="/dashboard"
            className="text-sm font-semibold text-hf-blue hover:underline"
          >
            Participant View
          </Link>
          <form action={signOutAction}>
            <Button type="submit" variant="outline" size="sm">
              Sign Out
            </Button>
          </form>
        </div>
      </div>

      {/* Status Summary Counts */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card tone="white">
          <CardHeader className="mb-1">
            <CardDescription>Green (No Current Miss)</CardDescription>
            <CardTitle className="text-2xl text-status-green">
              {greenCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card tone="white">
          <CardHeader className="mb-1">
            <CardDescription>Amber (1 Missed Study Day)</CardDescription>
            <CardTitle className="text-2xl text-status-amber">
              {amberCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card tone="white">
          <CardHeader className="mb-1">
            <CardDescription>Red (2+ Misses in a Row)</CardDescription>
            <CardTitle className="text-2xl text-status-red">
              {redCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* All Participants Dashboard */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>All Participants</CardTitle>
          <CardDescription>
            Click any participant to view profile, goals, logs, reviews,
            attendance, missed days, or adjust/block/restore access.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {participantRows.length > 0 ? (
            <div className="space-y-3">
              {participantRows.map(
                ({ profile: p, userRecord, missStatus, gpa }) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hf-border bg-hf-grey p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-heading text-base font-bold text-hf-black">
                          {p.full_name || userRecord?.email || "Participant"}
                        </p>
                        {userRecord && !userRecord.is_active ? (
                          <span className="rounded-lg bg-status-red-bg px-2 py-0.5 text-xs font-bold text-status-red">
                            Blocked
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-neutral-600">
                        {userRecord?.email}
                        {p.department
                          ? ` • ${p.department}${p.level ? ` (${p.level}L)` : ""}`
                          : ""}
                        {gpa
                          ? ` • Expected GPA: ${gpa.expectedGpa.toFixed(2)}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <StatusBadge
                        status={missStatus.status}
                        label={statusLabelMap[missStatus.status]}
                      />
                      <ResetPasswordInlineButton userId={p.user_id} />
                      <Link
                        href={`/admin/participants/${p.user_id}`}
                        className="inline-flex min-h-[38px] items-center rounded-xl bg-hf-black px-3.5 py-2 text-xs font-semibold text-hf-white transition-colors hover:bg-neutral-800"
                      >
                        Manage
                      </Link>
                    </div>
                  </div>
                )
              )}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              No participant profiles found yet.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Add Participant & Mark Attendance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card tone="white">
          <CardHeader>
            <CardTitle>Add Participant by Email</CardTitle>
            <CardDescription>
              Approve an email so the participant can sign in and complete
              onboarding.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <AddParticipantForm />
          </CardContent>
        </Card>

        <Card tone="white">
          <CardHeader>
            <CardTitle>Manage Session Attendance</CardTitle>
            <CardDescription>
              Mark or update participant attendance for any session.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <MarkAttendanceForm
              sessions={(sessions ?? []).map((s) => ({
                id: s.id,
                title: s.title,
              }))}
              participants={participantRows.map((r) => ({
                user_id: r.profile.user_id,
                label:
                  r.profile.full_name ||
                  r.userRecord?.email ||
                  r.profile.user_id,
              }))}
            />
          </CardContent>
        </Card>
      </div>

      {/* Sessions & Announcements */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card tone="white">
          <CardHeader>
            <CardTitle>Create Session</CardTitle>
            <CardDescription>
              Schedule a live mentorship session and share its meeting link.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateSessionForm />
          </CardContent>
        </Card>

        <Card tone="white">
          <CardHeader>
            <CardTitle>Publish Announcement</CardTitle>
            <CardDescription>
              Post updates and pinned reminders to all participants.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateAnnouncementForm />
          </CardContent>
        </Card>
      </div>

      {/* WhatsApp Link & Grade Scale */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card tone="white">
          <CardHeader>
            <CardTitle>WhatsApp Group Link</CardTitle>
            <CardDescription>
              Set the private WhatsApp group invite link for participant
              onboarding.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <WhatsAppLinkForm
              currentLink={settings?.whatsapp_group_link ?? null}
            />
          </CardContent>
        </Card>

        <Card tone="white">
          <CardHeader>
            <CardTitle>Grade Points Scale</CardTitle>
            <CardDescription>
              Edit grade points and percentage ranges used across all GPA
              calculators.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <GradeScaleForm initialScale={gradeScale} />
          </CardContent>
        </Card>
      </div>

      {/* Approved Emails List */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Approved Email Allowlist</CardTitle>
          <CardDescription>
            Only emails on this list can sign up or sign in.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {approvedEmails && approvedEmails.length > 0 ? (
            <ul className="divide-y divide-hf-border text-sm">
              {approvedEmails.map((entry) => {
                const existingUser = userByEmail.get(entry.email);
                return (
                  <li
                    key={entry.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-semibold text-hf-black">
                        {entry.email}
                      </p>
                      {entry.full_name ? (
                        <p className="text-xs text-neutral-600">
                          {entry.full_name}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      {!existingUser && entry.is_active ? (
                        <CreateLoginInlineForm
                          email={entry.email}
                          role={entry.role}
                        />
                      ) : existingUser && entry.is_active ? (
                        <ResetPasswordInlineButton
                          userId={existingUser.id}
                          label="Generate password"
                        />
                      ) : (
                        <span className="rounded-lg bg-hf-grey px-2.5 py-1 text-neutral-700">
                          {existingUser ? "Login ready" : "No login"}
                        </span>
                      )}
                      <span className="rounded-lg bg-hf-grey px-2.5 py-1 uppercase text-hf-black">
                        {entry.role}
                      </span>
                      <span
                        className={`rounded-lg px-2.5 py-1 ${
                          entry.is_active
                            ? "bg-status-green-bg text-status-green"
                            : "bg-status-red-bg text-status-red"
                        }`}
                      >
                        {entry.is_active ? "Active" : "Blocked"}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-neutral-600">
              No approved emails found yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-64 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <AdminContent />
        </Suspense>
      </div>
    </section>
  );
}
