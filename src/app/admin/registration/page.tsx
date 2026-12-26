import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { toLagosDateTimeLocal } from "@/lib/date/lagos";
import { createClient } from "@/lib/supabase/server";
import type { Application, ProgramSetting } from "@/types/database";
import { RegistrationAdminClient } from "./registration-admin-client";

export const metadata: Metadata = {
  title: "Cohort Registration",
};

async function RegistrationAdminContent() {
  await requireAdmin();
  const supabase = await createClient();

  const [{ data: settings }, { data: applications }] = await Promise.all([
    supabase
      .from("program_settings")
      .select(
        "registration_cohort, registration_is_open, registration_opens_at, registration_closes_at"
      )
      .eq("id", 1)
      .maybeSingle<
        Pick<
          ProgramSetting,
          | "registration_cohort"
          | "registration_is_open"
          | "registration_opens_at"
          | "registration_closes_at"
        >
      >(),
    supabase
      .from("applications")
      .select("*")
      .order("created_at", { ascending: false })
      .returns<Application[]>(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="text-xs font-semibold uppercase tracking-wider text-hf-blue hover:underline"
          >
            ← Back to Admin Dashboard
          </Link>
          <h1 className="mt-2 font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
            Cohort Registration
          </h1>
        </div>
        <Link
          href="/register"
          className="text-sm font-semibold text-hf-blue hover:underline"
        >
          View Public Form →
        </Link>
      </div>

      <RegistrationAdminClient
        initialSettings={{
          cohort: settings?.registration_cohort ?? 2,
          isOpen: Boolean(settings?.registration_is_open),
          opensAtLocal: toLagosDateTimeLocal(
            settings?.registration_opens_at ?? null
          ),
          closesAtLocal: toLagosDateTimeLocal(
            settings?.registration_closes_at ?? null
          ),
        }}
        initialApplications={applications ?? []}
      />
    </div>
  );
}

export default function AdminRegistrationPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-96 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <RegistrationAdminContent />
        </Suspense>
      </div>
    </section>
  );
}
