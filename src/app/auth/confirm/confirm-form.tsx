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
} from "@/components/ui";
import { confirmRecoveryAction, type ConfirmRecoveryState } from "./actions";

const initialState: ConfirmRecoveryState = { status: "idle" };

export function ConfirmRecoveryForm({
  tokenHash,
  type,
}: {
  tokenHash: string;
  type: string;
}) {
  const [state, action, pending] = useActionState(
    confirmRecoveryAction,
    initialState
  );

  const isInvalidParams = !tokenHash || type !== "recovery";

  return (
    <Card tone="white" className="w-full max-w-md border-hf-black">
      <CardHeader>
        <CardTitle className="text-2xl text-hf-blue">
          Confirm Password Reset
        </CardTitle>
        <CardDescription>
          Click Continue to verify your reset link and set a new password.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {isInvalidParams || (state.status === "error" && state.message) ? (
          <div className="space-y-4">
            <div
              role="alert"
              className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
            >
              {state.message ||
                "This reset link is invalid, expired, or has already been used."}
            </div>
            <Link
              href="/forgot-password"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-hf-blue px-5 py-2.5 text-sm font-semibold text-hf-white hover:bg-hf-blue-hover"
            >
              Request Another Reset Link
            </Link>
          </div>
        ) : (
          <form action={action} className="space-y-4">
            <input type="hidden" name="token_hash" value={tokenHash} />
            <input type="hidden" name="type" value={type} />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={pending}
            >
              {pending ? "Verifying..." : "Continue"}
            </Button>
          </form>
        )}

        <div className="text-center">
          <Link
            href="/sign-in"
            className="text-xs font-semibold text-hf-muted hover:text-hf-black"
          >
            Back to Sign In
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
