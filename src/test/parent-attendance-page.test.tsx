import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ParentAttendancePage } from "@/components/parent-attendance-page";

const records = vi.hoisted(() => {
  const first = { id: "first", full_name: "Maya Example" }, second = { id: "second", full_name: "Sam Example" }, other = { id: "other", full_name: "Unlinked Person" };
  const lesson = (id: string, student_id: string, course_id: string) => ({ id, student_id, course_id, scheduled_start_at: "2026-06-01T10:00:00Z" });
  const record = (id: string, student_id: string, lesson_id: string, status: string, explanation: string | null = null) => ({ id, student_id, lesson_id, status, explanation, created_at: "2026-06-02T10:00:00Z" });
  return { first, second, workspace: { role: "parent", session: { user: { id: "parent-user" } }, students: [first, second, other], parents: [{ profile_id: "parent-user", children: [first, second] }], courses: [{ id: "coding", name: "Creative Coding" }, { id: "robotics", name: "Robotics" }, { id: "private", name: "Private course" }], lessons: [lesson("l1", "first", "coding"), lesson("l2", "first", "coding"), lesson("l3", "second", "robotics"), lesson("l4", "other", "private")], attendance: [record("r1", "first", "l1", "present"), record("r2", "first", "l2", "late"), record("r3", "second", "l3", "absent", "Not feeling well"), record("r4", "other", "l4", "present", "Private record"), record("r5", "second", "missing", "excused_absence")] } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => records.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);
describe("parent attendance page", () => {
  it("scopes records to linked children and calculates the same attendance rate as the overview", () => {
    render(<ParentAttendancePage />);
    const summary = screen.getByRole("region", {name:"Attendance summary"});
    expect(within(summary).getByText("50%")).toBeInTheDocument();
    expect(within(summary).getByText("Present or late · 2 of 4 recorded")).toBeInTheDocument();
    expect(screen.queryByText("Private course")).not.toBeInTheDocument();
    expect(screen.queryByText("Private record")).not.toBeInTheDocument();
    expect(screen.getByText("Excused absence")).toBeInTheDocument();
    expect(screen.getByText(/Lesson details unavailable/)).toBeInTheDocument();
    expect(screen.getByText("Not feeling well")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", {name:"Viewing attendance"}), {target:{value:records.first.id}});
    expect(within(summary).getByText("100%")).toBeInTheDocument();
    expect(screen.queryByText("Robotics")).not.toBeInTheDocument();
    expect(screen.getByText("2 records")).toBeInTheDocument();
  });
  it("shows an empty state when no child is linked", () => {
    const old = records.workspace.parents; records.workspace.parents = [];
    try { render(<ParentAttendancePage />); expect(screen.getByText("No linked children yet")).toBeInTheDocument(); }
    finally { records.workspace.parents = old; }
  });
  it("does not report zero percent when no attendance is recorded", () => {
    const old = records.workspace.attendance; records.workspace.attendance = [];
    try { render(<ParentAttendancePage />); expect(screen.getByText("No attendance records yet")).toBeInTheDocument(); expect(screen.getByText("—")).toBeInTheDocument(); }
    finally { records.workspace.attendance = old; }
  });
});
