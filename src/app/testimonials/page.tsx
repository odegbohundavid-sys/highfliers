import type { Metadata } from "next";
import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { Testimonial } from "@/types/database";

export const metadata: Metadata = {
  title: "Testimonials",
  description:
    "Stories and reflections from HIGHFLIERS Academic Mentorship Program participants.",
};

async function TestimonialsList() {
  const { url, isConfigured } = getSupabaseEnv();
  if (!isConfigured) {
    return (
      <Card tone="white" className="border-hf-black">
        <CardContent>
          <p className="text-sm font-medium text-hf-muted">
            Testimonials will appear here once published.
          </p>
        </CardContent>
      </Card>
    );
  }

  const supabase = await createClient();
  const { data: testimonials } = await supabase
    .from("testimonials")
    .select("*")
    .eq("is_published", true)
    .eq("consent_confirmed", true)
    .order("created_at", { ascending: false })
    .returns<Testimonial[]>();

  if (!testimonials || testimonials.length === 0) {
    return (
      <Card tone="white" className="border-hf-black">
        <CardHeader>
          <CardTitle className="text-lg text-hf-black">
            No testimonials published yet
          </CardTitle>
          <CardDescription>
            Participant stories with consent will appear here once published by
            the program host.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {testimonials.map((item) => {
        const photoUrl = item.photo_path
          ? `${url}/storage/v1/object/public/testimonials/${item.photo_path}`
          : null;

        return (
          <Card
            key={item.id}
            tone="white"
            className="flex flex-col justify-between border-hf-black"
          >
            <CardContent className="space-y-4">
              <p className="text-sm leading-relaxed text-hf-black">
                &ldquo;{item.quote}&rdquo;
              </p>

              <div className="flex items-center gap-3 border-t border-hf-border pt-4">
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoUrl}
                    alt={item.name}
                    className="h-11 w-11 rounded-full border border-hf-black object-cover"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-hf-blue text-sm font-bold text-hf-white"
                  >
                    {item.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="font-heading text-sm font-bold text-hf-black">
                    {item.name}
                  </p>
                  <p className="text-xs font-medium text-hf-muted">
                    {item.department_or_level}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

export default function TestimonialsPage() {
  return (
    <section className="min-h-[60vh] bg-hf-grey py-12 sm:py-16">
      <div className="mx-auto max-w-6xl space-y-8 px-4 sm:px-6">
        <div className="max-w-2xl space-y-3">
          <span className="inline-block rounded-lg bg-hf-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
            HIGHFLIERS
          </span>
          <h1 className="font-heading text-3xl font-extrabold text-hf-blue sm:text-4xl">
            Participant Testimonials
          </h1>
          <p className="text-sm leading-relaxed text-hf-muted sm:text-base">
            Verified reflections from mentorship participants who consented to
            share their experience.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="h-48 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <TestimonialsList />
        </Suspense>
      </div>
    </section>
  );
}
