import { createFileRoute } from "@tanstack/react-router";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const updateSchema = z.object({
  update_id: z.number().int(),
  message: z.object({
    message_id: z.number().int(),
    chat: z.object({ id: z.number().int().positive(), type: z.literal("private") }),
    from: z.object({ id: z.number().int().positive(), is_bot: z.literal(false) }),
    text: z.string().max(5000).optional(),
    reply_to_message: z.object({ message_id: z.number().int() }).optional(),
  }).optional(),
});

function matchesSecret(provided: string, expected: string) {
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(provided), digest(expected));
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { telegramConfig, telegramRequest } = await import("@/lib/telegram.server");
        let config: ReturnType<typeof telegramConfig>;
        try { config = telegramConfig(); }
        catch { return Response.json({ error: "Telegram credentials are not configured" }, { status: 503 }); }
        const send = (chatId: number, text: string) => telegramRequest(config.token, "sendMessage", { chat_id: chatId, text });
        const providedSecret = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
        if (!matchesSecret(providedSecret, config.webhookSecret)) return new Response("Unauthorized", { status: 401 });
        const parsed = updateSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return Response.json({ ok: true, ignored: true });
        const update = parsed.data;
        const message = update.message;
        if (!message || message.from.id !== message.chat.id) return Response.json({ ok: true, ignored: true });

        try {
          if (message.text?.startsWith("/start")) {
            await send(message.chat.id, `Welcome to ITLand. Your numeric chat ID is ${message.chat.id}. Save it in Settings → Telegram notifications. Reply to a new-message notification to respond in that private chat.`);
            return Response.json({ ok: true });
          }
          if (!message.reply_to_message || !message.text?.trim()) {
            await send(message.chat.id, "To respond in ITLand, use Telegram’s Reply action on a new-message notification, then write your response.");
            return Response.json({ ok: true });
          }
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin.rpc("reply_to_telegram_message_secure", {
            _update_id: update.update_id,
            _chat_id: String(message.chat.id),
            _reply_to_message_id: message.reply_to_message.message_id,
            _body: message.text,
          });
          if (error) {
            // Only expected validation failures should be acknowledged. Transient database
            // errors must remain retryable, and internal details must not be sent to Telegram.
            if (error.code !== "P0001") {
              console.error("Telegram reply could not be saved", error.code);
              return Response.json({ error: "Could not process the Telegram update" }, { status: 502 });
            }
            await send(message.chat.id, "Could not send that reply. Make sure this chat is connected to the teacher account, reply to a new-message notification, and use 1 to 4000 characters.");
            return Response.json({ ok: true, rejected: true });
          }
          await send(message.chat.id, "Your reply was added to the private ITLand chat.");
          return Response.json({ ok: true });
        } catch (error) {
          console.error(error instanceof Error ? error.message : "Telegram webhook failed");
          return Response.json({ error: "Could not process the Telegram update" }, { status: 502 });
        }
      },
    },
  },
});
