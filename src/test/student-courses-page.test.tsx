import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { StudentCoursesPage } from "@/components/student-courses-page";

const certs = vi.hoisted(() => ({
  list: vi.fn().mockResolvedValue([] as unknown[]),
  download: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/python-beginner-certificates.functions", () => ({
  getPythonCompletion: vi.fn(),
  setPythonProjects: vi.fn(),
  issuePythonCertificate: vi.fn(),
  revokePythonCertificate: vi.fn(),
  sendPythonCertificateEmail: vi.fn(),
  listPythonCertificates: certs.list,
}));
vi.mock("@/lib/python-beginner-certificate-pdf", () => ({ downloadPythonBeginnerCertificate: certs.download }));

const data = vi.hoisted(() => {
  const student = { id: "student-a", profile_id: "user-a", full_name: "Maya Example" };
  const other = { id: "student-b", profile_id: "user-b", full_name: "Other Person" };
  const course = (id: string, name: string) => ({ id, name, description: `About ${name}`, category: "Technology", difficulty_level: "Beginner", estimated_hours: 12, color: "emerald", active: true });
  const enrollment = (id: string, student_id: string, course_id: string, active: boolean, progress_percent: number) => ({ id, student_id, course_id, active, progress_percent, started_at: "2026-03-10", created_at: "2026-03-10" });
  return { workspace: { session: { user: { id: "user-a" } }, students: [student, other], courses: [course("coding", "Creative Coding"), course("robotics", "Robotics"), course("private", "Other person's course"), course("catalog", "Unenrolled catalog course")], enrollments: [enrollment("inactive", student.id, "robotics", false, 100), enrollment("active", student.id, "coding", true, 45), enrollment("missing", student.id, "hidden", false, 20), enrollment("other", other.id, "private", true, 90)] } };
});
vi.mock("@/components/course-assessments", () => ({ FamilyAssessments: () => null }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => data.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);
describe("student courses", () => {
  it("shows only the signed-in student's enrollments and their recorded progress", () => {
    render(<StudentCoursesPage />);
    expect(screen.getByRole("heading", { name: "My courses" })).toBeInTheDocument();
    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(3);
    expect(within(cards[0]!).getByRole("heading", { name: "Creative Coding" })).toBeInTheDocument();
    expect(within(cards[0]!).getByText("Active")).toBeInTheDocument();
    expect(within(cards[0]!).getByRole("progressbar", { name: "Creative Coding progress" })).toHaveAttribute("aria-valuenow", "45");
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText("Course details unavailable")).toBeInTheDocument();
    expect(screen.queryByText("Other person's course")).not.toBeInTheDocument();
    expect(screen.queryByText("Unenrolled catalog course")).not.toBeInTheDocument();
  });
  it("shows a useful empty state for a student without enrollments", () => {
    const original = data.workspace.enrollments; data.workspace.enrollments = [];
    try { render(<StudentCoursesPage />); expect(screen.getByText("No courses yet")).toBeInTheDocument(); }
    finally { data.workspace.enrollments = original; }
  });
  it("does not reveal any course when the account has no linked student", () => {
    const id = data.workspace.session.user.id; data.workspace.session.user.id = "unknown";
    try { render(<StudentCoursesPage />); expect(screen.getByText("No student profile linked yet")).toBeInTheDocument(); expect(screen.queryByText("Creative Coding")).not.toBeInTheDocument(); }
    finally { data.workspace.session.user.id = id; }
  });
  it("lets the signed-in student download an issued certificate PDF", async () => {
    certs.list.mockResolvedValue([{ id: "cert-1", recipient_name: "Maya Example", revoked_at: null }]);
    render(<StudentCoursesPage />);
    const button = await screen.findByRole("button", { name: "Download certificate" });
    fireEvent.click(button);
    await waitFor(() => expect(certs.download).toHaveBeenCalledWith(expect.objectContaining({ id: "cert-1", recipient_name: "Maya Example" })));
  });
});
