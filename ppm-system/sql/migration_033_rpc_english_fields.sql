-- migration_033_rpc_english_fields.sql
-- تضمين الحقول الإنجليزية (name_en / full_name_en / location_text_en) في دوال RPC
-- المستخدمة للعرض: my_open_visits, current_faults, visit_team — دون أي تغيير على
-- المنطق أو البيانات العربية. العرض يختار اللغة في الواجهة عبر دوال localized.
begin;

-- مهامي المفتوحة (الفني): اسم العميل/الجهاز/المطبخ بالإنجليزية أيضاً
create or replace function public.my_open_visits()
 returns jsonb language sql stable set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(to_jsonb(v)||jsonb_build_object(
    'clients',jsonb_build_object('name_ar',c.name_ar,'name_en',c.name_en),
    'target_asset',jsonb_build_object('name_ar',a.name_ar,'name_en',a.name_en,'asset_no',a.asset_no),
    'location',case when l.id is null then null else jsonb_build_object('name',l.name,'name_en',l.name_en) end
    ) order by v.created_at desc),'[]'::jsonb)
  from visits v join clients c on c.id=v.client_id left join assets a on a.id=v.target_asset_id
    left join locations l on l.id=v.location_id
  where is_visit_technician(v.id) and v.status in ('draft','rejected');
$function$;

-- الأعطال المفتوحة (لوحة المشرف): اسم العميل/الجهاز بالإنجليزية أيضاً
create or replace function current_faults() returns jsonb
language sql stable security invoker set search_path = public as $$
  with latest as (
    select distinct on (i.asset_id) i.*, v.client_id, v.visit_date, v.status, v.created_at as visit_created
    from visit_items i join visits v on v.id = i.visit_id join assets a on a.id = i.asset_id
    where v.status in ('submitted','approved') and a.active and i.condition <> 'غير متاح للفحص'
    order by i.asset_id,v.visit_date desc,v.created_at desc,i.created_at desc,i.id desc
  ) select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'condition',i.condition,'parts_needed_text',i.parts_needed_text,
    'assets',jsonb_build_object('id',a.id,'name_ar',a.name_ar,'name_en',a.name_en,'asset_no',a.asset_no),
    'visits',jsonb_build_object('id',i.visit_id,'visit_date',i.visit_date,'status',i.status,
      'clients',jsonb_build_object('name_ar',c.name_ar,'name_en',c.name_en))) order by i.visit_date desc),'[]'::jsonb)
  from latest i join assets a on a.id = i.asset_id join clients c on c.id = i.client_id
  where is_staff() and i.condition in ('يحتاج قطع غيار','يحتاج صيانة','متوقف عن العمل')
    and not exists (select 1 from fault_resolutions r where r.visit_item_id = i.id);
$$;
revoke all on function current_faults() from public;
grant execute on function current_faults() to authenticated;

-- فريق الزيارة: الاسم الإنجليزي (المُدخل + علامة التلقائي) لشارات الفريق والتقرير
create or replace function visit_team(p_visit_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare v visits%rowtype; result jsonb;
begin
  select * into v from visits where id=p_visit_id;
  if v.id is null or not ((is_staff() and can_see_client(v.client_id)) or
    (my_role()='client' and v.client_id=my_client() and v.status='approved')) then raise exception 'Visit access denied'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('technician_id',p.id,'full_name',p.full_name,
      'full_name_en',p.full_name_en,'full_name_en_auto',p.full_name_en_auto) order by p.full_name),'[]'::jsonb)
    into result from profiles p where p.id=v.technician_id or exists (
      select 1 from visit_technicians t where t.visit_id=v.id and t.technician_id=p.id);
  return result;
end $$;

commit;
