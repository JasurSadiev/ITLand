import { createFileRoute } from '@tanstack/react-router';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { secretMatches } from '@/lib/email-reminder.server';
import { sendAssessmentEmail, type AssessmentEmail } from '@/lib/course-assessment-email.server';

async function dispatch({ request }: { request: Request }) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const db = supabaseAdmin as unknown as SupabaseClient;
  const { data: config, error } = await db.from('course_assessment_email_config').select('dispatch_token,enabled').eq('id', true).single();
  if (error || !config) return new Response('Email dispatcher unavailable', { status: 503 });
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  if (!secretMatches(token, config.dispatch_token)) return new Response('Unauthorized', { status: 401 });
  if (!z.object({ source: z.literal('itland') }).safeParse(await request.json().catch(() => null)).success) return new Response('Invalid request', { status: 400 });
  if (!config.enabled) return Response.json({ ok: true, inactive: true });
  const apiKey = process.env['RESEND_API_KEY'];
  if (!apiKey) return new Response('Email service not configured', { status: 503 });
  const claimed = await db.rpc('claim_course_assessment_emails', { _limit: 20 });
  if (claimed.error) return new Response('Could not claim test result emails', { status: 500 });
  let sent=0, failed=0;
  for (const [index,item] of ((claimed.data ?? []) as AssessmentEmail[]).entries()) {
    if (index) await new Promise(resolve => setTimeout(resolve,600));
    const valid = await db.rpc('course_assessment_email_still_valid', { _id:item.id, _claim_token:item.claim_token, _recipient:item.recipient, _variant:item.variant });
    if (valid.error || !valid.data) { await db.rpc('finish_course_assessment_email', { _id:item.id, _claim_token:item.claim_token, _provider_id:null, _error:'Recipient no longer eligible' }); failed++; continue; }
    let providerId:string|null=null, problem:string|null=null;
    try { providerId=await sendAssessmentEmail(item,apiKey); } catch(e) { problem=e instanceof Error ? e.message : 'Email delivery failed'; }
    const finish=await db.rpc('finish_course_assessment_email',{ _id:item.id, _claim_token:item.claim_token, _provider_id:providerId, _error:problem });
    if (providerId && !finish.error && finish.data) sent++; else failed++;
  }
  return Response.json({ok:true,sent,failed});
}
// @ts-ignore Generated route types are updated by the route generator.
export const Route = createFileRoute('/api/public/assessments/dispatch')({ server: { handlers: { POST: dispatch } } });
