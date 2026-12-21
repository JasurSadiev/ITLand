import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const saveStudentProfile = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ studentId: z.string().uuid(), fullName: z.string().trim().min(1).max(200), email: z.union([z.literal(""), z.string().email()]), phone: z.string().trim().max(100), dateOfBirth: z.union([z.literal(""), z.string().date()]), timezone: z.string().max(100).refine((value) => { try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; } }, "Choose a valid timezone"), language: z.string().trim().min(1).max(100), enrollmentDate: z.string().date(), active: z.boolean(), avatarUrl: z.union([z.literal(""), z.string().url().refine((value) => value.startsWith("https://"), "Use an https photo URL")]), notes: z.string().trim().max(10000) }))
  .handler(async ({ data, context }) => {
    const { data: teacher, error: roleError } = await context.supabase.rpc("is_teacher");
    if (roleError || !teacher) throw new Error("Only the teacher can edit student profiles");
    const { data: student, error } = await context.supabase.from("students").update({ full_name: data.fullName, email: data.email || null, phone: data.phone || null, date_of_birth: data.dateOfBirth || null, timezone: data.timezone, preferred_language: data.language, enrollment_date: data.enrollmentDate, active: data.active, avatar_url: data.avatarUrl || null, internal_notes: data.notes || null, updated_at: new Date().toISOString() }).eq("id", data.studentId).select("id").single();
    if (error) throw new Error(error.message);
    return student.id;
  });