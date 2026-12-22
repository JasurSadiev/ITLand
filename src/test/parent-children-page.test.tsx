import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ParentChildrenPage } from "@/components/parent-children-page";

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

const records = vi.hoisted(() => {
  const first = { id: "a674a73d-6b02-4bc0-840a-2364eefc5be3", full_name: "Maya Example", active: true };
  const second = { id: "a674a73d-6b02-4bc0-840a-2364eefc5be4", full_name: "Sam Example", active: true };
  const unrelated = { id: "a674a73d-6b02-4bc0-840a-2364eefc5be5", full_name: "Other Person", active: true };
  return { first, second, unrelated, workspace: { role: "parent", session: { user: { id: "parent-user" } }, students: [first, second, unrelated], parents: [{ profile_id: "parent-user", children: [first, second] }], lessons: [], courses: [], balances: { [first.id]: 7 }, courseProgress: { [first.id]: 40 } } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => records.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);
describe("parent children page", () => {
  it("shows only the parent's linked children and their own summaries", () => {
    render(<ParentChildrenPage />);
    expect(screen.getByRole("heading", { name: "My children" })).toBeInTheDocument();
    expect(screen.getByText("2 children")).toBeInTheDocument();
    expect(screen.getByText("Maya Example")).toBeInTheDocument();
    expect(screen.getByText("Sam Example")).toBeInTheDocument();
    expect(screen.queryByText("Other Person")).not.toBeInTheDocument();
    expect(screen.getByText("40%")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /View overview/ })[0]).toHaveAttribute("href", `/parent?child=${records.first.id}`);
  });
  it("explains when no children are linked", () => {
    const previous = records.workspace.parents;
    records.workspace.parents = [];
    try {
      render(<ParentChildrenPage />);
      expect(screen.getByText("No linked children yet")).toBeInTheDocument();
      expect(screen.getByText("Ask your teacher to connect a student to your account.")).toBeInTheDocument();
    } finally { records.workspace.parents = previous; }
  });
  it("lets a linked parent download an issued certificate PDF", async () => {
    certs.list.mockResolvedValue([{ id: "cert-1", recipient_name: "Maya Example", revoked_at: null }]);
    render(<ParentChildrenPage />);
    const button = await screen.findByRole("button", { name: "Download certificate" });
    fireEvent.click(button);
    await waitFor(() => expect(certs.download).toHaveBeenCalledWith(expect.objectContaining({ id: "cert-1", recipient_name: "Maya Example" })));
  });
});
