"use client";

import { useActionState, useMemo, useState } from "react";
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
} from "@/components/ui";
import {
  calculateCumulativeResults,
  calculateSemesterGpa,
} from "@/lib/gpa/results";
import type {
  GradeScaleEntry,
  Profile,
  RepeatedCoursePolicy,
  ResultComment,
  SemesterResult,
} from "@/types/database";
import {
  addResultCommentAction,
  deleteResultCommentAction,
  editResultCommentAction,
  updateRepeatedCoursePolicyAction,
  verifySemesterResultAction,
  type AdminResultsState,
} from "./actions";

const initialState: AdminResultsState = { status: "idle" };

const verificationToneMap = {
  verified: { tone: "green", label: "Verified" },
  pending: { tone: "amber", label: "Pending" },
  needs_correction: { tone: "red", label: "Needs Correction" },
} as const;

function CommentEditor({
  comment,
  onDone,
}: {
  comment: ResultComment;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(
    async (prev: AdminResultsState, formData: FormData) => {
      const res = await editResultCommentAction(prev, formData);
      if (res.status === "success") onDone();
      return res;
    },
    initialState
  );

  return (
    <form action={action} className="mt-2 flex flex-wrap items-center gap-2">
      <input type="hidden" name="comment_id" value={comment.id} />
      <Input
        name="comment"
        defaultValue={comment.comment}
        required
        className="flex-1 py-1.5 text-xs"
      />
      <Button type="submit" variant="primary" size="sm" disabled={pending}>
        {pending ? "Saving..." : "Save"}
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={onDone}>
        Cancel
      </Button>
      {state.status === "error" && state.message ? (
        <span className="text-xs text-status-red">{state.message}</span>
      ) : null}
    </form>
  );
}

function AddCommentForm({
  semesterResultId,
  participantUserId,
  semesterLabel,
}: {
  semesterResultId: string;
  participantUserId: string;
  semesterLabel: string;
}) {
  const [state, action, pending] = useActionState(
    addResultCommentAction,
    initialState
  );

  return (
    <form action={action} className="space-y-2 pt-2">
      <input type="hidden" name="semester_result_id" value={semesterResultId} />
      <input type="hidden" name="user_id" value={participantUserId} />
      <input type="hidden" name="semester_label" value={semesterLabel} />

      <div className="flex flex-wrap items-center gap-2">
        <Input
          name="comment"
          placeholder="Add a comment (participant will be notified)..."
          required
          className="flex-1 py-1.5 text-xs"
        />
        <Button type="submit" variant="primary" size="sm" disabled={pending}>
          {pending ? "Sending..." : "Add Comment"}
        </Button>
      </div>
      {state.status !== "idle" && state.message ? (
        <p
          className={`text-xs font-medium ${
            state.status === "error" ? "text-status-red" : "text-status-green"
          }`}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

export function ResultsAdminClient({
  gradeScale,
  initialPolicy,
  participants,
  resultsByUserId,
  commentsByResultId,
}: {
  gradeScale: GradeScaleEntry[];
  initialPolicy: RepeatedCoursePolicy;
  participants: {
    userId: string;
    email: string;
    profile: Profile;
  }[];
  resultsByUserId: Record<string, SemesterResult[]>;
  commentsByResultId: Record<string, ResultComment[]>;
}) {
  const [policyState, policyAction, policyPending] = useActionState(
    updateRepeatedCoursePolicyAction,
    initialState
  );

  const [schoolFilter, setSchoolFilter] = useState("ALL");
  const [levelFilter, setLevelFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);

  const uniqueSchools = useMemo(() => {
    const set = new Set<string>();
    for (const p of participants) {
      if (p.profile.school) set.add(p.profile.school);
    }
    return Array.from(set).sort();
  }, [participants]);

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return participants.filter((p) => {
      if (schoolFilter !== "ALL" && (p.profile.school ?? "") !== schoolFilter) {
        return false;
      }
      if (
        levelFilter !== "ALL" &&
        String(p.profile.level ?? "") !== levelFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = [
        p.profile.full_name,
        p.email,
        p.profile.school ?? "",
        p.profile.department ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [participants, schoolFilter, levelFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Repeated / Failed Course Policy */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Repeated &amp; Failed Course CGPA Policy</CardTitle>
          <CardDescription>
            Choose how repeated courses count toward overall CGPA across the
            program.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={policyAction} className="space-y-4">
            {policyState.status !== "idle" && policyState.message ? (
              <div
                role="alert"
                className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
                  policyState.status === "error"
                    ? "border-status-red bg-status-red-bg text-status-red"
                    : "border-status-green bg-status-green-bg text-status-green"
                }`}
              >
                {policyState.message}
              </div>
            ) : null}

            <FormField id="repeated-policy" label="CGPA Calculation Rule">
              <Select
                id="repeated-policy"
                name="repeated_course_policy"
                defaultValue={initialPolicy}
              >
                <option value="latest_replaces">
                  Latest attempt replaces earlier grade for repeated courses
                </option>
                <option value="all_attempts_count">
                  All attempts count toward total units and CGPA
                </option>
              </Select>
            </FormField>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={policyPending}
            >
              {policyPending ? "Saving..." : "Save Policy"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Filter Bar */}
      <Card tone="white">
        <CardHeader className="mb-2">
          <CardTitle>
            Participant Results ({filteredParticipants.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="res-adm-search" label="Search">
              <Input
                id="res-adm-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Name, email, department..."
              />
            </FormField>

            <FormField id="res-adm-school" label="Filter by School">
              <Select
                id="res-adm-school"
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
              >
                <option value="ALL">All Schools</option>
                {uniqueSchools.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id="res-adm-level" label="Filter by Level">
              <Select
                id="res-adm-level"
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
              >
                <option value="ALL">All Levels</option>
                <option value="100">100 Level</option>
                <option value="200">200 Level</option>
                <option value="300">300 Level</option>
                <option value="400">400 Level</option>
                <option value="500">500 Level</option>
                <option value="600">600 Level</option>
              </Select>
            </FormField>
          </div>

          {filteredParticipants.length > 0 ? (
            <div className="space-y-5">
              {filteredParticipants.map((p) => {
                const userResults = resultsByUserId[p.userId] ?? [];
                const cumulative = calculateCumulativeResults(
                  userResults,
                  gradeScale,
                  initialPolicy,
                  p.profile.programme_total_units ?? null,
                  p.profile.target_cgpa ?? null
                );

                return (
                  <div
                    key={p.userId}
                    className="rounded-xl border border-hf-border bg-hf-grey p-4 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-heading text-base font-bold text-hf-black">
                          {p.profile.full_name || p.email}
                        </p>
                        <p className="text-xs text-neutral-700">
                          {p.email}
                          {p.profile.school ? ` • ${p.profile.school}` : ""}
                          {p.profile.department
                            ? ` • ${p.profile.department}`
                            : ""}
                          {p.profile.level ? ` (${p.profile.level}L)` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-3 text-xs font-bold">
                        <span className="rounded-lg bg-hf-black px-2.5 py-1 text-hf-white">
                          CGPA: {cumulative.overallCgpa.toFixed(2)}
                        </span>
                        <span className="rounded-lg bg-hf-white px-2.5 py-1 text-hf-black">
                          Units: {cumulative.unitsCompleted}
                          {p.profile.programme_total_units
                            ? ` / ${p.profile.programme_total_units}`
                            : ""}
                        </span>
                      </div>
                    </div>

                    {userResults.length > 0 ? (
                      <div className="space-y-3">
                        {userResults.map((sem) => {
                          const semSummary = calculateSemesterGpa(
                            sem.courses,
                            gradeScale
                          );
                          const badge =
                            verificationToneMap[sem.verification_status];
                          const comments = commentsByResultId[sem.id] ?? [];

                          return (
                            <div
                              key={sem.id}
                              className="rounded-xl border border-hf-border bg-hf-white p-3.5 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-heading text-sm font-bold text-hf-black">
                                    {sem.semester_label} ({sem.level}L)
                                  </p>
                                  <p className="text-xs font-semibold text-hf-blue">
                                    GPA: {semSummary.gpa.toFixed(2)} •{" "}
                                    {semSummary.totalUnits} units
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <StatusBadge
                                    status={badge.tone}
                                    label={badge.label}
                                  />
                                  {sem.result_file_path ? (
                                    <a
                                      href={`/api/results/download?id=${sem.id}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-[32px] items-center rounded-lg bg-hf-black px-2.5 py-1 text-xs font-semibold text-hf-white"
                                    >
                                      View File
                                    </a>
                                  ) : null}
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                {sem.courses.map((c, idx) => (
                                  <span
                                    key={`${c.code}-${idx}`}
                                    className="rounded bg-hf-grey px-2 py-0.5 text-xs font-medium text-hf-black"
                                  >
                                    {c.code} ({c.units}u):{" "}
                                    <strong>{c.grade}</strong>
                                  </span>
                                ))}
                              </div>

                              {/* Verify / Needs Correction Buttons */}
                              <div className="flex flex-wrap gap-2">
                                <form action={verifySemesterResultAction}>
                                  <input
                                    type="hidden"
                                    name="result_id"
                                    value={sem.id}
                                  />
                                  <input
                                    type="hidden"
                                    name="verification_status"
                                    value="verified"
                                  />
                                  <Button
                                    type="submit"
                                    variant={
                                      sem.verification_status === "verified"
                                        ? "secondary"
                                        : "primary"
                                    }
                                    size="sm"
                                    disabled={
                                      sem.verification_status === "verified"
                                    }
                                  >
                                    Verify
                                  </Button>
                                </form>

                                <form action={verifySemesterResultAction}>
                                  <input
                                    type="hidden"
                                    name="result_id"
                                    value={sem.id}
                                  />
                                  <input
                                    type="hidden"
                                    name="verification_status"
                                    value="needs_correction"
                                  />
                                  <Button
                                    type="submit"
                                    variant="outline"
                                    size="sm"
                                    disabled={
                                      sem.verification_status ===
                                      "needs_correction"
                                    }
                                  >
                                    Needs Correction
                                  </Button>
                                </form>
                              </div>

                              {/* Comments List */}
                              {comments.length > 0 ? (
                                <div className="space-y-2 border-t border-hf-border pt-2">
                                  {comments.map((cm) => (
                                    <div
                                      key={cm.id}
                                      className="rounded-lg bg-hf-grey p-2.5 text-xs"
                                    >
                                      <div className="flex flex-wrap items-center justify-between gap-2">
                                        <p className="text-hf-black">
                                          {cm.comment}
                                        </p>
                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setEditingCommentId(
                                                editingCommentId === cm.id
                                                  ? null
                                                  : cm.id
                                              )
                                            }
                                            className="cursor-pointer font-semibold text-hf-blue hover:underline"
                                          >
                                            Edit
                                          </button>
                                          <form
                                            action={deleteResultCommentAction}
                                          >
                                            <input
                                              type="hidden"
                                              name="comment_id"
                                              value={cm.id}
                                            />
                                            <button
                                              type="submit"
                                              className="cursor-pointer font-semibold text-status-red hover:underline"
                                            >
                                              Delete
                                            </button>
                                          </form>
                                        </div>
                                      </div>

                                      {editingCommentId === cm.id ? (
                                        <CommentEditor
                                          comment={cm}
                                          onDone={() =>
                                            setEditingCommentId(null)
                                          }
                                        />
                                      ) : null}
                                    </div>
                                  ))}
                                </div>
                              ) : null}

                              <AddCommentForm
                                semesterResultId={sem.id}
                                participantUserId={p.userId}
                                semesterLabel={sem.semester_label}
                              />
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-600">
                        No semester results uploaded yet.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              No participants match your filters.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
