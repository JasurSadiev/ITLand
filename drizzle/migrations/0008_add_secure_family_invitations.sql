CREATE TABLE public.family_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  email text NOT NULL,
  role public.app_role NOT NULL CHECK (role IN ('parent', 'student')),
  parent_id uuid REFERENCES public.parents(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.students(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  accepted_by uuid,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((role = 'parent' AND parent_id IS NOT NULL AND student_id IS NULL) OR (role = 'student' AND student_id IS NOT NULL AND parent_id IS NULL)),
  CHECK (char_length(email) BETWEEN 3 AND 320),
  CHECK (token_hash ~ '^[0-9a-f]{64}$')
);
GRANT SELECT ON public.family_invitations TO authenticated;
GRANT ALL ON public.family_invitations TO service_role;
ALTER TABLE public.family_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Teachers read family invitations" ON public.family_invitations FOR SELECT TO authenticated USING (public.is_teacher());
CREATE INDEX family_invitations_parent_idx ON public.family_invitations (parent_id, created_at DESC);
CREATE INDEX family_invitations_student_idx ON public.family_invitations (student_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS parents_profile_unique ON public.parents (profile_id) WHERE profile_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS students_profile_unique ON public.students (profile_id) WHERE profile_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_family_invitation_secure(
  _token_hash text,
  _email text,
  _role public.app_role,
  _parent_id uuid DEFAULT NULL,
  _student_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _invitation_id uuid;
  _normalized_email text := lower(trim(_email));
BEGIN
  IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can invite family members'; END IF;
  IF _token_hash IS NULL OR _token_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid invitation token'; END IF;
  IF _normalized_email IS NULL OR char_length(_normalized_email) < 3 OR char_length(_normalized_email) > 320 OR position('@' IN _normalized_email) < 2 THEN RAISE EXCEPTION 'Enter a valid email address'; END IF;
  IF _role NOT IN ('parent', 'student') THEN RAISE EXCEPTION 'Invitations are only for parents or students'; END IF;
  IF (_role = 'parent' AND (_parent_id IS NULL OR _student_id IS NOT NULL)) OR (_role = 'student' AND (_student_id IS NULL OR _parent_id IS NOT NULL)) THEN RAISE EXCEPTION 'Choose the correct family record'; END IF;
  PERFORM pg_advisory_xact_lock(742919);
  IF _role = 'parent' THEN
    IF NOT EXISTS (SELECT 1 FROM public.parents WHERE id = _parent_id) THEN RAISE EXCEPTION 'Parent record not found'; END IF;
    UPDATE public.family_invitations SET revoked_at = now() WHERE parent_id = _parent_id AND accepted_at IS NULL AND revoked_at IS NULL;
    UPDATE public.parents SET email = _normalized_email WHERE id = _parent_id;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.students WHERE id = _student_id) THEN RAISE EXCEPTION 'Student record not found'; END IF;
    UPDATE public.family_invitations SET revoked_at = now() WHERE student_id = _student_id AND accepted_at IS NULL AND revoked_at IS NULL;
    UPDATE public.students SET email = _normalized_email WHERE id = _student_id;
  END IF;
  INSERT INTO public.family_invitations (token_hash, email, role, parent_id, student_id, invited_by)
  VALUES (_token_hash, _normalized_email, _role, _parent_id, _student_id, auth.uid())
  RETURNING id INTO _invitation_id;
  RETURN _invitation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_family_invitation_secure(_token_hash text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _invitation public.family_invitations%ROWTYPE;
  _recipient_name text;
  _status text;
BEGIN
  IF _token_hash IS NULL OR _token_hash !~ '^[0-9a-f]{64}$' THEN RETURN NULL; END IF;
  SELECT * INTO _invitation FROM public.family_invitations WHERE token_hash = _token_hash;
  IF _invitation.id IS NULL THEN RETURN NULL; END IF;
  SELECT CASE WHEN _invitation.role = 'parent' THEN p.full_name ELSE s.full_name END INTO _recipient_name
  FROM public.family_invitations i
  LEFT JOIN public.parents p ON p.id = i.parent_id
  LEFT JOIN public.students s ON s.id = i.student_id
  WHERE i.id = _invitation.id;
  _status := CASE
    WHEN _invitation.revoked_at IS NOT NULL THEN 'revoked'
    WHEN _invitation.accepted_at IS NOT NULL THEN 'accepted'
    WHEN _invitation.expires_at <= now() THEN 'expired'
    ELSE 'pending'
  END;
  RETURN jsonb_build_object('role', _invitation.role::text, 'email', _invitation.email, 'recipientName', _recipient_name, 'expiresAt', _invitation.expires_at, 'status', _status);
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_family_invitation_secure(_token_hash text)
RETURNS public.app_role
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _invitation public.family_invitations%ROWTYPE;
  _account_email text;
  _email_confirmed_at timestamptz;
  _user_id uuid := auth.uid();
BEGIN
  IF _user_id IS NULL THEN RAISE EXCEPTION 'Sign in to accept this invitation'; END IF;
  IF _token_hash IS NULL OR _token_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'Invalid invitation link'; END IF;
  PERFORM pg_advisory_xact_lock(742919);
  SELECT * INTO _invitation FROM public.family_invitations WHERE token_hash = _token_hash;
  IF _invitation.id IS NULL THEN RAISE EXCEPTION 'This invitation link is invalid'; END IF;
  IF _invitation.accepted_at IS NOT NULL THEN
    IF _invitation.accepted_by = _user_id THEN RETURN _invitation.role; END IF;
    RAISE EXCEPTION 'This invitation has already been used';
  END IF;
  IF _invitation.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'This invitation has been replaced by a newer link'; END IF;
  IF _invitation.expires_at <= now() THEN RAISE EXCEPTION 'This invitation has expired. Ask the teacher for a new link'; END IF;
  SELECT email, email_confirmed_at INTO _account_email, _email_confirmed_at FROM auth.users WHERE id = _user_id;
  IF _email_confirmed_at IS NULL THEN RAISE EXCEPTION 'Confirm your email before accepting this invitation'; END IF;
  IF lower(_account_email) <> lower(_invitation.email) THEN RAISE EXCEPTION 'This invitation belongs to a different email address'; END IF;
  IF public.is_teacher() THEN RAISE EXCEPTION 'The teacher account cannot accept a family invitation'; END IF;
  IF _invitation.role = 'parent' THEN
    IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'student') THEN RAISE EXCEPTION 'A student account cannot accept a parent invitation'; END IF;
    IF EXISTS (SELECT 1 FROM public.parents WHERE id = _invitation.parent_id AND profile_id IS NOT NULL AND profile_id <> _user_id) THEN RAISE EXCEPTION 'This parent record is already connected to another account'; END IF;
    IF EXISTS (SELECT 1 FROM public.parents WHERE profile_id = _user_id AND id <> _invitation.parent_id) THEN RAISE EXCEPTION 'This account is already connected to a different parent record'; END IF;
    UPDATE public.parents SET profile_id = _user_id, email = _invitation.email WHERE id = _invitation.parent_id;
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'parent') ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    IF EXISTS (SELECT 1 FROM public.parents WHERE profile_id = _user_id) THEN RAISE EXCEPTION 'A linked parent account cannot accept a student invitation'; END IF;
    IF EXISTS (SELECT 1 FROM public.students WHERE id = _invitation.student_id AND profile_id IS NOT NULL AND profile_id <> _user_id) THEN RAISE EXCEPTION 'This student record is already connected to another account'; END IF;
    IF EXISTS (SELECT 1 FROM public.students WHERE profile_id = _user_id AND id <> _invitation.student_id) THEN RAISE EXCEPTION 'This account is already connected to a different student record'; END IF;
    UPDATE public.students SET profile_id = _user_id, email = _invitation.email WHERE id = _invitation.student_id;
    DELETE FROM public.user_roles WHERE user_id = _user_id AND role = 'parent';
    INSERT INTO public.user_roles (user_id, role) VALUES (_user_id, 'student') ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  UPDATE public.family_invitations SET accepted_at = now(), accepted_by = _user_id WHERE id = _invitation.id;
  UPDATE public.family_invitations SET revoked_at = now()
  WHERE id <> _invitation.id AND accepted_at IS NULL AND revoked_at IS NULL
    AND ((_invitation.role = 'parent' AND parent_id = _invitation.parent_id) OR (_invitation.role = 'student' AND student_id = _invitation.student_id));
  RETURN _invitation.role;
END;
$$;

REVOKE ALL ON FUNCTION public.create_family_invitation_secure(text, text, public.app_role, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_family_invitation_secure(text, text, public.app_role, uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.get_family_invitation_secure(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_family_invitation_secure(text) TO anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.accept_family_invitation_secure(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_family_invitation_secure(text) TO authenticated, service_role;