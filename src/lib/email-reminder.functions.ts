import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listEmailReminderPreferences = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const db = context.supabase as unknown as SupabaseClient;
  const { data, error } = await db.rpc("list_email_reminder_preferences_secure");
  if (error) throw new Error(error.message);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const admin = supabaseAdmin as unknown as SupabaseClient;
  const config = await admin.from("email_reminder_dispatch_config").select("enabled").eq("id", true).single();
  if (config.error || !config.data) throw new Error("Email reminder configuration is unavailable");
  return { preferences: (data ?? []) as { parent_id: string; enabled: boolean }[], enabled: config.data.enabled as boolean };
});
export const setEmailReminderPreference = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ parentId: z.string().uuid(), enabled: z.boolean() }))
  .handler(async ({ data, context }) => {
    const db = context.supabase as unknown as SupabaseClient;
    const { error } = await db.rpc("set_email_reminder_preference_secure", { _parent_id: data.parentId, _enabled: data.enabled });
    if (error) throw new Error(error.message);
  });
