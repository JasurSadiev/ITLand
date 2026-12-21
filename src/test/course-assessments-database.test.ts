// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
const db = new PGlite();
const teacher = "10000000-0000-4000-8000-000000000001", parent = "10000000-0000-4000-8000-000000000002", user = "10000000-0000-4000-8000-000000000003", other = "10000000-0000-4000-8000-000000000004", stranger = "10000000-0000-4000-8000-000000000005";
const student = "20000000-0000-4000-8000-000000000001", student2 = "20000000-0000-4000-8000-000000000002", template = "30000000-0000-4000-8000-000000000001", assignment = "40000000-0000-4000-8000-000000000001", submission = "50000000-0000-4000-8000-000000000001";
const q = JSON.stringify([{ prompt: "First?", options: ["A", "B"], correct: 1 }, { prompt: "Second?", options: ["A", "B", "C"], correct: 0 }]);
async function as(id: string, query: string) { await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${id}',false);`); try { return (await db.query(query)).rows; } finally { await db.exec("RESET ROLE"); } }
const create = () => `SELECT public.create_course_assessment('${template}','Test 1','Build a planner','${q}'::jsonb)`;
const assign = () => `SELECT public.assign_course_assessment('${assignment}','${template}','${student}')`;
const submit = (answers = '[1,0]', id = submission) => `SELECT public.submit_course_assessment('${assignment}','${id}','${answers}'::jsonb)`;
const review = (marks = '[2,1,0,2,2]') => `SELECT public.review_course_assessment('${assignment}','${marks}'::jsonb,'Helpful feedback','Strong work','Keep practising')`;
const list = () => `SELECT public.list_course_assessments() AS value`;
beforeAll(async () => {
 await db.exec(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE SCHEMA auth; GRANT USAGE ON SCHEMA public,auth TO authenticated;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE TABLE auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 CREATE TABLE public.user_roles(user_id uuid,role text); CREATE TABLE public.students(id uuid primary key,profile_id uuid,full_name text,active boolean default true);
 CREATE TABLE public.parents(id uuid primary key,profile_id uuid,active boolean default true); CREATE TABLE public.parent_student_relationships(parent_id uuid,student_id uuid);
 CREATE FUNCTION public.family_parent_verified_email(_parent uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$ SELECT u.email FROM public.parents p JOIN auth.users u ON u.id=p.profile_id WHERE p.id=_parent AND u.email_confirmed_at IS NOT NULL $$;
 CREATE TABLE public.notifications(id uuid default gen_random_uuid(),user_id uuid,title text,message text,type text,event_key text);
 CREATE UNIQUE INDEX notice_unique ON public.notifications(user_id,event_key) WHERE event_key IS NOT NULL;
 CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.user_roles WHERE user_id=auth.uid() AND role='admin') $$;
 CREATE FUNCTION public.is_student_self(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.students WHERE id=sid AND profile_id=auth.uid()) $$;
 CREATE FUNCTION public.is_parent_of_student(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.parent_student_relationships r JOIN public.parents p ON p.id=r.parent_id WHERE r.student_id=sid AND p.profile_id=auth.uid()) $$;
 INSERT INTO public.students(id,profile_id,full_name) VALUES ('${student}','${user}','Student A'),('${student2}','${other}','Student B');
 INSERT INTO auth.users VALUES ('${teacher}','teacher@example.test',now()),('${user}','student@example.test',now()),('${parent}','parent@example.test',now()),('${other}','synthetic@students.itland.invalid',now());
 INSERT INTO public.parents(id,profile_id) VALUES ('60000000-0000-4000-8000-000000000001','${parent}');
 INSERT INTO public.parent_student_relationships VALUES ('60000000-0000-4000-8000-000000000001','${student}');
 INSERT INTO public.user_roles VALUES ('${teacher}','admin'),('${parent}','parent'),('${user}','student'),('${other}','student'),('${stranger}','parent');`);
 await db.exec(await readFile(new URL('../../setup/course-assessments.sql', import.meta.url), 'utf8'));
},30000);
beforeEach(async()=>{ await db.exec("UPDATE public.course_assessment_email_config SET enabled=false; TRUNCATE public.course_assessment_email_queue,public.course_assessment_assignments,public.course_assessment_templates,public.notifications CASCADE"); await as(teacher,create()); await as(teacher,assign()); });
afterAll(async()=>db.close());
describe('course assessment security and lifecycle',()=>{
 it('allows only the teacher to create and assign, validates definitions and keeps keys private',async()=>{
  await expect(as(user,create())).rejects.toThrow(/Only a teacher/); await expect(as(parent,assign())).rejects.toThrow(/Only a teacher/);
  await expect(as(user,'SELECT * FROM public.course_assessment_templates')).rejects.toThrow(/permission denied/);
  await expect(as(user,`SELECT public.get_course_assessment('${assignment}')`)).resolves.toEqual([{get_course_assessment:expect.objectContaining({questions:[{prompt:'First?',options:['A','B']},{prompt:'Second?',options:['A','B','C']}]})}]);
  await expect(as(parent,`SELECT public.get_course_assessment('${assignment}')`)).rejects.toThrow(/not available/);
  await expect(as(other,`SELECT public.get_course_assessment('${assignment}')`)).rejects.toThrow(/not available/);
  await expect(as(teacher,`SELECT public.create_course_assessment(gen_random_uuid(),'x','y','[{"prompt":"x","options":["a","b"],"correct":2}]')`)).rejects.toThrow(/Invalid correct answer/);
 });
 it('allows a teacher to correct a key before, but never after, assignment',async()=>{
  await expect(as(teacher,`SELECT public.correct_course_assessment_key('${template}','[0,1]')`)).rejects.toThrow(/locked/);
  await db.exec(`DELETE FROM public.course_assessment_assignments WHERE id='${assignment}'`);
  await expect(as(user,`SELECT public.correct_course_assessment_key('${template}','[0,1]')`)).rejects.toThrow(/Only a teacher/);
  await as(teacher,`SELECT public.correct_course_assessment_key('${template}','[0,1]')`);
  await as(teacher,assign());await as(user,submit('[0,1]'));
  expect(((await as(teacher,list()))[0] as {value:{theory_score:number}[]}).value[0]?.theory_score).toBe(2);
 });
 it('prevents creating multiple templates with the same title',async()=>{
  await expect(as(teacher,`SELECT public.create_course_assessment(gen_random_uuid(),'Test 1','Build a planner','${q}'::jsonb)`)).rejects.toThrow(/unique|duplicate/i);
 });
 it('grades once server-side, rejects incomplete answers and makes exact submission retries safe',async()=>{
  await expect(as(user,submit('[1]'))).rejects.toThrow(/Answer every/);await expect(as(user,submit('[1,3]'))).rejects.toThrow(/Invalid answer/);
  await expect(as(other,submit())).rejects.toThrow(/not available/);await as(user,submit());await as(user,submit());
  await expect(as(user,submit('[0,0]'))).rejects.toThrow(/already submitted/);
  const userList=(await as(user,list()))[0] as {value: {theory_score:number|null}[]};expect(userList.value[0]?.theory_score).toBeNull();
  const teacherList=(await as(teacher,list()))[0] as {value: {theory_score:number}[]};expect(teacherList.value[0]?.theory_score).toBe(2);
  expect((await as(user,`SELECT public.get_course_assessment('${assignment}')`))[0]).toMatchObject({get_course_assessment:{submitted:true,questions:null}});
 });
 it('gates publication, protects families and sends deduplicated in-app notices and queued emails',async()=>{
  await expect(as(teacher,review())).rejects.toThrow(/Theory must be submitted/); await as(user,submit());
  expect(((await as(parent,list()))[0] as {value:unknown[]}).value).toEqual([]);
  await expect(as(user,review())).rejects.toThrow(/Only a teacher/);await expect(as(teacher,review('[2,2]'))).rejects.toThrow(/Complete the practical review/);
  await as(teacher,review());await as(teacher,review()); await expect(as(teacher,review('[0,0,0,0,0]'))).rejects.toThrow(/already finalized/);
  const result=((await as(parent,list()))[0] as {value: {theory_score:number,practical_score:number,feedback:string}[]}).value;expect(result).toHaveLength(1);expect(result[0]).toMatchObject({theory_score:2,practical_score:7,feedback:'Helpful feedback'});
  expect(((await as(other,list()))[0] as {value:unknown[]}).value).toEqual([]);expect(((await as(stranger,list()))[0] as {value:unknown[]}).value).toEqual([]);
  expect((await db.query('SELECT * FROM public.course_assessment_email_queue')).rows).toHaveLength(2); expect((await db.query("SELECT * FROM public.notifications WHERE type='assessment_result'")).rows).toHaveLength(2);
 });
 it('enforces current family roles and idempotent assignment',async()=>{
  await as(teacher,assign()); await expect(as(teacher,`SELECT public.assign_course_assessment(gen_random_uuid(),'${template}','${student}')`)).rejects.toThrow(/already assigned/);
  await as(user,submit());await as(teacher,review());await db.exec(`DELETE FROM public.user_roles WHERE user_id='${parent}'`);
  try {expect(((await as(parent,list()))[0] as {value:unknown[]}).value).toEqual([])} finally {await db.exec(`INSERT INTO public.user_roles VALUES ('${parent}','parent')`)}
 });
 it('claims email only when enabled, rechecks access and keeps failed deliveries retryable',async()=>{
  await as(user,submit());await as(teacher,review());
  expect((await db.query('SELECT * FROM public.claim_course_assessment_emails(20)')).rows).toHaveLength(0);
  await db.exec('UPDATE public.course_assessment_email_config SET enabled=true');
  const claimed=(await db.query('SELECT * FROM public.claim_course_assessment_emails(20)')).rows as {id:string,claim_token:string,recipient:string,variant:string}[];
  expect(claimed).toHaveLength(2); const parentDelivery=claimed.find(row=>row.variant==='parent')!;
  const valid=() => `SELECT public.course_assessment_email_still_valid('${parentDelivery.id}','${parentDelivery.claim_token}','${parentDelivery.recipient}','parent') AS value`;
  expect((await db.query(valid())).rows[0]).toEqual({value:true});
  await db.exec(`DELETE FROM public.parent_student_relationships WHERE student_id='${student}'`);
  expect((await db.query(valid())).rows[0]).toEqual({value:false});
  await db.exec(`INSERT INTO public.parent_student_relationships VALUES ('60000000-0000-4000-8000-000000000001','${student}')`);
  expect((await db.query(`SELECT public.finish_course_assessment_email('${parentDelivery.id}','${parentDelivery.claim_token}',NULL,'temporary failure') AS value`)).rows[0]).toEqual({value:true});
  const retry=await db.query('SELECT * FROM public.claim_course_assessment_emails(20)'); expect(retry.rows).toHaveLength(1);
  await expect(as(user,'SELECT * FROM public.claim_course_assessment_emails(20)')).rejects.toThrow(/permission denied/);
 });
 it('does not email synthetic student addresses or unverified parents',async()=>{
  await db.exec(`UPDATE auth.users SET email='test@students.itland.invalid' WHERE id='${user}'; UPDATE auth.users SET email_confirmed_at=NULL WHERE id='${parent}'`);
  try {await as(user,submit());await as(teacher,review());await db.exec('UPDATE public.course_assessment_email_config SET enabled=true');expect((await db.query('SELECT * FROM public.claim_course_assessment_emails(20)')).rows).toHaveLength(0)}
  finally {await db.exec(`UPDATE auth.users SET email='student@example.test' WHERE id='${user}'; UPDATE auth.users SET email_confirmed_at=now() WHERE id='${parent}'`)}
 });

 it('requires feedback fields before publication and blocks access for deactivated accounts',async()=>{
  await as(user,submit());
  await expect(as(teacher,`SELECT public.review_course_assessment('${assignment}','[2,2,2,2,2]'::jsonb,'','Strengths','Next')`)).rejects.toThrow(/Complete the practical review/);
  await as(teacher,review());
  await db.exec(`UPDATE public.parents SET active=false WHERE profile_id='${parent}'; UPDATE public.students SET active=false WHERE id='${student}'`);
  try {
   expect(((await as(parent,list()))[0] as {value:unknown[]}).value).toEqual([]);
   expect(((await as(user,list()))[0] as {value:unknown[]}).value).toEqual([]);
   await expect(as(user,`SELECT public.get_course_assessment('${assignment}')`)).rejects.toThrow(/not available/);
  } finally { await db.exec(`UPDATE public.parents SET active=true WHERE profile_id='${parent}'; UPDATE public.students SET active=true WHERE id='${student}'`); }
 });
 it('reports scheduler readiness and delivery counts to teachers only',async()=>{
  expect((await as(teacher,'SELECT public.course_assessment_email_scheduler_ready() AS ready'))[0]).toEqual({ready:false});
  await expect(as(user,'SELECT public.course_assessment_delivery_summary()')).rejects.toThrow(/Only a teacher/);
  await as(user,submit());await as(teacher,review());
  expect((await as(teacher,'SELECT public.course_assessment_delivery_summary() AS summary'))[0]).toMatchObject({summary:{sent:0,pending:2,unavailable:0,failed:0}});
 });

 it('limits test messages to the verified signed-in teacher and rate-limits retries',async()=>{
  const result=await as(teacher,'SELECT * FROM public.claim_course_assessment_test_email()');
  expect(result[0]).toMatchObject({recipient:'teacher@example.test',id:expect.any(String)});
  await expect(as(teacher,'SELECT * FROM public.claim_course_assessment_test_email()')).rejects.toThrow(/wait/);
  await expect(as(user,'SELECT * FROM public.claim_course_assessment_test_email()')).rejects.toThrow(/Only a teacher/);
  await expect(as(user,'SELECT * FROM public.course_assessment_email_tests')).rejects.toThrow(/permission denied/);
 });
 it('schedules only eligible queued mail and remains inactive until enabled',async()=>{
  await db.exec(`CREATE SCHEMA cron; CREATE SCHEMA net;
   CREATE TABLE cron.job(jobname text, schedule text, command text, active boolean DEFAULT true);
   CREATE FUNCTION cron.schedule(name text,schedule text,command text) RETURNS bigint LANGUAGE plpgsql AS $$ BEGIN INSERT INTO cron.job VALUES(name,schedule,command,true);RETURN 1;END $$;
   CREATE TABLE net.mock_requests(id bigint GENERATED ALWAYS AS IDENTITY, url text);
   CREATE FUNCTION net.http_post(url text,body jsonb,headers jsonb,timeout_milliseconds integer) RETURNS bigint LANGUAGE plpgsql AS $$ BEGIN INSERT INTO net.mock_requests(url) VALUES(url);RETURN 1;END $$;`);
  await db.exec(await readFile(new URL('../../setup/course-assessment-email-scheduler.sql', import.meta.url),'utf8'));
  expect((await as(teacher,'SELECT public.course_assessment_email_scheduler_ready() AS ready'))[0]).toEqual({ready:true});
  await as(user,submit());await as(teacher,review());await db.exec('SELECT public.request_course_assessment_email_dispatch()');
  expect((await db.query('SELECT * FROM net.mock_requests')).rows).toHaveLength(0);
  await db.exec('UPDATE public.course_assessment_email_config SET enabled=true; SELECT public.request_course_assessment_email_dispatch()');
  expect((await db.query('SELECT url FROM net.mock_requests')).rows).toEqual([{url:'https://my-itland.com/api/public/assessments/dispatch'}]);
  await expect(as(user,'SELECT public.request_course_assessment_email_dispatch()')).rejects.toThrow(/permission denied/);
 });

});
