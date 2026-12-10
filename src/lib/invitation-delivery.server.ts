import { randomBytes } from "node:crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";

// This flag is in app_metadata, which only the server can modify. It distinguishes
// accounts provisioned here from older, possibly unconfirmed accounts.
export const INVITATION_PENDING = "itland_invitation_password_pending";

type InviteAdmin = SupabaseClient["auth"]["admin"];

async function findUser(admin: InviteAdmin, email: string): Promise<User | null> {
  const perPage = 1000;
  for (let page = 1; page <= 100; page++) {
    const result = await admin.listUsers({ page, perPage });
    if (result.error) throw new Error("Could not check the invited account");
    const found = result.data.users.find(user => user.email?.toLowerCase() === email.toLowerCase());
    if (found) return found;
    if (result.data.users.length < perPage) return null;
  }
  throw new Error("Could not check the invited account");
}

export async function deliverFamilyInvitation(admin: InviteAdmin, email: string, inviteUrl: string, apiKey: string): Promise<"sent" | "existing"> {
  // Stay under bcrypt's 72-byte limit while satisfying common password policies.
  const password = `${randomBytes(42).toString("base64url")}aA1!`;
  const created = await admin.createUser({ email, password, email_confirm: false, app_metadata: { [INVITATION_PENDING]: true } });
  let user: User | null = created.data.user;
  if (created.error) {
    if (created.error.code !== "email_exists" && created.error.code !== "user_already_exists") throw new Error("Could not prepare the invited account");
    user = await findUser(admin, email);
    if (!user) throw new Error("Could not check the invited account");
    if (user.email_confirmed_at && user.app_metadata?.[INVITATION_PENDING] !== true) return "existing";
    if (user.app_metadata?.[INVITATION_PENDING] !== true) throw new Error("This email has an unfinished account. Contact support before inviting it.");
  }
  if (!user || user.app_metadata?.[INVITATION_PENDING] !== true) throw new Error("Could not prepare the invited account");
  const link = await admin.generateLink({ type: user.email_confirmed_at ? "magiclink" : "invite", email, options: { redirectTo: inviteUrl } });
  if (link.error || !link.data.properties?.email_otp) throw new Error("Could not prepare the verification email");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from: "ITLand <reminders@mail.my-itland.com>", to: [email], subject: "Your ITLand family invitation", text: `Your teacher invited you to ITLand. Open this private invitation link:\n\n${inviteUrl}\n\nEnter this verification code: ${link.data.properties.email_otp}\n\nIf the code expires, ask your teacher for a new invitation. If you did not expect this, ignore this email.` }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Could not send the verification email");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("id" in result) || typeof result.id !== "string" || !result.id) throw new Error("Email provider did not confirm the invitation");
  return "sent";
}
