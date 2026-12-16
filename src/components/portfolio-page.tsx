import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Code2, ExternalLink, FolderOpen, ImageOff, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/app-shell";
import { FamilyShell } from "@/components/family-shell";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { safeProjectLink } from "@/lib/school-records";
import { portfolioFormSchema, projectTypeLabels, projectTypes, type PortfolioForm, type PortfolioProject, type ProjectType } from "@/lib/portfolio";
import { deletePortfolio, listPortfolio, savePortfolio } from "@/lib/portfolio.functions";
import { ConnectedProjectInteractions } from "@/components/connected-project-interactions";

const blank: PortfolioForm = { name: "", imageUrl: "", codeUrl: "", description: "", liveUrl: "", isPublic: false, projectType: "other" };
type Variant = "student" | "parent" | "teacher";

export function PortfolioPage({ variant }: { variant: Variant }) {
  const { students, parents, session, role } = useWorkspace();
  const list = useServerFn(listPortfolio), save = useServerFn(savePortfolio), remove = useServerFn(deletePortfolio);
  const [projects, setProjects] = useState<PortfolioProject[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [filter, setFilter] = useState("all"), [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [form, setForm] = useState<PortfolioForm>(blank), [editing, setEditing] = useState<PortfolioProject | null>(null);
  const [formError, setFormError] = useState("");
  const requestId = useRef<string | null>(null), loadVersion = useRef(0);
  const ownStudent = role === "student" && session ? students.find((student) => student.profile_id === session.user.id) : undefined;
  const accessible = variant === "student" ? (ownStudent ? [ownStudent] : []) : variant === "parent" && role === "parent" ? students.filter((student) => parents.some((parent) => parent.profile_id === session?.user.id && parent.children.some((child) => child.id === student.id))) : role === "admin" ? students : [];
  const canEdit = variant === "student" && role === "student" && !!ownStudent;
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    setLoading(true); setError(""); setProjects([]);
    try { const result = await list(); if (version === loadVersion.current) setProjects(result); }
    catch { if (version === loadVersion.current) setError("Could not load portfolios. Please try again."); }
    finally { if (version === loadVersion.current) setLoading(false); }
  }, [list]);
  useEffect(() => { void load(); return () => { loadVersion.current++; }; }, [load, session?.user.id, role]);
  const visible = projects.filter((project) => accessible.some((student) => student.id === project.student_id) && (filter === "all" || project.student_id === filter));
  function create() { requestId.current = crypto.randomUUID(); setEditing(null); setForm(blank); setFormError(""); setOpen(true); }
  function edit(project: PortfolioProject) { requestId.current = project.id; setEditing(project); setForm({ name: project.name, imageUrl: project.image_url, codeUrl: project.code_url, description: project.description, liveUrl: project.live_url ?? "", isPublic: project.is_public, projectType: project.project_type ?? "other" }); setFormError(""); setOpen(true); }
  async function submit() {
    const parsed = portfolioFormSchema.safeParse({ ...form, liveUrl: form.liveUrl.trim() });
    if (!parsed.success) { setFormError(parsed.error.issues[0]?.message ?? "Check your project details"); return; }
    if (!requestId.current || !canEdit) return;
    setBusy(true); setFormError("");
    try { await save({ data: { id: requestId.current, project: parsed.data } }); setOpen(false); toast.success(editing ? "Project updated" : "Project published"); await load(); }
    catch (err) { setFormError(err instanceof Error ? err.message : "Could not save project. Please try again."); }
    finally { setBusy(false); }
  }
  async function deleteProject(project: PortfolioProject) {
    if (!canEdit || !window.confirm(`Remove “${project.name}” from your portfolio?`)) return;
    setBusy(true);
    try { await remove({ data: { id: project.id } }); toast.success("Project removed"); await load(); }
    catch { toast.error("Could not remove project. Please try again."); }
    finally { setBusy(false); }
  }
  const content = <><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-xs font-semibold text-primary">{variant === "student" ? "STUDENT CABINET" : variant === "parent" ? "FAMILY CABINET" : "TEACHER WORKSPACE"}</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">{variant === "student" ? "My portfolio" : "Student portfolios"}</h1><p className="mt-2 text-sm text-muted-foreground">{variant === "student" ? "Share the projects you’re proud of with your teacher and parents." : variant === "parent" ? "Explore the projects your children have shared." : "Explore projects shared by your students."}</p></div>{canEdit && <Button onClick={create}><Plus className="size-4" />Add project</Button>}</div>
    {variant !== "student" && accessible.length > 0 && <label className="mt-7 block w-fit text-xs font-semibold text-muted-foreground">Student<select aria-label="Filter by student" value={filter} onChange={(event) => setFilter(event.target.value)} className="mt-2 block h-10 min-w-52 rounded-xl border bg-card px-3 text-sm text-foreground"><option value="all">All students</option>{accessible.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></label>}
    {accessible.length === 0 ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><FolderOpen className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">{variant === "student" ? "No student profile linked yet" : variant === "parent" ? "No linked children yet" : "No students yet"}</h2><p className="mt-2 text-sm text-muted-foreground">{variant === "teacher" ? "Student projects will appear here once shared." : "Ask your teacher to connect your account."}</p></section> : loading ? <p className="mt-10 text-sm text-muted-foreground" role="status">Loading projects…</p> : error ? <section className="mt-7 rounded-2xl border bg-card p-8 text-center"><p role="alert" className="text-sm">{error}</p><Button className="mt-4" variant="outline" onClick={() => void load()}>Try again</Button></section> : visible.length === 0 ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><FolderOpen className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No projects yet</h2><p className="mt-2 text-sm text-muted-foreground">{canEdit ? "Add your first project to start your portfolio." : "Projects will appear here when they’re shared."}</p></section> : <div className="mt-7 grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">{visible.map((project) => <ProjectCard key={project.id} project={project} studentName={variant === "student" ? undefined : accessible.find((student) => student.id === project.student_id)?.full_name} canEdit={canEdit && ownStudent?.id === project.student_id} busy={busy} onEdit={() => edit(project)} onDelete={() => void deleteProject(project)}>{variant === "teacher" && <ConnectedProjectInteractions projectId={project.id} canInteract={false} />}</ProjectCard>)}</div>}
    <Dialog open={open} onOpenChange={(next) => { if (!busy) setOpen(next); }}><DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{editing ? "Edit project" : "Add a project"}</DialogTitle><DialogDescription>Your teacher and linked parents can see all your projects. If you share to ITLand Hub, all signed-in students can see the project and your name.</DialogDescription></DialogHeader><form onSubmit={(event) => { event.preventDefault(); void submit(); }} className="space-y-4"><Label>Project name<Input required maxLength={160} className="mt-2" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="My creative project" /></Label><Label>Project type<select aria-label="Project type" className="mt-2 block h-10 w-full rounded-xl border bg-card px-3 text-sm" value={form.projectType} onChange={(event) => setForm({ ...form, projectType: event.target.value as ProjectType })}>{projectTypes.map((type) => <option key={type} value={type}>{projectTypeLabels[type]}</option>)}</select></Label><Label>Image link<Input required type="url" maxLength={2048} className="mt-2" value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} placeholder="https://example.com/image.png" /></Label><Label>Code link<Input required type="url" maxLength={2048} className="mt-2" value={form.codeUrl} onChange={(event) => setForm({ ...form, codeUrl: event.target.value })} placeholder="https://github.com/..." /></Label><Label>Description<Textarea required maxLength={5000} className="mt-2" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What did you create and learn?" /></Label><Label>Live version link <span className="font-normal text-muted-foreground">(optional)</span><Input type="url" maxLength={2048} className="mt-2" value={form.liveUrl} onChange={(event) => setForm({ ...form, liveUrl: event.target.value })} placeholder="https://..." /></Label><label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-secondary/30 p-4"><input type="checkbox" checked={form.isPublic} onChange={(event) => setForm({ ...form, isPublic: event.target.checked })} className="mt-0.5 size-4 accent-primary" /><span><span className="block text-sm font-bold">Public — share to ITLand Hub</span><span className="mt-1 block text-xs leading-relaxed text-muted-foreground">All signed-in students can see this project, your name, and its links. Leave unchecked to keep it private from other students.</span></span></label>{formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}<DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Publish project"}</Button></DialogFooter></form></DialogContent></Dialog></>;
  return variant === "teacher" ? <AppShell title="Student portfolios">{content}</AppShell> : <FamilyShell variant={variant} activePage="Portfolio">{content}</FamilyShell>;
}

export function ProjectCard({ project, studentName, canEdit, busy, onEdit, onDelete, children }: { project: PortfolioProject; studentName?: string | undefined; canEdit: boolean; busy: boolean; onEdit: () => void; onDelete: () => void; children?: React.ReactNode }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [project.image_url]);
  const image = safeProjectLink(project.image_url), code = safeProjectLink(project.code_url), live = project.live_url && safeProjectLink(project.live_url);
  return <article className="overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="grid aspect-[16/9] place-items-center overflow-hidden bg-secondary">{image && !failed ? <img src={image} alt={`Preview of ${project.name}`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="size-full object-cover" /> : <ImageOff className="size-8 text-muted-foreground" aria-label="Image unavailable" />}</div><div className="p-5"><div className="flex items-start justify-between gap-2"><h2 className="break-words font-display text-lg font-bold">{project.name}</h2><span className="shrink-0 rounded-full bg-secondary px-2 py-1 text-[10px] font-semibold text-secondary-foreground">{project.is_public ? "Public in Hub" : "Private"}</span></div>{studentName && <p className="mt-1 text-xs font-semibold text-primary">{studentName}</p>}<p className="mt-2 text-xs font-medium text-muted-foreground">{projectTypeLabels[project.project_type ?? "other"]}</p><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">{project.description}</p><div className="mt-5 flex flex-wrap gap-2">{code && <Button size="sm" variant="outline" asChild><a href={code} target="_blank" rel="noopener noreferrer"><Code2 className="size-4" />View code</a></Button>}{live && <Button size="sm" variant="outline" asChild><a href={live} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" />Live project</a></Button>}</div>{canEdit && <div className="mt-4 flex gap-2 border-t pt-4"><Button size="sm" variant="ghost" disabled={busy} onClick={onEdit}><Pencil className="size-4" />Edit</Button><Button size="sm" variant="ghost" disabled={busy} onClick={onDelete}><Trash2 className="size-4" />Remove</Button></div>}</div>{children}</article>;
}
