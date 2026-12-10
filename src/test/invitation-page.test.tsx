import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  lookup: vi.fn(), accept: vi.fn(), complete: vi.fn(), getSession: vi.fn(), verifyOtp: vi.fn(), updateUser: vi.fn(), refreshSession: vi.fn(), signInWithPassword: vi.fn(), signOut: vi.fn(), refresh: vi.fn(), navigate: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options, useParams: () => ({ token: "private-token" }) }), useNavigate: () => m.navigate, Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/invitation.functions", () => ({ getFamilyInvitation: m.lookup, acceptFamilyInvitation: m.accept, completeInvitationPassword: m.complete }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => ({ refresh: m.refresh }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getSession: m.getSession, verifyOtp: m.verifyOtp, updateUser: m.updateUser, refreshSession: m.refreshSession, signInWithPassword: m.signInWithPassword, signOut: m.signOut, onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }) } } }));
import { InvitationPage } from "@/routes/invite.$token";
const invitation = { role: "parent", email: "family@example.test", recipientName: "Family", expiresAt: "2099-01-01", status: "pending" };
beforeEach(() => { vi.clearAllMocks(); m.lookup.mockResolvedValue(invitation); m.getSession.mockResolvedValue({ data: { session: null } }); m.verifyOtp.mockResolvedValue({ error: null }); m.accept.mockResolvedValue({ destination: "/parent" }); m.complete.mockResolvedValue(undefined); m.refresh.mockResolvedValue(undefined); });
afterEach(cleanup);
describe("invitation onboarding", () => {
  it("asks a new family for their emailed code without public signup", async () => {
    render(<InvitationPage />);
    fireEvent.change(await screen.findByLabelText("Verification code"), { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
    await waitFor(() => expect(m.verifyOtp).toHaveBeenCalledWith({ email: invitation.email, token: "12345678", type: "email" }));
    expect(m.accept).not.toHaveBeenCalled();
  });
  it("requires a password for a verified new user before connecting", async () => {
    const pending = { user: { email: invitation.email, app_metadata: { itland_invitation_password_pending: true } } };
    const ready = { user: { email: invitation.email, app_metadata: { itland_invitation_password_pending: false } } };
    m.getSession.mockResolvedValue({ data: { session: pending } }); m.updateUser.mockResolvedValue({ error: null }); m.refreshSession.mockResolvedValue({ data: { session: ready }, error: null });
    render(<InvitationPage />);
    fireEvent.change(await screen.findByLabelText("New password"), { target: { value: "strong-password" } });
    expect(m.accept).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Set password & connect" }));
    await waitFor(() => expect(m.updateUser).toHaveBeenCalledWith({ password: "strong-password" }));
    await waitFor(() => expect(m.complete).toHaveBeenCalled());
    await waitFor(() => expect(m.accept).toHaveBeenCalledWith({ data: { token: "private-token" } }));
  });
  it("reports a rejected code without connecting an account", async () => {
    m.verifyOtp.mockResolvedValue({ error: new Error("Code expired") });
    render(<InvitationPage />);
    fireEvent.change(await screen.findByLabelText("Verification code"), { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Code expired");
    expect(m.accept).not.toHaveBeenCalled();
  });
  it.each(["expired", "revoked"])('does not accept a %s invitation', async status => {
    m.lookup.mockResolvedValue({ ...invitation, status });
    m.getSession.mockResolvedValue({ data: { session: { user: { email: invitation.email, app_metadata: {} } } } });
    render(<InvitationPage />);
    expect(await screen.findByText("Ask your teacher to create a new invitation link.")).toBeInTheDocument();
    expect(m.accept).not.toHaveBeenCalled();
  });
  it("accepts a signed-in existing account with the matching email", async () => {
    m.getSession.mockResolvedValue({ data: { session: { user: { email: invitation.email, app_metadata: {} } } } });
    render(<InvitationPage />);
    await waitFor(() => expect(m.accept).toHaveBeenCalled());
  });
  it("does not accept an invitation for a different signed-in email", async () => {
    m.getSession.mockResolvedValue({ data: { session: { user: { email: "other@example.test", app_metadata: {} } } } });
    render(<InvitationPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign out");
    expect(m.accept).not.toHaveBeenCalled();
  });
});
