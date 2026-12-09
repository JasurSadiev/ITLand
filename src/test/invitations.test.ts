import { describe, expect, it } from "vitest";
import { invitationDestination, invitationEmailSchema, invitationTokenSchema } from "@/lib/invitations";

describe("family invitation rules", () => {
  it("sends an invited parent to the parent cabinet", () => {
    expect(invitationDestination("parent")).toBe("/parent");
  });

  it("sends an invited student to the student cabinet", () => {
    expect(invitationDestination("student")).toBe("/student");
  });

  it("normalizes the invited email for exact account matching", () => {
    expect(invitationEmailSchema.parse("  Learner@Example.com ")).toBe("learner@example.com");
  });

  it("rejects malformed invitation tokens", () => {
    expect(invitationTokenSchema.safeParse("not-a-private-invitation").success).toBe(false);
  });
});
