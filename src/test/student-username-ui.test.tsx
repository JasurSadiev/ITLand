import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ navigate: vi.fn(), signIn: vi.fn(), request: vi.fn(), finish: vi.fn(), parentRequest: vi.fn(), parentFinish: vi.fn(), get: vi.fn(), create: vi.fn(), reset: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => ({ options }), useNavigate: () => m.navigate, Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/parent-recovery.functions", () => ({ requestParentUsernameRecovery: m.parentRequest, completeParentUsernameRecovery: m.parentFinish }));
vi.mock("@/lib/student-username.functions", () => ({ requestStudentPasswordRecovery: m.request, completeStudentPasswordRecovery: m.finish, getStudentUsernameAccount: m.get, createStudentUsernameAccount: m.create, resetStudentUsernamePassword: m.reset }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signInWithPassword: m.signIn }, from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: [{ role: "student" }], error: null }) }) }) } }));
vi.mock("sonner", () => ({ toast: { success: m.success, error: m.error } }));
import { AuthPage } from "@/routes/auth";
import { ResetPassword } from "@/routes/reset-password";
import { StudentLoginManager } from "@/components/student-login-manager";

beforeEach(() => { vi.clearAllMocks(); window.history.replaceState(null, "", "/auth"); m.signIn.mockResolvedValue({ error: null, data: { user: { id: "student" } } }); m.get.mockResolvedValue(null); m.create.mockResolvedValue({ username: "learner" }); m.request.mockResolvedValue({ requested: true }); m.finish.mockResolvedValue({ updated: true }); });
afterEach(() => cleanup());

describe("student username flows", () => {
  it("signs in with a username and opens the student page", async () => {
    render(<AuthPage />);
    fireEvent.click(screen.getByRole("button", { name: "Username sign-in" }));
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "Learner" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "example-password" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Sign in" })[1]!);
    await waitFor(() => expect(m.signIn).toHaveBeenCalledWith({ email: "learner@students.itland.invalid", password: "example-password" }));
    expect(m.navigate).toHaveBeenCalledWith({ to: "/student" });
  });
  it("requests recovery using the parent's email without revealing account existence", async () => {
    render(<AuthPage />);
    fireEvent.click(screen.getByRole("button", { name: "Username sign-in" }));
    fireEvent.click(screen.getByRole("button", { name: "Forgot username password?" }));
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "learner" } });
    fireEvent.change(screen.getByLabelText("Verified family email"), { target: { value: "parent@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send recovery link" }));
    await waitFor(() => expect(m.request).toHaveBeenCalledWith({ data: { username: "learner", email: "parent@example.test" } }));
    expect(await screen.findByRole("status")).toHaveTextContent("If the username and verified family email match");
  });
  it("asks the teacher to invite a student who has no login", async () => {
    render(<StudentLoginManager studentId="student-id" studentName="Student" linked={false} />);
    expect(await screen.findByText(/Ask the teacher to invite Student/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Create student login/i })).not.toBeInTheDocument();
    expect(m.create).not.toHaveBeenCalled();
  });
  it("does not consume a recovery token until the parent submits, even under strict mode", async () => {
    const token = "x".repeat(43); window.history.replaceState(null, "", `/reset-password#student=${token}`);
    render(<StrictMode><ResetPassword /></StrictMode>);
    expect(await screen.findByText("Choose a student password")).toBeInTheDocument();
    expect(window.location.hash).toBe(""); expect(m.finish).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "example-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    await waitFor(() => expect(m.finish).toHaveBeenCalledWith({ data: { token, password: "example-password" } }));
    expect(await screen.findByRole("status")).toHaveTextContent("Student password updated");
  });
});

describe("parent username recovery", () => {
  it("requests a parent reset with the verified family email", async () => {
    m.parentRequest.mockResolvedValue({ requested: true });
    render(<AuthPage />);
    fireEvent.click(screen.getByRole("button", { name: "Forgot username password?" }));
    fireEvent.change(screen.getByLabelText("Account type"), { target: { value: "parent" } });
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "family" } });
    fireEvent.change(screen.getByLabelText("Verified family email"), { target: { value: "family@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "Send recovery link" }));
    await waitFor(() => expect(m.parentRequest).toHaveBeenCalledWith({ data: { username: "family", email: "family@example.test" } }));
  });
  it("does not consume a parent recovery token before submitting", async () => {
    m.parentFinish.mockResolvedValue({ updated: true });
    const token = "x".repeat(43); window.history.replaceState(null, "", `/reset-password#parent=${token}`);
    render(<StrictMode><ResetPassword /></StrictMode>);
    expect(await screen.findByText("Choose a parent password")).toBeInTheDocument();
    expect(window.location.hash).toBe(""); expect(m.parentFinish).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "example-password" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), { target: { value: "example-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));
    await waitFor(() => expect(m.parentFinish).toHaveBeenCalledWith({ data: { token, password: "example-password" } }));
  });
});
