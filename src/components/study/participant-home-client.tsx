"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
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

  const progressPercent = Math.min(
    100,
    Math.round((weeklyHours / WEEKLY_TARGET_HOURS) * 100)
  );
  const remainingHours = Math.max(0, WEEKLY_TARGET_HOURS - weeklyHours);

  const weeklyActionText = useMemo(() => {
    if (remainingHours > 0) {
      return `Log ${remainingHours.toFixed(1)} more hour${remainingHours.toFixed(1) === "1.0" ? "" : "s"} before Sunday to reach your 12-hour weekly target.`;
    }
    return "You have met your 12-hour weekly target. Review your semester goal courses and prepare for the next session.";
  }, [remainingHours]);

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

    return [...pendingItems, ...syncedItems].slice(0, 15);
  }, [pendingLogs, syncedLogs]);

  const elapsedLabel = clockInStartedAt
    ? formatElapsed(nowMs - new Date(clockInStartedAt).getTime())
    : null;

  return (
    <div className="space-y-6">
      {/* Top 4 Home Summary Cards */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {/* 1. Weekly Hours out of 12 */}
        <Card tone="white">
          <CardHeader className="mb-2">
            <CardDescription>This Week&apos;s Study</CardDescription>
            <CardTitle className="text-2xl text-hf-blue">
              {weeklyHours.toFixed(1)} / {WEEKLY_TARGET_HOURS} hrs
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-hf-grey">
              <div
                className="h-full bg-hf-blue transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="text-xs text-neutral-600">
              {remainingHours > 0
                ? `${remainingHours.toFixed(1)} hrs remaining this week`
                : "Weekly 12-hour goal reached"}
            </p>
          </CardContent>
        </Card>

        {/* 2. Today's Task */}
        <Card tone="white">
          <CardHeader className="mb-2">
            <CardDescription>Today&apos;s Task ({todayWeekday})</CardDescription>
            <CardTitle className="text-base text-hf-black">
              {todaySlot?.enabled
                ? `${todaySlot.start_time} – ${todaySlot.end_time}`
                : "Rest / Flexible Day"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {todayLoggedMinutes > 0 ? (
              <StatusBadge
                status="green"
                label={`Logged ${todayLoggedMinutes} min today`}
              />
            ) : todaySlot?.enabled ? (
              <StatusBadge status="amber" label="Scheduled study pending" />
            ) : (
              <p className="text-xs text-neutral-600">
                No study block scheduled today.
              </p>
            )}
          </CardContent>
        </Card>

        {/* 3. Clock In */}
        <Card tone="black">
          <CardHeader className="mb-2">
            <CardDescription className="text-neutral-300">
              Live Study Timer
            </CardDescription>
            <CardTitle className="text-xl text-hf-white">
              {elapsedLabel ?? "Ready to Study"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {clockInStartedAt ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  fullWidth
                  onClick={handleClockOutAndLog}
                >
                  Clock Out &amp; Log
                </Button>
                <button
                  type="button"
                  onClick={() => writeClockIn(null)}
                  className="text-xs text-neutral-400 underline hover:text-hf-white cursor-pointer"
                >
                  Discard timer
                </button>
              </div>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="md"
                fullWidth
                onClick={handleClockIn}
              >
                Clock In
              </Button>
            )}
          </CardContent>
        </Card>

        {/* 4. Next Session */}
        <Card tone="white">
          <CardHeader className="mb-2">
            <CardDescription>Next Mentorship Session</CardDescription>
            <CardTitle className="text-base text-hf-black">
              {nextSession ? nextSession.title : "No upcoming session"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-neutral-700">
            {nextSession ? (
              <>
                <p className="font-semibold text-hf-black">
                  {nextSession.scheduledAtLabel} ({nextSession.durationMinutes}{" "}
                  min)
                </p>
                {nextSession.meetingLink ? (
                  <a
                    href={nextSession.meetingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block font-semibold text-hf-blue hover:underline"
                  >
                    Join Session Link →
                  </a>
                ) : null}
              </>
            ) : (
              <p>Your mentor will post the next session schedule soon.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Weekly Action Banner */}
      <Card tone="white">
        <CardHeader className="mb-2">
          <CardDescription>Weekly Action</CardDescription>
          <CardTitle className="text-lg text-hf-blue">
            {weeklyActionText}
          </CardTitle>
        </CardHeader>
        {latestAnnouncement ? (
          <CardContent>
            <div className="rounded-xl border border-hf-border bg-hf-grey p-3.5 text-sm">
              <p className="font-semibold text-hf-black">
                Announcement: {latestAnnouncement.title}
              </p>
              <p className="mt-1 text-neutral-700">{latestAnnouncement.body}</p>
            </div>
          </CardContent>
        ) : null}
      </Card>

      {/* Study Log Form & History (Offline-First) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Card tone="white">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Log Study Session</CardTitle>
                <StatusBadge
                  status={isOnline ? "green" : "amber"}
                  label={isOnline ? "Online" : "Offline mode"}
                />
              </div>
              <CardDescription>
                Records date, course, duration, and what was covered. Saves
                offline and syncs automatically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                ref={logFormRef}
                onSubmit={handleLogSubmit}
                className="space-y-4"
              >
                {feedback ? (
                  <div
                    role="alert"
                    className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
                      feedback.tone === "red"
                        ? "border-status-red bg-status-red-bg text-status-red"
                        : feedback.tone === "amber"
                          ? "border-status-amber bg-status-amber-bg text-status-amber"
                          : "border-status-green bg-status-green-bg text-status-green"
                    }`}
                  >
                    {feedback.text}
                  </div>
                ) : null}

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

                <FormField
                  id="duration_minutes"
                  label="Duration (minutes)"
                  hint="Example: 90 for 1.5 hours"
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

                <FormField
                  id="notes"
                  label="What was covered"
                  required
                >
                  <Textarea
                    id="notes"
                    name="notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Topics read, problem sets solved, or past questions practiced..."
                    required
                  />
                </FormField>

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  fullWidth
                  disabled={submitting}
                >
                  {submitting ? "Saving..." : "Save Study Log"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-7">
          {plannedCourses.length > 0 ? (
            <Card tone="white">
              <CardHeader className="mb-2">
                <CardTitle>Hours per Course (This Week)</CardTitle>
                <CardDescription>
                  Logged hours compared against your weekly course targets.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y divide-hf-border text-sm">
                  {plannedCourses.map((item, idx) => {
                    const key = item.code.trim().toUpperCase();
                    const loggedHours = (hoursByCourse.get(key) ?? 0) / 60;
                    const targetHours = Number(item.allocated_weekly_hours) || 0;
                    return (
                      <li
                        key={`${key}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                      >
                        <div>
                          <span className="font-heading font-bold text-hf-black">
                            {key}
                          </span>
                          {item.title ? (
                            <span className="ml-2 text-xs text-neutral-600">
                              {item.title}
                            </span>
                          ) : null}
                          {item.is_repeated ? (
                            <span className="ml-2 rounded bg-hf-grey px-1.5 py-0.5 text-[11px] font-semibold text-hf-black">
                              Repeated
                            </span>
                          ) : null}
                        </div>
                        <span className="font-semibold text-hf-blue">
                          {loggedHours.toFixed(1)}h
                          {targetHours > 0 ? ` / ${targetHours.toFixed(1)}h` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <Card tone="white">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Recent Study Logs</CardTitle>
                  <CardDescription>
                    Your latest study sessions and sync status.
                  </CardDescription>
                </div>
                {pendingLogs.length > 0 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={syncing || !isOnline}
                    onClick={() => void syncPendingLogs()}
                  >
                    {syncing
                      ? "Syncing..."
                      : `Sync ${pendingLogs.length} Pending`}
                  </Button>
                ) : null}
              </div>
            </CardHeader>
            <CardContent>
              {combinedLogs.length > 0 ? (
                <ul className="divide-y divide-hf-border">
                  {combinedLogs.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-heading text-sm font-bold text-hf-black">
                            {item.course_or_topic}
                          </span>
                          <span className="rounded-lg bg-hf-grey px-2 py-0.5 text-xs font-semibold text-hf-black">
                            {item.duration_minutes} min
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-neutral-600">
                            {item.log_date}
                          </span>
                          <StatusBadge
                            status={item.pending ? "amber" : "green"}
                            label={item.pending ? "Pending sync" : "Synced"}
                          />
                        </div>
                      </div>
                      {item.notes ? (
                        <p className="text-sm text-neutral-700">{item.notes}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-neutral-600">
                  No study logs yet. Use Clock In or the form to log your first
                  session.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
