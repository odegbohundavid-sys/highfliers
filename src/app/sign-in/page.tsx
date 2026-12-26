import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  getCurrentAuthContext,
  getHomeRouteForRole,
} from "@/lib/auth/session";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to the HIGHFLIERS Academic Mentorship Portal.",
};

const errorMessages: Record<string, string> = {
  "not-approved":
    "This email is not on the approved HIGHFLIERS list or your account is inactive.",
  "auth-failed":
    "Your sign-in link expired or could not be verified. Request a new link.",
};

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const ctx = await getCurrentAuthContext();
  if (ctx) {
    redirect(getHomeRouteForRole(ctx.user.role));
  }

  const params = await searchParams;
  const initialError = params.error ? errorMessages[params.error] : undefined;

  return <SignInForm initialError={initialError} />;
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <section className="bg-hf-grey py-12 sm:py-16">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-6 px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-[360px] w-full max-w-md rounded-2xl border border-hf-border bg-hf-white p-7" />
          }
        >
          <SignInContent searchParams={searchParams} />
        </Suspense>

        <p className="text-center text-xs text-neutral-600">
          Need help getting on the approved list?{" "}
          <Link
            href="/#contact"
            className="font-semibold text-hf-blue hover:underline"
          >
            Contact the program host
          </Link>
        </p>
      </div>
    </section>
  );
}
