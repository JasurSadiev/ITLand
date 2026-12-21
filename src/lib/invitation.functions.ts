import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { familyInvitationRoleSchema, invitationDestination, invitationEmailSchema, invitationTokenSchema, type FamilyInvitation } from "@/lib/invitations";

function randomInvitationToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

async function invitationTokenHash(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const createFamilyInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    email: invitationEmailSchema,
    role: familyInvitationRoleSchema,
    parentId: z.string().uuid().nullable(),
    studentId: z.string().uuid().nullable(),
  }).refine((data) => (data.role === "parent" ? Boolean(data.parentId) && !data.studentId : Boolean(data.studentId) && !data.parentId), "Choose the correct family record"))
  .handler(async ({ data, context }) => {
    const { publicAppUrl } = await import("@/lib/telegram.server");
    const origin = publicAppUrl();
    const token = randomInvitationToken();
    const { data: invitationId, error } = await context.supabase.rpc("create_family_invitation_secure", {
      _token_hash: await invitationTokenHash(token),
      _email: data.email,
      _role: data.role,
      ...(data.role === "parent" && data.parentId ? { _parent_id: data.parentId } : {}),
      ...(data.role === "student" && data.studentId ? { _student_id: data.studentId } : {}),
    });
    if (error) throw new Error(error.message);
    const inviteUrl = `${origin}/invite/${token}`;
    const apiKey = process.env["RESEND_API_KEY"];
    if (!apiKey) return { invitationId, inviteUrl, role: data.role, delivery: "failed" as const };
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { deliverFamilyInvitation } = await import("@/lib/invitation-delivery.server");
      const delivery = await deliverFamilyInvitation(supabaseAdmin.auth.admin, data.email, inviteUrl, apiKey);
      return { invitationId, inviteUrl, role: data.role, delivery };
    } catch {
      // The invitation may already exist; never expose a provider response or a secret URL.
      return { invitationId, inviteUrl, role: data.role, delivery: "failed" as const };
    }
  });

export const getFamilyInvitation = createServerFn({ method: "GET" })
  .inputValidator(z.object({ token: invitationTokenSchema }))
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Invitation service is unavailable");
    const publicClient = createClient<Database>(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      } },
    });
    const { data: invitation, error } = await publicClient.rpc("get_family_invitation_secure", { _token_hash: await invitationTokenHash(data.token) });
    if (error) throw new Error("Could not open this invitation");
    return invitation as FamilyInvitation | null;
  });

export const acceptFamilyInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ token: invitationTokenSchema }))
  .handler(async ({ data, context }) => {
    const { data: role, error } = await context.supabase.rpc("accept_family_invitation_secure", { _token_hash: await invitationTokenHash(data.token) });
    if (error) throw new Error(error.message);
    if (role !== "parent" && role !== "student") throw new Error("Invitation role is invalid");
    return { role, destination: invitationDestination(role) };
  });

// Called only after the signed-in invitee has set a password. The marker is
// server-managed and cannot be changed through client user metadata.
export const completeInvitationPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { INVITATION_PENDING } = await import("@/lib/invitation-delivery.server");
    const current = await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (current.error || !current.data.user || !current.data.user.email_confirmed_at) throw new Error("Confirm your email first");
    if (current.data.user.app_metadata?.[INVITATION_PENDING] !== true) return;
    const updated = await supabaseAdmin.auth.admin.updateUserById(context.userId, { app_metadata: { ...current.data.user.app_metadata, [INVITATION_PENDING]: false } });
    if (updated.error) throw new Error("Could not finish account setup. Please try again.");
  });
