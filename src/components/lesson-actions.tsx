import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CalendarClock, Check, Clock3, LockKeyhole, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/components/workspace";
import { cancelLesson, getAvailableSlots, rescheduleLesson } from "@/lib/lesson.functions";
import { canParentChangeLesson, lessonsOverlap } from "@/lib/scheduling";
import type { Lesson } from "@/lib/demo-data";

type Slot = { startAt: string; endAt: string };
const fmt = (value: string) => new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));

function demoSlots(lesson: Lesson, lessons: Lesson[]): Slot[] {
  const duration = new Date(lesson.scheduled_end_at).getTime() - new Date(lesson.scheduled_start_at).getTime();
  const slots: Slot[] = [];
  for (let day = 2; day <= 10 && slots.length < 8; day++) {
    for (const hour of [10, 12, 14, 16, 18]) {
      const start = new Date();
      start.setUTCDate(start.getUTCDate() + day);
      start.setUTCHours(hour, 0, 0, 0);
      if (start.getUTCDay() === 0 || start.getUTCDay() === 4) continue;
      const end = new Date(start.getTime() + duration);
      if (lessons.some((other) => other.id !== lesson.id && other.status === "upcoming" && lessonsOverlap({ startAt: start, endAt: end }, { startAt: other.scheduled_start_at, endAt: other.scheduled_end_at }))) continue;
      slots.push({ startAt: start.toISOString(), endAt: end.toISOString() });
      if (slots.length >= 8) break;
    }
  }
  return slots;
}

