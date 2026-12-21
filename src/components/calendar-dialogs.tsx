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
import { calendarDate, zonedLessonStart } from "@/lib/calendar-dates";
import { formatInTimeZone } from "date-fns-tz";
import type { Lesson } from "@/lib/demo-data";

export function NewLessonDialog({ open, onOpenChange, timezone = "UTC", historical = false, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; timezone?: string; historical?: boolean; onCreated?: (lesson: Lesson) => void }) {
  const { students, courses, lessons, setLessons, isDemo, session, refresh } = useWorkspace();
  const tomorrow = new Date(Date.now() + 86400000);
  const [form, setForm] = useState({ studentId: students[0]?.id ?? "", courseId: courses[0]?.id ?? "", date: tomorrow.toISOString().slice(0, 10), time: "15:00", duration: 60, meeting: "https://meet.jit.si/itland-learning" });
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) setForm((current) => ({ ...current, date: calendarDate(historical ? new Date() : new Date(Date.now() + 86400000), timezone), meeting: historical ? "" : "https://meet.jit.si/itland-learning" })); }, [open, historical, timezone]);
  useEffect(() => { const firstStudent = students[0]; const firstCourse = courses[0]; if (firstStudent && !students.some((student) => student.id === form.studentId)) setForm((current) => ({ ...current, studentId: firstStudent.id })); if (firstCourse && !courses.some((course) => course.id === form.courseId)) setForm((current) => ({ ...current, courseId: firstCourse.id })); }, [students, courses, form.studentId, form.courseId]);
  const submit = async () => {
    if (!form.studentId || !form.courseId || !form.date || !form.time) { toast.error("Choose a student, course, date, and time"); return; }
    setSaving(true);
    try {
      const start = new Date(zonedLessonStart(form.date, form.time, timezone));
      if (Number.isNaN(start.getTime()) || formatInTimeZone(start, timezone, "yyyy-MM-dd HH:mm") !== `${form.date} ${form.time}`) throw new Error("Choose a valid date and time in the selected timezone");
      const endAt = new Date(start.getTime() + form.duration * 60000);
      if (historical ? endAt > new Date() : start <= new Date()) throw new Error(historical ? "Choose a lesson that has already ended" : "Choose a future lesson time");
      if (historical && lessons.some((item) => item.student_id === form.studentId && item.status !== "cancelled" && item.status !== "rescheduled" && new Date(item.scheduled_start_at).getTime() === start.getTime())) throw new Error("A lesson for this student already starts at that time. Check the calendar before adding it again.");
      const row = { student_id: form.studentId, course_id: form.courseId, original_start_at: start.toISOString(), original_end_at: endAt.toISOString(), scheduled_start_at: start.toISOString(), scheduled_end_at: endAt.toISOString(), meeting_link: form.meeting || null, created_by: session?.user.id ?? null, status: historical ? "pending" as const : "upcoming" as const };
      let created: Lesson;
      if (isDemo) { created = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() }; setLessons((current) => [...current, created]); }
      else { const { data, error } = await supabase.from("lessons").insert(row).select().single(); if (error) throw error; created = { ...data, status: row.status }; }
      onOpenChange(false);
      toast.success(historical ? "Past lesson added. Complete the report when ready." : "Lesson scheduled");
      if (historical) onCreated?.(created);
      if (!isDemo) { try { await refresh(); } catch { toast.error("Lesson saved, but the calendar could not refresh. Reload before adding it again."); } }
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not schedule lesson"); } finally { setSaving(false); }
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><span className="mb-2 grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground"><CalendarPlus className="size-5" /></span><DialogTitle>{historical ? "Add a past lesson" : "Schedule a lesson"}</DialogTitle><DialogDescription>{historical ? `Record a lesson that has already ended · ${timezone}. You can write its report next.` : `Individual lesson · ${timezone}`}</DialogDescription></DialogHeader><div className="grid gap-4"><Label>Student<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.studentId} onChange={(event) => setForm({ ...form, studentId: event.target.value })}>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></Label><Label>Course<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.courseId} onChange={(event) => setForm({ ...form, courseId: event.target.value })}>{courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}</select></Label><div className="grid grid-cols-2 gap-3"><Label>Date<Input type="date" className="mt-2" value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value })} /></Label><Label>Start time<Input type="time" className="mt-2" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })} /></Label></div><div className="grid grid-cols-2 gap-3"><Label>Duration<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.duration} onChange={(event) => setForm({ ...form, duration: Number(event.target.value) })}><option value={45}>45 minutes</option><option value={60}>60 minutes</option><option value={90}>90 minutes</option></select></Label></div><Label>Meeting link<Input className="mt-2" type="url" value={form.meeting} onChange={(event) => setForm({ ...form, meeting: event.target.value })} /></Label></div><DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={saving} onClick={() => void submit()}>{saving ? "Saving…" : historical ? "Add lesson & write report" : "Schedule lesson"}</Button></DialogFooter></DialogContent></Dialog>;
}

