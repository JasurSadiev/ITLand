-- Username-based family invitation foundation. Apply once after the base
-- schema and student-username-accounts.sql. Public signup must remain disabled.
BEGIN;

CREATE TABLE public.parent_username_accounts (
  parent_id uuid PRIMARY KEY REFERENCES public.parents(id) ON DELETE CASCADE,
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9][a-z0-9_]{2,23}$'),
  verified_email text NOT NULL,
  email_verified_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.parent_username_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_username_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.parent_username_accounts TO authenticated;
GRANT ALL ON public.parent_username_accounts TO service_role;
CREATE POLICY parent_username_accounts_read ON public.parent_username_accounts FOR SELECT TO authenticated
  USING (public.is_teacher() OR user_id = auth.uid());

-- The fallback preserves already-linked, email-based parent accounts. Never
-- treat an internal non-deliverable Auth identifier as a verified mailbox.
CREATE FUNCTION public.family_parent_verified_email(_parent_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT CASE WHEN a.user_id = p.profile_id THEN a.verified_email
         WHEN u.email_confirmed_at IS NOT NULL AND u.email NOT LIKE '%@students.itland.invalid' THEN u.email
         ELSE NULL END
  FROM public.parents p JOIN auth.users u ON u.id = p.profile_id
  LEFT JOIN public.parent_username_accounts a ON a.parent_id = p.id
  WHERE p.id = _parent_id AND p.active;
$$;
REVOKE ALL ON FUNCTION public.family_parent_verified_email(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.family_parent_verified_email(uuid) TO service_role;

CREATE TABLE public.username_family_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  code_hash text NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  role text NOT NULL CHECK (role IN ('parent','student')),
  parent_id uuid REFERENCES public.parents(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
  recovery_parent_id uuid REFERENCES public.parents(id) ON DELETE CASCADE,
  email text NOT NULL,
  invited_by uuid NOT NULL REFERENCES auth.users(id),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  code_expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  revoked_at timestamptz,
  accepted_at timestamptz,
  accepted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((role = 'parent' AND parent_id IS NOT NULL AND student_id IS NULL AND recovery_parent_id IS NULL)
      OR (role = 'student' AND parent_id IS NULL AND student_id IS NOT NULL AND recovery_parent_id IS NOT NULL))
);
ALTER TABLE public.username_family_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.username_family_invitations FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.username_family_invitations TO service_role;

CREATE FUNCTION public.create_username_family_invitation(_token_hash text, _code_hash text, _role text, _parent_id uuid, _student_id uuid, _recovery_parent_id uuid, _email text)
RETURNS TABLE(invitation_id uuid, recipient_email text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE recipient text; new_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_teacher() THEN RAISE EXCEPTION 'Only a teacher can create invitations'; END IF;
  IF _token_hash !~ '^[0-9a-f]{64}$' OR _code_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid invitation'; END IF;
  PERFORM pg_advisory_xact_lock(742919);
  IF _role = 'parent' AND _parent_id IS NOT NULL AND _student_id IS NULL AND _recovery_parent_id IS NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.parents p WHERE p.id=_parent_id AND p.active AND p.profile_id IS NULL) THEN RAISE EXCEPTION 'Parent is unavailable or already has an account'; END IF;
    recipient := lower(trim(_email));
    IF recipient IS NULL OR length(recipient) < 3 OR length(recipient) > 320 THEN RAISE EXCEPTION 'Enter a valid parent email'; END IF;
    UPDATE public.username_family_invitations SET revoked_at = now() WHERE parent_id=_parent_id AND accepted_at IS NULL AND revoked_at IS NULL;
  ELSIF _role = 'student' AND _parent_id IS NULL AND _student_id IS NOT NULL AND _recovery_parent_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.students s WHERE s.id=_student_id AND s.active AND s.profile_id IS NULL) THEN RAISE EXCEPTION 'Student is unavailable or already has an account'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.parent_student_relationships r WHERE r.student_id=_student_id AND r.parent_id=_recovery_parent_id) THEN RAISE EXCEPTION 'Connect this parent to the student first'; END IF;
    recipient := public.family_parent_verified_email(_recovery_parent_id);
    IF recipient IS NULL THEN RAISE EXCEPTION 'The linked parent must finish verifying their account first'; END IF;
    UPDATE public.username_family_invitations SET revoked_at = now() WHERE student_id=_student_id AND accepted_at IS NULL AND revoked_at IS NULL;
  ELSE RAISE EXCEPTION 'Choose the correct family record'; END IF;
  INSERT INTO public.username_family_invitations(token_hash,code_hash,role,parent_id,student_id,recovery_parent_id,email,invited_by)
    VALUES (_token_hash,_code_hash,_role,_parent_id,_student_id,_recovery_parent_id,recipient,auth.uid()) RETURNING id INTO new_id;
  RETURN QUERY SELECT new_id,recipient;
