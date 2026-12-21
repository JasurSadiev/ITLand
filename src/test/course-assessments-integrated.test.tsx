// @vitest-environment jsdom
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FamilyAssessments, TeacherAssessments } from '@/components/course-assessments';
const state=vi.hoisted(()=>({ workspace:{session:{user:{id:''}},students:[] as {id:string;full_name:string;active:boolean;profile_id:string}[]}, f:{create:vi.fn(),correct:vi.fn(),templates:vi.fn(),assign:vi.fn(),list:vi.fn(),get:vi.fn(),submit:vi.fn(),review:vi.fn(),email:vi.fn(),emailSet:vi.fn(),delivery:vi.fn(),testEmail:vi.fn()} }));
vi.mock('@/components/workspace',()=>({useWorkspace:()=>state.workspace}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(fn:unknown)=>fn}));
vi.mock('@/lib/course-assessments.functions',()=>({createAssessment:state.f.create,correctAssessmentKey:state.f.correct,listAssessmentTemplates:state.f.templates,assignAssessment:state.f.assign,listAssessments:state.f.list,getAssessment:state.f.get,submitAssessment:state.f.submit,reviewAssessment:state.f.review,getAssessmentEmailStatus:state.f.email,setAssessmentEmailStatus:state.f.emailSet,getAssessmentEmailDelivery:state.f.delivery,sendAssessmentTest:state.f.testEmail}));
const db=new PGlite();
const teacher='10000000-0000-4000-8000-000000000001',studentUser='10000000-0000-4000-8000-000000000002',parent='10000000-0000-4000-8000-000000000003',student='20000000-0000-4000-8000-000000000001';
async function query(sql:string,params:unknown[]=[]){await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${state.workspace.session.user.id}',false)`);try{return (await db.query(sql,params)).rows as Record<string,unknown>[]}finally{await db.exec('RESET ROLE')}}
beforeAll(async()=>{
 await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN;CREATE SCHEMA auth;GRANT USAGE ON SCHEMA public,auth TO authenticated;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE TABLE auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 CREATE TABLE public.user_roles(user_id uuid,role text);CREATE TABLE public.students(id uuid primary key,profile_id uuid,full_name text,active boolean default true);
 CREATE TABLE public.parents(id uuid primary key,profile_id uuid,active boolean default true);CREATE TABLE public.parent_student_relationships(parent_id uuid,student_id uuid);
 CREATE FUNCTION public.family_parent_verified_email(_parent uuid) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$ SELECT u.email FROM public.parents p JOIN auth.users u ON u.id=p.profile_id WHERE p.id=_parent AND u.email_confirmed_at IS NOT NULL $$;
 CREATE TABLE public.notifications(id uuid default gen_random_uuid(),user_id uuid,title text,message text,type text,event_key text);CREATE UNIQUE INDEX notice_unique ON public.notifications(user_id,event_key) WHERE event_key IS NOT NULL;
 CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.user_roles WHERE user_id=auth.uid() AND role='admin') $$;
 CREATE FUNCTION public.is_student_self(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.students WHERE id=sid AND profile_id=auth.uid()) $$;
 CREATE FUNCTION public.is_parent_of_student(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.parents p JOIN public.parent_student_relationships r ON p.id=r.parent_id WHERE p.profile_id=auth.uid() AND r.student_id=sid) $$;
 INSERT INTO auth.users VALUES ('${teacher}','teacher@example.test',now()),('${studentUser}','student@example.test',now()),('${parent}','parent@example.test',now());
 INSERT INTO public.user_roles VALUES ('${teacher}','admin'),('${studentUser}','student'),('${parent}','parent');
 INSERT INTO public.students(id,profile_id,full_name) VALUES ('${student}','${studentUser}','Fictional Student');
 INSERT INTO public.parents(id,profile_id) VALUES ('60000000-0000-4000-8000-000000000001','${parent}');
 INSERT INTO public.parent_student_relationships VALUES ('60000000-0000-4000-8000-000000000001','${student}');`);
 await db.exec(await readFile('setup/course-assessments.sql','utf8'));
 state.workspace.students=[{id:student,full_name:'Fictional Student',profile_id:studentUser,active:true}];
 state.f.create.mockImplementation(async({data})=>{await query('SELECT public.create_course_assessment($1,$2,$3,$4::jsonb)',[data.id,data.title,data.instructions,JSON.stringify(data.questions)])});
 state.f.templates.mockImplementation(()=>query('SELECT * FROM public.list_course_assessment_templates()'));
 state.f.assign.mockImplementation(async({data})=>{await query('SELECT public.assign_course_assessment($1,$2,$3)',[data.id,data.templateId,data.studentId])});
 state.f.list.mockImplementation(async()=>((await query('SELECT public.list_course_assessments() AS data'))[0]!['data']));
 state.f.get.mockImplementation(async({data})=>((await query('SELECT public.get_course_assessment($1) AS data',[data.id]))[0]!['data']));
 state.f.submit.mockImplementation(async({data})=>{await query('SELECT public.submit_course_assessment($1,$2,$3::jsonb)',[data.id,data.submissionId,JSON.stringify(data.answers)])});
 state.f.review.mockImplementation(async({data})=>{await query('SELECT public.review_course_assessment($1,$2::jsonb,$3,$4,$5)',[data.id,JSON.stringify(data.marks),data.feedback,data.strengths,data.nextSteps])});
 state.f.email.mockResolvedValue(false);state.f.delivery.mockResolvedValue({schedulerReady:false,summary:{sent:0,pending:0,unavailable:0,failed:0}});
},30000);
afterEach(cleanup);afterAll(()=>db.close());
describe('integrated Test 1 lifecycle using fictional accounts and isolated PostgreSQL',()=>{
 it('creates, assigns, scores, reviews and privately publishes a test',async()=>{
  state.workspace.session.user.id=teacher;const view=render(<TeacherAssessments/>);await screen.findByLabelText('Private answer key');
  fireEvent.change(screen.getByLabelText('Private answer key'),{target:{value:'AAAAAAAAAA'}});fireEvent.change(screen.getByLabelText('Confirm private answer key'),{target:{value:'AAAAAAAAAA'}});fireEvent.click(screen.getByRole('button',{name:'Create Test 1'}));
  await waitFor(()=>expect(screen.getByRole('option',{name:'Python Beginner · Test 1'})).toBeInTheDocument());
  fireEvent.change(screen.getByLabelText('Student'),{target:{value:student}});fireEvent.click(screen.getByRole('button',{name:'Assign test'}));await screen.findByText(/Fictional Student · Python Beginner/);
  view.unmount();state.workspace.session.user.id=studentUser;const studentView=render(<FamilyAssessments variant="student"/>);await screen.findByText('Python Beginner · Test 1');fireEvent.click(screen.getByRole('button',{name:'Open test'}));
  await screen.findByText(/Which instruction displays a message/);const groups=screen.getAllByRole('group');expect(groups).toHaveLength(10);for(const group of groups)fireEvent.click(within(group).getAllByRole('radio')[0]!);
  fireEvent.click(screen.getByRole('button',{name:'Submit theory'}));await screen.findByText(/Theory submitted · waiting/);expect(screen.queryByText(/Practical:/)).not.toBeInTheDocument();studentView.unmount();
  state.workspace.session.user.id=teacher;const teacherView=render(<TeacherAssessments/>);await screen.findByText(/Theory submitted/);fireEvent.click(screen.getByRole('button',{name:'Review practical project'}));for(const field of screen.getAllByRole('combobox').slice(-5))fireEvent.change(field,{target:{value:'2'}});
  fireEvent.change(screen.getByLabelText('Feedback'),{target:{value:'Completed the project'}});fireEvent.change(screen.getByLabelText('Strengths'),{target:{value:'Good testing'}});fireEvent.change(screen.getByLabelText('Next steps'),{target:{value:'Practise loops'}});fireEvent.click(screen.getByRole('button',{name:'Finalize result'}));await screen.findByText('Result shared');teacherView.unmount();
  state.workspace.session.user.id=studentUser;const releasedStudent=render(<FamilyAssessments variant="student"/>);await screen.findByText('Result available');expect(screen.getByText(/Good testing/)).toBeInTheDocument();releasedStudent.unmount();
  state.workspace.session.user.id=parent;render(<FamilyAssessments variant="parent"/>);await screen.findByText('Python Beginner · Test 1 · Fictional Student');expect(screen.getByText(/Completed the project/)).toBeInTheDocument();expect(screen.getByText(/10/)).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Open test'})).not.toBeInTheDocument();
  expect((await db.query("SELECT * FROM public.notifications WHERE type='assessment_result'")).rows).toHaveLength(2);expect((await db.query('SELECT * FROM public.course_assessment_email_queue')).rows).toHaveLength(2);
 },30000);
});
