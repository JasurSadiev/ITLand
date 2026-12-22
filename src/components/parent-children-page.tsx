import { FamilyPythonCertificates } from '@/components/python-beginner-certificates';
import { ArrowRight, CalendarDays, GraduationCap, UsersRound } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { initials } from "@/lib/demo-data";
import { formatDate, formatTime } from "@/lib/format";

export function ParentChildrenPage() {
  // For parents, these records are scoped by Supabase RLS to their linked children.
  const { students: accessibleStudents, parents, session, role, lessons, courses, balances, courseProgress } = useWorkspace();
  const students = role === "parent" ? accessibleStudents.filter((student) => parents.some((parent) => parent.profile_id === session?.user.id && parent.children.some((child) => child.id === student.id))) : accessibleStudents;
  return <FamilyShell variant="parent" activePage="My children">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-semibold text-primary">FAMILY CABINET</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">My children</h1><p className="mt-2 text-sm text-muted-foreground">See each learner’s progress and open their overview.</p></div>
      <span className="inline-flex w-fit items-center gap-2 rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground"><UsersRound className="size-4" />{students.length} {students.length === 1 ? "child" : "children"}</span>
    </div>
    {students.length === 0 ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><UsersRound className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No linked children yet</h2><p className="mt-2 text-sm text-muted-foreground">Ask your teacher to connect a student to your account.</p></section> :
      <div className="mt-7 grid gap-5 lg:grid-cols-2">{students.map((student) => {
        const next = lessons.filter((lesson) => lesson.student_id === student.id && lesson.status === "upcoming" && new Date(lesson.scheduled_start_at).getTime() >= Date.now()).sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at))[0];
        const course = courses.find((item) => item.id === next?.course_id);
        return <article key={student.id} className="overflow-hidden rounded-2xl border bg-card shadow-soft">
          <div className="flex items-start gap-4 border-b p-5 md:p-6"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent text-sm font-extrabold text-accent-foreground">{initials(student.full_name)}</span><div className="min-w-0 flex-1"><h2 className="break-words font-display text-lg font-bold">{student.full_name}</h2><p className="mt-1 text-xs text-muted-foreground">{student.active ? "Active learner" : "Inactive learner"}</p></div></div>
          <div className="grid grid-cols-2 gap-4 p-5 md:px-6"><div><p className="text-xs font-semibold text-muted-foreground">Course progress</p><p className="mt-2 font-display text-2xl font-bold">{courseProgress[student.id] ?? 0}%</p></div><div><p className="text-xs font-semibold text-muted-foreground">Lessons remaining</p><p className="mt-2 font-display text-2xl font-bold">{balances[student.id] ?? 0}</p></div></div>
          <div className="mx-5 rounded-xl bg-secondary/60 p-4 md:mx-6"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-card text-primary"><CalendarDays className="size-4" /></span><div><p className="text-xs font-bold">Next lesson</p>{next ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{course?.name ?? "Lesson"} · {formatDate(next.scheduled_start_at)} at {formatTime(next.scheduled_start_at)}</p> : <p className="mt-1 text-xs text-muted-foreground">No upcoming lesson scheduled.</p>}</div></div></div>
          <div className="flex items-center justify-between gap-3 p-5 md:p-6"><span className="flex items-center gap-2 text-xs text-muted-foreground"><GraduationCap className="size-4" />Learner overview</span><Button asChild variant="outline" size="sm"><a href={`/parent?child=${encodeURIComponent(student.id)}`}>View overview<ArrowRight className="size-4" /></a></Button></div>
        </article>;
      })}</div>}
    {role === "parent" && <FamilyPythonCertificates />}
  </FamilyShell>;
}
