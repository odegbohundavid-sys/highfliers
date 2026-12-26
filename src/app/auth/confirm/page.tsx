import type { Metadata } from "next";
import { Suspense } from "react";
import { ConfirmRecoveryForm } from "./confirm-form";

export const metadata: Metadata = {
  title: "Confirm Reset",
  description: "Verify your password reset link.",
};

async function ConfirmContent({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  const params = await searchParams;
  return (
    <ConfirmRecoveryForm
      tokenHash={params.token_hash ?? ""}
      type={params.type ?? ""}
    />
  );
}

export default function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ token_hash?: string; type?: string }>;
}) {
  return (
    <section className="bg-hf-grey py-12 sm:py-16">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-64 w-full max-w-md rounded-2xl border border-hf-border bg-hf-white p-7" />
          }
        >
          <ConfirmContent searchParams={searchParams} />
        </Suspense>
      </div>
    </section>
  );
}
