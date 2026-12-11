import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ParentLessonReportsPage } from "@/components/parent-lesson-reports-page";

const records = vi.hoisted(() => {
  const first = { id: "first", full_name: "Maya Example" }, second = { id: "second", full_name: "Sam Example" }, other = { id: "other", full_name: "Unlinked Person" };
  const lesson = (id: string, student_id: string, course_id: string) => ({ id, student_id, course_id, scheduled_start_at: "2026-06-01T10:00:00Z" });
  const report = (id: string, lesson_id: string, published_at: string | null, comments: string) => ({ id, lesson_id, published_at, comments, topics_covered: ["Loops"], skills_learned: ["Problem solving"], activities_completed: "Made a game", achievements: null, performance: null });
  return { first, second, workspace: { role: "parent", session: { user: { id: "parent-user" } }, students: [first, second, other], parents: [{ profile_id: "parent-user", children: [first, second] }], courses: [{ id: "coding", name: "Creative Coding" }, { id: "robotics", name: "Robotics" }, { id: "other", name: "Private course" }], lessons: [lesson("one", "first", "coding"), lesson("two", "second", "robotics"), lesson("three", "other", "other"), lesson("draft", "first", "coding")], lessonReports: [report("r1", "one", "2026-06-02", "Great effort"), report("r2", "two", "2026-06-02", "Wonderful work"), report("r3", "three", "2026-06-02", "Private report"), report("r4", "draft", null, "Draft report")] } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => records.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);
describe("parent lesson reports page", () => {
  it("shows only published reports for linked children and filters by child", () => {
    render(<ParentLessonReportsPage />);
    expect(screen.getByRole("heading", {name:"Lesson reports"})).toBeInTheDocument();
    expect(screen.getByText("2 reports")).toBeInTheDocument();
    expect(screen.queryByText("Private course")).not.toBeInTheDocument();
    expect(screen.queryByText("Draft report")).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("Creative Coding"));
    expect(screen.getByText("Great effort")).toBeVisible();
    expect(screen.getAllByText("Loops")[0]).toBeVisible();
    fireEvent.change(screen.getByRole("combobox", {name:"Viewing reports"}), {target:{value:records.second.id}});
    expect(screen.queryByText("Creative Coding")).not.toBeInTheDocument();
    expect(screen.getByText("Robotics")).toBeInTheDocument();
    expect(screen.getByText("1 report")).toBeInTheDocument();
  });
  it("shows an empty state when no child is linked", () => {
    const old = records.workspace.parents; records.workspace.parents = [];
    try { render(<ParentLessonReportsPage />); expect(screen.getByText("No linked children yet")).toBeInTheDocument(); }
    finally { records.workspace.parents = old; }
  });
  it("shows an empty state when no published report is available", () => {
    const old = records.workspace.lessonReports; records.workspace.lessonReports = [];
    try { render(<ParentLessonReportsPage />); expect(screen.getByText("No published lesson reports yet")).toBeInTheDocument(); }
    finally { records.workspace.lessonReports = old; }
  });
});
