import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How HIGHFLIERS collects, uses, and protects application and mentorship data.",
};

export default function PrivacyPage() {
  return (
    <section className="bg-hf-grey py-12 sm:py-16">
      <div className="mx-auto max-w-3xl space-y-6 px-4 sm:px-6">
        <div className="space-y-2">
          <span className="inline-block rounded-lg bg-hf-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
            Privacy &amp; Data Use
          </span>
          <h1 className="font-heading text-3xl font-extrabold text-hf-blue">
            Privacy Policy
          </h1>
          <p className="text-sm text-hf-muted">
            Applies to HIGHFLIERS cohort applications and active mentorship
            accounts.
          </p>
        </div>

        <Card tone="white" className="border-hf-black">
          <CardHeader>
            <CardTitle>1. Cohort Applications</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-neutral-800">
            <p>
              When you apply for a HIGHFLIERS cohort on{" "}
              <code className="rounded bg-hf-grey px-1.5 py-0.5 text-xs">
                /register
              </code>
              , we collect your full name, email address, phone/WhatsApp number,
              school/institution, matric number, faculty, department, level,
              optional CGPA, courses needing help, program expectations, main
              academic challenge, and weekly time commitment.
            </p>
            <p>
              Application records are protected by Row-Level Security and can
              only be viewed by program administrators for selection, cohort
              placement, and onboarding communication. We never publicly display
              who has applied.
            </p>
          </CardContent>
        </Card>

        <Card tone="white" className="border-hf-black">
          <CardHeader>
            <CardTitle>2. Active Mentorship &amp; Study Tracking</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-neutral-800">
            <p>
              If accepted, your profile, semester goals, course registration
              reference uploads, past semester result files and grades, CGPA
              targets, study logs, Sunday reviews, and session attendance are
              stored in private tables and private storage buckets protected by
              Row-Level Security. Only you and program administrators can view
              your results, verify them, and leave review comments.
            </p>
            <p>
              Testimonials are never published without your explicit consent.
            </p>
          </CardContent>
        </Card>

        <Card tone="white" className="border-hf-black">
          <CardHeader>
            <CardTitle>3. Retention &amp; Contact</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-neutral-800">
            <p>
              You may request correction or deletion of your application or
              mentorship data at any time by contacting the program host via{" "}
              <Link
                href="/#contact"
                className="font-semibold text-hf-blue hover:underline"
              >
                the contact section
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
