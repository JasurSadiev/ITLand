import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
const number = z.number().int().min(1).max(4);
export const getPythonTestGuide = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({number}))
 .handler(async ({data,context})=>{const result=await context.supabase.rpc('get_python_beginner_test_guide' as never,{_test_number:data.number} as never);if(result.error)throw new Error(result.error.message);return result.data as unknown as string|null;});
export const savePythonTestGuide = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(z.object({number,body:z.string().trim().min(1).max(200000)}))
 .handler(async ({data,context})=>{const result=await context.supabase.rpc('save_python_beginner_test_guide' as never,{_test_number:data.number,_body:data.body} as never);if(result.error)throw new Error(result.error.message);});