END;
$$;
REVOKE ALL ON FUNCTION public.create_username_family_invitation(text,text,text,uuid,uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_username_family_invitation(text,text,text,uuid,uuid,uuid,text) TO authenticated;

CREATE FUNCTION public.get_username_family_invitation(_token_hash text)
RETURNS TABLE(role text, recipient_name text, masked_email text, expires_at timestamptz, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT i.role, coalesce(p.full_name,s.full_name), left(i.email,1)||'***@'||split_part(i.email,'@',2), i.expires_at,
    CASE WHEN i.accepted_at IS NOT NULL THEN 'accepted' WHEN i.revoked_at IS NOT NULL THEN 'revoked'
      WHEN i.expires_at <= now() OR i.code_expires_at <= now() THEN 'expired' ELSE 'pending' END
  FROM public.username_family_invitations i LEFT JOIN public.parents p ON p.id=i.parent_id
  LEFT JOIN public.students s ON s.id=i.student_id WHERE i.token_hash=_token_hash;
$$;
REVOKE ALL ON FUNCTION public.get_username_family_invitation(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_username_family_invitation(text) TO service_role;

-- Each attempt commits even for an incorrect code; returning zero rows instead
-- of raising is important because an exception would roll the counter back.
CREATE FUNCTION public.check_username_family_invitation(_token_hash text, _code_hash text)
RETURNS TABLE(invitation_id uuid, role text, parent_id uuid, student_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE inv public.username_family_invitations%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM public.username_family_invitations i WHERE i.token_hash=_token_hash FOR UPDATE;
  IF inv.id IS NULL OR inv.accepted_at IS NOT NULL OR inv.revoked_at IS NOT NULL OR inv.expires_at<=now() OR inv.code_expires_at<=now() OR inv.attempts>=5 THEN RETURN; END IF;
  UPDATE public.username_family_invitations SET attempts=attempts+1 WHERE id=inv.id;
  IF inv.code_hash IS DISTINCT FROM _code_hash THEN RETURN; END IF;
  RETURN QUERY SELECT inv.id,inv.role,inv.parent_id,inv.student_id;
END;
$$;
REVOKE ALL ON FUNCTION public.check_username_family_invitation(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_username_family_invitation(text,text) TO service_role;

CREATE FUNCTION public.finish_username_family_invitation(_token_hash text, _code_hash text, _username text, _user_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE inv public.username_family_invitations%ROWTYPE; u auth.users%ROWTYPE; display_name text;
BEGIN
  IF _username !~ '^[a-z0-9][a-z0-9_]{2,23}$' THEN RAISE EXCEPTION 'Invalid username'; END IF;
  PERFORM pg_advisory_xact_lock(742919);
  SELECT * INTO inv FROM public.username_family_invitations i WHERE i.token_hash=_token_hash FOR UPDATE;
  IF inv.id IS NULL OR inv.accepted_at IS NOT NULL OR inv.revoked_at IS NOT NULL OR inv.expires_at<=now() OR inv.code_expires_at<=now() OR inv.attempts<1 OR inv.attempts>5 OR inv.code_hash IS DISTINCT FROM _code_hash THEN RAISE EXCEPTION 'Invalid or expired invitation'; END IF;
  SELECT * INTO u FROM auth.users WHERE id=_user_id;
  IF u.id IS NULL OR u.email <> _username||'@students.itland.invalid' OR u.email_confirmed_at IS NULL
    OR u.raw_app_meta_data->>'itland_family_invitation_id' IS DISTINCT FROM inv.id::text
    OR u.raw_app_meta_data->>'itland_family_role' IS DISTINCT FROM inv.role
    OR EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=_user_id AND ur.role='admin')
    OR EXISTS (SELECT 1 FROM public.parents p WHERE p.profile_id=_user_id)
    OR EXISTS (SELECT 1 FROM public.students s WHERE s.profile_id=_user_id) THEN RAISE EXCEPTION 'Invalid account'; END IF;
  IF inv.role='parent' THEN
    IF u.raw_app_meta_data->>'itland_parent_username' IS DISTINCT FROM _username OR u.raw_app_meta_data->>'itland_parent_id' IS DISTINCT FROM inv.parent_id::text THEN RAISE EXCEPTION 'Invalid parent account'; END IF;
    SELECT full_name INTO display_name FROM public.parents WHERE id=inv.parent_id AND active AND profile_id IS NULL FOR UPDATE;
    IF display_name IS NULL THEN RAISE EXCEPTION 'Parent account is unavailable'; END IF;
    INSERT INTO public.parent_username_accounts(parent_id,user_id,username,verified_email) VALUES (inv.parent_id,_user_id,_username,inv.email);
    UPDATE public.parents SET profile_id=_user_id,email=inv.email WHERE id=inv.parent_id;
    INSERT INTO public.user_roles(user_id,role) VALUES (_user_id,'parent') ON CONFLICT (user_id,role) DO NOTHING;
  ELSE
    IF u.raw_app_meta_data->>'itland_student_username' IS DISTINCT FROM _username OR u.raw_app_meta_data->>'itland_student_id' IS DISTINCT FROM inv.student_id::text THEN RAISE EXCEPTION 'Invalid student account'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.parent_student_relationships r WHERE r.parent_id=inv.recovery_parent_id AND r.student_id=inv.student_id)
      OR lower(public.family_parent_verified_email(inv.recovery_parent_id)) IS DISTINCT FROM lower(inv.email) THEN RAISE EXCEPTION 'Parent connection changed'; END IF;
    SELECT full_name INTO display_name FROM public.students WHERE id=inv.student_id AND active AND profile_id IS NULL FOR UPDATE;
    IF display_name IS NULL THEN RAISE EXCEPTION 'Student account is unavailable'; END IF;
    INSERT INTO public.student_username_accounts(student_id,user_id,username) VALUES (inv.student_id,_user_id,_username);
    UPDATE public.students SET profile_id=_user_id WHERE id=inv.student_id;
    DELETE FROM public.user_roles WHERE user_id=_user_id AND role='parent';
    INSERT INTO public.user_roles(user_id,role) VALUES (_user_id,'student') ON CONFLICT (user_id,role) DO NOTHING;
  END IF;
  UPDATE public.profiles SET full_name=display_name WHERE id=_user_id;
  UPDATE public.username_family_invitations SET accepted_at=now(),accepted_by=_user_id WHERE id=inv.id;
  RETURN inv.role;
END;
$$;
REVOKE ALL ON FUNCTION public.finish_username_family_invitation(text,text,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_username_family_invitation(text,text,text,uuid) TO service_role;

-- Parent recovery uses the same bounded request bucket as student recovery.
CREATE TABLE public.parent_recovery_tokens (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  parent_id uuid NOT NULL REFERENCES public.parents(id) ON DELETE CASCADE,
  parent_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  verified_email text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.parent_recovery_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parent_recovery_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.parent_recovery_tokens TO service_role;

CREATE FUNCTION public.issue_parent_username_recovery(_username text, _parent_email text, _email_hash text, _token_hash text)
RETURNS TABLE(recipient text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE matched record;
BEGIN
  IF _username !~ '^[a-z0-9][a-z0-9_]{2,23}$' OR _email_hash !~ '^[0-9a-f]{64}$' OR _token_hash !~ '^[0-9a-f]{64}$' OR length(_parent_email)>320 OR length(_parent_email)<3 THEN RETURN; END IF;
  PERFORM pg_advisory_xact_lock(742920);
  DELETE FROM public.student_recovery_attempts WHERE requested_at < now() - interval '1 hour';
  DELETE FROM public.parent_recovery_tokens WHERE expires_at < now() - interval '1 day';
  IF (SELECT count(*) FROM public.student_recovery_attempts WHERE email_hash=_email_hash)>=5 OR (SELECT count(*) FROM public.student_recovery_attempts)>=100 THEN RETURN; END IF;
  INSERT INTO public.student_recovery_attempts(email_hash) VALUES (_email_hash);
  SELECT a.parent_id,a.user_id,a.verified_email INTO matched FROM public.parent_username_accounts a
  JOIN public.parents p ON p.id=a.parent_id AND p.profile_id=a.user_id AND p.active
  JOIN auth.users u ON u.id=a.user_id AND u.raw_app_meta_data->>'itland_parent_username'=a.username AND u.raw_app_meta_data->>'itland_parent_id'=a.parent_id::text
  WHERE a.username=_username AND lower(a.verified_email)=lower(_parent_email)
    AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=a.user_id AND ur.role='parent')
    AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=a.user_id AND ur.role='admin');
  IF matched.parent_id IS NULL THEN RETURN; END IF;
  UPDATE public.parent_recovery_tokens SET consumed_at=now() WHERE parent_id=matched.parent_id AND consumed_at IS NULL;
  INSERT INTO public.parent_recovery_tokens(token_hash,parent_id,parent_user_id,verified_email) VALUES (_token_hash,matched.parent_id,matched.user_id,matched.verified_email);
  RETURN QUERY SELECT matched.verified_email::text;
END; $$;
REVOKE ALL ON FUNCTION public.issue_parent_username_recovery(text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_parent_username_recovery(text,text,text,text) TO service_role;

CREATE FUNCTION public.consume_parent_username_recovery(_token_hash text)
RETURNS TABLE(user_id uuid,parent_id uuid,username text) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE token public.parent_recovery_tokens%ROWTYPE;
BEGIN
  SELECT * INTO token FROM public.parent_recovery_tokens t WHERE t.token_hash=_token_hash FOR UPDATE;
  IF token.token_hash IS NULL OR token.consumed_at IS NOT NULL OR token.expires_at<=now() THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.parent_username_accounts a JOIN public.parents p ON p.id=a.parent_id AND p.profile_id=a.user_id AND p.active
    JOIN auth.users u ON u.id=a.user_id AND u.raw_app_meta_data->>'itland_parent_username'=a.username AND u.raw_app_meta_data->>'itland_parent_id'=a.parent_id::text
    WHERE a.parent_id=token.parent_id AND a.user_id=token.parent_user_id AND lower(a.verified_email)=lower(token.verified_email)
      AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=a.user_id AND ur.role='parent')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=a.user_id AND ur.role='admin')) THEN RETURN; END IF;
  UPDATE public.parent_recovery_tokens SET consumed_at=now() WHERE token_hash=_token_hash;
  RETURN QUERY SELECT a.user_id,a.parent_id,a.username FROM public.parent_username_accounts a WHERE a.parent_id=token.parent_id AND a.user_id=token.parent_user_id;
END; $$;
REVOKE ALL ON FUNCTION public.consume_parent_username_recovery(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_parent_username_recovery(text) TO service_role;

-- New accounts are invitation-only; existing linked accounts and resets keep working.
REVOKE EXECUTE ON FUNCTION public.link_student_username_account(uuid, uuid, uuid, text) FROM service_role;

-- Student recovery supports both legacy email and username-based parents.
CREATE OR REPLACE FUNCTION public.issue_student_recovery(_username text, _parent_email text, _email_hash text, _token_hash text)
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
  SELECT p.id AS parent_id, p.profile_id AS parent_user_id, public.family_parent_verified_email(p.id) AS email, s.id AS student_id, s.full_name, a.user_id AS student_user_id
    INTO matched
    FROM public.student_username_accounts a
    JOIN public.students s ON s.id = a.student_id AND s.profile_id = a.user_id AND s.active
    JOIN public.parent_student_relationships r ON r.student_id = s.id
    JOIN public.parents p ON p.id = r.parent_id AND p.active AND p.profile_id IS NOT NULL
    JOIN auth.users su ON su.id = a.user_id AND su.raw_app_meta_data->>'itland_student_username' = a.username
      AND su.raw_app_meta_data->>'itland_student_id' = s.id::text
    WHERE a.username = _username AND lower(public.family_parent_verified_email(p.id)) = lower(_parent_email)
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

CREATE OR REPLACE FUNCTION public.invalidate_student_recovery(_student_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE public.student_recovery_tokens SET consumed_at = now() WHERE student_id = _student_id AND consumed_at IS NULL;
$$;
REVOKE ALL ON FUNCTION public.invalidate_student_recovery(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invalidate_student_recovery(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_student_recovery(_token_hash text)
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
    JOIN auth.users su ON su.id = a.user_id AND su.raw_app_meta_data->>'itland_student_username' = a.username
      AND su.raw_app_meta_data->>'itland_student_id' = s.id::text
    WHERE a.student_id = token.student_id AND a.user_id = token.student_user_id AND lower(public.family_parent_verified_email(p.id)) = lower(token.parent_email)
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
