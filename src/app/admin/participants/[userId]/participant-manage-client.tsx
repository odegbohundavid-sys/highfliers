"use client";

import { useActionState, useState } from "react";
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
} from "@/components/ui";
import type { Profile, StudyDaySlot } from "@/types/database";
import {
  blockParticipantAction,
  grantRestDayAction,
  recordMissAction,
  resetParticipantPasswordAction,
  restoreParticipantAction,
  updateParticipantProfileAction,
  updateParticipantTargetsAction,
  type ParticipantAdminState,
} from "./actions";

const initialState: ParticipantAdminState = { status: "idle" };

const DEFAULT_SLOTS: StudyDaySlot[] = [
  { day: "Monday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Tuesday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Wednesday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Thursday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Friday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Saturday", enabled: true, start_time: "10:00", end_time: "12:00" },
  { day: "Sunday", enabled: false, start_time: "16:00", end_time: "18:00" },
];

function StatusFeedback({ state }: { state: ParticipantAdminState }) {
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

export function ParticipantManageClient({
  targetUserId,
  email,
  isActive,
  profile,
  targetGpa,
  initialSlots,
}: {
  targetUserId: string;
  email: string;
  isActive: boolean;
  profile: Profile;
  targetGpa: number | null;
  initialSlots: StudyDaySlot[];
}) {
  const [confirmRemove, setConfirmRemove] = useState(false);

  const [profileState, profileAction, profilePending] = useActionState(
    updateParticipantProfileAction,
    initialState
  );

  const [slots, setSlots] = useState<StudyDaySlot[]>(
    initialSlots.length === 7 ? initialSlots : DEFAULT_SLOTS
  );
  const [targetsState, targetsAction, targetsPending] = useActionState(
    updateParticipantTargetsAction,
    initialState
  );

  const [restState, restAction, restPending] = useActionState(
    grantRestDayAction,
    initialState
  );

  const [missState, missAction, missPending] = useActionState(
    recordMissAction,
    initialState
  );

  const [resetPwdState, resetPwdAction, resetPwdPending] = useActionState(
    resetParticipantPasswordAction,
    initialState
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Adjust Details */}
        <Card tone="white">
          <CardHeader>
            <CardTitle>Adjust Participant Details</CardTitle>
            <CardDescription>
              Update profile information on behalf of the participant.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={profileAction} className="space-y-4">
              <StatusFeedback state={profileState} />
              <input type="hidden" name="target_user_id" value={targetUserId} />

              <FormField id="adm-fullname" label="Full Name" required>
                <Input
                  id="adm-fullname"
                  name="full_name"
                  defaultValue={profile.full_name}
                  required
                />
              </FormField>

              <FormField id="adm-phone" label="Phone / WhatsApp">
                <Input
                  id="adm-phone"
                  name="phone_number"
                  defaultValue={profile.phone_number ?? ""}
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField id="adm-faculty" label="Faculty">
                  <Input
                    id="adm-faculty"
                    name="faculty"
                    defaultValue={profile.faculty ?? ""}
                  />
                </FormField>
                <FormField id="adm-dept" label="Department">
                  <Input
                    id="adm-dept"
                    name="department"
                    defaultValue={profile.department ?? ""}
                  />
                </FormField>
                <FormField id="adm-level" label="Level">
                  <Select
                    id="adm-level"
                    name="level"
                    defaultValue={profile.level ? String(profile.level) : ""}
                  >
                    <option value="">Not set</option>
                    <option value="100">100</option>
                    <option value="200">200</option>
                    <option value="300">300</option>
                    <option value="400">400</option>
                    <option value="500">500</option>
                    <option value="600">600</option>
                  </Select>
                </FormField>
              </div>

              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={profilePending}
              >
                {profilePending ? "Saving..." : "Save Details"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Adjust Study Days & Targets */}
        <Card tone="white">
          <CardHeader>
            <CardTitle>Adjust Study Days &amp; Target GPA</CardTitle>
            <CardDescription>
              Modify weekly study days/times and semester target GPA.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={targetsAction} className="space-y-4">
              <StatusFeedback state={targetsState} />
              <input type="hidden" name="target_user_id" value={targetUserId} />
              <input
                type="hidden"
                name="schedule_json"
                value={JSON.stringify(slots)}
              />

              <FormField id="adm-target-gpa" label="Target GPA (0.00–5.00)">
                <Input
                  id="adm-target-gpa"
                  name="target_gpa"
                  type="number"
                  step="0.01"
                  min="0"
                  max="5"
                  defaultValue={
                    targetGpa !== null && targetGpa !== undefined
                      ? String(targetGpa)
                      : ""
                  }
                />
              </FormField>

              <div className="space-y-2">
                {slots.map((slot, idx) => (
                  <div
                    key={slot.day}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hf-border p-2.5 text-sm"
                  >
                    <label className="flex cursor-pointer items-center gap-2 font-semibold text-hf-black">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={() =>
                          setSlots((prev) =>
                            prev.map((s, i) =>
                              i === idx ? { ...s, enabled: !s.enabled } : s
                            )
                          )
                        }
                        className="h-4 w-4 accent-hf-blue"
                      />
                      <span>{slot.day}</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="time"
                        value={slot.start_time}
                        disabled={!slot.enabled}
                        onChange={(e) =>
                          setSlots((prev) =>
                            prev.map((s, i) =>
                              i === idx
                                ? { ...s, start_time: e.target.value }
                                : s
                            )
                          )
                        }
                        className="w-auto py-1"
                      />
                      <span>–</span>
                      <Input
                        type="time"
                        value={slot.end_time}
                        disabled={!slot.enabled}
                        onChange={(e) =>
                          setSlots((prev) =>
                            prev.map((s, i) =>
                              i === idx ? { ...s, end_time: e.target.value } : s
                            )
                          )
                        }
                        className="w-auto py-1"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={targetsPending}
              >
                {targetsPending ? "Saving..." : "Save Study Days & Target"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Grant Rest Day & Record Miss */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card tone="white">
          <CardHeader>
            <CardTitle>Grant Rest Day</CardTitle>
            <CardDescription>
              Granting a rest day also clears any unresolved miss on that date.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={restAction} className="space-y-4">
              <StatusFeedback state={restState} />
              <input type="hidden" name="target_user_id" value={targetUserId} />

              <FormField id="adm-rest-date" label="Rest Date" required>
                <Input
                  id="adm-rest-date"
                  name="rest_date"
                  type="date"
                  required
                />
              </FormField>

              <FormField id="adm-rest-reason" label="Reason (Optional)">
                <Input
                  id="adm-rest-reason"
                  name="reason"
                  placeholder="Exam recovery, travel, illness..."
                />
              </FormField>

              <Button
                type="submit"
                variant="secondary"
                size="md"
                disabled={restPending}
              >
                {restPending ? "Granting..." : "Grant Rest Day"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card tone="white">
          <CardHeader>
            <CardTitle>Record Missed Day</CardTitle>
            <CardDescription>
              Log a missed study day or session (updates Green / Amber / Red
              status).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={missAction} className="space-y-4">
              <StatusFeedback state={missState} />
              <input type="hidden" name="target_user_id" value={targetUserId} />

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="adm-miss-date" label="Missed Date" required>
                  <Input
                    id="adm-miss-date"
                    name="missed_date"
                    type="date"
                    required
                  />
                </FormField>
                <FormField id="adm-miss-type" label="Type" required>
                  <Select
                    id="adm-miss-type"
                    name="miss_type"
                    defaultValue="study"
                  >
                    <option value="study">Study</option>
                    <option value="session">Session</option>
                    <option value="check_in">Check-in</option>
                  </Select>
                </FormField>
              </div>

              <FormField id="adm-miss-reason" label="Notes (Optional)">
                <Input
                  id="adm-miss-reason"
                  name="reason"
                  placeholder="No study log submitted"
                />
              </FormField>

              <Button
                type="submit"
                variant="outline"
                size="md"
                disabled={missPending}
              >
                {missPending ? "Recording..." : "Record Miss"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Backup Password Reset */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Reset Password</CardTitle>
          <CardDescription>
            Generate a unique temporary password (shown once). The participant
            will be forced to change it on next sign-in.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={resetPwdAction} className="space-y-4">
            <StatusFeedback state={resetPwdState} />
            <input type="hidden" name="target_user_id" value={targetUserId} />

            <Button
              type="submit"
              variant="secondary"
              size="md"
              disabled={resetPwdPending}
            >
              {resetPwdPending ? "Resetting..." : "Reset password"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Remove (Block Access) with Confirmation / Restore */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Account Access (Block / Restore)</CardTitle>
          <CardDescription>
            Removing a participant blocks portal access while preserving all
            historical records. You can restore access anytime.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isActive ? (
            confirmRemove ? (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-status-red bg-status-red-bg p-4">
                <p className="text-sm font-semibold text-status-red">
                  Confirm blocking {profile.full_name || email}? Records will be
                  kept.
                </p>
                <form action={blockParticipantAction}>
                  <input
                    type="hidden"
                    name="target_user_id"
                    value={targetUserId}
                  />
                  <input type="hidden" name="email" value={email} />
                  <Button type="submit" variant="secondary" size="sm">
                    Confirm Block Access
                  </Button>
                </form>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmRemove(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setConfirmRemove(true)}
              >
                Remove Participant (Block Access)
              </Button>
            )
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-status-amber bg-status-amber-bg p-4">
              <p className="text-sm font-semibold text-status-amber">
                This participant&apos;s access is currently blocked. All records
                are preserved.
              </p>
              <form action={restoreParticipantAction}>
                <input
                  type="hidden"
                  name="target_user_id"
                  value={targetUserId}
                />
                <input type="hidden" name="email" value={email} />
                <Button type="submit" variant="primary" size="sm">
                  Restore Access
                </Button>
              </form>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
