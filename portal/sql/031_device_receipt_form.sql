-- 031: نموذج «استلام جهاز» (RC-0001): نفس الورقة تُحدَّث عند التسليم، وأي موظف لديه قسم النماذج يستطيع تسجيل التسليم
create or replace function public.form_issue(p_type text, p_data jsonb, p_title text default null, p_date date default null)
returns form_docs language plpgsql security definer set search_path to 'public' as $$
declare n int; prefix text; r public.form_docs; nm text;
begin
  if not public.has_module('forms') then raise exception 'not allowed'; end if;
  if p_type not in ('meals','purchase','receipt') then raise exception 'bad form type'; end if;
  insert into public.form_counters(form_type,last_no) values (p_type,1)
    on conflict (form_type) do update set last_no = public.form_counters.last_no + 1 returning last_no into n;
  prefix := case p_type when 'meals' then 'ML' when 'receipt' then 'RC' else 'PR' end;
  select full_name into nm from public.profiles where id=auth.uid();
  insert into public.form_docs(form_type,serial,doc_no,data,title,doc_date,branch,created_by,created_by_name,updated_by)
  values (p_type,n,prefix||'-'||lpad(n::text,4,'0'),p_data,p_title,p_date,public.my_branch(),auth.uid(),nm,auth.uid()) returning * into r;
  return r;
end $$;

create or replace function public.form_update(p_id uuid, p_data jsonb, p_title text default null, p_date date default null)
returns form_docs language plpgsql security definer set search_path to 'public' as $$
declare r public.form_docs;
begin
  if not public.has_module('forms') then raise exception 'not allowed'; end if;
  update public.form_docs set data=p_data, title=p_title, doc_date=p_date, updated_by=auth.uid(), updated_at=now()
   where id=p_id and (created_by=auth.uid() or public.is_owner() or form_type='receipt') returning * into r;
  if r.id is null then raise exception 'not allowed or not found'; end if;
  return r;
end $$;

alter table public.form_docs drop constraint form_docs_form_type_check;
alter table public.form_docs add constraint form_docs_form_type_check check (form_type = any (array['meals','purchase','receipt']));
