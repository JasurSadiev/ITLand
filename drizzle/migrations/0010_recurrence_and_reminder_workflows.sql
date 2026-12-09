-- lovable-cron-fallback-reviewed: Time-based lesson reminders require minute checks for one-minute delivery tolerance. User informed of 1440 daily runs and Cloud compute costs; hourly checking cannot meet 15-minute reminders.
ALTER TABLE public.recurring_schedules ADD COLUMN stopped_at timestamptz, ADD COLUMN notes text, ADD COLUMN generation_error text;
ALTER TABLE public.recurring_schedule_slots ADD COLUMN valid_from date, ADD COLUMN valid_until date, ADD COLUMN timezone text, ADD COLUMN interval_weeks integer, ADD COLUMN anchor_on date, ADD COLUMN logical_key uuid NOT NULL DEFAULT gen_random_uuid();
UPDATE public.recurring_schedule_slots s SET valid_from=r.starts_on,timezone=r.timezone,interval_weeks=r.interval_weeks,anchor_on=r.starts_on FROM public.recurring_schedules r WHERE r.id=s.schedule_id;
ALTER TABLE public.lessons ADD COLUMN recurrence_slot_id uuid REFERENCES public.recurring_schedule_slots(id), ADD COLUMN occurrence_on date;
CREATE UNIQUE INDEX lesson_recurrence_identity ON public.lessons(recurrence_slot_id,occurrence_on) WHERE recurrence_slot_id IS NOT NULL;
ALTER TABLE public.notifications ADD COLUMN event_key text;
CREATE UNIQUE INDEX notification_event_identity ON public.notifications(user_id,event_key) WHERE event_key IS NOT NULL;
CREATE TABLE public.lesson_reminder_preferences(user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE, minutes_before integer[] NOT NULL DEFAULT ARRAY[1440,60,15], updated_at timestamptz NOT NULL DEFAULT now(), CHECK(minutes_before <@ ARRAY[1440,60,15]));
GRANT SELECT,INSERT,UPDATE,DELETE ON public.lesson_reminder_preferences TO authenticated;
GRANT ALL ON public.lesson_reminder_preferences TO service_role;
ALTER TABLE public.lesson_reminder_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own reminder preferences" ON public.lesson_reminder_preferences FOR ALL TO authenticated USING(user_id=auth.uid()) WITH CHECK(user_id=auth.uid());
ALTER POLICY "Teachers manage recurring schedules" ON public.recurring_schedules USING(false) WITH CHECK(false);
ALTER POLICY "Teachers manage recurring slots" ON public.recurring_schedule_slots USING(false) WITH CHECK(false);
CREATE POLICY "Teachers read schedules" ON public.recurring_schedules FOR SELECT TO authenticated USING(public.is_teacher());
CREATE POLICY "Teachers read slots" ON public.recurring_schedule_slots FOR SELECT TO authenticated USING(public.is_teacher());
CREATE FUNCTION public.guard_lesson_collision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.status NOT IN ('upcoming','pending') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN IF OLD.status=NEW.status AND OLD.scheduled_start_at=NEW.scheduled_start_at AND OLD.scheduled_end_at=NEW.scheduled_end_at THEN RETURN NEW; END IF; END IF;
 PERFORM pg_advisory_xact_lock(842771);
 IF EXISTS(SELECT 1 FROM public.lessons l WHERE l.id<>NEW.id AND l.id IS DISTINCT FROM NEW.rescheduled_from_lesson_id AND l.status IN ('upcoming','pending') AND l.scheduled_start_at<NEW.scheduled_end_at AND l.scheduled_end_at>NEW.scheduled_start_at) THEN RAISE EXCEPTION 'This time conflicts with another lesson'; END IF; RETURN NEW; END $$;
