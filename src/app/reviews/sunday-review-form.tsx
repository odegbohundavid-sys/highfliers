"use client";

import { useActionState } from "react";
import {
  Button,
  FormField,
  Input,
  Select,
  Textarea,
} from "@/components/ui";
import { submitSundayReviewAction, type SundayReviewState } from "./actions";

const initialState: SundayReviewState = { status: "idle" };

export function SundayReviewForm({
  defaultWeek,
  suggestedHours,
}: {
  defaultWeek: number;
  suggestedHours: number;
}) {
  const [state, action, pending] = useActionState(
    submitSundayReviewAction,
    initialState
  );

  return (
    <form action={action} className="space-y-4">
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

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="week_number" label="Program Week" required>
          <Select
            id="week_number"
            name="week_number"
            defaultValue={String(defaultWeek)}
            required
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((week) => (
              <option key={week} value={week}>
                Week {week}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField
          id="hours_achieved"
          label="Hours Achieved This Week"
          hint={`Logged this week: ${suggestedHours.toFixed(1)} hrs (Target: 12 hrs)`}
          required
        >
          <Input
            id="hours_achieved"
            name="hours_achieved"
            type="number"
            step="0.1"
            min="0"
            max="168"
            defaultValue={suggestedHours.toFixed(1)}
            required
          />
        </FormField>
      </div>

      <FormField
        id="work_completed"
        label="Work Completed"
        hint="Summarize the courses, topics, and practice problems you completed."
        required
      >
        <Textarea
          id="work_completed"
          name="work_completed"
          rows={4}
          placeholder="Completed 3 chapters of CHE 301, solved 2 past question sets..."
          required
        />
      </FormField>

      <div className="space-y-3 rounded-xl border border-hf-border bg-hf-grey p-4">
        <p className="text-sm font-semibold text-hf-black">
          Next Week&apos;s Top 3 Tasks
        </p>

        <FormField id="task_1" label="Task 1" required>
          <Input
            id="task_1"
            name="task_1"
            placeholder="First priority for next week"
            required
          />
        </FormField>

        <FormField id="task_2" label="Task 2" required>
          <Input
            id="task_2"
            name="task_2"
            placeholder="Second priority for next week"
            required
          />
        </FormField>

        <FormField id="task_3" label="Task 3" required>
          <Input
            id="task_3"
            name="task_3"
            placeholder="Third priority for next week"
            required
          />
        </FormField>
      </div>

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        disabled={pending}
      >
        {pending ? "Submitting Review..." : "Submit Sunday Review"}
      </Button>
    </form>
  );
}
