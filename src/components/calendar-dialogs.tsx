import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarPlus, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { completeLesson } from "@/lib/lesson.functions";
import { zonedLessonStart } from "@/lib/calendar-dates";
import type { Lesson } from "@/lib/demo-data";

export function NewLessonDialog({ open, onOpenChange, timezone = "UTC" }: { open: boolean; onOpenChange: (open: boolean) => void; timezone?: string }) {
  const { students, courses, setLessons, isDemo, session, refresh } = useWorkspace();
  const tomorrow = new Date(Date.now() + 86400000);
  const [form, setForm] = useState({ studentId: students[0]?.id ?? "", courseId: courses[0]?.id ?? "", date: tomorrow.toISOString().slice(0, 10), time: "15:00", duration: 60, meeting: "https://meet.jit.si/itland-learning", repeat: "once" });
  const [saving, setSaving] = useState(false);
  useEffect(() => { const firstStudent = students[0]; const firstCourse = courses[0]; if (firstStudent && !students.some((student) => student.id === form.studentId)) setForm((current) => ({ ...current, studentId: firstStudent.id })); if (firstCourse && !courses.some((course) => course.id === form.courseId)) setForm((current) => ({ ...current, courseId: firstCourse.id })); }, [students, courses, form.studentId, form.courseId]);
  const submit = async () => {
    if (!form.studentId || !form.courseId || !form.date || !form.time) { toast.error("Choose a student, course, date, and time"); return; }
    setSaving(true);
    try {
      const start = new Date(zonedLessonStart(form.date,form.time,timezone));
      if (Number.isNaN(start.getTime()) || start <= new Date()) throw new Error("Choose a future lesson time");
      const occurrences = 1;
      const interval = form.repeat === "fortnightly" ? 14 : 7;
      const rows = Array.from({ length: occurrences }, (_, index) => {
        const startAt = new Date(start.getTime() + index * interval * 86400000);
        const endAt = new Date(startAt.getTime() + form.duration * 60000);
        return { student_id: form.studentId, course_id: form.courseId, original_start_at: startAt.toISOString(), original_end_at: endAt.toISOString(), scheduled_start_at: startAt.toISOString(), scheduled_end_at: endAt.toISOString(), meeting_link: form.meeting || null, created_by: session?.user.id ?? null, status: "upcoming" as const };
      });
      if (isDemo) setLessons((current) => [...current, ...rows.map((row, index) => ({ ...row, id: crypto.randomUUID() + index }))]);
      else { const { error } = await supabase.from("lessons").insert(rows); if (error) throw error; await refresh(); }
      toast.success(occurrences === 1 ? "Lesson scheduled" : `${occurrences} recurring lessons scheduled`); onOpenChange(false);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not schedule lesson"); } finally { setSaving(false); }
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><span className="mb-2 grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground"><CalendarPlus className="size-5" /></span><DialogTitle>Schedule a lesson</DialogTitle><DialogDescription>{`Individual lesson · ${timezone}`}</DialogDescription></DialogHeader><div className="grid gap-4"><Label>Student<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.studentId} onChange={(event) => setForm({ ...form, studentId: event.target.value })}>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></Label><Label>Course<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.courseId} onChange={(event) => setForm({ ...form, courseId: event.target.value })}>{courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}</select></Label><div className="grid grid-cols-2 gap-3"><Label>Date<Input type="date" className="mt-2" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></Label><Label>Start time<Input type="time" className="mt-2" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })} /></Label></div><div className="grid grid-cols-2 gap-3"><Label>Duration<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.duration} onChange={(event) => setForm({ ...form, duration: Number(event.target.value) })}><option value={45}>45 minutes</option><option value={60}>60 minutes</option><option value={90}>90 minutes</option></select></Label></div><Label>Meeting link<Input className="mt-2" type="url" value={form.meeting} onChange={(event) => setForm({ ...form, meeting: event.target.value })} /></Label></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={saving} onClick={() => void submit()}>{saving ? "Scheduling…" : "Schedule lesson"}</Button></DialogFooter></DialogContent></Dialog>;
}

