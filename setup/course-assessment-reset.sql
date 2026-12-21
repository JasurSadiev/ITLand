-- Preserve old attempts while allowing a teacher to retire and reassign one.
-- Apply after course-assessments.sql and course-assessment-email-scheduler.sql.
BEGIN;
ALTER TABLE public.course_assessment_assignments ADD COLUMN retired_at timestamptz, ADD COLUMN retired_by uuid;
ALTER TABLE public.course_assessment_assignments DROP CONSTRAINT course_assessment_assignments_template_id_student_id_key;
CREATE UNIQUE INDEX course_assessment_one_active ON public.course_assessment_assignments(template_id,student_id) WHERE retired_at IS NULL;
CREATE OR REPLACE FUNCTION public.assign_course_assessment(_id uuid,_template_id uuid,_student_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE existing public.course_assessment_assignments; v_profile uuid;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can assign assessments'; END IF;
 IF _id IS NULL THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 PERFORM 1 FROM public.course_assessment_templates WHERE id=_template_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 SELECT s.profile_id INTO v_profile FROM public.students s WHERE s.id=_student_id AND s.active AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=s.profile_id AND r.role='student');
 IF NOT FOUND OR v_profile IS NULL THEN RAISE EXCEPTION 'Choose an active student with a linked student account'; END IF;
 SELECT * INTO existing FROM public.course_assessment_assignments a WHERE a.id=_id OR (a.student_id=_student_id AND a.template_id=_template_id AND a.retired_at IS NULL) LIMIT 1;
 IF FOUND THEN
  IF existing.retired_at IS NULL AND existing.id=_id AND existing.student_id=_student_id AND existing.template_id=_template_id AND existing.assigned_by=auth.uid() THEN RETURN _id; END IF;
  RAISE EXCEPTION 'This assessment is already assigned';
 END IF;
 INSERT INTO public.course_assessment_assignments(id,template_id,student_id,assigned_by) VALUES (_id,_template_id,_student_id,auth.uid());
 INSERT INTO public.notifications(user_id,title,message,type,event_key) VALUES(v_profile,'New test assigned','Your teacher assigned a test. Open My courses to get started.','assessment_assigned','assessment:assigned:'||_id) ON CONFLICT(user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
 RETURN _id;
END $$;

CREATE OR REPLACE FUNCTION public.get_course_assessment(_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a public.course_assessment_assignments; t public.course_assessment_templates; qs jsonb;
BEGIN
 SELECT * INTO a FROM public.course_assessment_assignments WHERE id=_id AND retired_at IS NULL;
 IF NOT FOUND OR NOT EXISTS(SELECT FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role='student') OR NOT COALESCE(public.is_student_self(a.student_id),false) OR NOT EXISTS(SELECT 1 FROM public.students s WHERE s.id=a.student_id AND s.active) THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 SELECT * INTO t FROM public.course_assessment_templates WHERE id=a.template_id;
 SELECT jsonb_agg(jsonb_build_object('prompt',q->'prompt','options',q->'options') ORDER BY ord) INTO qs FROM jsonb_array_elements(t.questions) WITH ORDINALITY AS x(q,ord);
 RETURN jsonb_build_object('id',a.id,'title',t.title,'instructions',t.instructions,'questions',CASE WHEN a.submitted_at IS NULL THEN qs ELSE NULL END,'submitted',a.submitted_at IS NOT NULL,'released',a.released_at IS NOT NULL);
END $$;

CREATE OR REPLACE FUNCTION public.submit_course_assessment(_id uuid,_submission_id uuid,_answers jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a public.course_assessment_assignments; qs jsonb; n integer; score integer:=0; i integer; choice jsonb;
BEGIN
 SELECT * INTO a FROM public.course_assessment_assignments WHERE id=_id AND retired_at IS NULL FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role='student') OR NOT COALESCE(public.is_student_self(a.student_id),false) OR NOT EXISTS(SELECT 1 FROM public.students s WHERE s.id=a.student_id AND s.active) THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 IF a.submitted_at IS NOT NULL THEN
  IF a.submission_id=_submission_id AND a.answers=_answers THEN RETURN; END IF;
  RAISE EXCEPTION 'Theory already submitted';
 END IF;
 SELECT questions INTO qs FROM public.course_assessment_templates WHERE id=a.template_id;
 IF _submission_id IS NULL OR jsonb_typeof(_answers) IS DISTINCT FROM 'array' OR jsonb_array_length(_answers)<>jsonb_array_length(qs) THEN RAISE EXCEPTION 'Answer every question'; END IF;
 FOR i IN 0..jsonb_array_length(qs)-1 LOOP
  choice:=_answers->i;
  IF jsonb_typeof(choice) IS DISTINCT FROM 'number' OR (choice #>> '{}') !~ '^[0-9]+$' OR (choice #>> '{}')::numeric >= jsonb_array_length(qs->i->'options') THEN RAISE EXCEPTION 'Invalid answer'; END IF;
  IF choice=(qs->i->'correct') THEN score:=score+1; END IF;
 END LOOP;
 UPDATE public.course_assessment_assignments SET submission_id=_submission_id,answers=_answers,theory_score=score,submitted_at=now() WHERE id=_id AND retired_at IS NULL;
END $$;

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
  INSERT INTO public.course_assessment_email_queue(assignment_id,user_id) VALUES(_id,recipient.user_id) ON CONFLICT(assignment_id,user_id) DO NOTHING;
 END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.list_course_assessments() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'template_id',a.template_id,'title',t.title,'student_id',a.student_id,'student_name',s.full_name,'assigned_at',a.created_at,'submitted',a.submitted_at IS NOT NULL,'released',a.released_at IS NOT NULL,'theory_total',jsonb_array_length(t.questions),
 'theory_score',CASE WHEN public.is_teacher() OR a.released_at IS NOT NULL THEN a.theory_score ELSE NULL END,
 'practical_score',CASE WHEN a.released_at IS NOT NULL THEN a.practical_score ELSE NULL END,
 'practical_marks',CASE WHEN a.released_at IS NOT NULL THEN a.practical_marks ELSE NULL END,
 'feedback',CASE WHEN a.released_at IS NOT NULL THEN a.feedback ELSE NULL END,'strengths',CASE WHEN a.released_at IS NOT NULL THEN a.strengths ELSE NULL END,'next_steps',CASE WHEN a.released_at IS NOT NULL THEN a.next_steps ELSE NULL END) ORDER BY a.created_at DESC),'[]'::jsonb)
 FROM public.course_assessment_assignments a JOIN public.course_assessment_templates t ON t.id=a.template_id JOIN public.students s ON s.id=a.student_id
 WHERE a.retired_at IS NULL AND (public.is_teacher() OR (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role='student') AND s.active AND public.is_student_self(a.student_id)) OR (a.released_at IS NOT NULL AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role='parent') AND EXISTS(SELECT 1 FROM public.parents p JOIN public.parent_student_relationships rel ON rel.parent_id=p.id WHERE p.profile_id=auth.uid() AND p.active AND rel.student_id=a.student_id)));