export function CompleteLessonDialog({ lesson, open, onOpenChange }: { lesson: Lesson | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { students, courses, enrollments, isDemo, setLessons, refresh } = useWorkspace();
  const completeFn = useServerFn(completeLesson);
  const [packages, setPackages] = useState<{ id: string; name: string }[]>([]);
  const [form, setForm] = useState({ topics: "", activities: "", skills: "", performance: "", achievements: "", comments: "", attendance: "present", explanation: "", packageId: "", progress: 50 });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!lesson || !open) return undefined;
    const existingProgress = enrollments.find((item) => item.student_id === lesson.student_id && item.course_id === lesson.course_id)?.progress_percent ?? 0;
    setForm({ topics: "", activities: "", skills: "", performance: "", achievements: "", comments: "", attendance: "present", explanation: "", packageId: "", progress: existingProgress });
    if (isDemo) setPackages([]);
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
        setForm((current) => ({ ...current, ...(report ? { topics: report.topics_covered.join(", "), activities: report.activities_completed ?? "", skills: report.skills_learned.join(", "), performance: report.performance ?? "", achievements: report.achievements ?? "", comments: report.comments ?? "" } : {}) }));
      });
      return () => { active = false; };
    }
    return undefined;
  }, [lesson?.id, open, isDemo]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lesson) return null;
  const student = students.find((item) => item.id === lesson.student_id);
  const course = courses.find((item) => item.id === lesson.course_id);
  const submit = async (publish: boolean) => {
    if (publish && !form.packageId) { toast.error("Choose how this lesson affects the package balance"); return; }
    setSaving(true);
    try {
      const payload = { lessonId: lesson.id, topics: form.topics.split(",").map((item) => item.trim()).filter(Boolean), activities: form.activities, skills: form.skills.split(",").map((item) => item.trim()).filter(Boolean), performance: form.performance, achievements: form.achievements, comments: form.comments, attendance: form.attendance as "present" | "absent" | "late" | "excused_absence", attendanceExplanation: form.explanation, packageId: form.packageId === "none" || !form.packageId ? null : form.packageId, progressPercent: form.progress, publish };
      if (!isDemo) await completeFn({ data: payload });
      if (publish) setLessons((current) => current.map((item) => item.id === lesson.id ? { ...item, status: "conducted" as const } : item));
      if (!isDemo) await refresh();
      toast.success(publish ? "Lesson completed and report published" : "Private lesson draft saved"); onOpenChange(false);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not complete lesson"); } finally { setSaving(false); }
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><span className="mb-2 grid size-10 place-items-center rounded-xl bg-success text-success-foreground"><CheckCircle2 className="size-5" /></span><DialogTitle>Complete lesson</DialogTitle><DialogDescription>{student?.full_name} · {course?.name} · Record attendance, learning, and package use together.</DialogDescription></DialogHeader><div className="grid gap-4 md:grid-cols-2"><Label>Topics covered<Input className="mt-2" value={form.topics} onChange={(event) => setForm({ ...form, topics: event.target.value })} placeholder="Loops, lists, debugging" /></Label><Label>Skills learned<Input className="mt-2" value={form.skills} onChange={(event) => setForm({ ...form, skills: event.target.value })} placeholder="Problem solving, testing" /></Label><Label className="md:col-span-2">Activities completed<Textarea className="mt-2" value={form.activities} onChange={(event) => setForm({ ...form, activities: event.target.value })} placeholder="What did you build or practise?" /></Label><Label>Student performance<Input className="mt-2" value={form.performance} onChange={(event) => setForm({ ...form, performance: event.target.value })} placeholder="Confident and engaged" /></Label><Label>Achievements<Input className="mt-2" value={form.achievements} onChange={(event) => setForm({ ...form, achievements: event.target.value })} placeholder="Completed first independent project" /></Label><Label>Attendance<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.attendance} onChange={(event) => setForm({ ...form, attendance: event.target.value })}><option value="present">Present</option><option value="late">Late</option><option value="absent">Absent</option><option value="excused_absence">Excused absence</option></select></Label><Label>Lesson package<select className="mt-2 h-10 w-full rounded-md border bg-card px-3 text-sm" value={form.packageId} onChange={(event) => setForm({ ...form, packageId: event.target.value })}><option value="">Choose an option</option><option value="none">No package — do not deduct a lesson</option>{packages.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><span className="mt-1 block text-xs text-muted-foreground">Choosing a package deducts one lesson when published. Choose no package if it was already accounted for.</span></Label><Label className="md:col-span-2">Course progress · {form.progress}%<input type="range" min="0" max="100" value={form.progress} onChange={(event) => setForm({ ...form, progress: Number(event.target.value) })} className="mt-3 w-full accent-current" /></Label><Label className="md:col-span-2">Additional comments<Textarea className="mt-2" value={form.comments} onChange={(event) => setForm({ ...form, comments: event.target.value })} /></Label></div><DialogFooter><Button variant="outline" disabled={saving} onClick={() => void submit(false)}>Save draft</Button><Button disabled={saving} onClick={() => void submit(true)}>{saving ? "Saving…" : "Publish & mark conducted"}</Button></DialogFooter></DialogContent></Dialog>;
}
