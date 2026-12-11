import { createHash, randomBytes, randomInt } from "node:crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { studentAuthEmail } from "@/lib/student-username";

export type UsernameInvitationIdentity = { invitation_id: string; role: "parent" | "student"; parent_id: string | null; student_id: string | null };
type Admin = SupabaseClient["auth"]["admin"];
export function invitationSecret() { return randomBytes(32).toString("base64url"); }
export function invitationCode() { return randomInt(0, 100_000_000).toString().padStart(8, "0"); }
export function usernameInvitationTokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }
// The private 256-bit invitation token salts the short code so its database
// hash does not permit an offline dictionary attack without the private link.
export function usernameInvitationCodeHash(token: string, code: string) { return createHash("sha256").update(`itland-username-invite-v1:${token}:${code}`).digest("hex"); }

export async function sendUsernameInvitation(email: string, url: string, code: string, role: "parent" | "student", apiKey: string) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from: "ITLand <reminders@mail.my-itland.com>", to: [email], subject: "Your ITLand family invitation", text: `Your teacher invited ${role === "student" ? "your student" : "you"} to ITLand. Open this private invitation link:\n\n${url}\n\nEnter this verification code: ${code}\n\nThe code expires in 15 minutes. If it expires, ask the teacher for a new invitation. If you did not expect this, ignore this email.` }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Could not send the invitation email.");
  const body: unknown = await response.json();
  if (!body || typeof body !== "object" || !("id" in body) || typeof body.id !== "string" || !body.id) throw new Error("Could not confirm invitation delivery.");
}

async function findUser(admin: Admin, email: string) {
  for (let page = 1; page <= 100; page++) {
    const result = await admin.listUsers({ page, perPage: 1000 });
    if (result.error) throw new Error("Could not check the requested username.");
    const found = result.data.users.find(user => user.email?.toLowerCase() === email);
    if (found) return found;
    if (result.data.users.length < 1000) return null;
  }
  throw new Error("Could not check the requested username.");
}
export function isUsernameInvitationIdentity(user: User, invite: UsernameInvitationIdentity, username: string) {
  const metadata = user.app_metadata;
  return metadata?.["itland_family_invitation_id"] === invite.invitation_id && metadata?.["itland_family_role"] === invite.role &&
    (invite.role === "parent" ? metadata?.["itland_parent_username"] === username && metadata?.["itland_parent_id"] === invite.parent_id : metadata?.["itland_student_username"] === username && metadata?.["itland_student_id"] === invite.student_id);
}

// The chosen password is not set until the invitation is linked; orphaned
// identities therefore have an unknown password and may be safely retried.
export async function prepareUsernameInvitationIdentity(admin: Admin, invite: UsernameInvitationIdentity, username: string) {
  const email = studentAuthEmail(username);
  const metadata = { itland_family_invitation_id: invite.invitation_id, itland_family_role: invite.role,
    ...(invite.role === "parent" ? { itland_parent_username: username, itland_parent_id: invite.parent_id } : { itland_student_username: username, itland_student_id: invite.student_id }) };
  const created = await admin.createUser({ email, email_confirm: true, password: `${randomBytes(42).toString("base64url")}aA1!`, app_metadata: metadata });
  let user = created.data.user;
  if (created.error) {
    if (created.error.code !== "email_exists" && created.error.code !== "user_already_exists") throw new Error("Could not prepare the account.");
    user = await findUser(admin, email);
  }
  if (!user || !isUsernameInvitationIdentity(user, invite, username)) throw new Error("That username is unavailable. Choose another one.");
  return user.id;
}
