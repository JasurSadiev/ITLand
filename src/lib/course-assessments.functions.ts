import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Assessment, AssessmentDetail, AssessmentTemplate } from '@/lib/course-assessment-content';

const uuid = z.string().uuid();
const question = z.object({ prompt: z.string().trim().min(1).max(1000), options: z.array(z.string().trim().min(1).max(500)).min(2).max(6), correct: z.number().int().min(0).max(5) }).refine(q => q.correct < q.options.length);
export const createAssessment = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: uuid, title: z.string().trim().min(1).max(200), instructions: z.string().trim().min(1).max(10000), questions: z.array(question).min(1).max(30) }))
  .handler(async ({ data, context }) => { const { error } = await context.supabase.rpc('create_course_assessment' as never, { _id: data.id, _title: data.title, _instructions: data.instructions, _questions: data.questions } as never); if (error) throw new Error(error.message); });
export const listAssessmentTemplates = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => { const { data, error } = await context.supabase.rpc('list_course_assessment_templates' as never); if (error) throw new Error(error.message); return (data ?? []) as unknown as AssessmentTemplate[]; });
export const correctAssessmentKey = createServerFn({method:'POST'}).middleware([requireSupabaseAuth])
  .inputValidator(z.object({id:uuid,answers:z.array(z.number().int().min(0).max(5)).min(1).max(30)}))
  .handler(async ({data,context})=>{const result=await context.supabase.rpc('correct_course_assessment_key' as never,{_id:data.id,_answers:data.answers} as never);if(result.error)throw new Error(result.error.message)});
export const assignAssessment = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: uuid, templateId: uuid, studentId: uuid }))
  .handler(async ({ data, context }) => { const { error } = await context.supabase.rpc('assign_course_assessment' as never, { _id: data.id, _template_id: data.templateId, _student_id: data.studentId } as never); if (error) throw new Error(error.message); });
export const getAssessmentTemplate = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => { const { data: result, error } = await context.supabase.rpc('get_course_assessment_template' as never, { _id: data.id } as never); if (error) throw new Error(error.message); return result as unknown as {title:string; instructions:string; questions:{prompt:string;options:string[];correct:number}[]}; });
export const resetAssessment = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: uuid }))
  .handler(async ({ data, context }) => { const { error } = await context.supabase.rpc('reset_course_assessment' as never, { _id: data.id } as never); if (error) throw new Error(error.message); });
export const listAssessments = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => { const { data, error } = await context.supabase.rpc('list_course_assessments' as never); if (error) throw new Error(error.message); return (data ?? []) as unknown as Assessment[]; });
export const getAssessment = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: uuid })).handler(async ({ data, context }) => { const { data: result, error } = await context.supabase.rpc('get_course_assessment' as never, { _id: data.id } as never); if (error) throw new Error(error.message); return result as unknown as AssessmentDetail; });
export const submitAssessment = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: uuid, submissionId: uuid, answers: z.array(z.number().int().min(0).max(5)).min(1).max(30) }))
  .handler(async ({ data, context }) => { const { error } = await context.supabase.rpc('submit_course_assessment' as never, { _id: data.id, _submission_id: data.submissionId, _answers: data.answers } as never); if (error) throw new Error(error.message); });
export const reviewAssessment = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: uuid, marks: z.array(z.number().int().min(0).max(2)).length(5), feedback: z.string().trim().max(5000), strengths: z.string().trim().max(5000), nextSteps: z.string().trim().max(5000) }))
  .handler(async ({ data, context }) => { const { error } = await context.supabase.rpc('review_course_assessment' as never, { _id: data.id, _marks: data.marks, _feedback: data.feedback, _strengths: data.strengths, _next_steps: data.nextSteps } as never); if (error) throw new Error(error.message); });

// Operational settings remain teacher-only; credentials are never returned to the client.
export const getAssessmentEmailStatus = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const role = await context.supabase.rpc('is_teacher');
    if (role.error || !role.data) throw new Error('Only a teacher can manage test emails');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data, error } = await supabaseAdmin.from('course_assessment_email_config' as never).select('enabled').eq('id' as never, true as never).single();
    if (error || !data) throw new Error('Test email settings unavailable');
    return Boolean((data as unknown as {enabled:boolean}).enabled);
  });
export const setAssessmentEmailStatus = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ enabled: z.boolean() })).handler(async ({ data, context }) => {
    const role = await context.supabase.rpc('is_teacher');
    if (role.error || !role.data) throw new Error('Only a teacher can manage test emails');
    if (data.enabled && !process.env['RESEND_API_KEY']) throw new Error('Email service is not configured');
    if (data.enabled) { const scheduler=await context.supabase.rpc('course_assessment_email_scheduler_ready' as never); if(scheduler.error || !scheduler.data) throw new Error('Email scheduler is not configured'); }
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { error, data: updated } = await supabaseAdmin.from('course_assessment_email_config' as never).update({ enabled:data.enabled } as never).eq('id' as never, true as never).select('id').single();
    if (error || !updated) throw new Error('Could not change test email settings');
  });

export const getAssessmentEmailDelivery = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async ({context})=>{
  const [summary,scheduler]=await Promise.all([context.supabase.rpc('course_assessment_delivery_summary' as never),context.supabase.rpc('course_assessment_email_scheduler_ready' as never)]);
  if(summary.error || scheduler.error) throw new Error('Could not load delivery status');
  return {summary:summary.data as unknown as {sent:number;pending:number;unavailable:number;failed:number},schedulerReady:Boolean(scheduler.data)};
});

export const sendAssessmentTest = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).handler(async ({context})=>{
 const key=process.env['RESEND_API_KEY'];if(!key)throw new Error('Email service is not configured');
 const claimed=await context.supabase.rpc('claim_course_assessment_test_email' as never);
 if(claimed.error)throw new Error(claimed.error.message);
 const row=(claimed.data as unknown as {id:string;recipient:string}[] | null)?.[0];
 if(!row)throw new Error('Could not prepare test email');
 const {sendAssessmentTestEmail}=await import('@/lib/course-assessment-email.server');
 await sendAssessmentTestEmail(row.id,row.recipient,key);
});