CREATE TRIGGER prevent_lesson_collision BEFORE INSERT OR UPDATE ON public.lessons FOR EACH ROW EXECUTE FUNCTION public.guard_lesson_collision();
CREATE FUNCTION public.materialize_recurring_schedule(_id uuid,_strict boolean DEFAULT false) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.recurring_schedules%ROWTYPE; s record; d date; t timestamptz; e timestamptz; n integer:=0; problem text; old_lesson public.lessons%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(842771); SELECT * INTO r FROM public.recurring_schedules WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR r.paused_at IS NOT NULL OR r.stopped_at IS NOT NULL THEN RETURN 0; END IF;
 UPDATE public.recurring_schedules SET generation_error=NULL WHERE id=_id;
 FOR s IN SELECT * FROM public.recurring_schedule_slots WHERE schedule_id=_id ORDER BY weekday,start_time LOOP
 FOR d IN SELECT g::date FROM generate_series(GREATEST(COALESCE(s.valid_from,r.starts_on),(now() AT TIME ZONE COALESCE(s.timezone,r.timezone))::date)::timestamp,LEAST(COALESCE(s.valid_until,'infinity'::date),COALESCE(r.ends_on,'infinity'::date),(now() AT TIME ZONE COALESCE(s.timezone,r.timezone))::date+120)::timestamp,interval '1 day') g LOOP
 IF extract(isodow FROM d)::integer<>s.weekday OR ((d-date_trunc('week',COALESCE(s.anchor_on,r.starts_on)::timestamp)::date)/7)%COALESCE(s.interval_weeks,r.interval_weeks)<>0 THEN CONTINUE; END IF;
 t:=(d+s.start_time) AT TIME ZONE COALESCE(s.timezone,r.timezone); e:=t+make_interval(mins=>s.duration_minutes); IF t<=now() THEN CONTINUE; END IF;
 SELECT * INTO old_lesson FROM public.lessons WHERE recurrence_slot_id=s.id AND occurrence_on=d;
 IF FOUND AND NOT(old_lesson.status='cancelled' AND old_lesson.cancellation_reason='Series paused') THEN CONTINUE; END IF;
 IF EXISTS(SELECT 1 FROM public.lessons l JOIN public.recurring_schedule_slots prior ON prior.id=l.recurrence_slot_id WHERE prior.logical_key=s.logical_key AND l.occurrence_on=d AND (l.status IN ('conducted','pending','rescheduled') OR l.changed_by_role IS NOT NULL AND COALESCE(l.cancellation_reason,'') NOT IN ('Series updated','Series paused','Series stopped'))) THEN CONTINUE; END IF;
 problem:=NULL;
 IF (t AT TIME ZONE COALESCE(s.timezone,r.timezone))<>d+s.start_time THEN problem:='Nonexistent daylight-saving time on '||d;
 ELSIF EXISTS(SELECT 1 FROM public.lessons l WHERE l.id IS DISTINCT FROM old_lesson.id AND l.status IN ('upcoming','pending') AND l.scheduled_start_at<e AND l.scheduled_end_at>t) THEN problem:='Conflicting lesson on '||d||' at '||s.start_time;
 ELSIF EXISTS(SELECT 1 FROM public.teacher_blocked_periods b WHERE b.start_at<e AND b.end_at>t) THEN problem:='Unavailable period on '||d; END IF;
 IF problem IS NOT NULL THEN
 IF _strict THEN RAISE EXCEPTION '%',problem; END IF;
 UPDATE public.recurring_schedules SET generation_error=problem WHERE id=_id;
 INSERT INTO public.notifications(user_id,title,message,type,event_key) SELECT user_id,'Recurring schedule needs attention',problem,'schedule_conflict','series:'||_id||':'||d FROM public.user_roles WHERE role='admin' ON CONFLICT(user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING; CONTINUE; END IF;
 IF old_lesson.id IS NOT NULL THEN
 UPDATE public.lessons SET status='upcoming',cancellation_reason=NULL,changed_by_role=NULL,updated_at=now() WHERE id=old_lesson.id;
 INSERT INTO public.lesson_change_history(lesson_id,actor_id,actor_role,action,note) VALUES(old_lesson.id,auth.uid(),'admin','series_resumed','Recurring schedule resumed');
 ELSE
 INSERT INTO public.lessons(student_id,course_id,recurring_schedule_id,recurrence_slot_id,occurrence_on,original_start_at,original_end_at,scheduled_start_at,scheduled_end_at,created_by,meeting_link,notes) VALUES(r.student_id,s.course_id,r.id,s.id,d,t,e,t,e,r.created_by,s.meeting_link,r.notes) ON CONFLICT(recurrence_slot_id,occurrence_on) WHERE recurrence_slot_id IS NOT NULL DO NOTHING; END IF; n:=n+1;
 END LOOP; END LOOP; RETURN n; END $$;
REVOKE ALL ON FUNCTION public.materialize_recurring_schedule(uuid,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.materialize_recurring_schedule(uuid,boolean) TO service_role;
CREATE FUNCTION public.save_recurring_schedule_secure(_id uuid,_student_id uuid,_timezone text,_interval_weeks integer,_starts_on date,_ends_on date,_effective_on date,_slots jsonb,_notes text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE sid uuid; r public.recurring_schedules%ROWTYPE; item jsonb; l record; key uuid;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Teacher access required'; END IF; PERFORM pg_advisory_xact_lock(842771);
 IF NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=_timezone) THEN RAISE EXCEPTION 'Choose a valid timezone'; END IF;
 IF _interval_weeks NOT BETWEEN 1 AND 52 OR _starts_on IS NULL OR _effective_on IS NULL OR _effective_on<(now() AT TIME ZONE _timezone)::date OR _effective_on<_starts_on OR (_ends_on IS NOT NULL AND _ends_on<_effective_on) THEN RAISE EXCEPTION 'Check interval, start, effective date and end date'; END IF;
 IF jsonb_typeof(_slots)<>'array' OR jsonb_array_length(_slots) NOT BETWEEN 1 AND 21 THEN RAISE EXCEPTION 'Add 1 to 21 weekday slots'; END IF;
 IF _id IS NULL THEN
 IF _starts_on<(now() AT TIME ZONE _timezone)::date THEN RAISE EXCEPTION 'Start date must not be in the past'; END IF;
 INSERT INTO public.recurring_schedules(student_id,timezone,interval_weeks,starts_on,ends_on,created_by,notes) VALUES(_student_id,_timezone,_interval_weeks,_starts_on,_ends_on,auth.uid(),NULLIF(_notes,'')) RETURNING id INTO sid;
 ELSE
 SELECT * INTO r FROM public.recurring_schedules WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR r.stopped_at IS NOT NULL THEN RAISE EXCEPTION 'Schedule not found or stopped'; END IF;
 IF r.student_id<>_student_id OR r.starts_on<>_starts_on THEN RAISE EXCEPTION 'Series keeps its student and original start date'; END IF; sid:=_id;
 UPDATE public.recurring_schedules SET timezone=_timezone,interval_weeks=_interval_weeks,ends_on=_ends_on,notes=NULLIF(_notes,'') WHERE id=sid;
 UPDATE public.recurring_schedule_slots SET valid_until=_effective_on-1 WHERE schedule_id=sid AND (valid_until IS NULL OR valid_until>=_effective_on);
 FOR l IN SELECT * FROM public.lessons WHERE recurring_schedule_id=sid AND recurrence_slot_id IS NOT NULL AND occurrence_on>=_effective_on AND scheduled_start_at>now() AND status='upcoming' AND changed_by_role IS NULL LOOP
 UPDATE public.lessons SET status='cancelled',cancellation_reason='Series updated',changed_by_role='admin',last_modified_by=auth.uid(),updated_at=now() WHERE id=l.id;
 INSERT INTO public.lesson_change_history(lesson_id,actor_id,actor_role,action,previous_start_at,note) VALUES(l.id,auth.uid(),'admin','series_updated',l.scheduled_start_at,'Schedule changed from '||_effective_on); END LOOP; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_slots) LOOP
 IF NOT EXISTS(SELECT 1 FROM public.courses WHERE id=(item->>'courseId')::uuid AND active) OR (item->>'weekday')::integer NOT BETWEEN 1 AND 7 OR (item->>'duration')::integer NOT BETWEEN 15 AND 480 OR COALESCE(item->>'time','')!~'^([01][0-9]|2[0-3]):[0-5][0-9]$' OR COALESCE(item->>'meeting','')!~'^(https?://|$)' THEN RAISE EXCEPTION 'Check weekday, time, course, duration and link'; END IF;
 key:=COALESCE(NULLIF(item->>'key','')::uuid,gen_random_uuid());
 IF _id IS NOT NULL AND NULLIF(item->>'key','') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.recurring_schedule_slots WHERE schedule_id=sid AND logical_key=key) THEN RAISE EXCEPTION 'Slot does not belong to this schedule'; END IF;
 INSERT INTO public.recurring_schedule_slots(schedule_id,course_id,weekday,start_time,duration_minutes,meeting_link,valid_from,timezone,interval_weeks,anchor_on,logical_key) VALUES(sid,(item->>'courseId')::uuid,(item->>'weekday')::integer,(item->>'time')::time,(item->>'duration')::integer,NULLIF(item->>'meeting',''),_effective_on,_timezone,_interval_weeks,CASE WHEN _id IS NULL THEN _starts_on ELSE _effective_on END,key); END LOOP;
 PERFORM public.materialize_recurring_schedule(sid,true); RETURN sid; END $$;
