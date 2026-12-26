import type {
  GradeScaleEntry,
  RepeatedCoursePolicy,
  ResultCourseEntry,
  SemesterResult,
} from "@/types/database";
import {
  DEFAULT_GRADE_SCALE,
  getGradePointsMap,
  round1,
  round2,
} from "./calculator.ts";

export interface SemesterGpaSummary {
  totalUnits: number;
  totalPoints: number;
  gpa: number;
}

export interface CumulativeResultsSummary {
  overallCgpa: number;
  unitsCompleted: number;
  pointsEarned: number;
  unitsRemaining: number | null;
  neededGpa: number | null;
  targetReachable: boolean | null;
  highestPossibleCgpa: number | null;
  outstandingFailedCourses: {
    code: string;
    title: string;
    units: number;
    grade: string;
    semesterLabel: string;
  }[];
  semesterSummaries: {
    id: string;
    semesterLabel: string;
    level: number;
    totalUnits: number;
    totalPoints: number;
    gpa: number;
  }[];
}

export function calculateSemesterGpa(
  courses: ResultCourseEntry[],
  gradeScale: GradeScaleEntry[] = DEFAULT_GRADE_SCALE
): SemesterGpaSummary {
  const pointsMap = getGradePointsMap(gradeScale);
  let totalUnits = 0;
  let totalPoints = 0;

  for (const course of courses) {
    const units = Number(course.units);
    if (!Number.isFinite(units) || units <= 0) continue;
    const grade = String(course.grade ?? "")
      .trim()
      .toUpperCase();
    const gp = pointsMap.get(grade) ?? 0;
    totalUnits += units;
    totalPoints += units * gp;
  }

  return {
    totalUnits,
    totalPoints,
    gpa: totalUnits > 0 ? round2(totalPoints / totalUnits) : 0,
  };
}

export function calculateCumulativeResults(
  semesters: Pick<
    SemesterResult,
    "id" | "semester_label" | "level" | "courses"
  >[],
  gradeScale: GradeScaleEntry[] = DEFAULT_GRADE_SCALE,
  policy: RepeatedCoursePolicy = "latest_replaces",
  programmeTotalUnits: number | null = null,
  targetCgpa: number | null = null
): CumulativeResultsSummary {
  const pointsMap = getGradePointsMap(gradeScale);
  const maxPoint = Math.max(
    5,
    ...gradeScale.map((g) => Number(g.points) || 0)
  );

  const semesterSummaries = semesters.map((sem) => {
    const courses = Array.isArray(sem.courses) ? sem.courses : [];
    const summary = calculateSemesterGpa(courses, gradeScale);
    return {
      id: sem.id,
      semesterLabel: sem.semester_label,
      level: sem.level,
      ...summary,
    };
  });

  // Track latest attempt per normalized course code (assuming semesters are chronological)
  const latestByCode = new Map<
    string,
    {
      code: string;
      title: string;
      units: number;
      grade: string;
      points: number;
      semesterLabel: string;
    }
  >();

  let allUnits = 0;
  let allPoints = 0;

  for (const sem of semesters) {
    const courses = Array.isArray(sem.courses) ? sem.courses : [];
    for (const course of courses) {
      const code = String(course.code ?? "")
        .trim()
        .toUpperCase();
      const units = Number(course.units);
      if (!code || !Number.isFinite(units) || units <= 0) continue;

      const grade = String(course.grade ?? "")
        .trim()
        .toUpperCase();
      const gp = pointsMap.get(grade) ?? 0;

      allUnits += units;
      allPoints += units * gp;

      latestByCode.set(code, {
        code,
        title: String(course.title ?? "").trim(),
        units,
        grade,
        points: units * gp,
        semesterLabel: sem.semester_label,
      });
    }
  }

  let unitsCompleted = allUnits;
  let pointsEarned = allPoints;

  if (policy === "latest_replaces") {
    unitsCompleted = 0;
    pointsEarned = 0;
    for (const entry of latestByCode.values()) {
      unitsCompleted += entry.units;
      pointsEarned += entry.points;
    }
  }

  const outstandingFailedCourses = Array.from(latestByCode.values())
    .filter((entry) => (pointsMap.get(entry.grade) ?? 0) === 0)
    .map((entry) => ({
      code: entry.code,
      title: entry.title,
      units: entry.units,
      grade: entry.grade,
      semesterLabel: entry.semesterLabel,
    }));

  const overallCgpa =
    unitsCompleted > 0 ? round2(pointsEarned / unitsCompleted) : 0;

  let unitsRemaining: number | null = null;
  let neededGpa: number | null = null;
  let targetReachable: boolean | null = null;
  let highestPossibleCgpa: number | null = null;

  if (
    programmeTotalUnits !== null &&
    Number.isFinite(programmeTotalUnits) &&
    programmeTotalUnits > 0
  ) {
    unitsRemaining = Math.max(0, round2(programmeTotalUnits - unitsCompleted));

    if (unitsRemaining === 0) {
      highestPossibleCgpa = overallCgpa;
      if (targetCgpa !== null && Number.isFinite(targetCgpa)) {
        targetReachable = overallCgpa >= targetCgpa;
      }
    } else {
      highestPossibleCgpa = round2(
        (pointsEarned + unitsRemaining * maxPoint) / programmeTotalUnits
      );

      if (targetCgpa !== null && Number.isFinite(targetCgpa)) {
        const rawNeeded =
          (targetCgpa * programmeTotalUnits - pointsEarned) / unitsRemaining;
        neededGpa = Math.max(0, round2(rawNeeded));
        targetReachable = rawNeeded <= maxPoint;
      }
    }
  }

  return {
    overallCgpa,
    unitsCompleted,
    pointsEarned,
    unitsRemaining,
    neededGpa,
    targetReachable,
    highestPossibleCgpa,
    outstandingFailedCourses,
    semesterSummaries,
  };
}

