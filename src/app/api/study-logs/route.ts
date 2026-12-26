import { NextResponse, type NextRequest } from "next/server";
import { computeParticipantMissStatus } from "@/lib/admin/status";
import { createClient } from "@/lib/supabase/server";
import type { Miss, StudyLog } from "@/types/database";

interface CreateStudyLogInput {
  log_date: string;
  course_or_topic: string;
  duration_minutes: number;
  notes?: string | null;
  study_plan_id?: string | null;
}

const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function validateLogInput(raw: unknown): CreateStudyLogInput | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;

  const logDate = String(record.log_date ?? "").trim();
  const course = String(record.course_or_topic ?? "").trim();
  const duration = Number(record.duration_minutes);
  const notes = record.notes ? String(record.notes).trim() : null;
  const studyPlanId = record.study_plan_id
    ? String(record.study_plan_id).trim()
    : null;

  if (!DATE_ISO_REGEX.test(logDate) || !course) return null;
  if (!Number.isFinite(duration) || duration <= 0 || duration > 1440) {
    return null;
  }

  return {
    log_date: logDate,
    course_or_topic: course,
    duration_minutes: Math.round(duration),
    notes,
    study_plan_id: studyPlanId,
  };
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawItems = Array.isArray((body as { logs?: unknown[] })?.logs)
    ? (body as { logs: unknown[] }).logs
    : [body];

  const validItems = rawItems
    .map(validateLogInput)
    .filter((item): item is CreateStudyLogInput => item !== null);

  if (validItems.length === 0 || validItems.length !== rawItems.length) {
    return NextResponse.json(
      { error: "Invalid study log payload. Check date, course, and duration." },
      { status: 400 }
    );
  }

  const rowsToInsert = validItems.map((item) => ({
    user_id: user.id,
    study_plan_id: item.study_plan_id ?? null,
    log_date: item.log_date,
    course_or_topic: item.course_or_topic,
    duration_minutes: item.duration_minutes,
    notes: item.notes ?? null,
    completed: true,
  }));

  const { data, error } = await supabase
    .from("study_logs")
    .insert(rowsToInsert)
    .select("*")
    .returns<StudyLog[]>();

  if (error) {
    return NextResponse.json(
      { error: "Failed to save study log(s)." },
      { status: 500 }
    );
  }

  // Late-synced log clears any miss on the logged date(s) and resets miss count
  const loggedDates = Array.from(new Set(validItems.map((i) => i.log_date)));
  await supabase
    .from("misses")
    .update({
      resolved: true,
      resolved_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
    .in("missed_date", loggedDates)
    .eq("resolved", false);

  const [{ data: misses }, { data: latestLog }] = await Promise.all([
    supabase
      .from("misses")
      .select("missed_date, resolved")
      .eq("user_id", user.id)
      .returns<Pick<Miss, "missed_date" | "resolved">[]>(),
    supabase
      .from("study_logs")
      .select("log_date")
      .eq("user_id", user.id)
      .order("log_date", { ascending: false })
      .limit(1)
      .maybeSingle<Pick<StudyLog, "log_date">>(),
  ]);

  const computed = computeParticipantMissStatus(
    misses ?? [],
    latestLog?.log_date ?? null
  );
  await supabase
    .from("profiles")
    .update({ status: computed.status })
    .eq("user_id", user.id);

  return NextResponse.json({ logs: data ?? [] }, { status: 201 });
}
