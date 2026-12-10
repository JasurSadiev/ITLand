import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { studentAuthEmail, studentPasswordSchema, studentUsernameSchema } from "@/lib/student-username";
import { isStudentUsernameIdentity, prepareStudentIdentity } from "@/lib/student-username.server";
import { hashRecoveryValue, sendStudentRecovery } from "@/lib/student-recovery.server";

type Admin = SupabaseClient["auth"]["admin"];
const studentId = "student-id";
const username = "learner_12";
const email = "learner_12@students.itland.invalid";
const user = { id: "account-id", email, app_metadata: { itland_student_username: username, itland_student_id: studentId } };
afterEach(() => vi.unstubAllGlobals());

describe("student usernames", () => {
  it("normalizes usernames, rejects aliases and validates UTF-8 password length", () => {
    expect(studentAuthEmail(" Learner_12 ")).toBe(email);
    expect(studentUsernameSchema.safeParse("real@school.test").success).toBe(false);
    expect(studentUsernameSchema.safeParse("ab").success).toBe(false);
    expect(studentUsernameSchema.safeParse("_starts_wrong").success).toBe(false);
    expect(studentPasswordSchema.safeParse("abc12345").success).toBe(true);
    expect(studentPasswordSchema.safeParse("🙂".repeat(19)).success).toBe(false);
  });
  it("creates with a strong temporary password and server-managed markers", async () => {
    const admin = { createUser: vi.fn().mockResolvedValue({ data: { user }, error: null }), listUsers: vi.fn() };
    expect(await prepareStudentIdentity(admin as unknown as Admin, studentId, username)).toBe("account-id");
    const args = admin.createUser.mock.calls[0]![0];
    expect(args).toMatchObject({ email, email_confirm: true, app_metadata: user.app_metadata });
    expect(args.password).toMatch(/[A-Z]/); expect(args.password).toMatch(/[a-z]/); expect(args.password).toMatch(/[0-9]/); expect(args.password).toMatch(/[!]/);
    expect(Buffer.byteLength(args.password)).toBeLessThanOrEqual(72);
  });
  it("retries only an account marked for the same child", async () => {
    const admin = { createUser: vi.fn().mockResolvedValue({ data: { user: null }, error: { code: "email_exists" } }), listUsers: vi.fn().mockResolvedValue({ data: { users: [user] }, error: null }) };
    expect(await prepareStudentIdentity(admin as unknown as Admin, studentId, username)).toBe("account-id");
    expect(isStudentUsernameIdentity(user as never, username, "another-student")).toBe(false);
    await expect(prepareStudentIdentity(admin as unknown as Admin, "another-student", username)).rejects.toThrow("unavailable");
  });
});

describe("student password recovery delivery", () => {
  it("sends only to the database-verified parent, with a fragment token whose hash is stored", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [{ recipient: "parent@example.test", student_name: "Child" }], error: null });
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "ok" }), { status: 200 })); vi.stubGlobal("fetch", send);
    await sendStudentRecovery({ rpc } as unknown as SupabaseClient, username, "parent@example.test", "https://school.example", "secret");
    const body = JSON.parse(send.mock.calls[0]![1].body);
    expect(body.to).toEqual(["parent@example.test"]);
    const token = body.text.match(/#student=([A-Za-z0-9_-]{43})/)[1];
    expect(rpc.mock.calls[0]![1]._token_hash).toBe(hashRecoveryValue(token));
    expect(rpc.mock.calls[0]![1]._email_hash).toBe(hashRecoveryValue("parent@example.test"));
    expect(body.text).not.toContain("secret");
  });
  it("does not send for unlinked or throttled requests", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null });
    const send = vi.fn(); vi.stubGlobal("fetch", send);
    await sendStudentRecovery({ rpc } as unknown as SupabaseClient, username, "nobody@example.test", "https://school.example", "secret");
    expect(send).not.toHaveBeenCalled();
  });
});
