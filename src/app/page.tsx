import Link from "next/link";
import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  buttonClasses,
} from "@/components/ui";
import { formatLagosDateTime } from "@/lib/date/lagos";
import { fetchPublicRegistrationStatus } from "@/lib/registration/status";

const programGoals = [
  {
    title: "Clear Targets Each Session",
    description:
      "Every mentorship session focuses on concrete, measurable academic targets so you always know what to work on next.",
  },
  {
    title: "Consistent Study Habits",
    description:
      "Build a steady weekly reading rhythm that replaces last-minute cramming with sustainable daily progress.",
  },
  {
    title: "Study That Fits Real Life",
    description:
      "Design a realistic reading schedule that fits around lectures, business commitments, and other engagements.",
  },
  {
    title: "Progress Tracking & Support",
    description:
      "Track your weekly goals and receive timely check-ins and practical support when your schedule gets demanding.",
  },
  {
    title: "Learn From Those Ahead",
    description:
      "Connect directly with mentors and graduates who have walked the same academic path before you.",
  },
];

async function RegistrationCallout() {
  const status = await fetchPublicRegistrationStatus();

  if (status.currently_open) {
    return (
      <div className="space-y-2 pt-1">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/register"
            className={buttonClasses({ variant: "primary", size: "lg" })}
          >
            Register for Cohort {status.cohort}
          </Link>
          <Link
            href="/sign-in"
            className={buttonClasses({ variant: "outline", size: "lg" })}
          >
            Sign In
          </Link>
        </div>
        {status.closes_at ? (
          <p className="text-xs font-semibold text-hf-muted">
            Closes {formatLagosDateTime(status.closes_at)} (Africa/Lagos)
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3 pt-1">
      <p className="inline-block rounded-lg border border-hf-border bg-hf-grey px-3 py-1.5 text-xs font-bold text-hf-black">
        Registration is currently closed.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/sign-in"
          className={buttonClasses({ variant: "primary", size: "lg" })}
        >
          Sign In
        </Link>
        <Link
          href="/#goals"
          className={buttonClasses({ variant: "outline", size: "lg" })}
        >
          Explore Program Goals
        </Link>
      </div>
    </div>
  );
}

export default function AboutPage() {
  return (
    <div className="bg-hf-white">
      {/* About Section */}
      <section id="about" className="border-b border-hf-border bg-hf-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-6 lg:col-span-7">
              <span className="inline-block rounded-lg bg-hf-grey px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
                HIGHFLIERS
              </span>
              <h1 className="font-heading text-3xl font-extrabold leading-tight text-hf-blue sm:text-4xl lg:text-5xl">
                Academic Mentorship Built for Undergraduates
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-hf-black sm:text-lg">
                HIGHFLIERS is a 12-week virtual program that helps
                undergraduates set clear academic goals, build a reading habit
                that fits their schedules, and stay accountable.
              </p>
              <Suspense
                fallback={
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      href="/sign-in"
                      className={buttonClasses({
                        variant: "primary",
                        size: "lg",
                      })}
                    >
                      Sign In
                    </Link>
                  </div>
                }
              >
                <RegistrationCallout />
              </Suspense>
            </div>

            <div className="lg:col-span-5">
              <Card tone="black">
                <CardHeader>
                  <CardTitle className="text-hf-white">
                    Program Overview
                  </CardTitle>
                  <CardDescription className="text-neutral-300">
                    Structured, virtual, and low-data friendly
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="hf-square-list space-y-3 text-sm text-neutral-200">
                    <li>12-week guided virtual mentorship</li>
                    <li>Weekly academic targets and reading habit check-ins</li>
                    <li>Scheduled in Africa/Lagos (WAT)</li>
                  </ul>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Goals Section */}
      <section id="goals" className="border-b border-hf-border bg-hf-grey">
        <div className="mx-auto max-w-6xl space-y-10 px-4 py-12 sm:px-6 sm:py-16">
          <div className="max-w-2xl space-y-3">
            <span className="inline-block rounded-lg bg-hf-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
              Program Goals
            </span>
            <h2 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
              What You Will Build in 12 Weeks
            </h2>
            <p className="text-sm leading-relaxed text-hf-black sm:text-base">
              Practical structure designed around the real demands of
              undergraduate life.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {programGoals.map((goal) => (
              <Card key={goal.title} tone="white" className="flex flex-col">
                <CardHeader className="mb-2">
                  <div className="mb-3 flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 bg-hf-blue"
                      aria-hidden="true"
                    />
                    <CardTitle className="text-base text-hf-black">
                      {goal.title}
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-neutral-700">
                    {goal.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Meet Your Host Section */}
      <section id="host" className="border-b border-hf-border bg-hf-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <div
                className="flex aspect-[4/5] w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-hf-border bg-hf-grey p-6 text-center"
                role="img"
                aria-label="Photo space for Amoo Covenant Omobolanle"
              >
                <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-hf-black text-hf-white">
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle
                      cx="12"
                      cy="8"
                      r="4"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                    <path
                      d="M4 20C4 16.6863 7.58172 14 12 14C16.4183 14 20 16.6863 20 20"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                  </svg>
                </span>
                <p className="font-heading text-sm font-bold text-hf-black">
                  Host Photo Space
                </p>
                <p className="mt-1 text-xs text-neutral-600">
                  Amoo Covenant Omobolanle
                </p>
              </div>
            </div>

            <div className="space-y-5 lg:col-span-7">
              <span className="inline-block rounded-lg bg-hf-grey px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
                Meet Your Host
              </span>
              <h2 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
                Amoo Covenant Omobolanle
              </h2>
              <p className="text-base font-semibold text-hf-black">
                Chemical Engineer &bull; Best Graduating Female Student,
                Faculty of Technology (2025/2026)
              </p>
              <p className="text-sm leading-relaxed text-neutral-700 sm:text-base">
                As host of the HIGHFLIERS Academic Mentorship Program,
                Covenant brings firsthand experience navigating demanding
                engineering coursework while maintaining balance and excellence.
              </p>
              <Card tone="grey">
                <CardContent>
                  <ul className="hf-square-list space-y-2 text-sm text-hf-black">
                    <li>B.Sc. Chemical Engineering</li>
                    <li>
                      Best Graduating Female Student, Faculty of Technology
                      (2025/2026)
                    </li>
                    <li>Lead Mentor, HIGHFLIERS</li>
                  </ul>
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="bg-hf-grey">
        <div className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
          <div className="max-w-2xl space-y-3">
            <span className="inline-block rounded-lg bg-hf-white px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
              Contact
            </span>
            <h2 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
              Get in Touch
            </h2>
            <p className="text-sm leading-relaxed text-hf-black sm:text-base">
              Questions about the HIGHFLIERS mentorship program? Reach out
              through any of the channels below.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <Card tone="white">
              <CardHeader className="mb-2">
                <CardTitle className="text-base text-hf-blue">Email</CardTitle>
                <CardDescription>Program inquiries</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold text-hf-black">
                  hello@highfliers.example
                </p>
              </CardContent>
            </Card>

            <Card tone="white">
              <CardHeader className="mb-2">
                <CardTitle className="text-base text-hf-blue">
                  Phone Number
                </CardTitle>
                <CardDescription>Calls &amp; WhatsApp</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold text-hf-black">
                  +234 800 000 0000
                </p>
              </CardContent>
            </Card>

            <Card tone="white">
              <CardHeader className="mb-2">
                <CardTitle className="text-base text-hf-blue">
                  Social Media
                </CardTitle>
                <CardDescription>Updates &amp; announcements</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold text-hf-black">
                  @highfliers
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
