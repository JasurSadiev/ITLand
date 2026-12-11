import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

export function hashRecoveryValue(value: string) { return createHash("sha256").update(value).digest("hex"); }
export function newRecoveryToken() { return randomBytes(32).toString("base64url"); }

type Issued = { recipient: string; student_name: string };

// Deliberately return the same result for unknown, throttled and undeliverable
// addresses. The database applies rate limits before looking up the family.
export async function sendStudentRecovery(admin: SupabaseClient, username: string, email: string, origin: string, apiKey: string) {
  const token = newRecoveryToken();
  const result = await admin.rpc("issue_student_recovery", {
    _username: username, _parent_email: email,
    _email_hash: hashRecoveryValue(email), _token_hash: hashRecoveryValue(token),
  });
  if (result.error) return;
  const issued = (result.data as Issued[] | null)?.[0];
  if (!issued || !apiKey) return;
  const link = `${origin}/reset-password#student=${token}`;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      from: "ITLand <reminders@mail.my-itland.com>", to: [issued.recipient], subject: "Reset a student password",
      text: `A student password reset was requested for username ${username}. Open this private link to choose a new password:\n\n${link}\n\nThe link expires in 15 minutes and can only be used once. If you did not request this, ignore this email.`,
    }),
    signal: AbortSignal.timeout(10000),
  });
}

export async function sendParentUsernameRecovery(admin: SupabaseClient, username: string, email: string, origin: string, apiKey: string) {
  const token = newRecoveryToken();
  const result = await admin.rpc("issue_parent_username_recovery", {
    _username: username, _parent_email: email,
    _email_hash: hashRecoveryValue(email), _token_hash: hashRecoveryValue(token),
  });
  if (result.error) return;
  const issued = (result.data as { recipient: string }[] | null)?.[0];
  if (!issued || !apiKey) return;
  const link = `${origin}/reset-password#parent=${token}`;
  await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from: "ITLand <reminders@mail.my-itland.com>", to: [issued.recipient], subject: "Reset a parent password", text: `A parent password reset was requested for username ${username}. Open this private link to choose a new password:\n\n${link}\n\nThe link expires in 15 minutes and can only be used once. If you did not request this, ignore this email.` }),
    signal: AbortSignal.timeout(10000),
  });
}
