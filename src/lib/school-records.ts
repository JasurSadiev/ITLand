import type { Database } from "@/integrations/supabase/types";

type Payment = Database["public"]["Tables"]["payments"]["Row"];
type LessonRecord = { student_id: string; status: string; scheduled_start_at: string };

export function reportCycles(lessons: LessonRecord[], studentId: string) {
  const completed = lessons.filter((lesson) => lesson.student_id === studentId && lesson.status === "conducted").sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at));
  return Array.from({ length: Math.max(1, Math.ceil(completed.length / 5)) }, (_, index) => ({ cycle: index + 1, lessons: completed.slice(index * 5, index * 5 + 5) }));
}

export function paymentTotals(payments: Payment[], currency: string, month: string) {
  const rows = payments.filter((payment) => payment.currency === currency);
  return {
    revenue: rows.filter((payment) => payment.status === "paid" && payment.payment_date.startsWith(month)).reduce((sum, payment) => sum + payment.amount, 0),
    outstanding: rows.filter((payment) => payment.status === "pending" || payment.status === "overdue").reduce((sum, payment) => sum + payment.amount, 0),
    recorded: rows.filter((payment) => payment.status === "paid").reduce((sum, payment) => sum + payment.amount, 0),
  };
}

export function safeProjectLink(value: string): string | null {
  try { const url = new URL(value); return url.protocol === "http:" || url.protocol === "https:" ? url.href : null; } catch { return null; }
}

export function csvCell(value: string | number) {
  const text = String(value);
  return `"${(/^[=+@\-\t\r]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`;
}