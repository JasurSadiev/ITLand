import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schema = z.object({ id: z.string().uuid().nullable(), studentId: z.string().uuid(), timezone: z.string().min(1).max(100), interval: z.number().int().min(1).max(52), starts: date, ends: date.nullable(), effective: date, notes: z.string().max(3000), slots: z.array(z.object({ key: z.string().uuid().optional(), weekday: z.number().int().min(1).max(7), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), duration: z.number().int().min(15).max(480), courseId: z.string().uuid(), meeting: z.string().max(2000) })).min(1).max(21) });
export const saveRecurringSchedule = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(schema).handler(async ({ data, context }) => {
  const { data: id, error } = await context.supabase.rpc('save_recurring_schedule_input', { _input: data });
  if (error) throw new Error(error.message);
  return { id };
});
export const controlRecurringSchedule = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: z.string().uuid(), action: z.enum(['pause','resume','stop']) })).handler(async ({ data, context }) => {
  const { error } = await context.supabase.rpc('control_recurring_schedule_secure', { _id: data.id, _action: data.action });
  if (error) throw new Error(error.message);
  return { ok: true };
});
