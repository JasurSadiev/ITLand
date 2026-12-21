-- Private teacher-authored assessment guides. No answers or solutions are seeded here.
BEGIN;
CREATE TABLE public.python_beginner_test_teacher_guides (
 test_number integer PRIMARY KEY CHECK (test_number BETWEEN 1 AND 4),
 body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 200000),
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.python_beginner_test_teacher_guides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.python_beginner_test_teacher_guides FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.python_beginner_test_teacher_guides TO service_role;

CREATE FUNCTION public.get_python_beginner_test_guide(_test_number integer) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can view test guides'; END IF;
 IF _test_number IS NULL OR _test_number NOT BETWEEN 1 AND 4 THEN RAISE EXCEPTION 'Test not available'; END IF;
 RETURN (SELECT body FROM public.python_beginner_test_teacher_guides WHERE test_number=_test_number);
END $$;
CREATE FUNCTION public.save_python_beginner_test_guide(_test_number integer,_body text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT COALESCE(public.is_teacher(),false) THEN RAISE EXCEPTION 'Only a teacher can save test guides'; END IF;
 IF _test_number IS NULL OR _test_number NOT BETWEEN 1 AND 4 OR length(btrim(coalesce(_body,''))) NOT BETWEEN 1 AND 200000 THEN RAISE EXCEPTION 'Invalid test guide'; END IF;
 INSERT INTO public.python_beginner_test_teacher_guides(test_number,body,updated_by) VALUES (_test_number,_body,auth.uid())
 ON CONFLICT(test_number) DO UPDATE SET body=excluded.body,updated_by=excluded.updated_by,updated_at=now();
END $$;
REVOKE ALL ON FUNCTION public.get_python_beginner_test_guide(integer),public.save_python_beginner_test_guide(integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_python_beginner_test_guide(integer),public.save_python_beginner_test_guide(integer,text) TO authenticated;
COMMIT;
