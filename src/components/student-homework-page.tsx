import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BookOpenCheck, ChevronDown, ClipboardList, ExternalLink } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/components/workspace";
import { formatDate } from "@/lib/format";
import { submitHomework } from "@/lib/learning.functions";
import { safeProjectLink } from "@/lib/school-records";
import type { Database } from "@/integrations/supabase/types";

type Homework = Database["public"]["Tables"]["homework"]["Row"];
type Submission = Database["public"]["Tables"]["homework_submissions"]["Row"];
type Attempt = { homeworkId: string; submissionId: string; comments: string; links: string[] };
const statusLabels: Record<string, string> = { assigned: "Assigned", in_progress: "In progress", overdue: "Overdue", submitted: "Submitted", completed: "Completed" };
const statusStyles: Record<string, string> = { assigned: "bg-info text-info-foreground", in_progress: "bg-warning text-warning-foreground", overdue: "bg-warning text-warning-foreground", submitted: "bg-secondary text-secondary-foreground", completed: "bg-success text-success-foreground" };

function SubmissionForm({ item, refresh }: { item: Homework; refresh: () => Promise<void> }) {
  const send = useServerFn(submitHomework);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState("");
  const [link, setLink] = useState("");
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const submit = async () => {
    if (inFlight.current || confirmed) return;
    const trimmed = comments.trim();
    const project = link.trim();
    if (!attempt && !trimmed && !project) { setError("Add your work or a project link before submitting."); return; }
    if (!attempt && project && !safeProjectLink(project)) { setError("Enter a full http or https project link."); return; }
    const request = attempt ?? { homeworkId: item.id, submissionId: crypto.randomUUID(), comments: trimmed, links: project ? [project] : [] };
    setAttempt(request); setError(""); setBusy(true); inFlight.current = true;
    try {
      await send({ data: request });
      setConfirmed(true);
      try { await refresh(); } catch { setError("Your work was submitted, but the page could not refresh. Reload to see the latest status."); }
    } catch (failure) {
      setError(`${failure instanceof Error ? failure.message : "Could not confirm submission"}. You can retry the same response or reload to check its status.`);
    } finally { setBusy(false); inFlight.current = false; }
  };
  if (confirmed) return <p role="status" className="rounded-xl bg-success px-4 py-3 text-sm text-success-foreground">Your work was submitted. {error}</p>;
  return <div>{!open ? <Button variant="outline" size="sm" onClick={() => setOpen(true)}>{attempt ? "Continue submission" : item.status === "submitted" ? "Submit another response" : "Submit homework"}</Button> : <div className="space-y-3 rounded-xl border bg-card p-4"><h4 className="text-sm font-bold">Your submission</h4><label className="block text-xs font-semibold">Your work<Textarea className="mt-2" value={comments} maxLength={5000} disabled={busy || !!attempt} onChange={(event) => setComments(event.target.value)} placeholder="Write a note about your work…" /></label><label className="block text-xs font-semibold">Project link <span className="font-normal text-muted-foreground">(optional)</span><Input className="mt-2" type="url" value={link} disabled={busy || !!attempt} onChange={(event) => setLink(event.target.value)} placeholder="https://…" /></label>{attempt && <p className="text-xs text-muted-foreground">To avoid duplicate submissions, a retry sends the same response.</p>}{error && <p role="alert" className="text-xs text-destructive">{error}</p>}<div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={() => void submit()}>{busy ? "Submitting…" : attempt ? "Retry submission" : "Send homework"}</Button><Button size="sm" variant="ghost" disabled={busy} onClick={() => setOpen(false)}>Close</Button></div></div>}</div>;
}

