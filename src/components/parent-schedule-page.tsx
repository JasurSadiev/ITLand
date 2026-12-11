import { useState } from "react";
import { CalendarDays, CalendarX2, ChevronDown, Clock3, LockKeyhole, RotateCcw } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { LessonChangeDialogs } from "@/components/lesson-actions";
import { StatusBadge } from "@/components/status-badge";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import type { Lesson } from "@/lib/demo-data";
import { formatDate, formatTime } from "@/lib/format";
import { canParentChangeLesson, effectiveLessonStatus } from "@/lib/scheduling";

export function ParentSchedulePage() {
  const { students: accessibleStudents, parents, session, role, lessons, courses } = useWorkspace();
  const students = role === "parent" ? accessibleStudents.filter((student) => parents.some((parent) => parent.profile_id === session?.user.id && parent.children.some((child) => child.id === student.id))) : accessibleStudents;
  const [childId, setChildId] = useState("all");
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [mode, setMode] = useState<"cancel" | "reschedule">("reschedule");
  const [dialogOpen, setDialogOpen] = useState(false);
  const now = new Date();
  const visible = lessons.filter((lesson) => students.some((student) => student.id === lesson.student_id) && (childId === "all" || lesson.student_id === childId));
  const isUpcoming = (lesson: Lesson) => lesson.status === "upcoming" && new Date(lesson.scheduled_start_at).getTime() >= now.getTime();
  const upcoming = visible.filter(isUpcoming).sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at));
  const history = visible.filter((lesson) => !isUpcoming(lesson)).sort((a, b) => b.scheduled_start_at.localeCompare(a.scheduled_start_at));
  const openChange = (lesson: Lesson, nextMode: "cancel" | "reschedule") => { setSelectedLesson(lesson); setMode(nextMode); setDialogOpen(true); };
  const lessonRow = (lesson: Lesson, manage: boolean) => {
    const student = students.find((item) => item.id === lesson.student_id);
    const course = courses.find((item) => item.id === lesson.course_id);
    const allowed = canParentChangeLesson(lesson.scheduled_start_at, now);
    const status = effectiveLessonStatus(lesson.status, lesson.scheduled_end_at, now);
    return <article key={lesson.id} className="p-5 md:px-6"><div className="flex flex-col gap-4 lg:flex-row lg:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-4"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><CalendarDays className="size-5" /></span><div className="min-w-0"><h3 className="break-words text-sm font-bold">{course?.name ?? "Lesson"}</h3><p className="mt-1 text-xs font-semibold text-primary">{student?.full_name ?? "Student"}</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{formatDate(lesson.scheduled_start_at, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {formatTime(lesson.scheduled_start_at)}–{formatTime(lesson.scheduled_end_at)}</p></div></div>
      <StatusBadge status={status} changedBy={lesson.changed_by_role} />
      {manage && role === "parent" && <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" disabled={!allowed} onClick={() => openChange(lesson, "reschedule")}><RotateCcw className="size-3.5" />Reschedule</Button><Button variant="outline" size="sm" disabled={!allowed} onClick={() => openChange(lesson, "cancel")}><CalendarX2 className="size-3.5" />Cancel</Button></div>}
    </div>{manage && role === "parent" && !allowed && <p className="mt-4 flex items-start gap-2 rounded-xl bg-warning px-3 py-2.5 text-xs text-warning-foreground"><LockKeyhole className="mt-0.5 size-3.5 shrink-0" />Changes must be made by your teacher because the lesson starts in less than 24 hours.</p>}</article>;
  };
  return <FamilyShell variant="parent" activePage="Schedule">
    <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="text-xs font-semibold text-primary">FAMILY CABINET</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">Schedule</h1><p className="mt-2 text-sm text-muted-foreground">Keep track of your children’s lessons, all in one place.</p></div>
      {students.length > 0 && <label className="relative flex min-w-64 items-center gap-3 rounded-2xl border bg-card p-3 shadow-soft"><span className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground"><CalendarDays className="size-4" /></span><span className="flex-1"><span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Viewing schedule</span><select aria-label="Viewing schedule" value={childId} onChange={(event) => setChildId(event.target.value)} className="w-full appearance-none bg-transparent pr-5 text-sm font-bold outline-none"><option value="all">All children</option>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></span><ChevronDown className="pointer-events-none absolute right-3 size-4 text-muted-foreground" /></label>}</div>
    {students.length === 0 ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><CalendarDays className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No linked children yet</h2><p className="mt-2 text-sm text-muted-foreground">Ask your teacher to connect a student to your account.</p></section> : <>
      <section className="mt-7 overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="flex flex-col gap-2 border-b px-5 py-5 sm:flex-row sm:items-center sm:justify-between md:px-6"><div><h2 className="font-display text-lg font-bold">Upcoming lessons</h2><p className="mt-1 text-xs text-muted-foreground">Reschedule or cancel at least 24 hours before the lesson.</p></div><span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"><Clock3 className="size-3.5" />Your device’s timezone</span></div><div className="divide-y">{upcoming.length ? upcoming.map((lesson) => lessonRow(lesson, true)) : <p className="p-10 text-center text-sm text-muted-foreground">No upcoming lessons for this selection.</p>}</div></section>
      <section className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="border-b px-5 py-5 md:px-6"><h2 className="font-display text-lg font-bold">Previous and cancelled lessons</h2><p className="mt-1 text-xs text-muted-foreground">Your family’s lesson history.</p></div><div className="divide-y">{history.length ? history.map((lesson) => lessonRow(lesson, false)) : <p className="p-10 text-center text-sm text-muted-foreground">No previous or cancelled lessons for this selection.</p>}</div></section>
    </>}
    <LessonChangeDialogs lesson={selectedLesson} mode={mode} open={dialogOpen} onOpenChange={setDialogOpen} />
  </FamilyShell>;
}
