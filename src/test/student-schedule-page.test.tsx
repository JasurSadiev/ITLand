import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { StudentSchedulePage } from "@/components/student-schedule-page";

const records = vi.hoisted(() => {
  const student = { id: "student-a", profile_id: "user-a", full_name: "Maya Example" };
  const other = { id: "student-b", profile_id: "user-b", full_name: "Other Person" };
  const time = (hours: number) => new Date(Date.now() + hours * 3600000).toISOString();
  const lesson = (id: string, studentId: string, course: string, start: number, end: number, status: string, meeting_link: string | null = null) => ({ id, student_id: studentId, course_id: course, scheduled_start_at: time(start), scheduled_end_at: time(end), status, meeting_link, notes: "Private teacher lesson note" });
  return { student, workspace: { session: { user: { id: "user-a" } }, students: [student, other], courses: [{ id: "coding", name: "Creative Coding" }, { id: "robotics", name: "Robotics" }, { id: "private", name: "Other student's course" }], lessons: [lesson("future", student.id, "robotics", 48, 49, "upcoming", "javascript:alert(1)"), lesson("next", student.id, "coding", 24, 25, "upcoming", "https://example.com/classroom"), lesson("past", student.id, "coding", -48, -47, "conducted"), lesson("ended", student.id, "robotics", -4, -3, "upcoming"), lesson("cancelled", student.id, "coding", 72, 73, "cancelled", "https://example.com/cancelled"), lesson("other", other.id, "private", 10, 11, "upcoming", "https://example.com/private")] } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => records.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);
describe("student schedule", () => {
  it("shows only the signed-in student's future schedule in order, with safe classroom links", () => {
    render(<StudentSchedulePage />);
    const next = screen.getByRole("heading", { name: "Your next lesson" }).closest("section")!;
    expect(within(next).getByText("Creative Coding")).toBeInTheDocument();
    expect(within(next).getByRole("link", { name: "Join classroom" })).toHaveAttribute("href", "https://example.com/classroom");
    const more = screen.getByRole("heading", { name: "More upcoming lessons" }).closest("section")!;
    expect(within(more).getByText("Robotics")).toBeInTheDocument();
    expect(within(more).queryByRole("link", { name: "Join classroom" })).not.toBeInTheDocument();
    expect(screen.queryByText("Other student's course")).not.toBeInTheDocument();
    expect(screen.queryByText("Private teacher lesson note")).not.toBeInTheDocument();
    const changes = screen.getByRole("heading", { name: "Schedule changes" }).closest("section")!;
    expect(within(changes).getByText("Cancelled")).toBeInTheDocument();
    expect(within(changes).queryByRole("link", { name: "Join classroom" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(cancel|reschedule)$/i })).not.toBeInTheDocument();
  });
  it("includes an ongoing lesson until its end time", () => {
    const original = records.workspace.lessons;
    records.workspace.lessons = [{ ...original[1]!, scheduled_start_at: new Date(Date.now() - 1800000).toISOString(), scheduled_end_at: new Date(Date.now() + 1800000).toISOString() }];
    try { render(<StudentSchedulePage />); expect(within(screen.getByRole("heading", { name: "Your next lesson" }).closest("section")!).getByText("Creative Coding")).toBeInTheDocument(); }
    finally { records.workspace.lessons = original; }
  });
  it("shows an empty schedule when no lessons are upcoming", () => {
    const original = records.workspace.lessons; records.workspace.lessons = [];
    try { render(<StudentSchedulePage />); expect(screen.getByText(/No upcoming lessons yet/)).toBeInTheDocument(); }
    finally { records.workspace.lessons = original; }
  });
  it("lets students navigate week and month, return to today, and open safe lesson details", () => {
    const original = records.workspace.lessons;
    const start = new Date(Date.now() + 60000).toISOString();
    const end = new Date(Date.now() + 3600000).toISOString();
    records.workspace.lessons = [
      { ...original[1]!, scheduled_start_at: start, scheduled_end_at: end },
      { ...original[5]!, scheduled_start_at: start, scheduled_end_at: end },
    ];
    try {
      render(<StudentSchedulePage />);
      const calendar = screen.getByRole("region", { name: "Lesson calendar" });
      expect(within(calendar).getByRole("button", { name: "Week" })).toHaveAttribute("aria-pressed", "true");
      expect(within(calendar).queryByRole("button", { name: /Other student's course/ })).not.toBeInTheDocument();
      fireEvent.click(within(calendar).getByRole("button", { name: /Creative Coding.*upcoming/ }));
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByRole("link", { name: "Join classroom" })).toHaveAttribute("href", "https://example.com/classroom");
      expect(within(dialog).queryByText("Private teacher lesson note")).not.toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
      fireEvent.click(within(calendar).getByRole("button", { name: "Next week" }));
      expect(within(calendar).queryByRole("button", { name: /Creative Coding.*upcoming/ })).not.toBeInTheDocument();
      fireEvent.click(within(calendar).getByRole("button", { name: "Today" }));
      expect(within(calendar).getByRole("button", { name: /Creative Coding.*upcoming/ })).toBeInTheDocument();
      fireEvent.click(within(calendar).getByRole("button", { name: "Month" }));
      expect(within(calendar).getByRole("button", { name: "Month" })).toHaveAttribute("aria-pressed", "true");
      expect(within(calendar).getByLabelText("Month calendar")).toBeInTheDocument();
      fireEvent.click(within(calendar).getByRole("button", { name: "Next month" }));
      fireEvent.click(within(calendar).getByRole("button", { name: "Previous month" }));
      expect(within(calendar).getByRole("button", { name: /Creative Coding.*upcoming/ })).toBeInTheDocument();
    } finally { records.workspace.lessons = original; }
  });
  it("does not offer unsafe classroom links in calendar details", () => {
    const original = records.workspace.lessons;
    records.workspace.lessons = [{ ...original[0]!, scheduled_start_at: new Date(Date.now() + 60000).toISOString(), scheduled_end_at: new Date(Date.now() + 3600000).toISOString() }];
    try {
      render(<StudentSchedulePage />);
      const calendar = screen.getByRole("region", { name: "Lesson calendar" });
      fireEvent.click(within(calendar).getByRole("button", { name: /Robotics.*upcoming/ }));
      expect(within(screen.getByRole("dialog")).queryByRole("link", { name: "Join classroom" })).not.toBeInTheDocument();
    } finally { records.workspace.lessons = original; }
  });
  it("does not show other students when the account has no linked profile", () => {
    const id = records.workspace.session.user.id; records.workspace.session.user.id = "unknown";
    try { render(<StudentSchedulePage />); expect(screen.getByText("No student profile linked yet")).toBeInTheDocument(); expect(screen.queryByText("Creative Coding")).not.toBeInTheDocument(); }
    finally { records.workspace.session.user.id = id; }
  });
});
