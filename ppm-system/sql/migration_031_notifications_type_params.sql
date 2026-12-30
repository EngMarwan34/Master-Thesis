-- =====================================================================
-- ترقية ٣١: إشعارات منظّمة (type + params ثنائي اللغة).
-- عمود message العربي يبقى كاحتياطي. لا تُحذف بيانات — إضافة عمودين +
-- CREATE OR REPLACE لأربع دوال (سطور delete هي منطق الدوال كما كان).
-- (طُبّقت على الإنتاج عبر MCP)
-- =====================================================================
begin;

alter table notifications add column if not exists type text;
alter table notifications add column if not exists params jsonb;

create or replace function public.add_visit_technician(p_visit_id uuid, p_technician_id uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare v visits%rowtype; client_name text; client_name_en text;
begin
  select * into v from visits where id=p_visit_id for update;
  if v.id is null or not can_see_client(v.client_id) then raise exception 'Visit access denied'; end if;
  if not (my_role()='supervisor' or is_visit_technician(v.id)) then raise exception 'Visit team membership required'; end if;
  if v.status not in ('draft','rejected') then raise exception 'Visit is no longer editable'; end if;
  if v.visit_type <> 'preventive' then raise exception 'Additional technicians are only supported for preventive visits'; end if;
  if not exists (
    select 1 from profiles p join clients c on c.id = v.client_id
    where p.id = p_technician_id and p.role='technician' and p.active and p.branch = c.branch
  ) then raise exception 'Select an active technician from this branch'; end if;
  insert into visit_technicians(visit_id, technician_id) values (p_visit_id, p_technician_id) on conflict do nothing;
  select name_ar, name_en into client_name, client_name_en from clients where id = v.client_id;
  insert into notifications(profile_id, message, link, type, params)
    values (p_technician_id,
      'أُضفت لفريق زيارة ' || coalesce(client_name,''),
      '#/visit/' || p_visit_id,
      'added_to_team',
      jsonb_build_object('client_ar',coalesce(client_name,''),'client_en',coalesce(client_name_en,client_name,''),'visit_id',p_visit_id));
end $function$;

create or replace function public.admin_delete_asset(p_asset_id uuid, p_reason text)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare a assets%rowtype; actor_name text; actor_name_en text; r record; reason_en text;
begin
  if p_reason is null or btrim(p_reason) = '' then raise exception 'A reason is required to remove a device'; end if;
  select * into a from assets where id = p_asset_id for update;
  if a.id is null then raise exception 'Device not found'; end if;
  if not (is_staff() and can_see_client(a.client_id)) then raise exception 'Access denied'; end if;
  select full_name, coalesce(nullif(full_name_en,''), nullif(full_name_en_auto,''), full_name)
    into actor_name, actor_name_en from profiles where id = auth.uid();
  insert into removed_assets(asset_no, name_ar, client_id, category, reason, removed_by)
    values (a.asset_no, a.name_ar, a.client_id, a.category, p_reason, auth.uid());
  reason_en := case btrim(p_reason)
    when 'الجهاز غير موجود في الموقع' then 'Device not on site'
    when 'تم بيع الجهاز' then 'Device sold'
    when 'سبب آخر' then 'Other reason'
    else p_reason end;
  if my_role() = 'technician' then
    for r in
      select p.id from profiles p join clients c on c.id = a.client_id
      where p.role = 'supervisor' and p.branch = c.branch and p.active
    loop
      insert into notifications(profile_id, message, link, type, params) values (r.id,
        coalesce(actor_name,'فني') || ' حذف الجهاز "' || coalesce(a.name_ar,'') ||
        '" (' || coalesce(a.asset_no,'') || ') — السبب: ' || p_reason, null,
        'asset_deleted',
        jsonb_build_object(
          'actor_ar',coalesce(actor_name,'فني'),'actor_en',coalesce(actor_name_en,'Technician'),
          'asset_name_ar',coalesce(a.name_ar,''),'asset_name_en',coalesce(nullif(a.name_en,''),''),
          'asset_no',coalesce(a.asset_no,''),
          'reason_ar',p_reason,'reason_en',reason_en));
    end loop;
  end if;
  delete from assets where id = p_asset_id;
end $function$;

create or replace function public.admin_delete_visit(p_visit_id uuid)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare v visits%rowtype; client_name text; client_name_en text; r record;
begin
  select * into v from visits where id = p_visit_id for update;
  if v.id is null then raise exception 'Visit not found'; end if;
  if my_role() <> 'supervisor' or not can_see_client(v.client_id) then raise exception 'Supervisor access required'; end if;
  select name_ar, name_en into client_name, client_name_en from clients where id = v.client_id;
  for r in
    select distinct tech_id from (
      select v.technician_id as tech_id
      union select technician_id from visit_technicians where visit_id = v.id
    ) t where tech_id is not null
  loop
    insert into notifications(profile_id, message, link, type, params)
      values (r.tech_id,
        'أُلغى بدء زيارة ' || coalesce(client_name,'') || ' بواسطة المشرف', null,
        'visit_start_reset',
        jsonb_build_object('client_ar',coalesce(client_name,''),'client_en',coalesce(client_name_en,client_name,'')));
  end loop;
  delete from visits where id = p_visit_id;
end $function$;

create or replace function public.notify_visit_change()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare branch_val text; client_name text; client_name_en text; actor_name text; actor_name_en text; link text; msg text; r record; p jsonb;
begin
  select c.branch, c.name_ar, c.name_en into branch_val, client_name, client_name_en from clients c
    where c.id = coalesce(new.client_id, old.client_id);
  select full_name, coalesce(nullif(full_name_en,''), nullif(full_name_en_auto,''), full_name)
    into actor_name, actor_name_en from profiles where id = auth.uid();
  p := jsonb_build_object('client_ar',coalesce(client_name,''),'client_en',coalesce(client_name_en,client_name,''));
  if tg_op = 'INSERT' and new.visit_type = 'emergency' and new.technician_id is not null then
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
