import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const db = new PGlite();
const teacher='10000000-0000-4000-8000-000000000001', studentUser='10000000-0000-4000-8000-000000000002', parent='10000000-0000-4000-8000-000000000003', stranger='10000000-0000-4000-8000-000000000004', student='20000000-0000-4000-8000-000000000001', req='30000000-0000-4000-8000-000000000001';
async function as(user:string,sql:string,params:unknown[]=[]){ await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${user}',false)`); try{return (await db.query(sql,params)).rows}finally{await db.exec('RESET ROLE')} }
beforeAll(async()=>{
 await db.exec(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN; CREATE SCHEMA auth; GRANT USAGE ON SCHEMA public,auth TO anon,authenticated;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE TABLE public.user_roles(user_id uuid,role text); CREATE TABLE public.students(id uuid primary key,profile_id uuid,full_name text,active boolean);
 CREATE TABLE public.parents(id uuid primary key,profile_id uuid,active boolean); CREATE FUNCTION public.family_parent_verified_email(pid uuid) RETURNS text LANGUAGE sql STABLE AS $$ SELECT CASE WHEN pid='40000000-0000-4000-8000-000000000001' THEN 'fictional@example.test' ELSE NULL END $$; CREATE TABLE public.parent_student_relationships(parent_id uuid,student_id uuid);
 CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.user_roles WHERE user_id=auth.uid() AND role='admin') $$;
 CREATE FUNCTION public.is_student_self(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.students WHERE id=sid AND profile_id=auth.uid()) $$;
 CREATE TABLE public.course_assessment_templates(id uuid primary key,title text);
 CREATE TABLE public.course_assessment_assignments(id uuid primary key,template_id uuid,student_id uuid,submitted_at timestamptz,released_at timestamptz,retired_at timestamptz);
 INSERT INTO public.user_roles VALUES ('${teacher}','admin'),('${studentUser}','student'),('${parent}','parent'),('${stranger}','parent');
 INSERT INTO public.students VALUES ('${student}','${studentUser}','Fictional Learner',true);
 INSERT INTO public.parents VALUES ('40000000-0000-4000-8000-000000000001','${parent}',true),('40000000-0000-4000-8000-000000000002','${stranger}',true);
 INSERT INTO public.parent_student_relationships VALUES ('40000000-0000-4000-8000-000000000001','${student}');
 INSERT INTO public.course_assessment_templates SELECT gen_random_uuid(),'Python Beginner · Test '||i FROM generate_series(1,4) i;
 INSERT INTO public.course_assessment_assignments SELECT gen_random_uuid(),id,'${student}',now(),CASE WHEN title LIKE '%4' THEN NULL ELSE now() END,NULL FROM public.course_assessment_templates;`);
 await db.exec(await readFile('setup/python-beginner-certificates.sql','utf8'));
},30000);
afterAll(()=>db.close());
describe('certificate issuance using isolated fictional data',()=>{
 it('enforces teacher approval, 20 projects, four reviews, family privacy, public verification and revocation',async()=>{
  const projects=Array.from({length:20},(_,i)=>i+1);
  await expect(as(studentUser,'SELECT public.set_python_beginner_projects($1,$2::int[])',[student,projects])).rejects.toThrow(/Only a teacher/);
  await expect(as(teacher,'SELECT public.issue_python_beginner_certificate($1,$2,$3,$4,current_date)',[req,student,'Fictional Learner','Fictional Teacher'])).rejects.toThrow(/20 projects/);
  await expect(as(teacher,'SELECT public.set_python_beginner_projects($1,$2::int[])',[student,[...projects,21]])).rejects.toThrow(/Invalid projects/);
  await as(teacher,'SELECT public.set_python_beginner_projects($1,$2::int[])',[student,[...projects,1]]);
  const state=(await as(teacher,'SELECT public.get_python_beginner_completion($1) AS data',[student]))[0] as {data:{projects:number[];tests:{reviewed:boolean}[]}};
  expect(state.data.projects).toEqual(projects);expect(state.data.tests.filter(t=>t.reviewed)).toHaveLength(3);
  await expect(as(teacher,'SELECT public.issue_python_beginner_certificate($1,$2,$3,$4,current_date)',[req,student,'Fictional Learner','Fictional Teacher'])).rejects.toThrow(/four tests/);
  await db.exec("UPDATE public.course_assessment_assignments SET released_at=now() WHERE released_at IS NULL; UPDATE public.course_assessment_assignments SET retired_at=now() WHERE template_id=(SELECT id FROM public.course_assessment_templates WHERE title='Python Beginner · Test 4')");
  await expect(as(teacher,'SELECT public.issue_python_beginner_certificate($1,$2,$3,$4,current_date)',[req,student,'Fictional Learner','Fictional Teacher'])).rejects.toThrow(/four tests/);
  await db.exec("UPDATE public.course_assessment_assignments SET retired_at=NULL WHERE retired_at IS NOT NULL");
  const result=await as(teacher,'SELECT public.issue_python_beginner_certificate($1,$2,$3,$4,current_date) AS id',[req,student,'Fictional Learner','Fictional Teacher']);const id=(result[0] as {id:string}).id;
  expect((await as(teacher,'SELECT public.issue_python_beginner_certificate($1,$2,$3,$4,current_date) AS id',[req,student,'Fictional Learner','Fictional Teacher']))[0]).toEqual({id});
  await expect(as(teacher,'SELECT public.issue_python_beginner_certificate($1,$2,$3,$4,current_date)',['30000000-0000-4000-8000-000000000002',student,'Fictional Learner','Fictional Teacher'])).rejects.toThrow(/active certificate/);
  await expect(as(teacher,'SELECT public.set_python_beginner_projects($1,$2::int[])',[student,[]])).rejects.toThrow(/Revoke/);
  for(const user of [studentUser,parent]){const rows=await as(user,'SELECT public.list_python_beginner_certificates() AS data');expect((rows[0] as {data:unknown[]}).data).toHaveLength(1)}
  expect((await as(stranger,'SELECT public.list_python_beginner_certificates() AS data'))[0]).toEqual({data:[]});
  expect(await as(teacher,'SELECT * FROM public.python_beginner_certificate_email_recipients($1)',[id])).toEqual([{user_id:parent,email:'fictional@example.test'}]);
  await expect(as(parent,'SELECT * FROM public.python_beginner_certificate_email_recipients($1)',[id])).rejects.toThrow(/Only a teacher/);
  await expect(as(parent,'SELECT * FROM public.python_beginner_certificates')).rejects.toThrow(/permission denied/);
  await db.exec('SET ROLE anon');const verify=await db.query('SELECT public.verify_python_beginner_certificate($1) AS data',[id]);await db.exec('RESET ROLE');
  expect(verify.rows[0]).toMatchObject({data:{recipient_name:'Fictional Learner',course:'Python Beginner',status:'valid'}});expect(Object.keys((verify.rows[0] as {data:object}).data).sort()).toEqual(['course','issued_on','recipient_name','status']);
  await expect(as(parent,'SELECT public.revoke_python_beginner_certificate($1,$2)',[id,'mistake'])).rejects.toThrow(/Only a teacher/);
  await as(teacher,'SELECT public.revoke_python_beginner_certificate($1,$2)',[id,'Fictional correction']);
  await expect(as(teacher,'SELECT * FROM public.python_beginner_certificate_email_recipients($1)',[id])).rejects.toThrow(/unavailable/);
  await db.exec('SET ROLE anon');const revoked=await db.query('SELECT public.verify_python_beginner_certificate($1) AS data',[id]);await db.exec('RESET ROLE');expect(revoked.rows[0]).toMatchObject({data:{status:'revoked'}});
  await as(teacher,'SELECT public.set_python_beginner_projects($1,$2::int[])',[student,[]]);
 },30000);
});
