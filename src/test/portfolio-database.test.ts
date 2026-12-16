// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
const db = new PGlite();
const teacher = "10000000-0000-4000-8000-000000000001", parent = "10000000-0000-4000-8000-000000000002", user = "10000000-0000-4000-8000-000000000003", other = "10000000-0000-4000-8000-000000000004", stranger = "10000000-0000-4000-8000-000000000005";
const student = "20000000-0000-4000-8000-000000000001", student2 = "20000000-0000-4000-8000-000000000002", project = "30000000-0000-4000-8000-000000000001", project2 = "30000000-0000-4000-8000-000000000002";
async function as(id: string, query: string) { await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${id}',false);`); try { return (await db.query(query)).rows; } finally { await db.exec("RESET ROLE"); } }
const save = (id: string, name = "Project", isPublic = false) => `SELECT public.save_portfolio_project('${id}','${name}','https://example.com/image.png','https://example.com/code','Description',NULL,${isPublic})`;
beforeAll(async () => {
 await db.exec(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE SCHEMA auth; GRANT USAGE ON SCHEMA public,auth TO authenticated;
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 CREATE TABLE public.user_roles(user_id uuid,role text); GRANT SELECT ON public.user_roles TO authenticated; CREATE TABLE public.students(id uuid primary key,profile_id uuid,full_name text);
 CREATE TABLE public.parent_student_relationships(user_id uuid,student_id uuid);
 CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.user_roles WHERE user_id=auth.uid() AND role='admin') $$;
 CREATE FUNCTION public.is_student_self(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.students WHERE id=sid AND profile_id=auth.uid()) $$;
 CREATE FUNCTION public.is_parent_of_student(sid uuid) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT FROM public.parent_student_relationships WHERE user_id=auth.uid() AND student_id=sid) $$;
 INSERT INTO public.students VALUES ('${student}','${user}','Maya'),('${student2}','${other}','Alex'); INSERT INTO public.user_roles VALUES ('${teacher}','admin'),('${parent}','parent'),('${user}','student'),('${other}','student'),('${stranger}','parent'); INSERT INTO public.parent_student_relationships VALUES ('${parent}','${student}');`);
 await db.exec(await readFile(new URL('../../setup/student-portfolio.sql', import.meta.url), 'utf8'));
}, 30000);
beforeEach(async () => { await db.exec('TRUNCATE public.student_portfolio_projects CASCADE'); await as(user, save(project)); await as(other, save(project2, 'Other')); });
afterAll(async () => { await db.close(); });
describe('portfolio privacy and writes', () => {
 it('shows only the student’s or linked child’s projects, and all to the teacher', async () => {
  expect(await as(user, 'SELECT id FROM public.list_portfolio_projects()')).toEqual([{id:project}]);
  expect(await as(parent, 'SELECT id FROM public.list_portfolio_projects()')).toEqual([{id:project}]);
  expect(await as(stranger, 'SELECT id FROM public.list_portfolio_projects()')).toEqual([]);
  expect(await as(teacher, 'SELECT id FROM public.list_portfolio_projects()')).toHaveLength(2);
 });
 it('shares only public projects with other students in the hub and can make them private again', async () => {
  expect(await as(other, 'SELECT id FROM public.list_student_hub_projects()')).toEqual([]);
  await as(user, save(project, 'Public project', true));
  expect(await as(other, 'SELECT id,student_name FROM public.list_student_hub_projects()')).toEqual([{id:project,student_name:'Maya'}]);
  // Public hub access does not grant general access to the student’s private portfolio.
  expect(await as(other, 'SELECT id FROM public.list_portfolio_projects()')).toEqual([{id:project2}]);
  await expect(as(parent, 'SELECT * FROM public.list_student_hub_projects()')).rejects.toThrow(/Only students/);
  await expect(as(teacher, 'SELECT * FROM public.list_student_hub_projects()')).rejects.toThrow(/Only students/);
  await as(user, save(project, 'Private again', false));
  expect(await as(other, 'SELECT id FROM public.list_student_hub_projects()')).toEqual([]);
 });
 it('requires a current family role as well as a relationship', async () => {
  await db.exec(`DELETE FROM public.user_roles WHERE user_id='${parent}'`);
  try { expect(await as(parent, 'SELECT id FROM public.list_portfolio_projects()')).toEqual([]); }
  finally { await db.exec(`INSERT INTO public.user_roles VALUES ('${parent}','parent')`); }
 });
 it('prevents parent, teacher, unrelated student and direct writes', async () => {
  await expect(as(parent, save(project))).rejects.toThrow(/Only a student/);
  await expect(as(teacher, save(project))).rejects.toThrow(/Only a student/);
  await expect(as(other, save(project))).rejects.toThrow(/Project not found/);
  await expect(as(other, `SELECT public.delete_portfolio_project('${project}')`)).rejects.toThrow(/Project not found/);
  await expect(as(user, `DELETE FROM public.student_portfolio_projects WHERE id='${project}'`)).rejects.toThrow(/permission denied/);
 });
 it('retries the same project without duplication, supports edits, and validates links', async () => {
  await as(user, save(project, 'Updated')); await as(user, save(project, 'Updated'));
  expect(await as(user, 'SELECT name FROM public.list_portfolio_projects()')).toEqual([{name:'Updated'}]);
  await expect(as(user, `SELECT public.save_portfolio_project('${project}','X','javascript:alert(1)','https://example.com','Test',NULL,false)`)).rejects.toThrow(/check constraint/);
  await as(user, `SELECT public.delete_portfolio_project('${project}')`);
  expect(await as(user, 'SELECT id FROM public.list_portfolio_projects()')).toEqual([]);
 });
});

describe('hub likes and comments', () => {
 const comment = '40000000-0000-4000-8000-000000000001';
 const comment2 = '40000000-0000-4000-8000-000000000002';
 const post = (id = comment, body = 'Great work!') => `SELECT public.post_portfolio_comment('${id}','${project}','${body}')`;
 const get = `SELECT public.get_portfolio_interactions('${project}') AS value`;
 const remove = (id = comment) => `SELECT public.delete_portfolio_comment('${project}','${id}')`;
 beforeAll(async () => { await db.exec(await readFile(new URL('../../setup/portfolio-interactions.sql', import.meta.url), 'utf8')); });
 it('limits read/write to signed-in students for public projects and validates contents', async () => {
  await expect(as(other, get)).rejects.toThrow(/Project not available/);
  await expect(as(other, post())).rejects.toThrow(/Project not available/);
  await as(user, save(project, 'Public', true));
  await expect(as(parent, get)).rejects.toThrow(/Project not available/);
  await expect(as(stranger, post())).rejects.toThrow(/Only students/);
  await expect(as(teacher, post())).rejects.toThrow(/Only students/);
  await expect(as(other, post(comment, '   '))).rejects.toThrow(/between 1 and 1000/);
  await expect(as(other, post(comment, 'x'.repeat(1001)))).rejects.toThrow(/between 1 and 1000/);
  await expect(as(other, 'SELECT * FROM public.portfolio_project_comments')).rejects.toThrow(/permission denied/);
  await expect(as(other, 'SELECT * FROM public.portfolio_project_likes')).rejects.toThrow(/permission denied/);
 });
 it('makes likes and comments idempotent and exposes only author display names', async () => {
  await as(user, save(project, 'Public', true));
  await as(other, `SELECT public.set_portfolio_like('${project}',true)`); await as(other, `SELECT public.set_portfolio_like('${project}',true)`);
  await as(other, post()); await as(other, post());
  const result = (await as(other, get))[0] as { value: { likeCount: number; liked: boolean; comments: unknown[] } };
  expect(result.value).toEqual({ likeCount: 1, liked: true, comments: [{ id: comment, body: 'Great work!', authorName: 'Alex', canDelete: true }] });
  await as(other, `SELECT public.set_portfolio_like('${project}',false)`);
  expect(((await as(other, get))[0] as { value: { likeCount: number } }).value.likeCount).toBe(0);
  await expect(as(user, post())).rejects.toThrow(/Comment could not be saved/);
 });
 it('lets teachers moderate, allows comment authors and project owners to remove, and denies other students', async () => {
  await as(user, save(project, 'Public', true)); await as(other, post());
  await expect(as(stranger, remove())).rejects.toThrow(/Comment not available/);
  // Another student who is neither owner nor author is not permitted.
  await db.exec(`INSERT INTO public.students VALUES ('20000000-0000-4000-8000-000000000003','${stranger}','Third'); UPDATE public.user_roles SET role='student' WHERE user_id='${stranger}'`);
  try { await expect(as(stranger, remove())).rejects.toThrow(/Comment not available/); }
  finally { await db.exec(`UPDATE public.user_roles SET role='parent' WHERE user_id='${stranger}'; DELETE FROM public.students WHERE profile_id='${stranger}'`); }
  await as(teacher, remove());
  await as(other, post(comment2)); await as(user, remove(comment2));
  await as(other, post()); await as(other, remove());
  expect(((await as(teacher, get))[0] as { value: { comments: unknown[] } }).value.comments).toEqual([]);
 });
 it('hides all interactions on private projects from students while allowing teacher moderation', async () => {
  await as(user, save(project, 'Public', true)); await as(other, post());
  await as(user, save(project, 'Private', false));
  await expect(as(other, get)).rejects.toThrow(/Project not available/);
  await expect(as(other, remove())).rejects.toThrow(/Comment not available/);
  await expect(as(other, `SELECT public.set_portfolio_like('${project}',true)`)).rejects.toThrow(/Project not available/);
  expect(((await as(teacher, get))[0] as {value: {comments: unknown[]}}).value.comments).toHaveLength(1);
  await as(teacher, remove());
 });
});
