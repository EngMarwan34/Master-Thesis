-- =====================================================================
-- ترقية ٢٧: تقسيم العميل الواحد إلى "مطابخ" (مواقع فرعية) منفصلة.
--
-- جدول locations كان موجوداً في المخطط الأساسي (schema.sql) ومربوطاً
-- بـ assets.location_id لكنه لم يُستخدم أبداً من الواجهة — نعيد
-- استخدامه كمفهوم "المطبخ": كل عميل قد يملك أكثر من مطبخ، والفني يدخل
-- صفحة العميل ثم يختار مطبخاً معيناً ثم يبدأ زيارة صيانة وقائية خاصة
-- بأجهزة ذلك المطبخ فقط.
--
-- location_id فارغ (NULL) في كل مكان يعني "العميل كله" — فلا يتأثر أي
-- عميل أو زيارة حالية بهذه الترقية إطلاقاً.
-- =====================================================================
begin;

alter table locations add constraint locations_client_name_unique unique (client_id, name);

alter table contracts add column location_id uuid references locations(id);
alter table visits add column location_id uuid references locations(id);

-- تتحقق الآن أيضاً أن موقع الزيارة (إن وُجد) يخص نفس عميل الزيارة،
-- بنفس أسلوب التحقق من target_asset_id و contract_id أدناه.
create or replace function public.guard_visit_workflow()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare actor text := my_role();
begin
  if auth.uid() is null then return new; end if;
  if not can_see_client(new.client_id) then raise exception 'Visit access denied'; end if;
  if not is_staff() then
    if actor = 'client' and tg_op = 'INSERT' and new.visit_type = 'emergency' and new.status = 'draft'
       and new.technician_id is null and new.approved_by is null and new.approved_at is null
       and new.report_no is null and new.crm_ticket_no is null and new.quote_url is null then
      return new;
    end if;
    raise exception 'Visit access denied';
  end if;
  if actor = 'technician' then
    if tg_op = 'INSERT' and new.technician_id is distinct from auth.uid() then raise exception 'Visit ownership required'; end if;
    if tg_op = 'UPDATE' and not is_visit_technician(old.id) then raise exception 'Visit team membership required'; end if;
    if tg_op = 'INSERT' then
      if new.status <> 'draft' or new.approved_by is not null or new.approved_at is not null
        or new.report_no is not null or new.crm_ticket_no is not null or new.quote_url is not null then
        raise exception 'Technician must create a draft visit';
      end if;
    else
      if old.status not in ('draft','rejected') or new.status not in ('draft','submitted') then
        raise exception 'Only supervisors can approve or reject visits';
      end if;
      if (to_jsonb(new) - array['status','check_out','recommendations','reject_reason'])
        is distinct from (to_jsonb(old) - array['status','check_out','recommendations','reject_reason']) then
        raise exception 'Technician cannot change assignment, CRM or approval fields';
      end if;
    end if;
  end if;
  if new.technician_id is not null and (tg_op='INSERT' or old.technician_id is distinct from new.technician_id or old.client_id is distinct from new.client_id) and not exists (
    select 1 from profiles p join clients c on c.id = new.client_id
    where p.id = new.technician_id and p.role in ('technician','supervisor') and p.active and p.branch = c.branch
  ) then raise exception 'Invalid assigned staff member'; end if;
  if new.contract_id is not null and not exists (
    select 1 from contracts c where c.id = new.contract_id and c.client_id = new.client_id
  ) then raise exception 'Contract belongs to another client'; end if;
  if new.target_asset_id is not null and not exists (
    select 1 from assets a where a.id = new.target_asset_id and a.client_id = new.client_id
  ) then raise exception 'Asset belongs to another client'; end if;
  if new.location_id is not null and not exists (
    select 1 from locations l where l.id = new.location_id and l.client_id = new.client_id
  ) then raise exception 'Location belongs to another client'; end if;
  if new.scheduled_visit_id is not null and not exists (
    select 1 from scheduled_visits s join contracts c on c.id = s.contract_id
    where s.id = new.scheduled_visit_id and c.client_id = new.client_id
      and new.contract_id = c.id and new.visit_type = 'preventive'
      and s.completed_externally_on is null and (actor = 'supervisor' or is_scheduled_technician(s.id))
  ) then raise exception 'Invalid scheduled visit assignment'; end if;
  if new.status = 'approved' then
    if tg_op = 'INSERT' or old.status not in ('submitted','approved') then
      raise exception 'Submit visit before approval';
    end if;
    new.approved_by := auth.uid();
  end if;
  return new;
