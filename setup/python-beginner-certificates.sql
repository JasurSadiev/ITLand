-- Python Beginner completion checklist and certificates. Apply after assessment reset.
-- Only certificate verification is public; all student tracking is RPC-only.
--
-- Deployment note (apply once, single transaction; a failed run rolls back cleanly):
--   1. This script is independent of setup/course-assessment-reset.sql. Never run the reset
--      script as a migration: it retires existing assessment attempts.
--   2. Verify prerequisites first (all must exist): is_teacher(), is_student_self(),
--      family_parent_verified_email(), user_roles, parents, parent_student_relationships,
--      course_assessment_assignments, course_assessment_templates.
--   3. After applying, confirm:
--        select to_regclass('public.python_beginner_completion'),
--               to_regclass('public.python_beginner_certificates');
--        select has_function_privilege('anon','public.list_python_beginner_certificates()','EXECUTE');
--        select has_function_privilege('anon','public.verify_python_beginner_certificate(uuid)','EXECUTE');
--      The first anon check must be false (family/teacher listing stays authenticated);
--      the second must be true (public verification only exposes recipient name, course,
--      issue date and valid/revoked status).
--   4. No existing rows are touched: both tables are created fresh with RLS enabled and
--      no policies, so direct reads are denied for anon and authenticated.
BEGIN;
CREATE TABLE public.python_beginner_completion (
 student_id uuid PRIMARY KEY REFERENCES public.students(id),
 projects integer[] NOT NULL DEFAULT '{}',
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (projects <@ ARRAY[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20])
);
CREATE TABLE public.python_beginner_certificates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL UNIQUE,
 student_id uuid NOT NULL REFERENCES public.students(id),
 recipient_name text NOT NULL CHECK (char_length(recipient_name) BETWEEN 1 AND 120),
 teacher_name text NOT NULL CHECK (char_length(teacher_name) BETWEEN 1 AND 120),
 completed_on date NOT NULL,
 issued_by uuid NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 revoked_by uuid,
 revocation_reason text,
 CHECK ((revoked_at IS NULL AND revoked_by IS NULL AND revocation_reason IS NULL) OR
        (revoked_at IS NOT NULL AND revoked_by IS NOT NULL AND length(btrim(revocation_reason)) BETWEEN 1 AND 500))
);
CREATE UNIQUE INDEX python_beginner_one_active_certificate ON public.python_beginner_certificates(student_id) WHERE revoked_at IS NULL;
ALTER TABLE public.python_beginner_completion ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.python_beginner_certificates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.python_beginner_completion,public.python_beginner_certificates FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.python_beginner_completion,public.python_beginner_certificates TO service_role;

CREATE FUNCTION public.get_python_beginner_completion(_student uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can manage completion'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.students WHERE id=_student) THEN RAISE EXCEPTION 'Student not found'; END IF;
 RETURN jsonb_build_object(
  'projects',coalesce((SELECT to_jsonb(projects) FROM public.python_beginner_completion WHERE student_id=_student),'[]'::jsonb),
  'tests',coalesce((SELECT jsonb_agg(jsonb_build_object('number',n,'reviewed',EXISTS(
   SELECT 1 FROM public.course_assessment_assignments a JOIN public.course_assessment_templates t ON t.id=a.template_id
   WHERE a.student_id=_student AND t.title='Python Beginner · Test '||n AND a.retired_at IS NULL AND a.submitted_at IS NOT NULL AND a.released_at IS NOT NULL)) ORDER BY n) FROM generate_series(1,4) AS n),'[]'::jsonb),
  'certificates',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.id,'recipient_name',c.recipient_name,'teacher_name',c.teacher_name,'completed_on',c.completed_on,'issued_at',c.issued_at,'revoked_at',c.revoked_at,'revocation_reason',c.revocation_reason) ORDER BY c.issued_at DESC) FROM public.python_beginner_certificates c WHERE c.student_id=_student),'[]'::jsonb)
 );
END $$;

