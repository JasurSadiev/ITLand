import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { StudentHubPage } from "@/components/student-hub-page";
const data = vi.hoisted(() => ({ list: vi.fn(), workspace: { role: "student", session: { user: { id: "student-user" } } } }));
vi.mock("@/components/connected-project-interactions", () => ({ ConnectedProjectInteractions: ({ canInteract = true }: { canInteract?: boolean }) => <div>{canInteract ? "Student reactions" : "Teacher moderation"}</div> }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => data.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/portfolio.functions", () => ({ listStudentHub: data.list, listPortfolio: vi.fn(), savePortfolio: vi.fn(), deletePortfolio: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const project = (id: string, is_public: boolean) => ({ id, student_id: id, student_name: `Student ${id}`, name: `${id} project`, image_url: "https://example.com/pic.png", code_url: "https://example.com/code", description: "Made with care", live_url: null, is_public, created_at: "2026-12-01", updated_at: "2026-12-01" });
beforeEach(() => { vi.clearAllMocks(); data.list.mockResolvedValue([project("Public", true), project("Private", false)]); });
afterEach(cleanup);
describe("student hub", () => {
  it("shows shared projects and author names, never private projects or edit controls", async () => {
    render(<StudentHubPage />);
    expect(await screen.findByText("Public project")).toBeInTheDocument();
    expect(screen.getByText("Student Public")).toBeInTheDocument();
    expect(screen.getByText("Student reactions")).toBeInTheDocument();
    expect(screen.queryByText("Private project")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });
  it("offers retry if the hub cannot load", async () => {
    data.list.mockRejectedValue(new Error("unavailable"));
    render(<StudentHubPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the hub");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
