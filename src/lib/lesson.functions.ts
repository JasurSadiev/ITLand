import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { lessonStartSchema } from "@/lib/lesson-validation";

const noteSchema = z.string().trim().max(1000).optional();
const lessonIdSchema = z.string().uuid();

export const cancelLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ lessonId: lessonIdSchema, note: noteSchema }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("cancel_lesson_secure", {
      _lesson_id: data.lessonId,
      ...(data.note ? { _note: data.note } : {}),
    });
    if (error) throw new Error(error.message);
    return { lessonId: result };
  });

export const rescheduleLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ lessonId: lessonIdSchema, newStartAt: lessonStartSchema, note: noteSchema }))
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("reschedule_lesson_secure", {
      _lesson_id: data.lessonId,
      _new_start_at: data.newStartAt,
      ...(data.note ? { _note: data.note } : {}),
    });
    if (error) throw new Error(error.message);
    return { replacementLessonId: result };
  });

export const getAvailableSlots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ lessonId: lessonIdSchema, days: z.number().int().min(1).max(60).default(14) }))
  .handler(async ({ data, context }) => {
    const { data: slots, error } = await context.supabase.rpc("get_available_lesson_slots", {
      _lesson_id: data.lessonId,
      _days: data.days,
    });
    if (error) throw new Error(error.message);
    return slots.map((slot) => ({ startAt: new Date(slot.start_at).toISOString(), endAt: new Date(slot.end_at).toISOString() }));
  });

const completionSchema = z.object({
  lessonId: lessonIdSchema,
  topics: z.array(z.string().trim().min(1).max(120)).max(30),
  activities: z.string().trim().max(3000),
  skills: z.array(z.string().trim().min(1).max(120)).max(30),
  performance: z.string().trim().max(1000),
  achievements: z.string().trim().max(2000),
  comments: z.string().trim().max(3000),
  attendance: z.enum(["present", "absent", "late", "excused_absence"]),
  attendanceExplanation: z.string().trim().max(1000),
  packageId: lessonIdSchema.nullable(),
  progressPercent: z.number().int().min(0).max(100),
  publish: z.boolean(),
});

export const completeLesson = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(completionSchema)
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("complete_lesson_secure", {
      _lesson_id: data.lessonId,
      _topics: data.topics,
      _activities: data.activities,
      _skills: data.skills,
      _performance: data.performance,
      _achievements: data.achievements,
      _comments: data.comments,
      _attendance: data.attendance,
      _attendance_explanation: data.attendanceExplanation,
      // The database function accepts NULL for a lesson without a package.
      _package_id: data.packageId as string,
      _progress_percent: data.progressPercent,
      _publish: data.publish,
    });
    if (error) throw new Error(error.message);
    return { lessonId: result };
  });
