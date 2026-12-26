"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const portalLinks = [
  { href: "/dashboard", label: "Home" },
  { href: "/planner", label: "GPA & Courses" },
  { href: "/results", label: "Results & CGPA" },
  { href: "/reviews", label: "Sunday Review" },
  { href: "/sessions", label: "Sessions & Attendance" },
  { href: "/announcements", label: "Announcements" },
  { href: "/resources", label: "Resources" },
  { href: "/notifications", label: "Notifications" },
];

export function PortalNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Participant portal navigation"
      className="flex flex-wrap gap-2 rounded-2xl border border-hf-border bg-hf-white p-2"
    >
      {portalLinks.map((item) => {
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`min-h-[40px] inline-flex items-center rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              isActive
                ? "bg-hf-black text-hf-white"
                : "text-hf-black hover:bg-hf-grey"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
