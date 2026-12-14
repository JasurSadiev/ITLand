import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { StudentProgressPage } from "@/components/student-progress-page";

const data = vi.hoisted(() => {
  const report = (id: string, student_id: string, published_at: string | null, strengths: string) => ({ id, student_id, published_at, strengths, cycle_number: 1, conducted_lessons: 5, course_ids: ["coding"], period_start: "2026-01-01", period_end: "2026-02-01", topics_covered: ["Loops"], skills_acquired: ["Problem solving"], projects_completed: [], areas_for_improvement: null, recommendations: null, next_objectives: null, comments: null });
  return { workspace: { session: { user: { id: "user-a" } }, students: [{ id: "student-a", profile_id: "user-a" }, { id: "student-b", profile_id: "user-b" }], courses: [{ id: "coding", name: "Creative Coding" }, { id: "other", name: "Private Course" }], enrollments: [{ id: "a", student_id: "student-a", course_id: "coding", active: true, progress_percent: 45, started_at: "2026-01-01" }, { id: "b", student_id: "student-b", course_id: "other", active: true, progress_percent: 99, started_at: "2026-01-01" }], lessons: [{ id: "1", student_id: "student-a", status: "conducted" }, { id: "2", student_id: "student-a", status: "cancelled" }, { id: "3", student_id: "student-b", status: "conducted" }], reports: [report("a", "student-a", "2026-02-01", "Creative work"), report("draft", "student-a", null, "Private draft"), report("other", "student-b", "2026-02-02", "Other student private report")] } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => data.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/report-download", () => ({ ReportDownload: () => <button>Download PDF</button> }));
afterEach(cleanup);
describe("student progress", () => {
  it("shows own recorded progress and only own published reports", () => {
    render(<StudentProgressPage />);
    expect(screen.getByRole("heading", { name: "My progress" })).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Creative Coding progress" })).toHaveAttribute("aria-valuenow", "45");
    const summary = screen.getByRole("region", { name: "Progress summary" });
    expect(within(summary).getAllByText("1")).toHaveLength(3);
    expect(screen.getByText("Creative work")).toBeInTheDocument();
    expect(screen.getByText("Loops")).toBeInTheDocument();
    expect(screen.getByText("Problem solving")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download PDF", hidden: true })).toBeInTheDocument();
    expect(screen.queryByText("Private draft")).not.toBeInTheDocument();
    expect(screen.queryByText("Other student private report")).not.toBeInTheDocument();
    expect(screen.queryByText("Private Course")).not.toBeInTheDocument();
  });
  it("shows helpful empty states", () => {
    const enrollments = data.workspace.enrollments, reports = data.workspace.reports;
    data.workspace.enrollments = []; data.workspace.reports = [];
    try { render(<StudentProgressPage />); expect(screen.getByText("No course progress yet")).toBeInTheDocument(); expect(screen.getByText("No published progress reports yet")).toBeInTheDocument(); }
    finally { data.workspace.enrollments = enrollments; data.workspace.reports = reports; }
  });
  it("does not show records without a linked profile", () => {
    const id = data.workspace.session.user.id; data.workspace.session.user.id = "unlinked";
    try { render(<StudentProgressPage />); expect(screen.getByText("No student profile linked yet")).toBeInTheDocument(); expect(screen.queryByText("Creative work")).not.toBeInTheDocument(); expect(screen.queryByText("Creative Coding")).not.toBeInTheDocument(); }
    finally { data.workspace.session.user.id = id; }
  });
});
