-- Draft deployment artifact, not yet applied. Install only after the application
-- route and the core assessment migration are ready. Delivery stays disabled by
-- default; configure and verify RESEND_API_KEY and the sender before enabling.
BEGIN;
CREATE FUNCTION public.request_course_assessment_email_dispatch() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE token text;
BEGIN
 SELECT dispatch_token INTO token FROM public.course_assessment_email_config WHERE id AND enabled;
 IF token IS NULL THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.course_assessment_email_queue q JOIN public.course_assessment_assignments a ON a.id=q.assignment_id AND a.released_at IS NOT NULL CROSS JOIN LATERAL public.course_assessment_recipient(q.user_id,a.student_id) r WHERE q.sent_at IS NULL AND q.attempts<20 AND (q.claimed_at IS NULL OR q.claimed_at<now()-interval '3 minutes')) THEN
  PERFORM net.http_post(url:='https://my-itland.com/api/public/assessments/dispatch',body:=jsonb_build_object('source','itland'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||token),timeout_milliseconds:=120000);
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.request_course_assessment_email_dispatch() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.request_course_assessment_email_dispatch() TO service_role;
SELECT cron.schedule('itland-assessment-email-dispatch','* * * * *','SELECT public.request_course_assessment_email_dispatch()');
COMMIT;
