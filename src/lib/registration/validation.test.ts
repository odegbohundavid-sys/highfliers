import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Application } from "@/types/database";
import {
  SUGGESTED_SCHOOL,
  applicationsToCsv,
  checkRateLimit,
  isRegistrationOpenNow,
  resetRateLimitStoreForTests,
  validateApplicationInput,
} from "./validation.ts";

const basePayload = {
  full_name: "Ada Lovelace",
  email: "ada@student.oauife.edu.ng",
  phone_whatsapp: "+2348012345678",
  school: SUGGESTED_SCHOOL,
  matric_number: "CHE/2023/001",
  faculty: "Technology",
  department: "Chemical Engineering",
  level: "300",
  cgpa: "4.45",
  courses_needing_help: "CHE 301, CHE 305",
  program_expectations: "Consistent weekly reading structure",
  main_challenge: "Time management during lab weeks",
  commits_12h_80pct: "yes",
  data_consent: "on",
  website: "",
};

describe("isRegistrationOpenNow", () => {
  const now = Date.parse("2026-12-26T18:00:00Z");

  it("returns false when switch is closed", () => {
    assert.equal(
      isRegistrationOpenNow(
        { is_open: false, opens_at: null, closes_at: null },
        now
      ),
      false
    );
  });

  it("returns true when switch is open and within window", () => {
    assert.equal(
      isRegistrationOpenNow(
        {
          is_open: true,
          opens_at: "2026-12-20T00:00:00Z",
          closes_at: "2027-01-10T23:59:59Z",
        },
        now
      ),
      true
    );
  });

  it("returns false when registration has not opened yet", () => {
    assert.equal(
      isRegistrationOpenNow(
        {
          is_open: true,
          opens_at: "2026-12-27T00:00:00Z",
          closes_at: "2027-01-10T23:59:59Z",
        },
        now
      ),
      false
    );
  });

  it("returns false when registration window is expired", () => {
    assert.equal(
      isRegistrationOpenNow(
        {
          is_open: true,
          opens_at: "2026-12-01T00:00:00Z",
          closes_at: "2026-12-25T23:59:59Z",
        },
        now
      ),
      false
    );
  });
});

describe("validateApplicationInput", () => {
  it("accepts a valid application including custom school and optional CGPA", () => {
    const res = validateApplicationInput({
      ...basePayload,
      school: "University of Ibadan",
      cgpa: "",
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.school, "University of Ibadan");
      assert.equal(res.data.cgpa, null);
      assert.equal(res.data.commits_12h_80pct, true);
    }
  });

  it("requires school", () => {
    const res = validateApplicationInput({
      ...basePayload,
      school: "",
    });
    assert.equal(res.ok, false);
  });

  it("rejects honeypot bot submissions", () => {
    const res = validateApplicationInput({
      ...basePayload,
      website: "https://spam.example",
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.isBot, true);
    }
  });

  it("requires data consent", () => {
    const res = validateApplicationInput({
      ...basePayload,
      data_consent: "",
    });
    assert.equal(res.ok, false);
  });
});

describe("checkRateLimit", () => {
  it("blocks requests exceeding the limit in the window", () => {
    resetRateLimitStoreForTests();
    const now = 1_000_000;
    assert.equal(checkRateLimit("ip:1", 2, 60_000, now), true);
    assert.equal(checkRateLimit("ip:1", 2, 60_000, now + 100), true);
    assert.equal(checkRateLimit("ip:1", 2, 60_000, now + 200), false);
    assert.equal(checkRateLimit("ip:1", 2, 60_000, now + 61_000), true);
  });
});

describe("applicationsToCsv", () => {
  it("includes school and neutralizes formula injection", () => {
    const sample: Application = {
      id: "1",
      cohort: 2,
      full_name: "=CMD()",
      email: "a@b.com",
      phone_whatsapp: "08012345678",
      school: "Obafemi Awolowo University",
      matric_number: "CSC/2023/010",
      faculty: "Technology",
      department: "Computer Science",
      level: 200,
      cgpa: 4.5,
      courses_needing_help: "CSC 201",
      program_expectations: "Mentorship",
      main_challenge: "Focus",
      commits_12h_80pct: true,
      data_consent: true,
      status: "pending",
      reviewed_by: null,
      reviewed_at: null,
      created_at: "2026-12-26T12:00:00Z",
      updated_at: "2026-12-26T12:00:00Z",
    };

    const csv = applicationsToCsv([sample]);
    assert.match(csv, /"School"/);
    assert.match(csv, /"Obafemi Awolowo University"/);
    assert.match(csv, /"'=CMD\(\)"/);
  });
});
