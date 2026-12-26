import type { Miss, ParticipantStatus } from "@/types/database";

function toUtcDayMs(dateISO: string): number {
  const [y, m, d] = dateISO.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Computes participant status from unresolved misses:
 * - green: no current unresolved miss (or a study log on/after latest miss resets count)
 * - amber: 1 unresolved missed study day (no 2+ consecutive days)
 * - red: 2 or more unresolved missed days in a row
 */
export function computeParticipantMissStatus(
  misses: Pick<Miss, "missed_date" | "resolved">[],
  latestLogDate?: string | null
): {
  status: ParticipantStatus;
  unresolvedCount: number;
  maxConsecutiveMisses: number;
} {
  const unresolvedDates = Array.from(
    new Set(
      misses
        .filter(
          (m) =>
            !m.resolved &&
            /^\d{4}-\d{2}-\d{2}$/.test(m.missed_date) &&
            (!latestLogDate || m.missed_date > latestLogDate)
        )
        .map((m) => m.missed_date)
    )
  ).sort();

  if (unresolvedDates.length === 0) {
    return { status: "green", unresolvedCount: 0, maxConsecutiveMisses: 0 };
  }

  let maxRun = 1;
  let currentRun = 1;

  for (let i = 1; i < unresolvedDates.length; i++) {
    const prevMs = toUtcDayMs(unresolvedDates[i - 1]);
    const currMs = toUtcDayMs(unresolvedDates[i]);
    if (currMs - prevMs === ONE_DAY_MS) {
      currentRun += 1;
      if (currentRun > maxRun) {
        maxRun = currentRun;
      }
    } else {
      currentRun = 1;
    }
  }

  const status: ParticipantStatus = maxRun >= 2 ? "red" : "amber";
  return {
    status,
    unresolvedCount: unresolvedDates.length,
    maxConsecutiveMisses: maxRun,
  };
}
