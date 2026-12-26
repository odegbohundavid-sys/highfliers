"use client";

import { useActionState, useState } from "react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
} from "@/components/ui";
import {
  sendMagicLinkAction,
  signInWithPasswordAction,
  type SignInActionState,
} from "./actions";

const initialState: SignInActionState = { status: "idle" };

export function SignInForm({ initialError }: { initialError?: string }) {
  const [mode, setMode] = useState<"magic" | "password">("magic");
  const [magicState, magicAction, magicPending] = useActionState(
    sendMagicLinkAction,
    initialState
  );
  const [passwordState, passwordAction, passwordPending] = useActionState(
    signInWithPasswordAction,
    initialState
  );

  const activeState = mode === "magic" ? magicState : passwordState;
  const feedbackMessage =
    activeState.status !== "idle" ? activeState.message : initialError;
  const isError =
    activeState.status === "error" ||
    (activeState.status === "idle" && Boolean(initialError));

  return (
    <Card tone="white" className="w-full max-w-md">
      <CardHeader>
        <span className="inline-block w-fit rounded-lg bg-hf-grey px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
          Member Portal
        </span>
        <CardTitle className="text-2xl text-hf-blue">
          Sign in to HIGHFLIERS
        </CardTitle>
        <CardDescription>
          Access is restricted to approved participant and mentor emails.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <div
          className="grid grid-cols-2 gap-2 rounded-xl bg-hf-grey p-1"
          role="tablist"
          aria-label="Sign-in method"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "magic"}
            onClick={() => setMode("magic")}
            className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
              mode === "magic"
                ? "bg-hf-black text-hf-white"
                : "text-hf-black hover:bg-hf-white"
            }`}
          >
            Email Link
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "password"}
            onClick={() => setMode("password")}
            className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
              mode === "password"
                ? "bg-hf-black text-hf-white"
                : "text-hf-black hover:bg-hf-white"
            }`}
          >
            Password
          </button>
        </div>

        {feedbackMessage ? (
          <div
            role="alert"
            className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
              isError
                ? "border-status-red bg-status-red-bg text-status-red"
                : "border-status-green bg-status-green-bg text-status-green"
            }`}
          >
            {feedbackMessage}
          </div>
        ) : null}

        {mode === "magic" ? (
          <form action={magicAction} className="space-y-4">
            <FormField
              id="magic-email"
              label="Approved Email"
              hint="We will send a one-time sign-in link to your inbox."
              required
            >
              <Input
                id="magic-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@university.edu"
                required
                hasError={isError}
              />
            </FormField>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={magicPending}
            >
              {magicPending ? "Sending Link..." : "Send Sign-In Link"}
            </Button>
          </form>
        ) : (
          <form action={passwordAction} className="space-y-4">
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

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={passwordPending}
            >
              {passwordPending ? "Signing In..." : "Sign In"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
