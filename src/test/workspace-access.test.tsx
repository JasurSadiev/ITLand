import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkspaceAccess } from "@/components/workspace-access";

const workspace = vi.hoisted(() => ({ session: null as null | { user: { id: string } }, dataUserId: null as string | null, loading: false, error: null as string | null, refresh: vi.fn() }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => workspace }));
afterEach(() => { cleanup(); workspace.session = null; workspace.dataUserId = null; workspace.loading = false; workspace.error = null; });

const page = (path = "/") => render(<WorkspaceAccess pathname={path}><p>Private school records</p></WorkspaceAccess>);
describe("Workspace access without demo data", () => {
  it("prompts signed-out visitors to sign in instead of rendering a preview", () => {
    page();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth");
    expect(screen.queryByText("Private school records")).not.toBeInTheDocument();
  });
  it.each(["/auth", "/reset-password", "/invite/example"])("keeps %s available while signed out", (path) => {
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
    workspace.session = { user: { id: "user" } }; workspace.dataUserId = "user";
    page(); expect(screen.getByText("Private school records")).toBeInTheDocument();
  });
  it("shows load failures instead of silently reporting empty data", () => {
    workspace.session = { user: { id: "user" } }; workspace.dataUserId = "user"; workspace.error = "Connection failed";
    page(); expect(screen.getByText("Connection failed")).toBeInTheDocument();
    expect(screen.queryByText("Private school records")).not.toBeInTheDocument();
  });
});