export function CompleteLessonDialog({ lesson, open, onOpenChange }: { lesson: Lesson | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { students, courses, isDemo, setLessons, refresh } = useWorkspace();
  const completeFn = useServerFn(completeLesson);
  const [packages, setPackages] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState({ topics: "", activities: "", skills: "", performance: "", achievements: "", comments: "", attendance: "present", explanation: "", packageId: "", progress: 50 });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!lesson || !open) return undefined;
    setForm({ topics: "", activities: "", skills: "", performance: "", achievements: "", comments: "", attendance: "present", explanation: "", packageId: "", progress: 50 });
    if (isDemo) setPackages([{ id: "40000000-0000-4000-8000-000000000001", name: "20-lesson package" }]);
    else {
      let active = true;
      void Promise.all([
        supabase.from("lesson_packages").select("id, name").eq("student_id", lesson.student_id),
        supabase.from("lesson_reports").select("*").eq("lesson_id", lesson.id).maybeSingle(),
      ]).then(([packagesResult, reportResult]) => {
        if (!active) return;
        if (packagesResult.error || reportResult.error) toast.error(packagesResult.error?.message ?? reportResult.error?.message ?? "Could not load lesson");
        setPackages(packagesResult.data ?? []);
        const report = reportResult.data;
        setForm((current) => ({ ...current, packageId: packagesResult.data?.[0]?.id ?? "", ...(report ? { topics: report.topics_covered.join(", "), activities: report.activities_completed ?? "", skills: report.skills_learned.join(", "), performance: report.performance ?? "", achievements: report.achievements ?? "", comments: report.comments ?? "" } : {}) }));
      });
      return () => { active = false; };
    }
    return undefined;
  }, [lesson?.id, open, isDemo]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lesson) return null;
  const student = students.find((item) => item.id === lesson.student_id);
  const course = courses.find((item) => item.id === lesson.course_id);
  const submit = async (publish: boolean) => {
    if (!form.packageId) { toast.error("Choose a lesson package"); return; }
    setSaving(true);
    try {
      const payload = { lessonId: lesson.id, topics: form.topics.split(",").map((item) => item.trim()).filter(Boolean), activities: form.activities, skills: form.skills.split(",").map((item) => item.trim()).filter(Boolean), performance: form.performance, achievements: form.achievements, comments: form.comments, attendance: form.attendance as "present" | "absent" | "late" | "excused_absence", attendanceExplanation: form.explanation, packageId: form.packageId, progressPercent: form.progress, publish };
      if (!isDemo) await completeFn({ data: payload });
      if (publish) setLessons((current) => current.map((item) => item.id === lesson.id ? { ...item, status: "conducted" as const } : item));
      if (!isDemo) await refresh();
      toast.success(publish ? "Lesson completed and report published" : "Private lesson draft saved"); onOpenChange(false);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not complete lesson"); } finally { setSaving(false); }
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><span className="mb-2 grid size-10 place-items-center rounded-xl bg-success text-success-foreground"><CheckCircle2 className="size-5" /></span><DialogTitle>Complete lesson</DialogTitle><DialogDescription>{student?.full_name} · {course?.name} · Record attendance, learning, and package use together.</DialogDescription></DialogHeader><div className="grid gap-4 md:grid-cols-2"><Label>Topics covered<Input className="mt-2" value={form.topics} onChange={(event) => setForm({ ...form, topics: event.target.value })} placeholder="Loops, lists, debugging" /></Label><Label>Skills learned<Input className="mt-2" value={form.skills} onChange={(event) => setForm({ ...form, skills: event.target.value })} placeholder="Problem solving, testing" /></Label><Label className="md:col-span-2">Activities completed<Textarea className="mt-2" value={form.activities} onChange={(event) => setForm({ ...form, activities: event.target.value })} placeholder="What did you build or practise?" /></Label><Label>Student performance<Input className="mt-2" value={form.performance} onChange={(event) => setForm({ ...form, performance: event.target.value })} placeholder="Confident and engaged" /></Label><Label>Achievements<Input className="mt-2" value={form.achievements} onChange={(event) => setForm({ ...form, achievements: event.target.value })} placeholder="Completed first independent project" /></Label><Label>Attendance<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.attendance} onChange={(event) => setForm({ ...form, attendance: event.target.value })}><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused_absence">Excused absence</option></select></Label><Label>Lesson package<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.packageId} onChange={(event) => setForm({ ...form, packageId: event.target.value })}><option value="">Select package</option>{packages.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Label><Label className="md:col-span-2">Course progress · {form.progress}%<input type="range" min="0" max="100" value={form.progress} onChange={(event) => setForm({ ...form, progress: Number(event.target.value) })} className="mt-3 w-full accent-current" /></Label><Label className="md:col-span-2">Additional comments<Textarea className="mt-2" value={form.comments} onChange={(event) => setForm({ ...form, comments: event.target.value })} /></Label></div><DialogFooter><Button variant="outline" disabled={saving} onClick={() => void submit(false)}>Save draft</Button><Button disabled={saving} onClick={() => void submit(true)}>{saving ? "Saving…" : "Publish & mark conducted"}</Button></DialogFooter></DialogContent></Dialog>;
}
