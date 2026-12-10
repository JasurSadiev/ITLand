-- Student username accounts. Apply once to an existing ITLand installation.
-- This script is separate from generated migration files. Keep public signup disabled.
BEGIN;

CREATE TABLE public.student_username_accounts (
  student_id uuid PRIMARY KEY REFERENCES public.students(id) ON DELETE CASCADE,
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9][a-z0-9_]{2,23}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.student_username_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_username_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.student_username_accounts TO authenticated;
GRANT ALL ON public.student_username_accounts TO service_role;
CREATE POLICY student_username_accounts_read ON public.student_username_accounts FOR SELECT TO authenticated
  USING (public.is_teacher() OR public.is_parent_of_student(student_id) OR public.is_student_self(student_id));

CREATE FUNCTION public.parent_can_manage_student_login(_student_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.parents p JOIN public.parent_student_relationships r ON r.parent_id = p.id
    JOIN public.students s ON s.id = r.student_id AND s.active
    JOIN auth.users u ON u.id = p.profile_id AND u.email_confirmed_at IS NOT NULL AND u.email IS NOT NULL
    WHERE p.profile_id = auth.uid() AND p.active AND s.id = _student_id
      AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'parent')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin')
  );
$$;
REVOKE ALL ON FUNCTION public.parent_can_manage_student_login(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_can_manage_student_login(uuid) TO authenticated;

-- Called only by the trusted server after it creates a Supabase Auth user with
-- an unguessable temporary password. Recheck authorization inside the same
-- transaction that links the identity and assigns the student role.
CREATE FUNCTION public.link_student_username_account(_parent_user uuid, _student_id uuid, _student_user uuid, _username text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s public.students%ROWTYPE; u auth.users%ROWTYPE;
BEGIN
  IF _username IS NULL OR _username !~ '^[a-z0-9][a-z0-9_]{2,23}$' THEN RAISE EXCEPTION 'Invalid username'; END IF;
  PERFORM pg_advisory_xact_lock(742919);
  SELECT * INTO s FROM public.students WHERE id = _student_id FOR UPDATE;
  IF s.id IS NULL OR NOT s.active THEN RAISE EXCEPTION 'Student is unavailable'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.parents p JOIN public.parent_student_relationships r ON r.parent_id = p.id
    JOIN auth.users a ON a.id = p.profile_id
    WHERE p.profile_id = _parent_user AND p.active AND r.student_id = _student_id
      AND a.email_confirmed_at IS NOT NULL AND a.email IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = _parent_user AND ur.role = 'parent')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = _parent_user AND ur.role = 'admin')
  ) THEN RAISE EXCEPTION 'Only a linked, verified parent can set up this account'; END IF;
  IF s.profile_id = _student_user AND EXISTS (
    SELECT 1 FROM public.student_username_accounts WHERE student_id = _student_id AND user_id = _student_user AND username = _username
  ) THEN RETURN; END IF;
  IF s.profile_id IS NOT NULL THEN RAISE EXCEPTION 'Student already has an account'; END IF;
  SELECT * INTO u FROM auth.users WHERE id = _student_user;
  IF u.id IS NULL OR u.email <> _username || '@students.itland.invalid'
     OR u.raw_app_meta_data->>'itland_student_username' IS DISTINCT FROM _username
     OR u.raw_app_meta_data->>'itland_student_id' IS DISTINCT FROM _student_id::text
     OR u.email_confirmed_at IS NULL THEN RAISE EXCEPTION 'Invalid student identity'; END IF;
  IF EXISTS (SELECT 1 FROM public.parents WHERE profile_id = _student_user)
     OR EXISTS (SELECT 1 FROM public.students WHERE profile_id = _student_user)
     OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _student_user AND role = 'admin') THEN
    RAISE EXCEPTION 'Identity is already connected';
  END IF;
  INSERT INTO public.student_username_accounts(student_id, user_id, username) VALUES (_student_id, _student_user, _username);
  UPDATE public.students SET profile_id = _student_user WHERE id = _student_id;
  UPDATE public.profiles SET full_name = s.full_name WHERE id = _student_user;
  DELETE FROM public.user_roles WHERE user_id = _student_user AND role = 'parent';
  INSERT INTO public.user_roles(user_id, role) VALUES (_student_user, 'student') ON CONFLICT (user_id, role) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.link_student_username_account(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.link_student_username_account(uuid, uuid, uuid, text) TO service_role;

-- This lookup does not grant a password reset by itself. It provides the
-- authorized server with the exact account managed by the current parent.
CREATE FUNCTION public.parent_student_username_account(_student_id uuid)
RETURNS TABLE(user_id uuid, username text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT a.user_id, a.username FROM public.student_username_accounts a
  JOIN public.students s ON s.id = a.student_id AND s.profile_id = a.user_id AND s.active
  JOIN public.parent_student_relationships r ON r.student_id = s.id
  JOIN public.parents p ON p.id = r.parent_id AND p.profile_id = auth.uid() AND p.active
  JOIN auth.users pu ON pu.id = p.profile_id AND pu.email_confirmed_at IS NOT NULL AND pu.email IS NOT NULL
  WHERE a.student_id = _student_id
    AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'parent')
    AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = auth.uid() AND ur.role = 'admin');
$$;
REVOKE ALL ON FUNCTION public.parent_student_username_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_student_username_account(uuid) TO authenticated;