$$;

CREATE OR REPLACE FUNCTION public.claim_course_assessment_emails(_limit integer DEFAULT 20)
RETURNS TABLE(id uuid,claim_token uuid,recipient text,variant text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 RETURN QUERY WITH candidates AS (
  SELECT q.id FROM public.course_assessment_email_queue q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id AND a.released_at IS NOT NULL AND a.retired_at IS NULL
  CROSS JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r
  WHERE EXISTS(SELECT 1 FROM public.course_assessment_email_config c WHERE c.id AND c.enabled)
   AND q.sent_at IS NULL AND q.attempts<20 AND (q.claimed_at IS NULL OR q.claimed_at<now()-interval '3 minutes')
  ORDER BY q.id LIMIT LEAST(GREATEST(_limit,1),20) FOR UPDATE OF q SKIP LOCKED
 ), claimed AS (
  UPDATE public.course_assessment_email_queue q SET claimed_at=now(),claim_token=gen_random_uuid(),attempts=q.attempts+1 FROM candidates c WHERE c.id=q.id RETURNING q.*
 ) SELECT q.id,q.claim_token,r.email,r.variant FROM claimed q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id
 CROSS JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r;
END $$;

CREATE OR REPLACE FUNCTION public.course_assessment_email_still_valid(_id uuid,_claim_token uuid,_recipient text,_variant text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.course_assessment_email_queue q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id AND a.released_at IS NOT NULL AND a.retired_at IS NULL
 CROSS JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r
 WHERE EXISTS(SELECT 1 FROM public.course_assessment_email_config c WHERE c.id AND c.enabled)
 AND q.id=_id AND q.claim_token=_claim_token AND q.sent_at IS NULL AND q.claimed_at>now()-interval '3 minutes'
 AND lower(trim(r.email))=lower(trim(_recipient)) AND r.variant=_variant)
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
  LEFT JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r ON true);
END $$;

CREATE OR REPLACE FUNCTION public.request_course_assessment_email_dispatch() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE token text;
BEGIN
 SELECT dispatch_token INTO token FROM public.course_assessment_email_config WHERE id AND enabled;
 IF token IS NULL THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.course_assessment_email_queue q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id AND a.released_at IS NOT NULL AND a.retired_at IS NULL CROSS JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r WHERE q.sent_at IS NULL AND q.attempts<20 AND (q.claimed_at IS NULL OR q.claimed_at<now()-interval '3 minutes')) THEN
  PERFORM net.http_post(url:='https://my-itland.com/api/public/assessments/dispatch',body:=jsonb_build_object('source','itland'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),timeout_milliseconds:=120000);
 END IF;
END $$;

-- Reset never deletes an attempt. It withdraws it from family views and queued
-- email. The teacher must explicitly assign again. Repeated reset is idempotent.
CREATE FUNCTION public.reset_course_assessment(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE tid uuid; attempt public.course_assessment_assignments;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can reset assessments'; END IF;
 SELECT template_id INTO tid FROM public.course_assessment_assignments WHERE id=_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 PERFORM 1 FROM public.course_assessment_templates WHERE id=tid FOR UPDATE;
 SELECT * INTO attempt FROM public.course_assessment_assignments WHERE id=_id FOR UPDATE;
 IF attempt.retired_at IS NULL THEN
  UPDATE public.course_assessment_assignments SET retired_at=now(),retired_by=auth.uid() WHERE id=_id;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.reset_course_assessment(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.reset_course_assessment(uuid) TO authenticated;
-- Teachers can review the exact protected assessment and key before assigning.
CREATE FUNCTION public.get_course_assessment_template(_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE result jsonb;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can view test content'; END IF;
 SELECT jsonb_build_object('title',title,'instructions',instructions,'questions',questions) INTO result FROM public.course_assessment_templates WHERE id=_id;
 IF result IS NULL THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_course_assessment_template(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_course_assessment_template(uuid) TO authenticated;
COMMIT;
