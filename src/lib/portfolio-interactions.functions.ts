import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { InteractionState } from "@/components/project-interactions";
const uuid = z.string().uuid();
export const getProjectInteractions = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ projectId: uuid })).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("get_portfolio_interactions" as never, { _project_id: data.projectId } as never);
  if (result.error) throw new Error(result.error.message);
  return result.data as unknown as InteractionState;
});
export const setProjectLike = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ projectId: uuid, liked: z.boolean() })).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("set_portfolio_like" as never, { _project_id: data.projectId, _liked: data.liked } as never);
  if (result.error) throw new Error(result.error.message);
});
export const postProjectComment = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: uuid, projectId: uuid, body: z.string().trim().min(1).max(1000) })).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("post_portfolio_comment" as never, { _id: data.id, _project_id: data.projectId, _body: data.body } as never);
  if (result.error) throw new Error(result.error.message);
});
export const deleteProjectComment = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator(z.object({ id: uuid, projectId: uuid })).handler(async ({ data, context }) => {
  const result = await context.supabase.rpc("delete_portfolio_comment" as never, { _id: data.id, _project_id: data.projectId } as never);
  if (result.error) throw new Error(result.error.message);
});
