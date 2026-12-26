import type { Metadata } from "next";
import { ForgotPasswordForm } from "./forgot-password-form";

export const metadata: Metadata = {
  title: "Forgot Password",
  description: "Request a password reset link for HIGHFLIERS.",
};

export default function ForgotPasswordPage() {
  return (
    <section className="bg-hf-grey py-12 sm:py-16">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center px-4 sm:px-6">
        <ForgotPasswordForm />
      </div>
    </section>
  );
}
