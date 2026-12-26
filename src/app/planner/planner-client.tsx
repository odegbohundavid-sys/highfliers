"use client";

import { useActionState } from "react";
import { SemesterPlannerFields } from "@/components/planner/semester-planner-fields";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui";
import type { Goal, GradeScaleEntry } from "@/types/database";
import { saveSemesterPlannerAction, type PlannerSaveState } from "./actions";

const initialState: PlannerSaveState = { status: "idle" };

export function PlannerClient({
  userId,
  gradeScale,
  activeGoal,
  weeklyHoursBudget,
}: {
  userId: string;
  gradeScale: GradeScaleEntry[];
  activeGoal: Goal | null;
  weeklyHoursBudget: number;
}) {
  const [state, action, pending] = useActionState(
    saveSemesterPlannerAction,
    initialState
  );

  return (
    <Card tone="white">
      <CardHeader>
        <CardTitle>Semester Courses, GPA &amp; Study Split</CardTitle>
        <CardDescription>
          Manage your courses, adjust weekly study hours per course, upload your
          course registration form, and enter actual grades when results are
          released.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="space-y-5">
          {state.status !== "idle" && state.message ? (
            <div
              role="alert"
              className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
                state.status === "error"
                  ? "border-status-red bg-status-red-bg text-status-red"
                  : "border-status-green bg-status-green-bg text-status-green"
              }`}
            >
              {state.message}
            </div>
          ) : null}

          <SemesterPlannerFields
            userId={userId}
            gradeScale={gradeScale}
            initialCourses={activeGoal?.courses ?? []}
            initialTargetGpa={
              activeGoal?.target_gpa ?? activeGoal?.target_cgpa ?? null
            }
            initialCurrentCgpa={activeGoal?.current_cgpa ?? null}
            initialCompletedUnits={activeGoal?.completed_units ?? null}
            initialRegistrationPath={activeGoal?.registration_form_path ?? null}
            weeklyHoursBudget={weeklyHoursBudget}
            showActualGrades
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={pending}
          >
            {pending ? "Saving Planner..." : "Save Semester Plan"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
