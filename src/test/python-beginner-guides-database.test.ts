// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { beforeAll, afterAll, describe, expect, it } from 'vitest';
const db=new PGlite();
const teacher='10000000-0000-4000-8000-000000000001',student='10000000-0000-4000-8000-000000000002';
async function as(id:string,sql:string){await db.exec(`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${id}',false)`);try{return (await db.query(sql)).rows}finally{await db.exec('RESET ROLE')}}
beforeAll(async()=>{await db.exec(`CREATE ROLE anon NOLOGIN;CREATE ROLE authenticated NOLOGIN;CREATE ROLE service_role NOLOGIN;CREATE SCHEMA auth;GRANT USAGE ON SCHEMA public,auth TO authenticated;CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;CREATE FUNCTION public.is_teacher() RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$ SELECT auth.uid()='${teacher}'::uuid $$;`);await db.exec(await readFile(new URL('../../setup/python-beginner-guides.sql',import.meta.url),'utf8'))},30000);
afterAll(async()=>db.close());
describe('private Python teacher guides',()=>{
 it('allows teachers to import and retrieve guides without exposing the table or RPC to students',async()=>{await as(teacher,"SELECT public.save_python_beginner_guide(1,'<p>Teacher example</p>')");expect(await as(teacher,'SELECT public.get_python_beginner_guide(1) AS body')).toEqual([{body:'<p>Teacher example</p>'}]);await expect(as(student,'SELECT public.get_python_beginner_guide(1)')).rejects.toThrow(/Only a teacher/);await expect(as(student,"SELECT public.save_python_beginner_guide(1,'changed')")).rejects.toThrow(/Only a teacher/);await expect(as(student,'SELECT * FROM public.python_beginner_teacher_guides')).rejects.toThrow(/permission denied/)});
 it('rejects invalid project numbers and preserves other guides when replacing one',async()=>{await as(teacher,"SELECT public.save_python_beginner_guide(2,'Second guide')");await as(teacher,"SELECT public.save_python_beginner_guide(1,'Updated')");expect(await as(teacher,'SELECT public.get_python_beginner_guide(2) AS body')).toEqual([{body:'Second guide'}]);await expect(as(teacher,"SELECT public.save_python_beginner_guide(23,'x')")).rejects.toThrow(/Invalid guide/)});
});
