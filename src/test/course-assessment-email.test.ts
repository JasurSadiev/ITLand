import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { sendAssessmentEmail } from '@/lib/course-assessment-email.server';
const item={id:'item-1',claim_token:'claim-1',recipient:'person@example.test',variant:'parent' as const};
const mocks=vi.hoisted(()=>({from:vi.fn(),rpc:vi.fn(),send:vi.fn()}));
vi.mock('@/integrations/supabase/client.server',()=>({supabaseAdmin:{from:mocks.from,rpc:mocks.rpc}}));
vi.mock('@/lib/course-assessment-email.server',async(importOriginal)=>({...(await importOriginal<typeof import('@/lib/course-assessment-email.server')>()),sendAssessmentEmail:mocks.send}));
import { Route } from '@/routes/api/public/assessments/dispatch';
const handler=(Route.options.server!.handlers as {POST:(arg:{request:Request})=>Promise<Response>}).POST;
const request=(token:string)=>new Request('https://site.invalid/api/public/assessments/dispatch',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({source:'itland'})});
beforeEach(()=>{vi.clearAllMocks();vi.stubEnv('RESEND_API_KEY','test');mocks.from.mockReturnValue({select:()=>({eq:()=>({single:async()=>({data:{enabled:true,dispatch_token:'secret'},error:null})})})})});afterEach(()=>vi.unstubAllEnvs());
describe('result email dispatch',()=>{
 it('rejects unauthorized calls and does not claim work',async()=>{expect((await handler({request:request('wrong')})).status).toBe(401);expect(mocks.rpc).not.toHaveBeenCalled()});
 it('does not send a recipient whose access changed',async()=>{mocks.rpc.mockImplementation(async(name:string)=>name==='claim_course_assessment_emails'?{data:[item]}:name==='course_assessment_email_still_valid'?{data:false}:{data:true});expect(await (await handler({request:request('secret')})).json()).toMatchObject({sent:0,failed:1});expect(mocks.send).not.toHaveBeenCalled()});
 it('records a successful delivery',async()=>{mocks.rpc.mockImplementation(async(name:string)=>name==='claim_course_assessment_emails'?{data:[item]}:{data:true});mocks.send.mockResolvedValue('provider-id');expect(await (await handler({request:request('secret')})).json()).toMatchObject({sent:1,failed:0});expect(mocks.rpc).toHaveBeenCalledWith('finish_course_assessment_email',expect.objectContaining({_provider_id:'provider-id'}))});
 it('records a retryable failure without undoing result',async()=>{mocks.rpc.mockImplementation(async(name:string)=>name==='claim_course_assessment_emails'?{data:[item]}:{data:true});mocks.send.mockRejectedValue(new Error('provider unavailable'));expect(await (await handler({request:request('secret')})).json()).toMatchObject({sent:0,failed:1});expect(mocks.rpc).toHaveBeenCalledWith('finish_course_assessment_email',expect.objectContaining({_provider_id:null}))});
});
