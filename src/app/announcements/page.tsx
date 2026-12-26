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
} from "@/components/ui";
import { requireAuth } from "@/lib/auth/session";
import { formatLagosDateTime } from "@/lib/date/lagos";
import { createClient } from "@/lib/supabase/server";
import type { Announcement } from "@/types/database";

export const metadata: Metadata = {
  title: "Announcements",
};

async function AnnouncementsContent() {
  const { user, profile } = await requireAuth();
  if (user.role === "participant" && !profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  const supabase = await createClient();
  const { data: announcements } = await supabase
    .from("announcements")
    .select("*")
    .order("is_pinned", { ascending: false })
    .order("published_at", { ascending: false })
    .returns<Announcement[]>();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
          Announcements
        </h1>
        <p className="mt-1 text-sm text-neutral-700">
          Program updates, reminders, and important notices from your host.
        </p>
      </div>

      <PortalNav />

      {announcements && announcements.length > 0 ? (
        <div className="space-y-4">
          {announcements.map((item) => (
            <Card key={item.id} tone="white">
              <CardHeader className="mb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-lg text-hf-black">
                    {item.title}
                  </CardTitle>
                  {item.is_pinned ? (
                    <span className="rounded-lg bg-hf-blue px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-hf-white">
                      Pinned
                    </span>
                  ) : null}
                </div>
                <CardDescription>
                  {formatLagosDateTime(item.published_at)}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-800">
                  {item.body}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card tone="white">
          <CardContent>
            <p className="text-sm text-neutral-600">
              No announcements have been posted yet.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function AnnouncementsPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-64 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <AnnouncementsContent />
        </Suspense>
      </div>
    </section>
  );
}
