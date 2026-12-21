import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ParentHomeworkPage } from "@/components/parent-homework-page";

const records = vi.hoisted(() => {
  const first = { id: "first", full_name: "Maya Example" }, second = { id: "second", full_name: "Sam Example" }, other = { id: "other", full_name: "Unlinked Person" };
  const item = (id: string, student_id: string, title: string, status: string) => ({ id, student_id, title, status, due_at: "2026-06-20T12:00:00Z", description: "Practice coding", instructions: "Finish the exercise", teacher_feedback: "Nice work", external_links: ["https://example.com/lesson", "javascript:alert(1)"] });
  return { first, second, workspace: { role: "parent", session: { user: { id: "parent-user" } }, students: [first, second, other], parents: [{ profile_id: "parent-user", children: [first, second] }], homework: [item("one", "first", "Creative project", "assigned"), item("two", "second", "Robot design", "submitted"), item("three", "other", "Private homework", "completed")], submissions: [{ id: "s1", homework_id: "two", student_id: "second", submitted_at: "2026-06-03T10:00:00Z", comments: "Latest work", links: ["https://example.com/project", "javascript:alert(2)"] }, { id: "s2", homework_id: "two", student_id: "second", submitted_at: "2026-06-02T10:00:00Z", comments: "Older work", links: [] }, { id: "s3", homework_id: "two", student_id: "other", submitted_at: "2026-06-04T10:00:00Z", comments: "Wrong student", links: [] }] } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => records.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);
describe("parent homework page", () => {
  it("limits assignments to linked children, groups them and filters by child", () => {
    render(<ParentHomeworkPage />);
    expect(screen.getByRole("heading", {name:"Homework"})).toBeInTheDocument();
    expect(screen.queryByText("Private homework")).not.toBeInTheDocument();
    const active = screen.getByRole("heading", {name:"To do"}).closest("section")!;
    const finished = screen.getByRole("heading", {name:"Submitted and completed"}).closest("section")!;
    expect(within(active).getByText("Creative project")).toBeInTheDocument();
    expect(within(finished).getByText("Robot design")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Robot design"));
    expect(screen.getByText("Latest work")).toBeVisible();
    expect(screen.queryByText("Older work")).not.toBeInTheDocument();
    expect(screen.queryByText("Wrong student")).not.toBeInTheDocument();
    expect(screen.getByRole("link", {name:"https://example.com/project"})).toHaveAttribute("rel", "noopener noreferrer");
    expect(document.querySelector('a[href^="javascript:"]')).not.toBeInTheDocument();
    expect(screen.queryByRole("button", {name:/submit homework/i})).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", {name:"Viewing homework"}), {target:{value:records.first.id}});
    expect(screen.queryByText("Robot design")).not.toBeInTheDocument();
    expect(screen.getByText("Creative project")).toBeInTheDocument();
  });
  it("shows an empty state when no child is linked", () => {
    const old = records.workspace.parents; records.workspace.parents = [];
    try { render(<ParentHomeworkPage />); expect(screen.getByText("No linked children yet")).toBeInTheDocument(); }
    finally { records.workspace.parents = old; }
  });
  it("shows an empty state when there are no assignments", () => {
    const old = records.workspace.homework; records.workspace.homework = [];
    try { render(<ParentHomeworkPage />); expect(screen.getByText("No homework yet")).toBeInTheDocument(); }
    finally { records.workspace.homework = old; }
  });
});
