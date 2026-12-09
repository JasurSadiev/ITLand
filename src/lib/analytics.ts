import type { Lesson, Student, Course } from '@/lib/demo-data';
import type { Database } from '@/integrations/supabase/types';
import { calendarDate } from '@/lib/calendar-dates';
import { effectiveLessonStatus } from '@/lib/scheduling';
type Attendance = Database['public']['Tables']['attendance_records']['Row'];
type Payment = Database['public']['Tables']['payments']['Row'];
export function schoolAnalytics({ lessons,students,courses,attendance,payments,balances,from,to,timezone,now=new Date() }: { lessons:Lesson[];students:Student[];courses:Course[];attendance:Attendance[];payments:Payment[];balances:Record<string,number>;from:string;to:string;timezone:string;now?:Date }) {
  const inRange=(date:string)=>date>=from && date<=to;
  const rows=lessons.filter(l=>inRange(calendarDate(l.scheduled_start_at,timezone))).map(l=>({...l,status:effectiveLessonStatus(l.status,l.scheduled_end_at,now)}));
  const completed=rows.filter(l=>l.status==='conducted');
  const ids=new Set(rows.map(l=>l.id));
  const recorded=attendance.filter(a=>ids.has(a.lesson_id) && a.status!=='excused_absence');
  const paid=payments.filter(p=>inRange(p.payment_date));
  const studentRows=students.map(s=>{ const visits=recorded.filter(a=>a.student_id===s.id); const attended=visits.filter(a=>a.status==='present'||a.status==='late').length; return { id:s.id,name:s.full_name,active:s.active,enrolled:s.enrollment_date,conducted:completed.filter(l=>l.student_id===s.id).length,attended,recorded:visits.length,attendance:visits.length ? Math.round(attended/visits.length*100) : null,balance:balances[s.id] ?? 0 }; });
  const cohort=students.filter(s=>s.enrollment_date<=from);
  const months=[...new Set([...rows.map(l=>calendarDate(l.scheduled_start_at,timezone).slice(0,7)),...paid.map(p=>p.payment_date.slice(0,7))])].sort();
  const currencies=[...new Set(paid.map(p=>p.currency))].sort();
  return { rows,students:studentRows,conducted:completed.length,hours:completed.reduce((sum,l)=>sum+(new Date(l.scheduled_end_at).getTime()-new Date(l.scheduled_start_at).getTime())/3600000,0),cancelled:rows.filter(l=>l.status==='cancelled').length,pending:rows.filter(l=>l.status==='pending').length,active:students.filter(s=>s.active).length,retention:cohort.length ? Math.round(cohort.filter(s=>s.active).length/cohort.length*100) : null,cohort:cohort.length,
    months:months.map(month=>({ month,conducted:completed.filter(l=>calendarDate(l.scheduled_start_at,timezone).startsWith(month)).length })),
    courses:courses.map(c=>({ name:c.name,enrolled:0,students:new Set(rows.filter(l=>l.course_id===c.id).map(l=>l.student_id)).size,conducted:completed.filter(l=>l.course_id===c.id).length })),
    finances:currencies.map(currency=>({currency,revenue:paid.filter(p=>p.currency===currency&&p.status==='paid').reduce((sum,p)=>sum+p.amount,0),outstanding:paid.filter(p=>p.currency===currency&&(p.status==='pending'||p.status==='overdue')).reduce((sum,p)=>sum+p.amount,0)})),
    revenue:months.flatMap(month=>currencies.map(currency=>({month,currency,revenue:paid.filter(p=>p.currency===currency&&p.status==='paid'&&p.payment_date.startsWith(month)).reduce((sum,p)=>sum+p.amount,0)}))) };
}
