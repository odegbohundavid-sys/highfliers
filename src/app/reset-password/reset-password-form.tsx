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
  completePasswordResetAction,
  type ResetPasswordState,
} from "./actions";

const initialState: ResetPasswordState = { status: "idle" };

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(
    completePasswordResetAction,
    initialState
  );

  return (
    <Card tone="white" className="w-full max-w-md border-hf-black">
      <CardHeader>
        <CardTitle className="text-2xl text-hf-blue">
          Set New Password
        </CardTitle>
        <CardDescription>
          Choose a new password with at least 8 characters.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
          >
            {state.message}
          </div>
        ) : null}

        <form action={action} className="space-y-4">
          <FormField
            id="reset-password"
            label="New Password"
            hint="Minimum 8 characters"
            required
          >
            <Input
              id="reset-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </FormField>

          <FormField
            id="reset-confirm"
            label="Confirm New Password"
            required
          >
            <Input
              id="reset-confirm"
              name="confirm_password"
              type="password"
              autoComplete="new-password"
              minLength={8}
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
            {pending ? "Updating Password..." : "Update Password"}
          </Button>
        </form>

        <div className="pt-2 text-center">
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-hf-blue hover:underline"
          >
            Request a new reset link
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
