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
import { changePasswordAction, type ChangePasswordState } from "./actions";

const initialState: ChangePasswordState = { status: "idle" };

export function ChangePasswordForm({
  forced,
  homeHref,
}: {
  forced: boolean;
  homeHref: string;
}) {
  const [state, action, pending] = useActionState(
    changePasswordAction,
    initialState
  );

  return (
    <Card tone="white" className="w-full max-w-md border-hf-black">
      <CardHeader>
        <CardTitle className="text-2xl text-hf-blue">
          {forced ? "Password Change Required" : "Change Password"}
        </CardTitle>
        <CardDescription>
          {forced
            ? "You must set a new password (minimum 8 characters) before accessing your account."
            : "Update your account password. Minimum 8 characters."}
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
          {!forced ? (
            <FormField
              id="current-password"
              label="Current Password"
              required
            >
              <Input
                id="current-password"
                name="current_password"
                type="password"
                autoComplete="current-password"
                required
              />
            </FormField>
          ) : null}

          <FormField
            id="new-password"
            label="New Password"
            hint="Minimum 8 characters"
            required
          >
            <Input
              id="new-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </FormField>

          <FormField
            id="confirm-new-password"
            label="Confirm New Password"
            required
          >
            <Input
              id="confirm-new-password"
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
            {pending ? "Saving..." : "Save New Password"}
          </Button>
        </form>

        {!forced ? (
          <div className="pt-2 text-center">
            <Link
              href={homeHref}
              className="text-xs font-semibold text-hf-blue hover:underline"
            >
              ← Back to Portal
            </Link>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
