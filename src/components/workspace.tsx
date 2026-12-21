import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Course, Lesson, Student } from "@/lib/demo-data";
import type { Database } from "@/integrations/supabase/types";
type Row<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];

type Role = "admin" | "parent" | "student" | null;
type ParentRecord = { id: string; profile_id?: string | null; full_name: string; email: string | null; phone: string | null; preferred_language: string; active: boolean; children: Student[] };

type WorkspaceValue = {
  session: Session | null;
  role: Role;
  loading: boolean;
  isDemo: boolean;
  dataUserId: string | null;
  error: string | null;
  students: Student[];
  courses: Course[];
  lessons: Lesson[];
  parents: ParentRecord[];
  balances: Record<string, number>;
  courseProgress: Record<string, number>;
  homework: Row<"homework">[];
  reports: Row<"parent_progress_reports">[];
  lessonReports: Row<"lesson_reports">[];
  attendance: Row<"attendance_records">[];
  payments: Row<"payments">[];
  packages: Row<"lesson_packages">[];
  submissions: Row<"homework_submissions">[];
  enrollments: Row<"student_enrollments">[];
  schedules: Row<"recurring_schedules">[];
  scheduleSlots: Row<"recurring_schedule_slots">[];
  setStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  setCourses: React.Dispatch<React.SetStateAction<Course[]>>;
  setLessons: React.Dispatch<React.SetStateAction<Lesson[]>>;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dataUserId, setDataUserId] = useState<string | null>(null);
  const refreshVersion = useRef(0);
  const [students, setStudents] = useState<Student[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [parents, setParents] = useState<ParentRecord[]>([]);
  const [balances, setBalances] = useState<Record<string, number>>({});
  const [courseProgress, setCourseProgress] = useState<Record<string, number>>({});
  const [homework, setHomework] = useState<Row<"homework">[]>([]);
  const [reports, setReports] = useState<Row<"parent_progress_reports">[]>([]);
  const [lessonReports, setLessonReports] = useState<Row<"lesson_reports">[]>([]);
  const [attendance, setAttendance] = useState<Row<"attendance_records">[]>([]);
  const [payments, setPayments] = useState<Row<"payments">[]>([]);
  const [packages, setPackages] = useState<Row<"lesson_packages">[]>([]);
  const [submissions, setSubmissions] = useState<Row<"homework_submissions">[]>([]);
  const [enrollments, setEnrollments] = useState<Row<"student_enrollments">[]>([]);
  const [schedules, setSchedules] = useState<Row<"recurring_schedules">[]>([]);
  const [scheduleSlots, setScheduleSlots] = useState<Row<"recurring_schedule_slots">[]>([]);

  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    try {
    const { data: { session: current }, error: authError } = await supabase.auth.getSession();
    if (authError) throw authError;
    if (version !== refreshVersion.current) return;
    setSession(current);
    if (!current) {
      setRole(null); setDataUserId(null); setError(null); setStudents([]); setCourses([]); setLessons([]); setParents([]); setBalances({}); setCourseProgress({}); setHomework([]); setReports([]); setLessonReports([]); setAttendance([]); setPayments([]); setPackages([]); setSubmissions([]); setEnrollments([]); setSchedules([]); setScheduleSlots([]); setLoading(false); return;
    }
    setLoading(true); setError(null);
    const [rolesResult, studentsResult, teacherNotesResult, coursesResult, lessonsResult, parentsResult, relationshipsResult, packagesResult, transactionsResult, enrollmentsResult, homeworkResult, reportsResult, lessonReportsResult, attendanceResult, paymentsResult, submissionsResult, schedulesResult, slotsResult] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", current.user.id),
      supabase.from("students").select("id, profile_id, full_name, email, phone, date_of_birth, timezone, preferred_language, enrollment_date, active, avatar_url").order("full_name"),
      // This SECURITY DEFINER RPC returns notes only for teachers; the base column is not selectable.
      supabase.rpc("teacher_student_internal_notes" as never),
      supabase.from("courses").select("id, name, description, category, difficulty_level, estimated_hours, active, color").order("name"),
      supabase.from("lessons").select("id, student_id, course_id, original_start_at, original_end_at, scheduled_start_at, scheduled_end_at, status, changed_by_role, meeting_link, notes, recurring_schedule_id, recurrence_slot_id, occurrence_on").order("scheduled_start_at"),
      supabase.from("parents").select("id, profile_id, full_name, email, phone, preferred_language, active").order("full_name"),
      supabase.from("parent_student_relationships").select("parent_id, student_id"),
      supabase.from("lesson_packages").select("*"),
      supabase.from("package_transactions").select("package_id, amount"),
      supabase.from("student_enrollments").select("*"),
      supabase.from("homework").select("*").order("due_at"),
      supabase.from("parent_progress_reports").select("*").order("cycle_number", { ascending: false }),
      supabase.from("lesson_reports").select("*").order("updated_at", { ascending: false }),
      supabase.from("attendance_records").select("*"),
      supabase.from("payments").select("*").order("payment_date", { ascending: false }),
      supabase.from("homework_submissions").select("*").order("submitted_at", { ascending: false }),
      supabase.from("recurring_schedules").select("*").order("created_at"),
      supabase.from("recurring_schedule_slots").select("*"),
    ]);
    if (version !== refreshVersion.current) return;
    const failure = [rolesResult, studentsResult, teacherNotesResult, coursesResult, lessonsResult, parentsResult, relationshipsResult, packagesResult, transactionsResult, enrollmentsResult, homeworkResult, reportsResult, lessonReportsResult, attendanceResult, paymentsResult, submissionsResult, schedulesResult, slotsResult].find((result) => result.error);
    if (failure?.error) { setError(failure.error.message); setDataUserId(current.user.id); setLoading(false); return; }
    const roles = (rolesResult.data ?? []).map((row) => row.role);
    setRole(roles.includes("admin") ? "admin" : roles.includes("parent") ? "parent" : roles.includes("student") ? "student" : null);
    const teacherNotes = new Map(((teacherNotesResult.data ?? []) as unknown as { student_id: string; internal_notes: string | null }[]).map((note) => [note.student_id, note.internal_notes]));
    const nextStudents: Student[] = (studentsResult.data ?? []).map((student) => ({ ...student, internal_notes: teacherNotes.get(student.id) ?? null }));
    setStudents(nextStudents); setCourses((coursesResult.data ?? []) as Course[]); setLessons((lessonsResult.data ?? []) as Lesson[]);
    setParents(((parentsResult.data ?? []) as Omit<ParentRecord, "children">[]).map((parent) => ({ ...parent, children: nextStudents.filter((student) => (relationshipsResult.data ?? []).some((relation) => relation.parent_id === parent.id && relation.student_id === student.id)) })));
    const studentByPackage = new Map((packagesResult.data ?? []).map((item) => [item.id, item.student_id]));
    const nextBalances: Record<string, number> = {};
    (transactionsResult.data ?? []).forEach((transaction) => { const studentId = studentByPackage.get(transaction.package_id); if (studentId) nextBalances[studentId] = (nextBalances[studentId] ?? 0) + transaction.amount; });
    setBalances(nextBalances);
    const progress: Record<string, number> = {};
    const counts: Record<string, number> = {};
    for (const enrollment of enrollmentsResult.data ?? []) { progress[enrollment.student_id] = (progress[enrollment.student_id] ?? 0) + enrollment.progress_percent; counts[enrollment.student_id] = (counts[enrollment.student_id] ?? 0) + 1; }
    for (const id of Object.keys(progress)) progress[id] = Math.round((progress[id] ?? 0) / (counts[id] ?? 1));
    setCourseProgress(progress); setHomework(homeworkResult.data ?? []); setReports(reportsResult.data ?? []); setLessonReports(lessonReportsResult.data ?? []); setAttendance(attendanceResult.data ?? []);
    setPayments(paymentsResult.data ?? []); setPackages(packagesResult.data ?? []); setSubmissions(submissionsResult.data ?? []); setEnrollments(enrollmentsResult.data ?? []); setSchedules(schedulesResult.data ?? []); setScheduleSlots(slotsResult.data ?? []);
    setDataUserId(current.user.id); setLoading(false);
    } catch (failure) {
      if (version !== refreshVersion.current) return;
      setError(failure instanceof Error ? failure.message : "Could not load your workspace");
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      refreshVersion.current++;
      setSession(nextSession);
      if (event === "SIGNED_OUT") { setDataUserId(null); setRole(null); }
      setTimeout(() => { void refresh(); }, 0);
    });
    return () => subscription.unsubscribe();
  }, [refresh]);
  const value = useMemo<WorkspaceValue>(() => ({ session, role, loading, isDemo: !session, dataUserId, error, students, courses, lessons, parents, balances, courseProgress, homework, reports, lessonReports, attendance, payments, packages, submissions, enrollments, schedules, scheduleSlots, setStudents, setCourses, setLessons, refresh, signOut: async () => { await supabase.auth.signOut(); await refresh(); } }), [session, role, loading, dataUserId, error, students, courses, lessons, parents, balances, courseProgress, homework, reports, lessonReports, attendance, payments, packages, submissions, enrollments, schedules, scheduleSlots, refresh]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return value;
}
