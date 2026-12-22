import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { PythonCertificate } from '@/lib/python-beginner-certificate-pdf';
const uuid=z.string().uuid();
export type CompletionState={projects:number[];tests:{number:number;reviewed:boolean}[];certificates:(PythonCertificate&{revocation_reason:string|null})[]};
export const getPythonCompletion=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({student:uuid})).handler(async({data,context})=>{const {data:result,error}=await context.supabase.rpc('get_python_beginner_completion' as never,{_student:data.student} as never);if(error)throw new Error(error.message);return result as unknown as CompletionState});
export const setPythonProjects=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({student:uuid,projects:z.array(z.number().int().min(1).max(20)).max(20)})).handler(async({data,context})=>{const {error}=await context.supabase.rpc('set_python_beginner_projects' as never,{_student:data.student,_projects:data.projects} as never);if(error)throw new Error(error.message)});
export const issuePythonCertificate=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({request:uuid,student:uuid,recipient:z.string().trim().min(1).max(120),teacher:z.string().trim().min(1).max(120),completedOn:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)})).handler(async({data,context})=>{const {data:id,error}=await context.supabase.rpc('issue_python_beginner_certificate' as never,{_request:data.request,_student:data.student,_recipient:data.recipient,_teacher:data.teacher,_completed_on:data.completedOn} as never);if(error)throw new Error(error.message);return id as unknown as string});
export const revokePythonCertificate=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({id:uuid,reason:z.string().trim().min(1).max(500)})).handler(async({data,context})=>{const {error}=await context.supabase.rpc('revoke_python_beginner_certificate' as never,{_id:data.id,_reason:data.reason} as never);if(error)throw new Error(error.message)});
export const listPythonCertificates=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async({context})=>{const {data,error}=await context.supabase.rpc('list_python_beginner_certificates' as never);if(error)throw new Error(error.message);return (data??[]) as unknown as PythonCertificate[]});
export const sendPythonCertificateEmail=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({id:uuid})).handler(async({data,context})=>{
 const key=process.env['RESEND_API_KEY'];if(!key)throw new Error('Email service is not configured');
 const getRecipients=async()=>{const {data:rows,error}=await context.supabase.rpc('python_beginner_certificate_email_recipients' as never,{_id:data.id} as never);if(error)throw new Error(error.message);return (rows??[]) as unknown as {user_id:string;email:string}[]};
 const recipients=await getRecipients();if(!recipients.length)throw new Error('No verified linked parent email is available');
 const {sendCertificateEmail}=await import('@/lib/python-beginner-certificate-email.server');let sent=0,failed=0;
 for(const recipient of recipients){try{const current=await getRecipients();if(!current.some(x=>x.user_id===recipient.user_id&&x.email===recipient.email)){failed++;continue}await sendCertificateEmail(data.id,recipient,key);sent++}catch{failed++}}
 return {sent,failed};
});
