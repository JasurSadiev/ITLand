import { useState, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { BarChart3, Bell, BookOpen, CalendarDays, ChevronRight, CircleDollarSign, ClipboardCheck, FileText, FolderOpen, GraduationCap, LayoutDashboard, LogOut, Menu, MessageSquareText, Plus, Search, Settings, Users, UsersRound, X } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { initials } from "@/lib/demo-data";
import { Button } from "@/components/ui/button";
import { NotificationBell } from "@/components/notification-bell";
import { MessagesLink } from "@/components/messages-link";

const teacherNav = [
  { label: "Overview", to: "/", icon: LayoutDashboard },
  { label: "Calendar", to: "/calendar", icon: CalendarDays },
  { label: "Students", to: "/students", icon: GraduationCap },
  { label: "Portfolios", to: "/portfolios", icon: FolderOpen },
  { label: "Parents", to: "/parents", icon: UsersRound },
  { label: "Courses", to: "/courses", icon: BookOpen },
  { label: "Lesson reports", to: "/reports", icon: FileText },
  { label: "Homework", to: "/homework", icon: ClipboardCheck },
  { label: "Messages", to: "/messages", icon: MessageSquareText },
  { label: "Progress reports", to: "/progress", icon: BarChart3 },
  { label: "Payments", to: "/payments", icon: CircleDollarSign },
  { label: "Analytics", to: "/analytics", icon: BarChart3 },
];

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-3" aria-label="ITLand overview">
      <span className="grid size-9 place-items-center rounded-xl bg-lime text-lime-foreground shadow-sm"><GraduationCap className="size-5" strokeWidth={2.4} /></span>
      <span className="font-display text-[22px] font-bold tracking-[-0.04em]">ITLand<span className="text-lime">.</span></span>
    </Link>
  );
}

function Sidebar({ close }: { close?: () => void }) {
  const location = useLocation();
  const { session, role, signOut } = useWorkspace();
  const name = (session?.user.user_metadata?.["full_name"] as string | undefined)?.trim() || session?.user.email || "Account";
  return (
    <div className="flex h-full flex-col bg-forest text-forest-foreground">
      <div className="flex h-[76px] items-center justify-between px-6"><Brand />{close && <button onClick={close} className="rounded-md p-1 text-forest-foreground/70 lg:hidden" aria-label="Close navigation"><X className="size-5" /></button>}</div>
      <div className="mx-5 mb-5 rounded-xl border border-forest-foreground/10 bg-forest-foreground/[0.055] px-3.5 py-3">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-forest-foreground/45">Workspace</p>
        <div className="mt-1.5 flex items-center justify-between"><span className="text-sm font-semibold">ITLand School</span><span className="size-2 rounded-full bg-lime" /></div>
      </div>
      <nav className="scrollbar-none flex-1 space-y-1 overflow-y-auto px-3" aria-label="Teacher navigation">
        {teacherNav.map((item) => {
          const active = item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
          const Icon = item.icon;
          return <Link key={item.to} to={item.to as "/"} onClick={close} className={`group flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors ${active ? "bg-forest-foreground/10 text-forest-foreground" : "text-forest-foreground/60 hover:bg-forest-foreground/[0.06] hover:text-forest-foreground"}`}><Icon className={`size-[17px] ${active ? "text-lime" : "text-forest-foreground/50 group-hover:text-forest-foreground/80"}`} />{item.label}{active && <span className="ml-auto size-1.5 rounded-full bg-lime" />}</Link>;
        })}
      </nav>
      <div className="px-3 pb-3">
        <Link to="/settings" onClick={close} className={`flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium ${location.pathname === "/settings" ? "bg-forest-foreground/10" : "text-forest-foreground/60 hover:bg-forest-foreground/[0.06]"}`}><Settings className="size-[17px]" />Settings</Link>
      </div>
      <div className="mx-5 mb-5 border-t border-forest-foreground/10 pt-4">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lime text-xs font-extrabold text-lime-foreground">{initials(name)}</span>
          <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{name}</p><p className="mt-0.5 text-[11px] text-forest-foreground/45">{role === "parent" ? "Parent" : role === "student" ? "Student" : "Teacher & owner"}</p></div>
          {session ? <button onClick={() => void signOut()} className="text-forest-foreground/70 hover:text-forest-foreground" aria-label="Sign out"><LogOut className="size-4" /></button> : <Link to="/auth" className="text-[11px] font-semibold text-lime">Sign in</Link>}
        </div>
      </div>
    </div>
  );
}

export function AppShell({ children, title, eyebrow, action }: { children: ReactNode; title: string; eyebrow?: string; action?: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { session } = useWorkspace();
  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[232px] lg:block"><Sidebar /></aside>
      {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button className="absolute inset-0 bg-foreground/30" onClick={() => setMobileOpen(false)} aria-label="Close navigation overlay" /><aside className="relative h-full w-[280px]"><Sidebar close={() => setMobileOpen(false)} /></aside></div>}
      <div className="lg:pl-[232px]">
        <header className="sticky top-0 z-20 flex h-[68px] items-center gap-3 border-b bg-background/95 px-4 backdrop-blur md:px-7 lg:px-9">
          <button className="rounded-lg border bg-card p-2 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu className="size-5" /></button>
          <div className="hidden items-center gap-2 text-xs text-muted-foreground md:flex"><span>ITLand</span><ChevronRight className="size-3" /><span className="font-medium text-foreground">{eyebrow ?? title}</span></div>
          <div className="ml-auto flex items-center gap-2 md:gap-3">
            <MessagesLink />
            <NotificationBell />
            {action}
            {!session && <Button asChild size="sm" className="hidden sm:inline-flex"><Link to="/auth">Sign in</Link></Button>}
          </div>
        </header>
        <main className="mx-auto max-w-[1600px] p-4 md:p-7 lg:p-9">{children}</main>
      </div>
    </div>
  );
}

export function PageTitle({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><h1 className="font-display text-[28px] font-bold tracking-[-0.035em] md:text-[32px]">{title}</h1><p className="mt-1.5 text-sm text-muted-foreground">{description}</p></div>{action}</div>;
}

export function SearchField({ value, onChange, placeholder = "Search" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <label className="relative block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className="h-10 w-full rounded-lg border bg-card pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring sm:w-64" /></label>;
}

export function AddButton({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return <Button onClick={onClick} className="gap-2"><Plus className="size-4" />{children}</Button>;
}

export function PortalLinks() {
  return <div className="flex items-center gap-2"><Button variant="outline" size="sm" asChild><Link to="/parent">Parent cabinet</Link></Button><Button variant="ghost" size="sm" asChild><Link to="/student">Student view</Link></Button></div>;
}

export function UsersIcon() { return <Users className="size-4" />; }
