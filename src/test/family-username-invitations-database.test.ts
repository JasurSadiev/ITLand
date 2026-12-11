// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
const db = new PGlite();
const teacher = "10000000-0000-4000-8000-000000000001", parentUser = "10000000-0000-4000-8000-000000000002", studentUser = "10000000-0000-4000-8000-000000000003";
const parent = "20000000-0000-4000-8000-000000000001", student = "20000000-0000-4000-8000-000000000002";
const parentHash = "a".repeat(64), studentHash = "b".repeat(64), parentCode = "c".repeat(64), studentCode = "d".repeat(64);
async function as(role: string, user: string, sql: string) {
  await db.exec(`SET ROLE ${role}; SELECT set_config('request.jwt.claim.sub','${user}',false);`);
  try { return (await db.query(sql)).rows as Record<string, unknown>[]; } finally { await db.exec("RESET ROLE"); }
}
beforeAll(async () => {
  await db.exec(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth; CREATE TYPE public.app_role AS ENUM ('admin','parent','student');
    CREATE TABLE auth.users (id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY REFERENCES auth.users(id),full_name text);
    CREATE TABLE public.user_roles(user_id uuid REFERENCES auth.users(id),role public.app_role,UNIQUE(user_id,role));
    CREATE TABLE public.students(id uuid PRIMARY KEY,full_name text,profile_id uuid REFERENCES public.profiles(id),active boolean NOT NULL DEFAULT true,email text);
    CREATE TABLE public.parents(id uuid PRIMARY KEY,full_name text,profile_id uuid REFERENCES public.profiles(id),active boolean NOT NULL DEFAULT true,email text);
    CREATE TABLE public.parent_student_relationships(parent_id uuid REFERENCES public.parents(id),student_id uuid REFERENCES public.students(id));
    CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.user_roles WHERE user_id=auth.uid() AND role='admin') $$;
    CREATE FUNCTION public.is_parent_of_student(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.parents p JOIN public.parent_student_relationships r ON r.parent_id=p.id WHERE p.profile_id=auth.uid() AND r.student_id=sid) $$;
    CREATE FUNCTION public.is_student_self(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.students WHERE id=sid AND profile_id=auth.uid()) $$;
    GRANT USAGE ON SCHEMA public,auth TO authenticated,service_role; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated,service_role;
    INSERT INTO auth.users VALUES ('${teacher}','teacher@example.test',now(),'{}');
    INSERT INTO public.profiles VALUES ('${teacher}','Teacher'); INSERT INTO public.user_roles VALUES ('${teacher}','admin');
    INSERT INTO public.parents(id,full_name) VALUES ('${parent}','Parent'); INSERT INTO public.students(id,full_name) VALUES ('${student}','Student');
    INSERT INTO public.parent_student_relationships VALUES ('${parent}','${student}');`);
  await db.exec(await readFile(new URL("../../setup/student-username-accounts.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("../../setup/family-username-invitations.sql", import.meta.url), "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });

describe("username family invitations and recovery", () => {
  it("checks teacher authorization and counts wrong codes", async () => {
    await expect(as("anon", teacher, `SELECT * FROM public.create_username_family_invitation('${parentHash}','${parentCode}','parent','${parent}',null,null,'parent@example.test')`)).rejects.toThrow(/permission denied/);
    const created = await as("authenticated", teacher, `SELECT * FROM public.create_username_family_invitation('${parentHash}','${parentCode}','parent','${parent}',null,null,'parent@example.test')`);
    expect(created).toHaveLength(1);
    expect(await as("service_role", teacher, `SELECT * FROM public.check_username_family_invitation('${parentHash}','${"0".repeat(64)}')`)).toHaveLength(0);
    expect((await db.query(`SELECT attempts FROM public.username_family_invitations WHERE token_hash='${parentHash}'`)).rows).toEqual([{ attempts: 1 }]);
    const checked = await as("service_role", teacher, `SELECT * FROM public.check_username_family_invitation('${parentHash}','${parentCode}')`);
    expect(checked).toHaveLength(1);
    const id = checked[0]!["invitation_id"] as string;
    await db.exec(`INSERT INTO auth.users VALUES ('${parentUser}','familyparent@students.itland.invalid',now(),'{"itland_family_invitation_id":"${id}","itland_family_role":"parent","itland_parent_username":"familyparent","itland_parent_id":"${parent}"}');
      INSERT INTO public.profiles VALUES ('${parentUser}',''); INSERT INTO public.user_roles VALUES ('${parentUser}','parent');`);
    expect((await as("service_role", teacher, `SELECT public.finish_username_family_invitation('${parentHash}','${parentCode}','familyparent','${parentUser}') role`))[0]?.["role"]).toBe("parent");
    await expect(as("service_role", teacher, `SELECT public.finish_username_family_invitation('${parentHash}','${parentCode}','familyparent','${parentUser}')`)).rejects.toThrow(/Invalid or expired/);
    expect((await db.query(`SELECT public.family_parent_verified_email('${parent}') email`)).rows).toEqual([{ email: "parent@example.test" }]);
  });
  it("sends student verification to a linked parent's verified email and links only that child", async () => {
    const created = await as("authenticated", teacher, `SELECT * FROM public.create_username_family_invitation('${studentHash}','${studentCode}','student',null,'${student}','${parent}','ignored@example.test')`);
    expect(created[0]?.["recipient_email"]).toBe("parent@example.test");
    const checked = await as("service_role", teacher, `SELECT * FROM public.check_username_family_invitation('${studentHash}','${studentCode}')`);
    const id = checked[0]!["invitation_id"] as string;
    await db.exec(`INSERT INTO auth.users VALUES ('${studentUser}','familystudent@students.itland.invalid',now(),'{"itland_family_invitation_id":"${id}","itland_family_role":"student","itland_student_username":"familystudent","itland_student_id":"${student}"}');
      INSERT INTO public.profiles VALUES ('${studentUser}',''); INSERT INTO public.user_roles VALUES ('${studentUser}','parent');`);
    expect((await as("service_role", teacher, `SELECT public.finish_username_family_invitation('${studentHash}','${studentCode}','familystudent','${studentUser}') role`))[0]?.["role"]).toBe("student");
    expect((await db.query(`SELECT role FROM public.user_roles WHERE user_id='${studentUser}'`)).rows).toEqual([{ role: "student" }]);
  });
  it("denies unauthorised access, expires and locks out verification codes", async () => {
    const pid = "20000000-0000-4000-8000-000000000010", h = "2".repeat(64), c = "3".repeat(64);
    await db.exec(`INSERT INTO public.parents(id,full_name) VALUES ('${pid}','Other parent')`);
    await expect(as("authenticated", parentUser, `SELECT * FROM public.create_username_family_invitation('${h}','${c}','parent','${pid}',null,null,'other@example.test')`)).rejects.toThrow(/Only a teacher/);
    await expect(as("authenticated", parentUser, `SELECT * FROM public.username_family_invitations`)).rejects.toThrow(/permission denied/);
    await expect(as("authenticated", parentUser, `SELECT * FROM public.check_username_family_invitation('${h}','${c}')`)).rejects.toThrow(/permission denied/);
    await expect(as("service_role", teacher, `SELECT public.link_student_username_account('${parentUser}','${student}','${studentUser}','familystudent')`)).rejects.toThrow(/permission denied/);
    await as("authenticated", teacher, `SELECT * FROM public.create_username_family_invitation('${h}','${c}','parent','${pid}',null,null,'other@example.test')`);
    for (let i = 0; i < 5; i++) expect(await as("service_role", teacher, `SELECT * FROM public.check_username_family_invitation('${h}','${"0".repeat(64)}')`)).toHaveLength(0);
    expect(await as("service_role", teacher, `SELECT * FROM public.check_username_family_invitation('${h}','${c}')`)).toHaveLength(0);
    const next = "4".repeat(64);
    await as("authenticated", teacher, `SELECT * FROM public.create_username_family_invitation('${next}','${c}','parent','${pid}',null,null,'other@example.test')`);
    expect((await as("service_role", teacher, `SELECT * FROM public.get_username_family_invitation('${h}')`))[0]?.["status"]).toBe("revoked");
    await db.exec(`UPDATE public.username_family_invitations SET code_expires_at=now()-interval '1 second' WHERE token_hash='${next}'`);
    expect(await as("service_role", teacher, `SELECT * FROM public.check_username_family_invitation('${next}','${c}')`)).toHaveLength(0);
    expect((await as("service_role", teacher, `SELECT * FROM public.get_username_family_invitation('${next}')`))[0]?.["status"]).toBe("expired");
  });
  it("rejects a student invitation if the parent relationship changes before acceptance", async () => {
    const sid = "20000000-0000-4000-8000-000000000011", uid = "10000000-0000-4000-8000-000000000011", h = "5".repeat(64), c = "6".repeat(64);
    await db.exec(`INSERT INTO public.students(id,full_name) VALUES ('${sid}','Sibling'); INSERT INTO public.parent_student_relationships VALUES ('${parent}','${sid}')`);
    await as("authenticated", teacher, `SELECT * FROM public.create_username_family_invitation('${h}','${c}','student',null,'${sid}','${parent}','')`);
    const checked = await as("service_role", teacher, `SELECT * FROM public.check_username_family_invitation('${h}','${c}')`);
    const id = checked[0]!["invitation_id"] as string;
    await db.exec(`INSERT INTO auth.users VALUES ('${uid}','sibling@students.itland.invalid',now(),'{"itland_family_invitation_id":"${id}","itland_family_role":"student","itland_student_username":"sibling","itland_student_id":"${sid}"}'); INSERT INTO public.profiles VALUES ('${uid}',''); INSERT INTO public.user_roles VALUES ('${uid}','parent'); DELETE FROM public.parent_student_relationships WHERE parent_id='${parent}' AND student_id='${sid}'`);
    await expect(as("service_role", teacher, `SELECT public.finish_username_family_invitation('${h}','${c}','sibling','${uid}')`)).rejects.toThrow(/Parent connection changed/);
    expect((await db.query(`SELECT profile_id FROM public.students WHERE id='${sid}'`)).rows).toEqual([{ profile_id: null }]);
  });
  it("recovers parent and child using the parent's verified email", async () => {
    const h="e".repeat(64),pt="f".repeat(64),st="1".repeat(64);
    expect(await as("service_role", teacher, `SELECT * FROM public.issue_parent_username_recovery('familyparent','wrong@example.test','${h}','${pt}')`)).toHaveLength(0);
    expect(await as("service_role", teacher, `SELECT * FROM public.issue_parent_username_recovery('familyparent','parent@example.test','${h}','${pt}')`)).toHaveLength(1);
    expect((await as("service_role", teacher, `SELECT * FROM public.consume_parent_username_recovery('${pt}')`))[0]?.["user_id"]).toBe(parentUser);
    expect(await as("service_role", teacher, `SELECT * FROM public.consume_parent_username_recovery('${pt}')`)).toHaveLength(0);
    expect(await as("service_role", teacher, `SELECT * FROM public.issue_student_recovery('familystudent','parent@example.test','${h}','${st}')`)).toHaveLength(1);
    expect((await as("service_role", teacher, `SELECT * FROM public.consume_student_recovery('${st}')`))[0]?.["user_id"]).toBe(studentUser);
  });
});
