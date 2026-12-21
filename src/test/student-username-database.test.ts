// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// An isolated PostgreSQL instance with just the existing ITLand dependencies.
// No production database, email provider or Supabase Auth service is contacted.
const db = new PGlite();
const parent = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const child = "10000000-0000-4000-8000-000000000003";
const student = "20000000-0000-4000-8000-000000000001";
const parentRow = "30000000-0000-4000-8000-000000000001";
const hash = "b".repeat(64);
async function as(role: string, id: string, query: string) {
  await db.exec(`SET ROLE ${role}; SELECT set_config('request.jwt.claim.sub','${id}',false);`);
  try { return (await db.query(query)).rows as Record<string, unknown>[]; }
  finally { await db.exec("RESET ROLE"); }
}

beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth; CREATE TYPE public.app_role AS ENUM ('admin','parent','student');
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz, raw_app_meta_data jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id), full_name text);
    CREATE TABLE public.user_roles(user_id uuid REFERENCES auth.users(id), role public.app_role, UNIQUE(user_id,role));
    CREATE TABLE public.students(id uuid PRIMARY KEY, full_name text NOT NULL, profile_id uuid REFERENCES public.profiles(id), active boolean NOT NULL DEFAULT true);
    CREATE TABLE public.parents(id uuid PRIMARY KEY, profile_id uuid REFERENCES public.profiles(id), active boolean NOT NULL DEFAULT true);
    CREATE TABLE public.parent_student_relationships(parent_id uuid REFERENCES public.parents(id), student_id uuid REFERENCES public.students(id));
    CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.user_roles WHERE user_id=auth.uid() AND role='admin') $$;
    CREATE FUNCTION public.is_parent_of_student(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.parents p JOIN public.parent_student_relationships r ON r.parent_id=p.id WHERE p.profile_id=auth.uid() AND r.student_id=sid) $$;
    CREATE FUNCTION public.is_student_self(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.students WHERE id=sid AND profile_id=auth.uid()) $$;
    GRANT USAGE ON SCHEMA public,auth TO authenticated,service_role; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated,service_role;
  `);
  await db.exec(await readFile(new URL("../../setup/student-username-accounts.sql", import.meta.url), "utf8"));
  await db.exec(`
    INSERT INTO auth.users VALUES ('${parent}','parent@example.test',now(),'{}'),('${other}','other@example.test',now(),'{}'),('${child}','learner@students.itland.invalid',now(),'{"itland_student_username":"learner","itland_student_id":"${student}"}');
    INSERT INTO public.profiles SELECT id, email FROM auth.users;
    INSERT INTO public.user_roles VALUES ('${parent}','parent'),('${other}','parent'),('${child}','parent');
    INSERT INTO public.students(id,full_name) VALUES ('${student}','Test student');
    INSERT INTO public.parents(id,profile_id) VALUES ('${parentRow}','${parent}');
    INSERT INTO public.parent_student_relationships VALUES ('${parentRow}','${student}');
  `);
}, 30000);
afterAll(async () => { await db.close(); });

describe("student account database authorization", () => {
  it("requires a linked verified parent and a trusted server to link accounts", async () => {
    expect((await as("authenticated", parent, `SELECT public.parent_can_manage_student_login('${student}') ok`))[0]?.["ok"]).toBe(true);
    expect((await as("authenticated", other, `SELECT public.parent_can_manage_student_login('${student}') ok`))[0]?.["ok"]).toBe(false);
    await expect(as("authenticated", parent, `SELECT public.link_student_username_account('${parent}','${student}','${child}','learner')`)).rejects.toThrow(/permission denied/);
    await expect(as("service_role", parent, `SELECT public.link_student_username_account('${other}','${student}','${child}','learner')`)).rejects.toThrow(/Only a linked/);
    await db.exec(`UPDATE auth.users SET email_confirmed_at = null WHERE id='${parent}'`);
    expect((await as("authenticated", parent, `SELECT public.parent_can_manage_student_login('${student}') ok`))[0]?.["ok"]).toBe(false);
    await db.exec(`UPDATE auth.users SET email_confirmed_at = now() WHERE id='${parent}'`);
    await as("service_role", parent, `SELECT public.link_student_username_account('${parent}','${student}','${child}','learner')`);
    await as("service_role", parent, `SELECT public.link_student_username_account('${parent}','${student}','${child}','learner')`);
    expect((await db.query(`SELECT role FROM public.user_roles WHERE user_id='${child}'`)).rows).toEqual([{ role: "student" }]);
  });
  it("limits account visibility to the student and linked family", async () => {
    expect((await as("authenticated", parent, `SELECT username FROM public.parent_student_username_account('${student}')`))[0]?.["username"]).toBe("learner");
    expect(await as("authenticated", other, `SELECT * FROM public.parent_student_username_account('${student}')`)).toHaveLength(0);
    expect(await as("authenticated", child, "SELECT username FROM public.student_username_accounts")).toHaveLength(1);
    expect(await as("authenticated", other, "SELECT username FROM public.student_username_accounts")).toHaveLength(0);
    await expect(as("authenticated", parent, "SELECT * FROM public.student_recovery_tokens")).rejects.toThrow(/permission denied/);
  });
  it("uses one-time tokens and checks that the parent is still linked", async () => {
    const token = "a".repeat(64), token2 = "c".repeat(64);
    expect(await as("service_role", parent, `SELECT * FROM public.issue_student_recovery('learner','parent@example.test','${hash}','${token}')`)).toHaveLength(1);
    expect((await as("service_role", parent, `SELECT * FROM public.consume_student_recovery('${token}')`))[0]?.["user_id"]).toBe(child);
    expect(await as("service_role", parent, `SELECT * FROM public.consume_student_recovery('${token}')`)).toHaveLength(0);
    await as("service_role", parent, `SELECT * FROM public.issue_student_recovery('learner','parent@example.test','${hash}','${token2}')`);
    await db.exec(`DELETE FROM public.parent_student_relationships WHERE student_id='${student}'`);
    expect(await as("service_role", parent, `SELECT * FROM public.consume_student_recovery('${token2}')`)).toHaveLength(0);
    expect(await as("service_role", parent, `SELECT * FROM public.issue_student_recovery('learner','parent@example.test','${hash}','${"d".repeat(64)}')`)).toHaveLength(0);
    await db.exec(`INSERT INTO public.parent_student_relationships VALUES ('${parentRow}','${student}')`);
  });
  it("expires, replaces and rate-limits recovery links", async () => {
    await db.exec("DELETE FROM public.student_recovery_attempts");
    const token1 = "1".repeat(64), token2 = "2".repeat(64), token3 = "3".repeat(64);
    await as("service_role", parent, `SELECT * FROM public.issue_student_recovery('learner','parent@example.test','${hash}','${token1}')`);
    await as("service_role", parent, `SELECT * FROM public.issue_student_recovery('learner','parent@example.test','${hash}','${token2}')`);
    expect(await as("service_role", parent, `SELECT * FROM public.consume_student_recovery('${token1}')`)).toHaveLength(0);
    await db.exec(`UPDATE public.student_recovery_tokens SET expires_at=now()-interval '1 second' WHERE token_hash='${token2}'`);
    expect(await as("service_role", parent, `SELECT * FROM public.consume_student_recovery('${token2}')`)).toHaveLength(0);
    await as("service_role", parent, `SELECT * FROM public.issue_student_recovery('learner','parent@example.test','${hash}','${token3}')`);
    await as("service_role", parent, `SELECT * FROM public.issue_student_recovery('learner','parent@example.test','${hash}','${"4".repeat(64)}')`);
    await as("service_role", parent, `SELECT * FROM public.issue_student_recovery('learner','parent@example.test','${hash}','${"5".repeat(64)}')`);
    expect(await as("service_role", parent, `SELECT * FROM public.issue_student_recovery('learner','parent@example.test','${hash}','${"6".repeat(64)}')`)).toHaveLength(0);
  });
});
