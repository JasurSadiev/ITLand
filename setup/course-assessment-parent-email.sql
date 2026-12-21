-- Parent-only result email policy. Apply after course-assessment-reset.sql.
-- Does not delete historical queue rows or change the enabled setting.
BEGIN;

CREATE OR REPLACE FUNCTION public.review_course_assessment(_id uuid,_marks jsonb,_feedback text,_strengths text,_next_steps text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a public.course_assessment_assignments; mark jsonb; score integer:=0; recipient record;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can review assessments'; END IF;
 SELECT * INTO a FROM public.course_assessment_assignments WHERE id=_id AND retired_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 IF a.submitted_at IS NULL THEN RAISE EXCEPTION 'Theory must be submitted first'; END IF;
 IF a.released_at IS NOT NULL THEN
  IF a.practical_marks=_marks AND a.feedback=btrim(coalesce(_feedback,'')) AND a.strengths=btrim(coalesce(_strengths,'')) AND a.next_steps=btrim(coalesce(_next_steps,'')) THEN RETURN; END IF;
  RAISE EXCEPTION 'Result already finalized';
 END IF;
 IF jsonb_typeof(_marks) IS DISTINCT FROM 'array' OR jsonb_array_length(_marks)<>5 OR least(length(btrim(coalesce(_feedback,''))),length(btrim(coalesce(_strengths,''))),length(btrim(coalesce(_next_steps,''))))<1 OR greatest(length(coalesce(_feedback,'')),length(coalesce(_strengths,'')),length(coalesce(_next_steps,'')))>5000 THEN RAISE EXCEPTION 'Complete the practical review'; END IF;
 FOR mark IN SELECT * FROM jsonb_array_elements(_marks) LOOP
  IF jsonb_typeof(mark) IS DISTINCT FROM 'number' OR (mark #>> '{}') NOT IN ('0','1','2') THEN RAISE EXCEPTION 'Choose a mark for each criterion'; END IF;
  score:=score+(mark #>> '{}')::integer;
 END LOOP;
 UPDATE public.course_assessment_assignments SET practical_marks=_marks,practical_score=score,feedback=btrim(coalesce(_feedback,'')),strengths=btrim(coalesce(_strengths,'')),next_steps=btrim(coalesce(_next_steps,'')),released_at=now() WHERE id=_id AND retired_at IS NULL;
 FOR recipient IN
  SELECT s.profile_id AS user_id FROM public.students s JOIN public.user_roles r ON r.user_id=s.profile_id AND r.role='student' WHERE s.id=a.student_id AND s.active AND s.profile_id IS NOT NULL
  UNION SELECT p.profile_id FROM public.parents p JOIN public.parent_student_relationships rel ON rel.parent_id=p.id JOIN public.user_roles r ON r.user_id=p.profile_id AND r.role='parent' WHERE rel.student_id=a.student_id AND p.active AND p.profile_id IS NOT NULL
 LOOP
  INSERT INTO public.notifications(user_id,title,message,type,event_key) VALUES(recipient.user_id,'Test result available','A test result is ready. Sign in to view the details.','assessment_result','assessment:result:'||_id) ON CONFLICT(user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
  -- Students and parents both receive an in-app notice, but only linked parents
  -- are queued for email. Unverified parent addresses remain pending until eligible.
  IF EXISTS(SELECT 1 FROM public.parents p JOIN public.parent_student_relationships rel ON rel.parent_id=p.id JOIN public.user_roles r ON r.user_id=p.profile_id AND r.role='parent' WHERE rel.student_id=a.student_id AND p.active AND p.profile_id=recipient.user_id) THEN
   INSERT INTO public.course_assessment_email_queue(assignment_id,user_id) VALUES(_id,recipient.user_id) ON CONFLICT(assignment_id,user_id) DO NOTHING;
  END IF;
 END LOOP;
END $$;


-- Never resolve a student as an email recipient, including pre-migration
-- queued entries. Existing queue history is kept, not deleted.
CREATE OR REPLACE FUNCTION public.course_assessment_recipient(_user uuid,_student uuid)
RETURNS TABLE(email text,variant text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,auth,pg_temp AS $$
 SELECT public.family_parent_verified_email(p.id)::text,'parent'::text FROM public.parents p
 JOIN public.parent_student_relationships rel ON rel.parent_id=p.id JOIN public.user_roles r ON r.user_id=p.profile_id AND r.role='parent'
 WHERE p.profile_id=_user AND rel.student_id=_student AND p.active AND public.family_parent_verified_email(p.id) IS NOT NULL
 LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.course_assessment_delivery_summary() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can view email delivery'; END IF;
 RETURN (SELECT jsonb_build_object(
   'sent',count(*) FILTER(WHERE q.sent_at IS NOT NULL),
   'pending',count(*) FILTER(WHERE q.sent_at IS NULL AND q.attempts<20 AND r.email IS NOT NULL),
   'unavailable',count(*) FILTER(WHERE q.sent_at IS NULL AND q.attempts<20 AND r.email IS NULL),
   'failed',count(*) FILTER(WHERE q.sent_at IS NULL AND q.attempts>=20))
  FROM public.course_assessment_email_queue q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id AND a.retired_at IS NULL
  LEFT JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r ON true
  -- Exclude legacy student queue rows without deleting delivery history.
  WHERE EXISTS(SELECT 1 FROM public.user_roles ur WHERE ur.user_id=q.user_id AND ur.role='parent'));
END $$;

COMMIT;
