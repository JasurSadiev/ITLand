import { z } from "zod";

export const familyInvitationRoleSchema = z.enum(["parent", "student"]);
export const invitationTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "Invalid invitation link");
export const invitationEmailSchema = z.string().trim().toLowerCase().email("Enter a valid email address").max(320);

export type FamilyInvitationRole = z.infer<typeof familyInvitationRoleSchema>;
export type FamilyInvitation = {
  role: FamilyInvitationRole;
  email: string;
  recipientName: string;
  expiresAt: string;
  status: "pending" | "accepted" | "expired" | "revoked";
};

export function invitationDestination(role: FamilyInvitationRole) {
  return role === "parent" ? "/parent" : "/student";
}
