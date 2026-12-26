import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PortalNav } from "@/components/layout/portal-nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatusBadge,
} from "@/components/ui";
import { requireAuth } from "@/lib/auth/session";
import { getLagosWeekBounds } from "@/lib/date/lagos";
import { createClient } from "@/lib/supabase/server";
import type { Review, StudyLog } from "@/types/database";
import { SundayReviewForm } from "./sunday-review-form";

export const metadata: Metadata = {
  title: "Sunday Review",
};

const statusLabelMap = {
  green: "12h+ Target Met",
  amber: "8–11.9h",
  red: "Below 8h",
} as const;

async function ReviewsContent() {
  const { user, profile } = await requireAuth();
  if (user.role === "participant" && !profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  const supabase = await createClient();
  const { weekStartISO, weekEndISO } = getLagosWeekBounds();

  const [{ data: weekLogs }, { data: reviews }] = await Promise.all([
    supabase
      .from("study_logs")
      .select("duration_minutes")
      .eq("user_id", user.id)
      .gte("log_date", weekStartISO)
      .lte("log_date", weekEndISO)
      .returns<Pick<StudyLog, "duration_minutes">[]>(),
    supabase
      .from("reviews")
      .select("*")
      .eq("user_id", user.id)
      .order("week_number", { ascending: false })
      .returns<Review[]>(),
  ]);

  const totalMinutes = (weekLogs ?? []).reduce(
    (sum, item) => sum + item.duration_minutes,
    0
  );
  const suggestedHours = totalMinutes / 60;
  const highestWeek = reviews?.[0]?.week_number ?? 0;
  const defaultWeek = Math.min(highestWeek + 1, 12);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
          Sunday Review
        </h1>
        <p className="mt-1 text-sm text-neutral-700">
          Reflect on your weekly hours achieved, work completed, and top 3 tasks
          for next week.
        </p>
      </div>

      <PortalNav />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <Card tone="white">
            <CardHeader>
              <CardTitle>Submit Weekly Review</CardTitle>
              <CardDescription>
                Submitting for an existing week updates that week&apos;s review.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SundayReviewForm
                defaultWeek={defaultWeek}
                suggestedHours={suggestedHours}
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-6">
          <Card tone="white">
            <CardHeader>
              <CardTitle>Submitted Reviews</CardTitle>
              <CardDescription>
                Your past Sunday check-ins and mentor feedback.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {reviews && reviews.length > 0 ? (
                <div className="space-y-4">
                  {reviews.map((review) => (
                    <div
                      key={review.id}
                      className="rounded-xl border border-hf-border bg-hf-grey p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-heading text-base font-bold text-hf-black">
                          Week {review.week_number} •{" "}
                          {Number(review.hours_achieved).toFixed(1)} hrs
                        </span>
                        <StatusBadge
                          status={review.status}
                          label={statusLabelMap[review.status]}
                        />
                      </div>

                      {review.work_completed ? (
                        <p className="text-sm text-neutral-800">
                          {review.work_completed}
                        </p>
                      ) : null}

                      {Array.isArray(review.next_week_tasks) &&
                      review.next_week_tasks.length > 0 ? (
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                            Top 3 Tasks for Next Week
                          </p>
                          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm text-hf-black">
                            {review.next_week_tasks.map((task, idx) => (
                              <li key={idx}>{task}</li>
                            ))}
                          </ol>
                        </div>
                      ) : null}

                      {review.mentor_feedback ? (
                        <div className="rounded-lg border border-hf-blue/30 bg-hf-white p-3 text-sm">
                          <p className="text-xs font-bold uppercase tracking-wider text-hf-blue">
                            Mentor Feedback
                          </p>
                          <p className="mt-1 text-hf-black">
                            {review.mentor_feedback}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-neutral-600">
                  No Sunday reviews submitted yet.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ReviewsPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <ReviewsContent />
        </Suspense>
      </div>
    </section>
  );
}
