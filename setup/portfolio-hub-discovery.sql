-- Categories and privacy-preserving, one-per-student view counts for Hub discovery.
ALTER TABLE public.student_portfolio_projects ADD COLUMN project_type text NOT NULL DEFAULT 'other'
  CHECK (project_type IN ('website', 'game', 'app', 'other'));
CREATE TABLE public.portfolio_project_views (
  project_id uuid NOT NULL REFERENCES public.student_portfolio_projects(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, student_id)
);
ALTER TABLE public.portfolio_project_views ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portfolio_project_views FROM PUBLIC, anon, authenticated;

-- Keep the existing save and list functions for compatibility during rollout.
CREATE FUNCTION public.save_portfolio_project_v2(_id uuid, _name text, _image_url text, _code_url text, _description text, _live_url text, _is_public boolean, _project_type text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  IF _project_type IS NULL OR _project_type NOT IN ('website','game','app','other') THEN RAISE EXCEPTION 'Invalid project type'; END IF;
  v_id := public.save_portfolio_project(_id,_name,_image_url,_code_url,_description,_live_url,_is_public);
  UPDATE public.student_portfolio_projects SET project_type=_project_type WHERE id=v_id AND public.is_student_self(student_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not found'; END IF;
  RETURN v_id;
END $$;

CREATE FUNCTION public.list_student_hub_projects_v2()
RETURNS TABLE (id uuid, student_id uuid, name text, image_url text, code_url text, description text, live_url text, is_public boolean, created_at timestamptz, updated_at timestamptz, student_name text, project_type text, like_count bigint, view_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles r JOIN public.students s ON s.profile_id=r.user_id WHERE r.user_id=auth.uid() AND r.role='student') THEN
    RAISE EXCEPTION 'Only students can view the student hub';
  END IF;
  RETURN QUERY SELECT p.id, p.student_id, p.name, p.image_url, p.code_url, p.description, p.live_url, p.is_public, p.created_at, p.updated_at, s.full_name, p.project_type,
    (SELECT count(*) FROM public.portfolio_project_likes l WHERE l.project_id=p.id),
    (SELECT count(*) FROM public.portfolio_project_views v WHERE v.project_id=p.id)
  FROM public.student_portfolio_projects p JOIN public.students s ON s.id=p.student_id
  WHERE p.is_public ORDER BY p.created_at DESC, p.id;
END $$;

-- True means this call counted a new unique viewer; repeated views are idempotent.
CREATE FUNCTION public.record_portfolio_project_view(_project_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_student uuid; v_inserted integer;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='student') THEN RAISE EXCEPTION 'Only students can view projects'; END IF;
  SELECT id INTO v_student FROM public.students WHERE profile_id=auth.uid() LIMIT 1;
  IF v_student IS NULL THEN RAISE EXCEPTION 'Student profile not found'; END IF;
  PERFORM 1 FROM public.student_portfolio_projects WHERE id=_project_id AND is_public FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not available'; END IF;
  INSERT INTO public.portfolio_project_views(project_id,student_id) VALUES (_project_id,v_student) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted = 1;
END $$;
REVOKE ALL ON FUNCTION public.save_portfolio_project_v2(uuid,text,text,text,text,text,boolean,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_student_hub_projects_v2() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_portfolio_project_view(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_portfolio_project_v2(uuid,text,text,text,text,text,boolean,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_student_hub_projects_v2() TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_portfolio_project_view(uuid) TO authenticated;
