import { z } from "zod";

// These addresses are internal Supabase identifiers, not mailboxes. Never send
// invitations or recovery messages to them; the linked parent receives those.
export const studentUsernameSchema = z.string().trim().toLowerCase()
  .regex(/^[a-z0-9][a-z0-9_]{2,23}$/, "Use 3–24 letters, numbers or underscores, starting with a letter or number.");
export const studentPasswordSchema = z.string().min(8, "Use at least 8 characters.")
  .refine(value => new TextEncoder().encode(value).length <= 72, "Use at most 72 UTF-8 bytes.");
export function studentAuthEmail(username: string) {
  return `${studentUsernameSchema.parse(username)}@students.itland.invalid`;
}
