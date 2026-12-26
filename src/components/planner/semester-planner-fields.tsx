"use client";

import { useMemo, useState } from "react";
import {
  Button,
  FormField,
  Input,
  Select,
  StatusBadge,
} from "@/components/ui";
import {
  DEFAULT_GRADE_SCALE,
  calculateSemesterSummary,
  suggestStudyHoursSplit,
} from "@/lib/gpa/calculator";
import { createClient } from "@/lib/supabase/client";
import type { CourseTarget, GradeScaleEntry } from "@/types/database";

export function SemesterPlannerFields({
  userId,
  gradeScale = DEFAULT_GRADE_SCALE,
  initialCourses,
  initialTargetGpa,
  initialCurrentCgpa,
  initialCompletedUnits,
  initialRegistrationPath,
  weeklyHoursBudget = 12,
  showActualGrades = false,
}: {
  userId: string;
  gradeScale?: GradeScaleEntry[];
  initialCourses: CourseTarget[];
  initialTargetGpa: number | null;
  initialCurrentCgpa: number | null;
  initialCompletedUnits: number | null;
  initialRegistrationPath: string | null;
  weeklyHoursBudget?: number;
  showActualGrades?: boolean;
}) {
  const activeScale =
    gradeScale && gradeScale.length > 0 ? gradeScale : DEFAULT_GRADE_SCALE;

  const [courses, setCourses] = useState<CourseTarget[]>(() => {
    if (initialCourses.length > 0) return initialCourses;
    return suggestStudyHoursSplit(
      [
        {
          code: "",
          title: "",
          units: 3,
          target_grade: activeScale[0]?.grade ?? "A",
          is_repeated: false,
        },
      ],
      weeklyHoursBudget
    );
  });

  const [targetGpa, setTargetGpa] = useState<string>(
    initialTargetGpa !== null && initialTargetGpa !== undefined
      ? String(initialTargetGpa)
      : ""
  );
  const [currentCgpa, setCurrentCgpa] = useState<string>(
    initialCurrentCgpa !== null && initialCurrentCgpa !== undefined
      ? String(initialCurrentCgpa)
      : ""
  );
  const [completedUnits, setCompletedUnits] = useState<string>(
    initialCompletedUnits !== null && initialCompletedUnits !== undefined
      ? String(initialCompletedUnits)
      : ""
  );
  const [registrationPath, setRegistrationPath] = useState<string>(
    initialRegistrationPath ?? ""
  );
  const [uploadingFile, setUploadingFile] = useState<boolean>(false);
  const [uploadFeedback, setUploadFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () =>
      calculateSemesterSummary(courses, activeScale, {
        targetGpa: targetGpa !== "" ? Number(targetGpa) : null,
        currentCgpa: currentCgpa !== "" ? Number(currentCgpa) : null,
        completedUnits: completedUnits !== "" ? Number(completedUnits) : null,
      }),
    [courses, activeScale, targetGpa, currentCgpa, completedUnits]
  );

  const totalAllocatedHours = useMemo(
    () =>
      courses.reduce(
        (sum, c) => sum + (Number(c.allocated_weekly_hours) || 0),
        0
      ),
    [courses]
  );

  function updateCourse(
    index: number,
    patch: Partial<CourseTarget>
  ) {
    setCourses((prev) =>
      prev.map((course, idx) => (idx === index ? { ...course, ...patch } : course))
    );
  }

  function handleAutoSplitHours() {
    setCourses((prev) => suggestStudyHoursSplit(prev, weeklyHoursBudget));
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadFeedback(null);
    setUploadingFile(true);
    try {
      const supabase = createClient();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const objectPath = `${userId}/${Date.now()}-${safeName}`;
      const { error } = await supabase.storage
        .from("course-registrations")
        .upload(objectPath, file, { upsert: true });

      if (error) {
        setUploadFeedback(
          "Upload failed. Ensure the file is a PDF or image under 10 MB."
        );
        return;
      }

      setRegistrationPath(objectPath);
      setUploadFeedback(`Uploaded privately: ${file.name}`);
    } catch {
      setUploadFeedback("Upload failed. Try again when online.");
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleViewUploadedFile() {
    if (!registrationPath) return;
    const supabase = createClient();
    const { data, error } = await supabase.storage
      .from("course-registrations")
      .createSignedUrl(registrationPath, 120);

    if (!error && data?.signedUrl) {
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } else {
      setUploadFeedback("Could not open private file link.");
    }
  }

  return (
    <div className="space-y-5">
      <input
        type="hidden"
        name="courses_json"
        value={JSON.stringify(courses)}
      />
      <input
        type="hidden"
        name="registration_form_path"
        value={registrationPath}
      />

      {/* GPA Targets & Optional CGPA Inputs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField
          id="target_gpa"
          label="Target Semester GPA"
          hint="Example: 4.50"
          required
        >
          <Input
            id="target_gpa"
            name="target_gpa"
            type="number"
            step="0.01"
            min="0"
            max="5"
            value={targetGpa}
            onChange={(e) => setTargetGpa(e.target.value)}
            placeholder="4.50"
            required
          />
        </FormField>

        <FormField
          id="current_cgpa"
          label="Current CGPA (Optional)"
          hint="Leave blank if 100L / first semester"
        >
          <Input
            id="current_cgpa"
            name="current_cgpa"
            type="number"
            step="0.01"
            min="0"
            max="5"
            value={currentCgpa}
            onChange={(e) => setCurrentCgpa(e.target.value)}
            placeholder="e.g. 4.10"
          />
        </FormField>

        <FormField
          id="completed_units"
          label="Completed Units (Optional)"
          hint="Total units completed before this semester"
        >
          <Input
            id="completed_units"
            name="completed_units"
            type="number"
            step="1"
            min="0"
            value={completedUnits}
            onChange={(e) => setCompletedUnits(e.target.value)}
            placeholder="e.g. 60"
          />
        </FormField>
      </div>

      {/* Live GPA Calculation Strip */}
      <div className="grid gap-3 rounded-2xl border border-hf-black bg-hf-black p-4 text-hf-white sm:grid-cols-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Total Units
          </p>
          <p className="font-heading text-xl font-bold">{summary.totalUnits}</p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Expected GPA
          </p>
          <p className="font-heading text-xl font-bold text-hf-blue">
            {summary.expectedGpa.toFixed(2)}
          </p>
        </div>

        <div>
          <p className="text-xs uppercase tracking-wider text-neutral-400">
            Projected CGPA
          </p>
          <p className="font-heading text-xl font-bold">
            {summary.projectedCgpa !== null
              ? summary.projectedCgpa.toFixed(2)
              : "—"}
          </p>
        </div>

        <div className="flex flex-col justify-center">
          {summary.targetComparison ? (
            <StatusBadge
              status={summary.targetComparison.met ? "green" : "amber"}
              label={
                summary.targetComparison.met
                  ? `Reaches ${summary.targetComparison.targetGpa.toFixed(2)} (+${summary.targetComparison.difference.toFixed(2)})`
                  : `${Math.abs(summary.targetComparison.difference).toFixed(2)} below target`
              }
            />
          ) : (
            <span className="text-xs text-neutral-400">
              Enter target GPA to compare
            </span>
          )}
        </div>
      </div>

      {showActualGrades && summary.actualGpa !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hf-border bg-hf-grey px-4 py-3 text-sm">
          <span>
            <strong>Actual GPA:</strong> {summary.actualGpa.toFixed(2)} (from{" "}
            {summary.gradedUnits} graded units)
          </span>
          <StatusBadge
            status={
              (summary.actualVsExpected ?? 0) >= 0 ? "green" : "amber"
            }
            label={`vs Expected: ${(summary.actualVsExpected ?? 0) >= 0 ? "+" : ""}${(summary.actualVsExpected ?? 0).toFixed(2)}`}
          />
        </div>
      ) : null}

      {/* Grade Scale Reference */}
      <p className="text-xs text-neutral-600">
        Grade scale:{" "}
        {activeScale
          .map(
            (g) => `${g.grade}=${g.points} (${g.min_score}-${g.max_score})`
          )
          .join(" • ")}
      </p>

      {/* Courses List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-hf-black">
              Semester Courses &amp; Weekly Study Split (
              {totalAllocatedHours.toFixed(1)}h / {weeklyHoursBudget}h)
            </p>
            <p className="text-xs text-neutral-600">
              Add repeated courses as a separate entry.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAutoSplitHours}
            >
              Auto-split {weeklyHoursBudget}h by units
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setCourses((prev) => [
                  ...prev,
                  {
                    code: "",
                    title: "",
                    units: 3,
                    target_grade: activeScale[0]?.grade ?? "A",
                    is_repeated: false,
                    allocated_weekly_hours: 0,
                  },
                ])
              }
            >
              + Add Course
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          {courses.map((course, index) => (
            <div
              key={index}
              className="space-y-3 rounded-xl border border-hf-border bg-hf-grey p-3.5"
            >
              <div className="grid gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-2">
                  <FormField
                    id={`course-code-${index}`}
                    label="Code"
                    required
                  >
                    <Input
                      id={`course-code-${index}`}
                      value={course.code}
                      onChange={(e) =>
                        updateCourse(index, { code: e.target.value })
                      }
                      placeholder="CHE 301"
                      required
                    />
                  </FormField>
                </div>

                <div className="sm:col-span-4">
                  <FormField
                    id={`course-title-${index}`}
                    label="Course Title"
                    required
                  >
                    <Input
                      id={`course-title-${index}`}
                      value={course.title ?? ""}
                      onChange={(e) =>
                        updateCourse(index, { title: e.target.value })
                      }
                      placeholder="Transport Phenomena"
                      required
                    />
                  </FormField>
                </div>

                <div className="sm:col-span-2">
                  <FormField
                    id={`course-units-${index}`}
                    label="Units"
                    required
                  >
                    <Input
                      id={`course-units-${index}`}
                      type="number"
                      min="1"
                      max="15"
                      value={course.units}
                      onChange={(e) =>
                        updateCourse(index, {
                          units: Number(e.target.value) || 0,
                        })
                      }
                      required
                    />
                  </FormField>
                </div>

                <div className="sm:col-span-2">
                  <FormField
                    id={`course-target-${index}`}
                    label="Target"
                    required
                  >
                    <Select
                      id={`course-target-${index}`}
                      value={course.target_grade}
                      onChange={(e) =>
                        updateCourse(index, { target_grade: e.target.value })
                      }
                    >
                      {activeScale.map((g) => (
                        <option key={g.grade} value={g.grade}>
                          {g.grade} ({g.points})
                        </option>
                      ))}
                    </Select>
                  </FormField>
                </div>

                <div className="sm:col-span-2">
                  <FormField
                    id={`course-hours-${index}`}
                    label="Hrs/wk"
                  >
                    <Input
                      id={`course-hours-${index}`}
                      type="number"
                      step="0.5"
                      min="0"
                      max="40"
                      value={course.allocated_weekly_hours ?? 0}
                      onChange={(e) =>
                        updateCourse(index, {
                          allocated_weekly_hours:
                            Number(e.target.value) || 0,
                        })
                      }
                    />
                  </FormField>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-hf-black">
                    <input
                      type="checkbox"
                      checked={Boolean(course.is_repeated)}
                      onChange={(e) =>
                        updateCourse(index, { is_repeated: e.target.checked })
                      }
                      className="h-4 w-4 accent-hf-blue"
                    />
                    <span>Repeated course</span>
                  </label>

                  {showActualGrades ? (
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`course-actual-${index}`}
                        className="text-xs font-semibold text-hf-black"
                      >
                        Actual Grade:
                      </label>
                      <select
                        id={`course-actual-${index}`}
                        value={course.actual_grade ?? ""}
                        onChange={(e) =>
                          updateCourse(index, {
                            actual_grade: e.target.value || null,
                          })
                        }
                        className="rounded-lg border border-hf-border bg-hf-white px-2.5 py-1 text-xs font-semibold text-hf-black"
                      >
                        <option value="">Not released</option>
                        {activeScale.map((g) => (
                          <option key={g.grade} value={g.grade}>
                            {g.grade} ({g.points})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}
                </div>

                {courses.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setCourses((prev) => prev.filter((_, i) => i !== index))
                    }
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Private Course Registration Form Upload */}
      <div className="space-y-2 rounded-xl border border-hf-border bg-hf-grey p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-hf-black">
              Course Registration Form (Optional, Private Reference)
            </p>
            <p className="text-xs text-neutral-600">
              Upload a PDF or image for your own and your mentor&apos;s
              reference. Not read automatically.
            </p>
          </div>
          {registrationPath ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleViewUploadedFile()}
            >
              View Uploaded File
            </Button>
          ) : null}
        </div>

        <input
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          disabled={uploadingFile}
          onChange={(e) => void handleFileUpload(e)}
          className="block w-full text-xs text-neutral-700 file:mr-3 file:rounded-lg file:border file:border-hf-black file:bg-hf-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-hf-black"
        />

        {uploadFeedback ? (
          <p className="text-xs font-medium text-hf-blue">{uploadFeedback}</p>
        ) : null}
      </div>
    </div>
  );
}
