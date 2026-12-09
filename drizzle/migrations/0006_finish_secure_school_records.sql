ALTER TABLE public.homework ADD COLUMN teacher_feedback text NOT NULL DEFAULT '', ADD COLUMN reviewed_at timestamptz;
ALTER POLICY "Students update own homework" ON public.homework USING (false) WITH CHECK (false);
ALTER POLICY "Students manage own submissions" ON public.homework_submissions USING (false) WITH CHECK (false);
CREATE POLICY "Students read own submissions" ON public.homework_submissions FOR SELECT TO authenticated USING (public.is_student_self(student_id));

CREATE OR REPLACE FUNCTION public.submit_homework_secure(_homework_id uuid, _comments text, _links text[], _submission_id uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE h public.homework; existing public.homework_submissions;
BEGIN
 SELECT * INTO h FROM public.homework WHERE id = _homework_id FOR UPDATE;
 IF h.id IS NULL OR NOT public.has_role(auth.uid(), 'student') OR NOT public.is_student_self(h.student_id) THEN RAISE EXCEPTION 'Only the assigned student can submit this homework'; END IF;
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

CREATE OR REPLACE FUNCTION public.review_homework_secure(_homework_id uuid, _feedback text, _complete boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can review homework'; END IF;
 IF length(_feedback) > 5000 THEN RAISE EXCEPTION 'Feedback is too long'; END IF;
 UPDATE public.homework SET teacher_feedback = btrim(_feedback), reviewed_at = now(), status = CASE WHEN _complete THEN 'completed' ELSE 'in_progress' END, updated_at = now() WHERE id = _homework_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Assignment not found'; END IF;
 RETURN _homework_id;
END; $$;
REVOKE ALL ON FUNCTION public.review_homework_secure(uuid,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_homework_secure(uuid,text,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_payment_secure(_record_id uuid, _student_id uuid, _amount numeric, _currency text, _payment_date date, _method text, _status text, _reference text, _notes text, _package_id uuid DEFAULT NULL, _package_name text DEFAULT NULL, _lessons integer DEFAULT NULL, _expiration date DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE p_id uuid := _package_id; prior public.payments;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can record payments'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_record_id::text, 0));
 SELECT * INTO prior FROM public.payments WHERE id = _record_id;
 IF prior.id IS NOT NULL THEN
   IF prior.student_id <> _student_id THEN RAISE EXCEPTION 'Payment does not match student'; END IF;
   RETURN prior.id;
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = _student_id) THEN RAISE EXCEPTION 'Student not found'; END IF;
 IF _amount < 0 OR _amount > 9999999999.99 OR _currency NOT IN ('USD','EUR','GBP','UAH','PLN') OR _status NOT IN ('paid','pending','overdue','refunded') THEN RAISE EXCEPTION 'Invalid payment details'; END IF;
 IF p_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.lesson_packages WHERE id = p_id AND student_id = _student_id) THEN RAISE EXCEPTION 'Package belongs to a different student'; END IF;
 IF _package_name IS NOT NULL THEN
   IF p_id IS NOT NULL OR length(btrim(_package_name)) = 0 OR _lessons IS NULL OR _lessons < 1 OR _lessons > 10000 OR (_expiration IS NOT NULL AND _expiration < _payment_date) THEN RAISE EXCEPTION 'Invalid package details'; END IF;
   INSERT INTO public.lesson_packages(student_id,name,lessons_purchased,price,currency,purchase_date,expiration_date,payment_status) VALUES(_student_id,btrim(_package_name),_lessons,_amount,_currency,_payment_date,_expiration,_status) RETURNING id INTO p_id;
   INSERT INTO public.package_transactions(package_id,amount,explanation,created_by) VALUES(p_id,_lessons,'Opening package balance',auth.uid());
 END IF;
 INSERT INTO public.payments(id,student_id,package_id,amount,currency,payment_date,payment_method,status,transaction_reference,notes) VALUES(_record_id,_student_id,p_id,_amount,_currency,_payment_date,_method,_status,NULLIF(_reference,''),NULLIF(_notes,''));
 RETURN _record_id;
END; $$;
REVOKE ALL ON FUNCTION public.record_payment_secure(uuid,uuid,numeric,text,date,text,text,text,text,uuid,text,integer,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_payment_secure(uuid,uuid,numeric,text,date,text,text,text,text,uuid,text,integer,date) TO authenticated;

CREATE OR REPLACE FUNCTION public.save_progress_report_secure(_student_id uuid, _cycle integer, _content jsonb, _publish boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE count_completed integer; report_id uuid; was_published boolean; first_day date; last_day date; cycle_count integer;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can save reports'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(_student_id::text, 1));
 SELECT count(*) INTO count_completed FROM public.lessons WHERE student_id = _student_id AND status = 'conducted';
 IF _cycle < 1 OR _cycle > greatest(1,ceil(count_completed::numeric / 5)::integer) THEN RAISE EXCEPTION 'Invalid report cycle'; END IF;
 SELECT count(*),min(scheduled_start_at::date),max(scheduled_start_at::date) INTO cycle_count,first_day,last_day FROM (SELECT scheduled_start_at FROM public.lessons WHERE student_id = _student_id AND status = 'conducted' ORDER BY scheduled_start_at,id OFFSET ((_cycle - 1)*5) LIMIT 5) l;
 SELECT published_at IS NOT NULL INTO was_published FROM public.parent_progress_reports WHERE student_id = _student_id AND cycle_number = _cycle;
 IF was_published AND NOT _publish THEN RAISE EXCEPTION 'Published reports cannot be changed back to private drafts'; END IF;
 IF length(_content::text) > 25000 THEN RAISE EXCEPTION 'Report is too long'; END IF;
 INSERT INTO public.parent_progress_reports(student_id,cycle_number,conducted_lessons,period_start,period_end,strengths,areas_for_improvement,recommendations,next_objectives,comments,status,published_at,sent_at)
 VALUES(_student_id,_cycle,cycle_count,first_day,last_day,_content->>'strengths',_content->>'improvements',_content->>'recommendations',_content->>'objectives',_content->>'comments',CASE WHEN _publish THEN 'sent' ELSE 'draft' END,CASE WHEN _publish THEN now() END,CASE WHEN _publish THEN now() END)
 ON CONFLICT(student_id,cycle_number) DO UPDATE SET conducted_lessons=EXCLUDED.conducted_lessons,period_start=EXCLUDED.period_start,period_end=EXCLUDED.period_end,strengths=EXCLUDED.strengths,areas_for_improvement=EXCLUDED.areas_for_improvement,recommendations=EXCLUDED.recommendations,next_objectives=EXCLUDED.next_objectives,comments=EXCLUDED.comments,status=EXCLUDED.status,published_at=COALESCE(public.parent_progress_reports.published_at,EXCLUDED.published_at),sent_at=COALESCE(public.parent_progress_reports.sent_at,EXCLUDED.sent_at),updated_at=now() RETURNING id INTO report_id;
 RETURN report_id;
END; $$;
REVOKE ALL ON FUNCTION public.save_progress_report_secure(uuid,integer,jsonb,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_progress_report_secure(uuid,integer,jsonb,boolean) TO authenticated;