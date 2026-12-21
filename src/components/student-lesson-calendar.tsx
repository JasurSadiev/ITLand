import { useEffect, useState } from "react";
import { format } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import { ChevronLeft, ChevronRight, Clock3, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/status-badge";
import { calendarDate, calendarDays, localDate, moveCalendar } from "@/lib/calendar-dates";
import type { Course, Lesson } from "@/lib/demo-data";
import { effectiveLessonStatus } from "@/lib/scheduling";
import { safeProjectLink } from "@/lib/school-records";

export function StudentLessonCalendar({ lessons, courses }: { lessons: Lesson[]; courses: Course[] }) {
  const [view, setView] = useState<"Week" | "Month">("Week");
  const [timezone, setTimezone] = useState("UTC");
  const [date, setDate] = useState(() => calendarDate(new Date(), "UTC"));
  const [selected, setSelected] = useState<Lesson | null>(null);
  useEffect(() => {
    const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    setTimezone(deviceTimezone);
    setDate(calendarDate(new Date(), deviceTimezone));
  }, []);
  const today = calendarDate(new Date(), timezone);
  const days = calendarDays(date, view);
  const label = view === "Month" ? format(localDate(date), "MMMM yyyy") : `${format(localDate(days[0]!), "d MMM")} – ${format(localDate(days[6]!), "d MMM yyyy")}`;
  const courseName = (lesson: Lesson) => courses.find((course) => course.id === lesson.course_id)?.name ?? "Lesson";
  const rows = [...lessons].sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at));
  const selectedStatus = selected ? effectiveLessonStatus(selected.status, selected.scheduled_end_at) : null;
  const meetingLink = selected?.meeting_link && selectedStatus === "upcoming" ? safeProjectLink(selected.meeting_link) : null;

  return <section className="mt-6 rounded-2xl border bg-card p-5 shadow-soft md:p-6" aria-labelledby="student-calendar-title">
    <div><h2 id="student-calendar-title" className="font-display text-lg font-bold">Lesson calendar</h2><p className="mt-1 text-xs text-muted-foreground">Explore your lessons by week or month · {timezone}</p></div>
    <div className="my-5 flex flex-wrap items-center justify-between gap-3"><div className="flex gap-1 rounded-lg border bg-card p-1" aria-label="Calendar view">{(["Week", "Month"] as const).map((option) => <Button key={option} size="sm" variant={view === option ? "default" : "ghost"} aria-pressed={view === option} onClick={() => setView(option)}>{option}</Button>)}</div><div className="flex flex-wrap items-center gap-2"><Button variant="outline" size="sm" onClick={() => setDate(today)}>Today</Button><Button variant="outline" size="icon" aria-label={`Previous ${view.toLowerCase()}`} onClick={() => setDate((current) => moveCalendar(current, view, -1))}><ChevronLeft /></Button><span aria-live="polite" className="min-w-36 text-center text-xs font-bold">{label}</span><Button variant="outline" size="icon" aria-label={`Next ${view.toLowerCase()}`} onClick={() => setDate((current) => moveCalendar(current, view, 1))}><ChevronRight /></Button></div></div>
    <div aria-label={`${view} calendar`} className="overflow-x-auto rounded-lg border"><div className={`grid grid-cols-7 ${view === "Week" ? "min-w-[840px]" : "min-w-[700px]"}`}>
      {view === "Month" && ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div key={day} className="border-b border-r bg-muted/40 px-2 py-2 text-center text-xs font-semibold text-muted-foreground">{day}</div>)}
      {days.map((day) => <div key={day} className={`border-b border-r p-2 ${view === "Month" ? "min-h-32" : "min-h-[260px]"} ${day === today ? "bg-accent/30" : ""} ${view === "Month" && !day.startsWith(date.slice(0, 7)) ? "opacity-60" : ""}`}><div className="mb-2 py-2 text-center text-xs font-semibold">{format(localDate(day), view === "Week" ? "EEE d" : "d")}</div><div className="space-y-2">{rows.filter((lesson) => calendarDate(lesson.scheduled_start_at, timezone) === day).map((lesson) => {
        const status = effectiveLessonStatus(lesson.status, lesson.scheduled_end_at);
        const statusClass = status === "conducted" ? "border-l-success-foreground" : status === "cancelled" ? "border-l-muted-foreground" : status === "rescheduled" ? "border-l-warning-foreground" : "border-l-info-foreground";
        return <button key={lesson.id} type="button" aria-label={`${courseName(lesson)}, ${format(localDate(day), "d MMMM yyyy")}, ${formatInTimeZone(lesson.scheduled_start_at, timezone, "HH:mm")}, ${status}`} onClick={() => setSelected(lesson)} className={`w-full rounded-md border-l-4 bg-background p-2 text-left shadow-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary ${statusClass}`}><span className="flex items-center gap-1 text-[10px] font-bold"><Clock3 className="size-3" />{formatInTimeZone(lesson.scheduled_start_at, timezone, "HH:mm")}</span><span className="mt-1 block break-words text-xs font-bold">{courseName(lesson)}</span><span className="mt-1 block text-[10px] capitalize text-muted-foreground">{status}</span></button>;
      })}</div></div>)}
    </div></div>
    <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null); }}><DialogContent><DialogHeader><DialogTitle>{selected ? courseName(selected) : "Lesson"}</DialogTitle><DialogDescription>{selected && <>{formatInTimeZone(selected.scheduled_start_at, timezone, "EEEE, d MMMM yyyy · HH:mm")}–{formatInTimeZone(selected.scheduled_end_at, timezone, "HH:mm")} · {timezone}</>}</DialogDescription></DialogHeader>{selected && selectedStatus && <><div><StatusBadge status={selectedStatus} changedBy={selected.changed_by_role} /></div>{meetingLink && <Button asChild><a href={meetingLink} target="_blank" rel="noopener noreferrer"><Play className="size-4" />Join classroom</a></Button>}</>}</DialogContent></Dialog>
  </section>;
}
