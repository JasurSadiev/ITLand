import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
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
    const token = randomInvitationToken();
    const { data: invitationId, error } = await context.supabase.rpc("create_family_invitation_secure", {
      _token_hash: await invitationTokenHash(token),
      _email: data.email,
      _role: data.role,
      ...(data.role === "parent" && data.parentId ? { _parent_id: data.parentId } : {}),
      ...(data.role === "student" && data.studentId ? { _student_id: data.studentId } : {}),
    });
    if (error) throw new Error(error.message);
    const origin = new URL(getRequest().url).origin;
    return { invitationId, inviteUrl: `${origin}/invite/${token}`, role: data.role };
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
