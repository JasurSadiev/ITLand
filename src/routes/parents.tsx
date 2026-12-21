import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Mail, Phone, Plus, UserRound } from "lucide-react";
import { toast } from "sonner";
import { AppShell, PageTitle } from "@/components/app-shell";
import { useWorkspace } from "@/components/workspace";
import { initials, type Student } from "@/lib/demo-data";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useServerFn } from "@tanstack/react-start";
import { saveFamily } from "@/lib/family.functions";
import { listEmailReminderPreferences, setEmailReminderPreference, sendEmailReminderTest, setEmailReminderDelivery } from "@/lib/email-reminder.functions";
import { InviteButton, InviteFamilyDialog, type InvitationTarget } from "@/components/invite-family-dialog";

export const Route = createFileRoute("/parents")({ head: () => ({ meta: [{ title: "Parents · ITLand" }, { name: "description", content: "Connect parents to their children and manage family account access." }, { property: "og:title", content: "Parents · ITLand" }, { property: "og:description", content: "Manage family connections and parent access." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: ParentsPage });
type LocalParent = { id: string; profile_id?: string | null; full_name: string; email: string | null; phone: string | null; preferred_language: string; active: boolean; children: Student[] };

function ParentsPage() {
  const { isDemo, students, parents, refresh, session } = useWorkspace();
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [consentsLoaded, setConsentsLoaded] = useState(false);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [consentSaving, setConsentSaving] = useState<string | null>(null);
  const [emailAction, setEmailAction] = useState(false);
  const testEmail = useServerFn(sendEmailReminderTest);
  const setDelivery = useServerFn(setEmailReminderDelivery);
  const doTest = async () => { setEmailAction(true); try { await testEmail(); toast.success("Test email accepted. Check your sign-in email inbox."); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not send the test email"); } finally { setEmailAction(false); } };
  const toggleDelivery = async () => { if (!emailEnabled && !window.confirm("Enable reminders for parents whose consent you have recorded?")) return; setEmailAction(true); try { await setDelivery({ data: { enabled: !emailEnabled } }); setEmailEnabled(!emailEnabled); toast.success(emailEnabled ? "Email reminders paused" : "Email reminders enabled"); } catch (error) { toast.error(error instanceof Error ? error.message : "Could not update email reminders"); } finally { setEmailAction(false); } };
  const listConsent = useServerFn(listEmailReminderPreferences);
  const setConsent = useServerFn(setEmailReminderPreference);
  useEffect(() => {
    let active = true; setConsentsLoaded(false); setConsents({}); setEmailEnabled(false);
    if (!session || isDemo) return;
    void listConsent().then(result => { if (active) { setConsents(Object.fromEntries(result.preferences.map(row => [row.parent_id, row.enabled]))); setEmailEnabled(result.enabled); setConsentsLoaded(true); } }).catch(() => { if (active) toast.error("Could not load email reminder consent"); });
    return () => { active = false; };
  }, [session?.user.id, isDemo]);
  const changeConsent = async (parentId: string, enable: boolean) => {
    if (enable && !window.confirm("Has this parent agreed to receive ITLand lesson reminders by email?")) return;
    setConsentSaving(parentId);
    try { await setConsent({ data: { parentId, enabled: enable } }); setConsents(current => ({ ...current, [parentId]: enable })); toast.success(enable ? "Email reminder consent recorded" : "Email reminders disabled"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not update email reminder consent"); }
    finally { setConsentSaving(null); }
  };
  const [extra, setExtra] = useState<LocalParent[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [edits, setEdits] = useState<Record<string, LocalParent>>({});
  const saveFn = useServerFn(saveFamily);
  const [open, setOpen] = useState(false);
  const [inviteTarget, setInviteTarget] = useState<InvitationTarget | null>(null);
  const [form, setForm] = useState({ full_name: "", email: "", phone: "" });
  const [childIds, setChildIds] = useState<string[]>([]);
  const allParents = [...parents, ...extra].map((parent) => edits[parent.id] ?? parent);
  const submit = async () => {
    if (!form.full_name.trim()) { toast.error("Enter the parent’s full name"); return; }
    setSaving(true);
    try {
      if (isDemo) {
        const record = { ...form, id: editingId ?? crypto.randomUUID(), preferred_language: "English", active: true, children: students.filter((student) => childIds.includes(student.id)) };
        if (editingId) setEdits((current) => ({ ...current, [record.id]: record }));
        else setExtra((current) => [...current, record]);
      } else {
        await saveFn({ data: { parentId: editingId, fullName: form.full_name, email: form.email, phone: form.phone, childIds } });
        await refresh();
        if (editingId) { const before = parents.find(parent => parent.id === editingId); if ((before?.email ?? "").trim().toLowerCase() !== form.email.trim().toLowerCase()) setConsents(current => ({ ...current, [editingId]: false })); }
      }
      setOpen(false); setForm({ full_name: "", email: "", phone: "" }); setChildIds([]); toast.success("Parent and family connections saved");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save family"); } finally { setSaving(false); }
  };
  return <AppShell title="Parents"><PageTitle title="Parents & families" description="One account, a clear view of every child." action={<Button onClick={() => { setEditingId(null); setForm({ full_name: "", email: "", phone: "" }); setChildIds([]); setOpen(true); }}><Plus className="size-4" />Add parent</Button>} />
    {!isDemo && <div className="mb-5 rounded-xl border bg-info px-4 py-3 text-sm text-info-foreground">Parents only see children connected to their own account. {consentsLoaded && !emailEnabled && "Email reminder delivery is currently paused, even for parents with consent recorded."}</div>}
    <div className="mb-5 rounded-xl border bg-card p-4"><p className="text-sm font-semibold">Parent email reminders: {consentsLoaded ? (emailEnabled ? "Enabled" : "Paused") : "Loading…"}</p><p className="mt-1 text-xs text-muted-foreground">Send a test to your confirmed sign-in email before enabling delivery. Only parents with recorded consent receive reminders.</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={!consentsLoaded || emailAction} onClick={() => void doTest()}>Send test email</Button><Button size="sm" variant="outline" disabled={!consentsLoaded || emailAction} onClick={() => void toggleDelivery()}>{emailEnabled ? "Pause reminders" : "Enable reminders"}</Button></div></div><div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{allParents.map((parent) => <article key={parent.id} className="rounded-2xl border bg-card p-5 shadow-soft"><div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-full bg-secondary text-xs font-extrabold text-secondary-foreground">{initials(parent.full_name)}</span><div><h2 className="text-sm font-bold">{parent.full_name}</h2><span className={`mt-1 inline-flex items-center gap-1 text-[10px] font-semibold ${parent.profile_id ? "text-success-foreground" : "text-muted-foreground"}`}><span className="size-1.5 rounded-full bg-current" />{parent.profile_id ? "Account connected" : "No account linked"}</span></div></div><div className="mt-5 space-y-2 text-xs text-muted-foreground"><p className="flex items-center gap-2"><Mail className="size-3.5" />{parent.email ?? "No email added"}</p><p className="flex items-center gap-2"><Phone className="size-3.5" />{parent.phone ?? "No phone added"}</p></div><div className="mt-5 border-t pt-4"><p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Connected children</p><div className="mt-3 flex flex-wrap gap-2">{parent.children.map((child) => <span key={child.id} className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1.5 text-[11px] font-semibold"><UserRound className="size-3" />{child.full_name}</span>)}</div></div><div className="mt-4 rounded-lg border p-3"><label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={!!consents[parent.id]} disabled={isDemo || !consentsLoaded || consentSaving === parent.id || !parent.email} onChange={event => void changeConsent(parent.id, event.target.checked)} />Parent agreed to email lesson reminders</label><p className="mt-2 text-[11px] text-muted-foreground">24 hours and 1 hour before a lesson. Consent applies to the current email address.</p></div><div className="mt-5 grid grid-cols-2 gap-2"><InviteButton name={parent.full_name} onClick={() => { if (isDemo) { toast.info("Sign in as the teacher to create invitations"); return; } setInviteTarget({ role: "parent", name: parent.full_name, email: parent.email ?? "", parentId: parent.id }); }} /><Button variant="outline" className="w-full" size="sm" onClick={() => { setEditingId(parent.id); setForm({ full_name: parent.full_name, email: parent.email ?? "", phone: parent.phone ?? "" }); setChildIds(parent.children.map((child) => child.id)); setOpen(true); }}>Manage family</Button></div></article>)}</div>
    {allParents.length === 0 && <div className="rounded-2xl border bg-card py-20 text-center"><UserRound className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 text-sm font-semibold">No connected parents yet</p><p className="mt-1 text-xs text-muted-foreground">Add a parent and link any of your {students.length} students.</p></div>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>{editingId ? "Manage family" : "Add parent"}</DialogTitle><DialogDescription>Connect one parent account to one or more children.</DialogDescription></DialogHeader><div className="space-y-4"><Label>Full name<Input className="mt-2" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} /></Label><Label>Email<Input type="email" className="mt-2" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Label><Label>Phone<Input className="mt-2" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></Label><div><p className="text-sm font-medium">Connected children</p><div className="mt-2 space-y-2">{students.map((student) => <label key={student.id} className="flex items-center gap-2 rounded-lg border p-3 text-xs font-semibold"><input type="checkbox" checked={childIds.includes(student.id)} onChange={(event) => setChildIds((current) => event.target.checked ? [...current, student.id] : current.filter((id) => id !== student.id))} />{student.full_name}</label>)}</div></div></div><DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={saving} onClick={() => void submit()}>{saving ? "Saving…" : "Save family"}</Button></DialogFooter></DialogContent></Dialog>
    <InviteFamilyDialog target={inviteTarget} open={inviteTarget !== null} onOpenChange={(next) => { if (!next) setInviteTarget(null); }} onCreated={refresh} />
  </AppShell>;
}
