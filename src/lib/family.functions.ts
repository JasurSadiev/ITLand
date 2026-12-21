import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const saveFamily = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ parentId: z.string().uuid().nullable(), fullName: z.string().trim().min(1).max(200), email: z.string().trim().max(320), phone: z.string().trim().max(100), childIds: z.array(z.string().uuid()).max(100) }))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("save_family_secure", { ...(data.parentId ? { _parent_id: data.parentId } : {}), _full_name: data.fullName, _email: data.email, _phone: data.phone, _child_ids: data.childIds });
    if (error) throw new Error(error.message);
    return id;
  });