-- Anonymous recovery is rate-limited before account lookup. Only token hashes
-- are stored; tokens are consumed on explicit POST, never on an email-link GET.
CREATE TABLE public.student_recovery_attempts (
  email_hash text NOT NULL CHECK (email_hash ~ '^[0-9a-f]{64}$'),
  requested_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX student_recovery_attempts_email_time_idx ON public.student_recovery_attempts(email_hash, requested_at);
CREATE TABLE public.student_recovery_tokens (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id uuid NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE,
  parent_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_email text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.student_recovery_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_recovery_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_recovery_attempts, public.student_recovery_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.student_recovery_attempts, public.student_recovery_tokens TO service_role;

CREATE FUNCTION public.issue_student_recovery(_username text, _parent_email text, _email_hash text, _token_hash text)
RETURNS TABLE(recipient text, student_name text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE matched record;
BEGIN
  IF _username !~ '^[a-z0-9][a-z0-9_]{2,23}$' OR _email_hash !~ '^[0-9a-f]{64}$' OR _token_hash !~ '^[0-9a-f]{64}$' OR length(_parent_email) > 320 OR length(_parent_email) < 3 THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(742920);
  DELETE FROM public.student_recovery_attempts WHERE requested_at < now() - interval '1 hour';
  DELETE FROM public.student_recovery_tokens WHERE expires_at < now() - interval '1 day';
  IF (SELECT count(*) FROM public.student_recovery_attempts WHERE email_hash = _email_hash) >= 5
    OR (SELECT count(*) FROM public.student_recovery_attempts) >= 100 THEN RETURN; END IF;
  INSERT INTO public.student_recovery_attempts(email_hash) VALUES (_email_hash);
  SELECT p.id AS parent_id, p.profile_id AS parent_user_id, pu.email, s.id AS student_id, s.full_name, a.user_id AS student_user_id
    INTO matched
    FROM public.student_username_accounts a
    JOIN public.students s ON s.id = a.student_id AND s.profile_id = a.user_id AND s.active
    JOIN public.parent_student_relationships r ON r.student_id = s.id
    JOIN public.parents p ON p.id = r.parent_id AND p.active AND p.profile_id IS NOT NULL
    JOIN auth.users pu ON pu.id = p.profile_id AND pu.email_confirmed_at IS NOT NULL
    JOIN auth.users su ON su.id = a.user_id AND su.raw_app_meta_data->>'itland_student_username' = a.username
      AND su.raw_app_meta_data->>'itland_student_id' = s.id::text
    WHERE a.username = _username AND lower(pu.email) = lower(_parent_email)
      AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.profile_id AND ur.role = 'parent')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.profile_id AND ur.role = 'admin')
    LIMIT 1;
  IF matched.student_id IS NULL THEN RETURN; END IF;
  UPDATE public.student_recovery_tokens SET consumed_at = now() WHERE student_id = matched.student_id AND consumed_at IS NULL;
  INSERT INTO public.student_recovery_tokens(token_hash, student_id, student_user_id, parent_id, parent_user_id, parent_email)
    VALUES (_token_hash, matched.student_id, matched.student_user_id, matched.parent_id, matched.parent_user_id, matched.email);
  RETURN QUERY SELECT matched.email::text, matched.full_name::text;
END;
$$;
REVOKE ALL ON FUNCTION public.issue_student_recovery(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_student_recovery(text, text, text, text) TO service_role;

CREATE FUNCTION public.invalidate_student_recovery(_student_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE public.student_recovery_tokens SET consumed_at = now() WHERE student_id = _student_id AND consumed_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.invalidate_student_recovery(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invalidate_student_recovery(uuid) TO service_role;

CREATE FUNCTION public.consume_student_recovery(_token_hash text)
RETURNS TABLE(user_id uuid, student_id uuid, username text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE token public.student_recovery_tokens%ROWTYPE;
BEGIN
  SELECT * INTO token FROM public.student_recovery_tokens t WHERE t.token_hash = _token_hash FOR UPDATE;
  IF token.token_hash IS NULL OR token.consumed_at IS NOT NULL OR token.expires_at <= now() THEN RETURN; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.student_username_accounts a
    JOIN public.students s ON s.id = a.student_id AND s.profile_id = a.user_id AND s.active
    JOIN public.parent_student_relationships r ON r.student_id = s.id AND r.parent_id = token.parent_id
    JOIN public.parents p ON p.id = r.parent_id AND p.active AND p.profile_id = token.parent_user_id
    JOIN auth.users pu ON pu.id = p.profile_id AND pu.email_confirmed_at IS NOT NULL AND lower(pu.email) = lower(token.parent_email)
    JOIN auth.users su ON su.id = a.user_id AND su.raw_app_meta_data->>'itland_student_username' = a.username
      AND su.raw_app_meta_data->>'itland_student_id' = s.id::text
    WHERE a.student_id = token.student_id AND a.user_id = token.student_user_id
      AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.profile_id AND ur.role = 'parent')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.profile_id AND ur.role = 'admin')
  ) THEN RETURN; END IF;
  UPDATE public.student_recovery_tokens SET consumed_at = now() WHERE token_hash = _token_hash;
  RETURN QUERY SELECT a.user_id, a.student_id, a.username FROM public.student_username_accounts a WHERE a.student_id = token.student_id AND a.user_id = token.student_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.consume_student_recovery(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_student_recovery(text) TO service_role;

COMMIT;