REVOKE ALL ON FUNCTION public.save_recurring_schedule_secure(uuid,uuid,text,integer,date,date,date,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_recurring_schedule_secure(uuid,uuid,text,integer,date,date,date,jsonb,text) TO authenticated;
CREATE FUNCTION public.control_recurring_schedule_secure(_id uuid,_action text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.recurring_schedules%ROWTYPE; l record;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Teacher access required'; END IF; PERFORM pg_advisory_xact_lock(842771);
 SELECT * INTO r FROM public.recurring_schedules WHERE id=_id FOR UPDATE;
 IF NOT FOUND OR r.stopped_at IS NOT NULL OR _action NOT IN ('pause','resume','stop') THEN RAISE EXCEPTION 'Schedule not found or action unavailable'; END IF;
 IF _action='resume' THEN UPDATE public.recurring_schedules SET paused_at=NULL WHERE id=_id; PERFORM public.materialize_recurring_schedule(_id,false);
 ELSE
 UPDATE public.recurring_schedules SET paused_at=CASE WHEN _action='pause' THEN now() ELSE paused_at END,stopped_at=CASE WHEN _action='stop' THEN now() ELSE NULL END WHERE id=_id;
 FOR l IN SELECT * FROM public.lessons WHERE recurring_schedule_id=_id AND scheduled_start_at>now() AND (status='upcoming' AND changed_by_role IS NULL OR _action='stop' AND status='cancelled' AND cancellation_reason='Series paused') LOOP
 UPDATE public.lessons SET status='cancelled',cancellation_reason=CASE WHEN _action='pause' THEN 'Series paused' ELSE 'Series stopped' END,changed_by_role='admin',last_modified_by=auth.uid(),updated_at=now() WHERE id=l.id;
 INSERT INTO public.lesson_change_history(lesson_id,actor_id,actor_role,action,previous_start_at,note) VALUES(l.id,auth.uid(),'admin','series_'||_action,l.scheduled_start_at,'Recurring schedule '||_action); END LOOP; END IF; END $$;
REVOKE ALL ON FUNCTION public.control_recurring_schedule_secure(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.control_recurring_schedule_secure(uuid,text) TO authenticated;
CREATE FUNCTION public.expand_recurring_schedules() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r record; n integer:=0; BEGIN FOR r IN SELECT id FROM public.recurring_schedules WHERE stopped_at IS NULL AND paused_at IS NULL LOOP n:=n+public.materialize_recurring_schedule(r.id,false); END LOOP; RETURN n; END $$;
REVOKE ALL ON FUNCTION public.expand_recurring_schedules() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.expand_recurring_schedules() TO service_role;
CREATE FUNCTION public.dispatch_lesson_reminders() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE n integer; BEGIN
 INSERT INTO public.notifications(user_id,lesson_id,title,message,type,event_key)
 SELECT DISTINCT recipient.user_id,l.id,'Lesson reminder',s.full_name||' · '||c.name||' starts at '||to_char(l.scheduled_start_at AT TIME ZONE COALESCE(p.timezone,'UTC'),'DD Mon HH24:MI')||' ('||COALESCE(p.timezone,'UTC')||').','lesson_reminder','lesson:'||l.id||':'||l.scheduled_start_at||':'||timing.minutes
 FROM public.lessons l JOIN public.students s ON s.id=l.student_id JOIN public.courses c ON c.id=l.course_id
 CROSS JOIN LATERAL(SELECT user_id FROM public.user_roles WHERE role='admin' UNION SELECT s.profile_id WHERE s.profile_id IS NOT NULL UNION SELECT par.profile_id FROM public.parents par JOIN public.parent_student_relationships rel ON rel.parent_id=par.id WHERE rel.student_id=s.id AND par.profile_id IS NOT NULL) recipient
 JOIN public.profiles p ON p.id=recipient.user_id LEFT JOIN public.lesson_reminder_preferences pref ON pref.user_id=recipient.user_id
 CROSS JOIN LATERAL unnest(COALESCE(pref.minutes_before,ARRAY[1440,60,15])) timing(minutes)
 WHERE l.status='upcoming' AND l.scheduled_start_at>now() AND l.scheduled_start_at-make_interval(mins=>timing.minutes)<=now() AND l.scheduled_start_at-make_interval(mins=>timing.minutes)>now()-interval '5 minutes'
 ON CONFLICT(user_id,event_key) WHERE event_key IS NOT NULL DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n; END $$;
REVOKE ALL ON FUNCTION public.dispatch_lesson_reminders() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_lesson_reminders() TO service_role;
SELECT cron.schedule('itland-expand-recurring-schedules','17 2 * * *','SELECT public.expand_recurring_schedules()');
SELECT cron.schedule('itland-lesson-reminders','* * * * *','SELECT public.dispatch_lesson_reminders()');