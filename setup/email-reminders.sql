-- ITLand email reminders. Install once in the ITLand Management database only.
-- The scheduler starts disabled. No API credentials are stored in this script.
BEGIN;
CREATE TABLE public.email_reminder_preferences (
  parent_id uuid PRIMARY KEY REFERENCES public.parents(id) ON DELETE CASCADE,
  consent_email text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.email_reminder_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_reminder_preferences FROM anon, authenticated;
GRANT ALL ON public.email_reminder_preferences TO service_role;

CREATE TABLE public.email_reminder_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  scheduled_start_at timestamptz NOT NULL,
  minutes_before integer NOT NULL CHECK(minutes_before IN (1440, 60)),
  due_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  claim_token uuid,
  sent_at timestamptz,
  provider_id text,
  last_error text,
  UNIQUE(parent_id, lesson_id, scheduled_start_at, minutes_before)
);
CREATE INDEX email_reminder_pending_idx ON public.email_reminder_deliveries(due_at) WHERE sent_at IS NULL;
ALTER TABLE public.email_reminder_deliveries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_reminder_deliveries FROM anon, authenticated;
GRANT ALL ON public.email_reminder_deliveries TO service_role;

CREATE TABLE public.email_reminder_dispatch_config (
  id boolean PRIMARY KEY DEFAULT true CHECK(id),
  enabled boolean NOT NULL DEFAULT false,
  endpoint_url text NOT NULL,
  dispatch_token text NOT NULL DEFAULT encode(gen_random_bytes(32), 'hex')
);
ALTER TABLE public.email_reminder_dispatch_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_reminder_dispatch_config FROM anon, authenticated;
GRANT ALL ON public.email_reminder_dispatch_config TO service_role;
INSERT INTO public.email_reminder_dispatch_config(endpoint_url) VALUES ('https://my-itland.com/api/public/email/dispatch');

