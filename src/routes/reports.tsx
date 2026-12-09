import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Clock3, FileText, Plus } from "lucide-react";
import { AppShell, PageTitle } from "@/components/app-shell";
import { useWorkspace } from "@/components/workspace";
import { initials } from "@/lib/demo-data";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reports")({ head: () => ({ meta: [{ title: "Lesson Reports · ITLand" }, { name: "description", content: "Draft, publish, and revisit individual lesson reports and assigned homework." }, { property: "og:title", content: "Lesson Reports · ITLand" }, { property: "og:description", content: "A clear record of every lesson and learning milestone." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: ReportsPage });

function ReportsPage() {
  const { lessons, students, courses, lessonReports } = useWorkspace();
  const month = new Date().toISOString().slice(0, 7);
  const publishedThisMonth = lessonReports.filter((report) => report.published_at?.startsWith(month)).length;
  const drafts = lessonReports.filter((report) => !report.published_at).length;
  const pending = lessons.filter((lesson) => lesson.status === "pending").length;
  return <AppShell title="Lesson reports"><PageTitle title="Lesson reports" description="A thoughtful record of what happened in every lesson." action={<Button asChild><Link to="/calendar"><Plus className="size-4" />Complete a lesson</Link></Button>} />
    <section className="grid gap-4 sm:grid-cols-3">{[
      { label: "Published this month", value: publishedThisMonth, icon: CheckCircle2, tone: "bg-success text-success-foreground" },
      { label: "Drafts waiting", value: drafts, icon: Clock3, tone: "bg-warning text-warning-foreground" },
      { label: "Pending lessons", value: pending, icon: FileText, tone: "bg-info text-info-foreground" },
    ].map(({ label, value, icon: Icon, tone }) => <div key={label} className="rounded-2xl border bg-card p-5"><span className={`grid size-9 place-items-center rounded-xl ${tone}`}><Icon className="size-4" /></span><p className="mt-4 font-display text-2xl font-bold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{label}</p></div>)}</section>
    <section className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="border-b px-5 py-4"><h2 className="font-display text-base font-bold">Recent lesson reports</h2></div><div className="divide-y">{lessonReports.map((report) => {
      const lesson = lessons.find((item) => item.id === report.lesson_id);
      const student = students.find((item) => item.id === lesson?.student_id);
      const course = courses.find((item) => item.id === lesson?.course_id);
      return <article key={report.id} className="flex flex-wrap items-center gap-4 px-5 py-4 md:px-6"><span className="grid size-10 place-items-center rounded-full bg-secondary text-xs font-extrabold text-secondary-foreground">{initials(student?.full_name ?? "Student")}</span><div className="min-w-44 flex-1"><p className="text-sm font-bold">{student?.full_name ?? "Student"}</p><p className="mt-1 text-xs text-muted-foreground">{course?.name ?? "Course"}{lesson && ` · ${formatDate(lesson.scheduled_start_at)}`}</p>{report.topics_covered.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{report.topics_covered.join(", ")}</p>}</div><span className="text-xs font-semibold">{report.published_at ? "Published" : "Draft"}</span><Button variant="outline" size="sm" asChild><Link to="/calendar">Open calendar<ArrowRight className="size-3.5" /></Link></Button></article>;
    })}{lessonReports.length === 0 && <div className="p-14 text-center"><FileText className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 text-sm font-semibold">No lesson reports yet</p><p className="mt-1 text-xs text-muted-foreground">Complete a lesson from the calendar to create one.</p></div>}</div></section>
  </AppShell>;
}
