-- Apply after deploying the workspace client that uses this function and no longer
-- selects internal_notes from students. Table-level grants override column revokes.
CREATE OR REPLACE FUNCTION public.teacher_student_internal_notes()
RETURNS TABLE(student_id uuid, internal_notes text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT s.id, s.internal_notes FROM public.students s WHERE public.is_teacher();
$$;
REVOKE ALL ON FUNCTION public.teacher_student_internal_notes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.teacher_student_internal_notes() TO authenticated;

REVOKE SELECT ON public.students FROM PUBLIC, anon, authenticated;
REVOKE SELECT (internal_notes) ON public.students FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, profile_id, full_name, avatar_url, date_of_birth, email, phone,
  timezone, preferred_language, enrollment_date, active, created_at, updated_at)
  ON public.students TO authenticated;