-- Consent is attached to the address itself: changing an email disables sending
-- until consent for the new address has been explicitly recorded.
CREATE FUNCTION public.list_email_reminder_preferences_secure() RETURNS TABLE(parent_id uuid, enabled boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only a teacher can view email consent'; END IF;
  RETURN QUERY SELECT p.id, COALESCE(pref.enabled AND lower(trim(p.email)) = pref.consent_email, false)
    FROM public.parents p LEFT JOIN public.email_reminder_preferences pref ON pref.parent_id=p.id;
END $$;
CREATE FUNCTION public.set_email_reminder_preference_secure(_parent_id uuid, _enabled boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_email text;
BEGIN
  IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only a teacher can manage email consent'; END IF;
  SELECT lower(trim(email)) INTO v_email FROM public.parents WHERE id=_parent_id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'Parent not found or inactive'; END IF;
  IF _enabled AND (v_email IS NULL OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN RAISE EXCEPTION 'Add a valid parent email first'; END IF;
  INSERT INTO public.email_reminder_preferences(parent_id,consent_email,enabled,recorded_at)
    VALUES (_parent_id,COALESCE(v_email,''),_enabled,now())
    ON CONFLICT(parent_id) DO UPDATE SET consent_email=excluded.consent_email,enabled=excluded.enabled,recorded_at=now();
END $$;
REVOKE ALL ON FUNCTION public.list_email_reminder_preferences_secure(), public.set_email_reminder_preference_secure(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_email_reminder_preferences_secure(), public.set_email_reminder_preference_secure(uuid,boolean) TO authenticated;

CREATE FUNCTION public.enqueue_email_reminders() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.email_reminder_dispatch_config WHERE id AND enabled) THEN RETURN 0; END IF;
  INSERT INTO public.email_reminder_deliveries(parent_id,lesson_id,scheduled_start_at,minutes_before,due_at)
  SELECT p.id,l.id,l.scheduled_start_at,t.minutes,l.scheduled_start_at-make_interval(mins=>t.minutes)
  FROM public.lessons l JOIN public.students s ON s.id=l.student_id AND s.active
  JOIN public.parent_student_relationships r ON r.student_id=l.student_id
  JOIN public.parents p ON p.id=r.parent_id AND p.active
  JOIN public.email_reminder_preferences pref ON pref.parent_id=p.id AND pref.enabled AND pref.consent_email=lower(trim(p.email))
  CROSS JOIN (VALUES(1440),(60)) t(minutes)
  WHERE l.status='upcoming' AND l.scheduled_start_at>now()
    AND l.scheduled_start_at-make_interval(mins=>t.minutes)<=now()
    AND l.scheduled_start_at-make_interval(mins=>t.minutes)>now()-interval '15 minutes'
  ON CONFLICT(parent_id,lesson_id,scheduled_start_at,minutes_before) DO NOTHING;
  GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;

-- Claim bounded batches atomically; claims expire after three minutes. Re-check live
-- lesson/parent/consent data before each send, and stop retrying after lesson time.
CREATE FUNCTION public.claim_email_reminders(_limit integer DEFAULT 20)
RETURNS TABLE(id uuid, claim_token uuid, recipient text, parent_name text, student_name text, course_name text, scheduled_start_at timestamptz, timezone text, minutes_before integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  RETURN QUERY WITH candidates AS (
    SELECT d.id FROM public.email_reminder_deliveries d
    JOIN public.lessons l ON l.id=d.lesson_id AND l.status='upcoming' AND l.scheduled_start_at=d.scheduled_start_at AND l.scheduled_start_at>now()
    JOIN public.students s ON s.id=l.student_id AND s.active
    JOIN public.parents p ON p.id=d.parent_id AND p.active
    JOIN public.parent_student_relationships r ON r.parent_id=p.id AND r.student_id=s.id
    JOIN public.email_reminder_preferences pref ON pref.parent_id=p.id AND pref.enabled AND pref.consent_email=lower(trim(p.email))
    WHERE EXISTS(SELECT 1 FROM public.email_reminder_dispatch_config cfg WHERE cfg.id AND cfg.enabled)
      AND d.sent_at IS NULL AND d.attempts<20 AND (d.claimed_at IS NULL OR d.claimed_at<now()-interval '3 minutes')
    ORDER BY d.due_at,d.id LIMIT LEAST(GREATEST(_limit,1),20) FOR UPDATE OF d SKIP LOCKED
  ), claimed AS (
    UPDATE public.email_reminder_deliveries d SET claimed_at=now(), claim_token=gen_random_uuid(),attempts=d.attempts+1
    FROM candidates c WHERE d.id=c.id RETURNING d.*
  )
  SELECT d.id,d.claim_token,p.email,p.full_name,s.full_name,c.name,d.scheduled_start_at,
    COALESCE(pr.timezone,s.timezone,'UTC'),d.minutes_before
  FROM claimed d JOIN public.parents p ON p.id=d.parent_id JOIN public.lessons l ON l.id=d.lesson_id
  JOIN public.students s ON s.id=l.student_id JOIN public.courses c ON c.id=l.course_id
  LEFT JOIN public.profiles pr ON pr.id=p.profile_id;
END $$;
CREATE FUNCTION public.email_reminder_still_valid(_id uuid,_claim_token uuid,_recipient text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.email_reminder_deliveries d
 JOIN public.lessons l ON l.id=d.lesson_id AND l.status='upcoming' AND l.scheduled_start_at=d.scheduled_start_at AND l.scheduled_start_at>now()
 JOIN public.students s ON s.id=l.student_id AND s.active
 JOIN public.parents p ON p.id=d.parent_id AND p.active
 JOIN public.parent_student_relationships r ON r.parent_id=p.id AND r.student_id=s.id
 JOIN public.email_reminder_preferences pref ON pref.parent_id=p.id AND pref.enabled AND pref.consent_email=lower(trim(p.email))
 WHERE EXISTS(SELECT 1 FROM public.email_reminder_dispatch_config WHERE id AND enabled)
 AND d.id=_id AND d.claim_token=_claim_token AND d.sent_at IS NULL AND d.claimed_at>now()-interval '3 minutes' AND lower(trim(p.email))=lower(trim(_recipient)))
$$;
CREATE FUNCTION public.finish_email_reminder(_id uuid,_claim_token uuid,_provider_id text,_error text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 UPDATE public.email_reminder_deliveries SET sent_at=CASE WHEN _provider_id IS NOT NULL THEN now() ELSE NULL END,
   provider_id=_provider_id,last_error=CASE WHEN _provider_id IS NULL THEN left(COALESCE(_error,'Delivery failed'),500) ELSE NULL END,
   claimed_at=NULL,claim_token=NULL
 WHERE id=_id AND claim_token=_claim_token AND sent_at IS NULL;
 RETURN FOUND;
END $$;
CREATE FUNCTION public.request_email_reminder_dispatch() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE cfg public.email_reminder_dispatch_config;
BEGIN
 SELECT * INTO cfg FROM public.email_reminder_dispatch_config WHERE id AND enabled;
 IF NOT FOUND THEN RETURN; END IF;
 PERFORM public.enqueue_email_reminders();
 IF EXISTS(SELECT 1 FROM public.email_reminder_deliveries d JOIN public.lessons l ON l.id=d.lesson_id AND l.status='upcoming' AND l.scheduled_start_at=d.scheduled_start_at AND l.scheduled_start_at>now() JOIN public.parents p ON p.id=d.parent_id AND p.active JOIN public.students s ON s.id=l.student_id AND s.active JOIN public.parent_student_relationships r ON r.parent_id=p.id AND r.student_id=s.id JOIN public.email_reminder_preferences pref ON pref.parent_id=p.id AND pref.enabled AND pref.consent_email=lower(trim(p.email)) WHERE d.sent_at IS NULL AND d.attempts<20 AND (d.claimed_at IS NULL OR d.claimed_at<now()-interval '3 minutes')) THEN
   PERFORM net.http_post(url:=cfg.endpoint_url,body:=jsonb_build_object('source','itland'),headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||cfg.dispatch_token),timeout_milliseconds:=120000);
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_email_reminders(), public.claim_email_reminders(integer), public.email_reminder_still_valid(uuid,uuid,text), public.finish_email_reminder(uuid,uuid,text,text), public.request_email_reminder_dispatch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_email_reminders(), public.claim_email_reminders(integer), public.email_reminder_still_valid(uuid,uuid,text), public.finish_email_reminder(uuid,uuid,text,text), public.request_email_reminder_dispatch() TO service_role;
SELECT cron.schedule('itland-email-reminders','* * * * *','SELECT public.request_email_reminder_dispatch()');
COMMIT;
