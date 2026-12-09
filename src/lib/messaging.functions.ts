import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { messageBodySchema, telegramChatIdSchema, type ChatMessage, type ConversationSummary } from "@/lib/messaging";

const conversationId = z.string().uuid();

export const listConversations = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error: ensureError } = await context.supabase.rpc("ensure_messaging_conversations_secure");
    if (ensureError) throw new Error(ensureError.message);
    const { data, error } = await context.supabase.rpc("list_conversations_secure");
    if (error) throw new Error(error.message);
    return (data ?? []) as ConversationSummary[];
  });

export const listConversationMessages = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ conversationId, before: z.string().datetime({ offset: true }).optional() }))
  .handler(async ({ data, context }) => {
    const { data: messages, error } = await context.supabase.rpc("get_conversation_messages_page_secure", { _conversation_id: data.conversationId, ...(data.before ? { _before: data.before } : {}) });
    if (error) throw new Error(error.message);
    return (messages ?? []) as ChatMessage[];
  });

export const sendChatMessage = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ conversationId, body: messageBodySchema, messageId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("send_conversation_message_secure", { _conversation_id: data.conversationId, _body: data.body, _message_id: data.messageId });
    if (error) throw new Error(error.message);
    return id;
  });

export const markConversationRead = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ conversationId, messageId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("mark_conversation_message_read_secure", { _conversation_id: data.conversationId, _message_id: data.messageId });
    if (error) throw new Error(error.message);
  });

export const getTelegramSettings = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: teacher, error: roleError } = await context.supabase.rpc("is_teacher");
    if (roleError || !teacher) throw new Error("Only the teacher can manage Telegram settings");
    const { data, error } = await context.supabase.from("telegram_accounts").select("chat_id").eq("user_id", context.userId).maybeSingle();
    if (error) throw new Error(error.message);
    const { telegramConfig, publicAppUrl } = await import("@/lib/telegram.server");
    let credentialsConfigured = false;
    try { telegramConfig(); publicAppUrl(); credentialsConfigured = true; } catch { /* setup is incomplete */ }
    return { chatId: data?.chat_id ?? "", credentialsConfigured };
  });

export const saveTelegramChatId = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ chatId: telegramChatIdSchema }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_telegram_chat_id_secure", { _chat_id: data.chatId });
    if (error) throw new Error(error.message);
  });

// Only a signed-in teacher can register a webhook or enable delivery. The endpoint
// comes from trusted server configuration, never from the request or browser.
export const configureTelegram = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: teacher, error: roleError } = await context.supabase.rpc("is_teacher");
    if (roleError || !teacher) throw new Error("Only the teacher can configure Telegram");
    const { telegramConfig, telegramRequest, publicAppUrl } = await import("@/lib/telegram.server");
    const { token, webhookSecret } = telegramConfig();
    const origin = publicAppUrl();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Stop dispatch to any old deployment before changing the webhook or target.
    const { data: disabled, error: disableError } = await supabaseAdmin.from("telegram_dispatcher_config")
      .update({ enabled: false }).eq("id", true).select("id").maybeSingle();
    if (disableError || !disabled) throw new Error("Telegram dispatcher configuration is missing or unavailable");
    try {
      const registered = await telegramRequest<boolean>(token, "setWebhook", {
        url: `${origin}/api/public/telegram/webhook`, secret_token: webhookSecret, allowed_updates: ["message"],
      });
      if (!registered) throw new Error("Telegram did not register the webhook");
      const { data: enabled, error } = await supabaseAdmin.from("telegram_dispatcher_config")
        .update({ endpoint_url: `${origin}/api/public/telegram/dispatch`, enabled: true }).eq("id", true).select("id").maybeSingle();
      if (error || !enabled) throw new Error("Could not enable Telegram dispatch");
    } catch (error) {
      // Leave the old destination disabled if registration fails.
      throw new Error(error instanceof Error ? error.message : "Could not configure Telegram");
    }
  });
