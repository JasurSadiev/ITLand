-- Teacher-authored lesson material. No answer keys or lesson solutions are seeded here.
BEGIN;
CREATE TABLE public.python_beginner_teacher_guides (
 project_number integer PRIMARY KEY CHECK(project_number BETWEEN 1 AND 22),
 body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 200000),
 updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.python_beginner_teacher_guides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.python_beginner_teacher_guides FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.python_beginner_teacher_guides TO service_role;
CREATE FUNCTION public.get_python_beginner_guide(_project_number integer) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can view guides'; END IF;
 IF _project_number NOT BETWEEN 1 AND 22 THEN RAISE EXCEPTION 'Project not available'; END IF;
 RETURN (SELECT body FROM public.python_beginner_teacher_guides WHERE project_number=_project_number);
END $$;
CREATE FUNCTION public.save_python_beginner_guide(_project_number integer,_body text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can save guides'; END IF;
 IF _project_number NOT BETWEEN 1 AND 22 OR length(btrim(coalesce(_body,''))) NOT BETWEEN 1 AND 200000 THEN RAISE EXCEPTION 'Invalid guide'; END IF;
 INSERT INTO public.python_beginner_teacher_guides(project_number,body,updated_by) VALUES (_project_number,_body,auth.uid())
 ON CONFLICT(project_number) DO UPDATE SET body=excluded.body,updated_by=excluded.updated_by,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.get_python_beginner_guide(integer), public.save_python_beginner_guide(integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_python_beginner_guide(integer), public.save_python_beginner_guide(integer,text) TO authenticated;
COMMIT;
