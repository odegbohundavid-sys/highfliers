import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_GRADE_SCALE } from "./calculator.ts";
import {
  buildExamPrepPlan,
  calculateCumulativeResults,
  calculateSemesterGpa,
} from "./results.ts";

describe("calculateSemesterGpa", () => {
  it("calculates GPA to 2 decimal places and handles empty courses", () => {
    assert.equal(calculateSemesterGpa([], DEFAULT_GRADE_SCALE).gpa, 0);

    const res = calculateSemesterGpa(
      [
        { code: "CHE 201", units: 3, grade: "A" }, // 15
        { code: "CHE 203", units: 3, grade: "F" }, // 0
      ],
      DEFAULT_GRADE_SCALE
    );
    assert.equal(res.totalUnits, 6);
    assert.equal(res.totalPoints, 15);
    assert.equal(res.gpa, 2.5);
  });
});

describe("calculateCumulativeResults", () => {
  const semesters = [
    {
      id: "sem-1",
      semester_label: "2024/2025 Harmattan",
      level: 200,
      courses: [
        { code: "CHE 201", title: "Thermo", units: 3, grade: "F" }, // 0
        { code: "MTH 201", title: "Calc", units: 3, grade: "A" }, // 15
      ],
    },
    {
      id: "sem-2",
      semester_label: "2024/2025 Rain",
      level: 200,
      courses: [
        {
          code: "CHE 201",
          title: "Thermo",
          units: 3,
          grade: "B",
          is_repeated: true,
        }, // 12
        { code: "CHE 204", title: "Fluids", units: 3, grade: "F" }, // 0 (still failed)
      ],
    },
  ];

  it("replaces repeated course under latest_replaces policy and tracks outstanding failed courses", () => {
    const res = calculateCumulativeResults(
      semesters,
      DEFAULT_GRADE_SCALE,
      "latest_replaces",
      15,
      4.2
    );

    // MTH 201 (3*5=15) + CHE 201 latest B (3*4=12) + CHE 204 F (3*0=0) = 27 / 9 = 3.00
    assert.equal(res.unitsCompleted, 9);
    assert.equal(res.pointsEarned, 27);
    assert.equal(res.overallCgpa, 3.0);
    assert.equal(res.outstandingFailedCourses.length, 1);
    assert.equal(res.outstandingFailedCourses[0].code, "CHE 204");

    // Needed on remaining 6 units: (4.2 * 15 - 27) / 6 = (63 - 27) / 6 = 6.00 > 5.00 -> unreachable
    assert.equal(res.unitsRemaining, 6);
    assert.equal(res.neededGpa, 6);
    assert.equal(res.targetReachable, false);
    // Highest possible: (27 + 6*5) / 15 = 57 / 15 = 3.80
    assert.equal(res.highestPossibleCgpa, 3.8);
  });

  it("counts all attempts under all_attempts_count policy", () => {
    const res = calculateCumulativeResults(
      semesters,
      DEFAULT_GRADE_SCALE,
      "all_attempts_count",
      18,
      3.5
    );

    // 12 units, 27 points -> 2.25
    assert.equal(res.unitsCompleted, 12);
    assert.equal(res.pointsEarned, 27);
    assert.equal(res.overallCgpa, 2.25);
  });

  it("handles zero remaining units without division by zero", () => {
    const res = calculateCumulativeResults(
      semesters,
      DEFAULT_GRADE_SCALE,
      "latest_replaces",
      9,
      3.0
    );
    assert.equal(res.unitsRemaining, 0);
    assert.equal(res.neededGpa, null);
    assert.equal(res.targetReachable, true);
    assert.equal(res.highestPossibleCgpa, 3.0);
  });
});

describe("buildExamPrepPlan", () => {
  it("prioritizes higher unit/difficulty courses and builds a week-by-week plan", () => {
    const plan = buildExamPrepPlan(
      [
        {
          code: "CHE 301",
          units: 4,
          difficulty: 3,
          examDateISO: "2027-01-15",
        },
        {
          code: "GNS 301",
          units: 2,
          difficulty: 1,
          examDateISO: "2027-01-10",
        },
      ],
      12,
      "2026-12-26"
    );

    assert.equal(plan.priorityCourses[0].code, "CHE 301");
    const sumHours = plan.allocations.reduce((s, a) => s + a.weeklyHours, 0);
    assert.equal(Math.round(sumHours * 10) / 10, 12);
    assert.ok(plan.weeklyPlan.length >= 2);
  });
});
