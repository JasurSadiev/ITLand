import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { invitationEmailSchema, invitationTokenSchema } from "@/lib/invitations";
import { studentAuthEmail, studentPasswordSchema, studentUsernameSchema } from "@/lib/student-username";

export const requestParentUsernameRecovery = createServerFn({ method: "POST" })
  .inputValidator(z.object({ username: studentUsernameSchema, email: invitationEmailSchema }))
  .handler(async ({ data }) => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { publicAppUrl } = await import("@/lib/telegram.server");
      const { sendParentUsernameRecovery } = await import("@/lib/student-recovery.server");
      await sendParentUsernameRecovery(supabaseAdmin as unknown as SupabaseClient, data.username, data.email, publicAppUrl(), process.env["RESEND_API_KEY"] ?? "");
    } catch { /* Same response whether the account exists or not. */ }
    return { requested: true };
  });

export const completeParentUsernameRecovery = createServerFn({ method: "POST" })
  .inputValidator(z.object({ token: invitationTokenSchema, password: studentPasswordSchema }))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { hashRecoveryValue } = await import("@/lib/student-recovery.server");
    const result = await (supabaseAdmin as unknown as SupabaseClient).rpc("consume_parent_username_recovery", { _token_hash: hashRecoveryValue(data.token) });
    const account = (result.data as { user_id: string; parent_id: string; username: string }[] | null)?.[0];
    if (result.error || !account) throw new Error("This recovery link is invalid or expired. Request a new one.");
    const user = await supabaseAdmin.auth.admin.getUserById(account.user_id);
    if (user.error || !user.data.user || user.data.user.app_metadata?.["itland_parent_username"] !== account.username || user.data.user.app_metadata?.["itland_parent_id"] !== account.parent_id) throw new Error("This recovery link is invalid or expired. Request a new one.");
    const updated = await supabaseAdmin.auth.admin.updateUserById(account.user_id, { password: data.password, email: studentAuthEmail(account.username), email_confirm: true });
    if (updated.error) throw new Error("Could not update the password. Request a new recovery link and try again.");
    return { updated: true };
  });
