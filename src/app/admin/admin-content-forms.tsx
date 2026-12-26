"use client";

import { useActionState, useState } from "react";
import { Button, FormField, Input, Select, Textarea } from "@/components/ui";
import type { GradeScaleEntry } from "@/types/database";
import {
  addApprovedEmailAction,
  createAnnouncementAction,
  createLoginForApprovedEmailAction,
  createSessionAction,
  markAttendanceAction,
  resetUserPasswordAction,
  updateGradeScaleAction,
  type AdminSettingState,
} from "./actions";

const initialState: AdminSettingState = { status: "idle" };

function FeedbackBanner({ state }: { state: AdminSettingState }) {
  const [copied, setCopied] = useState(false);

  if (state.status === "idle" || !state.message) return null;

  return (
    <div
      role="alert"
      className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
        state.status === "error"
          ? "border-status-red bg-status-red-bg text-status-red"
          : "border-status-green bg-status-green-bg text-status-green"
      }`}
    >
      <p>{state.message}</p>
      {state.tempPassword ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-hf-black bg-hf-white px-3 py-2 text-hf-black">
          <code className="font-mono text-sm font-bold select-all">
            {state.tempPassword}
          </code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(state.tempPassword ?? "");
              setCopied(true);
            }}
            className="cursor-pointer rounded-md bg-hf-black px-2.5 py-1 text-xs font-semibold text-hf-white"
          >
            {copied ? "Copied" : "Copy"}
          </button>
          <span className="text-[11px] text-neutral-600">
            Shown once — not stored.
          </span>
        </div>
      ) : null}
    </div>
  );
}

export function CreateSessionForm() {
  const [state, action, pending] = useActionState(
    createSessionAction,
    initialState
  );

  return (
    <form action={action} className="space-y-4">
      <FeedbackBanner state={state} />

      <FormField id="session-title" label="Session Title" required>
        <Input
          id="session-title"
          name="title"
          placeholder="Week 1 Mentorship Check-in"
          required
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="session-week" label="Week (1–12)">
          <Select id="session-week" name="week_number" defaultValue="1">
            <option value="">Optional</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((w) => (
              <option key={w} value={w}>
                Week {w}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField
          id="session-scheduled"
          label="Date & Time (WAT)"
          required
        >
          <Input
            id="session-scheduled"
            name="scheduled_at"
            type="datetime-local"
            required
          />
        </FormField>

        <FormField id="session-duration" label="Duration (min)" required>
          <Input
            id="session-duration"
            name="duration_minutes"
            type="number"
            min="10"
            max="300"
            defaultValue="60"
            required
          />
        </FormField>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="session-link" label="Meeting Link">
          <Input
            id="session-link"
            name="meeting_link"
            type="url"
            placeholder="https://meet.google.com/..."
          />
        </FormField>

        <FormField id="session-host" label="Host Name">
          <Input
            id="session-host"
            name="host_name"
            defaultValue="Amoo Covenant Omobolanle"
          />
        </FormField>
      </div>

      <FormField id="session-desc" label="Description">
        <Textarea
          id="session-desc"
          name="description"
          rows={2}
          placeholder="Agenda or preparation notes..."
        />
      </FormField>

      <Button type="submit" variant="primary" size="md" disabled={pending}>
        {pending ? "Creating Session..." : "Create Session"}
      </Button>
    </form>
  );
}

export function CreateAnnouncementForm() {
  const [state, action, pending] = useActionState(
    createAnnouncementAction,
    initialState
  );

  return (
    <form action={action} className="space-y-4">
      <FeedbackBanner state={state} />

      <FormField id="ann-title" label="Title" required>
        <Input
          id="ann-title"
          name="title"
          placeholder="Weekly Reminder"
          required
        />
      </FormField>

      <FormField id="ann-body" label="Message" required>
        <Textarea
          id="ann-body"
          name="body"
          rows={3}
          placeholder="Write your announcement for participants..."
          required
        />
      </FormField>

      <label className="flex cursor-pointer items-center gap-2.5 text-sm text-hf-black">
        <input
          type="checkbox"
          name="is_pinned"
          className="h-4 w-4 accent-hf-blue"
        />
        <span>Pin announcement to the top</span>
      </label>

      <Button type="submit" variant="primary" size="md" disabled={pending}>
        {pending ? "Publishing..." : "Publish Announcement"}
      </Button>
    </form>
  );
}

export function GradeScaleForm({
  initialScale,
}: {
  initialScale: GradeScaleEntry[];
}) {
  const [scale, setScale] = useState<GradeScaleEntry[]>(initialScale);
  const [state, action, pending] = useActionState(
    updateGradeScaleAction,
    initialState
  );

  function updateEntry(
    index: number,
    field: keyof GradeScaleEntry,
    value: string
  ) {
    setScale((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              [field]: field === "grade" ? value : Number(value) || 0,
            }
          : item
      )
    );
  }

  return (
    <form action={action} className="space-y-4">
      <FeedbackBanner state={state} />

      <input
        type="hidden"
        name="grade_scale_json"
        value={JSON.stringify(scale)}
      />

      <div className="space-y-2">
        {scale.map((entry, idx) => (
          <div
            key={idx}
            className="grid grid-cols-4 gap-2 rounded-xl border border-hf-border bg-hf-grey p-2.5"
          >
            <FormField id={`gs-grade-${idx}`} label="Grade">
              <Input
                id={`gs-grade-${idx}`}
                value={entry.grade}
                onChange={(e) => updateEntry(idx, "grade", e.target.value)}
                required
              />
            </FormField>
            <FormField id={`gs-pts-${idx}`} label="Points">
              <Input
                id={`gs-pts-${idx}`}
                type="number"
                step="0.5"
                min="0"
                value={entry.points}
                onChange={(e) => updateEntry(idx, "points", e.target.value)}
                required
              />
            </FormField>
            <FormField id={`gs-min-${idx}`} label="Min %">
              <Input
                id={`gs-min-${idx}`}
                type="number"
                min="0"
                max="100"
                value={entry.min_score}
                onChange={(e) => updateEntry(idx, "min_score", e.target.value)}
                required
              />
            </FormField>
            <FormField id={`gs-max-${idx}`} label="Max %">
              <Input
                id={`gs-max-${idx}`}
                type="number"
                min="0"
                max="100"
                value={entry.max_score}
                onChange={(e) => updateEntry(idx, "max_score", e.target.value)}
                required
              />
            </FormField>
          </div>
        ))}
      </div>

      <Button type="submit" variant="primary" size="md" disabled={pending}>
        {pending ? "Saving Grade Scale..." : "Save Grade Scale"}
      </Button>
    </form>
  );
}

export function AddParticipantForm() {
  const [state, action, pending] = useActionState(
    addApprovedEmailAction,
    initialState
  );

  return (
    <form action={action} className="space-y-4">
      <FeedbackBanner state={state} />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="add-email" label="Participant Email" required>
          <Input
            id="add-email"
            name="email"
            type="email"
            placeholder="student@university.edu"
            required
          />
        </FormField>

        <FormField id="add-name" label="Full Name (Optional)">
          <Input
            id="add-name"
            name="full_name"
            placeholder="First Last"
          />
        </FormField>
      </div>

      <FormField id="add-role" label="Role">
        <Select id="add-role" name="role" defaultValue="participant">
          <option value="participant">Participant</option>
          <option value="admin">Admin</option>
        </Select>
      </FormField>

      <Button type="submit" variant="primary" size="md" disabled={pending}>
        {pending
          ? "Creating Account..."
          : "Add Participant & Generate Temporary Password"}
      </Button>
    </form>
  );
}

export function CreateLoginInlineForm({
  email,
  role,
}: {
  email: string;
  role: string;
}) {
  const [state, action, pending] = useActionState(
    createLoginForApprovedEmailAction,
    initialState
  );

  return (
    <div className="space-y-2">
      <form action={action} className="inline-flex items-center gap-2">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="role" value={role} />
        <Button type="submit" variant="primary" size="sm" disabled={pending}>
          {pending ? "Creating..." : "Create login"}
        </Button>
      </form>
      <FeedbackBanner state={state} />
    </div>
  );
}

export function ResetPasswordInlineButton({
  userId,
  label = "Reset password",
}: {
  userId: string;
  label?: string;
}) {
  const [state, action, pending] = useActionState(
    resetUserPasswordAction,
    initialState
  );

  return (
    <div className="space-y-2">
      <form action={action} className="inline-flex items-center">
        <input type="hidden" name="user_id" value={userId} />
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? "Generating..." : label}
        </Button>
      </form>
      <FeedbackBanner state={state} />
    </div>
  );
}

export function MarkAttendanceForm({
  sessions,
  participants,
}: {
  sessions: { id: string; title: string }[];
  participants: { user_id: string; label: string }[];
}) {
  const [state, action, pending] = useActionState(
    markAttendanceAction,
    initialState
  );

  if (sessions.length === 0 || participants.length === 0) {
    return (
      <p className="text-sm text-neutral-600">
        Create at least one session and have at least one participant to mark
        attendance.
      </p>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <FeedbackBanner state={state} />

      <div className="grid gap-4 sm:grid-cols-3">
        <FormField id="att-session" label="Session" required>
          <Select id="att-session" name="session_id" required>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField id="att-participant" label="Participant" required>
          <Select id="att-participant" name="user_id" required>
            {participants.map((p) => (
              <option key={p.user_id} value={p.user_id}>
                {p.label}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField id="att-status" label="Status" required>
          <Select id="att-status" name="status" defaultValue="present" required>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="excused">Excused</option>
            <option value="absent">Absent</option>
          </Select>
        </FormField>
      </div>

      <FormField id="att-notes" label="Notes (Optional)">
        <Input
          id="att-notes"
          name="notes"
          placeholder="Optional attendance note"
        />
      </FormField>

      <Button type="submit" variant="primary" size="md" disabled={pending}>
        {pending ? "Saving Attendance..." : "Save Attendance"}
      </Button>
    </form>
  );
}
