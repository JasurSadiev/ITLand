import { CalendarDays, Clock3, Play, Sparkles } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { StatusBadge } from "@/components/status-badge";
import { StudentLessonCalendar } from "@/components/student-lesson-calendar";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/workspace";
import type { Lesson } from "@/lib/demo-data";
import { formatDate, formatTime } from "@/lib/format";
import { safeProjectLink } from "@/lib/school-records";

export function StudentSchedulePage() {
  const { students, session, lessons, courses } = useWorkspace();
  // Even when a teacher has access to every student, show only a profile linked to this account.
  const student = session ? students.find((item) => item.profile_id === session.user.id) : undefined;
  const now = Date.now();
  const ownLessons = student ? lessons.filter((lesson) => lesson.student_id === student.id) : [];
  const upcoming = ownLessons.filter((lesson) => lesson.status === "upcoming" && new Date(lesson.scheduled_end_at).getTime() >= now).sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at));
  const changes = ownLessons.filter((lesson) => (lesson.status === "cancelled" || lesson.status === "rescheduled") && new Date(lesson.scheduled_start_at).getTime() >= now).sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at));
  const courseName = (lesson: Lesson) => courses.find((course) => course.id === lesson.course_id)?.name ?? "Lesson";
  const lessonTime = (lesson: Lesson) => <>{formatDate(lesson.scheduled_start_at, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · {formatTime(lesson.scheduled_start_at)}–{formatTime(lesson.scheduled_end_at)}</>;
  const meeting = (lesson: Lesson) => {
    const link = lesson.meeting_link ? safeProjectLink(lesson.meeting_link) : null;
    return link ? <Button asChild size="sm"><a href={link} target="_blank" rel="noopener noreferrer"><Play className="size-4" />Join classroom</a></Button> : null;
  };
  const next = upcoming[0];

  return <FamilyShell variant="student" activePage="My schedule">
    <div><p className="text-xs font-semibold text-primary">STUDENT CABINET</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">My schedule</h1><p className="mt-2 text-sm text-muted-foreground">Everything you need to get ready for your lessons.</p></div>
    {!student ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><CalendarDays className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No student profile linked yet</h2><p className="mt-2 text-sm text-muted-foreground">Ask your teacher to connect your student account.</p></section> : <>
      <section className="mt-7 overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="flex items-center justify-between gap-4 border-b px-5 py-5 md:px-6"><div><h2 className="font-display text-lg font-bold">Your next lesson</h2><p className="mt-1 text-xs text-muted-foreground">Your next learning adventure is coming up.</p></div><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><Sparkles className="size-5" /></span></div>
        {next ? <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between md:p-6"><div className="flex min-w-0 items-start gap-4"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><CalendarDays className="size-5" /></span><div className="min-w-0"><h3 className="break-words font-display text-lg font-bold">{courseName(next)}</h3><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{lessonTime(next)}</p><div className="mt-3"><StatusBadge status="upcoming" /></div></div></div>{meeting(next)}</div> : <p className="p-10 text-center text-sm text-muted-foreground">No upcoming lessons yet. Your teacher will let you know when one is scheduled.</p>}
      </section>
      <section className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="flex flex-col gap-2 border-b px-5 py-5 sm:flex-row sm:items-center sm:justify-between md:px-6"><div><h2 className="font-display text-lg font-bold">More upcoming lessons</h2><p className="mt-1 text-xs text-muted-foreground">Your lessons after the next one.</p></div><span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"><Clock3 className="size-3.5" />Your device’s timezone</span></div><div className="divide-y">{upcoming.length > 1 ? upcoming.slice(1).map((lesson) => <article key={lesson.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center md:px-6"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><CalendarDays className="size-5" /></span><div className="min-w-0 flex-1"><h3 className="break-words text-sm font-bold">{courseName(lesson)}</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{lessonTime(lesson)}</p></div><StatusBadge status="upcoming" />{meeting(lesson)}</article>) : <p className="p-10 text-center text-sm text-muted-foreground">No more upcoming lessons scheduled.</p>}</div></section>
      {changes.length > 0 && <section className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="border-b px-5 py-5 md:px-6"><h2 className="font-display text-lg font-bold">Schedule changes</h2><p className="mt-1 text-xs text-muted-foreground">Future lessons that have been cancelled or rescheduled.</p></div><div className="divide-y">{changes.map((lesson) => <article key={lesson.id} className="flex flex-wrap items-center gap-4 p-5 md:px-6"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground"><CalendarDays className="size-5" /></span><div className="min-w-0 flex-1"><h3 className="break-words text-sm font-bold">{courseName(lesson)}</h3><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{lessonTime(lesson)}</p></div><StatusBadge status={lesson.status} changedBy={lesson.changed_by_role} /></article>)}</div></section>}
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Need to change a lesson? Please ask your parent or teacher for help.</p>
      <StudentLessonCalendar lessons={ownLessons} courses={courses} />
    </>}
  </FamilyShell>;
}
