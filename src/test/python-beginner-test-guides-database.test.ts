// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
const db=new PGlite();
const teacher='10000000-0000-4000-8000-000000000001',student='10000000-0000-4000-8000-000000000002',parent='10000000-0000-4000-8000-000000000003';
async function as(id:string,sql:string){await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${id}',false)`);try{return (await db.query(sql)).rows}finally{await db.exec('RESET ROLE')}}
beforeAll(async()=>{await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN;CREATE SCHEMA auth;GRANT USAGE ON SCHEMA public,auth TO authenticated;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT auth.uid()='${teacher}'::uuid $$;`);await db.exec(await readFile(new URL('../../setup/python-beginner-test-guides.sql',import.meta.url),'utf8'))},30000);
afterAll(async()=>db.close());
describe('private Python test guides',()=>{
 it('allows a teacher to import and read separate guides for all four tests',async()=>{for(let n=1;n<=4;n++){await as(teacher,`SELECT public.save_python_beginner_test_guide(${n},'private ${n}')`);expect(await as(teacher,`SELECT public.get_python_beginner_test_guide(${n}) AS body`)).toEqual([{body:`private ${n}`}])}await as(teacher,"SELECT public.save_python_beginner_test_guide(1,'revised')");expect(await as(teacher,'SELECT public.get_python_beginner_test_guide(2) AS body')).toEqual([{body:'private 2'}])});
 it.each([student,parent])('denies both RPCs and the table to a non-teacher',async user=>{await expect(as(user,'SELECT public.get_python_beginner_test_guide(1)')).rejects.toThrow(/Only a teacher/);await expect(as(user,"SELECT public.save_python_beginner_test_guide(1,'changed')")).rejects.toThrow(/Only a teacher/);await expect(as(user,'SELECT * FROM public.python_beginner_test_teacher_guides')).rejects.toThrow(/permission denied/)});
 it('denies anonymous RPC access and invalid guide numbers',async()=>{await db.exec('SET ROLE anon');try{await expect(db.query('SELECT public.get_python_beginner_test_guide(1)')).rejects.toThrow(/permission denied/)}finally{await db.exec('RESET ROLE')}await expect(as(teacher,'SELECT public.get_python_beginner_test_guide(NULL)')).rejects.toThrow(/Test not available/);await expect(as(teacher,"SELECT public.save_python_beginner_test_guide(5,'x')")).rejects.toThrow(/Invalid test guide/)});
});
