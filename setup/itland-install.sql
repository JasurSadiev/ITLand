-- ITLand fresh-project schema installation (original migrations 0000 through 0014).
-- Run ONLY on the empty ITLand Management Supabase project with public signups disabled.
-- IMPORTANT: The first newly created account is assigned the admin role.
-- The install has not been tested against your hosted project. If it fails, stop and report the error.
-- This script is transactional and does not populate Supabase's migration history.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM auth.users) THEN
    RAISE EXCEPTION 'Stop: the project already has auth users; review admin setup before proceeding';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE') THEN
    RAISE EXCEPTION 'Stop: the public schema already contains tables';
  END IF;
END;
$$;

-- 0000_create_itland_school_management_foundation.sql
CREATE TYPE public.app_role AS ENUM ('admin', 'student', 'parent');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  avatar_url text,
  timezone text NOT NULL DEFAULT 'UTC',
  preferred_language text NOT NULL DEFAULT 'English',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  avatar_url text,
  date_of_birth date,
  email text,
  phone text,
  timezone text NOT NULL DEFAULT 'UTC',
  preferred_language text NOT NULL DEFAULT 'English',
  enrollment_date date NOT NULL DEFAULT current_date,
  active boolean NOT NULL DEFAULT true,
  internal_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.students TO authenticated;
GRANT ALL ON public.students TO service_role;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.parents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  email text,
  phone text,
  preferred_language text NOT NULL DEFAULT 'English',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parents TO authenticated;
