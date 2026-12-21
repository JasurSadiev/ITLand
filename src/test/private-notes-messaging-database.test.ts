// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const teacher = "10000000-0000-4000-8000-000000000001", parentUser = "10000000-0000-4000-8000-000000000002", studentUser = "10000000-0000-4000-8000-000000000003";
const parent = "20000000-0000-4000-8000-000000000001", student = "20000000-0000-4000-8000-000000000002";
async function as(user: string, sql: string) {
  await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${user}',false);`);
  try { return (await db.query(sql)).rows as Record<string, unknown>[]; } finally { await db.exec("RESET ROLE"); }
}
function functionSql(source: string, name: string, last = false) {
  const marker = `CREATE OR REPLACE FUNCTION public.${name}(`;
  const start = last ? source.lastIndexOf(marker) : source.indexOf(marker);
  if (start < 0) throw new Error(`Missing ${name}`);
  const end = source.indexOf("$$;", start);
  if (end < 0) throw new Error(`Unterminated ${name}`);
  return source.slice(start, end + 3);
}
beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA public,auth TO authenticated,anon;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,full_name text);
    CREATE TABLE public.user_roles(user_id uuid,role text);
    CREATE TABLE public.students(id uuid PRIMARY KEY,profile_id uuid,full_name text,avatar_url text,date_of_birth date,email text,phone text,timezone text,preferred_language text,enrollment_date date,active boolean,internal_notes text,created_at timestamptz,updated_at timestamptz);
    CREATE TABLE public.parents(id uuid PRIMARY KEY,profile_id uuid,full_name text);
    CREATE TABLE public.parent_student_relationships(parent_id uuid,student_id uuid);
    CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.user_roles WHERE user_id=auth.uid() AND role='admin') $$;
    CREATE FUNCTION public.is_student_self(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.students WHERE id=sid AND profile_id=auth.uid()) $$;
    CREATE FUNCTION public.is_parent_of_student(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.parents p JOIN public.parent_student_relationships r ON r.parent_id=p.id WHERE p.profile_id=auth.uid() AND r.student_id=sid) $$;
    GRANT SELECT ON public.students TO authenticated,anon;
    ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
    CREATE POLICY family_students ON public.students FOR SELECT TO authenticated USING (public.is_teacher() OR public.is_student_self(id) OR public.is_parent_of_student(id));
    CREATE TABLE public.conversations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),student_id uuid NOT NULL,parent_id uuid,kind text NOT NULL CHECK (kind IN ('teacher_parent','teacher_student')), CHECK ((kind='teacher_student' AND parent_id IS NULL) OR (kind='teacher_parent' AND parent_id IS NOT NULL)));
    CREATE UNIQUE INDEX student_chat ON public.conversations(student_id) WHERE kind='teacher_student';
    CREATE UNIQUE INDEX parent_chat ON public.conversations(student_id,parent_id) WHERE kind='teacher_parent';
    CREATE TABLE public.messages(id uuid PRIMARY KEY,conversation_id uuid,sender_id uuid,body text,created_at timestamptz DEFAULT now());
    CREATE TABLE public.conversation_reads(conversation_id uuid,user_id uuid,last_read_at timestamptz);
    CREATE TABLE public.notifications(user_id uuid,title text,message text,type text,event_key text,conversation_id uuid,source_message_id uuid);
    INSERT INTO public.profiles VALUES ('${teacher}','Teacher'),('${parentUser}','Parent'),('${studentUser}','Student');
    INSERT INTO public.user_roles VALUES ('${teacher}','admin'),('${parentUser}','parent'),('${studentUser}','student');
    INSERT INTO public.students(id,profile_id,full_name,internal_notes) VALUES ('${student}','${studentUser}','Student','Private teacher note');
    INSERT INTO public.parents VALUES ('${parent}','${parentUser}','Parent');
    INSERT INTO public.parent_student_relationships VALUES ('${parent}','${student}');
  `);
  const setup = await readFile(new URL("../../setup/itland-install.sql", import.meta.url), "utf8");
  for (const [name, last] of [["can_access_conversation", false], ["ensure_messaging_conversations_secure", false], ["list_conversations_secure", false], ["post_conversation_message", true], ["send_conversation_message_secure", false]] as const) await db.exec(functionSql(setup, name, last));
  await db.exec(await readFile(new URL("../../setup/private-student-notes.sql", import.meta.url), "utf8"));
}, 30000);
afterAll(async () => { await db.close(); });

describe("private student notes and teacher messaging", () => {
  it("protects the notes column from direct reads, including wildcard reads, for all authenticated roles", async () => {
    for (const user of [teacher,parentUser,studentUser]) {
      expect(await as(user, `SELECT id,full_name FROM public.students`)).toHaveLength(1);
      await expect(as(user, `SELECT internal_notes FROM public.students`)).rejects.toThrow(/permission denied/);
      await expect(as(user, `SELECT * FROM public.students`)).rejects.toThrow(/permission denied/);
    }
  });
  it("returns notes only from the teacher-authorized RPC", async () => {
    expect(await as(teacher, `SELECT * FROM public.teacher_student_internal_notes()`)).toEqual([{ student_id: student, internal_notes: "Private teacher note" }]);
    expect(await as(parentUser, `SELECT * FROM public.teacher_student_internal_notes()`)).toEqual([]);
    expect(await as(studentUser, `SELECT * FROM public.teacher_student_internal_notes()`)).toEqual([]);
  });
  it("creates separate family–teacher conversations and blocks cross-family access", async () => {
    await as(parentUser, `SELECT public.ensure_messaging_conversations_secure()`);
    await as(studentUser, `SELECT public.ensure_messaging_conversations_secure()`);
    const parentChats = await as(parentUser, `SELECT * FROM public.list_conversations_secure()`);
    const studentChats = await as(studentUser, `SELECT * FROM public.list_conversations_secure()`);
    expect(parentChats).toHaveLength(1); expect(studentChats).toHaveLength(1);
    expect(parentChats[0]?.["kind"]).toBe("teacher_parent"); expect(studentChats[0]?.["kind"]).toBe("teacher_student");
    const parentId = parentChats[0]?.["conversation_id"], studentId = studentChats[0]?.["conversation_id"];
    expect(parentId).not.toBe(studentId);
    await as(parentUser, `SELECT public.send_conversation_message_secure('${parentId}','Parent to teacher','30000000-0000-4000-8000-000000000001')`);
    await as(studentUser, `SELECT public.send_conversation_message_secure('${studentId}','Student to teacher','30000000-0000-4000-8000-000000000002')`);
    await expect(as(parentUser, `SELECT public.send_conversation_message_secure('${studentId}','No','30000000-0000-4000-8000-000000000003')`)).rejects.toThrow(/access/);
    await expect(as(studentUser, `SELECT public.send_conversation_message_secure('${parentId}','No','30000000-0000-4000-8000-000000000004')`)).rejects.toThrow(/access/);
    expect(await as(teacher, `SELECT * FROM public.list_conversations_secure()`)).toHaveLength(2);
    await as(teacher, `SELECT public.send_conversation_message_secure('${parentId}','Teacher to parent','30000000-0000-4000-8000-000000000005')`);
    await as(teacher, `SELECT public.send_conversation_message_secure('${studentId}','Teacher to student','30000000-0000-4000-8000-000000000006')`);
    expect((await db.query(`SELECT user_id, count(*)::int AS count FROM public.notifications GROUP BY user_id ORDER BY user_id`)).rows).toEqual([{user_id:teacher,count:2},{user_id:parentUser,count:1},{user_id:studentUser,count:1}]);
  });
});
