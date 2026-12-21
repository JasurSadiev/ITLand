-- Updates the availability listing and booking checks without modifying lessons or working hours.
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
    WHERE _new_start_at >= ((v_local::date + x.start) AT TIME ZONE v_tz)
      AND _new_start_at + v_duration <= ((v_local::date + x."end") AT TIME ZONE v_tz)
      AND ((v_local::date + x.start) AT TIME ZONE v_tz) < ((v_local::date + x."end") AT TIME ZONE v_tz)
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
      CASE WHEN EXISTS (SELECT 1 FROM public.teacher_availability_exceptions e WHERE e.exception_date = (candidate AT TIME ZONE v_tz)::date)
        THEN COALESCE((SELECT e.intervals FROM public.teacher_availability_exceptions e WHERE e.exception_date = (candidate AT TIME ZONE v_tz)::date AND NOT e.is_day_off), '[]'::jsonb)
        ELSE COALESCE((SELECT w.intervals FROM public.teacher_working_hours w WHERE w.weekday = extract(isodow FROM candidate AT TIME ZONE v_tz)), '[]'::jsonb)
      END AS intervals
    FROM candidates
  )
  SELECT c.candidate, c.candidate + v_duration FROM checked c
  WHERE EXISTS (
    SELECT 1 FROM jsonb_to_recordset(c.intervals) AS x(start time, "end" time)
    WHERE c.candidate >= ((c.local_candidate::date + x.start) AT TIME ZONE v_tz)
      AND c.candidate + v_duration <= ((c.local_candidate::date + x."end") AT TIME ZONE v_tz)
      AND ((c.local_candidate::date + x.start) AT TIME ZONE v_tz) < ((c.local_candidate::date + x."end") AT TIME ZONE v_tz)
  )
  AND NOT EXISTS (SELECT 1 FROM public.teacher_blocked_periods b WHERE b.start_at < c.candidate + v_duration AND b.end_at > c.candidate)
  AND NOT EXISTS (SELECT 1 FROM public.lessons l WHERE l.id <> _lesson_id AND l.status IN ('upcoming','pending') AND l.scheduled_start_at < c.candidate + v_duration AND l.scheduled_end_at > c.candidate)
  ORDER BY c.candidate;
END;
$$;
