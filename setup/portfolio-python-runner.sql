-- Optional source file. Source follows the same privacy rules as its project.
ALTER TABLE public.student_portfolio_projects ADD COLUMN python_source text
  CHECK (python_source IS NULL OR (length(btrim(python_source)) > 0 AND octet_length(python_source) <= 64000));

CREATE FUNCTION public.save_portfolio_project_v3(_id uuid, _name text, _image_url text, _code_url text, _description text, _live_url text, _is_public boolean, _project_type text, _python_source text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_id uuid;
BEGIN
  IF _python_source IS NOT NULL AND (length(btrim(_python_source))=0 OR char_length(_python_source)>20000 OR octet_length(_python_source)>64000) THEN RAISE EXCEPTION 'Python source is empty or too large'; END IF;
  v_id := public.save_portfolio_project_v2(_id,_name,_image_url,_code_url,_description,_live_url,_is_public,_project_type);
  UPDATE public.student_portfolio_projects SET python_source=_python_source WHERE id=v_id AND public.is_student_self(student_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not found'; END IF;
  RETURN v_id;
END $$;

CREATE FUNCTION public.list_student_hub_projects_v3()
RETURNS TABLE (id uuid, student_id uuid, name text, image_url text, code_url text, description text, live_url text, is_public boolean, created_at timestamptz, updated_at timestamptz, student_name text, project_type text, like_count bigint, view_count bigint, has_python boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
  SELECT h.*, (p.python_source IS NOT NULL) FROM public.list_student_hub_projects_v2() h
  JOIN public.student_portfolio_projects p ON p.id=h.id AND p.is_public;
$$;

CREATE FUNCTION public.get_portfolio_python_source(_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE v_source text; v_student uuid; v_public boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorized'; END IF;
  SELECT student_id,is_public,python_source INTO v_student,v_public,v_source FROM public.student_portfolio_projects WHERE id=_id;
  IF v_student IS NULL OR NOT (
    public.is_teacher() OR
    (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role='parent') AND public.is_parent_of_student(v_student)) OR
    (EXISTS (SELECT 1 FROM public.user_roles r JOIN public.students s ON s.profile_id=r.user_id WHERE r.user_id=auth.uid() AND r.role='student') AND (v_public OR public.is_student_self(v_student)))
  ) THEN RAISE EXCEPTION 'Project not available'; END IF;
  RETURN v_source;
END $$;
REVOKE ALL ON FUNCTION public.save_portfolio_project_v3(uuid,text,text,text,text,text,boolean,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.list_student_hub_projects_v3() FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.get_portfolio_python_source(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_portfolio_project_v3(uuid,text,text,text,text,text,boolean,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_student_hub_projects_v3() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_portfolio_python_source(uuid) TO authenticated;
