import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ParentProgressReportsPage } from "@/components/parent-progress-reports-page";

const records = vi.hoisted(() => {
  const first = { id: "first", full_name: "Maya Example" }, second = { id: "second", full_name: "Sam Example" }, other = { id: "other", full_name: "Unlinked Person" };
  const report = (id: string, student_id: string, published_at: string | null, comments: string) => ({ id, student_id, published_at, comments, cycle_number: 1, conducted_lessons: 5, course_ids: ["coding"], period_start: "2026-06-01", period_end: "2026-06-20", topics_covered: ["Loops"], skills_acquired: ["Problem solving"], projects_completed: ["Game"], strengths: "Creative ideas", areas_for_improvement: "", recommendations: "Keep practicing", next_objectives: "Learn functions" });
  return { first, second, workspace: { role: "parent", session: { user: { id: "parent-user" } }, students: [first, second, other], parents: [{ profile_id: "parent-user", children: [first, second] }], courses: [{ id: "coding", name: "Creative Coding" }], reports: [report("r1", "first", "2026-06-02", "Great effort"), report("r2", "second", "2026-06-03", "Wonderful work"), report("r3", "other", "2026-06-02", "Private report"), report("r4", "first", null, "Draft report")] } };
});
vi.mock("@/components/course-assessments", () => ({ FamilyAssessments: () => null }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => records.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/report-download", () => ({ ReportDownload: ({ report }: { report: { id: string } }) => <button>Download {report.id}</button> }));
afterEach(cleanup);
describe("parent progress reports page", () => {
  it("shows only published reports for linked children and filters by child", () => {
    render(<ParentProgressReportsPage />);
    expect(screen.getByRole("heading", { name: "Progress reports" })).toBeInTheDocument();
    expect(screen.getByText("2 reports")).toBeInTheDocument();
    expect(screen.queryByText("Private report")).not.toBeInTheDocument();
    expect(screen.queryByText("Draft report")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Maya Example", { selector: "span" }));
    expect(screen.getByText("Great effort")).toBeVisible();
    expect(screen.getByText("Download r1")).toBeVisible();
    expect(screen.getAllByText("Creative Coding")[0]).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Viewing reports" }), { target: { value: records.second.id } });
    expect(screen.queryByText("Maya Example", { selector: "span" })).not.toBeInTheDocument();
    expect(screen.getByText("Sam Example", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("1 report")).toBeInTheDocument();
    expect(screen.queryByText("Download r1")).not.toBeInTheDocument();
  });
  it("shows a helpful message when no children are linked", () => {
    const old = records.workspace.parents; records.workspace.parents = [];
    try { render(<ParentProgressReportsPage />); expect(screen.getByText("No linked children yet")).toBeInTheDocument(); }
    finally { records.workspace.parents = old; }
  });
  it("shows an empty state for children without published reports", () => {
    const old = records.workspace.reports; records.workspace.reports = [];
    try { render(<ParentProgressReportsPage />); expect(screen.getByText("No published progress reports yet")).toBeInTheDocument(); }
    finally { records.workspace.reports = old; }
  });
});
