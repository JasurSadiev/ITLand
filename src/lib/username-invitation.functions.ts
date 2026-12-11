import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { familyInvitationRoleSchema, invitationEmailSchema, invitationTokenSchema } from "@/lib/invitations";
import { studentPasswordSchema, studentUsernameSchema } from "@/lib/student-username";
import type { UsernameInvitationIdentity } from "@/lib/username-invitation.server";

export type UsernameInvitation = { role: "parent" | "student"; recipient_name: string; masked_email: string; expires_at: string; status: "pending" | "accepted" | "expired" | "revoked" };
const requestSchema = z.object({
  role: familyInvitationRoleSchema, email: z.string().trim().max(320), parentId: z.string().uuid().nullable(),
  studentId: z.string().uuid().nullable(), recoveryParentId: z.string().uuid().nullable(),
}).refine(d => d.role === "parent" ? !!d.parentId && !d.studentId && !d.recoveryParentId && invitationEmailSchema.safeParse(d.email).success : !d.parentId && !!d.studentId && !!d.recoveryParentId, "Choose the family record and a verified parent");

export const createUsernameFamilyInvitation = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(requestSchema)
  .handler(async ({ data, context }) => {
    const { invitationSecret, invitationCode, usernameInvitationTokenHash, usernameInvitationCodeHash, sendUsernameInvitation } = await import("@/lib/username-invitation.server");
    const { publicAppUrl } = await import("@/lib/telegram.server");
    const token = invitationSecret(), code = invitationCode();
    const result = await (context.supabase as unknown as SupabaseClient).rpc("create_username_family_invitation", {
      _token_hash: usernameInvitationTokenHash(token), _code_hash: usernameInvitationCodeHash(token, code), _role: data.role,
      _parent_id: data.parentId, _student_id: data.studentId, _recovery_parent_id: data.recoveryParentId,
      _email: data.role === "parent" ? invitationEmailSchema.parse(data.email) : "",
    });
    if (result.error) throw new Error(result.error.message);
    const created = (result.data as { invitation_id: string; recipient_email: string }[] | null)?.[0];
    if (!created) throw new Error("Could not create the invitation.");
    const inviteUrl = `${publicAppUrl()}/invite/${token}`;
    const apiKey = process.env["RESEND_API_KEY"];
    if (!apiKey) return { inviteUrl, recipientEmail: created.recipient_email, delivery: "failed" as const };
    try {
      await sendUsernameInvitation(created.recipient_email, inviteUrl, code, data.role, apiKey);
      return { inviteUrl, recipientEmail: created.recipient_email, delivery: "sent" as const };
    } catch {
      return { inviteUrl, recipientEmail: created.recipient_email, delivery: "failed" as const };
    }
  });

export const getUsernameFamilyInvitation = createServerFn({ method: "GET" }).inputValidator(z.object({ token: invitationTokenSchema }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { usernameInvitationTokenHash } = await import("@/lib/username-invitation.server");
    const result = await (supabaseAdmin as unknown as SupabaseClient).rpc("get_username_family_invitation", { _token_hash: usernameInvitationTokenHash(data.token) });
    if (result.error) throw new Error("Could not open this invitation.");
    return ((result.data as UsernameInvitation[] | null)?.[0]) ?? null;
  });

export const finishUsernameFamilyInvitation = createServerFn({ method: "POST" }).inputValidator(z.object({
  token: invitationTokenSchema, code: z.string().trim().regex(/^\d{8}$/, "Enter the 8-digit code."), username: studentUsernameSchema, password: studentPasswordSchema,
})).handler(async ({ data }) => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { usernameInvitationTokenHash, usernameInvitationCodeHash, prepareUsernameInvitationIdentity } = await import("@/lib/username-invitation.server");
  const admin = supabaseAdmin as unknown as SupabaseClient;
  const tokenHash = usernameInvitationTokenHash(data.token), codeHash = usernameInvitationCodeHash(data.token, data.code);
  const checked = await admin.rpc("check_username_family_invitation", { _token_hash: tokenHash, _code_hash: codeHash });
  const invite = (checked.data as UsernameInvitationIdentity[] | null)?.[0];
  if (checked.error || !invite) throw new Error("The code or invitation is invalid or expired. Ask the teacher for a new invitation.");
  const userId = await prepareUsernameInvitationIdentity(supabaseAdmin.auth.admin, invite, data.username);
  const linked = await admin.rpc("finish_username_family_invitation", { _token_hash: tokenHash, _code_hash: codeHash, _username: data.username, _user_id: userId });
  if (linked.error || linked.data !== invite.role) throw new Error("Could not connect this account. Ask the teacher for a new invitation.");
  const updated = await supabaseAdmin.auth.admin.updateUserById(userId, { password: data.password });
  if (updated.error) throw new Error("Your account is connected, but its password could not be set. Use password recovery with the verified parent email.");
  return { role: invite.role };
});
