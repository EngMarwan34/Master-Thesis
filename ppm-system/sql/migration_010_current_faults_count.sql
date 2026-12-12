-- عدّاد خفيف للأعطال المفتوحة (لوحة المتابعة تعرض الرقم فقط؛ التفاصيل في صفحة «الأعطال المفتوحة»)
create or replace function public.current_faults_count() returns int language sql stable security invoker set search_path=public as $$ select jsonb_array_length(public.current_faults()) $$;
revoke execute on function public.current_faults_count() from public, anon; grant execute on function public.current_faults_count() to authenticated;
