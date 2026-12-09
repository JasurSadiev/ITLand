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
