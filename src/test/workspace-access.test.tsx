import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkspaceAccess } from "@/components/workspace-access";

const workspace = vi.hoisted(() => ({ session: null as null | { user: { id: string } }, dataUserId: null as string | null, role: null as "admin" | "parent" | "student" | null, loading: false, error: null as string | null, refresh: vi.fn() }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => workspace }));
afterEach(() => { cleanup(); workspace.session = null; workspace.dataUserId = null; workspace.role = null; workspace.loading = false; workspace.error = null; });

const page = (path = "/") => render(<WorkspaceAccess pathname={path}><p>Private school records</p></WorkspaceAccess>);
describe("Workspace access without demo data", () => {
  it("prompts signed-out visitors to sign in instead of rendering a preview", () => {
    page();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth");
    expect(screen.queryByText("Private school records")).not.toBeInTheDocument();
  });
  it.each(["/auth", "/reset-password", "/invite/example", "/verify/example"])("keeps %s available while signed out", (path) => {
    page(path);
    expect(screen.getByText("Private school records")).toBeInTheDocument();
  });
  it("waits for the signed-in user's data instead of showing a previous user's records", () => {
    workspace.session = { user: { id: "new-user" } }; workspace.dataUserId = "old-user"; workspace.loading = true;
    page();
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expect(screen.queryByText("Private school records")).not.toBeInTheDocument();
  });
  it("shows the real workspace once data is loaded", () => {
    workspace.session = { user: { id: "user" } }; workspace.dataUserId = "user"; workspace.role = "admin";
    page(); expect(screen.getByText("Private school records")).toBeInTheDocument();
  });
  it.each(["parent", "student"] as const)("blocks %s from teacher pages even when visited directly", (role) => {
    workspace.session = { user: { id: "user" } }; workspace.dataUserId = "user"; workspace.role = role;
    page("/students");
    expect(screen.queryByText("Private school records")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to your workspace" })).toHaveAttribute("href", role === "parent" ? "/parent" : "/student");
  });
  it.each([["parent", "/parent"], ["parent", "/parent/children"], ["parent", "/parent/schedule"], ["parent", "/parent/lesson-reports"], ["parent", "/parent/progress-reports"], ["parent", "/parent/homework"], ["parent", "/parent/attendance"], ["parent", "/parent/lesson-balance"], ["student", "/student"], ["student", "/student/schedule"], ["student", "/student/courses"], ["student", "/student/lesson-history"], ["student", "/student/homework"], ["student", "/student/progress"], ["student", "/student/portfolio"], ["student", "/student/hub"], ["parent", "/parent/portfolio"], ["parent", "/messages"], ["student", "/messages"]] as const)("allows %s to open %s", (role, path) => {
    workspace.session = { user: { id: "user" } }; workspace.dataUserId = "user"; workspace.role = role;
    page(path); expect(screen.getByText("Private school records")).toBeInTheDocument();
  });
  it.each([["parent", "/student"], ["parent", "/student/schedule"], ["parent", "/student/courses"], ["parent", "/student/lesson-history"], ["parent", "/student/homework"], ["parent", "/student/progress"], ["parent", "/student/portfolio"], ["parent", "/student/hub"], ["student", "/parent/portfolio"], ["student", "/portfolios"], ["student", "/parent"], ["student", "/parent/children"], ["student", "/parent/schedule"], ["student", "/parent/lesson-reports"], ["student", "/parent/progress-reports"], ["student", "/parent/homework"], ["student", "/parent/attendance"], ["student", "/parent/lesson-balance"], [null, "/"]] as const)("blocks the wrong or missing role from %s", (role, path) => {
    workspace.session = { user: { id: "user" } }; workspace.dataUserId = "user"; workspace.role = role;
    page(path); expect(screen.queryByText("Private school records")).not.toBeInTheDocument();
  });
  it("does not render a stale role while refreshing", () => {
    workspace.session = { user: { id: "user" } }; workspace.dataUserId = "user"; workspace.role = "admin"; workspace.loading = true;
    page("/"); expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });
  it("shows load failures instead of silently reporting empty data", () => {
    workspace.session = { user: { id: "user" } }; workspace.dataUserId = "user"; workspace.error = "Connection failed";
    page(); expect(screen.getByText("Connection failed")).toBeInTheDocument();
    expect(screen.queryByText("Private school records")).not.toBeInTheDocument();
  });
});
