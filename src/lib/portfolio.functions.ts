import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { portfolioFormSchema, type PortfolioProject, type HubProject } from "@/lib/portfolio";

// The database functions are installed separately; the generated Supabase types may predate them.
export const listPortfolio = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc("list_portfolio_projects" as never);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as PortfolioProject[];
});
export const listStudentHub = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.rpc("list_student_hub_projects_v3" as never);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as HubProject[];
});
export const savePortfolio = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), project: portfolioFormSchema }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("save_portfolio_project_v3" as never, { _id: data.id, _name: data.project.name, _image_url: data.project.imageUrl, _code_url: data.project.codeUrl, _description: data.project.description, _live_url: data.project.liveUrl || null, _is_public: data.project.isPublic, _project_type: data.project.projectType, _python_source: data.project.pythonSource.trim() ? data.project.pythonSource : null } as never);
    if (error) throw new Error(error.message);
  });
export const deletePortfolio = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("delete_portfolio_project" as never, { _id: data.id } as never);
    if (error) throw new Error(error.message);
  });

export const recordProjectView = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ projectId: z.string().uuid() })).handler(async ({ data, context }) => {
    const { data: inserted, error } = await context.supabase.rpc("record_portfolio_project_view" as never, { _project_id: data.projectId } as never);
    if (error) throw new Error(error.message);
    return inserted as unknown as boolean;
  });

export const getProjectPythonSource = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ projectId: z.string().uuid() })).handler(async ({ data, context }) => {
    const { data: source, error } = await context.supabase.rpc("get_portfolio_python_source" as never, { _id: data.projectId } as never);
    if (error) throw new Error(error.message);
    return source as unknown as string | null;
  });
