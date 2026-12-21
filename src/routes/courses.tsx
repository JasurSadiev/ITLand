import { useState } from "react";
import { TeacherAssessments } from "@/components/course-assessments";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight, BookOpen, Clock3, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { AppShell, PageTitle } from "@/components/app-shell";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/courses")({ head: () => ({ meta: [{ title: "Courses · ITLand" }, { name: "description", content: "Course modules, learning objectives, enrollments, and independent student progress." }, { property: "og:title", content: "Courses · ITLand" }, { property: "og:description", content: "Explore and manage ITLand’s learning programmes." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: CoursesPage });
const tones: Record<string, string> = { emerald: "bg-accent text-accent-foreground", amber: "bg-warning text-warning-foreground", blue: "bg-info text-info-foreground", violet: "bg-secondary text-secondary-foreground", rose: "bg-muted text-foreground" };

function CoursesPage() {
  const { courses, enrollments, isDemo, setCourses, refresh } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", category: "Programming", difficulty_level: "Beginner", estimated_hours: 24 });
  const submit = async () => {
    if (!form.name.trim()) { toast.error("Enter a course name"); return; }
    try {
      if (isDemo) setCourses((current) => [...current, { ...form, id: crypto.randomUUID(), active: true, color: "emerald" }]);
      else { const { error } = await supabase.from("courses").insert(form); if (error) throw error; await refresh(); }
      setOpen(false); setForm({ name: "", description: "", category: "Programming", difficulty_level: "Beginner", estimated_hours: 24 }); toast.success("Course created");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not create course"); }
  };
  return <AppShell title="Courses"><PageTitle title="Courses" description="Structured learning, flexible enough for every student." action={<Button onClick={() => setOpen(true)}><Plus className="size-4" />New course</Button>} />
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{courses.map((course, index) => <article key={course.id} className="group overflow-hidden rounded-2xl border bg-card shadow-soft"><div className={`relative h-32 ${tones[course.color] ?? "bg-secondary text-secondary-foreground"}`}><span className="absolute left-5 top-5 rounded-full bg-card/70 px-2.5 py-1 text-[10px] font-bold backdrop-blur">{course.category}</span><BookOpen className="absolute bottom-5 right-5 size-12 opacity-20" strokeWidth={1.3} /><span className="absolute bottom-4 left-5 font-display text-5xl font-bold opacity-10">{String(index + 1).padStart(2, "0")}</span></div><div className="p-5"><div className="flex items-start justify-between gap-3"><div><h2 className="font-display text-lg font-bold tracking-tight">{course.name}</h2><p className="mt-1 text-[11px] font-semibold text-muted-foreground">{course.difficulty_level}</p></div><button onClick={() => toast.info(`${course.name}: modules and topics can be managed from the course workspace.`)} className="rounded-lg border p-2 text-muted-foreground group-hover:text-primary" aria-label={`Open ${course.name}`}><ArrowUpRight className="size-4" /></button></div><p className="mt-4 min-h-10 text-xs leading-relaxed text-muted-foreground">{course.description}</p><div className="mt-5 flex items-center gap-4 border-t pt-4 text-[11px] text-muted-foreground"><span className="flex items-center gap-1.5"><Clock3 className="size-3.5" />{course.estimated_hours} hours</span><span className="flex items-center gap-1.5"><Users className="size-3.5" />{enrollments.filter((enrollment) => enrollment.course_id === course.id).length} enrolled</span><span className="ml-auto font-semibold text-success-foreground">{course.active ? "Active" : "Inactive"}</span></div></div></article>)}</div>
    {courses.length === 0 && <p className="rounded-2xl border bg-card p-12 text-center text-sm text-muted-foreground">No courses yet. Create a course to get started.</p>}
    <section className="mt-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-card p-5 shadow-soft"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Course materials</p><h2 className="mt-1 font-display text-lg font-bold">Python Beginner</h2><p className="mt-1 text-sm text-muted-foreground">Project outline and private teacher guides.</p></div><a href="/courses/python-beginner" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Open course <ArrowUpRight className="size-4" /></a></section>
    <div id="course-tests"><TeacherAssessments /></div>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Create a course</DialogTitle><DialogDescription>Add the learning programme foundation. Modules and topics can follow.</DialogDescription></DialogHeader><div className="space-y-4"><Label>Course name<Input className="mt-2" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. JavaScript Games" /></Label><Label>Description<Textarea className="mt-2" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Label><div className="grid grid-cols-2 gap-3"><Label>Category<Input className="mt-2" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></Label><Label>Level<select className="mt-2 h-9 w-full rounded-md border bg-card px-3 text-sm" value={form.difficulty_level} onChange={(event) => setForm({ ...form, difficulty_level: event.target.value })}><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select></Label></div><Label>Estimated hours<Input type="number" min="1" className="mt-2" value={form.estimated_hours} onChange={(event) => setForm({ ...form, estimated_hours: Number(event.target.value) })} /></Label></div><DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={() => void submit()}>Create course</Button></DialogFooter></DialogContent></Dialog>
  </AppShell>;
}
