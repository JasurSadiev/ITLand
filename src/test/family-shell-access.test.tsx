import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

const workspace = vi.hoisted(() => ({ role: "parent" as "parent" | "student" | "admin", loading: false, session: { user: { id: "user" } }, signOut: vi.fn() }));
vi.mock("@/components/workspace", () => ({ useWorkspace: () => workspace }));
vi.mock("@/components/messages-link", () => ({ MessagesLink: () => null }));
vi.mock("@/components/notification-bell", () => ({ NotificationBell: () => null }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a> }));
import { FamilyShell } from "@/components/family-shell";

afterEach(() => { cleanup(); workspace.loading = false; });
describe("family navigation", () => {
  it.each(["parent", "student"] as const)("does not show the teacher workspace link to a %s", role => {
    workspace.role = role;
    render(<FamilyShell variant={role}><p>Family page</p></FamilyShell>);
    expect(screen.queryByRole("link", { name: /Teacher workspace/ })).not.toBeInTheDocument();
  });
  it("links the student schedule and marks the active page", () => {
    workspace.role = "student";
    render(<FamilyShell variant="student" activePage="My schedule"><p>Schedule</p></FamilyShell>);
    expect(screen.getByRole("link", { name: "My schedule" })).toHaveAttribute("href", "/student/schedule");
    expect(screen.getByRole("link", { name: "My schedule" })).toHaveAttribute("aria-current", "page");
  });
  it("links the student courses and marks the active page", () => {
    workspace.role = "student";
    render(<FamilyShell variant="student" activePage="My courses"><p>Courses</p></FamilyShell>);
    expect(screen.getByRole("link", { name: "My courses" })).toHaveAttribute("href", "/student/courses");
    expect(screen.getByRole("link", { name: "My courses" })).toHaveAttribute("aria-current", "page");
  });
  it("links student lesson history and marks the active page", () => {
    workspace.role = "student";
    render(<FamilyShell variant="student" activePage="Lesson history"><p>History</p></FamilyShell>);
    expect(screen.getByRole("link", { name: "Lesson history" })).toHaveAttribute("href", "/student/lesson-history");
    expect(screen.getByRole("link", { name: "Lesson history" })).toHaveAttribute("aria-current", "page");
  });
  it("links student homework and marks the active page", () => {
    workspace.role = "student";
    render(<FamilyShell variant="student" activePage="Homework"><p>Homework page</p></FamilyShell>);
    expect(screen.getByRole("link", { name: "Homework" })).toHaveAttribute("href", "/student/homework");
    expect(screen.getByRole("link", { name: "Homework" })).toHaveAttribute("aria-current", "page");
  });
  it("links student progress and marks the active page", () => {
    workspace.role = "student";
    render(<FamilyShell variant="student" activePage="My progress"><p>Progress page</p></FamilyShell>);
    expect(screen.getByRole("link", { name: "My progress" })).toHaveAttribute("href", "/student/progress");
    expect(screen.getByRole("link", { name: "My progress" })).toHaveAttribute("aria-current", "page");
  });
  it("shows the link to a teacher reviewing a family page", () => {
    workspace.role = "admin";
    render(<FamilyShell variant="parent"><p>Family page</p></FamilyShell>);
    expect(screen.getByRole("link", { name: /Teacher workspace/ })).toHaveAttribute("href", "/");
  });
  it("hides the link while a teacher role is being refreshed", () => {
    workspace.role = "admin"; workspace.loading = true;
    render(<FamilyShell variant="student"><p>Family page</p></FamilyShell>);
    expect(screen.queryByRole("link", { name: /Teacher workspace/ })).not.toBeInTheDocument();
  });
});
