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

async function assertTeacher(context: { supabase: SupabaseClient }) {
  const role = await context.supabase.rpc("is_teacher");
  if (role.error || !role.data) throw new Error("Only a teacher can manage email reminders");
}

export const sendEmailReminderTest = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertTeacher({ supabase: context.supabase as unknown as SupabaseClient });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const user = await supabaseAdmin.auth.admin.getUserById(context.userId);
  if (user.error || !user.data.user?.email || !user.data.user.email_confirmed_at) throw new Error("Your account needs a confirmed email address");
  const apiKey = process.env["RESEND_API_KEY"];
  if (!apiKey) throw new Error("Email service is not configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ from: "ITLand <reminders@mail.my-itland.com>", to: [user.data.user.email], subject: "ITLand email reminder test", text: "This is a test of ITLand's email service. No parent reminders have been sent by this test." }),
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Email provider rejected the test (status ${response.status})`);
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("id" in result) || typeof result.id !== "string" || !result.id) throw new Error("The email provider did not confirm the test");
});

export const setEmailReminderDelivery = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ enabled: z.boolean() }))
  .handler(async ({ context, data }) => {
    await assertTeacher({ supabase: context.supabase as unknown as SupabaseClient });
    if (data.enabled && !process.env["RESEND_API_KEY"]) throw new Error("Email service is not configured");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const admin = supabaseAdmin as unknown as SupabaseClient;
    const result = await admin.from("email_reminder_dispatch_config").update({ enabled: data.enabled }).eq("id", true).select("id").single();
    if (result.error || !result.data) throw new Error("Could not change email reminder delivery");
  });
