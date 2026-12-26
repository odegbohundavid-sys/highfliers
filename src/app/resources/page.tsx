import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PortalNav } from "@/components/layout/portal-nav";
import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Resource } from "@/types/database";
import { ResourcesClient } from "./resources-client";

export const metadata: Metadata = {
  title: "Resource Library",
};

async function ResourcesContent() {
  const { user, profile } = await requireAuth();
  if (user.role === "participant" && !profile?.onboarding_completed) {
    redirect("/onboarding");
  }

  const supabase = await createClient();
  const { data: resources } = await supabase
    .from("resources")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<Resource[]>();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
            Resource Library
          </h1>
          <p className="mt-1 text-sm text-neutral-700">
            Books, teachings, and study materials stored privately for signed-in
            members.
          </p>
        </div>

        {user.role === "admin" ? (
          <Link
            href="/admin"
            className="text-sm font-semibold text-hf-blue hover:underline"
          >
            ← Back to Admin Dashboard
          </Link>
        ) : null}
      </div>

      {user.role !== "admin" ? <PortalNav /> : null}

      <ResourcesClient
        userId={user.id}
        isAdmin={user.role === "admin"}
        initialResources={resources ?? []}
      />
    </div>
  );
}

export default function ResourcesPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <ResourcesContent />
        </Suspense>
      </div>
    </section>
  );
}