function Assignment({ item, submission, canSubmit, refresh }: { item: Homework; submission: Submission | undefined; canSubmit: boolean; refresh: () => Promise<void> }) {
  const teacherLinks = item.external_links.flatMap((link) => { const safe = safeProjectLink(link); return safe ? [safe] : []; });
  const submissionLinks = (submission?.links ?? []).flatMap((link) => { const safe = safeProjectLink(link); return safe ? [safe] : []; });
  return <details className="group"><summary className="flex cursor-pointer list-none flex-wrap items-center gap-4 p-5 marker:content-none md:px-6"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><BookOpenCheck className="size-5" /></span><span className="min-w-0 flex-1"><span className="block break-words text-sm font-bold">{item.title}</span><span className="mt-1 block text-xs text-muted-foreground">{item.due_at ? `Due ${formatDate(item.due_at)}` : "No due date"}</span></span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusStyles[item.status] ?? "bg-muted text-muted-foreground"}`}>{statusLabels[item.status] ?? item.status.replaceAll("_", " ")}</span><ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" /></summary><div className="space-y-5 border-t bg-secondary/20 p-5 md:px-6">
    {item.description && <div><h3 className="text-xs font-bold">Description</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{item.description}</p></div>}{item.instructions && <div><h3 className="text-xs font-bold">Instructions</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{item.instructions}</p></div>}
    {teacherLinks.length > 0 && <div><h3 className="text-xs font-bold">Resources</h3>{teacherLinks.map((link, index) => <a key={`${link}-${index}`} href={link} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-start gap-1.5 break-all text-sm text-primary underline"><ExternalLink className="mt-0.5 size-3.5 shrink-0" />{link}</a>)}</div>}
    <div><h3 className="text-xs font-bold">Latest submission</h3>{submission ? <><p className="mt-2 text-xs text-muted-foreground">Submitted {formatDate(submission.submitted_at)}</p>{submission.comments && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{submission.comments}</p>}{submissionLinks.map((link, index) => <a key={`${link}-${index}`} href={link} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-start gap-1.5 break-all text-sm text-primary underline"><ExternalLink className="mt-0.5 size-3.5 shrink-0" />{link}</a>)}</> : <p className="mt-2 text-sm text-muted-foreground">No submission yet.</p>}</div>
    {item.teacher_feedback && <div><h3 className="text-xs font-bold">Teacher feedback</h3><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.teacher_feedback}</p></div>}{canSubmit && item.status !== "completed" && <SubmissionForm item={item} refresh={refresh} />}
  </div></details>;
}

export function StudentHomeworkPage() {
  const { students, session, role, homework, submissions, refresh } = useWorkspace();
  const student = session ? students.find((item) => item.profile_id === session.user.id) : undefined;
  const visible = student ? homework.filter((item) => item.student_id === student.id).map((item) => ({ item, submission: submissions.filter((row) => row.homework_id === item.id && row.student_id === student.id).sort((a, b) => b.submitted_at.localeCompare(a.submitted_at))[0] })).sort((a, b) => (a.item.due_at ?? "9999").localeCompare(b.item.due_at ?? "9999")) : [];
  const todo = visible.filter(({ item }) => item.status !== "submitted" && item.status !== "completed");
  const finished = visible.filter(({ item }) => item.status === "submitted" || item.status === "completed");
  return <FamilyShell variant="student" activePage="Homework"><div><p className="text-xs font-semibold text-primary">STUDENT CABINET</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">Homework</h1><p className="mt-2 text-sm text-muted-foreground">Find your assignments, share your work and read teacher feedback.</p></div>
    {!student ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><BookOpenCheck className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No student profile linked yet</h2><p className="mt-2 text-sm text-muted-foreground">Ask your teacher to connect your student account.</p></section> : visible.length === 0 ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><ClipboardList className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No homework yet</h2><p className="mt-2 text-sm text-muted-foreground">Assignments will appear here when your teacher shares them.</p></section> : <div className="mt-7 space-y-6">{([{ title: "To do", subtitle: "Assignments ready for you to work on.", rows: todo, empty: "No homework to do right now." }, { title: "Submitted and completed", subtitle: "Your submitted work and teacher feedback.", rows: finished, empty: "No submitted homework yet." }]).map((group) => <section key={group.title} className="overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="flex items-center justify-between gap-3 border-b px-5 py-4 md:px-6"><div><h2 className="font-display text-base font-bold">{group.title}</h2><p className="mt-1 text-xs text-muted-foreground">{group.subtitle}</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">{group.rows.length}</span></div>{group.rows.length ? <div className="divide-y">{group.rows.map(({ item, submission }) => <Assignment key={item.id} item={item} submission={submission} canSubmit={role === "student"} refresh={refresh} />)}</div> : <p className="p-6 text-sm text-muted-foreground">{group.empty}</p>}</section>)}</div>}
  </FamilyShell>;
}
