import type { Application, RegistrationStatus } from "@/types/database";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_LEVELS = new Set([100, 200, 300, 400, 500, 600]);

export const SUGGESTED_SCHOOL = "Obafemi Awolowo University";

export function isRegistrationOpenNow(
  status: Pick<RegistrationStatus, "is_open" | "opens_at" | "closes_at"> | null,
  nowMs: number = Date.now()
): boolean {
  if (!status || !status.is_open) {
    return false;
  }

  if (status.opens_at) {
    const opensMs = new Date(status.opens_at).getTime();
    if (!Number.isNaN(opensMs) && nowMs < opensMs) {
      return false;
    }
  }

  if (status.closes_at) {
    const closesMs = new Date(status.closes_at).getTime();
    if (!Number.isNaN(closesMs) && nowMs > closesMs) {
      return false;
    }
  }

  return true;
}

export interface ValidatedApplicationInput {
  full_name: string;
  email: string;
  phone_whatsapp: string;
  school: string;
  matric_number: string;
  faculty: string;
  department: string;
  level: number;
  cgpa: number | null;
  courses_needing_help: string;
  program_expectations: string;
  main_challenge: string;
  commits_12h_80pct: boolean;
  data_consent: true;
}

export function validateApplicationInput(
  raw: Record<string, unknown>
):
  | { ok: true; data: ValidatedApplicationInput }
  | { ok: false; message: string; isBot?: boolean } {
  const honeypot = String(raw.website ?? "").trim();
  if (honeypot.length > 0) {
    return {
      ok: false,
      message: "Submission rejected.",
      isBot: true,
    };
  }

  const full_name = String(raw.full_name ?? "").trim();
  const email = String(raw.email ?? "").trim().toLowerCase();
  const phone_whatsapp = String(raw.phone_whatsapp ?? "").trim();
  const school = String(raw.school ?? "").trim();
  const matric_number = String(raw.matric_number ?? "").trim();
  const faculty = String(raw.faculty ?? "").trim();
  const department = String(raw.department ?? "").trim();
  const level = Number(raw.level);
  const cgpaRaw = String(raw.cgpa ?? "").trim();
  const courses_needing_help = String(raw.courses_needing_help ?? "").trim();
  const program_expectations = String(raw.program_expectations ?? "").trim();
  const main_challenge = String(raw.main_challenge ?? "").trim();
  const commitmentRaw = String(raw.commits_12h_80pct ?? "").trim().toLowerCase();
  const dataConsentRaw = raw.data_consent;

  if (!full_name || full_name.length < 2) {
    return { ok: false, message: "Enter your full name." };
  }
  if (!EMAIL_REGEX.test(email)) {
    return { ok: false, message: "Enter a valid email address." };
  }
  if (!phone_whatsapp || phone_whatsapp.length < 7) {
    return { ok: false, message: "Enter a valid phone / WhatsApp number." };
  }
  if (!school || school.length < 2) {
    return { ok: false, message: "Enter your school or institution." };
  }
  if (!matric_number || matric_number.length < 3) {
    return { ok: false, message: "Enter your matric number." };
  }
  if (!faculty) {
    return { ok: false, message: "Enter your faculty." };
  }
  if (!department) {
    return { ok: false, message: "Enter your department." };
  }
  if (!VALID_LEVELS.has(level)) {
    return { ok: false, message: "Select a valid academic level (100–600)." };
  }

  let cgpa: number | null = null;
  if (cgpaRaw !== "") {
    const parsedCgpa = Number(cgpaRaw);
    if (Number.isNaN(parsedCgpa) || parsedCgpa < 0 || parsedCgpa > 5) {
      return {
        ok: false,
        message: "CGPA must be between 0.00 and 5.00 (or leave blank).",
      };
    }
    cgpa = Math.round((parsedCgpa + Number.EPSILON) * 100) / 100;
  }

  if (!courses_needing_help) {
    return {
      ok: false,
      message: "List the courses you need the most help with.",
    };
  }
  if (!program_expectations) {
    return {
      ok: false,
      message: "Share what you want from the program.",
    };
  }
  if (!main_challenge) {
    return {
      ok: false,
      message: "Share your main academic challenge.",
    };
  }

  if (commitmentRaw !== "yes" && commitmentRaw !== "no") {
    return {
      ok: false,
      message:
        "Select Yes or No for the 12-hour weekly study and 80% attendance commitment.",
    };
  }

  const dataConsent =
    dataConsentRaw === true ||
    dataConsentRaw === "on" ||
    dataConsentRaw === "true";

  if (!dataConsent) {
    return {
      ok: false,
      message: "You must consent to the privacy policy to submit.",
    };
  }

  return {
    ok: true,
    data: {
      full_name,
      email,
      phone_whatsapp,
      school,
      matric_number,
      faculty,
      department,
      level,
      cgpa,
      courses_needing_help,
      program_expectations,
      main_challenge,
      commits_12h_80pct: commitmentRaw === "yes",
      data_consent: true,
    },
  };
}

// ---------------------------------------------------------------------------
// Sliding-window Rate Limiter (Server-side spam protection)
// ---------------------------------------------------------------------------

const rateLimitStore = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests: number = 5,
  windowMs: number = 15 * 60 * 1000,
  nowMs: number = Date.now()
): boolean {
  const timestamps = (rateLimitStore.get(key) ?? []).filter(
    (t) => nowMs - t < windowMs
  );

  if (timestamps.length >= maxRequests) {
    rateLimitStore.set(key, timestamps);
    return false;
  }

  timestamps.push(nowMs);
  rateLimitStore.set(key, timestamps);
  return true;
}

export function resetRateLimitStoreForTests() {
  rateLimitStore.clear();
}

// ---------------------------------------------------------------------------
// CSV Export Helpers
// ---------------------------------------------------------------------------

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Prevent CSV formula injection in Excel / Google Sheets
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function applicationsToCsv(rows: Application[]): string {
  const headers = [
    "Cohort",
    "Status",
    "Full Name",
    "Email",
    "Phone/WhatsApp",
    "School",
    "Matric Number",
    "Faculty",
    "Department",
    "Level",
    "CGPA",
    "Courses Needing Help",
    "What They Want",
    "Main Challenge",
    "Commits 12h & 80%",
    "Submitted At",
  ];

  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((a) =>
      [
        a.cohort,
        a.status,
        a.full_name,
        a.email,
        a.phone_whatsapp,
        a.school,
        a.matric_number,
        a.faculty,
        a.department,
        a.level,
        a.cgpa ?? "",
        a.courses_needing_help,
        a.program_expectations,
        a.main_challenge,
        a.commits_12h_80pct ? "Yes" : "No",
        a.created_at,
      ]
        .map(escapeCsvCell)
        .join(",")
    ),
  ];

  return lines.join("\r\n");
}
