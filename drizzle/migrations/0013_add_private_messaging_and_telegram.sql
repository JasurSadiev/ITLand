CREATE EXTENSION IF NOT EXISTS pg_net;

CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.parents(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('teacher_parent','teacher_student')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'teacher_student' AND parent_id IS NULL) OR (kind = 'teacher_parent' AND parent_id IS NOT NULL))
);
CREATE UNIQUE INDEX conversation_student_identity ON public.conversations(student_id) WHERE kind = 'teacher_student';
CREATE UNIQUE INDEX conversation_parent_identity ON public.conversations(student_id,parent_id) WHERE kind = 'teacher_parent';
GRANT SELECT ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_conversation_idx ON public.messages(conversation_id,created_at);
GRANT SELECT ON public.messages TO authenticated;
GRANT ALL ON public.messages TO service_role;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.conversation_reads (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(conversation_id,user_id)
);
GRANT SELECT ON public.conversation_reads TO authenticated;
GRANT ALL ON public.conversation_reads TO service_role;
ALTER TABLE public.conversation_reads ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_accounts (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  chat_id text NOT NULL UNIQUE CHECK (chat_id ~ '^[0-9]{1,20}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.telegram_accounts TO authenticated;
GRANT ALL ON public.telegram_accounts TO service_role;
ALTER TABLE public.telegram_accounts ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.notifications ADD COLUMN conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE;
ALTER TABLE public.notifications ADD COLUMN source_message_id uuid REFERENCES public.messages(id) ON DELETE CASCADE;

CREATE TABLE public.telegram_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL UNIQUE REFERENCES public.notifications(id) ON DELETE CASCADE,
  telegram_message_id bigint,
  attempts integer NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX telegram_delivery_pending_idx ON public.telegram_deliveries(created_at) WHERE sent_at IS NULL;
GRANT ALL ON public.telegram_deliveries TO service_role;
ALTER TABLE public.telegram_deliveries ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_updates (
  update_id bigint PRIMARY KEY,
  chat_id text NOT NULL,
  message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.telegram_updates TO service_role;
ALTER TABLE public.telegram_updates ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.telegram_dispatcher_config (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  endpoint_url text NOT NULL,
  dispatch_token text NOT NULL DEFAULT encode(gen_random_bytes(32),'hex')
);
GRANT ALL ON public.telegram_dispatcher_config TO service_role;
ALTER TABLE public.telegram_dispatcher_config ENABLE ROW LEVEL SECURITY;
INSERT INTO public.telegram_dispatcher_config(endpoint_url) VALUES ('https://project--c7ae6662-7d3f-435c-a729-12e7a0dc7446-dev.lovable.app/api/public/telegram/dispatch');

CREATE OR REPLACE FUNCTION public.can_access_conversation(_conversation_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = _conversation_id AND (
      public.is_teacher()
      OR (c.kind = 'teacher_student' AND public.is_student_self(c.student_id))
      OR (c.kind = 'teacher_parent' AND public.is_parent_of_student(c.student_id) AND EXISTS (
        SELECT 1 FROM public.parents p WHERE p.id = c.parent_id AND p.profile_id = auth.uid()
      ))
    )
  )
$$;
REVOKE ALL ON FUNCTION public.can_access_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_conversation(uuid) TO authenticated, service_role;

CREATE POLICY "Participants read private conversations" ON public.conversations FOR SELECT TO authenticated USING (public.can_access_conversation(id));
CREATE POLICY "Participants read private messages" ON public.messages FOR SELECT TO authenticated USING (public.can_access_conversation(conversation_id));
CREATE POLICY "Participants read own read state" ON public.conversation_reads FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.can_access_conversation(conversation_id));
CREATE POLICY "Teachers read own Telegram account" ON public.telegram_accounts FOR SELECT TO authenticated USING (user_id = auth.uid() AND public.is_teacher());

CREATE OR REPLACE FUNCTION public.ensure_messaging_conversations_secure()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to use messages'; END IF;
  IF public.is_teacher() THEN
    INSERT INTO public.conversations(student_id,kind) SELECT id,'teacher_student' FROM public.students ON CONFLICT DO NOTHING;
    INSERT INTO public.conversations(student_id,parent_id,kind)
    SELECT r.student_id,r.parent_id,'teacher_parent' FROM public.parent_student_relationships r ON CONFLICT DO NOTHING;
  ELSIF public.is_student_self((SELECT id FROM public.students WHERE profile_id = auth.uid() LIMIT 1)) THEN
    INSERT INTO public.conversations(student_id,kind) SELECT id,'teacher_student' FROM public.students WHERE profile_id = auth.uid() ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.conversations(student_id,parent_id,kind)
    SELECT r.student_id,r.parent_id,'teacher_parent' FROM public.parent_student_relationships r
    JOIN public.parents p ON p.id = r.parent_id WHERE p.profile_id = auth.uid() ON CONFLICT DO NOTHING;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_messaging_conversations_secure() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_messaging_conversations_secure() TO authenticated;

CREATE OR REPLACE FUNCTION public.list_conversations_secure()
RETURNS TABLE(conversation_id uuid, student_id uuid, parent_id uuid, kind text, student_name text, parent_name text, last_message text, last_message_at timestamptz, unread_count integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to use messages'; END IF;
  RETURN QUERY
  SELECT c.id,c.student_id,c.parent_id,c.kind,s.full_name,p.full_name,recent.body,recent.created_at,
    (SELECT count(*)::integer FROM public.messages m WHERE m.conversation_id = c.id AND m.sender_id <> auth.uid() AND m.created_at > COALESCE((SELECT r.last_read_at FROM public.conversation_reads r WHERE r.conversation_id = c.id AND r.user_id = auth.uid()),'epoch'::timestamptz)) AS unread_count
  FROM public.conversations c
  JOIN public.students s ON s.id = c.student_id
  LEFT JOIN public.parents p ON p.id = c.parent_id
  LEFT JOIN LATERAL (SELECT m.body,m.created_at FROM public.messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) recent ON true
  WHERE public.can_access_conversation(c.id)
  ORDER BY recent.created_at DESC NULLS LAST,s.full_name,p.full_name;
END;
$$;
REVOKE ALL ON FUNCTION public.list_conversations_secure() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_conversations_secure() TO authenticated;

CREATE OR REPLACE FUNCTION public.list_conversation_messages_secure(_conversation_id uuid)
RETURNS TABLE(message_id uuid, sender_id uuid, sender_name text, body text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  RETURN QUERY
  SELECT recent.message_id,recent.sender_id,recent.sender_name,recent.body,recent.created_at FROM (
    SELECT m.id AS message_id,m.sender_id,p.full_name AS sender_name,m.body,m.created_at
    FROM public.messages m JOIN public.profiles p ON p.id = m.sender_id
    WHERE m.conversation_id = _conversation_id ORDER BY m.created_at DESC LIMIT 200
  ) recent ORDER BY recent.created_at;
END;
$$;
REVOKE ALL ON FUNCTION public.list_conversation_messages_secure(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_conversation_messages_secure(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.post_conversation_message(_conversation_id uuid, _sender_id uuid, _body text, _message_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_existing public.messages; v_sender_name text; v_student_name text;
BEGIN
  SELECT * INTO v_existing FROM public.messages WHERE id = _message_id;
  IF v_existing.id IS NOT NULL THEN
    IF v_existing.conversation_id <> _conversation_id OR v_existing.sender_id <> _sender_id THEN RAISE EXCEPTION 'Message identifier is already in use'; END IF;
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
    SELECT p.profile_id FROM public.conversations c JOIN public.parents p ON p.id = c.parent_id WHERE c.id = _conversation_id AND c.kind = 'teacher_parent' AND p.profile_id IS NOT NULL AND p.profile_id <> _sender_id
  ) recipient;
  RETURN _message_id;
END;
$$;
REVOKE ALL ON FUNCTION public.post_conversation_message(uuid,uuid,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_conversation_message(uuid,uuid,text,uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.send_conversation_message_secure(_conversation_id uuid, _body text, _message_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  IF char_length(btrim(COALESCE(_body,''))) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Messages must contain 1 to 4000 characters'; END IF;
  RETURN public.post_conversation_message(_conversation_id,auth.uid(),_body,_message_id);
END;
$$;
REVOKE ALL ON FUNCTION public.send_conversation_message_secure(uuid,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_conversation_message_secure(uuid,text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_conversation_read_secure(_conversation_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.can_access_conversation(_conversation_id) THEN RAISE EXCEPTION 'You do not have access to this conversation'; END IF;
  INSERT INTO public.conversation_reads(conversation_id,user_id,last_read_at) VALUES(_conversation_id,auth.uid(),now())
  ON CONFLICT(conversation_id,user_id) DO UPDATE SET last_read_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.mark_conversation_read_secure(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_conversation_read_secure(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_telegram_dispatch()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE config public.telegram_dispatcher_config;
BEGIN
  SELECT * INTO config FROM public.telegram_dispatcher_config WHERE id = true;
  IF config.id IS NOT NULL THEN
    PERFORM net.http_post(config.endpoint_url,jsonb_build_object('source','itland'),jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || config.dispatch_token));
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.request_telegram_dispatch() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_telegram_dispatch() TO service_role;

CREATE OR REPLACE FUNCTION public.queue_teacher_telegram_notification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = NEW.user_id AND role = 'admin') THEN
    INSERT INTO public.telegram_deliveries(notification_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
    PERFORM public.request_telegram_dispatch();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER queue_teacher_telegram_notification AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE FUNCTION public.queue_teacher_telegram_notification();

CREATE OR REPLACE FUNCTION public.set_telegram_chat_id_secure(_chat_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can connect Telegram notifications'; END IF;
  IF _chat_id IS NULL OR _chat_id !~ '^[0-9]{1,20}$' THEN RAISE EXCEPTION 'Enter the numeric chat ID provided by the bot'; END IF;
  INSERT INTO public.telegram_accounts(user_id,chat_id) VALUES(auth.uid(),_chat_id)
  ON CONFLICT(user_id) DO UPDATE SET chat_id = EXCLUDED.chat_id,updated_at = now();
  PERFORM public.request_telegram_dispatch();
END;
$$;
REVOKE ALL ON FUNCTION public.set_telegram_chat_id_secure(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_telegram_chat_id_secure(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.reply_to_telegram_message_secure(_update_id bigint, _chat_id text, _reply_to_message_id bigint, _body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_user_id uuid; v_conversation_id uuid; v_message_id uuid; v_existing uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(_update_id::text,91));
  SELECT message_id INTO v_existing FROM public.telegram_updates WHERE update_id = _update_id;
  IF FOUND THEN RETURN v_existing; END IF;
  IF char_length(btrim(COALESCE(_body,''))) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Replies must contain 1 to 4000 characters'; END IF;
  SELECT a.user_id INTO v_user_id FROM public.telegram_accounts a JOIN public.user_roles r ON r.user_id = a.user_id AND r.role = 'admin' WHERE a.chat_id = _chat_id;
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'This Telegram chat is not connected to the teacher account'; END IF;
  SELECT n.conversation_id INTO v_conversation_id FROM public.telegram_deliveries d JOIN public.notifications n ON n.id = d.notification_id
  WHERE d.telegram_message_id = _reply_to_message_id AND n.user_id = v_user_id AND n.conversation_id IS NOT NULL AND n.type = 'new_message';
  IF v_conversation_id IS NULL THEN RAISE EXCEPTION 'Reply to a new-message notification to respond in ITLand'; END IF;
  v_message_id := public.post_conversation_message(v_conversation_id,v_user_id,_body,gen_random_uuid());
  INSERT INTO public.telegram_updates(update_id,chat_id,message_id) VALUES(_update_id,_chat_id,v_message_id);
  RETURN v_message_id;
END;
$$;
REVOKE ALL ON FUNCTION public.reply_to_telegram_message_secure(bigint,text,bigint,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reply_to_telegram_message_secure(bigint,text,bigint,text) TO service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
