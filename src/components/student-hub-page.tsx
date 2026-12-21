import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Eye, Sparkles } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { ProjectCard } from "@/components/portfolio-page";
import { PythonRunDialog } from "@/components/python-run-dialog";
import { ConnectedProjectInteractions } from "@/components/connected-project-interactions";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { listStudentHub, recordProjectView } from "@/lib/portfolio.functions";
import { projectTypeLabels, projectTypes, type HubProject, type ProjectType } from "@/lib/portfolio";

type HubSort = "newest" | "liked" | "viewed";
function HubCard({ project, onView, onLikeCountChange }: { project: HubProject; onView: (projectId: string) => Promise<void>; onLikeCountChange: (projectId: string, count: number) => void }) {
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = card.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    let sent = false, inView = false;
    const send = () => {
      if (!sent && inView && document.visibilityState === "visible") {
        sent = true;
        void onView(project.id).catch(() => { sent = false; });
      }
    };
    const observer = new IntersectionObserver((entries) => {
      inView = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.2);
      send();
    }, { threshold: 0.2 });
    observer.observe(node);
    document.addEventListener("visibilitychange", send);
    return () => { observer.disconnect(); document.removeEventListener("visibilitychange", send); };
  }, [project.id, onView]);
  return <div className="relative"><span ref={card} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-4" /><ProjectCard project={project} studentName={project.student_name} canEdit={false} busy={false} onEdit={() => {}} onDelete={() => {}}>{project.has_python && <div className="px-5 pb-3"><PythonRunDialog projectId={project.id} projectName={project.name} /></div>}<p className="flex items-center gap-1 px-5 pb-3 text-xs text-muted-foreground"><Eye className="size-4" />{project.view_count} {project.view_count === 1 ? "student view" : "student views"}</p><ConnectedProjectInteractions projectId={project.id} onLikeCountChange={onLikeCountChange} /></ProjectCard></div>;
}

export function StudentHubPage() {
  const { session, role } = useWorkspace();
  const list = useServerFn(listStudentHub), record = useServerFn(recordProjectView);
  const [projects, setProjects] = useState<HubProject[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [type, setType] = useState<ProjectType | "all">("all"), [sort, setSort] = useState<HubSort>("newest");
  const version = useRef(0);
  const load = useCallback(async () => {
    const current = ++version.current;
    setLoading(true); setProjects([]); setError("");
    try { const rows = await list(); if (current === version.current) setProjects(rows.filter((project) => project.is_public)); }
    catch { if (current === version.current) setError("Could not load the hub. Please try again."); }
    finally { if (current === version.current) setLoading(false); }
  }, [list]);
  useEffect(() => { if (role === "student" && session) void load(); return () => { version.current++; }; }, [load, session?.user.id, role]);
  const onView = useCallback(async (projectId: string) => {
    const current = version.current;
    const added = await record({ data: { projectId } });
    if (added && current === version.current) setProjects((rows) => rows.map((p) => p.id === projectId ? { ...p, view_count: p.view_count + 1 } : p));
  }, [record]);
  const onLikeCountChange = useCallback((projectId: string, count: number) => setProjects((rows) => rows.map((p) => p.id === projectId ? { ...p, like_count: count } : p)), []);
  const visible = useMemo(() => projects.filter((p) => type === "all" || p.project_type === type).sort((a, b) => {
    const difference = sort === "liked" ? b.like_count - a.like_count : sort === "viewed" ? b.view_count - a.view_count : 0;
    return difference || b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id);
  }), [projects, sort, type]);
  return <FamilyShell variant="student" activePage="ITLand Hub"><div><p className="text-xs font-semibold text-primary">STUDENT CABINET</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">ITLand Hub</h1><p className="mt-2 text-sm text-muted-foreground">Discover projects shared by the ITLand student community.</p></div>
    <div className="mt-7 flex flex-wrap gap-4"><label className="text-xs font-semibold text-muted-foreground">Project type<select aria-label="Filter by project type" className="mt-2 block h-10 min-w-40 rounded-xl border bg-card px-3 text-sm text-foreground" value={type} onChange={(e) => setType(e.target.value as ProjectType | "all")}><option value="all">All types</option>{projectTypes.map((option) => <option key={option} value={option}>{projectTypeLabels[option]}</option>)}</select></label><label className="text-xs font-semibold text-muted-foreground">Sort by<select aria-label="Sort projects" className="mt-2 block h-10 min-w-40 rounded-xl border bg-card px-3 text-sm text-foreground" value={sort} onChange={(e) => setSort(e.target.value as HubSort)}><option value="newest">Newest</option><option value="liked">Most liked</option><option value="viewed">Most viewed</option></select></label></div>
    {loading ? <p className="mt-10 text-sm text-muted-foreground" role="status">Loading projects…</p> : error ? <section className="mt-7 rounded-2xl border bg-card p-8 text-center"><p role="alert" className="text-sm">{error}</p><Button className="mt-4" variant="outline" onClick={() => void load()}>Try again</Button></section> : visible.length ? <div className="mt-7 grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">{visible.map((project) => <HubCard key={project.id} project={project} onView={onView} onLikeCountChange={onLikeCountChange} />)}</div> : <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><Sparkles className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">{projects.length ? "No projects in this category" : "No shared projects yet"}</h2><p className="mt-2 text-sm text-muted-foreground">{projects.length ? "Try another project type." : "Students can share projects from their portfolios to inspire the community."}</p></section>}
  </FamilyShell>;
}
