import { randomBytes } from "node:crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { studentAuthEmail } from "./student-username";

const USERNAME_MARKER = "itland_student_username";
const STUDENT_MARKER = "itland_student_id";
type Admin = SupabaseClient["auth"]["admin"];

async function findByEmail(admin: Admin, email: string) {
  for (let page = 1; page <= 100; page++) {
    const result = await admin.listUsers({ page, perPage: 1000 });
    if (result.error) throw new Error("Could not check the student account.");
    const user = result.data.users.find(item => item.email?.toLowerCase() === email);
    if (user) return user;
    if (result.data.users.length < 1000) return null;
  }
  throw new Error("Could not check the student account.");
}

export function isStudentUsernameIdentity(user: User, username: string, studentId: string) {
  return user.app_metadata?.[USERNAME_MARKER] === username && user.app_metadata?.[STUDENT_MARKER] === studentId;
}

// Provision with a random password first. If linking or setting the chosen
// password fails, the student cannot sign in with that unknown password. The
// server-managed markers permit a safe retry for this same student and username.
export async function prepareStudentIdentity(admin: Admin, studentId: string, username: string) {
  const email = studentAuthEmail(username);
  const temporaryPassword = `${randomBytes(42).toString("base64url")}aA1!`;
  const created = await admin.createUser({
    email, email_confirm: true, password: temporaryPassword,
    app_metadata: { [USERNAME_MARKER]: username, [STUDENT_MARKER]: studentId },
  });
  let user = created.data.user;
  if (created.error) {
    if (created.error.code !== "email_exists" && created.error.code !== "user_already_exists") throw new Error("Could not prepare the student account.");
    user = await findByEmail(admin, email);
  }
  if (!user || !isStudentUsernameIdentity(user, username, studentId)) throw new Error("That username is unavailable. Choose another one.");
  return user.id;
}
