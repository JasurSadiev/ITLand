import { describe, expect, it, vi } from "vitest";
import { reminderEmail, secretMatches, sendReminder, type EmailReminder } from "@/lib/email-reminder.server";
const item: EmailReminder = { id: "abc", claim_token: "token", recipient: "parent@test.invalid", parent_name: "Parent", student_name: "Student", course_name: "Coding", scheduled_start_at: "2026-12-10T10:00:00Z", timezone: "Asia/Dushanbe", minutes_before: 60 };
describe("email reminders", () => {
  it("compares nonempty dispatch secrets", () => { expect(secretMatches("x", "x")).toBe(true); expect(secretMatches("x", "y")).toBe(false); expect(secretMatches("", "")).toBe(false); });
  it("formats the parent timezone and includes opt-out instructions", () => { const mail = reminderEmail(item); expect(mail.text).toContain("15:00 (Asia/Dushanbe)"); expect(mail.text).toContain("stop these reminders"); });
  it("falls back to UTC for invalid timezones", () => { expect(reminderEmail({ ...item, timezone: "invalid" }).text).toContain("10:00 (UTC)"); });
  it("uses a stable idempotency key without putting the API key in the email", async () => {
    const mock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "provider-id" }), { status: 200 }));
    expect(await sendReminder(item, "secret", mock)).toBe("provider-id");
    const init = mock.mock.calls[0]?.[1]; expect(init.headers["Idempotency-Key"]).toBe("lesson-reminder/abc"); expect(init.body).not.toContain("secret");
  });
  it("does not pretend a rejected email was sent", async () => { await expect(sendReminder(item, "secret", vi.fn().mockResolvedValue(new Response("bad", { status: 429 })))).rejects.toThrow("429"); });
});
