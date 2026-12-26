import type { CourseTarget, GradeScaleEntry } from "@/types/database";

export const DEFAULT_GRADE_SCALE: GradeScaleEntry[] = [
  { grade: "A", points: 5, min_score: 70, max_score: 100 },
  { grade: "B", points: 4, min_score: 60, max_score: 69 },
  { grade: "C", points: 3, min_score: 50, max_score: 59 },
  { grade: "D", points: 2, min_score: 45, max_score: 49 },
  { grade: "E", points: 1, min_score: 40, max_score: 44 },
  { grade: "F", points: 0, min_score: 0, max_score: 39 },
];

export interface SemesterCalculationOptions {
  currentCgpa?: number | null;
  completedUnits?: number | null;
  targetGpa?: number | null;
}

export interface SemesterCalculationResult {
  totalUnits: number;
  semesterPoints: number;
  expectedGpa: number;
  projectedCgpa: number | null;
  targetComparison: {
    targetGpa: number;
    met: boolean;
    difference: number;
  } | null;
  gradedUnits: number;
  actualPoints: number;
  actualGpa: number | null;
  actualVsExpected: number | null;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

export function getGradePointsMap(
  gradeScale: GradeScaleEntry[] = DEFAULT_GRADE_SCALE
): Map<string, number> {
  const map = new Map<string, number>();
  for (const entry of gradeScale) {
    map.set(entry.grade.trim().toUpperCase(), Number(entry.points));
  }
  return map;
}

export function calculateSemesterSummary(
  courses: CourseTarget[],
  gradeScale: GradeScaleEntry[] = DEFAULT_GRADE_SCALE,
  options: SemesterCalculationOptions = {}
): SemesterCalculationResult {
  const pointsMap = getGradePointsMap(gradeScale);

  let totalUnits = 0;
  let semesterPoints = 0;
  let gradedUnits = 0;
  let actualPoints = 0;

  for (const course of courses) {
    const units = Number(course.units);
    if (!Number.isFinite(units) || units <= 0) continue;

    const targetGrade = String(course.target_grade ?? "")
      .trim()
      .toUpperCase();
    const targetPoints = pointsMap.get(targetGrade) ?? 0;

    totalUnits += units;
    semesterPoints += units * targetPoints;

    const actualGrade = String(course.actual_grade ?? "")
      .trim()
      .toUpperCase();
    if (actualGrade && pointsMap.has(actualGrade)) {
      gradedUnits += units;
      actualPoints += units * (pointsMap.get(actualGrade) ?? 0);
    }
  }

  const expectedGpa = totalUnits > 0 ? round2(semesterPoints / totalUnits) : 0;

  const hasCurrentCgpa =
    options.currentCgpa !== null &&
    options.currentCgpa !== undefined &&
    Number.isFinite(Number(options.currentCgpa));
  const hasCompletedUnits =
    options.completedUnits !== null &&
    options.completedUnits !== undefined &&
    Number.isFinite(Number(options.completedUnits));

  let projectedCgpa: number | null = null;
  if (hasCurrentCgpa || hasCompletedUnits) {
    const currentCgpa = Math.max(0, Number(options.currentCgpa ?? 0));
    const completedUnits = Math.max(0, Number(options.completedUnits ?? 0));
    const combinedUnits = completedUnits + totalUnits;

    if (combinedUnits > 0) {
      projectedCgpa = round2(
        (currentCgpa * completedUnits + semesterPoints) / combinedUnits
      );
    } else {
      projectedCgpa = 0;
    }
  }

  let targetComparison: SemesterCalculationResult["targetComparison"] = null;
  if (
    options.targetGpa !== null &&
    options.targetGpa !== undefined &&
    Number.isFinite(Number(options.targetGpa))
  ) {
    const targetGpa = round2(Number(options.targetGpa));
    targetComparison = {
      targetGpa,
      met: expectedGpa >= targetGpa,
      difference: round2(expectedGpa - targetGpa),
    };
  }

  const actualGpa =
    gradedUnits > 0 ? round2(actualPoints / gradedUnits) : null;
  const actualVsExpected =
    actualGpa !== null ? round2(actualGpa - expectedGpa) : null;

  return {
    totalUnits,
    semesterPoints,
    expectedGpa,
    projectedCgpa,
    targetComparison,
    gradedUnits,
    actualPoints,
    actualGpa,
    actualVsExpected,
  };
}

/**
 * Splits totalWeeklyHours across courses in proportion to their units.
 * Adjusts the largest-unit course by any 0.1 rounding remainder so the sum matches.
 */
export function suggestStudyHoursSplit(
  courses: CourseTarget[],
  totalWeeklyHours: number = 12
): CourseTarget[] {
  if (courses.length === 0 || totalWeeklyHours <= 0) {
    return courses.map((c) => ({ ...c, allocated_weekly_hours: 0 }));
  }

  const validUnits = courses.map((c) =>
    Number.isFinite(Number(c.units)) && Number(c.units) > 0
      ? Number(c.units)
      : 0
  );
  const totalUnits = validUnits.reduce((sum, u) => sum + u, 0);

  if (totalUnits <= 0) {
    return courses.map((c) => ({ ...c, allocated_weekly_hours: 0 }));
  }

  const allocated = validUnits.map((u) =>
    round1((u / totalUnits) * totalWeeklyHours)
  );

  const allocatedSum = round1(allocated.reduce((sum, h) => sum + h, 0));
  const diff = round1(totalWeeklyHours - allocatedSum);

  if (diff !== 0) {
    let maxIdx = 0;
    for (let i = 1; i < validUnits.length; i++) {
      if (validUnits[i] > validUnits[maxIdx]) {
        maxIdx = i;
      }
    }
    allocated[maxIdx] = Math.max(0, round1(allocated[maxIdx] + diff));
  }

  return courses.map((course, idx) => ({
    ...course,
    allocated_weekly_hours: allocated[idx],
  }));
}
