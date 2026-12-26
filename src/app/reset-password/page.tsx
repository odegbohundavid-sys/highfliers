import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { RECOVERY_COOKIE_NAME } from "@/lib/auth/password";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = {
  title: "Reset Password",
  description: "Set a new password for your HIGHFLIERS account.",
};

async function ResetPasswordContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const cookieStore = await cookies();
  const verifiedUserId = cookieStore.get(RECOVERY_COOKIE_NAME)?.value;

  const hasVerifiedRecovery =
    Boolean(user) && Boolean(verifiedUserId) && verifiedUserId === user?.id;

  if (!hasVerifiedRecovery) {
    return (
      <Card tone="white" className="w-full max-w-md border-hf-black">
        <CardHeader>
          <CardTitle className="text-2xl text-hf-blue">
            Reset Link Required
          </CardTitle>
          <CardDescription>
            Only a verified password reset link can reset your password without
            your current password.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Link
            href="/forgot-password"
            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-hf-blue px-5 py-2.5 text-sm font-semibold text-hf-white hover:bg-hf-blue-hover"
          >
            Request Reset Link
          </Link>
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

  return <ResetPasswordForm />;
}

export default function ResetPasswordPage() {
  return (
    <section className="bg-hf-grey py-12 sm:py-16">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-72 w-full max-w-md rounded-2xl border border-hf-border bg-hf-white p-7" />
          }
        >
          <ResetPasswordContent />
        </Suspense>
      </div>
    </section>
  );
}
