import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const uuid = z.string().uuid();
const projectLink = z.string().url().refine((value) => /^https?:\/\//i.test(value), "Use an http or https link");

export const assignHomework = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ studentId: uuid, title: z.string().trim().min(1).max(200), instructions: z.string().trim().max(5000), dueAt: z.string().datetime({ offset: true }) }))
  .handler(async ({ data, context }) => {
    const { data: teacher, error: roleError } = await context.supabase.rpc("is_teacher");
    if (roleError || !teacher) throw new Error("Only the teacher can assign homework");
    const { data: item, error } = await context.supabase.from("homework").insert({ student_id: data.studentId, title: data.title, instructions: data.instructions, due_at: data.dueAt }).select("id").single();
    if (error) throw new Error(error.message);
    return item.id;
  });

export const submitHomework = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ homeworkId: uuid, submissionId: uuid, comments: z.string().trim().max(5000), links: z.array(projectLink).max(10) }))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("submit_homework_secure", { _homework_id: data.homeworkId, _submission_id: data.submissionId, _comments: data.comments, _links: data.links });
    if (error) throw new Error(error.message);
    return id;
  });

export const reviewHomework = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ homeworkId: uuid, feedback: z.string().trim().max(5000), complete: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("review_homework_secure", { _homework_id: data.homeworkId, _feedback: data.feedback, _complete: data.complete });
    if (error) throw new Error(error.message);
    return id;
  });

export const saveProgressReport = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ studentId: uuid, cycle: z.number().int().min(1), publish: z.boolean(), content: z.object({ strengths: z.string().trim().max(5000), improvements: z.string().trim().max(5000), recommendations: z.string().trim().max(5000), objectives: z.string().trim().max(5000), comments: z.string().trim().max(5000) }) }))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("save_progress_report_secure", { _student_id: data.studentId, _cycle: data.cycle, _content: data.content, _publish: data.publish });
    if (error) throw new Error(error.message);
    return id;
  });