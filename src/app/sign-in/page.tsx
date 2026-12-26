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
    "Your link expired or could not be verified. Request a new password reset link.",
};

const successMessages: Record<string, string> = {
  "password-reset":
    "Your password has been updated. Sign in with your new password.",
};

async function SignInContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const ctx = await getCurrentAuthContext();
  if (ctx) {
    if (ctx.user.must_change_password) {
      redirect("/change-password");
    }
    redirect(getHomeRouteForRole(ctx.user.role));
  }

  const params = await searchParams;
  const initialError = params.error ? errorMessages[params.error] : undefined;
  const initialSuccess = params.message
    ? successMessages[params.message]
    : undefined;

  return (
    <SignInForm initialError={initialError} initialSuccess={initialSuccess} />
  );
}

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-between bg-hf-white px-5 py-6">
      {/* Top Navigation */}
      <header className="flex items-center justify-between">
        <Link
          href="/"
          aria-label="Back to About"
          className="-ml-2 inline-flex min-h-[48px] items-center gap-1.5 px-2 text-xs font-bold text-hf-black transition-colors hover:text-hf-blue-dark"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          <span>About</span>
        </Link>

        <div className="flex items-center gap-2">
          <span
            className="inline-block h-2.5 w-2.5 rounded-full bg-hf-blue"
            aria-hidden="true"
          />
          <span className="text-xs font-bold uppercase tracking-widest text-hf-black">
            HIGHFLIERS
          </span>
        </div>
      </header>

      {/* Centered Sign-In Frame */}
      <main className="my-auto py-6">
        <Suspense
          fallback={
            <div className="h-[360px] w-full rounded-[20px] border border-hf-border bg-hf-grey p-6" />
          }
        >
          <SignInContent searchParams={searchParams} />
        </Suspense>
      </main>

      {/* Minimal Footer Help */}
      <footer className="text-center">
        <p className="text-sm font-medium text-hf-muted">
          Trouble signing in?{" "}
          <Link
            href="/#contact"
            className="font-bold text-hf-blue-dark underline"
          >
            Contact your host
          </Link>
        </p>
      </footer>
    </div>
  );
}
