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
