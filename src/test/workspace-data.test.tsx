import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceProvider, useWorkspace } from "@/components/workspace";
import { WorkspaceAccess } from "@/components/workspace-access";

const auth = vi.hoisted(() => ({
  session: null as null | { user: { id: string } },
  listener: null as null | ((event: string, session: null | { user: { id: string } }) => void),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: auth.session }, error: null }),
      onAuthStateChange: (listener: typeof auth.listener) => { auth.listener = listener; return { data: { subscription: { unsubscribe() {} } } }; },
      signOut: async () => { auth.session = null; auth.listener?.("SIGNED_OUT", null); },
    },
    rpc: async () => ({ data: [], error: null }),
    from: (table: string) => {
      const user = auth.session?.user.id;
      const result = { data: table === "students" && user ? [{ id: user, full_name: `Student for ${user}`, active: true }] : table === "user_roles" ? [{ role: "admin" }] : [], error: null };
      const chain = { select: () => chain, eq: () => chain, order: () => chain, then: (resolve: (value: typeof result) => void) => Promise.resolve(result).then(resolve) };
      return chain;
    },
  },
}));
function Records() {
  const { students } = useWorkspace();
  return <p>{students.length ? students.map((student) => student.full_name).join(", ") : "No school records"}</p>;
}
const renderWorkspace = () => render(<WorkspaceProvider><WorkspaceAccess pathname="/"><Records /></WorkspaceAccess></WorkspaceProvider>);
beforeEach(() => { auth.session = null; auth.listener = null; });
afterEach(cleanup);

describe("Workspace data isolation", () => {
  it("starts signed out without example students and displays real records after sign-in", async () => {
    renderWorkspace();
    await screen.findByRole("link", { name: "Sign in" });
    expect(screen.queryByText(/Student for/)).not.toBeInTheDocument();
    auth.session = { user: { id: "first" } };
    act(() => auth.listener?.("SIGNED_IN", auth.session));
    await screen.findByText("Student for first");
    auth.session = null;
    act(() => auth.listener?.("SIGNED_OUT", null));
    await screen.findByRole("link", { name: "Sign in" });
    expect(screen.queryByText("Student for first")).not.toBeInTheDocument();
  });
  it("does not show the previous account's data while switching users", async () => {
    auth.session = { user: { id: "first" } };
    renderWorkspace();
    await screen.findByText("Student for first");
    auth.session = { user: { id: "second" } };
    act(() => auth.listener?.("SIGNED_IN", auth.session));
    expect(screen.queryByText("Student for first")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Student for second")).toBeInTheDocument());
  });
});
