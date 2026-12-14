import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { StudentLessonHistoryPage } from "@/components/student-lesson-history-page";

const data = vi.hoisted(() => {
  const student = { id: "student-a", profile_id: "user-a", full_name: "Maya Example" };
  const other = { id: "student-b", profile_id: "user-b", full_name: "Other Person" };
  const time = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();
  const lesson = (id: string, student_id: string, course_id: string, offset: number, status: string) => ({ id, student_id, course_id, scheduled_start_at: time(offset), scheduled_end_at: time(offset + 1), status, notes: "Private teacher note" });
  const report = (lesson_id: string, published_at: string | null, comments: string) => ({ id: `report-${lesson_id}`, lesson_id, published_at, topics_covered: ["Loops"], skills_learned: ["Problem solving"], activities_completed: "Built a game", achievements: null, performance: null, comments });
  return { workspace: { session: { user: { id: "user-a" } }, students: [student, other], courses: [{ id: "coding", name: "Creative Coding" }, { id: "robotics", name: "Robotics" }, { id: "private", name: "Other student's course" }, { id: "future", name: "Future course" }], lessons: [lesson("done", student.id, "coding", -48, "conducted"), lesson("pending", student.id, "robotics", -24, "upcoming"), lesson("cancelled", student.id, "coding", 48, "cancelled"), lesson("future", student.id, "future", 24, "upcoming"), lesson("other", other.id, "private", -48, "conducted")], lessonReports: [report("done", time(-24), "A shared report"), report("pending", null, "Private draft report"), report("other", time(-24), "Other student's report")], attendance: [{ id: "a", lesson_id: "done", student_id: student.id, status: "present" }, { id: "bad", lesson_id: "pending", student_id: other.id, status: "absent" }] } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => data.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);
describe("student lesson history", () => {
  it("shows only own past lessons and changes, published reports and matching attendance", () => {
    render(<StudentLessonHistoryPage />);
    expect(screen.getByRole("heading", { name: "Lesson history" })).toBeInTheDocument();
    expect(screen.getByText("A shared report")).toBeInTheDocument();
    expect(screen.getByText("Attendance: Present")).toBeInTheDocument();
    expect(screen.queryByText("Attendance: Absent")).not.toBeInTheDocument();
    expect(screen.queryByText("Private draft report")).not.toBeInTheDocument();
    expect(screen.queryByText("Other student's report")).not.toBeInTheDocument();
    expect(screen.queryByText("Other student's course")).not.toBeInTheDocument();
    expect(screen.queryByText("Future course")).not.toBeInTheDocument();
    expect(screen.queryByText("Private teacher note")).not.toBeInTheDocument();
    const list = screen.getByRole("heading", { name: "Your lesson history" }).closest("section")!;
    expect(within(list).getByText("Pending")).toBeInTheDocument();
    expect(within(list).getByText("Cancelled")).toBeInTheDocument();
    const summary = screen.getByRole("region", { name: "Lesson history summary" });
    expect(within(summary).getAllByText("1")).toHaveLength(2);
  });
  it("filters by effective status and has a filtered empty state", () => {
    render(<StudentLessonHistoryPage />);
    fireEvent.change(screen.getByRole("combobox", { name: "Lesson status" }), { target: { value: "pending" } });
    expect(screen.getByText("Robotics")).toBeInTheDocument();
    expect(screen.queryByText("Creative Coding")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Lesson status" }), { target: { value: "rescheduled" } });
    expect(screen.getByText("No lessons match this filter")).toBeInTheDocument();
  });
  it("shows an empty history without recorded lessons", () => {
    const original = data.workspace.lessons; data.workspace.lessons = [];
    try { render(<StudentLessonHistoryPage />); expect(screen.getByText("No lesson history yet")).toBeInTheDocument(); }
    finally { data.workspace.lessons = original; }
  });
  it("shows no records when no student profile matches the session", () => {
    const id = data.workspace.session.user.id; data.workspace.session.user.id = "unknown";
    try { render(<StudentLessonHistoryPage />); expect(screen.getByText("No student profile linked yet")).toBeInTheDocument(); expect(screen.queryByText("A shared report")).not.toBeInTheDocument(); }
    finally { data.workspace.session.user.id = id; }
  });
});
