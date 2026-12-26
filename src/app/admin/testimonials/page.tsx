import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Testimonial } from "@/types/database";
import { TestimonialsAdminClient } from "./testimonials-admin-client";

export const metadata: Metadata = {
  title: "Manage Testimonials",
};

async function TestimonialsAdminContent() {
  await requireAdmin();
  const supabase = await createClient();

  const { data: testimonials } = await supabase
    .from("testimonials")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<Testimonial[]>();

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
            Manage Testimonials
          </h1>
        </div>
        <Link
          href="/testimonials"
          className="text-sm font-semibold text-hf-blue hover:underline"
        >
          View Public Page →
        </Link>
      </div>

      <TestimonialsAdminClient initialTestimonials={testimonials ?? []} />
    </div>
  );
}

export default function AdminTestimonialsPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-64 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <TestimonialsAdminContent />
        </Suspense>
      </div>
    </section>
  );
}
