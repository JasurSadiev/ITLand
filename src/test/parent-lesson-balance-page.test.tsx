import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { ParentLessonBalancePage } from "@/components/parent-lesson-balance-page";

const records = vi.hoisted(() => {
  const first = { id: "first", full_name: "Maya Example" }, second = { id: "second", full_name: "Sam Example" }, other = { id: "other", full_name: "Unlinked Person" };
  const item = (id: string, student_id: string, name: string, lessons_purchased: number, complimentary = false) => ({ id, student_id, name, lessons_purchased, complimentary, purchase_date: "2026-06-01", expiration_date: "2027-06-01", created_at: "2026-06-01T10:00:00Z" });
  return { first, second, workspace: { role: "parent", session: { user: { id: "parent-user" } }, students: [first, second, other], parents: [{ profile_id: "parent-user", children: [first, second] }], balances: { first: 2, second: 7, other: 99 } as Record<string,number>, packages: [item("p1", "first", "Creative package", 10), item("p2", "second", "Robotics package", 8, true), item("p3", "other", "Private package", 99)] } };
});
vi.mock("@/components/workspace", () => ({ useWorkspace: () => records.workspace }));
vi.mock("@/components/family-shell", () => ({ FamilyShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
afterEach(cleanup);
describe("parent lesson balance page", () => {
  it("shows each linked child's recorded balance and packages without exposing unrelated children", () => {
    render(<ParentLessonBalancePage />);
    expect(screen.getByRole("heading", {name:"Lesson balance"})).toBeInTheDocument();
    const firstCard = screen.getByRole("heading", {name:"Maya Example"}).closest("article")!;
    expect(within(firstCard).getByText("2")).toBeInTheDocument();
    expect(within(firstCard).getByText(/balance is low/i)).toBeInTheDocument();
    expect(screen.getByText("Creative package")).toBeInTheDocument();
    expect(screen.getByText("Robotics package")).toBeInTheDocument();
    expect(screen.queryByText("Private package")).not.toBeInTheDocument();
    expect(screen.queryByText("99")).not.toBeInTheDocument();
    expect(screen.getByText("Complimentary")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", {name:"Viewing balance"}), {target:{value:records.second.id}});
    expect(screen.queryByText("Creative package")).not.toBeInTheDocument();
    expect(screen.getByText("Robotics package")).toBeInTheDocument();
    expect(screen.queryByRole("heading", {name:"Maya Example"})).not.toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
  });
  it("shows a helpful message when no child is linked", () => {
    const old = records.workspace.parents; records.workspace.parents = [];
    try { render(<ParentLessonBalancePage />); expect(screen.getByText("No linked children yet")).toBeInTheDocument(); }
    finally { records.workspace.parents = old; }
  });
  it("handles children with no package or recorded balance", () => {
    const oldPackages = records.workspace.packages, oldBalances = records.workspace.balances; records.workspace.packages = []; records.workspace.balances = {};
    try { render(<ParentLessonBalancePage />); expect(screen.getByText("No packages recorded yet")).toBeInTheDocument(); expect(screen.getAllByText("0")).toHaveLength(3); expect(screen.queryByText(/balance is low/i)).not.toBeInTheDocument(); }
    finally { records.workspace.packages = oldPackages; records.workspace.balances = oldBalances; }
  });
});
