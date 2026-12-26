"use client";

import Link from "next/link";
import { useActionState } from "react";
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
  requestPasswordResetAction,
  type ForgotPasswordState,
} from "./actions";

const initialState: ForgotPasswordState = { status: "idle" };

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(
    requestPasswordResetAction,
    initialState
  );

  return (
    <Card tone="white" className="w-full max-w-md border-hf-black">
      <CardHeader>
        <CardTitle className="text-2xl text-hf-blue">
          Forgot Password
        </CardTitle>
        <CardDescription>
          Enter your approved email address to receive a password reset link.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {state.status !== "idle" && state.message ? (
          <div
            role="alert"
            className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
              state.status === "error"
                ? "border-status-red bg-status-red-bg text-status-red"
                : "border-status-green bg-status-green-bg text-status-green"
            }`}
          >
            {state.message}
          </div>
        ) : null}

        <form action={action} className="space-y-4">
          <FormField id="forgot-email" label="Email" required>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@university.edu"
              required
            />
          </FormField>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={pending}
          >
            {pending ? "Sending..." : "Send Reset Link"}
          </Button>
        </form>

        <div className="pt-2 text-center">
          <Link
            href="/sign-in"
            className="text-xs font-semibold text-hf-blue hover:underline"
          >
            ← Back to Sign In
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
