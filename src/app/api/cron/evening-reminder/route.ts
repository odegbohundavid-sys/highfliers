import { NextResponse, type NextRequest } from "next/server";
import { getLagosDateISO, getLagosWeekday } from "@/lib/date/lagos";
import { isAuthorizedCronRequest } from "@/lib/notifications/cron-auth";
import { sendDeduplicatedAlert } from "@/lib/notifications/dispatch";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  Profile,
  RestDay,
  StudyDaySlot,
  StudyLog,
  StudyPlan,
  UserRecord,
} from "@/types/database";

async function runEveningReminder(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const todayISO = getLagosDateISO();
  const todayWeekday = getLagosWeekday();

  const [
    { data: users },
    { data: profiles },
    { data: plans },
    { data: restDays },
    { data: todayLogs },
  ] = await Promise.all([
    supabase
      .from("users")
      .select("id, email, role, is_active")
      .eq("role", "participant")
      .eq("is_active", true)
      .returns<Pick<UserRecord, "id" | "email" | "role" | "is_active">[]>(),
    supabase
      .from("profiles")
      .select("user_id, full_name, onboarding_completed")
      .eq("onboarding_completed", true)
      .returns<
        Pick<Profile, "user_id" | "full_name" | "onboarding_completed">[]
      >(),
    supabase
      .from("study_plans")
      .select("user_id, schedule")
      .eq("is_active", true)
      .returns<Pick<StudyPlan, "user_id" | "schedule">[]>(),
    supabase
      .from("rest_days")
      .select("user_id")
      .eq("rest_date", todayISO)
      .returns<Pick<RestDay, "user_id">[]>(),
    supabase
      .from("study_logs")
      .select("user_id")
      .eq("log_date", todayISO)
      .returns<Pick<StudyLog, "user_id">[]>(),
  ]);

  const onboardedByUser = new Map(
    (profiles ?? []).map((p) => [p.user_id, p])
  );
  const planByUser = new Map((plans ?? []).map((p) => [p.user_id, p]));
  const restSet = new Set((restDays ?? []).map((r) => r.user_id));
  const loggedSet = new Set((todayLogs ?? []).map((l) => l.user_id));

  let reminded = 0;
  let skipped = 0;

  for (const user of users ?? []) {
    const profile = onboardedByUser.get(user.id);
    if (!profile) {
      skipped += 1;
      continue;
    }
    if (restSet.has(user.id) || loggedSet.has(user.id)) {
      skipped += 1;
      continue;
    }

    const plan = planByUser.get(user.id);
    const days = Array.isArray(plan?.schedule?.days)
      ? (plan.schedule.days as StudyDaySlot[])
      : [];
    const todaySlot = days.find((d) => d.day === todayWeekday);

    if (!todaySlot?.enabled) {
      skipped += 1;
      continue;
    }

    const result = await sendDeduplicatedAlert(supabase, {
      userId: user.id,
      recipientEmail: user.email,
      title: "8:00 PM Study Reminder",
      body: `Today (${todayWeekday}) is a planned study day (${todaySlot.start_time}–${todaySlot.end_time}). Remember to log your study session before midnight.`,
      type: "reminder",
      link: "/dashboard",
      dedupeKey: `reminder-8pm:${user.id}:${todayISO}`,
    });

    if (result.sent) {
      reminded += 1;
    } else {
      skipped += 1;
    }
  }

  return NextResponse.json({
    date: todayISO,
    weekday: todayWeekday,
    reminded,
    skipped,
  });
}

export async function GET(request: NextRequest) {
  return runEveningReminder(request);
}

export async function POST(request: NextRequest) {
  return runEveningReminder(request);
}
