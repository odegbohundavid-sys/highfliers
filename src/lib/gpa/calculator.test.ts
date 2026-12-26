import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { CourseTarget, GradeScaleEntry } from "@/types/database";
import {
  DEFAULT_GRADE_SCALE,
  calculateSemesterSummary,
  suggestStudyHoursSplit,
} from "./calculator.ts";

describe("calculateSemesterSummary", () => {
  it("handles no courses safely", () => {
    const result = calculateSemesterSummary([], DEFAULT_GRADE_SCALE, {
      currentCgpa: 4.2,
      completedUnits: 40,
      targetGpa: 4.5,
    });

    assert.equal(result.totalUnits, 0);
    assert.equal(result.semesterPoints, 0);
    assert.equal(result.expectedGpa, 0);
    assert.equal(result.projectedCgpa, 4.2);
    assert.equal(result.targetComparison?.met, false);
    assert.equal(result.targetComparison?.difference, -4.5);
    assert.equal(result.actualGpa, null);
  });

  it("handles zero completed units and zero courses", () => {
    const result = calculateSemesterSummary([], DEFAULT_GRADE_SCALE, {
      currentCgpa: 0,
      completedUnits: 0,
    });

    assert.equal(result.totalUnits, 0);
    assert.equal(result.expectedGpa, 0);
    assert.equal(result.projectedCgpa, 0);
  });

  it("handles zero completed units with semester courses (freshman / first semester)", () => {
    const courses: CourseTarget[] = [
      { code: "MTH 101", units: 4, target_grade: "A" }, // 20
      { code: "CHM 101", units: 3, target_grade: "B" }, // 12
    ];

    const result = calculateSemesterSummary(courses, DEFAULT_GRADE_SCALE, {
      currentCgpa: 0,
      completedUnits: 0,
      targetGpa: 4.5,
    });

    assert.equal(result.totalUnits, 7);
    assert.equal(result.semesterPoints, 32);
    assert.equal(result.expectedGpa, 4.57);
    assert.equal(result.projectedCgpa, 4.57);
    assert.equal(result.targetComparison?.met, true);
    assert.equal(result.targetComparison?.difference, 0.07);
  });

  it("updates expected and projected CGPA when grades change and handles repeated courses as separate entries", () => {
    const initialCourses: CourseTarget[] = [
      { code: "CHE 301", units: 3, target_grade: "A" }, // 15
      { code: "CHE 303", units: 3, target_grade: "B" }, // 12
      { code: "CHE 201", units: 2, target_grade: "A", is_repeated: true }, // 10
    ];

    const initial = calculateSemesterSummary(
      initialCourses,
      DEFAULT_GRADE_SCALE,
      { currentCgpa: 3.8, completedUnits: 60, targetGpa: 4.5 }
    );

    // 37 / 8 = 4.625 -> 4.63
    assert.equal(initial.totalUnits, 8);
    assert.equal(initial.semesterPoints, 37);
    assert.equal(initial.expectedGpa, 4.63);
    // (3.8 * 60 + 37) / 68 = 265 / 68 = 3.897 -> 3.90
    assert.equal(initial.projectedCgpa, 3.9);
    assert.equal(initial.targetComparison?.met, true);

    // Change CHE 303 from B to C and CHE 201 from A to D
    const changedCourses: CourseTarget[] = [
      { code: "CHE 301", units: 3, target_grade: "A" }, // 15
      { code: "CHE 303", units: 3, target_grade: "C" }, // 9
      { code: "CHE 201", units: 2, target_grade: "D", is_repeated: true }, // 4
    ];

    const changed = calculateSemesterSummary(
      changedCourses,
      DEFAULT_GRADE_SCALE,
      { currentCgpa: 3.8, completedUnits: 60, targetGpa: 4.5 }
    );

    // 28 / 8 = 3.50
    assert.equal(changed.semesterPoints, 28);
    assert.equal(changed.expectedGpa, 3.5);
    assert.equal(changed.targetComparison?.met, false);
    assert.equal(changed.targetComparison?.difference, -1);
    // (228 + 28) / 68 = 256 / 68 = 3.7647 -> 3.76
    assert.equal(changed.projectedCgpa, 3.76);
  });

  it("respects admin-edited grade points and compares actual vs expected GPA", () => {
    const customScale: GradeScaleEntry[] = [
      { grade: "A", points: 4, min_score: 70, max_score: 100 },
      { grade: "B", points: 3, min_score: 60, max_score: 69 },
      { grade: "C", points: 2, min_score: 50, max_score: 59 },
      { grade: "D", points: 1, min_score: 45, max_score: 49 },
      { grade: "F", points: 0, min_score: 0, max_score: 44 },
    ];

    const courses: CourseTarget[] = [
      { code: "CSC 301", units: 3, target_grade: "A", actual_grade: "B" },
      { code: "CSC 305", units: 3, target_grade: "B", actual_grade: "A" },
    ];

    const result = calculateSemesterSummary(courses, customScale);
    assert.equal(result.expectedGpa, 3.5);
    assert.equal(result.actualGpa, 3.5);
    assert.equal(result.actualVsExpected, 0);
  });
});

describe("suggestStudyHoursSplit", () => {
  it("splits 12 hours proportionally to units and sums to 12", () => {
    const courses: CourseTarget[] = [
      { code: "CHE 301", units: 4, target_grade: "A" },
      { code: "CHE 303", units: 3, target_grade: "A" },
      { code: "CHE 305", units: 2, target_grade: "B" },
    ];

    const split = suggestStudyHoursSplit(courses, 12);
    const totalHours = split.reduce(
      (sum, c) => sum + (c.allocated_weekly_hours ?? 0),
      0
    );

    assert.equal(Math.round(totalHours * 10) / 10, 12);
    assert.ok(
      (split[0].allocated_weekly_hours ?? 0) >
        (split[1].allocated_weekly_hours ?? 0)
    );
    assert.ok(
      (split[1].allocated_weekly_hours ?? 0) >
        (split[2].allocated_weekly_hours ?? 0)
    );
  });

  it("handles empty courses", () => {
    const split = suggestStudyHoursSplit([], 12);
    assert.deepEqual(split, []);
  });
});
