"use client";

import Link from "next/link";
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
  buildExamPrepPlan,
  calculateCumulativeResults,
  calculateSemesterGpa,
  type CourseDifficulty,
  type ExamPrepCourseInput,
} from "@/lib/gpa/results";
import { createClient } from "@/lib/supabase/client";
import type {
  CourseTarget,
  GradeScaleEntry,
  Profile,
  RepeatedCoursePolicy,
  ResultComment,
  ResultCourseEntry,
  SemesterResult,
} from "@/types/database";
import {
  deleteSemesterResultAction,
  saveProgrammeTargetAction,
  saveSemesterResultAction,
  type ResultsActionState,
} from "./actions";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const initialState: ResultsActionState = { status: "idle" };

const verificationToneMap = {
  verified: { tone: "green", label: "Verified" },
  pending: { tone: "amber", label: "Pending Review" },
  needs_correction: { tone: "red", label: "Needs Correction" },
} as const;

export function ResultsClient({
  userId,
  profile,
  gradeScale,
  repeatedPolicy,
  semesters,
  commentsByResultId,
  currentPlannedCourses,
  weeklyHoursBudget,
  todayISO,
}: {
  userId: string;
  profile: Profile | null;
  gradeScale: GradeScaleEntry[];
  repeatedPolicy: RepeatedCoursePolicy;
  semesters: SemesterResult[];
  commentsByResultId: Record<string, ResultComment[]>;
  currentPlannedCourses: CourseTarget[];
  weeklyHoursBudget: number;
  todayISO: string;
}) {
  const [targetState, targetAction, targetPending] = useActionState(
    saveProgrammeTargetAction,
    initialState
  );

  const [semesterCourses, setSemesterCourses] = useState<ResultCourseEntry[]>([
    {
      code: "",
      title: "",
      units: 3,
      grade: gradeScale[0]?.grade ?? "A",
      is_repeated: false,
    },
  ]);

  const [filePath, setFilePath] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState<number | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [resultState, resultAction, resultPending] = useActionState(
    async (prev: ResultsActionState, formData: FormData) => {
      const res = await saveSemesterResultAction(prev, formData);
      if (res.status === "success") {
        setFilePath("");
        setFileName("");
        setFileSize(null);
        setSemesterCourses([
          {
            code: "",
            title: "",
            units: 3,
            grade: gradeScale[0]?.grade ?? "A",
            is_repeated: false,
          },
        ]);
      }
      return res;
    },
    initialState
  );

  // Exam preparation state
  const [examCourses, setExamCourses] = useState<ExamPrepCourseInput[]>(() =>
    currentPlannedCourses.length > 0
      ? currentPlannedCourses.map((c) => ({
          code: c.code,
          title: c.title ?? "",
          units: Number(c.units) || 3,
          difficulty: 2 as CourseDifficulty,
          examDateISO: "",
        }))
      : [
          {
            code: "",
            title: "",
            units: 3,
            difficulty: 2 as CourseDifficulty,
            examDateISO: "",
          },
        ]
  );

  const liveSemesterGpa = useMemo(
    () => calculateSemesterGpa(semesterCourses, gradeScale),
    [semesterCourses, gradeScale]
  );

  const cumulative = useMemo(
    () =>
      calculateCumulativeResults(
        semesters,
        gradeScale,
        repeatedPolicy,
        profile?.programme_total_units ?? null,
        profile?.target_cgpa ?? null
      ),
    [
      semesters,
      gradeScale,
      repeatedPolicy,
      profile?.programme_total_units,
      profile?.target_cgpa,
    ]
  );

  const examPlan = useMemo(
    () => buildExamPrepPlan(examCourses, weeklyHoursBudget, todayISO),
    [examCourses, weeklyHoursBudget, todayISO]
  );

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    if (file.size > MAX_FILE_BYTES) {
      setUploadError("File exceeds the 10 MB limit.");
      return;
    }

    setUploadingFile(true);
    try {
      const supabase = createClient();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const objectPath = `${userId}/${Date.now()}-${safeName}`;
      const { error } = await supabase.storage
        .from("semester-results")
        .upload(objectPath, file, { upsert: false });

      if (error) {
        setUploadError(
          "Upload failed. Ensure the file is a PDF or image under 10 MB."
        );
        return;
      }

      setFilePath(objectPath);
      setFileName(file.name);
      setFileSize(file.size);
    } catch {
      setUploadError("Upload failed. Check your connection.");
    } finally {
      setUploadingFile(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Overall CGPA & Target Calculator */}
      <div className="grid gap-4 rounded-2xl border border-hf-black bg-hf-black p-6 text-hf-white sm:grid-cols-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Overall CGPA
          </p>
          <p className="font-heading text-3xl font-bold text-hf-blue">
            {cumulative.overallCgpa.toFixed(2)}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Units Completed
          </p>
          <p className="font-heading text-2xl font-bold">
            {cumulative.unitsCompleted}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Units Remaining
          </p>
          <p className="font-heading text-2xl font-bold">
            {cumulative.unitsRemaining !== null
              ? cumulative.unitsRemaining
              : "—"}
          </p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Needed GPA
          </p>
          <p className="font-heading text-2xl font-bold">
            {cumulative.neededGpa !== null
              ? cumulative.neededGpa.toFixed(2)
              : cumulative.unitsRemaining === 0
                ? "Completed"
                : "—"}
          </p>
        </div>
      </div>

      {/* Reachability & Failed Courses Alerts */}
      {cumulative.targetReachable === false &&
      cumulative.highestPossibleCgpa !== null ? (
        <div
          role="status"
          className="rounded-xl border border-status-amber bg-status-amber-bg px-4 py-3 text-sm font-semibold text-status-amber"
        >
          Your target CGPA of {profile?.target_cgpa?.toFixed(2)} is not
          reachable with {cumulative.unitsRemaining} remaining units (needed GPA{" "}
          {cumulative.neededGpa?.toFixed(2)} &gt; 5.00). The highest possible
          CGPA you can reach is{" "}
          <strong>{cumulative.highestPossibleCgpa.toFixed(2)}</strong>.
        </div>
      ) : cumulative.targetReachable === true &&
        cumulative.unitsRemaining === 0 ? (
        <div className="rounded-xl border border-status-green bg-status-green-bg px-4 py-3 text-sm font-semibold text-status-green">
          All programme units completed — final CGPA{" "}
          {cumulative.overallCgpa.toFixed(2)} meets your target!
        </div>
      ) : null}

      {cumulative.outstandingFailedCourses.length > 0 ? (
        <Card tone="white" className="border-status-red">
          <CardHeader className="mb-2">
            <CardTitle className="text-base text-status-red">
              Outstanding Failed Courses (
              {cumulative.outstandingFailedCourses.length})
            </CardTitle>
            <CardDescription>
              Courses with an F grade that have not yet been passed in a later
              semester.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {cumulative.outstandingFailedCourses.map((c, idx) => (
                <span
                  key={`${c.code}-${idx}`}
                  className="rounded-lg bg-status-red-bg px-3 py-1 text-xs font-bold text-status-red"
                >
                  {c.code} ({c.units}u • {c.semesterLabel})
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Programme Total Units & Target CGPA Form */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Programme Units &amp; Target CGPA</CardTitle>
          <CardDescription>
            Policy:{" "}
            {repeatedPolicy === "latest_replaces"
              ? "Latest attempt replaces earlier repeated course grades."
              : "All attempts count toward CGPA."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={targetAction} className="space-y-4">
            {targetState.status !== "idle" && targetState.message ? (
              <div
                role="alert"
                className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
                  targetState.status === "error"
                    ? "border-status-red bg-status-red-bg text-status-red"
                    : "border-status-green bg-status-green-bg text-status-green"
                }`}
              >
                {targetState.message}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                id="prog-units"
                label="Total Programme Units"
                required
              >
                <Input
                  id="prog-units"
                  name="programme_total_units"
                  type="number"
                  min="1"
                  step="1"
                  defaultValue={
                    profile?.programme_total_units
                      ? String(profile.programme_total_units)
                      : ""
                  }
                  placeholder="e.g. 180"
                  required
                />
              </FormField>

              <FormField
                id="prog-target"
                label="Target CGPA (0.00–5.00)"
                required
              >
                <Input
                  id="prog-target"
                  name="target_cgpa"
                  type="number"
                  step="0.01"
                  min="0"
                  max="5"
                  defaultValue={
                    profile?.target_cgpa !== null &&
                    profile?.target_cgpa !== undefined
                      ? String(profile.target_cgpa)
                      : ""
                  }
                  placeholder="e.g. 4.50"
                  required
                />
              </FormField>

              <FormField id="prog-school" label="School / Institution">
                <Input
                  id="prog-school"
                  name="school"
                  defaultValue={profile?.school ?? ""}
                  placeholder="Obafemi Awolowo University"
                />
              </FormField>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={targetPending}
            >
              {targetPending ? "Saving..." : "Save Programme Targets"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 2. Upload & Enter Past Semester Result */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Add Past Semester Result</CardTitle>
          <CardDescription>
            Upload your official result (PDF or image, max 10 MB) and enter the
            matching courses.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={resultAction} className="space-y-5">
            {resultState.status !== "idle" && resultState.message ? (
              <div
                role="alert"
                className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
                  resultState.status === "error"
                    ? "border-status-red bg-status-red-bg text-status-red"
                    : "border-status-green bg-status-green-bg text-status-green"
                }`}
              >
                {resultState.message}
              </div>
            ) : null}

            <input
              type="hidden"
              name="courses_json"
              value={JSON.stringify(semesterCourses)}
            />
            <input type="hidden" name="result_file_path" value={filePath} />
            <input type="hidden" name="result_file_name" value={fileName} />
            <input
              type="hidden"
              name="result_file_size_bytes"
              value={fileSize ?? ""}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="sem-label"
                label="Semester"
                hint="Example: 2024/2025 Harmattan"
                required
              >
                <Input
                  id="sem-label"
                  name="semester_label"
                  placeholder="2024/2025 Harmattan"
                  required
                />
              </FormField>

              <FormField id="sem-level" label="Level" required>
                <Select
                  id="sem-level"
                  name="level"
                  defaultValue={profile?.level ? String(profile.level) : "200"}
                  required
                >
                  <option value="100">100 Level</option>
                  <option value="200">200 Level</option>
                  <option value="300">300 Level</option>
                  <option value="400">400 Level</option>
                  <option value="500">500 Level</option>
                  <option value="600">600 Level</option>
                </Select>
              </FormField>
            </div>

            <div className="space-y-2 rounded-xl border border-hf-border bg-hf-grey p-4">
              <p className="text-xs font-semibold text-hf-black">
                Upload Result File (PDF, JPEG, PNG, WebP • Max 10 MB) *
              </p>
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                disabled={uploadingFile}
                onChange={(e) => void handleFileSelect(e)}
                className="block w-full text-xs text-neutral-700 file:mr-3 file:rounded-lg file:border file:border-hf-black file:bg-hf-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-hf-black"
              />
              {uploadingFile ? (
                <p className="text-xs font-medium text-hf-blue">
                  Uploading privately...
                </p>
              ) : fileName ? (
                <p className="text-xs font-medium text-status-green">
                  Uploaded: {fileName}
                </p>
              ) : null}
              {uploadError ? (
                <p className="text-xs font-medium text-status-red">
                  {uploadError}
                </p>
              ) : null}
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-hf-black">
                  Courses ({liveSemesterGpa.totalUnits} units • Semester GPA:{" "}
                  <span className="text-hf-blue">
                    {liveSemesterGpa.gpa.toFixed(2)}
                  </span>
                  )
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setSemesterCourses((prev) => [
                      ...prev,
                      {
                        code: "",
                        title: "",
                        units: 3,
                        grade: gradeScale[0]?.grade ?? "A",
                        is_repeated: false,
                      },
                    ])
                  }
                >
                  + Add Course
                </Button>
              </div>

              {semesterCourses.map((c, idx) => (
                <div
                  key={idx}
                  className="grid gap-3 rounded-xl border border-hf-border bg-hf-grey p-3 sm:grid-cols-12 sm:items-end"
                >
                  <div className="sm:col-span-3">
                    <FormField id={`res-c-code-${idx}`} label="Code" required>
                      <Input
                        id={`res-c-code-${idx}`}
                        value={c.code}
                        onChange={(e) =>
                          setSemesterCourses((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, code: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="CHE 201"
                        required
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-4">
                    <FormField id={`res-c-title-${idx}`} label="Title">
                      <Input
                        id={`res-c-title-${idx}`}
                        value={c.title ?? ""}
                        onChange={(e) =>
                          setSemesterCourses((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, title: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Optional"
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <FormField id={`res-c-units-${idx}`} label="Units" required>
                      <Input
                        id={`res-c-units-${idx}`}
                        type="number"
                        min="1"
                        max="15"
                        value={c.units}
                        onChange={(e) =>
                          setSemesterCourses((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, units: Number(e.target.value) || 0 }
                                : item
                            )
                          )
                        }
                        required
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <FormField id={`res-c-grade-${idx}`} label="Grade" required>
                      <Select
                        id={`res-c-grade-${idx}`}
                        value={c.grade}
                        onChange={(e) =>
                          setSemesterCourses((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, grade: e.target.value }
                                : item
                            )
                          )
                        }
                      >
                        {gradeScale.map((g) => (
                          <option key={g.grade} value={g.grade}>
                            {g.grade} ({g.points})
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  </div>
                  <div className="sm:col-span-1">
                    {semesterCourses.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setSemesterCourses((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                      >
                        ✕
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 rounded-xl border border-hf-border bg-hf-grey p-4 text-sm">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  name="matches_upload_confirmed"
                  required
                  className="mt-1 h-4 w-4 accent-hf-blue"
                />
                <span>
                  I confirm that the courses, units, and grades entered above
                  match my uploaded result.
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  name="consent_confirmed"
                  required
                  className="mt-1 h-4 w-4 accent-hf-blue"
                />
                <span>
                  I understand that HIGHFLIERS admins can view my uploaded
                  results and academic records for mentorship verification (
                  <Link
                    href="/privacy"
                    className="font-semibold text-hf-blue underline"
                  >
                    Privacy Policy
                  </Link>
                  ).
                </span>
              </label>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={resultPending || uploadingFile}
            >
              {resultPending ? "Saving Result..." : "Save Semester Result"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* 3. Recorded Semesters List */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Recorded Semesters ({semesters.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {semesters.length > 0 ? (
            <div className="space-y-4">
              {semesters.map((sem) => {
                const summary = calculateSemesterGpa(sem.courses, gradeScale);
                const badge = verificationToneMap[sem.verification_status];
                const comments = commentsByResultId[sem.id] ?? [];

                return (
                  <div
                    key={sem.id}
                    className="rounded-xl border border-hf-border bg-hf-grey p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-heading text-base font-bold text-hf-black">
                          {sem.semester_label} ({sem.level}L)
                        </p>
                        <p className="text-xs font-semibold text-hf-blue">
                          Semester GPA: {summary.gpa.toFixed(2)} •{" "}
                          {summary.totalUnits} units
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={badge.tone} label={badge.label} />
                        {sem.result_file_path ? (
                          <a
                            href={`/api/results/download?id=${sem.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[34px] items-center rounded-lg bg-hf-black px-3 py-1 text-xs font-semibold text-hf-white hover:bg-neutral-800"
                          >
                            View Result File
                          </a>
                        ) : null}
                        <form action={deleteSemesterResultAction}>
                          <input
                            type="hidden"
                            name="result_id"
                            value={sem.id}
                          />
                          <Button type="submit" variant="ghost" size="sm">
                            Delete
                          </Button>
                        </form>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {sem.courses.map((c, idx) => (
                        <span
                          key={`${c.code}-${idx}`}
                          className="rounded-lg border border-hf-border bg-hf-white px-2.5 py-1 text-xs font-medium text-hf-black"
                        >
                          {c.code} ({c.units}u): <strong>{c.grade}</strong>
                        </span>
                      ))}
                    </div>

                    {comments.length > 0 ? (
                      <div className="space-y-2 rounded-lg border border-hf-blue/30 bg-hf-white p-3">
                        <p className="text-xs font-bold uppercase tracking-wider text-hf-blue">
                          Admin Comments
                        </p>
                        {comments.map((cm) => (
                          <p key={cm.id} className="text-sm text-hf-black">
                            {cm.comment}
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              No past semester results added yet.
            </p>
          )}
        </CardContent>
      </Card>

      {/* 4. Exam Preparation Planner */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Exam Preparation</CardTitle>
          <CardDescription>
            Rule-based study split by course units and difficulty, priority
            order, and week-by-week revision plan up to your exam dates (not a
            grade guarantee).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-hf-black">
                Current Courses ({weeklyHoursBudget}h/wk budget)
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setExamCourses((prev) => [
                    ...prev,
                    {
                      code: "",
                      title: "",
                      units: 3,
                      difficulty: 2,
                      examDateISO: "",
                    },
                  ])
                }
              >
                + Add Course
              </Button>
            </div>

            {examCourses.map((c, idx) => (
              <div
                key={idx}
                className="grid gap-3 rounded-xl border border-hf-border bg-hf-grey p-3 sm:grid-cols-12 sm:items-end"
              >
                <div className="sm:col-span-3">
                  <FormField id={`ex-code-${idx}`} label="Course Code">
                    <Input
                      id={`ex-code-${idx}`}
                      value={c.code}
                      onChange={(e) =>
                        setExamCourses((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, code: e.target.value } : item
                          )
                        )
                      }
                      placeholder="CHE 301"
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-2">
                  <FormField id={`ex-units-${idx}`} label="Units">
                    <Input
                      id={`ex-units-${idx}`}
                      type="number"
                      min="1"
                      max="15"
                      value={c.units}
                      onChange={(e) =>
                        setExamCourses((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, units: Number(e.target.value) || 0 }
                              : item
                          )
                        )
                      }
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField id={`ex-diff-${idx}`} label="Difficulty">
                    <Select
                      id={`ex-diff-${idx}`}
                      value={String(c.difficulty)}
                      onChange={(e) =>
                        setExamCourses((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? {
                                  ...item,
                                  difficulty: Number(
                                    e.target.value
                                  ) as CourseDifficulty,
                                }
                              : item
                          )
                        )
                      }
                    >
                      <option value="1">Easy (1x)</option>
                      <option value="2">Medium (1.5x)</option>
                      <option value="3">Hard (2x)</option>
                    </Select>
                  </FormField>
                </div>
                <div className="sm:col-span-3">
                  <FormField id={`ex-date-${idx}`} label="Exam Date">
                    <Input
                      id={`ex-date-${idx}`}
                      type="date"
                      value={c.examDateISO}
                      onChange={(e) =>
                        setExamCourses((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, examDateISO: e.target.value }
                              : item
                          )
                        )
                      }
                    />
                  </FormField>
                </div>
                <div className="sm:col-span-1">
                  {examCourses.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setExamCourses((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                    >
                      ✕
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          {examPlan.priorityCourses.length > 0 ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-hf-border bg-hf-grey p-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-hf-muted">
                  Priority Courses &amp; Suggested Weekly Hours
                </p>
                <ol className="space-y-1.5 text-sm">
                  {examPlan.priorityCourses.map((c, idx) => (
                    <li
                      key={`${c.code}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-hf-black">
                        {idx + 1}. {c.code} ({c.units}u)
                        {c.examDateISO ? ` • Exam: ${c.examDateISO}` : ""}
                      </span>
                      <span className="font-bold text-hf-blue">
                        {c.weeklyHours.toFixed(1)} hrs/week
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              {examPlan.weeklyPlan.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-hf-muted">
                    Week-by-Week Revision Plan
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {examPlan.weeklyPlan.map((wk) => (
                      <div
                        key={wk.weekIndex}
                        className="rounded-xl border border-hf-border p-3.5 text-xs"
                      >
                        <p className="font-heading text-sm font-bold text-hf-black">
                          Week {wk.weekIndex} ({wk.startDateISO} –{" "}
                          {wk.endDateISO})
                        </p>
                        <p className="mt-0.5 font-semibold text-hf-blue">
                          {wk.focusLabel}
                        </p>
                        <p className="mt-1.5 text-neutral-700">
                          {wk.courses
                            .map((c) => `${c.code}: ${c.hours}h`)
                            .join(" • ")}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-neutral-600">
                  Enter at least one upcoming exam date above to generate the
                  week-by-week revision plan.
                </p>
              )}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
