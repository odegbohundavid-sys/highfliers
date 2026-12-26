import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { formatLagosDateTime } from "@/lib/date/lagos";
import { fetchPublicRegistrationStatus } from "@/lib/registration/status";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = {
  title: "Register",
  description: "Apply for the next HIGHFLIERS Academic Mentorship cohort.",
};

async function RegisterContent() {
  const status = await fetchPublicRegistrationStatus();

  if (!status.currently_open) {
    return (
      <Card tone="white" className="mx-auto max-w-xl border-hf-black">
        <CardHeader>
          <span className="inline-block w-fit rounded-lg bg-hf-grey px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
            Cohort {status.cohort}
          </span>
          <CardTitle className="text-2xl text-hf-black">
            Registration is currently closed.
          </CardTitle>
          <CardDescription>
            {status.opens_at
              ? `Opens: ${formatLagosDateTime(status.opens_at)} (WAT).`
              : "Check back later or contact the program host for the next cohort dates."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-hf-black px-5 py-2.5 text-sm font-semibold text-hf-white hover:bg-hf-muted"
          >
            Back to Home
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {status.closes_at ? (
        <div className="rounded-xl border border-hf-border bg-hf-white px-4 py-3 text-sm font-medium text-hf-black">
          Cohort {status.cohort} registration closes:{" "}
          <strong>{formatLagosDateTime(status.closes_at)} (WAT)</strong>
        </div>
      ) : null}

      <RegisterForm cohort={status.cohort} />
    </div>
  );
}

export default function RegisterPage() {
  return (
    <section className="min-h-[70vh] bg-hf-grey py-10 sm:py-14">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="mx-auto h-96 max-w-2xl rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <RegisterContent />
        </Suspense>
      </div>
    </section>
  );
}
