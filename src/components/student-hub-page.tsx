import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { ProjectCard } from "@/components/portfolio-page";
import { ConnectedProjectInteractions } from "@/components/connected-project-interactions";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { listStudentHub } from "@/lib/portfolio.functions";
import type { HubProject } from "@/lib/portfolio";

export function StudentHubPage() {
  const { session, role } = useWorkspace();
  const list = useServerFn(listStudentHub);
  const [projects, setProjects] = useState<HubProject[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const version = useRef(0);
  const load = useCallback(async () => {
    const current = ++version.current;
    setLoading(true); setProjects([]); setError("");
    try { const rows = await list(); if (current === version.current) setProjects(rows.filter((project) => project.is_public)); }
    catch { if (current === version.current) setError("Could not load the hub. Please try again."); }
    finally { if (current === version.current) setLoading(false); }
  }, [list]);
  useEffect(() => { if (role === "student" && session) void load(); return () => { version.current++; }; }, [load, session?.user.id, role]);
  return <FamilyShell variant="student" activePage="ITLand Hub"><div><p className="text-xs font-semibold text-primary">STUDENT CABINET</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">ITLand Hub</h1><p className="mt-2 text-sm text-muted-foreground">Discover projects shared by the ITLand student community.</p></div>
    {loading ? <p className="mt-10 text-sm text-muted-foreground" role="status">Loading projects…</p> : error ? <section className="mt-7 rounded-2xl border bg-card p-8 text-center"><p role="alert" className="text-sm">{error}</p><Button className="mt-4" variant="outline" onClick={() => void load()}>Try again</Button></section> : projects.length ? <div className="mt-7 grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">{projects.map((project) => <ProjectCard key={project.id} project={project} studentName={project.student_name} canEdit={false} busy={false} onEdit={() => {}} onDelete={() => {}}><ConnectedProjectInteractions projectId={project.id} /></ProjectCard>)}</div> : <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><Sparkles className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No shared projects yet</h2><p className="mt-2 text-sm text-muted-foreground">Students can share projects from their portfolios to inspire the community.</p></section>}
  </FamilyShell>;
}