CREATE FUNCTION public.set_python_beginner_projects(_student uuid,_projects integer[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sorted integer[];
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can manage completion'; END IF;
 PERFORM 1 FROM public.students WHERE id=_student AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active student'; END IF;
 IF _projects IS NULL OR array_position(_projects,NULL) IS NOT NULL OR NOT (_projects <@ ARRAY[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]) THEN RAISE EXCEPTION 'Invalid projects'; END IF;
 IF EXISTS(SELECT 1 FROM public.python_beginner_certificates WHERE student_id=_student AND revoked_at IS NULL) THEN RAISE EXCEPTION 'Revoke the certificate before changing completion'; END IF;
 SELECT coalesce(array_agg(DISTINCT p ORDER BY p),'{}'::integer[]) INTO sorted FROM unnest(_projects) AS p;
 INSERT INTO public.python_beginner_completion(student_id,projects,updated_by) VALUES(_student,sorted,auth.uid())
 ON CONFLICT(student_id) DO UPDATE SET projects=excluded.projects,updated_by=excluded.updated_by,updated_at=now();
END $$;

CREATE FUNCTION public.issue_python_beginner_certificate(_request uuid,_student uuid,_recipient text,_teacher text,_completed_on date) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE existing public.python_beginner_certificates; issued_id uuid;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can issue a certificate'; END IF;
 IF _request IS NULL OR _completed_on IS NULL OR _completed_on > current_date OR length(btrim(coalesce(_recipient,''))) NOT BETWEEN 1 AND 120 OR length(btrim(coalesce(_teacher,''))) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Check the certificate details'; END IF;
 PERFORM 1 FROM public.students WHERE id=_student AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Choose an active student'; END IF;
 SELECT * INTO existing FROM public.python_beginner_certificates WHERE request_id=_request;
 IF FOUND THEN
  IF existing.student_id=_student AND existing.issued_by=auth.uid() AND existing.recipient_name=btrim(_recipient) AND existing.teacher_name=btrim(_teacher) AND existing.completed_on=_completed_on THEN RETURN existing.id; END IF;
  RAISE EXCEPTION 'Certificate request already used';
 END IF;
 IF EXISTS (SELECT 1 FROM public.python_beginner_certificates WHERE student_id=_student AND revoked_at IS NULL) THEN RAISE EXCEPTION 'An active certificate already exists'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.python_beginner_completion WHERE student_id=_student AND projects @> ARRAY[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]) THEN RAISE EXCEPTION 'All 20 projects must be checked'; END IF;
 -- Lock relevant attempts so a simultaneous reset cannot retire one between
 -- the eligibility check and issuance. Later resets do not auto-revoke certificates.
 PERFORM 1 FROM public.course_assessment_assignments a JOIN public.course_assessment_templates t ON t.id=a.template_id
 WHERE a.student_id=_student AND t.title IN ('Python Beginner · Test 1','Python Beginner · Test 2','Python Beginner · Test 3','Python Beginner · Test 4') AND a.retired_at IS NULL FOR SHARE OF a;
 IF EXISTS (SELECT 1 FROM generate_series(1,4) AS n WHERE NOT EXISTS (
  SELECT 1 FROM public.course_assessment_assignments a JOIN public.course_assessment_templates t ON t.id=a.template_id
  WHERE a.student_id=_student AND t.title='Python Beginner · Test '||n AND a.retired_at IS NULL AND a.submitted_at IS NOT NULL AND a.released_at IS NOT NULL)) THEN RAISE EXCEPTION 'All four tests need submitted theory and practical review'; END IF;
 INSERT INTO public.python_beginner_certificates(request_id,student_id,recipient_name,teacher_name,completed_on,issued_by)
 VALUES(_request,_student,btrim(_recipient),btrim(_teacher),_completed_on,auth.uid()) RETURNING id INTO issued_id;
 RETURN issued_id;
END $$;

CREATE FUNCTION public.revoke_python_beginner_certificate(_id uuid,_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s uuid;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can revoke a certificate'; END IF;
 IF length(btrim(coalesce(_reason,''))) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Enter a reason'; END IF;
 SELECT student_id INTO s FROM public.python_beginner_certificates WHERE id=_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Certificate not found'; END IF;
 PERFORM 1 FROM public.students WHERE id=s FOR UPDATE;
 UPDATE public.python_beginner_certificates SET revoked_at=now(),revoked_by=auth.uid(),revocation_reason=btrim(_reason) WHERE id=_id AND revoked_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Certificate already revoked'; END IF;
END $$;

CREATE FUNCTION public.list_python_beginner_certificates() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'recipient_name',c.recipient_name,'teacher_name',c.teacher_name,'completed_on',c.completed_on,'issued_at',c.issued_at,'revoked_at',c.revoked_at) ORDER BY c.issued_at DESC),'[]'::jsonb)
 FROM public.python_beginner_certificates c JOIN public.students s ON s.id=c.student_id
 WHERE public.is_teacher() OR (s.active AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role='student') AND public.is_student_self(c.student_id)) OR
 (EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=auth.uid() AND r.role='parent') AND EXISTS(SELECT 1 FROM public.parents p JOIN public.parent_student_relationships rel ON rel.parent_id=p.id WHERE p.profile_id=auth.uid() AND p.active AND rel.student_id=c.student_id));
$$;

-- Explicit teacher-initiated delivery only, restricted to verified linked parents.
CREATE FUNCTION public.python_beginner_certificate_email_recipients(_id uuid) RETURNS TABLE(user_id uuid,email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,auth,pg_temp AS $$
DECLARE sid uuid;
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can send certificates'; END IF;
 SELECT student_id INTO sid FROM public.python_beginner_certificates WHERE id=_id AND revoked_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Certificate unavailable'; END IF;
 RETURN QUERY SELECT DISTINCT p.profile_id,public.family_parent_verified_email(p.id)::text
 FROM public.parents p JOIN public.parent_student_relationships rel ON rel.parent_id=p.id
 JOIN public.user_roles r ON r.user_id=p.profile_id AND r.role='parent'
 WHERE rel.student_id=sid AND p.active AND p.profile_id IS NOT NULL AND public.family_parent_verified_email(p.id) IS NOT NULL;
END $$;

-- Public verification deliberately exposes only the details approved by the school owner.
CREATE FUNCTION public.verify_python_beginner_certificate(_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('recipient_name',c.recipient_name,'course','Python Beginner','issued_on',c.issued_at::date,'status',CASE WHEN c.revoked_at IS NULL THEN 'valid' ELSE 'revoked' END)
 FROM public.python_beginner_certificates c WHERE c.id=_id;
$$;
REVOKE ALL ON FUNCTION public.get_python_beginner_completion(uuid), public.set_python_beginner_projects(uuid,integer[]), public.issue_python_beginner_certificate(uuid,uuid,text,text,date), public.revoke_python_beginner_certificate(uuid,text), public.list_python_beginner_certificates(), public.python_beginner_certificate_email_recipients(uuid), public.verify_python_beginner_certificate(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_python_beginner_completion(uuid), public.set_python_beginner_projects(uuid,integer[]), public.issue_python_beginner_certificate(uuid,uuid,text,text,date), public.revoke_python_beginner_certificate(uuid,text), public.list_python_beginner_certificates(), public.python_beginner_certificate_email_recipients(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_python_beginner_certificate(uuid) TO anon,authenticated;
COMMIT;
