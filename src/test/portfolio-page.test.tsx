import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { PortfolioPage } from "@/components/portfolio-page";

const data = vi.hoisted(() => ({
  list: vi.fn(), save: vi.fn(), remove: vi.fn(),
  workspace: { role: "student" as string, session: { user: { id: "user-a" } }, students: [{ id: "a", profile_id: "user-a", full_name: "Student A" }, { id: "b", profile_id: "user-b", full_name: "Student B" }], parents: [{ profile_id: "parent", children: [{ id: "a" }] }] },
}));
vi.mock("@/components/connected-project-interactions", () => ({ ConnectedProjectInteractions: ({ canInteract = true }: { canInteract?: boolean }) => <div>{canInteract ? "Student reactions" : "Teacher moderation"}</div> }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => data.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/portfolio.functions", () => ({ listPortfolio: data.list, savePortfolio: data.save, deletePortfolio: data.remove }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const project = (id: string, student_id: string, name: string) => ({ id, student_id, name, image_url: "https://example.com/image.png", code_url: "https://example.com/code", description: "A creative project", live_url: null, is_public: false, project_type: "other", python_source: null, created_at: "2026-12-01", updated_at: "2026-12-01" });
beforeEach(() => { vi.clearAllMocks(); data.workspace.role = "student"; data.workspace.session.user.id = "user-a"; data.list.mockResolvedValue([project("one", "a", "My game"), project("two", "b", "Private project")]); data.save.mockResolvedValue(undefined); });
afterEach(cleanup);
describe("portfolios", () => {
  it("shows only the student’s projects and supports publishing the requested fields", async () => {
    render(<PortfolioPage variant="student" />);
    expect(await screen.findByText("My game")).toBeInTheDocument();
    expect(screen.queryByText("Private project")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add project" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Project name"), { target: { value: "New game" } });
    fireEvent.change(within(dialog).getByLabelText("Project type"), { target: { value: "game" } });
    fireEvent.change(within(dialog).getByLabelText("Image link"), { target: { value: "https://example.com/pic.png" } });
    fireEvent.change(within(dialog).getByLabelText("Code link"), { target: { value: "https://example.com/source" } });
    fireEvent.change(within(dialog).getByLabelText("Python code (optional)"), { target: { value: "print(42)" } });
    fireEvent.change(within(dialog).getByLabelText("Description"), { target: { value: "Made with code" } });
    fireEvent.change(within(dialog).getByLabelText(/Live version link/), { target: { value: "https://example.com/play" } });
    expect(within(dialog).getByRole("checkbox", { name: /share to ITLand Hub/i })).not.toBeChecked();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /share to ITLand Hub/i }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Publish project" }));
    await waitFor(() => expect(data.save).toHaveBeenCalledWith({ data: { id: expect.any(String), project: { name: "New game", imageUrl: "https://example.com/pic.png", codeUrl: "https://example.com/source", description: "Made with code", liveUrl: "https://example.com/play", isPublic: true, projectType: "game", pythonSource: "print(42)" } } }));
  });
  it("limits parents to linked children and hides editing", async () => {
    data.workspace.role = "parent"; data.workspace.session.user.id = "parent";
    render(<PortfolioPage variant="parent" />);
    expect(await screen.findByText("My game")).toBeInTheDocument();
    expect(screen.queryByText("Private project")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add project" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });
  it("allows the teacher to see all student portfolios but not edit", async () => {
    data.workspace.role = "admin";
    render(<PortfolioPage variant="teacher" />);
    expect(await screen.findByText("Private project")).toBeInTheDocument();
    expect(screen.getAllByText("Teacher moderation")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Filter by student" }), { target: { value: "a" } });
    expect(screen.queryByText("Private project")).not.toBeInTheDocument();
  });
  it("shows errors instead of an empty portfolio when loading fails", async () => {
    data.list.mockRejectedValue(new Error("offline"));
    render(<PortfolioPage variant="student" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load portfolios");
  });
});
