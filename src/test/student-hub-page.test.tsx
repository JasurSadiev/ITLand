import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { StudentHubPage } from "@/components/student-hub-page";
const data = vi.hoisted(() => ({ list: vi.fn(), record: vi.fn(), workspace: { role: "student", session: { user: { id: "student-user" } } } }));
vi.mock("@/components/connected-project-interactions", () => ({ ConnectedProjectInteractions: ({ canInteract = true }: { canInteract?: boolean }) => <div>{canInteract ? "Student reactions" : "Teacher moderation"}</div> }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => data.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/portfolio.functions", () => ({ listStudentHub: data.list, recordProjectView: data.record, listPortfolio: vi.fn(), savePortfolio: vi.fn(), deletePortfolio: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const project = (id: string, is_public: boolean) => ({ id, student_id: id, student_name: `Student ${id}`, name: `${id} project`, image_url: "https://example.com/pic.png", code_url: "https://example.com/code", description: "Made with care", live_url: null, is_public, project_type: "other", like_count: 0, view_count: 0, created_at: "2026-12-01", updated_at: "2026-12-01" });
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
  it("filters by type and sorts by likes and unique views", async () => {
    data.list.mockResolvedValue([
      { ...project("Alpha", true), project_type: "game", like_count: 1, view_count: 9 },
      { ...project("Beta", true), project_type: "website", like_count: 7, view_count: 2 },
      { ...project("Gamma", true), project_type: "game", like_count: 3, view_count: 1 },
    ]);
    render(<StudentHubPage />);
    await screen.findByText("Alpha project");
    fireEvent.change(screen.getByLabelText("Sort projects"), { target: { value: "liked" } });
    expect(screen.getAllByRole("article").map((card) => within(card).getByRole("heading").textContent)).toEqual(["Beta project", "Gamma project", "Alpha project"]);
    fireEvent.change(screen.getByLabelText("Filter by project type"), { target: { value: "game" } });
    expect(screen.queryByText("Beta project")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Sort projects"), { target: { value: "viewed" } });
    expect(screen.getAllByRole("article").map((card) => within(card).getByRole("heading").textContent)).toEqual(["Alpha project", "Gamma project"]);
    expect(screen.getByText("9 student views")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Filter by project type"), { target: { value: "app" } });
    expect(screen.getByText("No projects in this category")).toBeInTheDocument();
  });

  it("records only a visible card and increases the count only once", async () => {
    let trigger: IntersectionObserverCallback | undefined;
    class Observer {
      constructor(callback: IntersectionObserverCallback) { trigger = callback; }
      observe() {} disconnect() {} unobserve() {} takeRecords() { return []; }
    }
    vi.stubGlobal("IntersectionObserver", Observer);
    data.record.mockResolvedValue(true);
    try {
      render(<StudentHubPage />);
      await screen.findByText("Public project");
      const observer = {} as IntersectionObserver;
      act(() => trigger?.([{ isIntersecting: false, intersectionRatio: 0 } as IntersectionObserverEntry], observer));
      expect(data.record).not.toHaveBeenCalled();
      act(() => trigger?.([{ isIntersecting: true, intersectionRatio: 0.5 } as IntersectionObserverEntry], observer));
      await waitFor(() => expect(data.record).toHaveBeenCalledTimes(1));
      expect(await screen.findByText("1 student view")).toBeInTheDocument();
      act(() => trigger?.([{ isIntersecting: true, intersectionRatio: 0.5 } as IntersectionObserverEntry], observer));
      expect(data.record).toHaveBeenCalledTimes(1);
    } finally { vi.unstubAllGlobals(); }
  });

});
