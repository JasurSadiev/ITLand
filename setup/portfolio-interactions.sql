-- Hub reactions: all data access is via authenticated, role-checked RPCs.
CREATE TABLE public.portfolio_project_likes (
  project_id uuid NOT NULL REFERENCES public.student_portfolio_projects(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, student_id)
);
CREATE TABLE public.portfolio_project_comments (
  id uuid PRIMARY KEY,
  project_id uuid NOT NULL REFERENCES public.student_portfolio_projects(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX portfolio_project_comments_project_idx ON public.portfolio_project_comments(project_id, created_at, id);
ALTER TABLE public.portfolio_project_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.portfolio_project_comments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portfolio_project_likes, public.portfolio_project_comments FROM PUBLIC, anon, authenticated;

-- Teachers may moderate previously shared projects even if they are now private.
-- A student must have a linked student profile and may only read a public project.
CREATE FUNCTION public.get_portfolio_interactions(_project_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_student uuid; v_owner uuid; v_public boolean; v_teacher boolean; v_likes bigint; v_liked boolean; v_comments jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;
  v_teacher := public.is_teacher();
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='student') THEN
    SELECT id INTO v_student FROM public.students WHERE profile_id=auth.uid() LIMIT 1;
  END IF;
  SELECT student_id, is_public INTO v_owner, v_public FROM public.student_portfolio_projects WHERE id=_project_id;
  IF v_owner IS NULL OR NOT (v_teacher OR (v_student IS NOT NULL AND v_public)) THEN RAISE EXCEPTION 'Project not available'; END IF;
  SELECT count(*), COALESCE(bool_or(student_id=v_student), false) INTO v_likes, v_liked FROM public.portfolio_project_likes WHERE project_id=_project_id;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id',c.id,'body',c.body,'authorName',s.full_name,
    'canDelete', (v_teacher OR (v_student IS NOT NULL AND (c.student_id=v_student OR v_owner=v_student)))) ORDER BY c.created_at, c.id), '[]'::jsonb)
    INTO v_comments FROM public.portfolio_project_comments c JOIN public.students s ON s.id=c.student_id WHERE c.project_id=_project_id;
  RETURN jsonb_build_object('likeCount',v_likes,'liked',v_liked,'comments',v_comments);
END $$;

CREATE FUNCTION public.set_portfolio_like(_project_id uuid, _liked boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_student uuid;
BEGIN
  IF auth.uid() IS NULL OR _liked IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='student') THEN RAISE EXCEPTION 'Only students can like projects'; END IF;
  SELECT id INTO v_student FROM public.students WHERE profile_id=auth.uid() LIMIT 1;
  IF v_student IS NULL THEN RAISE EXCEPTION 'Student profile not found'; END IF;
  PERFORM 1 FROM public.student_portfolio_projects WHERE id=_project_id AND is_public FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not available'; END IF;
  IF _liked THEN INSERT INTO public.portfolio_project_likes(project_id,student_id) VALUES (_project_id,v_student) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM public.portfolio_project_likes WHERE project_id=_project_id AND student_id=v_student; END IF;
END $$;

CREATE FUNCTION public.post_portfolio_comment(_id uuid, _project_id uuid, _body text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_student uuid; v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='student') THEN RAISE EXCEPTION 'Only students can comment'; END IF;
  SELECT id INTO v_student FROM public.students WHERE profile_id=auth.uid() LIMIT 1;
  IF v_student IS NULL OR _id IS NULL THEN RAISE EXCEPTION 'Student profile not found'; END IF;
  IF _body IS NULL OR char_length(btrim(_body)) NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Comment must be between 1 and 1000 characters'; END IF;
  PERFORM 1 FROM public.student_portfolio_projects WHERE id=_project_id AND is_public FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not available'; END IF;
  INSERT INTO public.portfolio_project_comments(id,project_id,student_id,body) VALUES (_id,_project_id,v_student,btrim(_body)) ON CONFLICT (id) DO NOTHING;
  SELECT id INTO v_id FROM public.portfolio_project_comments WHERE id=_id AND project_id=_project_id AND student_id=v_student AND body=btrim(_body);
  IF v_id IS NULL THEN RAISE EXCEPTION 'Comment could not be saved'; END IF;
  RETURN v_id;
END $$;

CREATE FUNCTION public.delete_portfolio_comment(_project_id uuid, _id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_student uuid; v_owner uuid; v_public boolean; v_teacher boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;
  v_teacher := public.is_teacher();
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='student') THEN
    SELECT id INTO v_student FROM public.students WHERE profile_id=auth.uid() LIMIT 1;
  END IF;
  SELECT student_id, is_public INTO v_owner, v_public FROM public.student_portfolio_projects WHERE id=_project_id FOR SHARE;
  IF v_owner IS NULL OR NOT (v_teacher OR (v_student IS NOT NULL AND v_public)) THEN RAISE EXCEPTION 'Comment not available'; END IF;
  DELETE FROM public.portfolio_project_comments WHERE id=_id AND project_id=_project_id AND (v_teacher OR student_id=v_student OR v_owner=v_student);
  IF NOT FOUND THEN RAISE EXCEPTION 'Comment not available'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.get_portfolio_interactions(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_portfolio_like(uuid,boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.post_portfolio_comment(uuid,uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_portfolio_comment(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_portfolio_interactions(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_portfolio_like(uuid,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.post_portfolio_comment(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_portfolio_comment(uuid,uuid) TO authenticated;
