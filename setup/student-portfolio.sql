-- Student portfolios: run as a migration before deploying the portfolio UI.
-- No project links are fetched by the server and no existing records are modified.
CREATE TABLE public.student_portfolio_projects (
  id uuid PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 160),
  image_url text NOT NULL CHECK (char_length(image_url) <= 2048 AND image_url ~* '^https?://[^[:space:]]+$'),
  code_url text NOT NULL CHECK (char_length(code_url) <= 2048 AND code_url ~* '^https?://[^[:space:]]+$'),
  description text NOT NULL CHECK (char_length(btrim(description)) BETWEEN 1 AND 5000),
  live_url text CHECK (live_url IS NULL OR (char_length(live_url) <= 2048 AND live_url ~* '^https?://[^[:space:]]+$')),
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX student_portfolio_projects_student_idx ON public.student_portfolio_projects(student_id, created_at DESC);
ALTER TABLE public.student_portfolio_projects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_portfolio_projects FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.student_portfolio_projects TO authenticated;
CREATE POLICY "Portfolio readers" ON public.student_portfolio_projects FOR SELECT TO authenticated
  USING (public.is_teacher()
    OR (public.is_student_self(student_id) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'student'))
    OR (public.is_parent_of_student(student_id) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'parent')));

CREATE FUNCTION public.list_portfolio_projects() RETURNS SETOF public.student_portfolio_projects
  LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT * FROM public.student_portfolio_projects ORDER BY created_at DESC, id;
$$;

CREATE FUNCTION public.save_portfolio_project(_id uuid, _name text, _image_url text, _code_url text, _description text, _live_url text, _is_public boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_student uuid; v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'student') THEN
    RAISE EXCEPTION 'Only a student can manage their portfolio';
  END IF;
  SELECT id INTO v_student FROM public.students WHERE profile_id = auth.uid();
  IF v_student IS NULL OR _id IS NULL THEN RAISE EXCEPTION 'Student profile not found'; END IF;
  IF _is_public IS NULL THEN RAISE EXCEPTION 'Choose project visibility'; END IF;
  INSERT INTO public.student_portfolio_projects(id, student_id, name, image_url, code_url, description, live_url, is_public)
  VALUES (_id, v_student, btrim(_name), btrim(_image_url), btrim(_code_url), btrim(_description), nullif(btrim(_live_url), ''), _is_public)
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, image_url = EXCLUDED.image_url,
    code_url = EXCLUDED.code_url, description = EXCLUDED.description, live_url = EXCLUDED.live_url, is_public = EXCLUDED.is_public, updated_at = now()
  WHERE student_portfolio_projects.student_id = v_student
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Project not found'; END IF;
  RETURN v_id;
END $$;

-- Share only explicitly public projects, and only the author name, with signed-in students.
-- The definer can see other student profiles, so it must enforce the role and visibility here.
CREATE FUNCTION public.list_student_hub_projects()
RETURNS TABLE (id uuid, student_id uuid, name text, image_url text, code_url text, description text, live_url text, is_public boolean, created_at timestamptz, updated_at timestamptz, student_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'student') THEN
    RAISE EXCEPTION 'Only students can view the student hub';
  END IF;
  RETURN QUERY SELECT p.id, p.student_id, p.name, p.image_url, p.code_url, p.description, p.live_url, p.is_public, p.created_at, p.updated_at, s.full_name
  FROM public.student_portfolio_projects p JOIN public.students s ON s.id = p.student_id
  WHERE p.is_public = true ORDER BY p.created_at DESC, p.id;
END $$;

CREATE FUNCTION public.delete_portfolio_project(_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'student') THEN
    RAISE EXCEPTION 'Only a student can manage their portfolio';
  END IF;
  DELETE FROM public.student_portfolio_projects WHERE id = _id AND public.is_student_self(student_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.list_portfolio_projects() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_portfolio_project(uuid,text,text,text,text,text,boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_student_hub_projects() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_portfolio_project(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_portfolio_projects() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_portfolio_project(uuid,text,text,text,text,text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_student_hub_projects() TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_portfolio_project(uuid) TO authenticated;
