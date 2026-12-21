import { describe, expect, it } from "vitest";
import { reportCycles, paymentTotals, safeProjectLink, csvCell } from "@/lib/school-records";
import type { Database } from "@/integrations/supabase/types";

describe("school records", () => {
  it("groups only conducted lessons into five-lesson cycles", () => {
    const lessons = Array.from({ length: 11 }, (_, index) => ({ student_id: "student", status: "conducted", scheduled_start_at: new Date(2026, 10, index + 1).toISOString() }));
    lessons.push({ student_id: "student", status: "cancelled", scheduled_start_at: "2026-12-01T10:00:00Z" }, { student_id: "student", status: "rescheduled", scheduled_start_at: "2026-12-02T10:00:00Z" });
    expect(reportCycles(lessons, "student").map((cycle) => [cycle.cycle, cycle.lessons.length])).toEqual([[1, 5], [2, 5], [3, 1]]);
  });
  it("keeps currency totals separate and excludes pending payments from revenue", () => {
    const base: Database["public"]["Tables"]["payments"]["Row"] = { id: "p", student_id: "s", package_id: null, amount: 600, currency: "USD", payment_date: "2026-12-02", payment_method: "Card", status: "paid", notes: null, transaction_reference: null, created_at: "2026-12-02" };
    expect(paymentTotals([base, { ...base, currency: "EUR", amount: 900 }, { ...base, status: "pending", amount: 350 }, { ...base, status: "refunded", amount: 100 }], "USD", "2026-12")).toEqual({ revenue: 600, outstanding: 350, recorded: 600 });
  });
  it("rejects executable project links", () => { expect(safeProjectLink("javascript:alert(1)")).toBeNull(); expect(safeProjectLink("https://example.com/work")).toBe("https://example.com/work"); });
  it("escapes spreadsheet formulas and quotes on export", () => { expect(csvCell('=SUM(1,2)')).toBe('"\'=SUM(1,2)"'); expect(csvCell('a"b')).toBe('"a""b"'); });
});