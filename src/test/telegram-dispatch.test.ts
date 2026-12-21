import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from } }));
import { Route } from "@/routes/api/public/telegram/dispatch";

const handlers = (Route.options as unknown as {
  server: { handlers: Record<"GET" | "POST", (context: { request: Request }) => Promise<Response>> };
}).server.handlers;

function request(method: "GET" | "POST", token: string) {
  return new Request("https://example.test/api/public/telegram/dispatch", {
    method, headers: { authorization: `Bearer ${token}` },
    ...(method === "POST" ? { body: JSON.stringify({ source: "itland" }) } : {}),
  });
}

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "cron-secret");
  from.mockReset();
  from.mockImplementation(() => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { dispatch_token: "database-secret", enabled: false }, error: null }) }) }) }));
});
afterEach(() => vi.unstubAllEnvs());

describe("Telegram dispatch authentication", () => {
  it("requires the Vercel cron secret for GET, not the database dispatch token", async () => {
    expect((await handlers.GET({ request: request("GET", "database-secret") })).status).toBe(401);
    expect(await (await handlers.GET({ request: request("GET", "cron-secret") })).json()).toEqual({ ok: true, inactive: true });
  });
  it("requires the database dispatch token for POST, not the cron secret", async () => {
    expect((await handlers.POST({ request: request("POST", "cron-secret") })).status).toBe(401);
    expect(await (await handlers.POST({ request: request("POST", "database-secret") })).json()).toEqual({ ok: true, inactive: true });
  });
  it("rejects cron requests when no cron secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await handlers.GET({ request: request("GET", "cron-secret") })).status).toBe(401);
  });
});
