// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { invitationCode, invitationSecret, sendUsernameInvitation, usernameInvitationCodeHash, usernameInvitationTokenHash, isUsernameInvitationIdentity } from "@/lib/username-invitation.server";
import type { User } from "@supabase/supabase-js";

afterEach(() => vi.unstubAllGlobals());
describe("username invitations", () => {
  it("creates private tokens and link-bound codes", () => {
    const token = invitationSecret(), other = invitationSecret(), code = invitationCode();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(code).toMatch(/^\d{8}$/);
    expect(usernameInvitationTokenHash(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(usernameInvitationCodeHash(token, code)).not.toBe(usernameInvitationCodeHash(other, code));
  });
  it("delivers the code and link as readable text and detects rejected delivery", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "accepted" }) });
    vi.stubGlobal("fetch", fetch);
    await sendUsernameInvitation("parent@example.test", "https://example.test/invite/test", "12345678", "student", "key");
    const message = JSON.parse(fetch.mock.calls[0]![1].body as string) as { text: string; to: string[] };
    expect(message.to).toEqual(["parent@example.test"]);
    expect(message.text).toContain("\n\nhttps://example.test/invite/test\n\n");
    expect(message.text).toContain("12345678");
    fetch.mockResolvedValue({ ok: false });
    await expect(sendUsernameInvitation("parent@example.test", "https://example.test", "12345678", "parent", "key")).rejects.toThrow("Could not send");
  });
  it("only retries identities with the exact invitation and role markers", () => {
    const invitation = { invitation_id: "invite", role: "student" as const, parent_id: null, student_id: "child" };
    const user = { app_metadata: { itland_family_invitation_id: "invite", itland_family_role: "student", itland_student_username: "childname", itland_student_id: "child" } } as unknown as User;
    expect(isUsernameInvitationIdentity(user, invitation, "childname")).toBe(true);
    expect(isUsernameInvitationIdentity(user, { ...invitation, invitation_id: "other" }, "childname")).toBe(false);
    expect(isUsernameInvitationIdentity(user, { ...invitation, student_id: "sibling" }, "childname")).toBe(false);
  });
});
