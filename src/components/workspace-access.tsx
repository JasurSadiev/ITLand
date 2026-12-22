import type { ReactNode } from "react";
import { useWorkspace } from "@/components/workspace";

// Authentication, recovery, and family invitations remain accessible without a session.
export function isPublicPath(pathname: string) {
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === "/auth" || path === "/reset-password" || path.startsWith("/invite/") || path.startsWith("/verify/");
}

export function WorkspaceAccess({ pathname, children }: { pathname: string; children: ReactNode }) {
  const { session, role, dataUserId, loading, error, refresh } = useWorkspace();
  if (isPublicPath(pathname)) return children;
  if (error && !loading) return <main className="grid min-h-screen place-items-center p-6"><div className="max-w-md text-center"><h1 className="text-xl font-bold">Unable to load your workspace</h1><p className="mt-2 text-sm text-muted-foreground">{error}</p><button className="mt-5 rounded-lg bg-primary px-5 py-2 text-primary-foreground" onClick={() => void refresh()}>Try again</button></div></main>;
  if (loading || (session && dataUserId !== session.user.id)) return <main className="grid min-h-screen place-items-center p-6 text-sm text-muted-foreground" role="status">Loading your workspace…</main>;
  if (!session) return <main className="grid min-h-screen place-items-center p-6"><div className="max-w-md text-center"><h1 className="font-display text-2xl font-bold">Sign in to ITLand</h1><p className="mt-2 text-sm text-muted-foreground">Sign in to view your school’s records and messages.</p><a href="/auth" className="mt-5 inline-flex rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">Sign in</a></div></main>;
  const path = pathname.replace(/\/+$/, "") || "/";
  const shared = path === "/messages";
  const allowed = role === "admin" || (role === "parent" && (path === "/parent" || path === "/parent/children" || path === "/parent/schedule" || path === "/parent/lesson-reports" || path === "/parent/progress-reports" || path === "/parent/homework" || path === "/parent/attendance" || path === "/parent/lesson-balance" || path === "/parent/portfolio" || shared)) || (role === "student" && (path === "/student" || path === "/student/schedule" || path === "/student/courses" || path === "/student/lesson-history" || path === "/student/homework" || path === "/student/progress" || path === "/student/portfolio" || path === "/student/hub" || shared));
  if (!allowed) return <main className="grid min-h-screen place-items-center p-6"><div className="max-w-md text-center"><h1 className="font-display text-2xl font-bold">This workspace is not available to your account</h1><p className="mt-2 text-sm text-muted-foreground">{role === "parent" || role === "student" ? "Return to your own workspace." : "Ask your teacher for help connecting your account."}</p>{role === "parent" || role === "student" ? <a href={role === "parent" ? "/parent" : "/student"} className="mt-5 inline-flex rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">Go to your workspace</a> : <a href="/auth" className="mt-5 inline-flex rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">Sign in</a>}</div></main>;
  return children;
}
