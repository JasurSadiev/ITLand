import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deliverFamilyInvitation, INVITATION_PENDING } from "@/lib/invitation-delivery.server";

type Admin = SupabaseClient["auth"]["admin"];
const email = "family@example.test";
const inviteUrl = "https://my-itland.com/invite/private-token";
const pendingUser = { id: "user", email, email_confirmed_at: null, app_metadata: { [INVITATION_PENDING]: true } };
function setup() {
  const admin = { createUser: vi.fn().mockResolvedValue({ data: { user: pendingUser }, error: null }), listUsers: vi.fn(), generateLink: vi.fn().mockResolvedValue({ data: { properties: { email_otp: "12345678" } }, error: null }) };
  const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "accepted" }), { status: 200 }));
  vi.stubGlobal("fetch", send);
  return { admin, send, call: () => deliverFamilyInvitation(admin as unknown as Admin, email, inviteUrl, "provider-secret") };
}
afterEach(() => vi.unstubAllGlobals());
describe("teacher-issued invitations", () => {
  it("provisions an unconfirmed account with a random password and emails verification", async () => {
    const { admin, send, call } = setup();
    expect(await call()).toBe("sent");
    expect(admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ email, email_confirm: false, app_metadata: { [INVITATION_PENDING]: true }, password: expect.any(String) }));
    expect(admin.generateLink).toHaveBeenCalledWith({ type: "invite", email, options: { redirectTo: inviteUrl } });
    const body = JSON.parse(send.mock.calls[0]![1].body as string);
    expect(body.to).toEqual([email]);
    expect(body.text).toContain(inviteUrl);
    expect(body.text).toContain("12345678");
  });
  it("does not reset or email an existing confirmed account", async () => {
    const { admin, send, call } = setup();
    admin.createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists" } });
    admin.listUsers.mockResolvedValue({ data: { users: [{ ...pendingUser, email_confirmed_at: "verified", app_metadata: {} }] }, error: null });
    expect(await call()).toBe("existing");
    expect(admin.generateLink).not.toHaveBeenCalled(); expect(send).not.toHaveBeenCalled();
  });
  it("refuses to confirm an unknown unverified account", async () => {
    const { admin, send, call } = setup();
    admin.createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists" } });
    admin.listUsers.mockResolvedValue({ data: { users: [{ ...pendingUser, app_metadata: {} }] }, error: null });
    await expect(call()).rejects.toThrow("unfinished account");
    expect(admin.generateLink).not.toHaveBeenCalled(); expect(send).not.toHaveBeenCalled();
  });
  it("resends to an already confirmed account still completing setup", async () => {
    const { admin, call } = setup();
    admin.createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists" } });
    admin.listUsers.mockResolvedValue({ data: { users: [{ ...pendingUser, email_confirmed_at: "verified" }] }, error: null });
    expect(await call()).toBe("sent");
    expect(admin.generateLink).toHaveBeenCalledWith({ type: "magiclink", email, options: { redirectTo: inviteUrl } });
  });
  it("does not claim delivery if the provider rejects it", async () => {
    const { send, call } = setup(); send.mockResolvedValue(new Response("rejected", { status: 403 }));
    await expect(call()).rejects.toThrow("Could not send");
  });
});
