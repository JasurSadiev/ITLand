import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { BellRing, CalendarX2, Clock3, Globe2, Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell, PageTitle } from "@/components/app-shell";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { ReminderPreferences } from "@/components/reminder-preferences";
import { TelegramSettings } from "@/components/telegram-settings";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/settings")({ head: () => ({ meta: [{ title: "Settings & Availability · ITLand" }, { name: "description", content: "Teacher working hours, availability exceptions, timezone, and notification preferences." }, { property: "og:title", content: "Settings & Availability · ITLand" }, { property: "og:description", content: "Control your teaching availability and family booking policy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: SettingsPage });

type Interval = { start: string; end: string };
const dayNames = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const defaults: Interval[][] = [[{start:"14:00",end:"20:00"}],[{start:"10:00",end:"13:00"},{start:"15:00",end:"19:00"}],[{start:"14:00",end:"20:00"}],[],[{start:"12:00",end:"18:00"}],[{start:"10:00",end:"15:00"}],[]];

function SettingsPage() {
  const { isDemo, session } = useWorkspace();
  const [hours, setHours] = useState(defaults);
  const [timezone, setTimezone] = useState("UTC");
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(isDemo);
  const [blocked, setBlocked] = useState<{ id: string; start_at: string; end_at: string; reason: string }[]>([]);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blockForm, setBlockForm] = useState({ start: "", end: "", reason: "Unavailable" });
  useEffect(() => {
    if (isDemo) { setHours(defaults); setLoaded(true); return; }
    setLoaded(false);
    void Promise.all([supabase.from("teacher_working_hours").select("*"), supabase.from("teacher_blocked_periods").select("id, start_at, end_at, reason").order("start_at")]).then(([working, periods]) => {
      if (working.error || periods.error) { toast.error(working.error?.message ?? periods.error?.message ?? "Could not load availability"); return; }
      const rows = working.data ?? [];
      setHours(dayNames.map((_, index) => {
        const intervals = rows.find((row) => row.weekday === index + 1)?.intervals;
        if (!Array.isArray(intervals)) return [];
        return intervals.flatMap((item) => typeof item === "object" && item !== null && !Array.isArray(item) && typeof item["start"] === "string" && typeof item["end"] === "string" ? [{ start: item["start"], end: item["end"] }] : []);
      }));
      setTimezone(rows[0]?.timezone ?? "UTC"); setBlocked(periods.data ?? []); setLoaded(true);
    });
  }, [isDemo, session?.user.id]);
  const addBlock = async () => {
    const start = new Date(blockForm.start), end = new Date(blockForm.end);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) { toast.error("Choose an end after the start"); return; }
    setSaving(true);
    try {
      const row = { start_at: start.toISOString(), end_at: end.toISOString(), reason: blockForm.reason.trim() || "Unavailable" };
      if (isDemo) setBlocked((current) => [...current, { ...row, id: crypto.randomUUID() }]);
      else { const { data, error } = await supabase.from("teacher_blocked_periods").insert(row).select("id, start_at, end_at, reason").single(); if (error) throw error; setBlocked((current) => [...current, data]); }
      setBlockOpen(false); toast.success("Unavailable period saved");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not block period"); } finally { setSaving(false); }
  };
  const removeBlock = async (id: string) => {
    if (!isDemo) { const { error } = await supabase.from("teacher_blocked_periods").delete().eq("id", id); if (error) { toast.error(error.message); return; } }
    setBlocked((current) => current.filter((item) => item.id !== id));
  };
  const update = (day: number, index: number, key: "start" | "end", value: string) => setHours((current) => current.map((intervals, d) => d === day ? intervals.map((interval, i) => i === index ? { ...interval, [key]: value } : interval) : intervals));
  const save = async () => {
    for (const intervals of hours) {
      const sorted = [...intervals].sort((a,b) => a.start.localeCompare(b.start));
      if (sorted.some((item, index) => !item.start || !item.end || item.end <= item.start || (index > 0 && (sorted[index - 1]?.end ?? "") > item.start))) { toast.error("Working intervals must end after they start and must not overlap"); return; }
    }
    setSaving(true);
    try {
      if (!isDemo) { const { error } = await supabase.from("teacher_working_hours").upsert(hours.map((intervals, index) => ({ weekday: index + 1, intervals, timezone }))); if (error) throw error; }
      toast.success("Working hours saved. Parent slots now use these times.");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save availability"); } finally { setSaving(false); }
  };
  return <AppShell title="Settings"><PageTitle title="Settings & availability" description="Set the rhythm of your teaching week and how families stay informed." action={<Button disabled={saving || !loaded} onClick={() => void save()}><Save className="size-4" />{saving ? "Saving…" : "Save changes"}</Button>} />
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.6fr)]"><section className="rounded-2xl border bg-card shadow-soft"><div className="border-b px-5 py-5 md:px-6"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground"><Clock3 className="size-5" /></span><div><h2 className="font-display text-lg font-bold">Working hours</h2><p className="mt-1 text-xs text-muted-foreground">Parents only see slots that fit these intervals and your existing calendar.</p></div></div></div><div className="divide-y">{hours.map((intervals, day) => <div key={dayNames[day]} className="p-5 md:px-6"><div className="flex items-center justify-between"><div className="flex items-center gap-3"><button onClick={() => setHours((current) => current.map((items, index) => index === day ? items.length ? [] : [{start:"09:00",end:"17:00"}] : items))} className={`relative h-5 w-9 rounded-full transition-colors ${intervals.length ? "bg-primary" : "bg-muted"}`} aria-label={`${intervals.length ? "Disable" : "Enable"} ${dayNames[day]}`}><span className={`absolute top-0.5 size-4 rounded-full bg-card transition-all ${intervals.length ? "left-[18px]" : "left-0.5"}`} /></button><h3 className="text-sm font-bold">{dayNames[day]}</h3></div>{intervals.length > 0 && <Button variant="ghost" size="sm" onClick={() => setHours((current) => current.map((items,index) => index === day ? [...items,{start:"12:00",end:"14:00"}] : items))}><Plus className="size-3.5" />Add interval</Button>}</div>{intervals.length === 0 ? <p className="ml-12 mt-2 text-xs text-muted-foreground">Day off</p> : <div className="ml-0 mt-4 space-y-2 sm:ml-12">{intervals.map((interval,index) => <div key={index} className="flex items-center gap-2"><Input type="time" value={interval.start} onChange={(event) => update(day,index,"start",event.target.value)} className="w-32" /><span className="text-xs text-muted-foreground">to</span><Input type="time" value={interval.end} onChange={(event) => update(day,index,"end",event.target.value)} className="w-32" /><button className="p-2 text-muted-foreground hover:text-destructive" onClick={() => setHours((current) => current.map((items,d) => d === day ? items.filter((_,i) => i !== index) : items))} aria-label="Remove interval"><Trash2 className="size-4" /></button></div>)}</div>}</div>)}</div></section>
      <div className="space-y-6"><TelegramSettings /><section className="rounded-2xl border bg-card p-5 shadow-soft"><div className="flex items-center gap-3"><Globe2 className="size-5 text-primary" /><h2 className="font-display text-base font-bold">Timezone</h2></div><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Recurring hours stay at the same local time across daylight-saving changes.</p><select value={timezone} onChange={(event) => setTimezone(event.target.value)} className="mt-4 h-10 w-full rounded-lg border bg-card px-3 text-sm"><option>UTC</option><option>Europe/London</option><option>Europe/Berlin</option><option>America/New_York</option></select></section><section className="rounded-2xl border bg-card p-5 shadow-soft"><div className="flex items-center gap-3"><ShieldCheck className="size-5 text-primary" /><h2 className="font-display text-base font-bold">Parent changes</h2></div><div className="mt-4 rounded-xl bg-accent p-4"><p className="text-sm font-bold text-accent-foreground">24-hour policy</p><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Parents can cancel or reschedule at least 24 hours before the original start. You can always override this.</p></div></section><section className="rounded-2xl border bg-card p-5 shadow-soft"><div className="flex items-center gap-3"><CalendarX2 className="size-5 text-primary" /><h2 className="font-display text-base font-bold">Time off & exceptions</h2></div><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Block holidays, breaks, or one-time changes without editing regular hours.</p><Button variant="outline" size="sm" className="mt-4" onClick={() => setBlockOpen(true)}><Plus className="size-3.5" />Add unavailable period</Button><div className="mt-4 space-y-3">{blocked.map((period) => <div key={period.id} className="flex items-center justify-between gap-2 border-t pt-3 text-xs"><div><p className="font-bold">{period.reason}</p><p className="mt-1 text-muted-foreground">{new Date(period.start_at).toLocaleString()} – {new Date(period.end_at).toLocaleString()}</p></div><Button variant="ghost" size="icon" aria-label={`Remove ${period.reason}`} onClick={() => void removeBlock(period.id)}><Trash2 className="size-4" /></Button></div>)}</div></section><section className="rounded-2xl border bg-card p-5 shadow-soft"><div className="flex items-center gap-3"><BellRing className="size-5 text-primary" /><h2 className="font-display text-base font-bold">Lesson reminders</h2></div><div className="mt-4"><ReminderPreferences /></div></section></div></div>
    <Dialog open={blockOpen} onOpenChange={setBlockOpen}><DialogContent><DialogHeader><DialogTitle>Add unavailable period</DialogTitle></DialogHeader><div className="space-y-4"><Label>Start<Input className="mt-2" type="datetime-local" value={blockForm.start} onChange={(event) => setBlockForm({ ...blockForm, start: event.target.value })} /></Label><Label>End<Input className="mt-2" type="datetime-local" value={blockForm.end} onChange={(event) => setBlockForm({ ...blockForm, end: event.target.value })} /></Label><Label>Reason<Input className="mt-2" value={blockForm.reason} onChange={(event) => setBlockForm({ ...blockForm, reason: event.target.value })} /></Label></div><DialogFooter><Button variant="outline" onClick={() => setBlockOpen(false)}>Cancel</Button><Button disabled={saving} onClick={() => void addBlock()}>Save unavailable period</Button></DialogFooter></DialogContent></Dialog>
  </AppShell>;
}