export function LessonChangeDialogs({ lesson, mode, open, onOpenChange, allowOverride = false }: { lesson: Lesson | null; mode: "cancel" | "reschedule"; open: boolean; onOpenChange: (open: boolean) => void; allowOverride?: boolean }) {
  const { isDemo, lessons, setLessons, refresh } = useWorkspace();
  const cancelFn = useServerFn(cancelLesson);
  const rescheduleFn = useServerFn(rescheduleLesson);
  const slotsFn = useServerFn(getAvailableSlots);
  const [note, setNote] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const allowed = lesson ? allowOverride || canParentChangeLesson(lesson.scheduled_start_at) : false;

  useEffect(() => {
    if (!open || !lesson) return;
    setSuccess(false);
    setNote("");
    setSelected(null);
    if (mode !== "reschedule") return;
    setLoading(true);
    if (isDemo) {
      setSlots(demoSlots(lesson, lessons));
      setLoading(false);
    } else {
      void slotsFn({ data: { lessonId: lesson.id, days: 14 } }).then(setSlots).catch((error: Error) => toast.error(error.message)).finally(() => setLoading(false));
    }
  }, [open, lesson?.id, mode, isDemo]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedSlot = useMemo(() => slots.find((slot) => slot.startAt === selected), [slots, selected]);
  if (!lesson) return null;

  const confirm = async () => {
    setLoading(true);
    try {
      if (mode === "cancel") {
        if (!isDemo) await cancelFn({ data: { lessonId: lesson.id, note: note || undefined } });
        setLessons((current) => current.map((item) => item.id === lesson.id ? { ...item, status: "cancelled" as const, changed_by_role: allowOverride ? "admin" as const : "parent" as const, notes: note } : item));
      } else {
        if (!selectedSlot) return;
        if (!isDemo) await rescheduleFn({ data: { lessonId: lesson.id, newStartAt: selectedSlot.startAt, note: note || undefined } });
        const replacement: Lesson = { ...lesson, id: isDemo ? `${lesson.id}-replacement` : crypto.randomUUID(), scheduled_start_at: selectedSlot.startAt, scheduled_end_at: selectedSlot.endAt, status: "upcoming", changed_by_role: allowOverride ? "admin" : "parent" };
        setLessons((current) => [...current.map((item) => item.id === lesson.id ? { ...item, status: "rescheduled" as const, changed_by_role: allowOverride ? "admin" as const : "parent" as const } : item), replacement]);
      }
      if (!isDemo) await refresh();
      setSuccess(true);
      toast.success(mode === "cancel" ? "Lesson cancelled and history updated" : "Lesson rescheduled and teacher notified");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The lesson could not be changed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {!success ? <>
          <DialogHeader>
            <span className="mb-2 grid size-10 place-items-center rounded-xl bg-secondary text-secondary-foreground">{mode === "cancel" ? <XCircle className="size-5" /> : <CalendarClock className="size-5" />}</span>
            <DialogTitle>{mode === "cancel" ? "Cancel this lesson?" : "Choose a new lesson time"}</DialogTitle>
            <DialogDescription>{fmt(lesson.scheduled_start_at)} · {Math.round((new Date(lesson.scheduled_end_at).getTime() - new Date(lesson.scheduled_start_at).getTime()) / 60000)} minutes</DialogDescription>
          </DialogHeader>
          {!allowed && <div className="flex gap-3 rounded-xl bg-warning p-4 text-sm text-warning-foreground"><LockKeyhole className="mt-0.5 size-4 shrink-0" /><p>Changes must be made by your teacher because the lesson starts in less than 24 hours.</p></div>}
          {mode === "reschedule" && allowed && <div>
            <div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold">Available times</p><span className="text-xs text-muted-foreground">Same duration · your timezone</span></div>
            {loading ? <div className="grid gap-2 sm:grid-cols-2">{[1,2,3,4].map((item) => <div key={item} className="h-16 animate-pulse rounded-xl bg-muted" />)}</div> : <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">{slots.map((slot) => <button key={slot.startAt} onClick={() => setSelected(slot.startAt)} className={`rounded-xl border p-3 text-left transition-colors ${selected === slot.startAt ? "border-primary bg-accent" : "bg-card hover:border-ring"}`}><span className="block text-xs font-semibold">{fmt(slot.startAt)}</span><span className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground"><Clock3 className="size-3" />{new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit" }).format(new Date(slot.endAt))} finish</span></button>)}{slots.length === 0 && <p className="col-span-2 rounded-xl bg-muted p-5 text-center text-sm text-muted-foreground">No available slots in the next 14 days.</p>}</div>}
          </div>}
          {allowed && <label className="block"><span className="mb-2 block text-sm font-semibold">Note {mode === "cancel" ? "for your teacher" : "(optional)"}</span><Textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} placeholder={mode === "cancel" ? "Share a reason if you’d like…" : "Anything your teacher should know…"} rows={3} /></label>}
          <div className="rounded-xl bg-muted px-4 py-3 text-xs leading-relaxed text-muted-foreground">The original lesson and this change stay in lesson history. {mode === "cancel" ? "Cancelled lessons do not use package balance." : "Availability will be checked again before booking."}</div>
          <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Keep lesson</Button><Button variant={mode === "cancel" ? "destructive" : "default"} disabled={!allowed || loading || (mode === "reschedule" && !selectedSlot)} onClick={() => void confirm()}>{loading ? "Please wait…" : mode === "cancel" ? "Confirm cancellation" : "Confirm new time"}</Button></DialogFooter>
        </> : <div className="py-5 text-center"><span className="mx-auto grid size-14 place-items-center rounded-full bg-success text-success-foreground"><Check className="size-7" /></span><DialogTitle className="mt-5 text-xl">Lesson {mode === "cancel" ? "cancelled" : "rescheduled"}</DialogTitle><DialogDescription className="mx-auto mt-2 max-w-sm">The lesson history is up to date{isDemo ? " in this preview." : " and your teacher has been notified."}</DialogDescription>{mode === "reschedule" && selectedSlot && <p className="mt-5 rounded-xl bg-accent p-4 text-sm font-semibold text-accent-foreground">{fmt(selectedSlot.startAt)}</p>}<Button className="mt-6" onClick={() => onOpenChange(false)}>Done</Button></div>}
      </DialogContent>
    </Dialog>
  );
}
