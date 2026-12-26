"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClasses } from "@/components/ui/button";

const navLinks = [
  { href: "/#about", label: "About" },
  { href: "/#goals", label: "Goals" },
  { href: "/#host", label: "Meet Your Host" },
  { href: "/testimonials", label: "Testimonials" },
  { href: "/#contact", label: "Contact" },
];

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-neutral-800 bg-hf-black text-hf-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hf-blue"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-hf-blue text-hf-white"
            aria-hidden="true"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M4 18L12 5L20 18H15.5L12 12L8.5 18H4Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <span className="flex flex-col">
            <span className="font-heading text-base font-extrabold tracking-tight text-hf-white sm:text-lg">
              HIGHFLIERS
            </span>
            <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              Academic Mentorship
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex" aria-label="Primary">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-sm font-semibold text-hf-white transition-colors hover:text-hf-blue"
            >
              {item.label}
            </Link>
          ))}
          <Link
            href="/sign-in"
            className={buttonClasses({ variant: "primary", size: "sm" })}
          >
            Sign In
          </Link>
        </nav>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-700 bg-hf-black text-hf-white hover:border-hf-blue md:hidden"
        >
          {menuOpen ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M6 6L18 18M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 7H20M4 12H20M4 17H20"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
          )}
        </button>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="border-t border-neutral-800 bg-hf-black px-4 py-4 md:hidden"
        >
          <div className="flex flex-col gap-3">
            {navLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-hf-white hover:bg-neutral-900"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/sign-in"
              onClick={() => setMenuOpen(false)}
              className={buttonClasses({
                variant: "primary",
                size: "md",
                fullWidth: true,
              })}
            >
              Sign In
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
