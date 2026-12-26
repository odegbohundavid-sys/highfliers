"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Footer() {
  const pathname = usePathname();
  const isSignInPage = pathname === "/sign-in";

  return (
    <footer className="border-t border-neutral-800 bg-hf-black text-hf-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div
          className={`grid gap-8 sm:grid-cols-2 ${
            isSignInPage ? "lg:grid-cols-2" : "lg:grid-cols-3"
          }`}
        >
          <div className="space-y-2">
            <p className="font-heading text-base font-extrabold tracking-tight text-hf-white">
              HIGHFLIERS
            </p>
            <p className="text-sm leading-relaxed text-neutral-300">
              Academic Mentorship Program. 12-week virtual mentorship for
              undergraduates.
            </p>
          </div>

          {!isSignInPage ? (
            <div className="space-y-2">
              <p className="font-heading text-xs font-bold uppercase tracking-wider text-hf-blue">
                Program Details
              </p>
              <ul className="space-y-1.5 text-sm text-neutral-300">
                <li>Duration: 12 Weeks (Virtual)</li>
                <li>Timezone: Africa/Lagos (WAT)</li>
              </ul>
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="font-heading text-xs font-bold uppercase tracking-wider text-hf-blue">
              Quick Links
            </p>
            <ul className="space-y-1.5 text-sm">
              <li>
                <Link
                  href="/#about"
                  className="text-neutral-300 transition-colors hover:text-hf-blue"
                >
                  About the Program
                </Link>
              </li>
              <li>
                <Link
                  href="/#goals"
                  className="text-neutral-300 transition-colors hover:text-hf-blue"
                >
                  Program Goals
                </Link>
              </li>
              <li>
                <Link
                  href="/#host"
                  className="text-neutral-300 transition-colors hover:text-hf-blue"
                >
                  Meet Your Host
                </Link>
              </li>
              <li>
                <Link
                  href="/testimonials"
                  className="text-neutral-300 transition-colors hover:text-hf-blue"
                >
                  Testimonials
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-neutral-300 transition-colors hover:text-hf-blue"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/#contact"
                  className="text-neutral-300 transition-colors hover:text-hf-blue"
                >
                  Contact
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-neutral-800 pt-6 text-xs text-neutral-400 sm:flex-row sm:items-center sm:justify-between">
          <p>HIGHFLIERS Academic Mentorship Program</p>
          <p>Low-data PWA • Africa/Lagos</p>
        </div>
      </div>
    </footer>
  );
}
