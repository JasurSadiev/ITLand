import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BookOpenCheck, CalendarClock, CheckCircle2, Paperclip, Plus } from "lucide-react";
import { toast } from "sonner";
import { AppShell, PageTitle, SearchField } from "@/components/app-shell";
import { useWorkspace } from "@/components/workspace";
import { initials } from "@/lib/demo-data";
import { formatDate } from "@/lib/format";
import { assignHomework, reviewHomework } from "@/lib/learning.functions";
import { safeProjectLink } from "@/lib/school-records";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Database } from "@/integrations/supabase/types";

type Assignment = Database["public"]["Tables"]["homework"]["Row"];
export const Route = createFileRoute("/homework")({ head: () => ({ meta: [{ title: "Homework · ITLand" }, { name: "description", content: "Assign meaningful practice, receive submissions, and review student work." }, { property: "og:title", content: "Homework · ITLand" }, { property: "og:description", content: "Keep practice and feedback moving between lessons." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: HomeworkPage });

function HomeworkPage() {
  const { students, homework, submissions, isDemo, refresh, loading, role } = useWorkspace();
  const assign = useServerFn(assignHomework), review = useServerFn(reviewHomework);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false), [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<string | null>(null), [feedback, setFeedback] = useState("");
  const [form, setForm] = useState({ studentId: "", title: "", instructions: "", due: "" });
  const [demoItems, setDemoItems] = useState<Assignment[]>([]);
  const items = isDemo ? demoItems : homework;
  const canManage = isDemo || role === "admin";
  const current = items.find((item) => item.id === selected);
  const filtered = items.filter((item) => `${item.title} ${students.find((student) => student.id === item.student_id)?.full_name ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  const submit = async () => {
    if (!form.studentId || !form.title.trim() || !form.due) { toast.error("Choose a student, title, and due date"); return; }
    setSaving(true);
    try {
      const dueAt = new Date(`${form.due}T23:59:00`).toISOString();
      if (isDemo) setDemoItems((rows) => [...rows, { id: crypto.randomUUID(), student_id: form.studentId, title: form.title.trim(), instructions: form.instructions, due_at: dueAt, status: "assigned", description: "", attachments: [], external_links: [], lesson_id: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), teacher_feedback: "", reviewed_at: null }]);
      else { await assign({ data: { studentId: form.studentId, title: form.title, instructions: form.instructions, dueAt } }); await refresh(); }
      toast.success("Homework assigned"); setOpen(false);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not assign homework"); } finally { setSaving(false); }
  };
  const saveReview = async (complete: boolean) => {
    if (!selected) return;
    setSaving(true);
    try {
      if (isDemo) setDemoItems((rows) => rows.map((row) => row.id === selected ? { ...row, teacher_feedback: feedback, status: complete ? "completed" : "in_progress", reviewed_at: new Date().toISOString() } : row));
      else { await review({ data: { homeworkId: selected, feedback, complete } }); await refresh(); }
      toast.success(complete ? "Homework reviewed" : "Revision requested"); setSelected(null);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save review"); } finally { setSaving(false); }
  };
  return <AppShell title="Homework"><PageTitle title="Homework" description="Assignments, submissions, and teacher feedback." action={canManage && <Button disabled={loading || students.length === 0} onClick={() => { setForm({ studentId: students[0]?.id ?? "", title: "", instructions: "", due: "" }); setOpen(true); }}><Plus className="size-4" />Assign homework</Button>} />
    <section className="mb-6 grid gap-4 sm:grid-cols-3">{[{ label: "Active assignments", value: items.filter((item) => ["assigned", "in_progress", "overdue"].includes(item.status)).length, Icon: BookOpenCheck }, { label: "Waiting for review", value: items.filter((item) => item.status === "submitted").length, Icon: CheckCircle2 }, { label: "Due in seven days", value: items.filter((item) => item.status !== "completed" && item.due_at && new Date(item.due_at).getTime() >= Date.now() && new Date(item.due_at).getTime() <= Date.now() + 7 * 86400000).length, Icon: CalendarClock }].map(({ label, value, Icon }) => <article key={label} className="rounded-lg border bg-card p-5"><Icon className="size-5 text-primary" /><p className="mt-3 font-display text-2xl font-bold">{value}</p><p className="text-xs text-muted-foreground">{label}</p></article>)}</section>
    <SearchField value={query} onChange={setQuery} placeholder="Search homework…" /><section className="mt-5 grid gap-4 lg:grid-cols-2">{filtered.map((item) => <article key={item.id} className="rounded-lg border bg-card p-5"><div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground">{initials(students.find((student) => student.id === item.student_id)?.full_name ?? "S")}</span><div className="min-w-0 flex-1"><h2 className="break-words text-sm font-bold">{item.title}</h2><p className="mt-1 text-xs text-muted-foreground">{students.find((student) => student.id === item.student_id)?.full_name}</p></div><span className="text-xs text-muted-foreground">{item.status.replaceAll("_", " ")}</span></div><p className="mt-4 whitespace-pre-wrap text-sm text-muted-foreground">{item.instructions || item.description}</p><div className="mt-5 flex items-center gap-3 border-t pt-4"><span className="text-xs text-muted-foreground">{item.due_at ? `Due ${formatDate(item.due_at)}` : "No deadline"}</span><Button variant="outline" size="sm" className="ml-auto" onClick={() => { setSelected(item.id); setFeedback(item.teacher_feedback); }}><Paperclip className="size-3.5" />{item.status === "submitted" ? "Review submission" : "View assignment"}</Button></div></article>)}</section>{filtered.length === 0 && <p className="py-12 text-center text-sm text-muted-foreground">{loading ? "Loading assignments…" : "No assignments found."}</p>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Assign homework</DialogTitle><DialogDescription>{students.find((student) => student.id === form.studentId)?.full_name}</DialogDescription></DialogHeader><div className="space-y-4"><Label>Student<select aria-label="Student" className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.studentId} onChange={(event) => setForm({ ...form, studentId: event.target.value })}>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></Label><Label>Title<Input className="mt-2" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></Label><Label>Instructions<Textarea className="mt-2" value={form.instructions} onChange={(event) => setForm({ ...form, instructions: event.target.value })} /></Label><Label>Due date<Input type="date" className="mt-2" value={form.due} onChange={(event) => setForm({ ...form, due: event.target.value })} /></Label></div><DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={saving} onClick={() => void submit()}>{saving ? "Saving…" : "Assign homework"}</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!current} onOpenChange={(value) => { if (!value) setSelected(null); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{current?.title}</DialogTitle><DialogDescription>{students.find((student) => student.id === current?.student_id)?.full_name}</DialogDescription></DialogHeader><p className="whitespace-pre-wrap text-sm">{current?.instructions}</p><h3 className="font-bold">Submissions</h3>{submissions.filter((item) => item.homework_id === selected).map((item) => <article key={item.id} className="border-t pt-3"><p className="text-xs text-muted-foreground">{formatDate(item.submitted_at)}</p><p className="mt-2 whitespace-pre-wrap text-sm">{item.comments}</p>{item.links.map((link) => safeProjectLink(link) ? <a className="mt-2 block break-all text-sm text-primary underline" key={link} href={safeProjectLink(link) ?? ""} target="_blank" rel="noopener noreferrer">{link}</a> : null)}</article>)}{!submissions.some((item) => item.homework_id === selected) && <p className="text-sm text-muted-foreground">No submission yet.</p>}<Label>Teacher feedback<Textarea aria-label="Teacher feedback" className="mt-2" value={feedback} readOnly={!canManage} onChange={(event) => setFeedback(event.target.value)} /></Label>{canManage && <DialogFooter><Button variant="outline" disabled={saving} onClick={() => void saveReview(false)}>Request revision</Button><Button disabled={saving} onClick={() => void saveReview(true)}>Mark reviewed</Button></DialogFooter>}</DialogContent></Dialog>
  </AppShell>;
}
