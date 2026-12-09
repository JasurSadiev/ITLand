CREATE OR REPLACE FUNCTION public.save_family_secure(_parent_id uuid, _full_name text, _email text, _phone text, _child_ids uuid[]) RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
 IF NOT public.is_teacher() THEN RAISE EXCEPTION 'Only the teacher can manage families'; END IF;
 IF length(trim(_full_name)) = 0 THEN RAISE EXCEPTION 'Enter the parent full name'; END IF;
 IF _parent_id IS NULL THEN
  INSERT INTO public.parents(full_name,email,phone) VALUES(trim(_full_name),nullif(trim(_email),''),nullif(trim(_phone),'')) RETURNING id INTO v_id;
 ELSE
  UPDATE public.parents SET full_name=trim(_full_name), email=nullif(trim(_email),''), phone=nullif(trim(_phone),'') WHERE id=_parent_id RETURNING id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Parent not found'; END IF;
 END IF;
 DELETE FROM public.parent_student_relationships WHERE parent_id=v_id;
 INSERT INTO public.parent_student_relationships(parent_id,student_id) SELECT v_id, child_id FROM (SELECT DISTINCT unnest(_child_ids) AS child_id) children;
 RETURN v_id;
END; $$;
REVOKE ALL ON FUNCTION public.save_family_secure(uuid,text,text,text,uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_family_secure(uuid,text,text,text,uuid[]) TO authenticated,service_role;