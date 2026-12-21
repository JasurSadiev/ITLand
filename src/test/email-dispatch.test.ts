import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), send: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock("@/lib/email-reminder.server", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/email-reminder.server")>()), sendReminder: mocks.send }));
import { Route } from "@/routes/api/public/email/dispatch";
const handler = (Route.options.server!.handlers as { POST: (arg: { request: Request }) => Promise<Response> }).POST;
const makeRequest = (token: string, body = { source: "itland" }) => new Request("https://site.invalid/api/public/email/dispatch", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const item = { id: "one", claim_token: "claim", recipient: "parent@test.invalid" };
beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("RESEND_API_KEY", "secret"); mocks.from.mockReturnValue({ select: () => ({ eq: () => ({ single: async () => ({ data: { enabled: true, dispatch_token: "token" }, error: null }) }) }) }); });
describe("email dispatch", () => {
  it("rejects unauthorized invocations without claiming work", async () => { expect((await handler({ request: makeRequest("wrong") })).status).toBe(401); expect(mocks.rpc).not.toHaveBeenCalled(); });
  it("does not claim or send when delivery is paused", async () => { mocks.from.mockReturnValue({ select: () => ({ eq: () => ({ single: async () => ({ data: { enabled: false, dispatch_token: "token" }, error: null }) }) }) }); const response = await handler({ request: makeRequest("token") }); expect(await response.json()).toEqual({ ok: true, inactive: true }); expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.send).not.toHaveBeenCalled(); });
  it("does not send an invalidated reminder", async () => { mocks.rpc.mockImplementation(async (name: string) => name === "claim_email_reminders" ? { data: [item] } : name === "email_reminder_still_valid" ? { data: false } : { data: true }); const response = await handler({ request: makeRequest("token") }); expect(await response.json()).toMatchObject({ sent: 0 }); expect(mocks.send).not.toHaveBeenCalled(); });
  it("records provider acceptance after a valid claim", async () => { mocks.rpc.mockImplementation(async (name: string) => name === "claim_email_reminders" ? { data: [item] } : { data: true }); mocks.send.mockResolvedValue("message-id"); const response = await handler({ request: makeRequest("token") }); expect(await response.json()).toMatchObject({ sent: 1 }); expect(mocks.rpc).toHaveBeenCalledWith("finish_email_reminder", expect.objectContaining({ _provider_id: "message-id" })); });
});
