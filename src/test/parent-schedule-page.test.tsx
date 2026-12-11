import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ParentSchedulePage } from "@/components/parent-schedule-page";

const records = vi.hoisted(() => {
  const first = { id: "a674a73d-6b02-4bc0-840a-2364eefc5be3", full_name: "Maya Example" };
  const second = { id: "a674a73d-6b02-4bc0-840a-2364eefc5be4", full_name: "Sam Example" };
  const other = { id: "a674a73d-6b02-4bc0-840a-2364eefc5be5", full_name: "Other Person" };
  const time = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();
  const lesson = (id: string, student: string, course: string, offset: number, status: string) => ({ id, student_id: student, course_id: course, scheduled_start_at: time(offset), scheduled_end_at: time(offset + 1), status });
  return { first, second, other, workspace: { role: "parent", session: { user: { id: "parent-user" } }, students: [first, second, other], parents: [{ profile_id: "parent-user", children: [first, second] }], courses: [{ id: "coding", name: "Creative Coding" }, { id: "robotics", name: "Robotics" }, { id: "other", name: "Private Other Lesson" }], lessons: [lesson("next", first.id, "coding", 48, "upcoming"), lesson("soon", second.id, "robotics", 2, "upcoming"), lesson("past", first.id, "coding", -48, "conducted"), lesson("other", other.id, "other", 48, "upcoming")] } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => records.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/lesson-actions", () => ({ LessonChangeDialogs: ({ open, mode }: { open: boolean; mode: string }) => open ? <div role="dialog">{mode} dialog</div> : null }));
afterEach(cleanup);
describe("parent schedule page", () => {
  it("shows linked children only and filters their lessons", () => {
    render(<ParentSchedulePage />);
    expect(screen.getByRole("heading", { name: "Schedule" })).toBeInTheDocument();
    expect(screen.queryByText("Private Other Lesson")).not.toBeInTheDocument();
    expect(screen.getByText("Robotics")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Viewing schedule" }), { target: { value: records.first.id } });
    expect(screen.queryByText("Robotics")).not.toBeInTheDocument();
    expect(screen.getAllByText("Creative Coding")).toHaveLength(2);
  });
  it("allows changes only to qualifying upcoming lessons", () => {
    render(<ParentSchedulePage />);
    const upcoming = screen.getByRole("heading", { name: "Upcoming lessons" }).closest("section")!;
    const buttons = within(upcoming).getAllByRole("button", { name: "Reschedule" });
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toBeDisabled();
    expect(buttons[1]).toBeEnabled();
    fireEvent.click(buttons[1]!);
    expect(screen.getByRole("dialog")).toHaveTextContent("reschedule dialog");
    const history = screen.getByRole("heading", { name: "Previous and cancelled lessons" }).closest("section")!;
    expect(within(history).queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
  });
  it("has a helpful empty state when no child is linked", () => {
    const previous = records.workspace.parents; records.workspace.parents = [];
    try { render(<ParentSchedulePage />); expect(screen.getByText("No linked children yet")).toBeInTheDocument(); }
    finally { records.workspace.parents = previous; }
  });
});
