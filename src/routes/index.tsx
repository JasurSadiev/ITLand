import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, CalendarDays, ChevronRight, CircleAlert, Clock3, FileText, GraduationCap, MoreHorizontal, Plus, TrendingUp, UsersRound } from "lucide-react";
import { AppShell, PageTitle, PortalLinks } from "@/components/app-shell";
import { useWorkspace } from "@/components/workspace";
import { StatusBadge } from "@/components/status-badge";
import { initials } from "@/lib/demo-data";
import { formatTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { reportCycles } from "@/lib/school-records";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Teacher Overview · ITLand" },
    { name: "description", content: "Today’s lessons, student progress, parent reports, and school activity at a glance." },
    { property: "og:title", content: "Teacher Overview · ITLand" },
    { property: "og:description", content: "Today’s lessons, student progress, parent reports, and school activity at a glance." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Dashboard,
});

function Dashboard() {
  const { students, courses, lessons, session, balances, reports, homework } = useWorkspace();
  const name = (session?.user.user_metadata?.["full_name"] as string | undefined)?.split(" ")[0] || "there";
  const active = students.filter((student) => student.active);
  const upcoming = lessons.filter((lesson) => lesson.status === "upcoming").sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at));
  const conducted = lessons.filter((lesson) => lesson.status === "conducted");
  const pending = lessons.filter((lesson) => lesson.status === "pending");
  const cancelled = lessons.filter((lesson) => lesson.status === "cancelled");
  const studentById = new Map(students.map((student) => [student.id, student]));
  const courseById = new Map(courses.map((course) => [course.id, course]));
  const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const month = new Date().toISOString().slice(0, 7);
  const due = students.flatMap((student) => reportCycles(lessons, student.id).filter((cycle) => cycle.lessons.length === 5 && !reports.some((report) => report.student_id === student.id && report.cycle_number === cycle.cycle && report.published_at)).map((cycle) => ({ student, ...cycle })));
  const lowBalances = active.filter((student) => (balances[student.id] ?? 0) <= 3);
  const waiting = homework.filter((item) => item.status === "submitted");
  const checkInStudent = due[0]?.student ?? active[0];
  const checkIn = checkInStudent ? reportCycles(lessons, checkInStudent.id).find((cycle) => !reports.some((report) => report.student_id === checkInStudent.id && report.cycle_number === cycle.cycle && report.published_at)) : undefined;
  const checkInCompleted = checkIn?.lessons.length ?? 0;
  const stats = [
    { label: "Active students", value: active.length, detail: `${active.filter((student) => student.enrollment_date.startsWith(month)).length} enrolled this month`, icon: GraduationCap, tone: "bg-accent text-accent-foreground" },
    { label: "Upcoming lessons", value: upcoming.length, detail: "Across your students", icon: CalendarDays, tone: "bg-info text-info-foreground" },
    { label: "Conducted this month", value: conducted.filter((lesson) => lesson.scheduled_start_at.startsWith(month)).length, detail: `${conducted.length} conducted in total`, icon: TrendingUp, tone: "bg-success text-success-foreground" },
    { label: "Needs attention", value: pending.length + due.length + lowBalances.length + waiting.length, detail: "Reports & balances", icon: CircleAlert, tone: "bg-warning text-warning-foreground" },
  ];
  const months = Array.from({ length: 6 }, (_, index) => { const date = new Date(); date.setDate(1); date.setMonth(date.getMonth() - 5 + index); return { key: date.toISOString().slice(0, 7), label: date.toLocaleDateString("en", { month: "short" }) }; });
  const counts = months.map((month) => conducted.filter((lesson) => lesson.scheduled_start_at.startsWith(month.key)).length);
  const monthBars = counts.map((count) => count / Math.max(1, ...counts) * 100);

  return <AppShell title="Overview" action={<PortalLinks />}>
    <PageTitle title={`Good morning, ${name}`} description={`${today} · Here’s what’s happening at ITLand.`} action={<Button asChild><Link to="/calendar"><Plus className="size-4" />Schedule lesson</Link></Button>} />
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="School summary">
      {stats.map((stat) => <article key={stat.label} className="rounded-2xl border bg-card p-5 shadow-soft"><div className="flex items-start justify-between"><span className={`grid size-10 place-items-center rounded-xl ${stat.tone}`}><stat.icon className="size-[18px]" /></span><button className="text-muted-foreground" aria-label={`${stat.label} options`}><MoreHorizontal className="size-4" /></button></div><p className="mt-5 font-display text-[30px] font-bold tracking-[-0.04em]">{stat.value}</p><p className="mt-1 text-xs font-semibold">{stat.label}</p><p className="mt-2 text-[11px] text-muted-foreground">{stat.detail}</p></article>)}
    </section>

    <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.85fr)]">
      <section className="rounded-2xl border bg-card shadow-soft">
        <div className="flex items-center justify-between border-b px-5 py-4 md:px-6"><div><h2 className="font-display text-base font-bold">Next on your schedule</h2><p className="mt-0.5 text-xs text-muted-foreground">Your upcoming one-to-one lessons</p></div><Link to="/calendar" className="flex items-center gap-1 text-xs font-bold text-primary">View calendar<ChevronRight className="size-3.5" /></Link></div>
        <div className="divide-y px-5 md:px-6">
          {upcoming.slice(0, 4).map((lesson) => {
            const student = studentById.get(lesson.student_id);
            const course = courseById.get(lesson.course_id);
            const day = new Intl.DateTimeFormat("en", { weekday: "short" }).format(new Date(lesson.scheduled_start_at));
            const date = new Intl.DateTimeFormat("en", { day: "2-digit" }).format(new Date(lesson.scheduled_start_at));
            return <div key={lesson.id} className="group flex items-center gap-3 py-4 md:gap-4"><div className="w-10 shrink-0 text-center"><p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{day}</p><p className="font-display text-xl font-bold">{date}</p></div><div className="h-10 w-px bg-border" /><span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-xs font-extrabold text-secondary-foreground">{initials(student?.full_name ?? "S")}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{student?.full_name ?? "Student"}</p><p className="mt-1 truncate text-xs text-muted-foreground">{course?.name ?? "Course"}</p></div><div className="hidden text-right sm:block"><p className="text-xs font-semibold">{formatTime(lesson.scheduled_start_at)}</p><p className="mt-1 text-[11px] text-muted-foreground">{Math.round((new Date(lesson.scheduled_end_at).getTime() - new Date(lesson.scheduled_start_at).getTime()) / 60000)} minutes</p></div><StatusBadge status={lesson.status} /><Button variant="ghost" size="icon" asChild className="hidden md:inline-flex"><Link to="/calendar" aria-label="Open lesson"><ChevronRight className="size-4" /></Link></Button></div>;
          })}
          {upcoming.length === 0 && <div className="py-14 text-center"><CalendarDays className="mx-auto size-7 text-muted-foreground" /><p className="mt-3 text-sm font-semibold">Your schedule is clear</p><p className="mt-1 text-xs text-muted-foreground">Schedule your next one-to-one lesson.</p></div>}
        </div>
      </section>

      <section className="rounded-2xl bg-forest p-5 text-forest-foreground shadow-soft md:p-6">
        <div className="flex items-start justify-between"><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-forest-foreground/50">Parent reporting</p><h2 className="mt-2 font-display text-lg font-bold">Five-lesson check-in</h2></div><span className="grid size-9 place-items-center rounded-xl bg-forest-foreground/10 text-lime"><FileText className="size-4" /></span></div>
        {checkInStudent ? <div className="mt-6 rounded-xl bg-forest-foreground/[0.07] p-4">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-lime text-xs font-extrabold text-lime-foreground">{initials(checkInStudent?.full_name ?? "S")}</span><div><p className="text-sm font-semibold">{checkInStudent?.full_name ?? "No active students"}</p><p className="mt-0.5 text-[11px] text-forest-foreground/50">Cycle {checkIn?.cycle ?? 1}</p></div></div>
          <div className="mt-5 flex gap-1.5">{[1,2,3,4,5].map((item) => <span key={item} className={`h-1.5 flex-1 rounded-full ${item <= checkInCompleted ? "bg-lime" : "bg-forest-foreground/15"}`} />)}</div>
          <p className="mt-3 text-xs text-forest-foreground/65"><span className="font-bold text-forest-foreground">{checkInCompleted} of 5 lessons</span> completed</p><p className="mt-1 text-[11px] text-forest-foreground/45">{checkInCompleted === 5 ? "Report ready to prepare" : `Report due after ${5 - checkInCompleted} more lessons`}</p>
        </div> : <p className="mt-6 text-sm text-forest-foreground/65">No active students yet.</p>}
        <Link to="/progress" className="mt-5 flex items-center justify-between rounded-xl border border-forest-foreground/10 px-4 py-3 text-xs font-semibold hover:bg-forest-foreground/[0.05]"><span>Open progress reports</span><ArrowRight className="size-4 text-lime" /></Link>
      </section>
    </div>

    <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.85fr)]">
      <section className="rounded-2xl border bg-card p-5 shadow-soft md:p-6">
        <div className="flex items-start justify-between"><div><h2 className="font-display text-base font-bold">Teaching activity</h2><p className="mt-1 text-xs text-muted-foreground">Conducted lessons over the last 6 months</p></div><span className="text-xs text-muted-foreground">Last 6 months</span></div>
        <div className="mt-7 flex h-40 items-end gap-3 md:gap-5">{monthBars.map((height, index) => <div key={index} className="flex h-full flex-1 flex-col justify-end gap-2"><div className="relative flex flex-1 items-end justify-center"><div className={`w-full max-w-10 rounded-t-md ${index === monthBars.length - 1 ? "bg-primary" : "bg-accent"}`} style={{ height: `${height}%` }} /></div><span className="text-center text-[10px] font-medium text-muted-foreground">{months[index]?.label} · {counts[index]}</span></div>)}</div>
      </section>
      <section className="rounded-2xl border bg-card p-5 shadow-soft md:p-6"><div className="flex items-center justify-between"><h2 className="font-display text-base font-bold">Today’s focus</h2><span className="rounded-full bg-warning px-2 py-1 text-[10px] font-bold text-warning-foreground">{due.length + lowBalances.length + waiting.length} items</span></div><div className="mt-5 space-y-4">
        <Link to="/progress" className="flex gap-3"><span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-warning text-warning-foreground"><FileText className="size-4" /></span><div><p className="text-xs font-bold">{due.length} parent reports to prepare</p><p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Five-lesson cycles are complete</p></div></Link>
        <Link to="/students" className="flex gap-3"><span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground"><UsersRound className="size-4" /></span><div><p className="text-xs font-bold">{lowBalances.length} low lesson balances</p><p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{lowBalances.map((student) => student.full_name.split(" ")[0]).slice(0, 3).join(", ") || "All balances are healthy"}</p></div></Link>
        <Link to="/homework" className="flex gap-3"><span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-info text-info-foreground"><BookOpen className="size-4" /></span><div><p className="text-xs font-bold">{waiting.length} homework submissions</p><p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{waiting.length ? "Student work is waiting for review" : "No submissions waiting"}</p></div></Link>
      </div></section>
    </div>
    <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-muted-foreground"><span className="flex items-center gap-1.5"><Clock3 className="size-3.5" />{pending.length} pending lessons</span><span>{cancelled.length} cancelled</span><span>{courses.filter((course) => course.active).length} active courses</span><span className="ml-auto">Times shown in your local timezone</span></div>
  </AppShell>;
}
