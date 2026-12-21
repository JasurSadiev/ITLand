-- Draft migration: DO NOT APPLY to production until the course is fully approved.
-- Teachers create assessment content and answer keys privately in the database.
-- Never seed real answer keys in the public repository or browser bundle.
BEGIN;
CREATE TABLE public.course_assessment_templates (
 id uuid PRIMARY KEY, title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
 instructions text NOT NULL CHECK (char_length(instructions) BETWEEN 1 AND 10000),
 questions jsonb NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX course_assessment_template_title_unique ON public.course_assessment_templates(lower(btrim(title)));
CREATE TABLE public.course_assessment_assignments (
 id uuid PRIMARY KEY, template_id uuid NOT NULL REFERENCES public.course_assessment_templates(id),
 student_id uuid NOT NULL REFERENCES public.students(id), assigned_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 submission_id uuid UNIQUE, answers jsonb, theory_score integer, submitted_at timestamptz,
 practical_marks jsonb, practical_score integer, feedback text, strengths text, next_steps text, released_at timestamptz,
 UNIQUE(template_id,student_id),
 CHECK ((submitted_at IS NULL AND submission_id IS NULL AND answers IS NULL AND theory_score IS NULL) OR (submitted_at IS NOT NULL AND submission_id IS NOT NULL AND answers IS NOT NULL AND theory_score IS NOT NULL)),
 CHECK ((released_at IS NULL AND practical_marks IS NULL AND practical_score IS NULL AND feedback IS NULL AND strengths IS NULL AND next_steps IS NULL) OR (released_at IS NOT NULL AND practical_marks IS NOT NULL AND practical_score IS NOT NULL AND feedback IS NOT NULL AND strengths IS NOT NULL AND next_steps IS NOT NULL))
);
CREATE TABLE public.course_assessment_email_queue (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assignment_id uuid NOT NULL REFERENCES public.course_assessment_assignments(id) ON DELETE CASCADE,
 user_id uuid NOT NULL, attempts integer NOT NULL DEFAULT 0, claimed_at timestamptz, claim_token uuid,
 sent_at timestamptz, provider_id text, last_error text, UNIQUE(assignment_id,user_id)
);
CREATE INDEX course_assessment_email_pending ON public.course_assessment_email_queue(id) WHERE sent_at IS NULL;
ALTER TABLE public.course_assessment_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_assessment_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_assessment_email_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.course_assessment_templates,public.course_assessment_assignments,public.course_assessment_email_queue FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.course_assessment_templates,public.course_assessment_assignments,public.course_assessment_email_queue TO service_role;

-- The key is stored in the protected table and is never returned to families.
CREATE FUNCTION public.create_course_assessment(_id uuid,_title text,_instructions text,_questions jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE q jsonb; opt jsonb; existing public.course_assessment_templates;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can create assessments'; END IF;
 IF _id IS NULL OR length(btrim(coalesce(_title,''))) NOT BETWEEN 1 AND 200 OR length(btrim(coalesce(_instructions,''))) NOT BETWEEN 1 AND 10000 OR jsonb_typeof(_questions) IS DISTINCT FROM 'array' OR jsonb_array_length(_questions) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Invalid assessment'; END IF;
 FOR q IN SELECT * FROM jsonb_array_elements(_questions) LOOP
  IF jsonb_typeof(q) <> 'object' OR jsonb_typeof(q->'prompt') IS DISTINCT FROM 'string' OR length(btrim(q->>'prompt')) NOT BETWEEN 1 AND 1000 OR jsonb_typeof(q->'options') IS DISTINCT FROM 'array' OR jsonb_array_length(q->'options') NOT BETWEEN 2 AND 6 OR jsonb_typeof(q->'correct') IS DISTINCT FROM 'number' OR (q->>'correct') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Invalid question'; END IF;
  IF (q->>'correct')::numeric >= jsonb_array_length(q->'options') THEN RAISE EXCEPTION 'Invalid correct answer'; END IF;
  FOR opt IN SELECT * FROM jsonb_array_elements(q->'options') LOOP
   IF jsonb_typeof(opt) IS DISTINCT FROM 'string' OR length(btrim(opt #>> '{}')) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Invalid option'; END IF;
  END LOOP;
 END LOOP;
 SELECT * INTO existing FROM public.course_assessment_templates WHERE id=_id;
 IF FOUND THEN
  IF existing.created_by=auth.uid() AND existing.title=btrim(_title) AND existing.instructions=btrim(_instructions) AND existing.questions=_questions THEN RETURN _id; END IF;
  RAISE EXCEPTION 'Assessment ID already used';
 END IF;
 INSERT INTO public.course_assessment_templates(id,title,instructions,questions,created_by) VALUES(_id,btrim(_title),btrim(_instructions),_questions,auth.uid());
 RETURN _id;
END $$;

CREATE FUNCTION public.list_course_assessment_templates() RETURNS TABLE(id uuid,title text,question_count integer,assigned boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can list assessments'; END IF;
 RETURN QUERY SELECT t.id,t.title,jsonb_array_length(t.questions),EXISTS(SELECT 1 FROM public.course_assessment_assignments a WHERE a.template_id=t.id) FROM public.course_assessment_templates t ORDER BY t.created_at;
END $$;

-- A mistakenly entered key may only be corrected before any assignment. Lock
-- the template in both paths so correction cannot race with assignment.
CREATE FUNCTION public.correct_course_assessment_key(_id uuid,_answers jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE qs jsonb; updated jsonb:='[]'::jsonb; i integer; answer jsonb;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can correct a key'; END IF;
 SELECT t.questions INTO qs FROM public.course_assessment_templates t WHERE t.id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 IF EXISTS(SELECT 1 FROM public.course_assessment_assignments a WHERE a.template_id=_id) THEN RAISE EXCEPTION 'The answer key is locked after assignment'; END IF;
 IF jsonb_typeof(_answers) IS DISTINCT FROM 'array' OR jsonb_array_length(_answers)<>jsonb_array_length(qs) THEN RAISE EXCEPTION 'Enter one correct answer per question'; END IF;
 FOR i IN 0..jsonb_array_length(qs)-1 LOOP
  answer:=_answers->i;
  IF jsonb_typeof(answer) IS DISTINCT FROM 'number' OR (answer #>> '{}') !~ '^[0-9]+$' OR (answer #>> '{}')::numeric >= jsonb_array_length(qs->i->'options') THEN RAISE EXCEPTION 'Invalid correct answer'; END IF;
  updated:=updated||jsonb_build_array(jsonb_set(qs->i,'{correct}',answer));
 END LOOP;
 UPDATE public.course_assessment_templates SET questions=updated WHERE id=_id;
END $$;
REVOKE ALL ON FUNCTION public.correct_course_assessment_key(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.correct_course_assessment_key(uuid,jsonb) TO authenticated;

CREATE FUNCTION public.assign_course_assessment(_id uuid,_template_id uuid,_student_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE existing public.course_assessment_assignments; v_profile uuid;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can assign assessments'; END IF;
 IF _id IS NULL THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 PERFORM 1 FROM public.course_assessment_templates WHERE id=_template_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 SELECT s.profile_id INTO v_profile FROM public.students s WHERE s.id=_student_id AND s.active AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=s.profile_id AND r.role='student');
 IF NOT FOUND OR v_profile IS NULL THEN RAISE EXCEPTION 'Choose an active student with a linked student account'; END IF;
 SELECT * INTO existing FROM public.course_assessment_assignments a WHERE a.id=_id OR (a.student_id=_student_id AND a.template_id=_template_id) LIMIT 1;
 IF FOUND THEN
  IF existing.id=_id AND existing.student_id=_student_id AND existing.template_id=_template_id AND existing.assigned_by=auth.uid() THEN RETURN _id; END IF;
  RAISE EXCEPTION 'This assessment is already assigned';
 END IF;
 INSERT INTO public.course_assessment_assignments(id,template_id,student_id,assigned_by) VALUES (_id,_template_id,_student_id,auth.uid());
 INSERT INTO public.notifications(user_id,title,message,type,event_key) VALUES(v_profile,'New test assigned','Your teacher assigned a test. Open My courses to get started.','assessment_assigned','assessment:assigned:'||_id) ON CONFLICT(user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
 RETURN _id;
END $$;

-- Only an enrolled account holder can retrieve questions, and correct answers are stripped.
CREATE FUNCTION public.get_course_assessment(_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a public.course_assessment_assignments; t public.course_assessment_templates; qs jsonb;
BEGIN
 SELECT * INTO a FROM public.course_assessment_assignments WHERE id=_id;
 IF NOT FOUND OR NOT EXISTS(SELECT FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role='student') OR NOT COALESCE(public.is_student_self(a.student_id),false) OR NOT EXISTS(SELECT 1 FROM public.students s WHERE s.id=a.student_id AND s.active) THEN RAISE EXCEPTION 'Assessment not available'; END IF;
 SELECT * INTO t FROM public.course_assessment_templates WHERE id=a.template_id;
 SELECT jsonb_agg(jsonb_build_object('prompt',q->'prompt','options',q->'options') ORDER BY ord) INTO qs FROM jsonb_array_elements(t.questions) WITH ORDINALITY AS x(q,ord);
 RETURN jsonb_build_object('id',a.id,'title',t.title,'instructions',t.instructions,'questions',CASE WHEN a.submitted_at IS NULL THEN qs ELSE NULL END,'submitted',a.submitted_at IS NOT NULL,'released',a.released_at IS NOT NULL);
END $$;

CREATE FUNCTION public.submit_course_assessment(_id uuid,_submission_id uuid,_answers jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a public.course_assessment_assignments; qs jsonb; n integer; score integer:=0; i integer; choice jsonb;
BEGIN
 SELECT * INTO a FROM public.course_assessment_assignments WHERE id=_id FOR UPDATE;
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
 UPDATE public.course_assessment_assignments SET submission_id=_submission_id,answers=_answers,theory_score=score,submitted_at=now() WHERE id=_id;
END $$;

CREATE FUNCTION public.review_course_assessment(_id uuid,_marks jsonb,_feedback text,_strengths text,_next_steps text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE a public.course_assessment_assignments; mark jsonb; score integer:=0; recipient record;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can review assessments'; END IF;
 SELECT * INTO a FROM public.course_assessment_assignments WHERE id=_id FOR UPDATE;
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
 UPDATE public.course_assessment_assignments SET practical_marks=_marks,practical_score=score,feedback=btrim(coalesce(_feedback,'')),strengths=btrim(coalesce(_strengths,'')),next_steps=btrim(coalesce(_next_steps,'')),released_at=now() WHERE id=_id;
 FOR recipient IN
  SELECT s.profile_id AS user_id FROM public.students s JOIN public.user_roles r ON r.user_id=s.profile_id AND r.role='student' WHERE s.id=a.student_id AND s.active AND s.profile_id IS NOT NULL
  UNION SELECT p.profile_id FROM public.parents p JOIN public.parent_student_relationships rel ON rel.parent_id=p.id JOIN public.user_roles r ON r.user_id=p.profile_id AND r.role='parent' WHERE rel.student_id=a.student_id AND p.active AND p.profile_id IS NOT NULL
 LOOP
  INSERT INTO public.notifications(user_id,title,message,type,event_key) VALUES(recipient.user_id,'Test result available','A test result is ready. Sign in to view the details.','assessment_result','assessment:result:'||_id) ON CONFLICT(user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
  INSERT INTO public.course_assessment_email_queue(assignment_id,user_id) VALUES(_id,recipient.user_id) ON CONFLICT(assignment_id,user_id) DO NOTHING;
 END LOOP;
END $$;

CREATE FUNCTION public.list_course_assessments() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'template_id',a.template_id,'title',t.title,'student_id',a.student_id,'student_name',s.full_name,'assigned_at',a.created_at,'submitted',a.submitted_at IS NOT NULL,'released',a.released_at IS NOT NULL,'theory_total',jsonb_array_length(t.questions),
 'theory_score',CASE WHEN public.is_teacher() OR a.released_at IS NOT NULL THEN a.theory_score ELSE NULL END,
 'practical_score',CASE WHEN a.released_at IS NOT NULL THEN a.practical_score ELSE NULL END,
 'practical_marks',CASE WHEN a.released_at IS NOT NULL THEN a.practical_marks ELSE NULL END,
 'feedback',CASE WHEN a.released_at IS NOT NULL THEN a.feedback ELSE NULL END,'strengths',CASE WHEN a.released_at IS NOT NULL THEN a.strengths ELSE NULL END,'next_steps',CASE WHEN a.released_at IS NOT NULL THEN a.next_steps ELSE NULL END) ORDER BY a.created_at DESC),'[]'::jsonb)
 FROM public.course_assessment_assignments a JOIN public.course_assessment_templates t ON t.id=a.template_id JOIN public.students s ON s.id=a.student_id
 WHERE public.is_teacher() OR (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role='student') AND s.active AND public.is_student_self(a.student_id)) OR (a.released_at IS NOT NULL AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role='parent') AND EXISTS(SELECT 1 FROM public.parents p JOIN public.parent_student_relationships rel ON rel.parent_id=p.id WHERE p.profile_id=auth.uid() AND p.active AND rel.student_id=a.student_id));
$$;

REVOKE ALL ON FUNCTION public.create_course_assessment(uuid,text,text,jsonb),public.list_course_assessment_templates(),public.assign_course_assessment(uuid,uuid,uuid),public.get_course_assessment(uuid),public.submit_course_assessment(uuid,uuid,jsonb),public.review_course_assessment(uuid,jsonb,text,text,text),public.list_course_assessments() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_course_assessment(uuid,text,text,jsonb),public.list_course_assessment_templates(),public.assign_course_assessment(uuid,uuid,uuid),public.get_course_assessment(uuid),public.submit_course_assessment(uuid,uuid,jsonb),public.review_course_assessment(uuid,jsonb,text,text,text),public.list_course_assessments() TO authenticated;

-- Queue processing never exposes recipient addresses or tokens to end users.
-- Enable only after deployment configuration and delivery tests are complete.
CREATE TABLE public.course_assessment_email_config (
 id boolean PRIMARY KEY DEFAULT true CHECK(id), enabled boolean NOT NULL DEFAULT false,
 dispatch_token text NOT NULL DEFAULT replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-','')
);
INSERT INTO public.course_assessment_email_config(id) VALUES(true);
ALTER TABLE public.course_assessment_email_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.course_assessment_email_config FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.course_assessment_email_config TO service_role;

-- Username accounts may use synthetic addresses. Parents' verified contact
-- addresses come from the existing family account verification mechanism.
CREATE FUNCTION public.course_assessment_recipient(_user uuid,_student uuid)
RETURNS TABLE(email text,variant text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,auth,pg_temp AS $$
 SELECT u.email::text,'student'::text FROM auth.users u JOIN public.students s ON s.profile_id=u.id
 JOIN public.user_roles r ON r.user_id=u.id AND r.role='student'
 WHERE u.id=_user AND s.id=_student AND s.active AND u.email_confirmed_at IS NOT NULL
   AND u.email IS NOT NULL AND lower(u.email) NOT LIKE '%@students.itland.invalid'
 UNION ALL
 SELECT public.family_parent_verified_email(p.id)::text,'parent'::text FROM public.parents p
 JOIN public.parent_student_relationships rel ON rel.parent_id=p.id JOIN public.user_roles r ON r.user_id=p.profile_id AND r.role='parent'
 WHERE p.profile_id=_user AND rel.student_id=_student AND p.active AND public.family_parent_verified_email(p.id) IS NOT NULL
 LIMIT 1
$$;
CREATE FUNCTION public.claim_course_assessment_emails(_limit integer DEFAULT 20)
RETURNS TABLE(id uuid,claim_token uuid,recipient text,variant text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 RETURN QUERY WITH candidates AS (
  SELECT q.id FROM public.course_assessment_email_queue q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id AND a.released_at IS NOT NULL
  CROSS JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r
  WHERE EXISTS(SELECT 1 FROM public.course_assessment_email_config c WHERE c.id AND c.enabled)
   AND q.sent_at IS NULL AND q.attempts<20 AND (q.claimed_at IS NULL OR q.claimed_at<now()-interval '3 minutes')
  ORDER BY q.id LIMIT LEAST(GREATEST(_limit,1),20) FOR UPDATE OF q SKIP LOCKED
 ), claimed AS (
  UPDATE public.course_assessment_email_queue q SET claimed_at=now(),claim_token=gen_random_uuid(),attempts=q.attempts+1 FROM candidates c WHERE c.id=q.id RETURNING q.*
 ) SELECT q.id,q.claim_token,r.email,r.variant FROM claimed q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id
 CROSS JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r;
END $$;
CREATE FUNCTION public.course_assessment_email_still_valid(_id uuid,_claim_token uuid,_recipient text,_variant text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.course_assessment_email_queue q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id AND a.released_at IS NOT NULL
 CROSS JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r
 WHERE EXISTS(SELECT 1 FROM public.course_assessment_email_config c WHERE c.id AND c.enabled)
 AND q.id=_id AND q.claim_token=_claim_token AND q.sent_at IS NULL AND q.claimed_at>now()-interval '3 minutes'
 AND lower(trim(r.email))=lower(trim(_recipient)) AND r.variant=_variant)
$$;
CREATE FUNCTION public.finish_course_assessment_email(_id uuid,_claim_token uuid,_provider_id text,_error text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 UPDATE public.course_assessment_email_queue SET sent_at=CASE WHEN _provider_id IS NOT NULL THEN now() ELSE NULL END,
 provider_id=_provider_id,last_error=CASE WHEN _provider_id IS NULL THEN left(coalesce(_error,'Delivery failed'),500) ELSE NULL END,claimed_at=NULL,claim_token=NULL
 WHERE id=_id AND claim_token=_claim_token AND sent_at IS NULL;
 RETURN FOUND;
END $$;
-- A teacher may test the sender only to their own verified login address.
-- No address is stored here, and calls are rate-limited atomically.
CREATE TABLE public.course_assessment_email_tests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.course_assessment_email_tests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.course_assessment_email_tests FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.course_assessment_email_tests TO service_role;
CREATE FUNCTION public.claim_course_assessment_test_email() RETURNS TABLE(id uuid,recipient text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth,pg_temp AS $$
DECLARE v_user uuid:=auth.uid(); v_id uuid; v_email text;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can send a test email'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(v_user::text));
 SELECT u.email INTO v_email FROM auth.users u WHERE u.id=v_user AND u.email_confirmed_at IS NOT NULL AND u.email IS NOT NULL AND lower(u.email) NOT LIKE '%@students.itland.invalid';
 IF v_email IS NULL THEN RAISE EXCEPTION 'Your login does not have a verified email address'; END IF;
 IF EXISTS(SELECT 1 FROM public.course_assessment_email_tests t WHERE t.user_id=v_user AND t.created_at>now()-interval '1 minute') OR (SELECT count(*) FROM public.course_assessment_email_tests t WHERE t.user_id=v_user AND t.created_at>now()-interval '1 day')>=5 THEN RAISE EXCEPTION 'Please wait before sending another test email'; END IF;
 INSERT INTO public.course_assessment_email_tests(user_id) VALUES(v_user) RETURNING course_assessment_email_tests.id INTO v_id;
 RETURN QUERY SELECT v_id,v_email;
END $$;
REVOKE ALL ON FUNCTION public.claim_course_assessment_test_email() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.claim_course_assessment_test_email() TO authenticated;
-- An enabled flag alone does not mean that delivery is scheduled.
CREATE FUNCTION public.course_assessment_email_scheduler_ready() RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE ready boolean;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can manage test emails'; END IF;
 IF to_regclass('cron.job') IS NULL THEN RETURN false; END IF;
 EXECUTE 'SELECT EXISTS(SELECT 1 FROM cron.job WHERE jobname=$1 AND active)' INTO ready USING 'itland-assessment-email-dispatch';
 RETURN coalesce(ready,false);
END $$;
CREATE FUNCTION public.course_assessment_delivery_summary() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can view email delivery'; END IF;
 RETURN (SELECT jsonb_build_object(
   'sent',count(*) FILTER(WHERE q.sent_at IS NOT NULL),
   'pending',count(*) FILTER(WHERE q.sent_at IS NULL AND q.attempts<20 AND r.email IS NOT NULL),
   'unavailable',count(*) FILTER(WHERE q.sent_at IS NULL AND q.attempts<20 AND r.email IS NULL),
   'failed',count(*) FILTER(WHERE q.sent_at IS NULL AND q.attempts>=20))
  FROM public.course_assessment_email_queue q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id
  LEFT JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r ON true);
END $$;
REVOKE ALL ON FUNCTION public.course_assessment_email_scheduler_ready(),public.course_assessment_delivery_summary() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.course_assessment_email_scheduler_ready(),public.course_assessment_delivery_summary() TO authenticated;
REVOKE ALL ON FUNCTION public.course_assessment_recipient(uuid,uuid),public.claim_course_assessment_emails(integer),public.course_assessment_email_still_valid(uuid,uuid,text,text),public.finish_course_assessment_email(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.course_assessment_recipient(uuid,uuid),public.claim_course_assessment_emails(integer),public.course_assessment_email_still_valid(uuid,uuid,text,text),public.finish_course_assessment_email(uuid,uuid,text,text) TO service_role;

COMMIT;
