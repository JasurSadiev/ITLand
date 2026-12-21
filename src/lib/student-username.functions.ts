import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { studentAuthEmail, studentPasswordSchema, studentUsernameSchema } from "@/lib/student-username";
import { invitationEmailSchema, invitationTokenSchema } from "@/lib/invitations";

const child = z.object({ studentId: z.string().uuid() });
const credentials = child.extend({ username: studentUsernameSchema, password: studentPasswordSchema });

type Account = { user_id: string; username: string };

export const getStudentUsernameAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth]).inputValidator(child)
  .handler(async ({ data, context }) => {
    // This RPC rechecks the verified parent's current relationship and returns
    // only the linked student's account. Generated Supabase types are read-only.
    const client = context.supabase as unknown as SupabaseClient;
    const result = await client.rpc("parent_student_username_account", { _student_id: data.studentId });
    if (result.error) throw new Error("Could not load the student account.");
    const account = (result.data as Account[] | null)?.[0];
    return account ? { username: account.username } : null;
  });

// New student accounts require a teacher invitation and email verification.
// Keep this endpoint for older clients but do not provision a new identity.
export const createStudentUsernameAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator(credentials)
  .handler(async () => { throw new Error("Ask the teacher to invite the student to create their login."); });

export const resetStudentUsernamePassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator(child.extend({ password: studentPasswordSchema }))
  .handler(async ({ data, context }) => {
    const client = context.supabase as unknown as SupabaseClient;
    const result = await client.rpc("parent_student_username_account", { _student_id: data.studentId });
    const account = (result.data as Account[] | null)?.[0];
    if (result.error || !account) throw new Error("Only a linked, verified parent can reset this password.");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { isStudentUsernameIdentity } = await import("@/lib/student-username.server");
    const user = await supabaseAdmin.auth.admin.getUserById(account.user_id);
    if (user.error || !user.data.user || !isStudentUsernameIdentity(user.data.user, account.username, data.studentId)) throw new Error("Student account is unavailable.");
    const invalidated = await (supabaseAdmin as unknown as SupabaseClient).rpc("invalidate_student_recovery", { _student_id: data.studentId });
    if (invalidated.error) throw new Error("Could not reset the student password.");
    const updated = await supabaseAdmin.auth.admin.updateUserById(account.user_id, { password: data.password, email: studentAuthEmail(account.username), email_confirm: true });
    if (updated.error) throw new Error("Could not reset the student password.");
    return { username: account.username };
  });

export const requestStudentPasswordRecovery = createServerFn({ method: "POST" })
  .inputValidator(z.object({ username: studentUsernameSchema, email: invitationEmailSchema }))
  .handler(async ({ data }) => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { publicAppUrl } = await import("@/lib/telegram.server");
      const { sendStudentRecovery } = await import("@/lib/student-recovery.server");
      await sendStudentRecovery(supabaseAdmin as unknown as SupabaseClient, data.username, data.email, publicAppUrl(), process.env["RESEND_API_KEY"] ?? "");
    } catch {
      // Do not reveal whether the requested username or email exists.
    }
    return { requested: true };
  });

export const completeStudentPasswordRecovery = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: invitationTokenSchema, password: studentPasswordSchema }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { hashRecoveryValue } = await import("@/lib/student-recovery.server");
    const { isStudentUsernameIdentity } = await import("@/lib/student-username.server");
    const result = await (supabaseAdmin as unknown as SupabaseClient).rpc("consume_student_recovery", { _token_hash: hashRecoveryValue(data.token) });
    const account = (result.data as (Account & { student_id: string })[] | null)?.[0];
    if (result.error || !account) throw new Error("This recovery link is invalid or expired. Request a new one.");
    const user = await supabaseAdmin.auth.admin.getUserById(account.user_id);
    if (user.error || !user.data.user || !isStudentUsernameIdentity(user.data.user, account.username, account.student_id)) throw new Error("This recovery link is invalid or expired. Request a new one.");
    const updated = await supabaseAdmin.auth.admin.updateUserById(account.user_id, { password: data.password, email: studentAuthEmail(account.username), email_confirm: true });
    if (updated.error) throw new Error("Could not update the password. Request a new recovery link and try again.");
    return { updated: true };
  });
