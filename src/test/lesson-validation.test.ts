import { describe, expect, it } from "vitest";
import { lessonStartSchema } from "@/lib/lesson-validation";

describe("booking timestamps", () => {
  it("accepts available slots returned with a database UTC offset", () => {
    expect(lessonStartSchema.safeParse("2026-12-04T14:00:00+00:00").success).toBe(true);
  });
  it("accepts ISO UTC and rejects a timestamp without a timezone", () => {
    expect(lessonStartSchema.safeParse("2026-12-04T14:00:00.000Z").success).toBe(true);
    expect(lessonStartSchema.safeParse("2026-12-04T14:00:00").success).toBe(false);
  });
});