import { describe, expect, it } from "vitest";
import {
  canParentChangeLesson,
  effectiveLessonStatus,
  lessonsOverlap,
  remainingPackageLessons,
  reportCycle,
} from "@/lib/scheduling";

const now = new Date("2026-12-10T12:00:00.000Z");

describe("parent 24-hour lesson policy", () => {
  it("allows cancellation exactly 24 hours before the original start", () => {
    expect(canParentChangeLesson("2026-12-11T12:00:00.000Z", now)).toBe(true);
  });

  it("blocks cancellation and rescheduling less than 24 hours before the original start", () => {
    expect(canParentChangeLesson("2026-12-11T11:59:59.000Z", now)).toBe(false);
  });
});

describe("collision checks", () => {
  it("rejects a slot occupied by another lesson", () => {
    expect(lessonsOverlap(
      { startAt: "2026-12-12T14:00:00Z", endAt: "2026-12-12T15:00:00Z" },
      { startAt: "2026-12-12T14:30:00Z", endAt: "2026-12-12T15:30:00Z" },
    )).toBe(true);
  });

  it("allows adjacent lessons without treating the shared boundary as a conflict", () => {
    expect(lessonsOverlap(
      { startAt: "2026-12-12T14:00:00Z", endAt: "2026-12-12T15:00:00Z" },
      { startAt: "2026-12-12T15:00:00Z", endAt: "2026-12-12T16:00:00Z" },
    )).toBe(false);
  });
});

describe("learning and package counters", () => {
  it("creates a report reminder after every fifth conducted lesson", () => {
    expect(reportCycle(5)).toMatchObject({ completedCycles: 1, progress: 0, reportDue: true });
    expect(reportCycle(10)).toMatchObject({ completedCycles: 2, progress: 0, reportDue: true });
  });

  it("shows 3/5 progress with two lessons remaining", () => {
    expect(reportCycle(3)).toMatchObject({ progress: 3, remaining: 2, reportDue: false });
  });

  it("deducts only conducted lesson transactions", () => {
    expect(remainingPackageLessons([20, -17])).toBe(3);
    expect(remainingPackageLessons([10, -8])).toBe(2);
  });

  it("derives pending without automatically marking a lesson conducted", () => {
    expect(effectiveLessonStatus("upcoming", "2026-12-10T11:00:00Z", now)).toBe("pending");
    expect(effectiveLessonStatus("upcoming", "2026-12-10T13:00:00Z", now)).toBe("upcoming");
  });
});
