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