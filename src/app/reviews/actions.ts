"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export interface SundayReviewState {
  status: "idle" | "error" | "success";
  message?: string;
}

export async function submitSundayReviewAction(
  _prevState: SundayReviewState,
  formData: FormData
): Promise<SundayReviewState> {
  const { user } = await requireAuth();

  const weekNumber = Number(formData.get("week_number"));
  const hoursAchieved = Number(formData.get("hours_achieved"));
  const workCompleted = String(formData.get("work_completed") ?? "").trim();
  const task1 = String(formData.get("task_1") ?? "").trim();
  const task2 = String(formData.get("task_2") ?? "").trim();
  const task3 = String(formData.get("task_3") ?? "").trim();

  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 12) {
    return { status: "error", message: "Select a valid week (1–12)." };
  }
  if (Number.isNaN(hoursAchieved) || hoursAchieved < 0 || hoursAchieved > 168) {
    return {
      status: "error",
      message: "Enter valid hours achieved (0–168).",
    };
  }
  if (!workCompleted) {
    return {
      status: "error",
      message: "Describe the work you completed this week.",
    };
  }
  if (!task1 || !task2 || !task3) {
    return {
      status: "error",
      message: "Enter all 3 top tasks for next week.",
    };
  }

  const nextWeekTasks = [task1, task2, task3];
  const status = hoursAchieved >= 12 ? "green" : hoursAchieved >= 8 ? "amber" : "red";

  const supabase = await createClient();
  const { error } = await supabase.from("reviews").upsert(
    {
      user_id: user.id,
      week_number: weekNumber,
      hours_achieved: Number(hoursAchieved.toFixed(2)),
      work_completed: workCompleted,
      next_week_tasks: nextWeekTasks,
      summary: workCompleted,
      status,
      submitted_at: new Date().toISOString(),
    },
    { onConflict: "user_id,week_number" }
  );

  if (error) {
    return {
      status: "error",
      message: "Could not submit your Sunday review. Try again.",
    };
  }

  revalidatePath("/reviews");
  revalidatePath("/dashboard");

  return {
    status: "success",
    message: `Week ${weekNumber} Sunday review saved.`,
  };
}
