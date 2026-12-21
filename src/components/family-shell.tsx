import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, GraduationCap, LogOut } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/notification-bell";
import { MessagesLink } from "@/components/messages-link";

export function FamilyShell({ children, variant, activePage = "Overview" }: { children: ReactNode; variant: "parent" | "student"; activePage?: string }) {
  const { session, role, loading, signOut } = useWorkspace();
  const nav = variant === "parent" ? ["Overview","My children","Schedule","Lesson reports","Progress reports","Homework","Attendance","Lesson balance","Portfolio"] : ["Overview","My schedule","My courses","Lesson history","Homework","My progress","Portfolio","ITLand Hub"];
  return <div className="min-h-screen bg-background"><header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur"><div className="mx-auto flex h-[72px] max-w-7xl items-center gap-4 px-4 md:px-7"><Link to={variant === "parent" ? "/parent" : "/student"} className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><GraduationCap className="size-5" /></span><span className="font-display text-xl font-bold tracking-tight">ITLand<span className="text-primary">.</span></span></Link><span className="hidden rounded-full bg-secondary px-3 py-1 text-[10px] font-bold text-secondary-foreground sm:inline">{variant === "parent" ? "PARENT CABINET" : "STUDENT CABINET"}</span><div className="ml-auto flex items-center gap-2"><MessagesLink /><NotificationBell />{session ? <Button variant="ghost" size="sm" onClick={() => void signOut()}><LogOut className="size-4" />Sign out</Button> : <Button variant="outline" size="sm" asChild><Link to="/auth">Sign in</Link></Button>}</div></div><div className="border-t"><div className="scrollbar-none mx-auto flex max-w-7xl gap-6 overflow-x-auto px-4 md:px-7">{nav.map((item) => {
    const className = `whitespace-nowrap border-b-2 py-3 text-xs font-semibold ${item === activePage ? "border-primary text-primary" : "border-transparent text-muted-foreground"}`;
    if (item === "Overview") return <Link key={item} to={variant === "parent" ? "/parent" : "/student"} aria-current={item === activePage ? "page" : undefined} className={className}>{item}</Link>;
    if (variant === "parent" && item === "My children") return <a key={item} href="/parent/children" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "parent" && item === "Schedule") return <a key={item} href="/parent/schedule" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "parent" && item === "Lesson reports") return <a key={item} href="/parent/lesson-reports" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "parent" && item === "Progress reports") return <a key={item} href="/parent/progress-reports" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "parent" && item === "Homework") return <a key={item} href="/parent/homework" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "parent" && item === "Attendance") return <a key={item} href="/parent/attendance" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "parent" && item === "Lesson balance") return <a key={item} href="/parent/lesson-balance" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "student" && item === "My schedule") return <a key={item} href="/student/schedule" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "student" && item === "My courses") return <a key={item} href="/student/courses" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "student" && item === "Lesson history") return <a key={item} href="/student/lesson-history" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "student" && item === "Homework") return <a key={item} href="/student/homework" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "student" && item === "My progress") return <a key={item} href="/student/progress" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (item === "Portfolio") return <a key={item} href={variant === "student" ? "/student/portfolio" : "/parent/portfolio"} aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    if (variant === "student" && item === "ITLand Hub") return <a key={item} href="/student/hub" aria-current={item === activePage ? "page" : undefined} className={className}>{item}</a>;
    return <button key={item} type="button" disabled title="Coming soon" className={`${className} cursor-not-allowed`}>{item}</button>;
  })}</div></div></header><main className="mx-auto max-w-7xl p-4 py-7 md:p-7 lg:py-9">{children}</main><footer className="mx-auto flex max-w-7xl items-center justify-between px-4 pb-8 text-[11px] text-muted-foreground md:px-7"><span>ITLand · Personal online learning</span>{!loading && role === "admin" && <Link to="/" className="flex items-center gap-1.5 hover:text-foreground"><ArrowLeft className="size-3.5" />Teacher workspace</Link>}</footer></div>;
}
