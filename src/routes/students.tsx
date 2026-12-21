import { useState } from "react";
import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { ChevronRight, Mail, MoreHorizontal, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { AppShell, PageTitle, SearchField } from "@/components/app-shell";
import { useWorkspace } from "@/components/workspace";
import { initials, type Student } from "@/lib/demo-data";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { InviteButton, InviteFamilyDialog, type InvitationTarget } from "@/components/invite-family-dialog";

export const Route = createFileRoute("/students")({
  head: () => ({ meta: [{ title: "Students · ITLand" }, { name: "description", content: "Manage student profiles, enrollments, progress, attendance, and lesson balances." }, { property: "og:title", content: "Students · ITLand" }, { property: "og:description", content: "Manage every student’s learning journey in one place." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: StudentsRoute,
});

function StudentsRoute() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return pathname === "/students" || pathname === "/students/" ? <StudentsPage /> : <Outlet />;
}

function StudentsPage() {
  const { students, setStudents, isDemo, refresh, balances, courseProgress } = useWorkspace();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [inviteTarget, setInviteTarget] = useState<InvitationTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", timezone: "UTC", preferred_language: "English", enrollment_date: new Date().toISOString().slice(0, 10) });
  const filtered = students.filter((student) => `${student.full_name} ${student.email}`.toLowerCase().includes(query.toLowerCase()));
  const submit = async () => {
    if (!form.full_name.trim()) { toast.error("Enter the student’s full name"); return; }
    if (!form.enrollment_date) { toast.error("Choose an enrollment date"); return; }
    setSaving(true);
    try {
      if (isDemo) {
        setStudents((current) => [...current, { ...form, id: crypto.randomUUID(), enrollment_date: form.enrollment_date, active: true }]);
      } else {
        const { error } = await supabase.from("students").insert({ full_name: form.full_name.trim(), email: form.email.trim() || null, timezone: form.timezone, preferred_language: form.preferred_language, enrollment_date: form.enrollment_date });
        if (error) throw error;
        await refresh();
      }
      setOpen(false); setForm({ full_name: "", email: "", timezone: "UTC", preferred_language: "English", enrollment_date: new Date().toISOString().slice(0, 10) }); toast.success("Student added");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not add student"); } finally { setSaving(false); }
  };
  return <AppShell title="Students"><PageTitle title="Students" description={`${students.filter((student) => student.active).length} active learners · Individual learning journeys`} action={<Button onClick={() => setOpen(true)}><UserPlus className="size-4" />Add student</Button>} />
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center"><SearchField value={query} onChange={setQuery} placeholder="Search students…" /></div>
    <section className="overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left"><thead><tr className="border-b bg-muted/45 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground"><th className="px-6 py-3.5">Student</th><th className="px-4 py-3.5">Course progress</th><th className="px-4 py-3.5">Lesson balance</th><th className="px-4 py-3.5">Timezone</th><th className="px-4 py-3.5">Status</th><th className="px-4 py-3.5"><span className="sr-only">Actions</span></th></tr></thead><tbody className="divide-y">{filtered.map((student) => <tr key={student.id} className="group hover:bg-muted/25"><td className="px-6 py-4"><Link to="/students/$id" params={{ id: student.id }} className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-full bg-secondary text-xs font-extrabold text-secondary-foreground">{initials(student.full_name)}</span><span><span className="block text-sm font-bold group-hover:text-primary">{student.full_name}</span><span className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground"><Mail className="size-3" />{student.email || "No email needed for username login"}</span></span></Link></td><td className="px-4 py-4"><div className="flex items-center gap-3"><div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${courseProgress[student.id] ?? 0}%` }} /></div><span className="text-xs font-semibold">{courseProgress[student.id] ?? 0}%</span></div></td><td className="px-4 py-4"><span className={`text-sm font-bold ${(balances[student.id] ?? 0) <= 3 ? "text-warning-foreground" : ""}`}>{balances[student.id] ?? 0}</span><span className="ml-1 text-xs text-muted-foreground">lessons</span></td><td className="px-4 py-4 text-xs text-muted-foreground">{student.timezone}</td><td className="px-4 py-4"><span className="inline-flex items-center gap-1.5 text-xs font-semibold"><span className={`size-1.5 rounded-full ${student.active ? "bg-primary" : "bg-muted-foreground"}`} />{student.active ? "Active" : "Inactive"}</span></td><td className="px-4 py-4"><div className="flex justify-end gap-1"><InviteButton name={student.full_name} onClick={() => { if (isDemo) { toast.info("Sign in as the teacher to create invitations"); return; } setInviteTarget({ role: "student", name: student.full_name, email: student.email ?? "", studentId: student.id }); }} /><button className="rounded-md p-2 text-muted-foreground hover:bg-muted" aria-label="Student options"><MoreHorizontal className="size-4" /></button><Button variant="ghost" size="icon" asChild><Link to="/students/$id" params={{ id: student.id }} aria-label={`View ${student.full_name}`}><ChevronRight className="size-4" /></Link></Button></div></td></tr>)}</tbody></table></div>{filtered.length === 0 && <div className="py-16 text-center"><p className="text-sm font-semibold">No students found</p><p className="mt-1 text-xs text-muted-foreground">Try a different search or add a student.</p></div>}<div className="border-t px-6 py-3 text-xs text-muted-foreground">Showing {filtered.length} of {students.length} students</div></section>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Add a new student</DialogTitle><DialogDescription>Create their profile now, then connect a parent. A linked parent can set up a username login without a student email.</DialogDescription></DialogHeader><div className="grid gap-4"><Label>Full name<Input value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} placeholder="e.g. Maya Patel" className="mt-2" /></Label><Label>Enrollment date<Input type="date" value={form.enrollment_date} onChange={(event) => setForm({ ...form, enrollment_date: event.target.value })} className="mt-2" /></Label><Label>Email (optional)<Input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="student@example.com" className="mt-2" /></Label><div className="grid grid-cols-2 gap-3"><Label>Timezone<select value={form.timezone} onChange={(event) => setForm({ ...form, timezone: event.target.value })} className="mt-2 h-9 w-full rounded-md border bg-card px-3 text-sm"><option>UTC</option><option>Europe/London</option><option>Europe/Berlin</option><option>America/New_York</option></select></Label><Label>Language<select value={form.preferred_language} onChange={(event) => setForm({ ...form, preferred_language: event.target.value })} className="mt-2 h-9 w-full rounded-md border bg-card px-3 text-sm"><option>English</option><option>Ukrainian</option><option>Polish</option></select></Label></div></div><DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={saving} onClick={() => void submit()}>{saving ? "Adding…" : "Add student"}</Button></DialogFooter></DialogContent></Dialog>
    <InviteFamilyDialog target={inviteTarget} open={inviteTarget !== null} onOpenChange={(next) => { if (!next) setInviteTarget(null); }} onCreated={refresh} />
  </AppShell>;
}
