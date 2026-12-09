-- =====================================================================
-- ترقية ٣٦: الفني يرفع طلب صيانة بمسح باركود الجهاز ويبدأ كتابة التقرير.
--
-- الفني عند العميل يمسح ملصق الجهاز فيُنشأ له طلب صيانة (زيارة من نوع
-- "طارئة" موجّهة لهذا الجهاز) باسمه مباشرة كمسودة، ويكتب التقرير فوراً ثم
-- يرسله للاعتماد كأي زيارة. إن كانت له مسودة مفتوحة لنفس الجهاز تُستأنف
-- بدل إنشاء طلب مكرر.
--
-- لا يغيّر أي بيانات قائمة ولا الصلاحيات العامة: الدالة تتحقق أن الجهاز
-- فعّال وضمن فرع المستخدم، والتريغر يظل يمنع الفني من أي حالة غير المسودة.
-- =====================================================================
begin;

create or replace function public.technician_request_visit(p_asset_id uuid, p_note text default null)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare a assets%rowtype; vid uuid;
begin
  if my_role() not in ('technician','supervisor') then raise exception 'Staff access required'; end if;
  select * into a from assets where id = p_asset_id;
  if a.id is null or not a.active or not can_see_client(a.client_id) then
    raise exception 'Asset not found';
  end if;
  -- استأنف طلبك المفتوح لنفس الجهاز بدل إنشاء طلب مكرر
  select id into vid from visits
    where target_asset_id = p_asset_id and visit_type = 'emergency'
      and technician_id = auth.uid() and status in ('draft','rejected')
    order by created_at desc limit 1;
  if vid is not null then return vid; end if;
  insert into visits(client_id, technician_id, visit_type, target_asset_id, location_id, general_notes, status)
    values (a.client_id, auth.uid(), 'emergency', p_asset_id, a.location_id, nullif(trim(p_note),''), 'draft')
    returning id into vid;
  return vid;
end $function$;
revoke all on function public.technician_request_visit(uuid, text) from public;
grant execute on function public.technician_request_visit(uuid, text) to authenticated;

-- الإشعار: طلب أنشأه الفني بنفسه يصل المشرفين (لا الفني نفسه)، ويبقى
-- سلوك الطلب المسنَد من المشرف أو من العميل كما هو.
create or replace function public.notify_visit_change()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare branch_val text; client_name text; client_name_en text; actor_name text; actor_name_en text; link text; msg text; r record; p jsonb;
begin
  select c.branch, c.name_ar, c.name_en into branch_val, client_name, client_name_en from clients c
    where c.id = coalesce(new.client_id, old.client_id);
  select full_name, coalesce(nullif(full_name_en,''), nullif(full_name_en_auto,''), full_name)
    into actor_name, actor_name_en from profiles where id = auth.uid();
  p := jsonb_build_object('client_ar',coalesce(client_name,''),'client_en',coalesce(client_name_en,client_name,''));

  if tg_op = 'INSERT' and new.visit_type = 'emergency' and new.technician_id is not null
     and new.technician_id is not distinct from auth.uid() then
    -- طلب رفعه الفني بنفسه من مسح الباركود: أخبر مشرفي الفرع
    for r in select id from profiles where role = 'supervisor' and branch = branch_val and active and id <> auth.uid() loop
      insert into notifications(profile_id, message, link, type, params)
        values (r.id, coalesce(actor_name,'فني') || ' رفع طلب صيانة: ' || coalesce(client_name,''), '#/visit/' || new.id,
          'emergency_by_tech', p || jsonb_build_object('visit_id',new.id,'actor_ar',coalesce(actor_name,'فني'),'actor_en',coalesce(actor_name_en,'Technician')));
    end loop;
  elsif tg_op = 'INSERT' and new.visit_type = 'emergency' and new.technician_id is not null then
    insert into notifications(profile_id, message, link, type, params)
      values (new.technician_id, 'طلب صيانة طارئة جديد: ' || coalesce(client_name,''), '#/visit/' || new.id,
        'emergency_new', p || jsonb_build_object('visit_id',new.id));
  elsif tg_op = 'INSERT' and new.visit_type = 'emergency' and new.technician_id is null then
    for r in select id from profiles where role = 'supervisor' and branch = branch_val and active loop
      insert into notifications(profile_id, message, link, type, params)
        values (r.id, 'طلب صيانة طارئة من العميل: ' || coalesce(client_name,'') || ' — يحتاج تكليف فني', '#/visit/' || new.id,
          'emergency_from_client', p || jsonb_build_object('visit_id',new.id));
    end loop;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    if new.status = 'submitted' then
      link := '#/review/' || new.id;
      msg := coalesce(actor_name,'فني') || ' أرسل زيارة ' || coalesce(client_name,'') || ' للاعتماد';
      for r in select id from profiles where role = 'supervisor' and branch = branch_val and active loop
        insert into notifications(profile_id, message, link, type, params) values (r.id, msg, link,
          'visit_submitted', p || jsonb_build_object('actor_ar',coalesce(actor_name,'فني'),'actor_en',coalesce(actor_name_en,'Technician'),'visit_id',new.id));
      end loop;
    elsif new.status = 'approved' then
      link := '#/report/' || new.id;
      msg := 'اعتُمدت زيارة ' || coalesce(client_name,'');
      for r in
        select distinct tech_id from (
          select new.technician_id as tech_id
          union select technician_id from visit_technicians where visit_id = new.id
        ) t where tech_id is not null
      loop
        insert into notifications(profile_id, message, link, type, params) values (r.tech_id, msg, link,
          'visit_approved', p || jsonb_build_object('visit_id',new.id));
      end loop;
    elsif new.status = 'rejected' then
      link := '#/visit/' || new.id;
      msg := 'أُعيدت زيارة ' || coalesce(client_name,'') || ' للتعديل'
        || case when new.reject_reason is not null then ': ' || new.reject_reason else '' end;
      for r in
        select distinct tech_id from (
          select new.technician_id as tech_id
          union select technician_id from visit_technicians where visit_id = new.id
        ) t where tech_id is not null
      loop
        insert into notifications(profile_id, message, link, type, params) values (r.tech_id, msg, link,
          'visit_returned', p || jsonb_build_object('visit_id',new.id,'reason',coalesce(new.reject_reason,'')));
      end loop;
    end if;
  end if;
  return new;
end $function$;

commit;
