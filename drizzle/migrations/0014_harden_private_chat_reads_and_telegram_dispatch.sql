ALTER TABLE public.telegram_dispatcher_config ADD COLUMN enabled boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.request_telegram_dispatch()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE config public.telegram_dispatcher_config;
BEGIN
  SELECT * INTO config FROM public.telegram_dispatcher_config WHERE id = true AND enabled;
  IF config.id IS NOT NULL AND EXISTS (SELECT 1 FROM public.telegram_deliveries WHERE sent_at IS NULL AND attempts < 20) THEN
    PERFORM net.http_post(url := config.endpoint_url, body := jsonb_build_object('source','itland'), headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || config.dispatch_token), timeout_milliseconds := 15000);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.request_telegram_dispatch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_telegram_dispatch() TO service_role;

CREATE OR REPLACE FUNCTION public.queue_teacher_telegram_notification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = NEW.user_id AND role = 'admin')
    AND EXISTS(SELECT 1 FROM public.telegram_dispatcher_config WHERE id = true AND enabled)
    AND EXISTS(SELECT 1 FROM public.telegram_accounts WHERE user_id = NEW.user_id) THEN
    INSERT INTO public.telegram_deliveries(notification_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
    PERFORM public.request_telegram_dispatch();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.queue_teacher_telegram_notification() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.mark_conversation_message_read_secure(_conversation_id uuid, _message_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE seen_at timestamptz;
BEGIN
  IF NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  SELECT created_at INTO seen_at FROM public.messages WHERE id = _message_id AND conversation_id = _conversation_id;
  IF seen_at IS NULL THEN RAISE EXCEPTION 'Message not found in this conversation'; END IF;
  INSERT INTO public.conversation_reads(conversation_id,user_id,last_read_at) VALUES(_conversation_id,auth.uid(),seen_at)
  ON CONFLICT(conversation_id,user_id) DO UPDATE SET last_read_at = GREATEST(public.conversation_reads.last_read_at,EXCLUDED.last_read_at);
  UPDATE public.notifications SET read_at = now() WHERE user_id = auth.uid() AND conversation_id = _conversation_id AND read_at IS NULL AND source_message_id IN (SELECT id FROM public.messages WHERE conversation_id = _conversation_id AND created_at <= seen_at);
END;
$$;
REVOKE ALL ON FUNCTION public.mark_conversation_message_read_secure(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_message_read_secure(uuid,uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_conversation_read_secure(uuid) FROM authenticated;
COMMENT ON FUNCTION public.mark_conversation_read_secure(uuid) IS 'DEPRECATED: replaced by message-bound mark_conversation_message_read_secure';

CREATE OR REPLACE FUNCTION public.post_conversation_message(_conversation_id uuid, _sender_id uuid, _body text, _message_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_existing public.messages; v_sender_name text; v_student_name text;
BEGIN
  IF _message_id IS NULL OR char_length(btrim(COALESCE(_body,''))) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Messages must contain 1 to 4000 characters'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(_message_id::text,93));
  SELECT * INTO v_existing FROM public.messages WHERE id = _message_id;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.conversation_id <> _conversation_id OR v_existing.sender_id <> _sender_id OR v_existing.body <> btrim(_body) THEN RAISE EXCEPTION 'Message identifier is already in use'; END IF;
    RETURN v_existing.id;
  END IF;
  INSERT INTO public.messages(id,conversation_id,sender_id,body) VALUES(_message_id,_conversation_id,_sender_id,btrim(_body));
  SELECT full_name INTO v_sender_name FROM public.profiles WHERE id = _sender_id;
  SELECT s.full_name INTO v_student_name FROM public.conversations c JOIN public.students s ON s.id = c.student_id WHERE c.id = _conversation_id;
  INSERT INTO public.notifications(user_id,title,message,type,event_key,conversation_id,source_message_id)
  SELECT recipient.user_id,'New message from ' || COALESCE(v_sender_name,'ITLand user'),v_student_name || ' · ' || left(btrim(_body),180),'new_message','message:' || _message_id::text || ':' || recipient.user_id::text,_conversation_id,_message_id
  FROM (
    SELECT ur.user_id FROM public.user_roles ur WHERE ur.role = 'admin' AND ur.user_id <> _sender_id
    UNION
    SELECT s.profile_id FROM public.conversations c JOIN public.students s ON s.id = c.student_id WHERE c.id = _conversation_id AND c.kind = 'teacher_student' AND s.profile_id IS NOT NULL AND s.profile_id <> _sender_id
    UNION
    SELECT p.profile_id FROM public.conversations c JOIN public.parents p ON p.id = c.parent_id JOIN public.parent_student_relationships r ON r.parent_id = p.id AND r.student_id = c.student_id WHERE c.id = _conversation_id AND c.kind = 'teacher_parent' AND p.profile_id IS NOT NULL AND p.profile_id <> _sender_id
  ) recipient;
  RETURN _message_id;
END;
$$;
REVOKE ALL ON FUNCTION public.post_conversation_message(uuid,uuid,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_conversation_message(uuid,uuid,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.get_conversation_messages_page_secure(_conversation_id uuid, _before timestamptz DEFAULT NULL)
RETURNS TABLE(message_id uuid, sender_id uuid, sender_name text, body text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  RETURN QUERY SELECT recent.message_id,recent.sender_id,recent.sender_name,recent.body,recent.created_at FROM (
    SELECT m.id AS message_id,m.sender_id,p.full_name AS sender_name,m.body,m.created_at FROM public.messages m JOIN public.profiles p ON p.id = m.sender_id
    WHERE m.conversation_id = _conversation_id AND (_before IS NULL OR m.created_at < _before) ORDER BY m.created_at DESC,m.id DESC LIMIT 100
  ) recent ORDER BY recent.created_at,recent.message_id;
END;
$$;
REVOKE ALL ON FUNCTION public.get_conversation_messages_page_secure(uuid,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_conversation_messages_page_secure(uuid,timestamptz) TO authenticated;

CREATE OR REPLACE FUNCTION public.activate_telegram_dispatcher_secure()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN
  UPDATE public.telegram_dispatcher_config SET enabled = true WHERE id = true;
END; $$;
REVOKE ALL ON FUNCTION public.activate_telegram_dispatcher_secure() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_telegram_dispatcher_secure() TO service_role;