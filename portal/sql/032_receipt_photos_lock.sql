-- 032: إيصال استلام الأجهزة الإلكتروني: صور + توقيع + قفل بعد التوقيع + رمز تسليم + رابط عرض خاص
-- المخزن الخاص للصور (لا حذف ولا تعديل من التطبيق: الأدلة ثابتة)
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('receipt-photos','receipt-photos',false,6291456,array['image/jpeg'])
on conflict (id) do nothing;
drop policy if exists receipt_photos_insert on storage.objects;
create policy receipt_photos_insert on storage.objects for insert with check (bucket_id='receipt-photos' and has_module('forms'));
drop policy if exists receipt_photos_select on storage.objects;
create policy receipt_photos_select on storage.objects for select using (bucket_id='receipt-photos' and has_module('forms'));

create or replace function public.form_issue(p_type text, p_data jsonb, p_title text default null, p_date date default null)
returns form_docs language plpgsql security definer set search_path to 'public' as $$
declare n int; prefix text; r public.form_docs; nm text; dv jsonb; ph int; v_at timestamptz;
begin
  if not public.has_module('forms') then raise exception 'not allowed'; end if;
  if p_type not in ('meals','purchase','receipt') then raise exception 'bad form type'; end if;
  if p_type='receipt' then
    if coalesce(p_data->>'cname','')='' then raise exception 'أدخل اسم العميل'; end if;
    if coalesce(p_data->>'cphone','')='' then raise exception 'أدخل رقم جوال العميل'; end if;
    if coalesce(p_data->>'sig','')='' then raise exception 'يلزم توقيع العميل'; end if;
    if jsonb_typeof(p_data->'devs')<>'array' or jsonb_array_length(p_data->'devs')<1 then raise exception 'أضف جهازاً واحداً على الأقل'; end if;
    for dv in select * from jsonb_array_elements(p_data->'devs') loop
      if coalesce(dv->>'type','')='' then raise exception 'أدخل نوع كل جهاز'; end if;
      ph := coalesce(jsonb_array_length(dv->'photos'),0);
      if ph<2 or ph>8 then raise exception 'كل جهاز يحتاج من 2 إلى 8 صور'; end if;
    end loop;
    v_at := now();
    p_data := (p_data - 'delivery' - 'code' - 'token' - 'hash' - 'signed_at' - 'delivered_at') || jsonb_build_object('signed_at',v_at);
    p_data := p_data || jsonb_build_object('hash',encode(sha256(convert_to(p_data::text,'utf8')),'hex'),
      'code',lpad(floor(random()*10000)::int::text,4,'0'),
      'token',replace(gen_random_uuid()::text,'-','')||substr(replace(gen_random_uuid()::text,'-',''),1,8));
  end if;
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
declare r public.form_docs; o public.form_docs; dl jsonb;
begin
  if not public.has_module('forms') then raise exception 'not allowed'; end if;
  select * into o from public.form_docs where id=p_id;
  if o.id is null then raise exception 'not allowed or not found'; end if;
  if o.form_type='receipt' then
    -- الإيصال مقفل بعد التوقيع: المسموح فقط تسجيل التسليم مرة واحدة
    if o.data ? 'delivered_at' then raise exception 'سُلّم الجهاز مسبقاً ولا يمكن تعديل الإيصال'; end if;
    dl := p_data->'delivery';
    if dl is null or coalesce(dl->>'name','')='' then raise exception 'أدخل اسم المستلم'; end if;
    if coalesce(dl->>'sig','')='' then raise exception 'يلزم توقيع المستلم'; end if;
    if coalesce(jsonb_array_length(dl->'photos'),0) not between 2 and 8 then raise exception 'صور التسليم من 2 إلى 8'; end if;
    if dl->>'mode'='code' then
      if coalesce(dl->>'code','')<>o.data->>'code' then raise exception 'رمز التسليم غير صحيح'; end if;
    elsif dl->>'mode'='override' then
      if coalesce(dl->>'id','')='' or coalesce(dl->>'note','')='' then raise exception 'عند فقد الرمز يلزم رقم الهوية وسبب الاستثناء'; end if;
    else raise exception 'اختر طريقة التحقق عند التسليم'; end if;
    dl := (dl - 'code') || jsonb_build_object('at',now());
    update public.form_docs set data = o.data || jsonb_build_object('delivery',dl,'delivered_at',now()), updated_by=auth.uid(), updated_at=now()
      where id=p_id returning * into r;
    return r;
  end if;
  update public.form_docs set data=p_data, title=p_title, doc_date=p_date, updated_by=auth.uid(), updated_at=now()
   where id=p_id and (created_by=auth.uid() or public.is_owner()) returning * into r;
  if r.id is null then raise exception 'not allowed or not found'; end if;
  return r;
end $$;

-- حارس ثابت: لا حذف للإيصالات، ولا تعديل لجزء الاستلام حتى عبر الـ API المباشر
create or replace function public.receipt_guard() returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('app.allow_receipt_edit',true),'')='1' then return coalesce(new,old); end if;
  if tg_op='DELETE' then
    if old.form_type='receipt' then raise exception 'لا يجوز حذف إيصال استلام'; end if;
    return old;
  end if;
  if old.form_type='receipt' then
    if new.form_type<>'receipt' or (new.data - 'delivery' - 'delivered_at') is distinct from (old.data - 'delivery' - 'delivered_at') then
      raise exception 'إيصال الاستلام مقفل ولا يمكن تعديله'; end if;
    if old.data ? 'delivered_at' and new.data is distinct from old.data then raise exception 'سُلّم الجهاز ولا يمكن تعديل الإيصال'; end if;
  end if;
  return new;
end $$;
drop trigger if exists receipt_guard on public.form_docs;
create trigger receipt_guard before update or delete on public.form_docs for each row execute function public.receipt_guard();
