import { useState } from "react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useServerFn } from "@tanstack/react-start";
import { submitHomework } from "@/lib/learning.functions";
import { safeProjectLink } from "@/lib/school-records";
import { ReportDownload } from "@/components/report-download";
import { formatDate } from "@/lib/format";

export function FamilyLearning({ studentId, canSubmit = false }: { studentId: string; canSubmit?: boolean }) {
  const { reports, homework, submissions, refresh } = useWorkspace();
  const sendHomework = useServerFn(submitHomework);
  const report = reports.find((item) => item.student_id === studentId && item.published_at);
  const assignments = homework.filter((item) => item.student_id === studentId);
  const [selected, setSelected] = useState<string | null>(null);
  const [comments, setComments] = useState("");
  const [link, setLink] = useState("");
  const [saving, setSaving] = useState(false);
  const [submissionId, setSubmissionId] = useState("");
  const submit = async () => {
    if (!selected || (!comments.trim() && !link.trim())) { toast.error("Add your work or a link before submitting"); return; }
    if (link && !safeProjectLink(link)) { toast.error("Enter a full http or https link"); return; }
    setSaving(true);
    try {
      await sendHomework({ data: { homeworkId: selected, submissionId, comments: comments.trim(), links: link.trim() ? [link.trim()] : [] } });
      await refresh(); setSelected(null); setComments(""); setLink(""); toast.success("Homework submitted");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not submit homework"); } finally { setSaving(false); }
  };
  return <div className="mt-7 grid gap-6 lg:grid-cols-2">
    <section className="border-t pt-6"><h2 className="font-display text-lg font-bold">Latest teacher report</h2>{report ? <div className="mt-4 space-y-3"><p className="text-xs text-muted-foreground">Cycle {report.cycle_number} · {report.conducted_lessons} conducted lessons</p><p className="whitespace-pre-wrap text-sm">{report.comments || report.strengths || "Your teacher has published this report."}</p>{report.recommendations && <p className="whitespace-pre-wrap text-sm">{report.recommendations}</p>}<div className="flex flex-wrap gap-2">{report.skills_acquired.map((skill) => <span key={skill} className="rounded-full bg-accent px-3 py-1 text-xs text-accent-foreground">{skill}</span>)}</div><ReportDownload report={report}/></div> : <p className="mt-4 text-sm text-muted-foreground">No published report yet.</p>}<div className="mt-4 divide-y">{reports.filter(item=>item.student_id===studentId && item.published_at && item.id!==report?.id).map(item=><div key={item.id} className="flex items-center justify-between gap-3 py-3"><span className="text-xs">Cycle {item.cycle_number} · {item.conducted_lessons} lessons</span><ReportDownload report={item}/></div>)}</div></section>
    <section className="border-t pt-6"><h2 className="font-display text-lg font-bold">Homework</h2><div className="mt-4 space-y-4">{assignments.map((item) => <article key={item.id} className="rounded-lg border bg-card p-4"><div className="flex items-start justify-between gap-3"><h3 className="text-sm font-bold">{item.title}</h3><span className="text-xs font-semibold text-muted-foreground">{item.status.replaceAll("_", " ")}</span></div><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.description}</p>{item.instructions && <p className="mt-2 whitespace-pre-wrap text-sm">{item.instructions}</p>}{item.due_at && <p className="mt-3 text-xs text-muted-foreground">Due {formatDate(item.due_at)}</p>}{item.teacher_feedback && <div className="mt-3 border-t pt-3"><p className="text-xs font-bold">Teacher feedback</p><p className="mt-1 whitespace-pre-wrap text-sm">{item.teacher_feedback}</p></div>}{submissions.filter((submission) => submission.homework_id === item.id).slice(0, 1).map((submission) => <div key={submission.id} className="mt-3 border-t pt-3"><p className="text-xs font-bold">Your latest submission</p><p className="mt-1 whitespace-pre-wrap text-sm">{submission.comments}</p>{submission.links.map((url) => safeProjectLink(url) ? <a key={url} href={safeProjectLink(url) ?? ""} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm text-primary underline">{url}</a> : null)}</div>)}{canSubmit && item.status !== "completed" && <Button className="mt-3" variant="outline" size="sm" onClick={() => { setSelected(item.id); setSubmissionId(crypto.randomUUID()); setComments(""); setLink(""); }}>Submit homework</Button>}{selected === item.id && <div className="mt-4 space-y-3"><Label>Your work<Textarea className="mt-2" value={comments} onChange={(event) => setComments(event.target.value)} /></Label><Label>Project link<Input className="mt-2" type="url" value={link} onChange={(event) => setLink(event.target.value)} /></Label><div className="flex gap-2"><Button disabled={saving} onClick={() => void submit()}>{saving ? "Submitting…" : "Send homework"}</Button><Button variant="ghost" onClick={() => setSelected(null)}>Cancel</Button></div></div>}</article>)}{assignments.length === 0 && <p className="text-sm text-muted-foreground">No homework assigned yet.</p>}</div></section>
  </div>;
}