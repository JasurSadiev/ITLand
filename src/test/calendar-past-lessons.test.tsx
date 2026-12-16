import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompleteLessonDialog, NewLessonDialog } from "@/components/calendar-dialogs";

const data = vi.hoisted(() => ({
  from: vi.fn(), server: vi.fn().mockResolvedValue({}), refresh: vi.fn().mockResolvedValue(undefined), setLessons: vi.fn(), notifyError: vi.fn(), notifySuccess: vi.fn(),
  workspace: { role: "admin", isDemo: true, session: { user: { id: "teacher" } }, students: [{ id: "s1", full_name: "Sample Student" }], courses: [{ id: "c1", name: "Coding" }], lessons: [] as Array<{ student_id: string; status: string; scheduled_start_at: string }>, enrollments: [{ student_id: "s1", course_id: "c1", progress_percent: 72 }] },
}));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => ({ ...data.workspace, refresh: data.refresh, setLessons: data.setLessons }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => data.server }));
vi.mock("@/lib/lesson.functions", () => ({ completeLesson: {} }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: data.from } }));
vi.mock("sonner", () => ({ toast: { error: data.notifyError, success: data.notifySuccess } }));
afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.clearAllMocks(); data.workspace.lessons = []; data.workspace.isDemo = true; vi.useFakeTimers({ shouldAdvanceTime: true }); vi.setSystemTime(new Date("2026-12-09T12:00:00Z")); });

describe("historical lesson entry", () => {
  it("creates a past pending lesson and opens the report", async () => {
    const onCreated = vi.fn();
    render(<NewLessonDialog open onOpenChange={vi.fn()} historical timezone="UTC" onCreated={onCreated} />);
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "10:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Add lesson & write report" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
    expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ student_id: "s1", course_id: "c1", status: "pending", scheduled_start_at: "2026-12-01T10:00:00.000Z", scheduled_end_at: "2026-12-01T11:00:00.000Z" }));
  });
  it("rejects lessons that have not ended and duplicate starts", async () => {
    data.workspace.lessons = [{ student_id: "s1", status: "conducted", scheduled_start_at: "2026-12-01T10:00:00+00:00" }];
    render(<NewLessonDialog open onOpenChange={vi.fn()} historical timezone="UTC" onCreated={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Add lesson & write report" }));
    expect(data.notifyError).toHaveBeenCalledWith("Choose a lesson that has already ended");
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "10:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Add lesson & write report" }));
    expect(data.notifyError).toHaveBeenCalledWith(expect.stringContaining("already starts"));
    expect(data.setLessons).not.toHaveBeenCalled();
  });
  it("keeps future scheduling future-only", () => {
    render(<NewLessonDialog open onOpenChange={vi.fn()} timezone="UTC" />);
    fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2026-12-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Schedule lesson" }));
    expect(data.notifyError).toHaveBeenCalledWith("Choose a future lesson time");
  });
  it("publishes through the secure completion function without deducting when no package is selected", async () => {
    data.workspace.isDemo = false;
    data.from.mockImplementation((table: string) => ({ select: () => ({ eq: () => table === "lesson_packages" ? Promise.resolve({ data: [], error: null }) : { maybeSingle: () => Promise.resolve({ data: null, error: null }) } }) }));
    const lesson = { id: "l1", student_id: "s1", course_id: "c1", status: "pending" as const, scheduled_start_at: "2026-12-01T10:00:00Z", scheduled_end_at: "2026-12-01T11:00:00Z" };
    render(<CompleteLessonDialog open lesson={lesson} onOpenChange={vi.fn()} />);
    await waitFor(() => expect(data.from).toHaveBeenCalledWith("lesson_reports"));
    fireEvent.change(screen.getByLabelText("Topics covered"), { target: { value: "Loops, Debugging" } });
    fireEvent.change(screen.getByLabelText(/Lesson package/), { target: { value: "none" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish & mark conducted" }));
    await waitFor(() => expect(data.server).toHaveBeenCalledWith({ data: expect.objectContaining({ lessonId: "l1", topics: ["Loops", "Debugging"], packageId: null, progressPercent: 72, publish: true }) }));
  });
  it("starts with recorded progress and requires an explicit package choice to publish", async () => {
    const lesson = { id: "l1", student_id: "s1", course_id: "c1", status: "pending" as const, scheduled_start_at: "2026-12-01T10:00:00Z", scheduled_end_at: "2026-12-01T11:00:00Z" };
    render(<CompleteLessonDialog open lesson={lesson} onOpenChange={vi.fn()} />);
    expect(screen.getByText("Course progress · 72%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Publish & mark conducted" }));
    expect(data.notifyError).toHaveBeenCalledWith("Choose how this lesson affects the package balance");
    fireEvent.change(screen.getByLabelText(/Lesson package/), { target: { value: "none" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish & mark conducted" }));
    await waitFor(() => expect(data.setLessons).toHaveBeenCalledOnce());
  });
});
