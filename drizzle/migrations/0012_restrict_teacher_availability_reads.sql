ALTER POLICY "Users read availability exceptions" ON public.teacher_availability_exceptions TO authenticated USING (public.is_teacher());
ALTER POLICY "Users read working hours" ON public.teacher_working_hours TO authenticated USING (public.is_teacher());
ALTER POLICY "Users read blocked periods" ON public.teacher_blocked_periods TO authenticated USING (public.is_teacher());