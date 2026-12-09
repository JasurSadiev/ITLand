import { createFileRoute } from "@tanstack/react-router";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

function matchesToken(provided: string, expected: string) {
  const digest = (value: string) => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(provided), digest(expected));
}

type Delivery = {
  id: string;
  attempts: number;
  notification: {
    title: string;
    message: string;
    type: string;
    user_id: string;
    conversation_id: string | null;
  } | {
    title: string;
    message: string;
    type: string;
    user_id: string;
    conversation_id: string | null;
  }[];
};

async function dispatch({ request }: { request: Request }) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: config, error: configError } = await supabaseAdmin.from("telegram_dispatcher_config").select("dispatch_token,enabled").eq("id", true).single();
        if (configError || !config) return new Response("Dispatch is not configured", { status: 500 });
        const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
        const cronSecret = process.env["CRON_SECRET"];
        const authorized = request.method === "GET"
          ? Boolean(token && cronSecret && matchesToken(token, cronSecret))
          : Boolean(token && matchesToken(token, config.dispatch_token));
        if (!authorized) return new Response("Unauthorized", { status: 401 });
        if (request.method === "POST") {
          const body = z.object({ source: z.literal("itland") }).safeParse(await request.json().catch(() => null));
          if (!body.success) return Response.json({ error: "Invalid dispatch request" }, { status: 400 });
        }
        if (!config.enabled) return Response.json({ ok: true, inactive: true });

        const { telegramConfig, telegramRequest } = await import("@/lib/telegram.server");
        let configTelegram: ReturnType<typeof telegramConfig>;
        try { configTelegram = telegramConfig(); }
        catch { return Response.json({ error: "Telegram credentials are not configured" }, { status: 503 }); }

        const { data, error } = await supabaseAdmin.from("telegram_deliveries")
          .select("id,attempts,notification:notifications!inner(title,message,type,user_id,conversation_id)")
          .is("sent_at", null).lt("attempts", 20).order("created_at").limit(10);
        if (error) { console.error(error.message); return Response.json({ error: "Could not load pending notifications" }, { status: 500 }); }
        const deliveries = (data ?? []) as Delivery[];
        const userIds = [...new Set(deliveries.flatMap((item) => {
          const notification = Array.isArray(item.notification) ? item.notification[0] : item.notification;
          return notification ? [notification.user_id] : [];
        }))];
        const { data: accounts } = userIds.length ? await supabaseAdmin.from("telegram_accounts").select("user_id,chat_id").in("user_id", userIds) : { data: [] };
        const accountByUser = new Map((accounts ?? []).map((account) => [account.user_id, account.chat_id]));
        let sent = 0;
        let failed = 0;

        for (const delivery of deliveries) {
          const notification = Array.isArray(delivery.notification) ? delivery.notification[0] : delivery.notification;
          if (!notification) continue;
          const chatId = accountByUser.get(notification.user_id);
          if (!chatId) continue;
          const now = new Date();
          const staleClaim = new Date(now.getTime() - 120000).toISOString();
          const { data: claimed } = await supabaseAdmin.from("telegram_deliveries").update({ claimed_at: now.toISOString(), attempts: delivery.attempts + 1 })
            .eq("id", delivery.id).is("sent_at", null).or(`claimed_at.is.null,claimed_at.lt.${staleClaim}`).select("id").maybeSingle();
          if (!claimed) continue;
          try {
            const text = `ITLand · ${notification.title}\n\n${notification.message}${notification.conversation_id ? "\n\nReply to this Telegram message to respond in the same private chat." : ""}`;
            const result = await telegramRequest<{ message_id: number }>(configTelegram.token, "sendMessage", { chat_id: chatId, text });
            if (typeof result.message_id !== "number") throw new Error("Telegram did not return a message ID");
            const { error: updateError } = await supabaseAdmin.from("telegram_deliveries").update({ telegram_message_id: result.message_id, sent_at: new Date().toISOString(), claimed_at: null, last_error: null }).eq("id", delivery.id);
            if (updateError) throw updateError;
            sent += 1;
          } catch (deliveryError) {
            failed += 1;
            const message = deliveryError instanceof Error ? deliveryError.message : "Telegram delivery failed";
            console.error(message);
            await supabaseAdmin.from("telegram_deliveries").update({ claimed_at: null, last_error: message.slice(0, 500) }).eq("id", delivery.id);
          }
        }
        return Response.json({ ok: true, sent, failed });
}

export const Route = createFileRoute("/api/public/telegram/dispatch")({
  server: { handlers: { POST: dispatch, GET: dispatch } },
});
