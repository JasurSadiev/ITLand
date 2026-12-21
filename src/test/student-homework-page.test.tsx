import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { StudentHomeworkPage } from "@/components/student-homework-page";

const data = vi.hoisted(() => {
  const student = { id: "student-a", profile_id: "user-a", full_name: "Maya Example" };
  const other = { id: "student-b", profile_id: "user-b", full_name: "Other Person" };
  const item = (id: string, student_id: string, title: string, status: string) => ({ id, student_id, title, status, due_at: "2026-06-20T12:00:00Z", description: "Practice coding", instructions: "Finish the exercise", teacher_feedback: "Nice work", external_links: ["https://example.com/lesson", "javascript:alert(1)"] });
  return { send: vi.fn(), workspace: { role: "student", session: { user: { id: "user-a" } }, students: [student, other], homework: [item("one", student.id, "Creative project", "assigned"), item("two", student.id, "Robot design", "submitted"), item("three", student.id, "Finished work", "completed"), item("other", other.id, "Private homework", "assigned")], submissions: [{ id: "s1", homework_id: "two", student_id: student.id, submitted_at: "2026-06-03T10:00:00Z", comments: "Latest work", links: ["https://example.com/project", "javascript:alert(2)"] }, { id: "s2", homework_id: "two", student_id: student.id, submitted_at: "2026-06-02T10:00:00Z", comments: "Older work", links: [] }, { id: "s3", homework_id: "two", student_id: other.id, submitted_at: "2026-06-04T10:00:00Z", comments: "Wrong student", links: [] }], refresh: vi.fn().mockResolvedValue(undefined) } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => data.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => data.send }));
vi.mock("@/lib/learning.functions", () => ({ submitHomework: vi.fn() }));
afterEach(() => { cleanup(); data.send.mockReset(); data.workspace.refresh.mockReset().mockResolvedValue(undefined); data.workspace.role = "student"; });
describe("student homework", () => {
  it("scopes assignments and latest submissions to the student and allows only safe links", () => {
    render(<StudentHomeworkPage />);
    expect(screen.queryByText("Private homework")).not.toBeInTheDocument();
    const todo = screen.getByRole("heading", { name: "To do" }).closest("section")!;
    const done = screen.getByRole("heading", { name: "Submitted and completed" }).closest("section")!;
    expect(within(todo).getByText("Creative project")).toBeInTheDocument();
    expect(within(done).getByText("Robot design")).toBeInTheDocument();
    fireEvent.click(within(done).getByText("Robot design"));
    expect(screen.getByText("Latest work")).toBeVisible();
    expect(screen.queryByText("Older work")).not.toBeInTheDocument();
    expect(screen.queryByText("Wrong student")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "https://example.com/project" })).toHaveAttribute("rel", "noopener noreferrer");
    expect(document.querySelector('a[href^="javascript:"]')).not.toBeInTheDocument();
    fireEvent.click(within(done).getByText("Finished work"));
    const complete = within(done).getByText("Finished work").closest("details")!;
    expect(within(complete).queryByRole("button", { name: /submit/i })).not.toBeInTheDocument();
  });
  it("validates, submits and refreshes through the existing protected function", async () => {
    data.send.mockResolvedValue("done"); render(<StudentHomeworkPage />);
    fireEvent.click(screen.getByText("Creative project")); fireEvent.click(screen.getByRole("button", { name: "Submit homework" }));
    fireEvent.click(screen.getByRole("button", { name: "Send homework" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Add your work");
    fireEvent.change(screen.getByLabelText("Project link (optional)"), { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: "Send homework" }));
    expect(screen.getByRole("alert")).toHaveTextContent("http or https"); expect(data.send).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Your work"), { target: { value: "My finished project" } });
    fireEvent.change(screen.getByLabelText("Project link (optional)"), { target: { value: "https://example.com/work" } });
    fireEvent.click(screen.getByRole("button", { name: "Send homework" }));
    await waitFor(() => expect(data.workspace.refresh).toHaveBeenCalledOnce());
    expect(data.send).toHaveBeenCalledWith({ data: expect.objectContaining({ homeworkId: "one", comments: "My finished project", links: ["https://example.com/work"] }) });
    expect(screen.getByRole("status")).toHaveTextContent("Your work was submitted");
  });
  it("retries an uncertain submission with the same id and unchanged content", async () => {
    data.send.mockRejectedValueOnce(new Error("Network error")).mockResolvedValueOnce("done"); render(<StudentHomeworkPage />);
    fireEvent.click(screen.getByText("Creative project")); fireEvent.click(screen.getByRole("button", { name: "Submit homework" }));
    fireEvent.change(screen.getByLabelText("Your work"), { target: { value: "My project" } }); fireEvent.click(screen.getByRole("button", { name: "Send homework" }));
    await screen.findByRole("alert"); expect(screen.getByLabelText("Your work")).toBeDisabled();
    const first = data.send.mock.calls[0]![0];
    fireEvent.click(screen.getByRole("button", { name: "Close" })); fireEvent.click(screen.getByRole("button", { name: "Continue submission" }));
    fireEvent.click(screen.getByRole("button", { name: "Retry submission" }));
    await waitFor(() => expect(data.send).toHaveBeenCalledTimes(2)); expect(data.send.mock.calls[1]![0]).toEqual(first);
  });
  it("does not offer submission controls to other roles", () => {
    data.workspace.role = "admin"; render(<StudentHomeworkPage />); fireEvent.click(screen.getByText("Creative project"));
    expect(screen.queryByRole("button", { name: "Submit homework" })).not.toBeInTheDocument();
  });
  it("handles empty and unlinked accounts", () => {
    const items = data.workspace.homework; data.workspace.homework = [];
    try { const result = render(<StudentHomeworkPage />); expect(screen.getByText("No homework yet")).toBeInTheDocument(); result.unmount(); data.workspace.session.user.id = "unknown"; render(<StudentHomeworkPage />); expect(screen.getByText("No student profile linked yet")).toBeInTheDocument(); }
    finally { data.workspace.homework = items; data.workspace.session.user.id = "user-a"; }
  });
});