end $function$;

-- بدء زيارة وقائية الآن يقبل p_location_id اختيارياً: للزيارة المبنية
-- على جدولة (عقد) يُؤخذ موقعها من location_id الخاص بالعقد نفسه؛
-- وللزيارة الفورية (من صفحة العميل) يُستخدم المطبخ الذي اختاره
-- المستخدم مباشرة، بعد التحقق من أنه يخص نفس العميل.
create or replace function public.start_preventive_visit(p_client_id uuid, p_schedule_id uuid default null::uuid, p_technician_ids uuid[] default null::uuid[], p_location_id uuid default null::uuid)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare s scheduled_visits%rowtype; cid uuid; vid uuid; members uuid[]; loc uuid;
begin
  if not is_staff() or not can_see_client(p_client_id) then raise exception 'Client access denied'; end if;
  if p_schedule_id is not null then
    select * into s from scheduled_visits where id=p_schedule_id for update;
    select client_id into cid from contracts where id=s.contract_id;
    if s.id is null or cid is distinct from p_client_id or s.completed_externally_on is not null or
      not (my_role()='supervisor' or is_scheduled_technician(s.id)) then raise exception 'Schedule access denied'; end if;
    select array_agg(technician_id order by technician_id) into members from scheduled_visit_technicians where scheduled_visit_id=s.id;
    if members is null then members:=case when s.technician_id is not null then array[s.technician_id] else p_technician_ids end; end if;
    select id into vid from visits where scheduled_visit_id=s.id;
    if vid is not null then return vid; end if;
    select location_id into loc from contracts where id=s.contract_id;
  else
    members:=p_technician_ids;
    if p_location_id is not null and not exists(select 1 from locations where id=p_location_id and client_id=p_client_id) then
      raise exception 'Invalid location for this client';
    end if;
    loc := p_location_id;
  end if;
  if members is null and my_role()='technician' then members:=array[auth.uid()]; end if;
  perform validate_preventive_team(p_client_id,members);
  if my_role()='technician' and not (auth.uid()=any(members)) then raise exception 'Technician must be part of the team'; end if;
  insert into visits(client_id,technician_id,contract_id,scheduled_visit_id,location_id)
    values(p_client_id,case when my_role()='technician' then auth.uid() else members[1] end,s.contract_id,p_schedule_id,loc)
    returning id into vid;
  insert into visit_technicians select vid,m from unnest(members) m on conflict do nothing;
  return vid;
end $function$;

-- يرجع الآن اسم المطبخ أيضاً مع كل زيارة مفتوحة، ليميّز الفني بين
-- زيارتين مفتوحتين لنفس العميل في مطبخين مختلفين.
create or replace function public.my_open_visits()
 returns jsonb
 language sql
 stable
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(to_jsonb(v)||jsonb_build_object('clients',jsonb_build_object('name_ar',c.name_ar),
    'target_asset',jsonb_build_object('name_ar',a.name_ar,'asset_no',a.asset_no),
    'location',case when l.id is null then null else jsonb_build_object('name',l.name) end) order by v.created_at desc),'[]'::jsonb)
  from visits v join clients c on c.id=v.client_id left join assets a on a.id=v.target_asset_id
    left join locations l on l.id=v.location_id
  where is_visit_technician(v.id) and v.status in ('draft','rejected');
$function$;

commit;
