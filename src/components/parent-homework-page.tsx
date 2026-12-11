import { useState } from "react";
import { BookOpenCheck, ChevronDown, ClipboardList, ExternalLink } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { useWorkspace } from "@/components/workspace";
import { formatDate } from "@/lib/format";
import { safeProjectLink } from "@/lib/school-records";

const statusLabels: Record<string, string> = { assigned: "Assigned", in_progress: "In progress", overdue: "Overdue", submitted: "Submitted", completed: "Completed" };
const statusStyles: Record<string, string> = { assigned: "bg-info text-info-foreground", in_progress: "bg-warning text-warning-foreground", overdue: "bg-warning text-warning-foreground", submitted: "bg-secondary text-secondary-foreground", completed: "bg-success text-success-foreground" };

export function ParentHomeworkPage() {
  const { students: accessibleStudents, parents, session, role, homework, submissions } = useWorkspace();
  const students = role === "parent" ? accessibleStudents.filter((student) => parents.some((parent) => parent.profile_id === session?.user.id && parent.children.some((child) => child.id === student.id))) : accessibleStudents;
  const [childId, setChildId] = useState("all");
  const visible = homework.flatMap((item) => {
    const student = students.find((child) => child.id === item.student_id);
    if (!student || (childId !== "all" && student.id !== childId)) return [];
    const submission = submissions.filter((row) => row.homework_id === item.id && row.student_id === student.id).sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))[0];
    return [{ item, student, submission }];
  }).sort((a, b) => (a.item.due_at ?? "9999").localeCompare(b.item.due_at ?? "9999"));
  const active = visible.filter(({item}) => item.status !== "submitted" && item.status !== "completed");
  const submitted = visible.filter(({item}) => item.status === "submitted" || item.status === "completed");
  const assignment = ({item, student, submission}: (typeof visible)[number]) => {
    const teacherLinks = item.external_links.flatMap((link) => { const safe = safeProjectLink(link); return safe ? [safe] : []; });
    const submissionLinks = (submission?.links ?? []).flatMap((link) => { const safe = safeProjectLink(link); return safe ? [safe] : []; });
    return <details key={item.id} className="group"><summary className="flex cursor-pointer list-none items-center gap-4 p-5 marker:content-none md:px-6"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><BookOpenCheck className="size-5" /></span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold">{item.title}</span><span className="mt-1 block text-xs font-semibold text-primary">{student.full_name}</span><span className="mt-1 block text-xs text-muted-foreground">{item.due_at ? `Due ${formatDate(item.due_at)}` : "No due date"}</span></span><span className={`hidden rounded-full px-2.5 py-1 text-[10px] font-bold sm:inline-flex ${statusStyles[item.status] ?? "bg-muted text-muted-foreground"}`}>{statusLabels[item.status] ?? item.status.replaceAll("_", " ")}</span><ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary><div className="space-y-5 border-t bg-secondary/20 p-5 md:px-6">
      <p className="text-xs font-semibold sm:hidden">Status: {statusLabels[item.status] ?? item.status.replaceAll("_", " ")}</p>
      {item.description && <div><h3 className="text-xs font-bold">Description</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{item.description}</p></div>}
      {item.instructions && <div><h3 className="text-xs font-bold">Instructions</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{item.instructions}</p></div>}
      {teacherLinks.length > 0 && <div><h3 className="text-xs font-bold">Resources</h3>{teacherLinks.map((link, index) => <a key={`${link}-${index}`} href={link} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-start gap-1.5 break-all text-sm text-primary underline"><ExternalLink className="mt-0.5 size-3.5 shrink-0" />{link}</a>)}</div>}
      <div><h3 className="text-xs font-bold">Latest submission</h3>{submission ? <><p className="mt-2 text-xs text-muted-foreground">Submitted {formatDate(submission.submitted_at)}</p>{submission.comments && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{submission.comments}</p>}{submissionLinks.map((link, index) => <a key={`${link}-${index}`} href={link} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-start gap-1.5 break-all text-sm text-primary underline"><ExternalLink className="mt-0.5 size-3.5 shrink-0" />{link}</a>)}</> : <p className="mt-2 text-sm text-muted-foreground">No submission yet.</p>}</div>
      {item.teacher_feedback && <div><h3 className="text-xs font-bold">Teacher feedback</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{item.teacher_feedback}</p></div>}
    </div></details>;
  };
  return <FamilyShell variant="parent" activePage="Homework">
    <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="text-xs font-semibold text-primary">FAMILY CABINET</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">Homework</h1><p className="mt-2 text-sm text-muted-foreground">Keep up with assignments, submissions and teacher feedback.</p></div>
      {students.length > 0 && <label className="relative flex min-w-64 items-center gap-3 rounded-2xl border bg-card p-3 shadow-soft"><span className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground"><ClipboardList className="size-4" /></span><span className="flex-1"><span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Viewing homework</span><select aria-label="Viewing homework" value={childId} onChange={(event) => setChildId(event.target.value)} className="w-full appearance-none bg-transparent pr-5 text-sm font-bold outline-none"><option value="all">All children</option>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></span><ChevronDown className="pointer-events-none absolute right-3 size-4 text-muted-foreground" /></label>}</div>
    {students.length === 0 ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><BookOpenCheck className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No linked children yet</h2><p className="mt-2 text-sm text-muted-foreground">Ask your teacher to connect a student to your account.</p></section> : visible.length === 0 ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><ClipboardList className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No homework yet</h2><p className="mt-2 text-sm text-muted-foreground">Assignments will appear here when your teacher shares them.</p></section> : <div className="mt-7 space-y-6">
      <section className="overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="flex items-center justify-between gap-3 border-b px-5 py-4 md:px-6"><div><h2 className="font-display text-base font-bold">To do</h2><p className="mt-1 text-xs text-muted-foreground">Assignments that haven’t been submitted or completed.</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">{active.length}</span></div>{active.length ? <div className="divide-y">{active.map(assignment)}</div> : <p className="p-6 text-sm text-muted-foreground">No homework to do right now.</p>}</section>
      <section className="overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="flex items-center justify-between gap-3 border-b px-5 py-4 md:px-6"><div><h2 className="font-display text-base font-bold">Submitted and completed</h2><p className="mt-1 text-xs text-muted-foreground">See submitted work and teacher feedback.</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">{submitted.length}</span></div>{submitted.length ? <div className="divide-y">{submitted.map(assignment)}</div> : <p className="p-6 text-sm text-muted-foreground">No submitted homework yet.</p>}</section>
    </div>}
  </FamilyShell>;
}