// ---------------------------------------------------------------------------
// Rule-Based Exam Preparation Planner
// ---------------------------------------------------------------------------

export type CourseDifficulty = 1 | 2 | 3; // 1 = Easy, 2 = Medium, 3 = Hard

export interface ExamPrepCourseInput {
  code: string;
  title?: string;
  units: number;
  difficulty: CourseDifficulty;
  examDateISO: string;
}

export interface ExamPrepAllocation {
  code: string;
  title: string;
  units: number;
  difficulty: CourseDifficulty;
  examDateISO: string;
  priorityScore: number;
  weeklyHours: number;
}

export interface ExamRevisionWeek {
  weekIndex: number;
  startDateISO: string;
  endDateISO: string;
  focusLabel: string;
  courses: { code: string; hours: number }[];
}

export interface ExamPrepPlan {
  allocations: ExamPrepAllocation[];
  priorityCourses: ExamPrepAllocation[];
  weeklyPlan: ExamRevisionWeek[];
}

const DIFFICULTY_WEIGHT: Record<CourseDifficulty, number> = {
  1: 1.0,
  2: 1.5,
  3: 2.0,
};

export function buildExamPrepPlan(
  courses: ExamPrepCourseInput[],
  weeklyHoursBudget: number = 12,
  todayISO: string = new Date().toISOString().slice(0, 10)
): ExamPrepPlan {
  const validCourses = courses.filter(
    (c) => c.code.trim().length > 0 && Number(c.units) > 0
  );

  if (validCourses.length === 0) {
    return { allocations: [], priorityCourses: [], weeklyPlan: [] };
  }

  const weights = validCourses.map((c) => {
    const w = DIFFICULTY_WEIGHT[c.difficulty] ?? 1.5;
    return Number(c.units) * w;
  });
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  const rawHours = weights.map((w) =>
    totalWeight > 0 ? round1((w / totalWeight) * weeklyHoursBudget) : 0
  );
  const sumHours = round1(rawHours.reduce((s, h) => s + h, 0));
  const diff = round1(weeklyHoursBudget - sumHours);
  if (diff !== 0 && rawHours.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < weights.length; i++) {
      if (weights[i] > weights[maxIdx]) maxIdx = i;
    }
    rawHours[maxIdx] = Math.max(0, round1(rawHours[maxIdx] + diff));
  }

  const allocations: ExamPrepAllocation[] = validCourses.map((c, idx) => ({
    code: c.code.trim().toUpperCase(),
    title: (c.title ?? "").trim(),
    units: Number(c.units),
    difficulty: c.difficulty,
    examDateISO: c.examDateISO,
    priorityScore: round2(weights[idx]),
    weeklyHours: rawHours[idx],
  }));

  const priorityCourses = [...allocations].sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) {
      return b.priorityScore - a.priorityScore;
    }
    if (a.examDateISO && b.examDateISO) {
      return a.examDateISO.localeCompare(b.examDateISO);
    }
    return 0;
  });

  const validDates = allocations
    .map((a) => a.examDateISO)
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= todayISO)
    .sort();

  const weeklyPlan: ExamRevisionWeek[] = [];
  if (validDates.length > 0) {
    const lastExamISO = validDates[validDates.length - 1];
    const startMs = Date.parse(`${todayISO}T00:00:00Z`);
    const endMs = Date.parse(`${lastExamISO}T00:00:00Z`);
    const totalDays = Math.max(
      1,
      Math.ceil((endMs - startMs) / (24 * 60 * 60 * 1000)) + 1
    );
    const totalWeeks = Math.min(16, Math.max(1, Math.ceil(totalDays / 7)));

    for (let w = 0; w < totalWeeks; w++) {
      const weekStartMs = startMs + w * 7 * 24 * 60 * 60 * 1000;
      const weekEndMs = Math.min(
        endMs,
        weekStartMs + 6 * 24 * 60 * 60 * 1000
      );
      const startDateISO = new Date(weekStartMs).toISOString().slice(0, 10);
      const endDateISO = new Date(weekEndMs).toISOString().slice(0, 10);

      const activeThisWeek = priorityCourses.filter(
        (c) => !c.examDateISO || c.examDateISO >= startDateISO
      );

      let focusLabel = "Core Concepts & Summary Notes";
      if (w === totalWeeks - 1) {
        focusLabel = "Timed Past Questions & Final Review";
      } else if (w >= Math.floor(totalWeeks / 2)) {
        focusLabel = "Problem Sets & Weak-Topic Drills";
      }

      weeklyPlan.push({
        weekIndex: w + 1,
        startDateISO,
        endDateISO,
        focusLabel,
        courses: activeThisWeek.map((c) => ({
          code: c.code,
          hours: c.weeklyHours,
        })),
      });
    }
  }

  return { allocations, priorityCourses, weeklyPlan };
}
