import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));

import { Route } from "@/routes/api/public/telegram/webhook";

const post = (Route.options as unknown as {
  server: { handlers: { POST: (context: { request: Request }) => Promise<Response> } };
}).server.handlers.POST;

const update = {
  update_id: 123,
  message: {
    message_id: 456,
    chat: { id: 789, type: "private" },
    from: { id: 789, is_bot: false },
    text: "Thanks!",
    reply_to_message: { message_id: 42 },
  },
};

function request(secret: string, body: unknown = update) {
  return new Request("https://example.test/api/public/telegram/webhook", {
    method: "POST",
    headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": secret },
    body: JSON.stringify(body),
  });
}

const secret = "test-webhook-secret";

describe("Telegram webhook", () => {
  beforeEach(() => {
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", secret);
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:fake-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, result: { message_id: 123 } }), { status: 200 })));
    rpc.mockReset();
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it("rejects an invalid webhook secret before accessing the database", async () => {
    const response = await post({ request: request("wrong") });
    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("ignores group or mismatched private-chat senders", async () => {
    const response = await post({ request: request(secret, { ...update, message: { ...update.message, from: { id: 111, is_bot: false } } }) });
    expect(await response.json()).toEqual({ ok: true, ignored: true });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("passes reply identity to the protected, idempotent RPC", async () => {
    rpc.mockResolvedValue({ error: null });
    const response = await post({ request: request(secret) });
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("reply_to_telegram_message_secure", {
      _update_id: 123, _chat_id: "789", _reply_to_message_id: 42, _body: "Thanks!",
    });
  });

  it("retries unexpected database failures without exposing the error to Telegram", async () => {
    rpc.mockResolvedValue({ error: { code: "08006", message: "internal database error" } });
    const response = await post({ request: request(secret) });
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("internal database error");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("acknowledges validation failures with a generic Telegram message", async () => {
    rpc.mockResolvedValue({ error: { code: "P0001", message: "internal detail" } });
    const response = await post({ request: request(secret) });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, rejected: true });
    expect(JSON.stringify(vi.mocked(fetch).mock.calls)).not.toContain("internal detail");
  });
});
