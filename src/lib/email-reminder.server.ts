import { createHash, timingSafeEqual } from "node:crypto";

export type EmailReminder = {
  id: string; claim_token: string; recipient: string; parent_name: string;
  student_name: string; course_name: string; scheduled_start_at: string;
  timezone: string; minutes_before: number;
};

export function secretMatches(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(provided), hash(expected));
}

export function reminderEmail(item: EmailReminder) {
  const date = new Date(item.scheduled_start_at);
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid lesson time");
  let time: string;
  try {
    time = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: item.timezone }).format(date);
  } catch {
    time = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }).format(date) + " (UTC)";
  }
  const timing = item.minutes_before === 1440 ? "24 hours" : "1 hour";
  return {
    from: "ITLand <reminders@mail.my-itland.com>",
    to: [item.recipient],
    subject: `ITLand lesson reminder: ${timing} before`,
    text: `Hello ${item.parent_name},\n\nThis is a reminder that ${item.student_name}'s ${item.course_name} lesson starts at ${time}${time.endsWith(" (UTC)") ? "" : ` (${item.timezone})`}.\n\nTo stop these reminders or update your email, please contact ITLand.\n\nITLand`,
  };
}

export async function sendReminder(item: EmailReminder, apiKey: string, send: typeof fetch = fetch): Promise<string> {
  if (!apiKey) throw new Error("Email service not configured");
  const response = await send("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, "Idempotency-Key": `lesson-reminder/${item.id}` },
    body: JSON.stringify(reminderEmail(item)),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Email provider returned status ${response.status}`);
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("id" in data) || typeof data.id !== "string" || !data.id) {
    throw new Error("Email provider did not return an ID");
  }
  return data.id;
}
