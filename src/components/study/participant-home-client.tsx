"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { FormField, Input, Select, Textarea } from "@/components/ui";
import type { CourseTarget, StudyDaySlot, StudyLog } from "@/types/database";

const PENDING_LOGS_KEY = "hf_pending_study_logs_v1";
const CLOCK_IN_KEY = "hf_active_clock_in_v1";
const WEEKLY_TARGET_HOURS = 12;

export interface PendingStudyLog {
  localId: string;
  log_date: string;
  course_or_topic: string;
  duration_minutes: number;
  notes: string;
  study_plan_id: string | null;
  created_at: string;
}

export interface NextSessionView {
  title: string;
  scheduledAtLabel: string;
  durationMinutes: number;
  meetingLink: string | null;
  weekNumber: number | null;
}

export interface AnnouncementView {
  title: string;
  body: string;
}

// ---------------------------------------------------------------------------
// External Store Subscriptions (SSR-safe)
// ---------------------------------------------------------------------------

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

function getOnlineServerSnapshot() {
  return true;
}

function subscribeStorageEvent(eventName: string) {
  return (callback: () => void) => {
    window.addEventListener(eventName, callback);
    window.addEventListener("storage", callback);
    return () => {
      window.removeEventListener(eventName, callback);
      window.removeEventListener("storage", callback);
    };
  };
}

let cachedPendingRaw: string | null = null;
let cachedPendingParsed: PendingStudyLog[] = [];
const EMPTY_PENDING: PendingStudyLog[] = [];

function getPendingLogsSnapshot(): PendingStudyLog[] {
  const raw = window.localStorage.getItem(PENDING_LOGS_KEY);
  if (raw === cachedPendingRaw) {
    return cachedPendingParsed;
  }
  cachedPendingRaw = raw;
  if (!raw) {
    cachedPendingParsed = EMPTY_PENDING;
    return cachedPendingParsed;
  }
  try {
    const parsed = JSON.parse(raw);
    cachedPendingParsed = Array.isArray(parsed) ? parsed : EMPTY_PENDING;
  } catch {
    cachedPendingParsed = EMPTY_PENDING;
  }
  return cachedPendingParsed;
}

function getPendingLogsServerSnapshot(): PendingStudyLog[] {
  return EMPTY_PENDING;
}

function writePendingLogs(logs: PendingStudyLog[]) {
  window.localStorage.setItem(PENDING_LOGS_KEY, JSON.stringify(logs));
  window.dispatchEvent(new Event("hf-pending-logs-change"));
}

function getClockInSnapshot(): string | null {
  return window.localStorage.getItem(CLOCK_IN_KEY);
}

function getClockInServerSnapshot(): string | null {
  return null;
}

function writeClockIn(startedAtISO: string | null) {
  if (startedAtISO) {
    window.localStorage.setItem(CLOCK_IN_KEY, startedAtISO);
  } else {
    window.localStorage.removeItem(CLOCK_IN_KEY);
  }
  window.dispatchEvent(new Event("hf-clockin-change"));
}

