"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormField, Input } from "@/components/ui";
import { signInWithPasswordAction, type SignInActionState } from "./actions";

const initialState: SignInActionState = { status: "idle" };

export function SignInForm({
  initialError,
  initialSuccess,
}: {
  initialError?: string;
  initialSuccess?: string;
}) {
  const [state, action, pending] = useActionState(
    signInWithPasswordAction,
    initialState
  );

  const feedbackMessage =
    state.status !== "idle"
      ? state.message
      : initialError || initialSuccess;
  const isError =
    state.status === "error" ||
    (state.status === "idle" && Boolean(initialError));

  return (
    <div className="flex w-full flex-col gap-7">
      <div className="flex flex-col gap-2">
        <h1 className="font-heading text-[28px] font-bold leading-[34px] tracking-[-0.4px] text-hf-black">
          Welcome onboard
        </h1>
        <p className="text-base font-medium leading-6 text-hf-muted">
          Sign in with your approved email and password to access your
          mentorship portal.
        </p>
      </div>

      {/* Signature Thin Black Line Frame with Solid Terminal Dots */}
      <section
        aria-label="Email and password sign-in"
        className="relative flex flex-col gap-5 rounded-[20px] border border-hf-black bg-hf-white p-6"
      >
        <span
          className="absolute -top-[3.5px] left-4 h-1.5 w-1.5 rounded-full bg-hf-black"
          aria-hidden="true"
        />
        <span
          className="absolute -bottom-[3.5px] right-4 h-1.5 w-1.5 rounded-full bg-hf-black"
          aria-hidden="true"
        />

        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 shrink-0 bg-hf-black"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-hf-black">
              Account Sign-In
            </h2>
          </div>
        </div>

        {feedbackMessage ? (
          <div
            role="alert"
            className={`rounded-xl px-3.5 py-3 text-sm font-semibold text-hf-black ${
              isError ? "bg-status-red-bg" : "bg-status-green-bg"
            }`}
          >
            {feedbackMessage}
          </div>
        ) : null}

        <form action={action} className="space-y-4">
          <FormField id="password-email" label="Approved Email" required>
            <Input
              id="password-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@university.edu"
              required
              hasError={isError}
            />
          </FormField>

          <FormField id="password-input" label="Password" required>
            <Input
              id="password-input"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              required
              hasError={isError}
            />
          </FormField>

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-xs font-bold text-hf-blue-dark hover:underline"
            >
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={pending}
            className="inline-flex min-h-[56px] w-full cursor-pointer items-center justify-center rounded-[20px] bg-hf-black px-6 py-3 text-base font-semibold text-hf-white transition-colors hover:bg-hf-muted disabled:opacity-50"
          >
            {pending ? "Signing In..." : "Sign In"}
          </button>
        </form>

        <div className="flex items-start gap-2.5 rounded-[16px] bg-hf-grey p-3">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="mt-0.5 shrink-0 text-hf-muted"
            aria-hidden="true"
          >
            <path d="M12 2 4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3Z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
          <p className="text-sm font-medium text-hf-muted">
            Your seat is pre-linked to your approved email.
          </p>
        </div>
      </section>
    </div>
  );
}