GRANT ALL ON public.parents TO service_role;
ALTER TABLE public.parents ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.parent_student_relationships (
  parent_id uuid NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  relationship text NOT NULL DEFAULT 'Parent',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (parent_id, student_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parent_student_relationships TO authenticated;
GRANT ALL ON public.parent_student_relationships TO service_role;
ALTER TABLE public.parent_student_relationships ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Programming',
  difficulty_level text NOT NULL DEFAULT 'Beginner',
  image_url text,
  learning_objectives text[] NOT NULL DEFAULT '{}',
  estimated_hours integer NOT NULL DEFAULT 20 CHECK (estimated_hours > 0),
  active boolean NOT NULL DEFAULT true,
  color text NOT NULL DEFAULT 'sage',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.courses TO authenticated;
GRANT ALL ON public.courses TO service_role;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.course_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title text NOT NULL,
  position integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_modules TO authenticated;
GRANT ALL ON public.course_modules TO service_role;
ALTER TABLE public.course_modules ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.course_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES public.course_modules(id) ON DELETE CASCADE,
  title text NOT NULL,
  position integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.course_topics TO authenticated;
GRANT ALL ON public.course_topics TO service_role;
ALTER TABLE public.course_topics ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.student_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  started_at date NOT NULL DEFAULT current_date,
  active boolean NOT NULL DEFAULT true,
  progress_percent integer NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, course_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_enrollments TO authenticated;
GRANT ALL ON public.student_enrollments TO service_role;
ALTER TABLE public.student_enrollments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.recurring_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  timezone text NOT NULL,
  interval_weeks integer NOT NULL DEFAULT 1 CHECK (interval_weeks > 0),
  starts_on date NOT NULL,
  ends_on date,
  paused_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recurring_schedules TO authenticated;
GRANT ALL ON public.recurring_schedules TO service_role;
ALTER TABLE public.recurring_schedules ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.recurring_schedule_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id uuid NOT NULL REFERENCES public.recurring_schedules(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES public.courses(id),
  weekday integer NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_time time NOT NULL,
  duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 15 AND 480),
  meeting_link text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recurring_schedule_slots TO authenticated;
GRANT ALL ON public.recurring_schedule_slots TO service_role;
ALTER TABLE public.recurring_schedule_slots ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teacher_working_hours (
  weekday integer PRIMARY KEY CHECK (weekday BETWEEN 1 AND 7),
  intervals jsonb NOT NULL DEFAULT '[]'::jsonb,
  timezone text NOT NULL DEFAULT 'UTC',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_working_hours TO authenticated;
GRANT ALL ON public.teacher_working_hours TO service_role;
ALTER TABLE public.teacher_working_hours ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teacher_availability_exceptions (
  exception_date date PRIMARY KEY,
  intervals jsonb,
  is_day_off boolean NOT NULL DEFAULT false,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_availability_exceptions TO authenticated;
GRANT ALL ON public.teacher_availability_exceptions TO service_role;
ALTER TABLE public.teacher_availability_exceptions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.teacher_blocked_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  start_at timestamptz NOT NULL,
  end_at timestamptz NOT NULL,
  reason text NOT NULL DEFAULT 'Unavailable',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_at > start_at)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_blocked_periods TO authenticated;
GRANT ALL ON public.teacher_blocked_periods TO service_role;
ALTER TABLE public.teacher_blocked_periods ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id),
  course_id uuid NOT NULL REFERENCES public.courses(id),
  recurring_schedule_id uuid REFERENCES public.recurring_schedules(id) ON DELETE SET NULL,
  original_start_at timestamptz NOT NULL,
  original_end_at timestamptz NOT NULL,
  scheduled_start_at timestamptz NOT NULL,
  scheduled_end_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming','conducted','cancelled','rescheduled','pending')),
  created_by uuid,
  last_modified_by uuid,
  changed_by_role public.app_role,
  cancellation_reason text,
  rescheduling_note text,
  rescheduled_from_lesson_id uuid REFERENCES public.lessons(id),
  rescheduled_to_lesson_id uuid REFERENCES public.lessons(id),
  meeting_link text,
  notes text,
  consume_package boolean NOT NULL DEFAULT true,
  package_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (scheduled_end_at > scheduled_start_at),
  CHECK (original_end_at > original_start_at)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lessons TO authenticated;
GRANT ALL ON public.lessons TO service_role;
ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.lesson_change_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  actor_id uuid,
  actor_role public.app_role NOT NULL,
  action text NOT NULL,
  previous_start_at timestamptz,
  new_start_at timestamptz,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.lesson_change_history TO authenticated;
GRANT ALL ON public.lesson_change_history TO service_role;
ALTER TABLE public.lesson_change_history ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.lesson_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL UNIQUE REFERENCES public.lessons(id) ON DELETE CASCADE,
  topics_covered text[] NOT NULL DEFAULT '{}',
  activities_completed text NOT NULL DEFAULT '',
  skills_learned text[] NOT NULL DEFAULT '{}',
  performance text,
  achievements text,
  comments text,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_reports TO authenticated;
GRANT ALL ON public.lesson_reports TO service_role;
ALTER TABLE public.lesson_reports ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.homework (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  lesson_id uuid REFERENCES public.lessons(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  instructions text NOT NULL DEFAULT '',
  due_at timestamptz,
  attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  external_links text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','in_progress','submitted','completed','overdue')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.homework TO authenticated;
GRANT ALL ON public.homework TO service_role;
ALTER TABLE public.homework ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.homework_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  homework_id uuid NOT NULL REFERENCES public.homework(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  files jsonb NOT NULL DEFAULT '[]'::jsonb,
  links text[] NOT NULL DEFAULT '{}',
  comments text,
  submitted_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.homework_submissions TO authenticated;
GRANT ALL ON public.homework_submissions TO service_role;
ALTER TABLE public.homework_submissions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL UNIQUE REFERENCES public.lessons(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('present','absent','late','excused_absence')),
  explanation text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_records TO authenticated;
GRANT ALL ON public.attendance_records TO service_role;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.student_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id uuid NOT NULL REFERENCES public.student_enrollments(id) ON DELETE CASCADE,
  completed_topic_ids uuid[] NOT NULL DEFAULT '{}',
  current_topic_id uuid REFERENCES public.course_topics(id) ON DELETE SET NULL,
  projects_completed text[] NOT NULL DEFAULT '{}',
  skills_acquired text[] NOT NULL DEFAULT '{}',
  observations text,
  custom_objectives text[] NOT NULL DEFAULT '{}',
  published boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (enrollment_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_progress TO authenticated;
GRANT ALL ON public.student_progress TO service_role;
ALTER TABLE public.student_progress ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.parent_progress_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  cycle_number integer NOT NULL,
  period_start date,
  period_end date,
  course_ids uuid[] NOT NULL DEFAULT '{}',
  conducted_lessons integer NOT NULL DEFAULT 0,
  topics_covered text[] NOT NULL DEFAULT '{}',
  skills_acquired text[] NOT NULL DEFAULT '{}',
  projects_completed text[] NOT NULL DEFAULT '{}',
  strengths text,
  areas_for_improvement text,
  recommendations text,
  next_objectives text,
  comments text,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','draft','ready_to_send','sent')),
  published_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, cycle_number)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.parent_progress_reports TO authenticated;
GRANT ALL ON public.parent_progress_reports TO service_role;
ALTER TABLE public.parent_progress_reports ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.lesson_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  name text NOT NULL,
  lessons_purchased integer NOT NULL CHECK (lessons_purchased > 0),
  purchase_date date NOT NULL DEFAULT current_date,
  expiration_date date,
  price numeric(12,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  payment_status text NOT NULL DEFAULT 'paid',
  complimentary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.lesson_packages TO authenticated;
GRANT ALL ON public.lesson_packages TO service_role;
ALTER TABLE public.lesson_packages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.lessons ADD CONSTRAINT lessons_package_fk FOREIGN KEY (package_id) REFERENCES public.lesson_packages(id) ON DELETE SET NULL;

CREATE TABLE public.package_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id uuid NOT NULL REFERENCES public.lesson_packages(id) ON DELETE CASCADE,
  lesson_id uuid REFERENCES public.lessons(id) ON DELETE SET NULL,
  amount integer NOT NULL,
  explanation text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.package_transactions TO authenticated;
GRANT ALL ON public.package_transactions TO service_role;
ALTER TABLE public.package_transactions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  package_id uuid REFERENCES public.lesson_packages(id) ON DELETE SET NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  currency text NOT NULL DEFAULT 'USD',
  payment_date date NOT NULL DEFAULT current_date,
  payment_method text NOT NULL DEFAULT 'Bank transfer',
  transaction_reference text,
  status text NOT NULL DEFAULT 'paid' CHECK (status IN ('pending','paid','refunded','overdue')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lesson_id uuid REFERENCES public.lessons(id) ON DELETE CASCADE,
  title text NOT NULL,
  message text NOT NULL,
  type text NOT NULL DEFAULT 'general',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE INDEX lessons_schedule_idx ON public.lessons (scheduled_start_at, scheduled_end_at);
CREATE INDEX lessons_student_idx ON public.lessons (student_id, status);
CREATE INDEX homework_student_idx ON public.homework (student_id, status, due_at);
CREATE INDEX notifications_user_idx ON public.notifications (user_id, read_at, created_at DESC);

CREATE OR REPLACE FUNCTION public.is_teacher()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin') $$;

CREATE OR REPLACE FUNCTION public.is_parent_of_student(_student_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (
  SELECT 1 FROM public.parents p
  JOIN public.parent_student_relationships psr ON psr.parent_id = p.id
  WHERE p.profile_id = auth.uid() AND psr.student_id = _student_id
) $$;

CREATE OR REPLACE FUNCTION public.is_student_self(_student_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.students WHERE id = _student_id AND profile_id = auth.uid()) $$;

GRANT EXECUTE ON FUNCTION public.is_teacher() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_parent_of_student(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_student_self(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE assigned_role public.app_role := 'parent';
BEGIN
  PERFORM pg_advisory_xact_lock(742911);
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN assigned_role := 'admin'; END IF;
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, 'ITLand user'), '@', 1)), NEW.raw_user_meta_data->>'avatar_url');
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, assigned_role);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE POLICY "Teachers manage profiles" ON public.profiles FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_teacher());

CREATE POLICY "Teachers manage students" ON public.students FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Students read own record" ON public.students FOR SELECT TO authenticated USING (profile_id = auth.uid());
CREATE POLICY "Parents read linked students" ON public.students FOR SELECT TO authenticated USING (public.is_parent_of_student(id));
CREATE POLICY "Teachers manage parents" ON public.parents FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Parents read own record" ON public.parents FOR SELECT TO authenticated USING (profile_id = auth.uid());
CREATE POLICY "Teachers manage relationships" ON public.parent_student_relationships FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read relationships" ON public.parent_student_relationships FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.parents p WHERE p.id = parent_id AND p.profile_id = auth.uid()) OR public.is_student_self(student_id));

CREATE POLICY "Teachers manage courses" ON public.courses FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Users read active courses" ON public.courses FOR SELECT TO authenticated USING (active OR public.is_teacher());
CREATE POLICY "Teachers manage modules" ON public.course_modules FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Users read modules" ON public.course_modules FOR SELECT TO authenticated USING (true);
CREATE POLICY "Teachers manage topics" ON public.course_topics FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Users read topics" ON public.course_topics FOR SELECT TO authenticated USING (true);
CREATE POLICY "Teachers manage enrollments" ON public.student_enrollments FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read enrollments" ON public.student_enrollments FOR SELECT TO authenticated USING (public.is_student_self(student_id) OR public.is_parent_of_student(student_id));

CREATE POLICY "Teachers manage recurring schedules" ON public.recurring_schedules FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read recurring schedules" ON public.recurring_schedules FOR SELECT TO authenticated USING (public.is_student_self(student_id) OR public.is_parent_of_student(student_id));
CREATE POLICY "Teachers manage recurring slots" ON public.recurring_schedule_slots FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read recurring slots" ON public.recurring_schedule_slots FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.recurring_schedules rs WHERE rs.id = schedule_id AND (public.is_student_self(rs.student_id) OR public.is_parent_of_student(rs.student_id))));
CREATE POLICY "Teachers manage working hours" ON public.teacher_working_hours FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Users read working hours" ON public.teacher_working_hours FOR SELECT TO authenticated USING (true);
CREATE POLICY "Teachers manage availability exceptions" ON public.teacher_availability_exceptions FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Users read availability exceptions" ON public.teacher_availability_exceptions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Teachers manage blocked periods" ON public.teacher_blocked_periods FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Users read blocked periods" ON public.teacher_blocked_periods FOR SELECT TO authenticated USING (true);

CREATE POLICY "Teachers manage lessons" ON public.lessons FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read lessons" ON public.lessons FOR SELECT TO authenticated USING (public.is_student_self(student_id) OR public.is_parent_of_student(student_id));
CREATE POLICY "Teachers manage lesson history" ON public.lesson_change_history FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read lesson history" ON public.lesson_change_history FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.lessons l WHERE l.id = lesson_id AND (public.is_student_self(l.student_id) OR public.is_parent_of_student(l.student_id))));
CREATE POLICY "Teachers manage lesson reports" ON public.lesson_reports FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read published lesson reports" ON public.lesson_reports FOR SELECT TO authenticated USING (published_at IS NOT NULL AND EXISTS (SELECT 1 FROM public.lessons l WHERE l.id = lesson_id AND (public.is_student_self(l.student_id) OR public.is_parent_of_student(l.student_id))));
CREATE POLICY "Teachers manage homework" ON public.homework FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read homework" ON public.homework FOR SELECT TO authenticated USING (public.is_student_self(student_id) OR public.is_parent_of_student(student_id));
CREATE POLICY "Students update own homework" ON public.homework FOR UPDATE TO authenticated USING (public.is_student_self(student_id)) WITH CHECK (public.is_student_self(student_id));
CREATE POLICY "Teachers manage submissions" ON public.homework_submissions FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Students manage own submissions" ON public.homework_submissions FOR ALL TO authenticated USING (public.is_student_self(student_id)) WITH CHECK (public.is_student_self(student_id));
CREATE POLICY "Parents read submissions" ON public.homework_submissions FOR SELECT TO authenticated USING (public.is_parent_of_student(student_id));
CREATE POLICY "Teachers manage attendance" ON public.attendance_records FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read attendance" ON public.attendance_records FOR SELECT TO authenticated USING (public.is_student_self(student_id) OR public.is_parent_of_student(student_id));
CREATE POLICY "Teachers manage progress" ON public.student_progress FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read published progress" ON public.student_progress FOR SELECT TO authenticated USING (published AND EXISTS (SELECT 1 FROM public.student_enrollments e WHERE e.id = enrollment_id AND (public.is_student_self(e.student_id) OR public.is_parent_of_student(e.student_id))));
CREATE POLICY "Teachers manage parent reports" ON public.parent_progress_reports FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read published parent reports" ON public.parent_progress_reports FOR SELECT TO authenticated USING (published_at IS NOT NULL AND (public.is_student_self(student_id) OR public.is_parent_of_student(student_id)));
CREATE POLICY "Teachers manage packages" ON public.lesson_packages FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read packages" ON public.lesson_packages FOR SELECT TO authenticated USING (public.is_student_self(student_id) OR public.is_parent_of_student(student_id));
CREATE POLICY "Teachers manage package transactions" ON public.package_transactions FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read package transactions" ON public.package_transactions FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.lesson_packages p WHERE p.id = package_id AND (public.is_student_self(p.student_id) OR public.is_parent_of_student(p.student_id))));
CREATE POLICY "Teachers manage payments" ON public.payments FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());
CREATE POLICY "Families read payments" ON public.payments FOR SELECT TO authenticated USING (public.is_student_self(student_id) OR public.is_parent_of_student(student_id));
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Teachers manage notifications" ON public.notifications FOR ALL TO authenticated USING (public.is_teacher()) WITH CHECK (public.is_teacher());

CREATE OR REPLACE FUNCTION public.cancel_lesson_secure(_lesson_id uuid, _note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_lesson public.lessons%ROWTYPE; v_role public.app_role; v_parent_name text;
BEGIN
  SELECT * INTO v_lesson FROM public.lessons WHERE id = _lesson_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lesson not found'; END IF;
  SELECT role INTO v_role FROM public.user_roles WHERE user_id = auth.uid() ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'parent' THEN 2 ELSE 3 END LIMIT 1;
  IF v_role IS NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF v_role = 'parent' AND NOT public.is_parent_of_student(v_lesson.student_id) THEN RAISE EXCEPTION 'Not authorized for this student'; END IF;
  IF v_role = 'student' THEN RAISE EXCEPTION 'Students cannot cancel lessons'; END IF;
  IF v_role = 'parent' AND v_lesson.scheduled_start_at < now() + interval '24 hours' THEN RAISE EXCEPTION 'Changes must be made by your teacher because the lesson starts in less than 24 hours'; END IF;
  IF v_lesson.status NOT IN ('upcoming','pending') OR (v_role = 'parent' AND v_lesson.status <> 'upcoming') THEN RAISE EXCEPTION 'Only upcoming lessons can be cancelled'; END IF;
  UPDATE public.lessons SET status = 'cancelled', cancellation_reason = NULLIF(BTRIM(_note), ''), last_modified_by = auth.uid(), changed_by_role = v_role, updated_at = now() WHERE id = _lesson_id;
  INSERT INTO public.lesson_change_history (lesson_id, actor_id, actor_role, action, previous_start_at, note) VALUES (_lesson_id, auth.uid(), v_role, 'cancelled', v_lesson.scheduled_start_at, NULLIF(BTRIM(_note), ''));
  SELECT full_name INTO v_parent_name FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.notifications (user_id, lesson_id, title, message, type)
  SELECT ur.user_id, _lesson_id, CASE WHEN v_role = 'parent' THEN 'Parent cancelled a lesson' ELSE 'Lesson cancelled' END,
    COALESCE(v_parent_name, 'The teacher') || ' cancelled ' || (SELECT full_name FROM public.students WHERE id = v_lesson.student_id) || '''s lesson scheduled for ' || to_char(v_lesson.scheduled_start_at AT TIME ZONE 'UTC', 'Dy, Mon DD at HH24:MI') || ' UTC.' || CASE WHEN NULLIF(BTRIM(_note), '') IS NOT NULL THEN ' Note: ' || BTRIM(_note) ELSE '' END, 'lesson_cancelled'
  FROM public.user_roles ur WHERE ur.role = 'admin';
  RETURN _lesson_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reschedule_lesson_secure(_lesson_id uuid, _new_start_at timestamptz, _note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_lesson public.lessons%ROWTYPE; v_replacement uuid; v_role public.app_role;
  v_tz text; v_local timestamp; v_weekday integer; v_duration interval;
  v_intervals jsonb; v_exception public.teacher_availability_exceptions%ROWTYPE;
  v_parent_name text;
BEGIN
  PERFORM pg_advisory_xact_lock(842771);
  SELECT * INTO v_lesson FROM public.lessons WHERE id = _lesson_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lesson not found'; END IF;
  SELECT role INTO v_role FROM public.user_roles WHERE user_id = auth.uid() ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'parent' THEN 2 ELSE 3 END LIMIT 1;
  IF v_role IS NULL OR v_role = 'student' THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF v_role = 'parent' AND NOT public.is_parent_of_student(v_lesson.student_id) THEN RAISE EXCEPTION 'Not authorized for this student'; END IF;
  IF v_lesson.status NOT IN ('upcoming','pending') OR (v_role = 'parent' AND v_lesson.status <> 'upcoming') THEN RAISE EXCEPTION 'Only upcoming lessons can be rescheduled'; END IF;
  IF v_role = 'parent' AND v_lesson.scheduled_start_at < now() + interval '24 hours' THEN RAISE EXCEPTION 'Changes must be made by your teacher because the lesson starts in less than 24 hours'; END IF;
  IF _new_start_at <= now() THEN RAISE EXCEPTION 'The new lesson time must be in the future'; END IF;
  v_duration := v_lesson.scheduled_end_at - v_lesson.scheduled_start_at;
  SELECT timezone INTO v_tz FROM public.teacher_working_hours ORDER BY weekday LIMIT 1;
  v_tz := COALESCE(v_tz, 'UTC');
  v_local := _new_start_at AT TIME ZONE v_tz;
  v_weekday := extract(isodow FROM v_local);
  SELECT * INTO v_exception FROM public.teacher_availability_exceptions WHERE exception_date = v_local::date;
  IF FOUND THEN
    IF v_exception.is_day_off THEN RAISE EXCEPTION 'The teacher is not available on this date'; END IF;
    v_intervals := COALESCE(v_exception.intervals, '[]'::jsonb);
  ELSE
    SELECT intervals INTO v_intervals FROM public.teacher_working_hours WHERE weekday = v_weekday;
  END IF;
  IF COALESCE(v_intervals, '[]'::jsonb) = '[]'::jsonb OR NOT EXISTS (
    SELECT 1 FROM jsonb_to_recordset(v_intervals) AS x(start time, "end" time)
    WHERE v_local::time >= x.start AND (v_local + v_duration)::time <= x."end"
  ) THEN RAISE EXCEPTION 'The selected slot is outside the teacher working hours'; END IF;
  IF EXISTS (SELECT 1 FROM public.teacher_blocked_periods b WHERE b.start_at < _new_start_at + v_duration AND b.end_at > _new_start_at) THEN RAISE EXCEPTION 'The selected slot overlaps an unavailable period'; END IF;
  IF EXISTS (SELECT 1 FROM public.lessons l WHERE l.id <> _lesson_id AND l.status IN ('upcoming','pending') AND l.scheduled_start_at < _new_start_at + v_duration AND l.scheduled_end_at > _new_start_at) THEN RAISE EXCEPTION 'This slot has just been booked. Please choose another time'; END IF;
  INSERT INTO public.lessons (student_id, course_id, recurring_schedule_id, original_start_at, original_end_at, scheduled_start_at, scheduled_end_at, status, created_by, last_modified_by, changed_by_role, rescheduling_note, rescheduled_from_lesson_id, meeting_link, notes, consume_package, package_id)
  VALUES (v_lesson.student_id, v_lesson.course_id, v_lesson.recurring_schedule_id, v_lesson.original_start_at, v_lesson.original_end_at, _new_start_at, _new_start_at + v_duration, 'upcoming', auth.uid(), auth.uid(), v_role, NULLIF(BTRIM(_note), ''), _lesson_id, v_lesson.meeting_link, v_lesson.notes, v_lesson.consume_package, v_lesson.package_id)
  RETURNING id INTO v_replacement;
  UPDATE public.lessons SET status = 'rescheduled', rescheduled_to_lesson_id = v_replacement, rescheduling_note = NULLIF(BTRIM(_note), ''), last_modified_by = auth.uid(), changed_by_role = v_role, updated_at = now() WHERE id = _lesson_id;
  INSERT INTO public.lesson_change_history (lesson_id, actor_id, actor_role, action, previous_start_at, new_start_at, note) VALUES (_lesson_id, auth.uid(), v_role, 'rescheduled', v_lesson.scheduled_start_at, _new_start_at, NULLIF(BTRIM(_note), ''));
  SELECT full_name INTO v_parent_name FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.notifications (user_id, lesson_id, title, message, type)
  SELECT ur.user_id, v_replacement, CASE WHEN v_role = 'parent' THEN 'Parent rescheduled a lesson' ELSE 'Lesson rescheduled' END,
    COALESCE(v_parent_name, 'The teacher') || ' rescheduled ' || (SELECT full_name FROM public.students WHERE id = v_lesson.student_id) || '''s lesson from ' || to_char(v_lesson.scheduled_start_at AT TIME ZONE 'UTC', 'Dy, Mon DD at HH24:MI') || ' to ' || to_char(_new_start_at AT TIME ZONE 'UTC', 'Dy, Mon DD at HH24:MI') || ' UTC.' || CASE WHEN NULLIF(BTRIM(_note), '') IS NOT NULL THEN ' Note: ' || BTRIM(_note) ELSE '' END, 'lesson_rescheduled'
  FROM public.user_roles ur WHERE ur.role = 'admin';
  RETURN v_replacement;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_available_lesson_slots(_lesson_id uuid, _days integer DEFAULT 14)
RETURNS TABLE (start_at timestamptz, end_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_lesson public.lessons%ROWTYPE; v_tz text; v_duration interval;
BEGIN
  IF _days < 1 OR _days > 60 THEN RAISE EXCEPTION 'Days must be between 1 and 60'; END IF;
  SELECT * INTO v_lesson FROM public.lessons WHERE id = _lesson_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lesson not found'; END IF;
  IF NOT public.is_teacher() AND NOT public.is_parent_of_student(v_lesson.student_id) THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT timezone INTO v_tz FROM public.teacher_working_hours ORDER BY weekday LIMIT 1;
  v_tz := COALESCE(v_tz, 'UTC');
  v_duration := v_lesson.scheduled_end_at - v_lesson.scheduled_start_at;
  RETURN QUERY
  WITH candidates AS (
    SELECT generate_series(date_trunc('hour', now()) + interval '1 hour', now() + make_interval(days => _days), interval '30 minutes') AS candidate
  ), checked AS (
    SELECT candidate,
      candidate AT TIME ZONE v_tz AS local_candidate,
      COALESCE((SELECT e.intervals FROM public.teacher_availability_exceptions e WHERE e.exception_date = (candidate AT TIME ZONE v_tz)::date AND NOT e.is_day_off),
        (SELECT w.intervals FROM public.teacher_working_hours w WHERE w.weekday = extract(isodow FROM candidate AT TIME ZONE v_tz) AND NOT EXISTS (SELECT 1 FROM public.teacher_availability_exceptions e WHERE e.exception_date = (candidate AT TIME ZONE v_tz)::date AND e.is_day_off)), '[]'::jsonb) AS intervals
    FROM candidates
  )
  SELECT c.candidate, c.candidate + v_duration FROM checked c
  WHERE EXISTS (
    SELECT 1 FROM jsonb_to_recordset(c.intervals) AS x(start time, "end" time)
    WHERE c.local_candidate::time >= x.start AND (c.local_candidate + v_duration)::time <= x."end"
  )
  AND NOT EXISTS (SELECT 1 FROM public.teacher_blocked_periods b WHERE b.start_at < c.candidate + v_duration AND b.end_at > c.candidate)
  AND NOT EXISTS (SELECT 1 FROM public.lessons l WHERE l.id <> _lesson_id AND l.status IN ('upcoming','pending') AND l.scheduled_start_at < c.candidate + v_duration AND l.scheduled_end_at > c.candidate)
  ORDER BY c.candidate;
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_lesson_secure(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reschedule_lesson_secure(uuid, timestamptz, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_available_lesson_slots(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_lesson_secure(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reschedule_lesson_secure(uuid, timestamptz, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_available_lesson_slots(uuid, integer) TO authenticated;

INSERT INTO public.courses (name, description, category, difficulty_level, learning_objectives, estimated_hours, color) VALUES
('Python Foundations', 'Build confident problem-solving skills through creative Python projects.', 'Programming', 'Beginner', ARRAY['Write clear Python programs','Solve problems with logic','Build independent projects'], 32, 'emerald'),
('Scratch Programming', 'Learn coding foundations through stories, games, and animation.', 'Programming', 'Beginner', ARRAY['Understand sequences and loops','Create interactive stories','Design simple games'], 20, 'amber'),
('Web Development', 'Design and build responsive websites with HTML, CSS, and JavaScript.', 'Web', 'Intermediate', ARRAY['Structure accessible pages','Style responsive layouts','Add interaction with JavaScript'], 40, 'blue'),
('Roblox Studio', 'Create imaginative Roblox worlds and script game mechanics with Lua.', 'Game development', 'Intermediate', ARRAY['Build 3D worlds','Script game mechanics','Publish a complete game'], 28, 'violet'),
('Artificial Intelligence', 'Explore machine learning ideas through practical, age-appropriate projects.', 'Technology', 'Advanced', ARRAY['Understand data and models','Train a simple classifier','Evaluate AI responsibly'], 24, 'rose');

INSERT INTO public.teacher_working_hours (weekday, intervals, timezone) VALUES
(1, '[{"start":"14:00","end":"20:00"}]', 'UTC'),
(2, '[{"start":"10:00","end":"13:00"},{"start":"15:00","end":"19:00"}]', 'UTC'),
(3, '[{"start":"14:00","end":"20:00"}]', 'UTC'),
(4, '[]', 'UTC'),
(5, '[{"start":"12:00","end":"18:00"}]', 'UTC'),
(6, '[{"start":"10:00","end":"15:00"}]', 'UTC'),
(7, '[]', 'UTC');

INSERT INTO public.students (id, full_name, email, timezone, preferred_language, enrollment_date, internal_notes) VALUES
('10000000-0000-4000-8000-000000000001', 'Emma Smith', 'emma@example.com', 'Europe/London', 'English', current_date - 150, 'Enjoys visual projects and creative challenges.'),
('10000000-0000-4000-8000-000000000002', 'Noah Williams', 'noah@example.com', 'Europe/London', 'English', current_date - 110, 'Preparing a personal portfolio website.'),
('10000000-0000-4000-8000-000000000003', 'Sophia Brown', 'sophia@example.com', 'Europe/Berlin', 'English', current_date - 85, 'Strong logical thinking; encourage explaining choices.'),
('10000000-0000-4000-8000-000000000004', 'Liam Johnson', 'liam@example.com', 'America/New_York', 'English', current_date - 42, 'Interested in multiplayer game design.');

INSERT INTO public.parents (id, full_name, email, preferred_language) VALUES
('20000000-0000-4000-8000-000000000001', 'David Smith', 'david@example.com', 'English'),
('20000000-0000-4000-8000-000000000002', 'Olivia Williams', 'olivia@example.com', 'English'),
('20000000-0000-4000-8000-000000000003', 'James Brown', 'james@example.com', 'English');

INSERT INTO public.parent_student_relationships (parent_id, student_id) VALUES
('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002'),
('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003'),
('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000004');

INSERT INTO public.student_enrollments (student_id, course_id, progress_percent)
SELECT s.id, c.id, p.progress FROM (VALUES
('10000000-0000-4000-8000-000000000001'::uuid, 'Python Foundations', 68),
('10000000-0000-4000-8000-000000000001'::uuid, 'Web Development', 24),
('10000000-0000-4000-8000-000000000002'::uuid, 'Web Development', 45),
('10000000-0000-4000-8000-000000000003'::uuid, 'Scratch Programming', 82),
('10000000-0000-4000-8000-000000000004'::uuid, 'Roblox Studio', 36)
) AS p(student_id, course_name, progress)
JOIN public.students s ON s.id = p.student_id JOIN public.courses c ON c.name = p.course_name;

INSERT INTO public.lessons (id, student_id, course_id, original_start_at, original_end_at, scheduled_start_at, scheduled_end_at, status, meeting_link)
SELECT l.lesson_id, l.student_id, c.id, l.start_at, l.start_at + interval '60 minutes', l.start_at, l.start_at + interval '60 minutes', l.status, 'https://meet.jit.si/itland-learning'
FROM (VALUES
('30000000-0000-4000-8000-000000000001'::uuid, '10000000-0000-4000-8000-000000000001'::uuid, 'Python Foundations', date_trunc('day', now()) + interval '15 hours', 'upcoming'),
('30000000-0000-4000-8000-000000000002'::uuid, '10000000-0000-4000-8000-000000000002'::uuid, 'Web Development', date_trunc('day', now()) + interval '17 hours', 'upcoming'),
('30000000-0000-4000-8000-000000000003'::uuid, '10000000-0000-4000-8000-000000000003'::uuid, 'Scratch Programming', date_trunc('day', now()) + interval '1 day 16 hours', 'upcoming'),
('30000000-0000-4000-8000-000000000004'::uuid, '10000000-0000-4000-8000-000000000004'::uuid, 'Roblox Studio', date_trunc('day', now()) + interval '3 days 14 hours', 'upcoming'),
('30000000-0000-4000-8000-000000000005'::uuid, '10000000-0000-4000-8000-000000000001'::uuid, 'Python Foundations', now() - interval '2 days', 'conducted'),
('30000000-0000-4000-8000-000000000006'::uuid, '10000000-0000-4000-8000-000000000002'::uuid, 'Web Development', now() - interval '3 days', 'conducted'),
('30000000-0000-4000-8000-000000000007'::uuid, '10000000-0000-4000-8000-000000000003'::uuid, 'Scratch Programming', now() - interval '4 days', 'conducted'),
('30000000-0000-4000-8000-000000000008'::uuid, '10000000-0000-4000-8000-000000000004'::uuid, 'Roblox Studio', now() - interval '5 days', 'cancelled')
) AS l(lesson_id, student_id, course_name, start_at, status)
JOIN public.courses c ON c.name = l.course_name;

INSERT INTO public.lesson_packages (id, student_id, name, lessons_purchased, expiration_date, price, currency, payment_status) VALUES
('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Python · 20 lessons', 20, current_date + 120, 600, 'USD', 'paid'),
('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Web · 10 lessons', 10, current_date + 60, 350, 'USD', 'paid'),
('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'Scratch · 20 lessons', 20, current_date + 100, 500, 'USD', 'paid'),
('40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004', 'Roblox · 10 lessons', 10, current_date + 45, 350, 'USD', 'pending');

INSERT INTO public.package_transactions (package_id, amount, explanation) VALUES
('40000000-0000-4000-8000-000000000001', 20, 'Package purchased'),
('40000000-0000-4000-8000-000000000001', -17, '17 lessons conducted'),
('40000000-0000-4000-8000-000000000002', 10, 'Package purchased'),
('40000000-0000-4000-8000-000000000002', -8, '8 lessons conducted'),
('40000000-0000-4000-8000-000000000003', 20, 'Package purchased'),
('40000000-0000-4000-8000-000000000003', -12, '12 lessons conducted'),
('40000000-0000-4000-8000-000000000004', 10, 'Package purchased'),
('40000000-0000-4000-8000-000000000004', -4, '4 lessons conducted');

INSERT INTO public.payments (student_id, package_id, amount, currency, payment_method, status) VALUES
('10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 600, 'USD', 'Bank transfer', 'paid'),
('10000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', 350, 'USD', 'Card', 'paid'),
('10000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000003', 500, 'USD', 'Bank transfer', 'paid'),
('10000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000004', 350, 'USD', 'Bank transfer', 'pending');

INSERT INTO public.parent_progress_reports (student_id, cycle_number, period_start, period_end, conducted_lessons, topics_covered, skills_acquired, strengths, areas_for_improvement, recommendations, next_objectives, status, published_at)
VALUES ('10000000-0000-4000-8000-000000000001', 1, current_date - 45, current_date - 12, 5, ARRAY['Variables and data types','Loops','Functions','Lists','Debugging'], ARRAY['Decomposition','Algorithmic thinking','Debugging'], 'Emma is curious, persistent, and happily experiments with new ideas.', 'Remembering to name variables descriptively.', 'Continue building small projects and explaining each design choice.', 'Dictionaries and a personal quiz project.', 'sent', now() - interval '10 days');

INSERT INTO public.homework (student_id, lesson_id, title, description, instructions, due_at, status) VALUES
('10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000005', 'Build a habit tracker', 'Create a small Python program that tracks a weekly habit.', 'Use lists and functions. Add comments explaining your approach.', now() + interval '2 days', 'assigned'),
('10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000006', 'Portfolio hero section', 'Build the opening section of your portfolio.', 'Make it responsive and include a short personal introduction.', now() + interval '1 day', 'in_progress'),
('10000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000007', 'Animate a character', 'Add movement and speech to your Scratch character.', 'Use at least one loop and one event.', now() - interval '1 day', 'submitted');


-- 0001_add_secure_lesson_completion_workflow.sql
CREATE OR REPLACE FUNCTION public.complete_lesson_secure(
  _lesson_id uuid,
  _topics text[],
  _activities text,
  _skills text[],
  _performance text,
  _achievements text,
  _comments text,
  _attendance text,
  _attendance_explanation text,
  _package_id uuid,
  _progress_percent integer,
  _publish boolean
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_lesson public.lessons%ROWTYPE;
  v_package public.lesson_packages%ROWTYPE;
  v_conducted integer;
  v_cycle integer;
BEGIN
  IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can complete lessons'; END IF;
  IF _attendance NOT IN ('present','absent','late','excused_absence') THEN RAISE EXCEPTION 'Invalid attendance status'; END IF;
  IF _progress_percent < 0 OR _progress_percent > 100 THEN RAISE EXCEPTION 'Progress must be between 0 and 100'; END IF;
  PERFORM pg_advisory_xact_lock(857722);
  SELECT * INTO v_lesson FROM public.lessons WHERE id = _lesson_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lesson not found'; END IF;
  IF v_lesson.status NOT IN ('upcoming','pending') THEN RAISE EXCEPTION 'This lesson has already been completed or closed'; END IF;
  IF _package_id IS NOT NULL THEN
    SELECT * INTO v_package FROM public.lesson_packages WHERE id = _package_id AND student_id = v_lesson.student_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The selected package does not belong to this student'; END IF;
    IF COALESCE((SELECT SUM(amount) FROM public.package_transactions WHERE package_id = _package_id), 0) <= 0 THEN RAISE EXCEPTION 'The selected package has no lessons remaining'; END IF;
  END IF;
  UPDATE public.lessons SET status = 'conducted', package_id = _package_id, last_modified_by = auth.uid(), changed_by_role = 'admin', updated_at = now() WHERE id = _lesson_id;
  INSERT INTO public.lesson_reports (lesson_id, topics_covered, activities_completed, skills_learned, performance, achievements, comments, published_at)
  VALUES (_lesson_id, _topics, _activities, _skills, NULLIF(_performance, ''), NULLIF(_achievements, ''), NULLIF(_comments, ''), CASE WHEN _publish THEN now() ELSE NULL END)
  ON CONFLICT (lesson_id) DO UPDATE SET topics_covered = EXCLUDED.topics_covered, activities_completed = EXCLUDED.activities_completed, skills_learned = EXCLUDED.skills_learned, performance = EXCLUDED.performance, achievements = EXCLUDED.achievements, comments = EXCLUDED.comments, published_at = EXCLUDED.published_at, updated_at = now();
  INSERT INTO public.attendance_records (lesson_id, student_id, status, explanation)
  VALUES (_lesson_id, v_lesson.student_id, _attendance, NULLIF(_attendance_explanation, ''))
  ON CONFLICT (lesson_id) DO UPDATE SET status = EXCLUDED.status, explanation = EXCLUDED.explanation;
  UPDATE public.student_enrollments SET progress_percent = _progress_percent WHERE student_id = v_lesson.student_id AND course_id = v_lesson.course_id;
  IF _package_id IS NOT NULL AND v_lesson.consume_package THEN
    INSERT INTO public.package_transactions (package_id, lesson_id, amount, explanation, created_by) VALUES (_package_id, _lesson_id, -1, 'Lesson conducted', auth.uid());
  END IF;
  INSERT INTO public.lesson_change_history (lesson_id, actor_id, actor_role, action, note) VALUES (_lesson_id, auth.uid(), 'admin', 'conducted', CASE WHEN _publish THEN 'Lesson report published' ELSE 'Lesson report saved as draft' END);
  SELECT count(*) INTO v_conducted FROM public.lessons WHERE student_id = v_lesson.student_id AND status = 'conducted';
  IF v_conducted % 5 = 0 THEN
    v_cycle := v_conducted / 5;
    INSERT INTO public.parent_progress_reports (student_id, cycle_number, period_start, period_end, course_ids, conducted_lessons, status)
    VALUES (v_lesson.student_id, v_cycle, current_date - 35, current_date, ARRAY[v_lesson.course_id], 5, 'not_started')
    ON CONFLICT (student_id, cycle_number) DO NOTHING;
    INSERT INTO public.notifications (user_id, lesson_id, title, message, type)
    SELECT user_id, _lesson_id, 'Five-lesson report due', (SELECT full_name FROM public.students WHERE id = v_lesson.student_id) || ' has completed ' || v_conducted || ' lessons. Report ' || v_cycle || ' is ready to prepare.', 'parent_report_due' FROM public.user_roles WHERE role = 'admin';
  END IF;
  RETURN _lesson_id;
END;
$$;
REVOKE ALL ON FUNCTION public.complete_lesson_secure(uuid, text[], text, text[], text, text, text, text, text, uuid, integer, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_lesson_secure(uuid, text[], text, text[], text, text, text, text, text, uuid, integer, boolean) TO authenticated;


-- 0002_keep_lesson_drafts_private_until_published.sql
CREATE OR REPLACE FUNCTION public.complete_lesson_secure(
  _lesson_id uuid,
  _topics text[],
  _activities text,
  _skills text[],
  _performance text,
  _achievements text,
  _comments text,
  _attendance text,
  _attendance_explanation text,
  _package_id uuid,
  _progress_percent integer,
  _publish boolean
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_lesson public.lessons%ROWTYPE;
  v_package public.lesson_packages%ROWTYPE;
  v_conducted integer;
  v_cycle integer;
BEGIN
  IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can complete lessons'; END IF;
  IF _attendance NOT IN ('present','absent','late','excused_absence') THEN RAISE EXCEPTION 'Invalid attendance status'; END IF;
  IF _progress_percent < 0 OR _progress_percent > 100 THEN RAISE EXCEPTION 'Progress must be between 0 and 100'; END IF;
  PERFORM pg_advisory_xact_lock(857722);
  SELECT * INTO v_lesson FROM public.lessons WHERE id = _lesson_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lesson not found'; END IF;
  IF v_lesson.status NOT IN ('upcoming','pending') THEN RAISE EXCEPTION 'This lesson has already been completed or closed'; END IF;
  IF _publish AND _package_id IS NOT NULL THEN
    SELECT * INTO v_package FROM public.lesson_packages WHERE id = _package_id AND student_id = v_lesson.student_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'The selected package does not belong to this student'; END IF;
    IF COALESCE((SELECT SUM(amount) FROM public.package_transactions WHERE package_id = _package_id), 0) <= 0 THEN RAISE EXCEPTION 'The selected package has no lessons remaining'; END IF;
  END IF;
  IF _publish THEN
    UPDATE public.lessons SET status = 'conducted', package_id = _package_id, last_modified_by = auth.uid(), changed_by_role = 'admin', updated_at = now() WHERE id = _lesson_id;
  END IF;
  INSERT INTO public.lesson_reports (lesson_id, topics_covered, activities_completed, skills_learned, performance, achievements, comments, published_at)
  VALUES (_lesson_id, _topics, _activities, _skills, NULLIF(_performance, ''), NULLIF(_achievements, ''), NULLIF(_comments, ''), CASE WHEN _publish THEN now() ELSE NULL END)
  ON CONFLICT (lesson_id) DO UPDATE SET topics_covered = EXCLUDED.topics_covered, activities_completed = EXCLUDED.activities_completed, skills_learned = EXCLUDED.skills_learned, performance = EXCLUDED.performance, achievements = EXCLUDED.achievements, comments = EXCLUDED.comments, published_at = EXCLUDED.published_at, updated_at = now();
  IF NOT _publish THEN
    INSERT INTO public.lesson_change_history (lesson_id, actor_id, actor_role, action, note) VALUES (_lesson_id, auth.uid(), 'admin', 'draft_saved', 'Lesson report saved as private draft');
    RETURN _lesson_id;
  END IF;
  INSERT INTO public.attendance_records (lesson_id, student_id, status, explanation)
  VALUES (_lesson_id, v_lesson.student_id, _attendance, NULLIF(_attendance_explanation, ''))
  ON CONFLICT (lesson_id) DO UPDATE SET status = EXCLUDED.status, explanation = EXCLUDED.explanation;
  UPDATE public.student_enrollments SET progress_percent = _progress_percent WHERE student_id = v_lesson.student_id AND course_id = v_lesson.course_id;
  IF _package_id IS NOT NULL AND v_lesson.consume_package THEN
    INSERT INTO public.package_transactions (package_id, lesson_id, amount, explanation, created_by) VALUES (_package_id, _lesson_id, -1, 'Lesson conducted', auth.uid());
  END IF;
  INSERT INTO public.lesson_change_history (lesson_id, actor_id, actor_role, action, note) VALUES (_lesson_id, auth.uid(), 'admin', 'conducted', 'Lesson report published');
  SELECT count(*) INTO v_conducted FROM public.lessons WHERE student_id = v_lesson.student_id AND status = 'conducted';
  IF v_conducted % 5 = 0 THEN
    v_cycle := v_conducted / 5;
    INSERT INTO public.parent_progress_reports (student_id, cycle_number, period_start, period_end, course_ids, conducted_lessons, status)
    VALUES (v_lesson.student_id, v_cycle, current_date - 35, current_date, ARRAY[v_lesson.course_id], 5, 'not_started')
    ON CONFLICT (student_id, cycle_number) DO NOTHING;
    INSERT INTO public.notifications (user_id, lesson_id, title, message, type)
    SELECT user_id, _lesson_id, 'Five-lesson report due', (SELECT full_name FROM public.students WHERE id = v_lesson.student_id) || ' has completed ' || v_conducted || ' lessons. Report ' || v_cycle || ' is ready to prepare.', 'parent_report_due' FROM public.user_roles WHERE role = 'admin';
  END IF;
  RETURN _lesson_id;
END;
$$;


-- 0003_enable_live_teacher_notifications.sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- 0004_save_family_atomically.sql
CREATE OR REPLACE FUNCTION public.save_family_secure(_parent_id uuid, _full_name text, _email text, _phone text, _child_ids uuid[]) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can manage families'; END IF;
 IF length(trim(_full_name)) = 0 THEN RAISE EXCEPTION 'Enter the parent full name'; END IF;
 IF _parent_id IS NULL THEN
  INSERT INTO public.parents(full_name,email,phone) VALUES(trim(_full_name),nullif(trim(_email),''),nullif(trim(_phone),'')) RETURNING id INTO v_id;
 ELSE
  UPDATE public.parents SET full_name=trim(_full_name), email=nullif(trim(_email),''), phone=nullif(trim(_phone),'') WHERE id=_parent_id RETURNING id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Parent not found'; END IF;
 END IF;
 DELETE FROM public.parent_student_relationships WHERE parent_id=v_id;
 INSERT INTO public.parent_student_relationships(parent_id,student_id) SELECT v_id, child_id FROM (SELECT DISTINCT unnest(_child_ids) AS child_id) children;
 RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.save_family_secure(uuid,text,text,text,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_family_secure(uuid,text,text,text,uuid[]) TO authenticated,service_role;

-- 0005_allow_new_family_without_parent_id.sql
ALTER FUNCTION public.save_family_secure(uuid,text,text,text,uuid[]) RENAME TO save_family_with_id_secure;
CREATE FUNCTION public.save_family_secure(_full_name text, _email text, _phone text, _child_ids uuid[], _parent_id uuid DEFAULT NULL) RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$ SELECT public.save_family_with_id_secure(_parent_id,_full_name,_email,_phone,_child_ids); $$;
REVOKE ALL ON FUNCTION public.save_family_secure(text,text,text,uuid[],uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_family_secure(text,text,text,uuid[],uuid) TO authenticated,service_role;

-- 0006_finish_secure_school_records.sql
ALTER TABLE public.homework ADD COLUMN teacher_feedback text NOT NULL DEFAULT '', ADD COLUMN reviewed_at timestamptz;
ALTER POLICY "Students update own homework" ON public.homework USING (false) WITH CHECK (false);
ALTER POLICY "Students manage own submissions" ON public.homework_submissions USING (false) WITH CHECK (false);
CREATE POLICY "Students read own submissions" ON public.homework_submissions FOR SELECT TO authenticated USING (public.is_student_self(student_id));

CREATE OR REPLACE FUNCTION public.submit_homework_secure(_homework_id uuid, _comments text, _links text[], _submission_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h public.homework; existing public.homework_submissions;
BEGIN
 SELECT * INTO h FROM public.homework WHERE id = _homework_id FOR UPDATE;
 IF h.id IS NULL OR NOT public.has_role(auth.uid(), 'student') OR NOT public.is_student_self(h.student_id) THEN RAISE EXCEPTION 'Only the assigned student can submit this homework'; END IF;
 SELECT * INTO existing FROM public.homework_submissions WHERE id = _submission_id;
 IF existing.id IS NOT NULL THEN
   IF existing.homework_id <> h.id OR existing.student_id <> h.student_id THEN RAISE EXCEPTION 'Submission does not match assignment'; END IF;
   RETURN existing.id;
 END IF;
 IF h.status = 'completed' THEN RAISE EXCEPTION 'This assignment has already been reviewed'; END IF;
 IF length(btrim(COALESCE(_comments,''))) = 0 AND cardinality(COALESCE(_links,'{}')) = 0 THEN RAISE EXCEPTION 'Add work or a project link'; END IF;
 IF length(COALESCE(_comments,'')) > 5000 OR cardinality(_links) > 10 OR EXISTS (SELECT 1 FROM unnest(_links) link WHERE link !~* '^https?://') THEN RAISE EXCEPTION 'Invalid submission'; END IF;
 INSERT INTO public.homework_submissions(id, homework_id, student_id, comments, links) VALUES (_submission_id, h.id, h.student_id, btrim(_comments), _links);
 UPDATE public.homework SET status = 'submitted', updated_at = now() WHERE id = h.id;
 RETURN _submission_id;
END; $$;
REVOKE ALL ON FUNCTION public.submit_homework_secure(uuid,text,text[],uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_homework_secure(uuid,text,text[],uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_homework_secure(_homework_id uuid, _feedback text, _complete boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can review homework'; END IF;
 IF length(_feedback) > 5000 THEN RAISE EXCEPTION 'Feedback is too long'; END IF;
 UPDATE public.homework SET teacher_feedback = btrim(_feedback), reviewed_at = now(), status = CASE WHEN _complete THEN 'completed' ELSE 'in_progress' END, updated_at = now() WHERE id = _homework_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assignment not found'; END IF;
 RETURN _homework_id;
END; $$;
REVOKE ALL ON FUNCTION public.review_homework_secure(uuid,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_homework_secure(uuid,text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_payment_secure(_record_id uuid, _student_id uuid, _amount numeric, _currency text, _payment_date date, _method text, _status text, _reference text, _notes text, _package_id uuid DEFAULT NULL, _package_name text DEFAULT NULL, _lessons integer DEFAULT NULL, _expiration date DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p_id uuid := _package_id; prior public.payments;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can record payments'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_record_id::text, 0));
 SELECT * INTO prior FROM public.payments WHERE id = _record_id;
 IF prior.id IS NOT NULL THEN
   IF prior.student_id <> _student_id THEN RAISE EXCEPTION 'Payment does not match student'; END IF;
   RETURN prior.id;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = _student_id) THEN RAISE EXCEPTION 'Student not found'; END IF;
 IF _amount < 0 OR _amount > 9999999999.99 OR _currency NOT IN ('USD','EUR','GBP','UAH','PLN') OR _status NOT IN ('paid','pending','overdue','refunded') THEN RAISE EXCEPTION 'Invalid payment details'; END IF;
 IF p_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.lesson_packages WHERE id = p_id AND student_id = _student_id) THEN RAISE EXCEPTION 'Package belongs to a different student'; END IF;
 IF _package_name IS NOT NULL THEN
   IF p_id IS NOT NULL OR length(btrim(_package_name)) = 0 OR _lessons IS NULL OR _lessons < 1 OR _lessons > 10000 OR (_expiration IS NOT NULL AND _expiration < _payment_date) THEN RAISE EXCEPTION 'Invalid package details'; END IF;
   INSERT INTO public.lesson_packages(student_id,name,lessons_purchased,price,currency,purchase_date,expiration_date,payment_status) VALUES(_student_id,btrim(_package_name),_lessons,_amount,_currency,_payment_date,_expiration,_status) RETURNING id INTO p_id;
   INSERT INTO public.package_transactions(package_id,amount,explanation,created_by) VALUES(p_id,_lessons,'Opening package balance',auth.uid());
 END IF;
 INSERT INTO public.payments(id,student_id,package_id,amount,currency,payment_date,payment_method,status,transaction_reference,notes) VALUES(_record_id,_student_id,p_id,_amount,_currency,_payment_date,_method,_status,NULLIF(_reference,''),NULLIF(_notes,''));
 RETURN _record_id;
END; $$;
REVOKE ALL ON FUNCTION public.record_payment_secure(uuid,uuid,numeric,text,date,text,text,text,text,uuid,text,integer,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_payment_secure(uuid,uuid,numeric,text,date,text,text,text,text,uuid,text,integer,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_progress_report_secure(_student_id uuid, _cycle integer, _content jsonb, _publish boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE count_completed integer; report_id uuid; was_published boolean; first_day date; last_day date; cycle_count integer;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can save reports'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_student_id::text, 1));
 SELECT count(*) INTO count_completed FROM public.lessons WHERE student_id = _student_id AND status = 'conducted';
 IF _cycle < 1 OR _cycle > greatest(1,ceil(count_completed::numeric / 5)::integer) THEN RAISE EXCEPTION 'Invalid report cycle'; END IF;
 SELECT count(*),min(scheduled_start_at::date),max(scheduled_start_at::date) INTO cycle_count,first_day,last_day FROM (SELECT scheduled_start_at FROM public.lessons WHERE student_id = _student_id AND status = 'conducted' ORDER BY scheduled_start_at,id OFFSET ((_cycle - 1)*5) LIMIT 5) l;
 SELECT published_at IS NOT NULL INTO was_published FROM public.parent_progress_reports WHERE student_id = _student_id AND cycle_number = _cycle;
 IF was_published AND NOT _publish THEN RAISE EXCEPTION 'Published reports cannot be changed back to private drafts'; END IF;
 IF length(_content::text) > 25000 THEN RAISE EXCEPTION 'Report is too long'; END IF;
 INSERT INTO public.parent_progress_reports(student_id,cycle_number,conducted_lessons,period_start,period_end,strengths,areas_for_improvement,recommendations,next_objectives,comments,status,published_at,sent_at)
 VALUES(_student_id,_cycle,cycle_count,first_day,last_day,_content->>'strengths',_content->>'improvements',_content->>'recommendations',_content->>'objectives',_content->>'comments',CASE WHEN _publish THEN 'sent' ELSE 'draft' END,CASE WHEN _publish THEN now() END,CASE WHEN _publish THEN now() END)
 ON CONFLICT(student_id,cycle_number) DO UPDATE SET conducted_lessons=EXCLUDED.conducted_lessons,period_start=EXCLUDED.period_start,period_end=EXCLUDED.period_end,strengths=EXCLUDED.strengths,areas_for_improvement=EXCLUDED.areas_for_improvement,recommendations=EXCLUDED.recommendations,next_objectives=EXCLUDED.next_objectives,comments=EXCLUDED.comments,status=EXCLUDED.status,published_at=COALESCE(public.parent_progress_reports.published_at,EXCLUDED.published_at),sent_at=COALESCE(public.parent_progress_reports.sent_at,EXCLUDED.sent_at),updated_at=now() RETURNING id INTO report_id;
 RETURN report_id;
END; $$;
REVOKE ALL ON FUNCTION public.save_progress_report_secure(uuid,integer,jsonb,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_progress_report_secure(uuid,integer,jsonb,boolean) TO authenticated;

-- 0007_correct_student_submission_role_check.sql
CREATE OR REPLACE FUNCTION public.submit_homework_secure(_homework_id uuid, _comments text, _links text[], _submission_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h public.homework; existing public.homework_submissions;
BEGIN
 SELECT * INTO h FROM public.homework WHERE id = _homework_id FOR UPDATE;
 IF h.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='student') OR NOT public.is_student_self(h.student_id) THEN RAISE EXCEPTION 'Only the assigned student can submit this homework'; END IF;
 SELECT * INTO existing FROM public.homework_submissions WHERE id = _submission_id;
 IF existing.id IS NOT NULL THEN
   IF existing.homework_id <> h.id OR existing.student_id <> h.student_id THEN RAISE EXCEPTION 'Submission does not match assignment'; END IF;
   RETURN existing.id;
 END IF;
 IF h.status = 'completed' THEN RAISE EXCEPTION 'This assignment has already been reviewed'; END IF;
 IF length(btrim(COALESCE(_comments,''))) = 0 AND cardinality(COALESCE(_links,'{}')) = 0 THEN RAISE EXCEPTION 'Add work or a project link'; END IF;
 IF length(COALESCE(_comments,'')) > 5000 OR cardinality(_links) > 10 OR EXISTS (SELECT 1 FROM unnest(_links) link WHERE link !~* '^https?://') THEN RAISE EXCEPTION 'Invalid submission'; END IF;
 INSERT INTO public.homework_submissions(id, homework_id, student_id, comments, links) VALUES (_submission_id, h.id, h.student_id, btrim(_comments), _links);
 UPDATE public.homework SET status = 'submitted', updated_at = now() WHERE id = h.id;
 RETURN _submission_id;
END; $$;
REVOKE ALL ON FUNCTION public.submit_homework_secure(uuid,text,text[],uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_homework_secure(uuid,text,text[],uuid) TO authenticated;

-- 0008_add_secure_family_invitations.sql
CREATE TABLE public.family_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  email text NOT NULL,
  role public.app_role NOT NULL CHECK (role IN ('parent', 'student')),
  parent_id uuid REFERENCES public.parents(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  accepted_by uuid,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((role = 'parent' AND parent_id IS NOT NULL AND student_id IS NULL) OR (role = 'student' AND student_id IS NOT NULL AND parent_id IS NULL)),
  CHECK (char_length(email) BETWEEN 3 AND 320),
  CHECK (token_hash ~ '^[0-9a-f]{64}$')
);
GRANT SELECT ON public.family_invitations TO authenticated;
GRANT ALL ON public.family_invitations TO service_role;
ALTER TABLE public.family_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Teachers read family invitations" ON public.family_invitations FOR SELECT TO authenticated USING (public.is_teacher());
CREATE INDEX family_invitations_parent_idx ON public.family_invitations (parent_id, created_at DESC);
CREATE INDEX family_invitations_student_idx ON public.family_invitations (student_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS parents_profile_unique ON public.parents (profile_id) WHERE profile_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS students_profile_unique ON public.students (profile_id) WHERE profile_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_family_invitation_secure(
  _token_hash text,
  _email text,
  _role public.app_role,
  _parent_id uuid DEFAULT NULL,
  _student_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _invitation_id uuid;
  _normalized_email text := lower(trim(_email));
BEGIN
  IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can invite family members'; END IF;
  IF _token_hash IS NULL OR _token_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid invitation token'; END IF;
  IF _normalized_email IS NULL OR char_length(_normalized_email) < 3 OR char_length(_normalized_email) > 320 OR position('@' IN _normalized_email) < 2 THEN RAISE EXCEPTION 'Enter a valid email address'; END IF;
  IF _role NOT IN ('parent', 'student') THEN RAISE EXCEPTION 'Invitations are only for parents or students'; END IF;
  IF (_role = 'parent' AND (_parent_id IS NULL OR _student_id IS NOT NULL)) OR (_role = 'student' AND (_student_id IS NULL OR _parent_id IS NOT NULL)) THEN RAISE EXCEPTION 'Choose the correct family record'; END IF;
  PERFORM pg_advisory_xact_lock(742919);
  IF _role = 'parent' THEN
    IF NOT EXISTS (SELECT 1 FROM public.parents WHERE id = _parent_id) THEN RAISE EXCEPTION 'Parent record not found'; END IF;
    UPDATE public.family_invitations SET revoked_at = now() WHERE parent_id = _parent_id AND accepted_at IS NULL AND revoked_at IS NULL;
    UPDATE public.parents SET email = _normalized_email WHERE id = _parent_id;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = _student_id) THEN RAISE EXCEPTION 'Student record not found'; END IF;
    UPDATE public.family_invitations SET revoked_at = now() WHERE student_id = _student_id AND accepted_at IS NULL AND revoked_at IS NULL;
    UPDATE public.students SET email = _normalized_email WHERE id = _student_id;
  END IF;
  INSERT INTO public.family_invitations (token_hash, email, role, parent_id, student_id, invited_by)
  VALUES (_token_hash, _normalized_email, _role, _parent_id, _student_id, auth.uid())
  RETURNING id INTO _invitation_id;
  RETURN _invitation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_family_invitation_secure(_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _invitation public.family_invitations%ROWTYPE;
  _recipient_name text;
  _status text;
BEGIN
  IF _token_hash IS NULL OR _token_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  SELECT * INTO _invitation FROM public.family_invitations WHERE token_hash = _token_hash;
  IF _invitation.id IS NULL THEN RETURN NULL; END IF;
  SELECT CASE WHEN _invitation.role = 'parent' THEN p.full_name ELSE s.full_name END INTO _recipient_name
  FROM public.family_invitations i
  LEFT JOIN public.parents p ON p.id = i.parent_id
  LEFT JOIN public.students s ON s.id = i.student_id
  WHERE i.id = _invitation.id;
  _status := CASE
    WHEN _invitation.revoked_at IS NOT NULL THEN 'revoked'
    WHEN _invitation.accepted_at IS NOT NULL THEN 'accepted'
    WHEN _invitation.expires_at <= now() THEN 'expired'
    ELSE 'pending'
  END;
  RETURN jsonb_build_object('role', _invitation.role::text, 'email', _invitation.email, 'recipientName', _recipient_name, 'expiresAt', _invitation.expires_at, 'status', _status);
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_family_invitation_secure(_token_hash text)
RETURNS public.app_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _invitation public.family_invitations%ROWTYPE;
  _account_email text;
  _email_confirmed_at timestamptz;
  _user_id uuid := auth.uid();
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Sign in to accept this invitation'; END IF;
  IF _token_hash IS NULL OR _token_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid invitation link'; END IF;
  PERFORM pg_advisory_xact_lock(742919);
  SELECT * INTO _invitation FROM public.family_invitations WHERE token_hash = _token_hash;
  IF _invitation.id IS NULL THEN RAISE EXCEPTION 'This invitation link is invalid'; END IF;
  IF _invitation.accepted_at IS NOT NULL THEN
    IF _invitation.accepted_by = _user_id THEN RETURN _invitation.role; END IF;
    RAISE EXCEPTION 'This invitation has already been used';
  END IF;
  IF _invitation.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'This invitation has been replaced by a newer link'; END IF;
  IF _invitation.expires_at <= now() THEN RAISE EXCEPTION 'This invitation has expired. Ask the teacher for a new link'; END IF;
  SELECT email, email_confirmed_at INTO _account_email, _email_confirmed_at FROM auth.users WHERE id = _user_id;
  IF _email_confirmed_at IS NULL THEN RAISE EXCEPTION 'Confirm your email before accepting this invitation'; END IF;
  IF lower(_account_email) <> lower(_invitation.email) THEN RAISE EXCEPTION 'This invitation belongs to a different email address'; END IF;
  IF public.is_teacher() THEN RAISE EXCEPTION 'The teacher account cannot accept a family invitation'; END IF;
  IF _invitation.role = 'parent' THEN
    IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'student') THEN RAISE EXCEPTION 'A student account cannot accept a parent invitation'; END IF;
    IF EXISTS (SELECT 1 FROM public.parents WHERE id = _invitation.parent_id AND profile_id IS NOT NULL AND profile_id <> _user_id) THEN RAISE EXCEPTION 'This parent record is already connected to another account'; END IF;
    IF EXISTS (SELECT 1 FROM public.parents WHERE profile_id = _user_id AND id <> _invitation.parent_id) THEN RAISE EXCEPTION 'This account is already connected to a different parent record'; END IF;
    UPDATE public.parents SET profile_id = _user_id, email = _invitation.email WHERE id = _invitation.parent_id;
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'parent') ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    IF EXISTS (SELECT 1 FROM public.parents WHERE profile_id = _user_id) THEN RAISE EXCEPTION 'A linked parent account cannot accept a student invitation'; END IF;
    IF EXISTS (SELECT 1 FROM public.students WHERE id = _invitation.student_id AND profile_id IS NOT NULL AND profile_id <> _user_id) THEN RAISE EXCEPTION 'This student record is already connected to another account'; END IF;
    IF EXISTS (SELECT 1 FROM public.students WHERE profile_id = _user_id AND id <> _invitation.student_id) THEN RAISE EXCEPTION 'This account is already connected to a different student record'; END IF;
    UPDATE public.students SET profile_id = _user_id, email = _invitation.email WHERE id = _invitation.student_id;
    DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'parent';
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'student') ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  UPDATE public.family_invitations SET accepted_at = now(), accepted_by = _user_id WHERE id = _invitation.id;
  UPDATE public.family_invitations SET revoked_at = now()
  WHERE id <> _invitation.id AND accepted_at IS NULL AND revoked_at IS NULL
    AND ((_invitation.role = 'parent' AND parent_id = _invitation.parent_id) OR (_invitation.role = 'student' AND student_id = _invitation.student_id));
  RETURN _invitation.role;
END;
$$;

REVOKE ALL ON FUNCTION public.create_family_invitation_secure(text, text, public.app_role, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_family_invitation_secure(text, text, public.app_role, uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_family_invitation_secure(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_family_invitation_secure(text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.accept_family_invitation_secure(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_family_invitation_secure(text) TO authenticated, service_role;

-- 0009_enable_school_job_scheduler.sql
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- 0010_recurrence_and_reminder_workflows.sql
-- lovable-cron-fallback-reviewed: Time-based lesson reminders require minute checks for one-minute delivery tolerance. User informed of 1440 daily runs and Cloud compute costs; hourly checking cannot meet 15-minute reminders.
ALTER TABLE public.recurring_schedules ADD COLUMN stopped_at timestamptz, ADD COLUMN notes text, ADD COLUMN generation_error text;
ALTER TABLE public.recurring_schedule_slots ADD COLUMN valid_from date, ADD COLUMN valid_until date, ADD COLUMN timezone text, ADD COLUMN interval_weeks integer, ADD COLUMN anchor_on date, ADD COLUMN logical_key uuid NOT NULL DEFAULT gen_random_uuid();
UPDATE public.recurring_schedule_slots s SET valid_from=r.starts_on,timezone=r.timezone,interval_weeks=r.interval_weeks,anchor_on=r.starts_on FROM public.recurring_schedules r WHERE r.id=s.schedule_id;
ALTER TABLE public.lessons ADD COLUMN recurrence_slot_id uuid REFERENCES public.recurring_schedule_slots(id), ADD COLUMN occurrence_on date;
CREATE UNIQUE INDEX lesson_recurrence_identity ON public.lessons(recurrence_slot_id,occurrence_on) WHERE recurrence_slot_id IS NOT NULL;
ALTER TABLE public.notifications ADD COLUMN event_key text;
CREATE UNIQUE INDEX notification_event_identity ON public.notifications(user_id,event_key) WHERE event_key IS NOT NULL;
CREATE TABLE public.lesson_reminder_preferences(user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, minutes_before integer[] NOT NULL DEFAULT ARRAY[1440,60,15], updated_at timestamptz NOT NULL DEFAULT now(), CHECK(minutes_before <@ ARRAY[1440,60,15]));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.lesson_reminder_preferences TO authenticated;
GRANT ALL ON public.lesson_reminder_preferences TO service_role;
ALTER TABLE public.lesson_reminder_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own reminder preferences" ON public.lesson_reminder_preferences FOR ALL TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
ALTER POLICY "Teachers manage recurring schedules" ON public.recurring_schedules USING(false) WITH CHECK(false);
ALTER POLICY "Teachers manage recurring slots" ON public.recurring_schedule_slots USING(false) WITH CHECK(false);
CREATE POLICY "Teachers read schedules" ON public.recurring_schedules FOR SELECT TO authenticated USING(public.is_teacher());
CREATE POLICY "Teachers read slots" ON public.recurring_schedule_slots FOR SELECT TO authenticated USING(public.is_teacher());
CREATE FUNCTION public.guard_lesson_collision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.status NOT IN ('upcoming','pending') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN IF OLD.status=NEW.status AND OLD.scheduled_start_at=NEW.scheduled_start_at AND OLD.scheduled_end_at=NEW.scheduled_end_at THEN RETURN NEW; END IF; END IF;
 PERFORM pg_advisory_xact_lock(842771);
 IF EXISTS(SELECT 1 FROM public.lessons l WHERE l.id<>NEW.id AND l.id IS DISTINCT FROM NEW.rescheduled_from_lesson_id AND l.status IN ('upcoming','pending') AND l.scheduled_start_at<NEW.scheduled_end_at AND l.scheduled_end_at>NEW.scheduled_start_at) THEN RAISE EXCEPTION 'This time conflicts with another lesson'; END IF; RETURN NEW; END $$;
CREATE TRIGGER prevent_lesson_collision BEFORE INSERT OR UPDATE ON public.lessons FOR EACH ROW EXECUTE FUNCTION public.guard_lesson_collision();
CREATE FUNCTION public.materialize_recurring_schedule(_id uuid,_strict boolean DEFAULT false) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.recurring_schedules%ROWTYPE; s record; d date; t timestamptz; e timestamptz; n integer:=0; problem text; old_lesson public.lessons%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(842771); SELECT * INTO r FROM public.recurring_schedules WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR r.paused_at IS NOT NULL OR r.stopped_at IS NOT NULL THEN RETURN 0; END IF;
 UPDATE public.recurring_schedules SET generation_error=NULL WHERE id=_id;
 FOR s IN SELECT * FROM public.recurring_schedule_slots WHERE schedule_id=_id ORDER BY weekday,start_time LOOP
 FOR d IN SELECT g::date FROM generate_series(GREATEST(COALESCE(s.valid_from,r.starts_on),(now() AT TIME ZONE COALESCE(s.timezone,r.timezone))::date)::timestamp,LEAST(COALESCE(s.valid_until,'infinity'::date),COALESCE(r.ends_on,'infinity'::date),(now() AT TIME ZONE COALESCE(s.timezone,r.timezone))::date+120)::timestamp,interval '1 day') g LOOP
 IF extract(isodow FROM d)::integer<>s.weekday OR ((d-date_trunc('week',COALESCE(s.anchor_on,r.starts_on)::timestamp)::date)/7)%COALESCE(s.interval_weeks,r.interval_weeks)<>0 THEN CONTINUE; END IF;
 t:=(d+s.start_time) AT TIME ZONE COALESCE(s.timezone,r.timezone); e:=t+make_interval(mins=>s.duration_minutes); IF t<=now() THEN CONTINUE; END IF;
 SELECT * INTO old_lesson FROM public.lessons WHERE recurrence_slot_id=s.id AND occurrence_on=d;
 IF FOUND AND NOT(old_lesson.status='cancelled' AND old_lesson.cancellation_reason='Series paused') THEN CONTINUE; END IF;
 IF EXISTS(SELECT 1 FROM public.lessons l JOIN public.recurring_schedule_slots prior ON prior.id=l.recurrence_slot_id WHERE prior.logical_key=s.logical_key AND l.occurrence_on=d AND (l.status IN ('conducted','pending','rescheduled') OR l.changed_by_role IS NOT NULL AND COALESCE(l.cancellation_reason,'') NOT IN ('Series updated','Series paused','Series stopped'))) THEN CONTINUE; END IF;
 problem:=NULL;
 IF (t AT TIME ZONE COALESCE(s.timezone,r.timezone))<>d+s.start_time THEN problem:='Nonexistent daylight-saving time on '||d;
 ELSIF EXISTS(SELECT 1 FROM public.lessons l WHERE l.id IS DISTINCT FROM old_lesson.id AND l.status IN ('upcoming','pending') AND l.scheduled_start_at<e AND l.scheduled_end_at>t) THEN problem:='Conflicting lesson on '||d||' at '||s.start_time;
 ELSIF EXISTS(SELECT 1 FROM public.teacher_blocked_periods b WHERE b.start_at<e AND b.end_at>t) THEN problem:='Unavailable period on '||d; END IF;
 IF problem IS NOT NULL THEN
 IF _strict THEN RAISE EXCEPTION '%',problem; END IF;
 UPDATE public.recurring_schedules SET generation_error=problem WHERE id=_id;
 INSERT INTO public.notifications(user_id,title,message,type,event_key) SELECT user_id,'Recurring schedule needs attention',problem,'schedule_conflict','series:'||_id||':'||d FROM public.user_roles WHERE role='admin' ON CONFLICT(user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING; CONTINUE; END IF;
 IF old_lesson.id IS NOT NULL THEN
 UPDATE public.lessons SET status='upcoming',cancellation_reason=NULL,changed_by_role=NULL,updated_at=now() WHERE id=old_lesson.id;
 INSERT INTO public.lesson_change_history(lesson_id,actor_id,actor_role,action,note) VALUES(old_lesson.id,auth.uid(),'admin','series_resumed','Recurring schedule resumed');
 ELSE
 INSERT INTO public.lessons(student_id,course_id,recurring_schedule_id,recurrence_slot_id,occurrence_on,original_start_at,original_end_at,scheduled_start_at,scheduled_end_at,created_by,meeting_link,notes) VALUES(r.student_id,s.course_id,r.id,s.id,d,t,e,t,e,r.created_by,s.meeting_link,r.notes) ON CONFLICT(recurrence_slot_id,occurrence_on) WHERE recurrence_slot_id IS NOT NULL DO NOTHING; END IF; n:=n+1;
 END LOOP; END LOOP; RETURN n; END $$;
REVOKE ALL ON FUNCTION public.materialize_recurring_schedule(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.materialize_recurring_schedule(uuid,boolean) TO service_role;
CREATE FUNCTION public.save_recurring_schedule_secure(_id uuid,_student_id uuid,_timezone text,_interval_weeks integer,_starts_on date,_ends_on date,_effective_on date,_slots jsonb,_notes text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sid uuid; r public.recurring_schedules%ROWTYPE; item jsonb; l record; key uuid;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Teacher access required'; END IF; PERFORM pg_advisory_xact_lock(842771);
 IF NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_timezone) THEN RAISE EXCEPTION 'Choose a valid timezone'; END IF;
 IF _interval_weeks NOT BETWEEN 1 AND 52 OR _starts_on IS NULL OR _effective_on IS NULL OR _effective_on<(now() AT TIME ZONE _timezone)::date OR _effective_on<_starts_on OR (_ends_on IS NOT NULL AND _ends_on<_effective_on) THEN RAISE EXCEPTION 'Check interval, start, effective date and end date'; END IF;
 IF jsonb_typeof(_slots)<>'array' OR jsonb_array_length(_slots) NOT BETWEEN 1 AND 21 THEN RAISE EXCEPTION 'Add 1 to 21 weekday slots'; END IF;
 IF _id IS NULL THEN
 IF _starts_on<(now() AT TIME ZONE _timezone)::date THEN RAISE EXCEPTION 'Start date must not be in the past'; END IF;
 INSERT INTO public.recurring_schedules(student_id,timezone,interval_weeks,starts_on,ends_on,created_by,notes) VALUES(_student_id,_timezone,_interval_weeks,_starts_on,_ends_on,auth.uid(),NULLIF(_notes,'')) RETURNING id INTO sid;
 ELSE
 SELECT * INTO r FROM public.recurring_schedules WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR r.stopped_at IS NOT NULL THEN RAISE EXCEPTION 'Schedule not found or stopped'; END IF;
 IF r.student_id<>_student_id OR r.starts_on<>_starts_on THEN RAISE EXCEPTION 'Series keeps its student and original start date'; END IF; sid:=_id;
 UPDATE public.recurring_schedules SET timezone=_timezone,interval_weeks=_interval_weeks,ends_on=_ends_on,notes=NULLIF(_notes,'') WHERE id=sid;
 UPDATE public.recurring_schedule_slots SET valid_until=_effective_on-1 WHERE schedule_id=sid AND (valid_until IS NULL OR valid_until>=_effective_on);
 FOR l IN SELECT * FROM public.lessons WHERE recurring_schedule_id=sid AND recurrence_slot_id IS NOT NULL AND occurrence_on>=_effective_on AND scheduled_start_at>now() AND status='upcoming' AND changed_by_role IS NULL LOOP
 UPDATE public.lessons SET status='cancelled',cancellation_reason='Series updated',changed_by_role='admin',last_modified_by=auth.uid(),updated_at=now() WHERE id=l.id;
 INSERT INTO public.lesson_change_history(lesson_id,actor_id,actor_role,action,previous_start_at,note) VALUES(l.id,auth.uid(),'admin','series_updated',l.scheduled_start_at,'Schedule changed from '||_effective_on); END LOOP; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_slots) LOOP
 IF NOT EXISTS(SELECT 1 FROM public.courses WHERE id=(item->>'courseId')::uuid AND active) OR (item->>'weekday')::integer NOT BETWEEN 1 AND 7 OR (item->>'duration')::integer NOT BETWEEN 15 AND 480 OR COALESCE(item->>'time','')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' OR COALESCE(item->>'meeting','')!~'^(https?://|$)' THEN RAISE EXCEPTION 'Check weekday, time, course, duration and link'; END IF;
 key:=COALESCE(NULLIF(item->>'key','')::uuid,gen_random_uuid());
 IF _id IS NOT NULL AND NULLIF(item->>'key','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.recurring_schedule_slots WHERE schedule_id=sid AND logical_key=key) THEN RAISE EXCEPTION 'Slot does not belong to this schedule'; END IF;
 INSERT INTO public.recurring_schedule_slots(schedule_id,course_id,weekday,start_time,duration_minutes,meeting_link,valid_from,timezone,interval_weeks,anchor_on,logical_key) VALUES(sid,(item->>'courseId')::uuid,(item->>'weekday')::integer,(item->>'time')::time,(item->>'duration')::integer,NULLIF(item->>'meeting',''),_effective_on,_timezone,_interval_weeks,CASE WHEN _id IS NULL THEN _starts_on ELSE _effective_on END,key); END LOOP;
 PERFORM public.materialize_recurring_schedule(sid,true); RETURN sid; END $$;
REVOKE ALL ON FUNCTION public.save_recurring_schedule_secure(uuid,uuid,text,integer,date,date,date,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_recurring_schedule_secure(uuid,uuid,text,integer,date,date,date,jsonb,text) TO authenticated;
CREATE FUNCTION public.control_recurring_schedule_secure(_id uuid,_action text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.recurring_schedules%ROWTYPE; l record;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Teacher access required'; END IF; PERFORM pg_advisory_xact_lock(842771);
 SELECT * INTO r FROM public.recurring_schedules WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR r.stopped_at IS NOT NULL OR _action NOT IN ('pause','resume','stop') THEN RAISE EXCEPTION 'Schedule not found or action unavailable'; END IF;
 IF _action='resume' THEN UPDATE public.recurring_schedules SET paused_at=NULL WHERE id=_id; PERFORM public.materialize_recurring_schedule(_id,false);
 ELSE
 UPDATE public.recurring_schedules SET paused_at=CASE WHEN _action='pause' THEN now() ELSE paused_at END,stopped_at=CASE WHEN _action='stop' THEN now() ELSE NULL END WHERE id=_id;
 FOR l IN SELECT * FROM public.lessons WHERE recurring_schedule_id=_id AND scheduled_start_at>now() AND (status='upcoming' AND changed_by_role IS NULL OR _action='stop' AND status='cancelled' AND cancellation_reason='Series paused') LOOP
 UPDATE public.lessons SET status='cancelled',cancellation_reason=CASE WHEN _action='pause' THEN 'Series paused' ELSE 'Series stopped' END,changed_by_role='admin',last_modified_by=auth.uid(),updated_at=now() WHERE id=l.id;
 INSERT INTO public.lesson_change_history(lesson_id,actor_id,actor_role,action,previous_start_at,note) VALUES(l.id,auth.uid(),'admin','series_'||_action,l.scheduled_start_at,'Recurring schedule '||_action); END LOOP; END IF; END $$;
REVOKE ALL ON FUNCTION public.control_recurring_schedule_secure(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.control_recurring_schedule_secure(uuid,text) TO authenticated;
CREATE FUNCTION public.expand_recurring_schedules() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r record; n integer:=0; BEGIN FOR r IN SELECT id FROM public.recurring_schedules WHERE stopped_at IS NULL AND paused_at IS NULL LOOP n:=n+public.materialize_recurring_schedule(r.id,false); END LOOP; RETURN n; END $$;
REVOKE ALL ON FUNCTION public.expand_recurring_schedules() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expand_recurring_schedules() TO service_role;
CREATE FUNCTION public.dispatch_lesson_reminders() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE n integer; BEGIN
 INSERT INTO public.notifications(user_id,lesson_id,title,message,type,event_key)
 SELECT DISTINCT recipient.user_id,l.id,'Lesson reminder',s.full_name||' · '||c.name||' starts at '||to_char(l.scheduled_start_at AT TIME ZONE COALESCE(p.timezone,'UTC'),'DD Mon HH24:MI')||' ('||COALESCE(p.timezone,'UTC')||').','lesson_reminder','lesson:'||l.id||':'||l.scheduled_start_at||':'||timing.minutes
 FROM public.lessons l JOIN public.students s ON s.id=l.student_id JOIN public.courses c ON c.id=l.course_id
 CROSS JOIN LATERAL(SELECT user_id FROM public.user_roles WHERE role='admin' UNION SELECT s.profile_id WHERE s.profile_id IS NOT NULL UNION SELECT par.profile_id FROM public.parents par JOIN public.parent_student_relationships rel ON rel.parent_id=par.id WHERE rel.student_id=s.id AND par.profile_id IS NOT NULL) recipient
 JOIN public.profiles p ON p.id=recipient.user_id LEFT JOIN public.lesson_reminder_preferences pref ON pref.user_id=recipient.user_id
 CROSS JOIN LATERAL unnest(COALESCE(pref.minutes_before,ARRAY[1440,60,15])) timing(minutes)
 WHERE l.status='upcoming' AND l.scheduled_start_at>now() AND l.scheduled_start_at-make_interval(mins=>timing.minutes)<=now() AND l.scheduled_start_at-make_interval(mins=>timing.minutes)>now()-interval '5 minutes'
 ON CONFLICT(user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n; END $$;
REVOKE ALL ON FUNCTION public.dispatch_lesson_reminders() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_lesson_reminders() TO service_role;
SELECT cron.schedule('itland-expand-recurring-schedules','17 2 * * *','SELECT public.expand_recurring_schedules()');
SELECT cron.schedule('itland-lesson-reminders','* * * * *','SELECT public.dispatch_lesson_reminders()');

-- 0011_recurrence_nullable_input_wrapper.sql
CREATE FUNCTION public.save_recurring_schedule_input(_input jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Teacher access required'; END IF; RETURN public.save_recurring_schedule_secure((_input->>'id')::uuid,(_input->>'studentId')::uuid,_input->>'timezone',(_input->>'interval')::integer,(_input->>'starts')::date,(_input->>'ends')::date,(_input->>'effective')::date,_input->'slots',_input->>'notes'); END $$; REVOKE ALL ON FUNCTION public.save_recurring_schedule_input(jsonb) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.save_recurring_schedule_input(jsonb) TO authenticated;

-- 0012_restrict_teacher_availability_reads.sql
ALTER POLICY "Users read availability exceptions" ON public.teacher_availability_exceptions TO authenticated USING (public.is_teacher());
ALTER POLICY "Users read working hours" ON public.teacher_working_hours TO authenticated USING (public.is_teacher());
ALTER POLICY "Users read blocked periods" ON public.teacher_blocked_periods TO authenticated USING (public.is_teacher());

-- 0013_add_private_messaging_and_telegram.sql
CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.parents(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('teacher_parent','teacher_student')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'teacher_student' AND parent_id IS NULL) OR (kind = 'teacher_parent' AND parent_id IS NOT NULL))
);
CREATE UNIQUE INDEX conversation_student_identity ON public.conversations(student_id) WHERE kind = 'teacher_student';
CREATE UNIQUE INDEX conversation_parent_identity ON public.conversations(student_id,parent_id) WHERE kind = 'teacher_parent';
GRANT SELECT ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_conversation_idx ON public.messages(conversation_id,created_at);
GRANT SELECT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.conversation_reads (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(conversation_id,user_id)
);
GRANT SELECT ON public.conversation_reads TO authenticated;
GRANT ALL ON public.conversation_reads TO service_role;
ALTER TABLE public.conversation_reads ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_accounts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  chat_id text NOT NULL UNIQUE CHECK (chat_id ~ '^[0-9]{1,20}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.telegram_accounts TO authenticated;
GRANT ALL ON public.telegram_accounts TO service_role;
ALTER TABLE public.telegram_accounts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.notifications ADD COLUMN conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD COLUMN source_message_id uuid REFERENCES public.messages(id) ON DELETE CASCADE;

CREATE TABLE public.telegram_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL UNIQUE REFERENCES public.notifications(id) ON DELETE CASCADE,
  telegram_message_id bigint,
  attempts integer NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX telegram_delivery_pending_idx ON public.telegram_deliveries(created_at) WHERE sent_at IS NULL;
GRANT ALL ON public.telegram_deliveries TO service_role;
ALTER TABLE public.telegram_deliveries ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_updates (
  update_id bigint PRIMARY KEY,
  chat_id text NOT NULL,
  message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_updates TO service_role;
ALTER TABLE public.telegram_updates ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_dispatcher_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  endpoint_url text NOT NULL,
  dispatch_token text NOT NULL DEFAULT encode(gen_random_bytes(32),'hex')
);
GRANT ALL ON public.telegram_dispatcher_config TO service_role;
ALTER TABLE public.telegram_dispatcher_config ENABLE ROW LEVEL SECURITY;
INSERT INTO public.telegram_dispatcher_config(endpoint_url) VALUES ('https://project--c7ae6662-7d3f-435c-a729-12e7a0dc7446-dev.lovable.app/api/public/telegram/dispatch');

CREATE OR REPLACE FUNCTION public.can_access_conversation(_conversation_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = _conversation_id AND (
      public.is_teacher()
      OR (c.kind = 'teacher_student' AND public.is_student_self(c.student_id))
      OR (c.kind = 'teacher_parent' AND public.is_parent_of_student(c.student_id) AND EXISTS (
        SELECT 1 FROM public.parents p WHERE p.id = c.parent_id AND p.profile_id = auth.uid()
      ))
    )
  )
$$;
REVOKE ALL ON FUNCTION public.can_access_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_conversation(uuid) TO authenticated, service_role;

CREATE POLICY "Participants read private conversations" ON public.conversations FOR SELECT TO authenticated USING (public.can_access_conversation(id));
CREATE POLICY "Participants read private messages" ON public.messages FOR SELECT TO authenticated USING (public.can_access_conversation(conversation_id));
CREATE POLICY "Participants read own read state" ON public.conversation_reads FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.can_access_conversation(conversation_id));
CREATE POLICY "Teachers read own Telegram account" ON public.telegram_accounts FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.is_teacher());

CREATE OR REPLACE FUNCTION public.ensure_messaging_conversations_secure()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to use messages'; END IF;
  IF public.is_teacher() THEN
    INSERT INTO public.conversations(student_id,kind) SELECT id,'teacher_student' FROM public.students ON CONFLICT DO NOTHING;
    INSERT INTO public.conversations(student_id,parent_id,kind)
    SELECT r.student_id,r.parent_id,'teacher_parent' FROM public.parent_student_relationships r ON CONFLICT DO NOTHING;
  ELSIF public.is_student_self((SELECT id FROM public.students WHERE profile_id = auth.uid() LIMIT 1)) THEN
    INSERT INTO public.conversations(student_id,kind) SELECT id,'teacher_student' FROM public.students WHERE profile_id = auth.uid() ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.conversations(student_id,parent_id,kind)
    SELECT r.student_id,r.parent_id,'teacher_parent' FROM public.parent_student_relationships r
    JOIN public.parents p ON p.id = r.parent_id WHERE p.profile_id = auth.uid() ON CONFLICT DO NOTHING;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_messaging_conversations_secure() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_messaging_conversations_secure() TO authenticated;

CREATE OR REPLACE FUNCTION public.list_conversations_secure()
RETURNS TABLE(conversation_id uuid, student_id uuid, parent_id uuid, kind text, student_name text, parent_name text, last_message text, last_message_at timestamptz, unread_count integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to use messages'; END IF;
  RETURN QUERY
  SELECT c.id,c.student_id,c.parent_id,c.kind,s.full_name,p.full_name,recent.body,recent.created_at,
    (SELECT count(*)::integer FROM public.messages m WHERE m.conversation_id = c.id AND m.sender_id <> auth.uid() AND m.created_at > COALESCE((SELECT r.last_read_at FROM public.conversation_reads r WHERE r.conversation_id = c.id AND r.user_id = auth.uid()),'epoch'::timestamptz)) AS unread_count
  FROM public.conversations c
  JOIN public.students s ON s.id = c.student_id
  LEFT JOIN public.parents p ON p.id = c.parent_id
  LEFT JOIN LATERAL (SELECT m.body,m.created_at FROM public.messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) recent ON true
  WHERE public.can_access_conversation(c.id)
  ORDER BY recent.created_at DESC NULLS LAST,s.full_name,p.full_name;
END;
$$;
REVOKE ALL ON FUNCTION public.list_conversations_secure() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_conversations_secure() TO authenticated;

CREATE OR REPLACE FUNCTION public.list_conversation_messages_secure(_conversation_id uuid)
RETURNS TABLE(message_id uuid, sender_id uuid, sender_name text, body text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  RETURN QUERY
  SELECT recent.message_id,recent.sender_id,recent.sender_name,recent.body,recent.created_at FROM (
    SELECT m.id AS message_id,m.sender_id,p.full_name AS sender_name,m.body,m.created_at
    FROM public.messages m JOIN public.profiles p ON p.id = m.sender_id
    WHERE m.conversation_id = _conversation_id ORDER BY m.created_at DESC LIMIT 200
  ) recent ORDER BY recent.created_at;
END;
$$;
REVOKE ALL ON FUNCTION public.list_conversation_messages_secure(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_conversation_messages_secure(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.post_conversation_message(_conversation_id uuid, _sender_id uuid, _body text, _message_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_existing public.messages; v_sender_name text; v_student_name text;
BEGIN
  SELECT * INTO v_existing FROM public.messages WHERE id = _message_id;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.conversation_id <> _conversation_id OR v_existing.sender_id <> _sender_id THEN RAISE EXCEPTION 'Message identifier is already in use'; END IF;
    RETURN v_existing.id;
  END IF;
  INSERT INTO public.messages(id,conversation_id,sender_id,body) VALUES(_message_id,_conversation_id,_sender_id,btrim(_body));
  SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = _sender_id;
  SELECT s.full_name INTO v_student_name FROM public.conversations c JOIN public.students s ON s.id = c.student_id WHERE c.id = _conversation_id;
  INSERT INTO public.notifications(user_id,title,message,type,event_key,conversation_id,source_message_id)
  SELECT recipient.user_id,'New message from ' || COALESCE(v_sender_name,'ITLand user'),v_student_name || ' · ' || left(btrim(_body),180),'new_message','message:' || _message_id::text || ':' || recipient.user_id::text,_conversation_id,_message_id
  FROM (
    SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin' AND ur.user_id <> _sender_id
    UNION
    SELECT s.profile_id FROM public.conversations c JOIN public.students s ON s.id = c.student_id WHERE c.id = _conversation_id AND c.kind = 'teacher_student' AND s.profile_id IS NOT NULL AND s.profile_id <> _sender_id
    UNION
    SELECT p.profile_id FROM public.conversations c JOIN public.parents p ON p.id = c.parent_id WHERE c.id = _conversation_id AND c.kind = 'teacher_parent' AND p.profile_id IS NOT NULL AND p.profile_id <> _sender_id
  ) recipient;
  RETURN _message_id;
END;
$$;
REVOKE ALL ON FUNCTION public.post_conversation_message(uuid,uuid,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_conversation_message(uuid,uuid,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.send_conversation_message_secure(_conversation_id uuid, _body text, _message_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  IF char_length(btrim(COALESCE(_body,''))) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Messages must contain 1 to 4000 characters'; END IF;
  RETURN public.post_conversation_message(_conversation_id,auth.uid(),_body,_message_id);
END;
$$;
REVOKE ALL ON FUNCTION public.send_conversation_message_secure(uuid,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_conversation_message_secure(uuid,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_conversation_read_secure(_conversation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  INSERT INTO public.conversation_reads(conversation_id,user_id,last_read_at) VALUES(_conversation_id,auth.uid(),now())
  ON CONFLICT(conversation_id,user_id) DO UPDATE SET last_read_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.mark_conversation_read_secure(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_read_secure(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_telegram_dispatch()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE config public.telegram_dispatcher_config;
BEGIN
  SELECT * INTO config FROM public.telegram_dispatcher_config WHERE id = true;
  IF config.id IS NOT NULL THEN
    PERFORM net.http_post(config.endpoint_url,jsonb_build_object('source','itland'),jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || config.dispatch_token));
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.request_telegram_dispatch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_telegram_dispatch() TO service_role;

CREATE OR REPLACE FUNCTION public.queue_teacher_telegram_notification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = NEW.user_id AND role = 'admin') THEN
    INSERT INTO public.telegram_deliveries(notification_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
    PERFORM public.request_telegram_dispatch();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER queue_teacher_telegram_notification AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.queue_teacher_telegram_notification();

CREATE OR REPLACE FUNCTION public.set_telegram_chat_id_secure(_chat_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can connect Telegram notifications'; END IF;
  IF _chat_id IS NULL OR _chat_id !~ '^[0-9]{1,20}$' THEN RAISE EXCEPTION 'Enter the numeric chat ID provided by the bot'; END IF;
  INSERT INTO public.telegram_accounts(user_id,chat_id) VALUES(auth.uid(),_chat_id)
  ON CONFLICT(user_id) DO UPDATE SET chat_id = EXCLUDED.chat_id,updated_at = now();
  PERFORM public.request_telegram_dispatch();
END;
$$;
REVOKE ALL ON FUNCTION public.set_telegram_chat_id_secure(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_telegram_chat_id_secure(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reply_to_telegram_message_secure(_update_id bigint, _chat_id text, _reply_to_message_id bigint, _body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user_id uuid; v_conversation_id uuid; v_message_id uuid; v_existing uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(_update_id::text,91));
  SELECT message_id INTO v_existing FROM public.telegram_updates WHERE update_id = _update_id;
  IF FOUND THEN RETURN v_existing; END IF;
  IF char_length(btrim(COALESCE(_body,''))) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Replies must contain 1 to 4000 characters'; END IF;
  SELECT a.user_id INTO v_user_id FROM public.telegram_accounts a JOIN public.user_roles r ON r.user_id = a.user_id AND r.role = 'admin' WHERE a.chat_id = _chat_id;
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'This Telegram chat is not connected to the teacher account'; END IF;
  SELECT n.conversation_id INTO v_conversation_id FROM public.telegram_deliveries d JOIN public.notifications n ON n.id = d.notification_id
  WHERE d.telegram_message_id = _reply_to_message_id AND n.user_id = v_user_id AND n.conversation_id IS NOT NULL AND n.type = 'new_message';
  IF v_conversation_id IS NULL THEN RAISE EXCEPTION 'Reply to a new-message notification to respond in ITLand'; END IF;
  v_message_id := public.post_conversation_message(v_conversation_id,v_user_id,_body,gen_random_uuid());
  INSERT INTO public.telegram_updates(update_id,chat_id,message_id) VALUES(_update_id,_chat_id,v_message_id);
  RETURN v_message_id;
END;
$$;
REVOKE ALL ON FUNCTION public.reply_to_telegram_message_secure(bigint,text,bigint,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reply_to_telegram_message_secure(bigint,text,bigint,text) TO service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;


-- 0014_harden_private_chat_reads_and_telegram_dispatch.sql
ALTER TABLE public.telegram_dispatcher_config ADD COLUMN enabled boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.request_telegram_dispatch()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE config public.telegram_dispatcher_config;
BEGIN
  SELECT * INTO config FROM public.telegram_dispatcher_config WHERE id = true AND enabled;
  IF config.id IS NOT NULL AND EXISTS (SELECT 1 FROM public.telegram_deliveries WHERE sent_at IS NULL AND attempts < 20) THEN
    PERFORM net.http_post(url := config.endpoint_url, body := jsonb_build_object('source','itland'), headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || config.dispatch_token), timeout_milliseconds := 15000);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.request_telegram_dispatch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_telegram_dispatch() TO service_role;

CREATE OR REPLACE FUNCTION public.queue_teacher_telegram_notification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = NEW.user_id AND role = 'admin')
    AND EXISTS(SELECT 1 FROM public.telegram_dispatcher_config WHERE id = true AND enabled)
    AND EXISTS(SELECT 1 FROM public.telegram_accounts WHERE user_id = NEW.user_id) THEN
    INSERT INTO public.telegram_deliveries(notification_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
    PERFORM public.request_telegram_dispatch();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.queue_teacher_telegram_notification() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.mark_conversation_message_read_secure(_conversation_id uuid, _message_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE seen_at timestamptz;
BEGIN
  IF NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  SELECT created_at INTO seen_at FROM public.messages WHERE id = _message_id AND conversation_id = _conversation_id;
  IF seen_at IS NULL THEN RAISE EXCEPTION 'Message not found in this conversation'; END IF;
  INSERT INTO public.conversation_reads(conversation_id,user_id,last_read_at) VALUES(_conversation_id,auth.uid(),seen_at)
  ON CONFLICT(conversation_id,user_id) DO UPDATE SET last_read_at = GREATEST(public.conversation_reads.last_read_at,EXCLUDED.last_read_at);
  UPDATE public.notifications SET read_at = now() WHERE user_id = auth.uid() AND conversation_id = _conversation_id AND read_at IS NULL AND source_message_id IN (SELECT id FROM public.messages WHERE conversation_id = _conversation_id AND created_at <= seen_at);
END;
$$;
REVOKE ALL ON FUNCTION public.mark_conversation_message_read_secure(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_message_read_secure(uuid,uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_conversation_read_secure(uuid) FROM authenticated;
COMMENT ON FUNCTION public.mark_conversation_read_secure(uuid) IS 'DEPRECATED: replaced by message-bound mark_conversation_message_read_secure';

CREATE OR REPLACE FUNCTION public.post_conversation_message(_conversation_id uuid, _sender_id uuid, _body text, _message_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_existing public.messages; v_sender_name text; v_student_name text;
BEGIN
  IF _message_id IS NULL OR char_length(btrim(COALESCE(_body,''))) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Messages must contain 1 to 4000 characters'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_message_id::text,93));
  SELECT * INTO v_existing FROM public.messages WHERE id = _message_id;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.conversation_id <> _conversation_id OR v_existing.sender_id <> _sender_id OR v_existing.body <> btrim(_body) THEN RAISE EXCEPTION 'Message identifier is already in use'; END IF;
    RETURN v_existing.id;
  END IF;
  INSERT INTO public.messages(id,conversation_id,sender_id,body) VALUES(_message_id,_conversation_id,_sender_id,btrim(_body));
  SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = _sender_id;
  SELECT s.full_name INTO v_student_name FROM public.conversations c JOIN public.students s ON s.id = c.student_id WHERE c.id = _conversation_id;
  INSERT INTO public.notifications(user_id,title,message,type,event_key,conversation_id,source_message_id)
  SELECT recipient.user_id,'New message from ' || COALESCE(v_sender_name,'ITLand user'),v_student_name || ' · ' || left(btrim(_body),180),'new_message','message:' || _message_id::text || ':' || recipient.user_id::text,_conversation_id,_message_id
  FROM (
    SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin' AND ur.user_id <> _sender_id
    UNION
    SELECT s.profile_id FROM public.conversations c JOIN public.students s ON s.id = c.student_id WHERE c.id = _conversation_id AND c.kind = 'teacher_student' AND s.profile_id IS NOT NULL AND s.profile_id <> _sender_id
    UNION
    SELECT p.profile_id FROM public.conversations c JOIN public.parents p ON p.id = c.parent_id JOIN public.parent_student_relationships r ON r.parent_id = p.id AND r.student_id = c.student_id WHERE c.id = _conversation_id AND c.kind = 'teacher_parent' AND p.profile_id IS NOT NULL AND p.profile_id <> _sender_id
  ) recipient;
  RETURN _message_id;
END;
$$;
REVOKE ALL ON FUNCTION public.post_conversation_message(uuid,uuid,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_conversation_message(uuid,uuid,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.get_conversation_messages_page_secure(_conversation_id uuid, _before timestamptz DEFAULT NULL)
RETURNS TABLE(message_id uuid, sender_id uuid, sender_name text, body text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  RETURN QUERY SELECT recent.message_id,recent.sender_id,recent.sender_name,recent.body,recent.created_at FROM (
    SELECT m.id AS message_id,m.sender_id,p.full_name AS sender_name,m.body,m.created_at FROM public.messages m JOIN public.profiles p ON p.id = m.sender_id
    WHERE m.conversation_id = _conversation_id AND (_before IS NULL OR m.created_at < _before) ORDER BY m.created_at DESC,m.id DESC LIMIT 100
  ) recent ORDER BY recent.created_at,recent.message_id;
END;
$$;
REVOKE ALL ON FUNCTION public.get_conversation_messages_page_secure(uuid,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_conversation_messages_page_secure(uuid,timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.activate_telegram_dispatcher_secure()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  UPDATE public.telegram_dispatcher_config SET enabled = true WHERE id = true;
END; $$;
REVOKE ALL ON FUNCTION public.activate_telegram_dispatcher_secure() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_telegram_dispatcher_secure() TO service_role;

COMMIT;
