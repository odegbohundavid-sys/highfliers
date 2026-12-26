import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeParticipantMissStatus } from "./status.ts";

describe("computeParticipantMissStatus", () => {
  it("returns green when there are no unresolved misses", () => {
    const result = computeParticipantMissStatus([
      { missed_date: "2026-12-20", resolved: true },
      { missed_date: "2026-12-21", resolved: true },
    ]);
    assert.equal(result.status, "green");
    assert.equal(result.unresolvedCount, 0);
  });

  it("returns amber for 1 unresolved miss", () => {
    const result = computeParticipantMissStatus([
      { missed_date: "2026-12-21", resolved: false },
    ]);
    assert.equal(result.status, "amber");
    assert.equal(result.unresolvedCount, 1);
    assert.equal(result.maxConsecutiveMisses, 1);
  });

  it("returns amber for non-consecutive unresolved misses", () => {
    const result = computeParticipantMissStatus([
      { missed_date: "2026-12-19", resolved: false },
      { missed_date: "2026-12-21", resolved: false },
    ]);
    assert.equal(result.status, "amber");
    assert.equal(result.maxConsecutiveMisses, 1);
  });

  it("returns red for 2 or more consecutive unresolved misses in a row", () => {
    const result = computeParticipantMissStatus([
      { missed_date: "2026-12-20", resolved: false },
      { missed_date: "2026-12-21", resolved: false },
    ]);
    assert.equal(result.status, "red");
    assert.equal(result.maxConsecutiveMisses, 2);
  });

  it("resets the miss count when a study log is recorded on or after the misses", () => {
    const result = computeParticipantMissStatus(
      [
        { missed_date: "2026-12-20", resolved: false },
        { missed_date: "2026-12-21", resolved: false },
      ],
      "2026-12-22"
    );
    assert.equal(result.status, "green");
    assert.equal(result.unresolvedCount, 0);
    assert.equal(result.maxConsecutiveMisses, 0);
  });
});
