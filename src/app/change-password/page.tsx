import type { Metadata } from "next";
import { Suspense } from "react";
import { getHomeRouteForRole, requireAuth } from "@/lib/auth/session";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = {
  title: "Change Password",
  description: "Update your HIGHFLIERS account password.",
};

async function ChangePasswordContent() {
  const { user } = await requireAuth({ allowForcedPasswordChange: true });

  return (
    <ChangePasswordForm
      forced={user.must_change_password}
      homeHref={getHomeRouteForRole(user.role)}
    />
  );
}

export default function ChangePasswordPage() {
  return (
    <section className="bg-hf-grey py-12 sm:py-16">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-72 w-full max-w-md rounded-2xl border border-hf-border bg-hf-white p-7" />
          }
        >
          <ChangePasswordContent />
        </Suspense>
      </div>
    </section>
  );
}
