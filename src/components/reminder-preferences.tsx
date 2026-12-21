import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useWorkspace } from '@/components/workspace';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
export const REMINDER_TIMINGS = [{ minutes: 1440, label: '24 hours before' }, { minutes: 60, label: '1 hour before' }, { minutes: 15, label: '15 minutes before' }];
export function ReminderPreferences() {
  const { session } = useWorkspace();
  const [timings, setTimings] = useState<number[]>([1440,60,15]);
  const [loaded, setLoaded] = useState(false), [saving, setSaving] = useState(false);
  useEffect(() => { let active = true; setLoaded(false); if (!session) return; void supabase.from('lesson_reminder_preferences').select('minutes_before').eq('user_id',session.user.id).maybeSingle().then(({ data,error }) => { if (!active) return; if (error) { toast.error('Could not load reminder settings'); return; } setTimings(data?.minutes_before ?? [1440,60,15]); setLoaded(true); }); return () => { active=false; }; }, [session?.user.id]);
  return <div className="space-y-3">{REMINDER_TIMINGS.map(t => <label key={t.minutes} className="flex items-center justify-between gap-3 text-xs font-medium"><span>{t.label}</span><Checkbox aria-label={t.label} disabled={!loaded || saving} checked={timings.includes(t.minutes)} onCheckedChange={checked => setTimings(current => checked ? [...current,t.minutes] : current.filter(v => v!==t.minutes))} /></label>)}<Button size="sm" variant="outline" disabled={!loaded || saving} onClick={async () => { if (!session) return; setSaving(true); const { error } = await supabase.from('lesson_reminder_preferences').upsert({ user_id:session.user.id,minutes_before:timings,updated_at:new Date().toISOString() }); setSaving(false); if (error) toast.error('Could not save reminders'); else toast.success('Reminder preferences saved'); }}>{saving ? 'Saving…' : 'Save reminders'}</Button></div>;
}
