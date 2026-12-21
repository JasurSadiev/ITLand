import { useState } from "react";
import { FamilyAssessments } from "@/components/course-assessments";
import { BookOpen, ChevronDown, FileText, Sparkles } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { ReportDownload } from "@/components/report-download";
import { useWorkspace } from "@/components/workspace";
import { formatDate } from "@/lib/format";

export function ParentProgressReportsPage() {
  const { students: accessibleStudents, parents, session, role, reports, courses } = useWorkspace();
  const students = role === "parent" ? accessibleStudents.filter((student) => parents.some((parent) => parent.profile_id === session?.user.id && parent.children.some((child) => child.id === student.id))) : accessibleStudents;
  const [childId, setChildId] = useState("all");
  const visible = reports.flatMap((report) => {
    if (!report.published_at) return [];
    const student = students.find((item) => item.id === report.student_id);
    if (!student || (childId !== "all" && student.id !== childId)) return [];
    return [{ report, student }];
  }).sort((a, b) => (b.report.published_at ?? "").localeCompare(a.report.published_at ?? ""));

  return <FamilyShell variant="parent" activePage="Progress reports">
    <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="text-xs font-semibold text-primary">FAMILY CABINET</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">Progress reports</h1><p className="mt-2 text-sm text-muted-foreground">Follow your children’s learning journey and celebrate their progress.</p></div>
      {students.length > 0 && <label className="relative flex min-w-64 items-center gap-3 rounded-2xl border bg-card p-3 shadow-soft"><span className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground"><FileText className="size-4" /></span><span className="flex-1"><span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Viewing reports</span><select aria-label="Viewing reports" value={childId} onChange={(event) => setChildId(event.target.value)} className="w-full appearance-none bg-transparent pr-5 text-sm font-bold outline-none"><option value="all">All children</option>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></span><ChevronDown className="pointer-events-none absolute right-3 size-4 text-muted-foreground" /></label>}</div>
    {students.length === 0 ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><FileText className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No linked children yet</h2><p className="mt-2 text-sm text-muted-foreground">Ask your teacher to connect a student to your account.</p></section> : <section className="mt-7 overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="flex items-center justify-between gap-3 border-b px-5 py-4 md:px-6"><div><h2 className="font-display text-base font-bold">Published progress reports</h2><p className="mt-1 text-xs text-muted-foreground">Teacher updates on your children’s learning and next steps.</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">{visible.length} {visible.length === 1 ? "report" : "reports"}</span></div>
      {visible.length === 0 ? <div className="p-12 text-center"><BookOpen className="mx-auto size-8 text-muted-foreground" /><h3 className="mt-4 text-sm font-bold">No published progress reports yet</h3><p className="mt-2 text-xs text-muted-foreground">Reports will appear here when your teacher shares them.</p></div> : <div className="divide-y">{visible.map(({ report, student }) => {
        const courseNames = courses.filter((course) => report.course_ids.includes(course.id)).map((course) => course.name);
        const period = report.period_start && report.period_end ? `${formatDate(report.period_start)} – ${formatDate(report.period_end)}` : report.period_start ? `From ${formatDate(report.period_start)}` : report.period_end ? `Through ${formatDate(report.period_end)}` : null;
        const sections = [{ label: "Strengths", value: report.strengths }, { label: "Areas for improvement", value: report.areas_for_improvement }, { label: "Teacher recommendations", value: report.recommendations }, { label: "Next learning objectives", value: report.next_objectives }, { label: "Teacher’s comments", value: report.comments }];
        const lists = [{ label: "Topics covered", values: report.topics_covered }, { label: "Skills acquired", values: report.skills_acquired }, { label: "Projects completed", values: report.projects_completed }];
        return <details key={report.id} className="group"><summary className="flex cursor-pointer list-none items-center gap-4 p-5 marker:content-none md:px-6"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><FileText className="size-5" /></span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold">Progress report · Cycle {report.cycle_number}</span><span className="mt-1 block text-xs font-semibold text-primary">{student.full_name}</span><span className="mt-1 block text-xs text-muted-foreground">{report.conducted_lessons} {report.conducted_lessons === 1 ? "lesson" : "lessons"}{period ? ` · ${period}` : ""}</span></span><span className="hidden text-xs font-semibold text-muted-foreground sm:block">View report</span><ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary><div className="space-y-5 border-t bg-secondary/20 p-5 md:px-6">
          {courseNames.length > 0 && <div><h3 className="text-xs font-bold">Courses</h3><p className="mt-2 text-sm text-muted-foreground">{courseNames.join(", ")}</p></div>}
          {lists.map(({label, values}) => values.length > 0 && <div key={label}><h3 className="flex items-center gap-1.5 text-xs font-bold">{label === "Skills acquired" && <Sparkles className="size-3.5 text-primary" />}{label}</h3><div className="mt-2 flex flex-wrap gap-2">{values.map((value, index) => <span key={`${value}-${index}`} className="rounded-full bg-accent px-3 py-1 text-xs text-accent-foreground">{value}</span>)}</div></div>)}
          {sections.map(({label, value}) => value && <div key={label}><h3 className="text-xs font-bold">{label}</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{value}</p></div>)}
          {!courseNames.length && !lists.some((item) => item.values.length) && !sections.some((item) => item.value) && <p className="text-sm text-muted-foreground">No additional details were shared for this report.</p>}
          <ReportDownload report={report} />
        </div></details>;
      })}</div>}</section>}
    {students.length > 0 && <FamilyAssessments variant="parent" />}
  </FamilyShell>;
}
