"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Footer } from "./footer";
import { Header } from "./header";

const STANDALONE_ROUTES = [
  "/sign-in",
  "/forgot-password",
  "/auth/confirm",
  "/reset-password",
  "/change-password",
  "/dashboard",
];

export function LayoutShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isStandalone = STANDALONE_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );

  if (isStandalone) {
    return <main className="min-h-full flex-1 bg-hf-white">{children}</main>;
  }

  return (
    <>
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
    </>
  );
}
