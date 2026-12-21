import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const recordPayment = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(z.object({ recordId: z.string().uuid(), studentId: z.string().uuid(), amount: z.number().finite().min(0).max(9999999999.99), currency: z.enum(["USD", "EUR", "GBP", "UAH", "PLN"]), date: z.string().date(), method: z.enum(["Bank transfer", "Card", "Cash", "Other"]), status: z.enum(["paid", "pending", "overdue", "refunded"]), reference: z.string().trim().max(300), notes: z.string().trim().max(3000), packageId: z.string().uuid().nullable(), newPackage: z.object({ name: z.string().trim().min(1).max(200), lessons: z.number().int().min(1).max(10000), expiration: z.string().date().nullable() }).nullable() }))
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("record_payment_secure", {
      _record_id: data.recordId, _student_id: data.studentId, _amount: data.amount, _currency: data.currency, _payment_date: data.date, _method: data.method, _status: data.status, _reference: data.reference, _notes: data.notes,
      ...(data.packageId ? { _package_id: data.packageId } : {}),
      ...(data.newPackage ? { _package_name: data.newPackage.name, _lessons: data.newPackage.lessons, ...(data.newPackage.expiration ? { _expiration: data.newPackage.expiration } : {}) } : {}),
    });
    if (error) throw new Error(error.message);
    return id;
  });