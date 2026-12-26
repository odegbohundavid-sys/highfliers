import { NextResponse, type NextRequest } from "next/server";
import { computeParticipantMissStatus } from "@/lib/admin/status";
import { getLagosDateISO, getLagosWeekday } from "@/lib/date/lagos";
import { isAuthorizedCronRequest } from "@/lib/notifications/cron-auth";
import {
  buildWhatsAppUrl,
  sendDeduplicatedAlert,
} from "@/lib/notifications/dispatch";
import { createAdminClient } from "@/lib/supabase/admin";
import type {
  Miss,
  Profile,
  RestDay,
  StudyDaySlot,
  StudyLog,
  StudyPlan,
  UserRecord,
} from "@/types/database";

async function runMidnightCheck(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const yesterdayDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const targetISO = getLagosDateISO(yesterdayDate);
  const targetWeekday = getLagosWeekday(yesterdayDate);

  const [
    { data: allUsers },
    { data: profiles },
    { data: plans },
    { data: restDays },
    { data: allLogs },
    { data: allMisses },
  ] = await Promise.all([
    supabase
      .from("users")
      .select("id, email, role, is_active")
      .eq("is_active", true)
      .returns<Pick<UserRecord, "id" | "email" | "role" | "is_active">[]>(),
    supabase
      .from("profiles")
      .select("user_id, full_name, phone_number, whatsapp_number, onboarding_completed")
      .eq("onboarding_completed", true)
      .returns<
        Pick<
          Profile,
          | "user_id"
          | "full_name"
          | "phone_number"
          | "whatsapp_number"
          | "onboarding_completed"
        >[]
      >(),
    supabase
      .from("study_plans")
      .select("user_id, schedule")
      .eq("is_active", true)
      .returns<Pick<StudyPlan, "user_id" | "schedule">[]>(),
    supabase
      .from("rest_days")
      .select("user_id")
      .eq("rest_date", targetISO)
      .returns<Pick<RestDay, "user_id">[]>(),
    supabase
      .from("study_logs")
      .select("user_id, log_date")
      .order("log_date", { ascending: false })
      .returns<Pick<StudyLog, "user_id" | "log_date">[]>(),
    supabase
      .from("misses")
      .select("user_id, missed_date, resolved")
      .returns<Pick<Miss, "user_id" | "missed_date" | "resolved">[]>(),
  ]);

  const participants = (allUsers ?? []).filter(
    (u) => u.role === "participant"
  );
  const admins = (allUsers ?? []).filter((u) => u.role === "admin");

  const profileByUser = new Map((profiles ?? []).map((p) => [p.user_id, p]));
  const planByUser = new Map((plans ?? []).map((p) => [p.user_id, p]));
  const restSet = new Set((restDays ?? []).map((r) => r.user_id));

  const loggedTargetSet = new Set<string>();
  const latestLogByUser = new Map<string, string>();
  for (const log of allLogs ?? []) {
    if (log.log_date === targetISO) {
      loggedTargetSet.add(log.user_id);
    }
    if (!latestLogByUser.has(log.user_id)) {
      latestLogByUser.set(log.user_id, log.log_date);
    }
  }

  const missesByUser = new Map<
    string,
    Pick<Miss, "missed_date" | "resolved">[]
  >();
  for (const miss of allMisses ?? []) {
    const arr = missesByUser.get(miss.user_id) ?? [];
    arr.push(miss);
    missesByUser.set(miss.user_id, arr);
  }

  let missesRecorded = 0;
  let alertsSent = 0;

  for (const participant of participants) {
    const profile = profileByUser.get(participant.id);
    if (!profile) continue; // Not onboarded
    if (restSet.has(participant.id) || loggedTargetSet.has(participant.id)) {
      continue; // Rest day or already logged
    }

    const plan = planByUser.get(participant.id);
    const days = Array.isArray(plan?.schedule?.days)
      ? (plan.schedule.days as StudyDaySlot[])
      : [];
    const targetSlot = days.find((d) => d.day === targetWeekday);
    if (!targetSlot?.enabled) {
      continue; // Not a planned study day
    }

    const { error: missInsertError } = await supabase.from("misses").upsert(
      {
        user_id: participant.id,
        missed_date: targetISO,
        miss_type: "study",
        reason: `No study log recorded on planned ${targetWeekday}`,
        resolved: false,
      },
      { onConflict: "user_id,missed_date,miss_type", ignoreDuplicates: true }
    );

    if (!missInsertError) {
      missesRecorded += 1;
    }

    const userMisses = [
      ...(missesByUser.get(participant.id) ?? []),
      { missed_date: targetISO, resolved: false },
    ];
    const latestLogDate = latestLogByUser.get(participant.id) ?? null;
    const computed = computeParticipantMissStatus(userMisses, latestLogDate);

    await supabase
      .from("profiles")
      .update({ status: computed.status })
      .eq("user_id", participant.id);

    if (computed.maxConsecutiveMisses === 1) {
      const res = await sendDeduplicatedAlert(supabase, {
        userId: participant.id,
        recipientEmail: participant.email,
        title: "Missed Study Day",
        body: `You missed your planned study day on ${targetISO} (${targetWeekday}). Log a study session today to reset your count.`,
        type: "alert",
        link: "/dashboard",
        dedupeKey: `miss-1:${participant.id}:${targetISO}`,
      });
      if (res.sent) alertsSent += 1;
    } else if (computed.maxConsecutiveMisses >= 2) {
      const resParticipant = await sendDeduplicatedAlert(supabase, {
        userId: participant.id,
        recipientEmail: participant.email,
        title: "2 Consecutive Missed Study Days",
        body: `You have missed 2 study days in a row (latest: ${targetISO}). Please log your study session or reach out to your mentor.`,
        type: "alert",
        link: "/dashboard",
        dedupeKey: `miss-2-participant:${participant.id}:${targetISO}`,
      });
      if (resParticipant.sent) alertsSent += 1;

      const participantName = profile.full_name || participant.email;
      const waPhone = profile.whatsapp_number || profile.phone_number;
      const waUrl = buildWhatsAppUrl(
        waPhone,
        `Hi ${participantName}, checking in from HIGHFLIERS — we noticed 2 consecutive missed study days (latest: ${targetISO}). Everything okay?`
      );

      for (const admin of admins) {
        const resAdmin = await sendDeduplicatedAlert(supabase, {
          userId: admin.id,
          recipientEmail: admin.email,
          title: `2 Consecutive Misses: ${participantName}`,
          body: `${participantName} has missed 2 consecutive study days (latest: ${targetISO}).`,
          type: "alert",
          link: `/admin/participants/${participant.id}`,
          dedupeKey: `miss-2-admin:${admin.id}:${participant.id}:${targetISO}`,
          metadata: {
            participant_user_id: participant.id,
            missed_date: targetISO,
            whatsapp_url: waUrl,
          },
        });
        if (resAdmin.sent) alertsSent += 1;
      }
    }
  }

  return NextResponse.json({
    checkedDate: targetISO,
    weekday: targetWeekday,
    missesRecorded,
    alertsSent,
  });
}

export async function GET(request: NextRequest) {
  return runMidnightCheck(request);
}

export async function POST(request: NextRequest) {
  return runMidnightCheck(request);
}
