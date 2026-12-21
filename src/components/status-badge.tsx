import type { Lesson } from "@/lib/demo-data";

export function StatusBadge({ status, changedBy }: { status: Lesson["status"] | "paid" | "pending_payment" | "active" | "submitted" | "assigned" | "in_progress"; changedBy?: Lesson["changed_by_role"] }) {
  const labels: Record<string, string> = {
    upcoming: "Upcoming", conducted: "Conducted", pending: "Pending", cancelled: changedBy === "parent" ? "Cancelled by parent" : changedBy === "admin" ? "Cancelled by teacher" : "Cancelled", rescheduled: changedBy === "parent" ? "Rescheduled by parent" : changedBy === "admin" ? "Rescheduled by teacher" : "Rescheduled", paid: "Paid", pending_payment: "Pending", active: "Active", submitted: "Submitted", assigned: "Assigned", in_progress: "In progress",
  };
  const styles: Record<string, string> = {
    upcoming: "bg-info text-info-foreground", conducted: "bg-success text-success-foreground", pending: "bg-warning text-warning-foreground", cancelled: "bg-muted text-muted-foreground", rescheduled: "bg-secondary text-secondary-foreground", paid: "bg-success text-success-foreground", pending_payment: "bg-warning text-warning-foreground", active: "bg-success text-success-foreground", submitted: "bg-success text-success-foreground", assigned: "bg-info text-info-foreground", in_progress: "bg-warning text-warning-foreground",
  };
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${styles[status] ?? "bg-muted text-muted-foreground"}`}><span className="size-1.5 rounded-full bg-current opacity-60" />{labels[status] ?? status}</span>;
}
