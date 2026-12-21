// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const db = new PGlite();
const teacher = "10000000-0000-4000-8000-000000000001", parent = "10000000-0000-4000-8000-000000000002", studentUser = "10000000-0000-4000-8000-000000000003", stranger = "10000000-0000-4000-8000-000000000004";
const student = "20000000-0000-4000-8000-000000000001", otherStudent = "20000000-0000-4000-8000-000000000002", lesson = "30000000-0000-4000-8000-000000000001", blockedLesson = "30000000-0000-4000-8000-000000000002";
async function as(user: string, sql: string) {
  await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${user}',false);`);
  try { return (await db.query(sql)).rows as Record<string, unknown>[]; } finally { await db.exec("RESET ROLE"); }
}
function extract(source: string, name: string) {
  const start = source.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  const end = source.indexOf("$$;", start);
  if (start < 0 || end < 0) throw new Error(`Missing function ${name}`);
  return source.slice(start, end + 3);
}
beforeAll(async () => {
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    CREATE SCHEMA auth; GRANT USAGE ON SCHEMA public,auth TO authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE TYPE public.app_role AS ENUM ('admin','parent','student');
    CREATE TABLE public.user_roles(user_id uuid,role public.app_role);
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,full_name text);
    CREATE TABLE public.students(id uuid PRIMARY KEY,full_name text);
    CREATE TABLE public.parent_student_relationships(user_id uuid,student_id uuid);
    CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.user_roles WHERE user_id=auth.uid() AND role='admin') $$;
    CREATE FUNCTION public.is_parent_of_student(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.parent_student_relationships WHERE user_id=auth.uid() AND student_id=sid) $$;
    CREATE TABLE public.teacher_working_hours(weekday integer PRIMARY KEY,intervals jsonb NOT NULL,timezone text NOT NULL);
    CREATE TABLE public.teacher_availability_exceptions(exception_date date PRIMARY KEY,intervals jsonb,is_day_off boolean NOT NULL DEFAULT false,note text);
    CREATE TABLE public.teacher_blocked_periods(id uuid DEFAULT gen_random_uuid(),start_at timestamptz,end_at timestamptz);
    CREATE TABLE public.lessons(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),student_id uuid,course_id uuid,recurring_schedule_id uuid,original_start_at timestamptz,original_end_at timestamptz,scheduled_start_at timestamptz,scheduled_end_at timestamptz,status text,created_by uuid,last_modified_by uuid,changed_by_role public.app_role,cancellation_reason text,rescheduling_note text,rescheduled_from_lesson_id uuid,rescheduled_to_lesson_id uuid,meeting_link text,notes text,consume_package boolean DEFAULT true,package_id uuid,updated_at timestamptz DEFAULT now());
    CREATE TABLE public.lesson_change_history(lesson_id uuid,actor_id uuid,actor_role public.app_role,action text,previous_start_at timestamptz,new_start_at timestamptz,note text);
    CREATE TABLE public.notifications(user_id uuid,lesson_id uuid,title text,message text,type text);
    INSERT INTO public.user_roles VALUES ('${teacher}','admin'),('${parent}','parent'),('${studentUser}','student'),('${stranger}','parent');
    INSERT INTO public.profiles VALUES ('${teacher}','Teacher'),('${parent}','Parent'),('${studentUser}','Student'),('${stranger}','Other parent');
    INSERT INTO public.students VALUES ('${student}','Student'),('${otherStudent}','Other');
    INSERT INTO public.parent_student_relationships VALUES ('${parent}','${student}');
  `);
  const base = await readFile(new URL("../../setup/itland-install.sql", import.meta.url), "utf8");
  await db.exec(extract(base, "cancel_lesson_secure"));
  await db.exec(await readFile(new URL("../../setup/fix-lesson-availability.sql", import.meta.url), "utf8"));
}, 30000);
beforeEach(async () => {
  await db.exec(`SET TIME ZONE 'UTC'; TRUNCATE public.lessons,public.teacher_working_hours,public.teacher_availability_exceptions,public.teacher_blocked_periods,public.lesson_change_history,public.notifications;
    INSERT INTO public.teacher_working_hours SELECT d,'[{"start":"09:00","end":"17:00"}]'::jsonb,'UTC' FROM generate_series(1,7) d;
    INSERT INTO public.lessons(id,student_id,course_id,original_start_at,original_end_at,scheduled_start_at,scheduled_end_at,status)
    VALUES ('${lesson}','${student}',gen_random_uuid(),now()+interval '7 days',now()+interval '7 days 1 hour',now()+interval '7 days',now()+interval '7 days 1 hour','upcoming');
  `);
});
afterAll(async () => { await db.close(); });

describe("parent lesson actions", () => {
  it("offers only whole-duration working slots and excludes blocks, conflicts and midnight", async () => {
    await db.exec(`INSERT INTO public.teacher_blocked_periods(start_at,end_at) VALUES ((current_date+3+time '11:00') AT TIME ZONE 'UTC',(current_date+3+time '12:00') AT TIME ZONE 'UTC');
      INSERT INTO public.lessons(id,student_id,course_id,original_start_at,original_end_at,scheduled_start_at,scheduled_end_at,status) VALUES ('${blockedLesson}','${otherStudent}',gen_random_uuid(),(current_date+3+time '13:00') AT TIME ZONE 'UTC',(current_date+3+time '14:00') AT TIME ZONE 'UTC',(current_date+3+time '13:00') AT TIME ZONE 'UTC',(current_date+3+time '14:00') AT TIME ZONE 'UTC','upcoming');`);
    const rows = await as(parent, `SELECT to_char(start_at AT TIME ZONE 'UTC','HH24:MI') AS t FROM public.get_available_lesson_slots('${lesson}',14) WHERE (start_at AT TIME ZONE 'UTC')::date=current_date+3 ORDER BY start_at`);
    const times = rows.map((row) => row["t"]);
    expect(times).toContain("09:00"); expect(times).toContain("16:00");
    for (const t of ["08:30","10:30","11:00","12:30","13:00","16:30","17:00","23:30"]) expect(times).not.toContain(t);
    await expect(as(parent, `SELECT public.reschedule_lesson_secure('${lesson}',(current_date+3+time '23:30') AT TIME ZONE 'UTC')`)).rejects.toThrow(/outside the teacher working hours/);
    await expect(as(parent, `SELECT public.reschedule_lesson_secure('${lesson}',(current_date+3+time '11:00') AT TIME ZONE 'UTC')`)).rejects.toThrow(/overlaps an unavailable period/);
  });
  it("offers no regular slots when working hours are not configured", async () => {
    await db.exec(`DELETE FROM public.teacher_working_hours`);
    expect(await as(parent, `SELECT * FROM public.get_available_lesson_slots('${lesson}',14)`)).toHaveLength(0);
    await expect(as(parent, `SELECT public.reschedule_lesson_secure('${lesson}',(current_date+3+time '10:00') AT TIME ZONE 'UTC')`)).rejects.toThrow(/outside the teacher working hours/);
  });
  it("applies day-off and null interval exceptions consistently to both list and booking", async () => {
    await db.exec(`INSERT INTO public.teacher_availability_exceptions(exception_date,intervals,is_day_off) VALUES (current_date+3,NULL,false),(current_date+4,'[]',true)`);
    expect(await as(parent, `SELECT * FROM public.get_available_lesson_slots('${lesson}',14) WHERE (start_at AT TIME ZONE 'UTC')::date IN (current_date+3,current_date+4)`)).toHaveLength(0);
    await expect(as(parent, `SELECT public.reschedule_lesson_secure('${lesson}',(current_date+3+time '10:00') AT TIME ZONE 'UTC')`)).rejects.toThrow(/outside the teacher working hours/);
    await expect(as(parent, `SELECT public.reschedule_lesson_secure('${lesson}',(current_date+4+time '10:00') AT TIME ZONE 'UTC')`)).rejects.toThrow(/not available/);
  });
  it("reschedules to an available time, preserves history and rechecks conflicts", async () => {
    expect(await as(parent, `SELECT * FROM public.get_available_lesson_slots('${lesson}',14) WHERE start_at=(current_date+3+time '10:00') AT TIME ZONE 'UTC'`)).toHaveLength(1);
    const result = await as(parent, `SELECT public.reschedule_lesson_secure('${lesson}',(current_date+3+time '10:00') AT TIME ZONE 'UTC','Family note') AS id`);
    expect(result[0]?.["id"]).toBeTruthy();
    const rows = (await db.query(`SELECT status,rescheduled_to_lesson_id FROM public.lessons WHERE id='${lesson}'`)).rows as Record<string,unknown>[];
    expect(rows[0]?.["status"]).toBe("rescheduled"); expect(rows[0]?.["rescheduled_to_lesson_id"]).toBe(result[0]?.["id"]);
    expect((await db.query(`SELECT action,note FROM public.lesson_change_history`)).rows).toEqual([{action:"rescheduled",note:"Family note"}]);
    expect((await db.query(`SELECT type FROM public.notifications`)).rows).toEqual([{type:"lesson_rescheduled"}]);
  });
  it("rejects a slot that was booked after it was offered", async () => {
    expect(await as(parent, `SELECT * FROM public.get_available_lesson_slots('${lesson}',14) WHERE start_at=(current_date+3+time '10:00') AT TIME ZONE 'UTC'`)).toHaveLength(1);
    await db.exec(`INSERT INTO public.lessons(id,student_id,course_id,original_start_at,original_end_at,scheduled_start_at,scheduled_end_at,status) VALUES ('${blockedLesson}','${otherStudent}',gen_random_uuid(),(current_date+3+time '10:00') AT TIME ZONE 'UTC',(current_date+3+time '11:00') AT TIME ZONE 'UTC',(current_date+3+time '10:00') AT TIME ZONE 'UTC',(current_date+3+time '11:00') AT TIME ZONE 'UTC','upcoming')`);
    await expect(as(parent, `SELECT public.reschedule_lesson_secure('${lesson}',(current_date+3+time '10:00') AT TIME ZONE 'UTC')`)).rejects.toThrow(/just been booked/);
  });
  it("cancels an eligible lesson, records history and creates a teacher notification", async () => {
    await as(parent, `SELECT public.cancel_lesson_secure('${lesson}','Cannot attend')`);
    expect((await db.query(`SELECT status,cancellation_reason FROM public.lessons WHERE id='${lesson}'`)).rows).toEqual([{status:"cancelled",cancellation_reason:"Cannot attend"}]);
    expect((await db.query(`SELECT action FROM public.lesson_change_history`)).rows).toEqual([{action:"cancelled"}]);
    expect((await db.query(`SELECT type FROM public.notifications`)).rows).toEqual([{type:"lesson_cancelled"}]);
  });
  it("enforces parent relationships, student denial and the 24-hour cutoff", async () => {
    await expect(as(stranger, `SELECT * FROM public.get_available_lesson_slots('${lesson}',14)`)).rejects.toThrow(/Not authorized/);
    await expect(as(stranger, `SELECT public.cancel_lesson_secure('${lesson}')`)).rejects.toThrow(/Not authorized/);
    await expect(as(studentUser, `SELECT public.cancel_lesson_secure('${lesson}')`)).rejects.toThrow(/cannot cancel/);
    await expect(as(studentUser, `SELECT public.reschedule_lesson_secure('${lesson}',(current_date+3+time '10:00') AT TIME ZONE 'UTC')`)).rejects.toThrow(/Not authorized/);
    await db.exec(`UPDATE public.lessons SET scheduled_start_at=now()+interval '2 hours',scheduled_end_at=now()+interval '3 hours' WHERE id='${lesson}'`);
    await expect(as(parent, `SELECT public.cancel_lesson_secure('${lesson}')`)).rejects.toThrow(/less than 24 hours/);
    await expect(as(parent, `SELECT public.reschedule_lesson_secure('${lesson}',(current_date+3+time '10:00') AT TIME ZONE 'UTC')`)).rejects.toThrow(/less than 24 hours/);
  });
  it("compares real elapsed time with availability across a DST spring transition", async () => {
    await db.exec(`UPDATE public.teacher_working_hours SET timezone='America/New_York',intervals='[{"start":"01:00","end":"03:30"}]'::jsonb`);
    const result = await as(parent, `SELECT public.reschedule_lesson_secure('${lesson}',timestamp '2030-03-10 01:30' AT TIME ZONE 'America/New_York') AS id`);
    expect(result[0]?.["id"]).toBeTruthy();
  });
});
