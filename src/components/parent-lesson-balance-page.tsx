import { useState } from "react";
import { BookOpenCheck, ChevronDown, Package, UsersRound } from "lucide-react";
import { FamilyShell } from "@/components/family-shell";
import { useWorkspace } from "@/components/workspace";
import { formatDate } from "@/lib/format";
import { initials } from "@/lib/demo-data";

function formatCalendarDate(value: string) {
  return formatDate(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
}

export function ParentLessonBalancePage() {
  const { students: accessibleStudents, parents, session, role, balances, packages } = useWorkspace();
  const students = role === "parent" ? accessibleStudents.filter((student) => parents.some((parent) => parent.profile_id === session?.user.id && parent.children.some((child) => child.id === student.id))) : accessibleStudents;
  const [childId, setChildId] = useState("all");
  const visibleStudents = students.filter((student) => childId === "all" || student.id === childId);
  const visiblePackages = packages.flatMap((item) => {
    const student = visibleStudents.find((child) => child.id === item.student_id);
    return student ? [{ item, student }] : [];
  }).sort((a, b) => b.item.purchase_date.localeCompare(a.item.purchase_date) || b.item.created_at.localeCompare(a.item.created_at));

  return <FamilyShell variant="parent" activePage="Lesson balance">
    <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="text-xs font-semibold text-primary">FAMILY CABINET</p><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">Lesson balance</h1><p className="mt-2 text-sm text-muted-foreground">Keep track of your children’s remaining lessons and packages.</p></div>
      {students.length > 0 && <label className="relative flex min-w-64 items-center gap-3 rounded-2xl border bg-card p-3 shadow-soft"><span className="grid size-10 place-items-center rounded-full bg-accent text-accent-foreground"><UsersRound className="size-4" /></span><span className="flex-1"><span className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Viewing balance</span><select aria-label="Viewing balance" value={childId} onChange={(event) => setChildId(event.target.value)} className="w-full appearance-none bg-transparent pr-5 text-sm font-bold outline-none"><option value="all">All children</option>{students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}</select></span><ChevronDown className="pointer-events-none absolute right-3 size-4 text-muted-foreground" /></label>}</div>
    {students.length === 0 ? <section className="mt-7 rounded-2xl border bg-card p-12 text-center shadow-soft"><UsersRound className="mx-auto size-8 text-muted-foreground" /><h2 className="mt-4 font-display text-lg font-bold">No linked children yet</h2><p className="mt-2 text-sm text-muted-foreground">Ask your teacher to connect a student to your account.</p></section> : <>
      <div className="mt-7 grid gap-5 lg:grid-cols-2">{visibleStudents.map((student) => {
        const balance = balances[student.id] ?? 0;
        const count = packages.filter((item) => item.student_id === student.id).length;
        return <article key={student.id} className="overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="flex items-center gap-4 border-b p-5 md:p-6"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent text-sm font-extrabold text-accent-foreground">{initials(student.full_name)}</span><div className="min-w-0"><h2 className="break-words font-display text-lg font-bold">{student.full_name}</h2><p className="mt-1 text-xs text-muted-foreground">Lesson balance</p></div></div><div className="flex flex-wrap items-end justify-between gap-4 p-5 md:p-6"><div><p className="text-xs font-semibold text-muted-foreground">Recorded lessons remaining</p><p className="mt-2 font-display text-3xl font-bold text-primary">{balance}</p></div><span className="rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground">{count} {count === 1 ? "package" : "packages"}</span></div>{count > 0 && balance <= 3 && <div className="mx-5 mb-5 rounded-xl bg-warning px-4 py-3 text-xs text-warning-foreground md:mx-6 md:mb-6">The balance is low. Contact your teacher if you would like to arrange more lessons.</div>}</article>;
      })}</div>
      <section className="mt-6 overflow-hidden rounded-2xl border bg-card shadow-soft"><div className="flex items-center justify-between gap-3 border-b px-5 py-4 md:px-6"><div><h2 className="font-display text-base font-bold">Lesson packages</h2><p className="mt-1 text-xs text-muted-foreground">Package records for your children. Balances above are shown per child, not per package.</p></div><span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">{visiblePackages.length}</span></div>
        {visiblePackages.length === 0 ? <div className="p-12 text-center"><Package className="mx-auto size-8 text-muted-foreground" /><h3 className="mt-4 text-sm font-bold">No packages recorded yet</h3><p className="mt-2 text-xs text-muted-foreground">Contact your teacher if you have questions about lesson packages.</p></div> : <div className="divide-y">{visiblePackages.map(({ item, student }) => <article key={item.id} className="flex flex-wrap items-center gap-4 p-5 md:px-6"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><BookOpenCheck className="size-5" /></span><div className="min-w-0 flex-1"><h3 className="break-words text-sm font-bold">{item.name}</h3><p className="mt-1 text-xs font-semibold text-primary">{student.full_name}</p><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.lessons_purchased} {item.lessons_purchased === 1 ? "lesson" : "lessons"} included · Recorded {formatCalendarDate(item.purchase_date)}{item.expiration_date ? ` · Expiration date ${formatCalendarDate(item.expiration_date)}` : ""}</p></div>{item.complimentary && <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">Complimentary</span>}</article>)}</div>}</section>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">The balance reflects recorded package transactions, as shown in your overview. Contact your teacher with any questions.</p>
    </>}
  </FamilyShell>;
}