function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ParticipantHomeClient({
  participantName,
  participantStatus,
  initialLogs,
  weekStartISO,
  weekEndISO,
  todayISO,
  todayWeekday,
  todaySlot,
  studyPlanId,
  plannedCourses,
  nextSession,
  latestAnnouncement,
}: {
  participantName: string;
  participantStatus: "green" | "amber" | "red";
  initialLogs: StudyLog[];
  weekStartISO: string;
  weekEndISO: string;
  todayISO: string;
  todayWeekday: string;
  todaySlot: StudyDaySlot | null;
  studyPlanId: string | null;
  plannedCourses: CourseTarget[];
  nextSession: NextSessionView | null;
  latestAnnouncement: AnnouncementView | null;
}) {
  const isOnline = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getOnlineServerSnapshot
  );
  const pendingLogs = useSyncExternalStore(
    subscribeStorageEvent("hf-pending-logs-change"),
    getPendingLogsSnapshot,
    getPendingLogsServerSnapshot
  );
  const clockInStartedAt = useSyncExternalStore(
    subscribeStorageEvent("hf-clockin-change"),
    getClockInSnapshot,
    getClockInServerSnapshot
  );

  const [syncedLogs, setSyncedLogs] = useState<StudyLog[]>(initialLogs);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const courseCodes = useMemo(
    () =>
      Array.from(
        new Set(
          plannedCourses
            .map((c) => c.code.trim().toUpperCase())
            .filter(Boolean)
        )
      ),
    [plannedCourses]
  );

  // Study Log form state
  const [logDate, setLogDate] = useState<string>(todayISO);
  const [selectedCourseOption, setSelectedCourseOption] = useState<string>(
    () => courseCodes[0] ?? "__custom__"
  );
  const [customCourse, setCustomCourse] = useState<string>("");
  const course =
    selectedCourseOption === "__custom__" ? customCourse : selectedCourseOption;
  const [durationMinutes, setDurationMinutes] = useState<string>("60");
  const [notes, setNotes] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    tone: "green" | "amber" | "red";
    text: string;
  } | null>(null);

  const logFormRef = useRef<HTMLFormElement | null>(null);
  const courseInputRef = useRef<HTMLInputElement | null>(null);

  // Live timer tick when clocked in
  useEffect(() => {
    if (!clockInStartedAt) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [clockInStartedAt]);

  const syncPendingLogs = useCallback(async () => {
    const queue = getPendingLogsSnapshot();
    if (queue.length === 0 || !navigator.onLine) return;

    setSyncing(true);
    try {
      const response = await fetch("/api/study-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logs: queue.map((item) => ({
            log_date: item.log_date,
            course_or_topic: item.course_or_topic,
            duration_minutes: item.duration_minutes,
            notes: item.notes,
            study_plan_id: item.study_plan_id,
          })),
        }),
      });

      if (!response.ok) {
        setFeedback({
          tone: "amber",
          text: "Could not sync offline logs yet. They remain safely saved on this device.",
        });
        return;
      }

      const data = (await response.json()) as { logs?: StudyLog[] };
      if (data.logs && data.logs.length > 0) {
        setSyncedLogs((prev) => [...data.logs!, ...prev]);
      }
      writePendingLogs([]);
      setFeedback({
        tone: "green",
        text: `Synced ${queue.length} offline study log${queue.length > 1 ? "s" : ""}.`,
      });
    } catch {
      setFeedback({
        tone: "amber",
        text: "Still offline — queued logs will sync automatically when connected.",
      });
    } finally {
      setSyncing(false);
    }
  }, []);

  // Auto-sync when browser comes back online
  useEffect(() => {
    const handleOnline = () => {
      void syncPendingLogs();
    };
    window.addEventListener("online", handleOnline);

    let initialSyncTimer: number | undefined;
    if (navigator.onLine && getPendingLogsSnapshot().length > 0) {
      initialSyncTimer = window.setTimeout(() => {
        void syncPendingLogs();
      }, 0);
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      if (initialSyncTimer !== undefined) {
        window.clearTimeout(initialSyncTimer);
      }
    };
  }, [syncPendingLogs]);

  // Weekly hours calculation (synced + pending offline logs)
  const { weeklyHours, todayLoggedMinutes, hoursByCourse } = useMemo(() => {
    let weekMins = 0;
    let todayMins = 0;
    const courseMins = new Map<string, number>();

    const accumulate = (log: {
      log_date: string;
      duration_minutes: number;
      course_or_topic: string;
    }) => {
      if (log.log_date >= weekStartISO && log.log_date <= weekEndISO) {
        weekMins += log.duration_minutes;
        const key = log.course_or_topic.trim().toUpperCase();
        courseMins.set(key, (courseMins.get(key) ?? 0) + log.duration_minutes);
      }
      if (log.log_date === todayISO) {
        todayMins += log.duration_minutes;
      }
    };

    for (const log of syncedLogs) accumulate(log);
    for (const log of pendingLogs) accumulate(log);

    return {
      weeklyHours: weekMins / 60,
      todayLoggedMinutes: todayMins,
      hoursByCourse: courseMins,
    };
  }, [syncedLogs, pendingLogs, weekStartISO, weekEndISO, todayISO]);

  const remainingHours = Math.max(0, WEEKLY_TARGET_HOURS - weeklyHours);
  const completedDots = Math.min(
    WEEKLY_TARGET_HOURS,
    Math.floor(weeklyHours)
  );

  const statusPill = useMemo(() => {
    if (participantStatus === "red") {
      return {
        bg: "bg-status-red-bg",
        dot: "bg-status-red",
        label: "At Risk",
      };
    }
    if (participantStatus === "amber") {
      return {
        bg: "bg-status-amber-bg",
        dot: "bg-status-amber",
        label: "Needs Attention",
      };
    }
    return {
      bg: "bg-status-green-bg",
      dot: "bg-status-green",
      label: "On Track",
    };
  }, [participantStatus]);

  function handleClockIn() {
    const nowISO = new Date().toISOString();
    setNowMs(Date.now());
    writeClockIn(nowISO);
  }

  function handleClockOutAndLog() {
    if (!clockInStartedAt) return;
    const elapsedMs = Date.now() - new Date(clockInStartedAt).getTime();
    const minutes = Math.max(1, Math.round(elapsedMs / 60000));
    writeClockIn(null);
    setLogDate(todayISO);
    setDurationMinutes(String(minutes));
    setFeedback({
      tone: "green",
      text: `Clocked out after ${minutes} minute${minutes === 1 ? "" : "s"}. Add your course and what you covered below.`,
    });
    logFormRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    courseInputRef.current?.focus();
  }

  async function handleLogSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    const parsedDuration = Number(durationMinutes);
    const trimmedCourse = course.trim();
    const trimmedNotes = notes.trim();

    if (!logDate || !trimmedCourse) {
      setFeedback({
        tone: "red",
        text: "Please enter a date and course.",
      });
      return;
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setFeedback({
        tone: "red",
        text: "Duration must be greater than 0 minutes.",
      });
      return;
    }

    const payload = {
      log_date: logDate,
      course_or_topic: trimmedCourse,
      duration_minutes: Math.round(parsedDuration),
      notes: trimmedNotes,
      study_plan_id: studyPlanId,
    };

    const queueOffline = () => {
      const pendingItem: PendingStudyLog = {
        localId:
          typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`,
        ...payload,
        created_at: new Date().toISOString(),
      };
      writePendingLogs([pendingItem, ...pendingLogs]);
      setNotes("");
      setFeedback({
        tone: "amber",
        text: "Saved offline on this device. It will sync automatically when you are back online.",
      });
    };

    if (!navigator.onLine) {
      queueOffline();
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/study-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        queueOffline();
        return;
      }

      const data = (await response.json()) as { logs?: StudyLog[] };
      if (data.logs && data.logs.length > 0) {
        setSyncedLogs((prev) => [...data.logs!, ...prev]);
      }
      setNotes("");
      setFeedback({
        tone: "green",
        text: "Study log saved and synced.",
      });
    } catch {
      queueOffline();
    } finally {
      setSubmitting(false);
    }
  }

  const combinedLogs = useMemo(() => {
    const pendingItems = pendingLogs.map((item) => ({
      id: item.localId,
      log_date: item.log_date,
      course_or_topic: item.course_or_topic,
      duration_minutes: item.duration_minutes,
      notes: item.notes,
      pending: true,
    }));

    const syncedItems = syncedLogs.map((item) => ({
      id: item.id,
      log_date: item.log_date,
      course_or_topic: item.course_or_topic,
      duration_minutes: item.duration_minutes,
      notes: item.notes ?? "",
      pending: false,
    }));

    return [...pendingItems, ...syncedItems].slice(0, 10);
  }, [pendingLogs, syncedLogs]);

  const elapsedLabel = clockInStartedAt
    ? formatElapsed(nowMs - new Date(clockInStartedAt).getTime())
    : null;

  const firstName = participantName.trim().split(/\s+/)[0] || "Scholar";

  return (
    <div className="space-y-7 pb-24">
      {/* Greeting */}
      <div className="space-y-1">
        <h1 className="font-heading text-[28px] font-bold leading-[34px] tracking-[-0.4px] text-hf-black">
          Welcome, {firstName}
        </h1>
        <p className="text-sm font-medium text-hf-muted">
          {remainingHours > 0
            ? `${remainingHours.toFixed(1)} hrs left to reach your 12-hour weekly goal.`
            : "You have reached your 12-hour weekly study goal."}
        </p>
      </div>

      {/* 1. Weekly Study Hours: Signature Thin Black Line Frame + 12-Dot Flight Path */}
      <section aria-labelledby="study-hours-heading" className="relative pt-1">
        <div className="relative flex flex-col gap-4 rounded-[20px] border border-hf-black bg-hf-white p-6">
          <span
            className="absolute -top-[3.5px] left-4 h-1.5 w-1.5 rounded-full bg-hf-black"
            aria-hidden="true"
          />
          <span
            className="absolute -bottom-[3.5px] right-4 h-1.5 w-1.5 rounded-full bg-hf-black"
            aria-hidden="true"
          />

          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span
                  className="inline-block h-2 w-2 shrink-0 bg-hf-black"
                  aria-hidden="true"
                />
                <h2
                  id="study-hours-heading"
                  className="text-xs font-bold uppercase tracking-wider text-hf-muted"
                >
                  Weekly Study Hours
                </h2>
              </div>
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="font-heading text-[28px] font-bold leading-[34px] text-hf-black">
                  {weeklyHours.toFixed(1)}
                </span>
                <span className="text-base font-semibold text-hf-muted">
                  / {WEEKLY_TARGET_HOURS} hrs
                </span>
              </div>
            </div>

            <span
              role="status"
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-hf-black ${statusPill.bg}`}
            >
              <span
                className={`inline-block h-2 w-2 rounded-full ${statusPill.dot}`}
                aria-hidden="true"
              />
              <span>{statusPill.label}</span>
            </span>
          </div>

          {/* 12-Dot Segmented Flight Path */}
          <div
            className="flex flex-col gap-2"
            role="img"
            aria-label={`${weeklyHours.toFixed(1)} of ${WEEKLY_TARGET_HOURS} weekly study hours completed`}
          >
            <div className="flex w-full items-center justify-between">
              {Array.from({ length: WEEKLY_TARGET_HOURS }, (_, idx) => {
                const step = idx + 1;
                const isDone = step <= completedDots;
                const isCurrent =
                  step === completedDots && completedDots > 0;
                const lineFilled = step <= completedDots;

                return (
                  <div
                    key={step}
                    className={`flex items-center ${
                      step < WEEKLY_TARGET_HOURS ? "flex-1" : "shrink-0"
                    }`}
                  >
                    <span
                      className={
                        isCurrent
                          ? "h-3 w-3 shrink-0 rounded-full border-2 border-hf-black bg-hf-blue"
                          : isDone
                            ? "h-2.5 w-2.5 shrink-0 rounded-full bg-hf-blue"
                            : "h-2.5 w-2.5 shrink-0 rounded-full border border-hf-black bg-hf-white"
                      }
                    />
                    {step < WEEKLY_TARGET_HOURS ? (
                      <span
                        className={
                          lineFilled
                            ? "flex-1 border-t-2 border-hf-blue"
                            : "flex-1 border-t border-hf-border"
                        }
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-xs font-semibold tabular-nums text-hf-muted">
              <span>0h</span>
              <span>6h</span>
              <span>12h goal</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. One Large "Clock In" Button */}
      <section aria-label="Study timer" className="space-y-2">
        {clockInStartedAt ? (
          <>
            <button
              type="button"
              aria-pressed="true"
              onClick={handleClockOutAndLog}
              className="inline-flex min-h-[60px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[20px] bg-hf-black px-6 py-3 font-heading text-[20px] font-bold text-hf-white transition-colors hover:bg-hf-muted"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <rect x="6" y="6" width="12" height="12" rx="1.5" />
              </svg>
              <span className="tabular-nums">Clock Out · {elapsedLabel}</span>
            </button>
            <div className="text-center">
              <button
                type="button"
                onClick={() => writeClockIn(null)}
                className="cursor-pointer text-xs font-semibold text-hf-muted underline hover:text-hf-black"
              >
                Discard timer
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            aria-pressed="false"
            onClick={handleClockIn}
            className="inline-flex min-h-[60px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[20px] bg-hf-blue px-6 py-3 font-heading text-[20px] font-bold text-hf-white transition-colors hover:bg-hf-blue-dark"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M8 5.14v14l11-7-11-7Z" />
            </svg>
            <span>Clock In</span>
          </button>
        )}
      </section>

      {/* 3. Today's Task */}
      <section aria-labelledby="todays-task-heading">
        <div className="flex w-full flex-col gap-3 rounded-[20px] border border-hf-black bg-hf-white p-6">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2 w-2 shrink-0 bg-hf-black"
                aria-hidden="true"
              />
              <h2
                id="todays-task-heading"
                className="text-base font-semibold text-hf-black"
              >
                Today&apos;s Task
              </h2>
            </div>

            {todayLoggedMinutes > 0 ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-status-green-bg px-3 py-1 text-xs font-semibold text-hf-black">
                <span
                  className="inline-block h-2 w-2 rounded-full bg-status-green"
                  aria-hidden="true"
                />
                <span>Logged</span>
              </span>
            ) : todaySlot?.enabled ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-status-amber-bg px-3 py-1 text-xs font-semibold text-hf-black">
                <span
                  className="inline-block h-2 w-2 rounded-full bg-status-amber"
                  aria-hidden="true"
                />
                <span>Due Today</span>
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-hf-grey px-3 py-1 text-xs font-semibold text-hf-black">
                <span>Rest Day</span>
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <p className="text-base font-medium text-hf-black">
              {todaySlot?.enabled
                ? `${todayWeekday} Study Block: ${todaySlot.start_time} – ${todaySlot.end_time}`
                : `${todayWeekday} — Rest or flexible review`}
            </p>
            <p className="text-sm font-medium text-hf-muted">
              {todayLoggedMinutes > 0
                ? `${todayLoggedMinutes} minutes logged today`
                : todaySlot?.enabled
                  ? "Log your study session before midnight (WAT)"
                  : "No scheduled block today"}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Next Session */}
      <section aria-labelledby="next-session-heading">
        <article className="flex w-full flex-col gap-3 rounded-[20px] bg-hf-grey p-6">
          <header className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="inline-block h-2 w-2 shrink-0 bg-hf-black"
                aria-hidden="true"
              />
              <h2
                id="next-session-heading"
                className="text-base font-semibold text-hf-black"
              >
                Next Session
              </h2>
            </div>
            {nextSession ? (
              <span className="text-xs font-bold tabular-nums text-hf-muted">
                {nextSession.scheduledAtLabel}
              </span>
            ) : null}
          </header>

          {nextSession ? (
            <div className="flex flex-col gap-1.5">
              <p className="text-base font-medium text-hf-black">
                {nextSession.title}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-hf-muted">
                  {nextSession.durationMinutes} min · Virtual Session
                </p>
                {nextSession.meetingLink ? (
                  <a
                    href={nextSession.meetingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-hf-blue hover:underline"
                  >
                    Join Link →
                  </a>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="text-sm font-medium text-hf-muted">
              No upcoming session scheduled yet.
            </p>
          )}
        </article>
      </section>

      {/* 5. Weekly Action: Signature Black Panel with Overlapping Blue Tab */}
      <section aria-labelledby="weekly-action-heading" className="pt-2">
        <article className="relative flex w-full flex-col gap-4 rounded-[20px] bg-hf-black p-6 pt-7 text-hf-white">
          <div className="absolute -top-3 left-4 rounded-[8px] bg-hf-blue-dark px-3 py-1 text-hf-white">
            <span className="text-xs font-bold uppercase tracking-wider">
              Weekly Action
            </span>
          </div>

          <header className="pt-1">
            <h2
              id="weekly-action-heading"
              className="text-lg font-bold text-hf-white"
            >
              {remainingHours > 0
                ? `Log ${remainingHours.toFixed(1)} more hours this week`
                : "Submit your Sunday Review"}
            </h2>
          </header>

          <p className="text-sm font-medium leading-relaxed text-hf-border">
            {remainingHours > 0
              ? "Stay consistent with your study blocks and submit your weekly reflection before Sunday 11:59 PM."
              : "You met your 12-hour target. Share your work completed and top 3 tasks for next week."}
          </p>

          {latestAnnouncement ? (
            <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-3.5 py-2.5 text-xs text-hf-border">
              <span className="font-bold text-hf-white">
                {latestAnnouncement.title}:{" "}
              </span>
              {latestAnnouncement.body}
            </div>
          ) : null}

          <footer className="pt-1">
            <Link
              href="/reviews"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[16px] bg-hf-white px-5 py-2.5 text-sm font-bold text-hf-black transition-colors hover:bg-hf-grey"
            >
              <span>Write Sunday Review</span>
              <span aria-hidden="true">→</span>
            </Link>
          </footer>
        </article>
      </section>

      {/* 6. Offline-First Study Log & Course Breakdown */}
      <section id="study-log" className="space-y-4 pt-2">
        <div className="rounded-[20px] border border-hf-black bg-hf-white p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-hf-black">
                Log Study Session
              </h2>
              <p className="text-xs font-medium text-hf-muted">
                Saves offline on this device and syncs automatically.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-hf-black ${
                isOnline ? "bg-status-green-bg" : "bg-status-amber-bg"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  isOnline ? "bg-status-green" : "bg-status-amber"
                }`}
                aria-hidden="true"
              />
              {isOnline ? "Online" : "Offline"}
            </span>
          </div>

          <form
            ref={logFormRef}
            onSubmit={handleLogSubmit}
            className="space-y-4"
          >
            {feedback ? (
              <div
                role="alert"
                className={`rounded-xl px-3.5 py-3 text-xs font-semibold text-hf-black ${
                  feedback.tone === "red"
                    ? "bg-status-red-bg"
                    : feedback.tone === "amber"
                      ? "bg-status-amber-bg"
                      : "bg-status-green-bg"
                }`}
              >
                {feedback.text}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField id="log_date" label="Date" required>
                <Input
                  id="log_date"
                  name="log_date"
                  type="date"
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  required
                />
              </FormField>

              <FormField
                id="duration_minutes"
                label="Duration (minutes)"
                required
              >
                <Input
                  id="duration_minutes"
                  name="duration_minutes"
                  type="number"
                  min="1"
                  max="1440"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <FormField id="course_or_topic" label="Course" required>
              {courseCodes.length > 0 ? (
                <div className="space-y-2">
                  <Select
                    id="course_or_topic"
                    name="course_or_topic_select"
                    value={selectedCourseOption}
                    onChange={(e) => setSelectedCourseOption(e.target.value)}
                  >
                    {courseCodes.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                    <option value="__custom__">Other course / topic</option>
                  </Select>
                  {selectedCourseOption === "__custom__" ? (
                    <Input
                      ref={courseInputRef}
                      id="custom_course"
                      name="course_or_topic"
                      value={customCourse}
                      onChange={(e) => setCustomCourse(e.target.value)}
                      placeholder="Enter course code or topic"
                      required
                    />
                  ) : null}
                </div>
              ) : (
                <Input
                  ref={courseInputRef}
                  id="course_or_topic"
                  name="course_or_topic"
                  value={customCourse}
                  onChange={(e) => setCustomCourse(e.target.value)}
                  placeholder="e.g. CHE 301"
                  required
                />
              )}
            </FormField>

            <FormField id="notes" label="What was covered" required>
              <Textarea
                id="notes"
                name="notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Topics read, problem sets solved, or past questions..."
                required
              />
            </FormField>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-xl bg-hf-blue px-5 py-2.5 text-sm font-bold text-hf-white transition-colors hover:bg-hf-blue-dark disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Save Study Log"}
            </button>
          </form>
        </div>

        {/* Hours per Course */}
        {plannedCourses.length > 0 ? (
          <div className="rounded-[20px] bg-hf-grey p-6">
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-hf-muted">
              Hours per Course (This Week)
            </h3>
            <ul className="divide-y divide-hf-border text-sm">
              {plannedCourses.map((item, idx) => {
                const key = item.code.trim().toUpperCase();
                const loggedHours = (hoursByCourse.get(key) ?? 0) / 60;
                const targetHours = Number(item.allocated_weekly_hours) || 0;
                return (
                  <li
                    key={`${key}-${idx}`}
                    className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                  >
                    <span className="font-bold text-hf-black">{key}</span>
                    <span className="font-bold tabular-nums text-hf-blue">
                      {loggedHours.toFixed(1)}h
                      {targetHours > 0 ? ` / ${targetHours.toFixed(1)}h` : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {/* Recent Logs */}
        <div className="rounded-[20px] border border-hf-border bg-hf-white p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wider text-hf-muted">
              Recent Study Logs
            </h3>
            {pendingLogs.length > 0 ? (
              <button
                type="button"
                disabled={syncing || !isOnline}
                onClick={() => void syncPendingLogs()}
                className="cursor-pointer rounded-lg bg-hf-black px-3 py-1.5 text-xs font-bold text-hf-white disabled:opacity-50"
              >
                {syncing
                  ? "Syncing..."
                  : `Sync ${pendingLogs.length} Pending`}
              </button>
            ) : null}
          </div>

          {combinedLogs.length > 0 ? (
            <ul className="divide-y divide-hf-border">
              {combinedLogs.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-hf-black">
                      {item.course_or_topic} · {item.duration_minutes} min
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-hf-muted">
                      {item.log_date} ·{" "}
                      {item.pending ? "Pending sync" : "Synced"}
                    </span>
                  </div>
                  {item.notes ? (
                    <p className="text-xs font-medium text-hf-muted">
                      {item.notes}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm font-medium text-hf-muted">
              No study logs yet. Tap Clock In or use the form above.
            </p>
          )}
        </div>
      </section>

      {/* Fixed Bottom Navigation (Mobile-First) */}
      <nav
        aria-label="Primary"
        className="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-md border-t border-hf-border bg-hf-white px-2 py-1"
      >
        <ul className="grid grid-cols-5 items-center">
          <li>
            <Link
              href="/dashboard"
              aria-current="page"
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-hf-blue-dark"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8h5Z" />
              </svg>
              <span className="text-[11px] font-semibold">Home</span>
            </Link>
          </li>
          <li>
            <a
              href="#study-log"
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-hf-muted hover:text-hf-black"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              <span className="text-[11px] font-semibold">Log</span>
            </a>
          </li>
          <li>
            <Link
              href="/resources"
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-hf-muted hover:text-hf-black"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
              </svg>
              <span className="text-[11px] font-semibold">Library</span>
            </Link>
          </li>
          <li>
            <Link
              href="/reviews"
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-hf-muted hover:text-hf-black"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10Z" />
              </svg>
              <span className="text-[11px] font-semibold">Review</span>
            </Link>
          </li>
          <li>
            <Link
              href="/planner"
              className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-hf-muted hover:text-hf-black"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M12 14a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
                <path d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6" />
              </svg>
              <span className="text-[11px] font-semibold">Planner</span>
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}
