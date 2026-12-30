-- =====================================================================
-- ترقية ٣٤: الصيانة الوقائية على مستوى الفندق مع زيارة/تقرير لكل مطبخ.
--
-- قبل هذه الترقية: كل موعد وقائي (scheduled_visit) ينتج زيارة واحدة فقط
-- (فهرس فريد visits_schedule_unique على scheduled_visit_id)، وكان موقع
-- الزيارة يُؤخذ من العقد (contract.location_id). هذا يجعل الوقائية مرتبطة
-- بمطبخ واحد أو بالعميل كله دفعة واحدة.
--
-- بعد الترقية: الموعد الوقائي يبقى على مستوى الفندق (العميل)، والفني عند
-- بدء الزيارة يختار المطبخ الذي يكشفه الآن، فتُنشأ زيارة مستقلة لكل مطبخ
-- تحت نفس الموعد ولها تقريرها المنفصل. يُسمح بزيارة واحدة لكل (موعد، مطبخ)،
-- ويبقى وضع "بلا مطبخ" (العميل كله) ممكناً للفنادق بلا مطابخ.
--
-- غير متلف: لا يحذف أي بيانات، والزيارات القائمة تبقى كما هي.
-- =====================================================================
begin;

-- زيارة واحدة لكل (موعد، مطبخ) بدل زيارة واحدة لكل موعد
drop index if exists visits_schedule_unique;
create unique index if not exists visits_schedule_loc_unique
  on visits(scheduled_visit_id, location_id)
  where scheduled_visit_id is not null and location_id is not null;
create unique index if not exists visits_schedule_noloc_unique
  on visits(scheduled_visit_id)
  where scheduled_visit_id is not null and location_id is null;

-- بدء زيارة وقائية: في مسار الجدولة أيضاً صار يقبل p_location_id (المطبخ
-- الذي يختاره الفني لحظة الكشف). يُكمل زيارة (الموعد+المطبخ) القائمة إن
-- وُجدت بدل إنشاء مكرر. إن لم يُمرَّر مطبخ يُؤخذ موقع العقد (توافق خلفي).
create or replace function public.start_preventive_visit(p_client_id uuid, p_schedule_id uuid default null::uuid, p_technician_ids uuid[] default null::uuid[], p_location_id uuid default null::uuid)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare s scheduled_visits%rowtype; cid uuid; vid uuid; members uuid[]; loc uuid;
begin
  if not is_staff() or not can_see_client(p_client_id) then raise exception 'Client access denied'; end if;
  if p_location_id is not null and not exists(select 1 from locations where id=p_location_id and client_id=p_client_id) then
    raise exception 'Invalid location for this client';
  end if;
  if p_schedule_id is not null then
    select * into s from scheduled_visits where id=p_schedule_id for update;
    select client_id into cid from contracts where id=s.contract_id;
    if s.id is null or cid is distinct from p_client_id or s.completed_externally_on is not null or
      not (my_role()='supervisor' or is_scheduled_technician(s.id)) then raise exception 'Schedule access denied'; end if;
    select array_agg(technician_id order by technician_id) into members from scheduled_visit_technicians where scheduled_visit_id=s.id;
    if members is null then members:=case when s.technician_id is not null then array[s.technician_id] else p_technician_ids end; end if;
    -- المطبخ المختار الآن، وإلا موقع العقد (توافق خلفي مع المواعيد القديمة)
    loc := coalesce(p_location_id, (select location_id from contracts where id=s.contract_id));
    -- أكمل زيارة هذا (الموعد+المطبخ) إن وُجدت
    select id into vid from visits where scheduled_visit_id=s.id and location_id is not distinct from loc limit 1;
    if vid is not null then return vid; end if;
  else
    members:=p_technician_ids;
    loc := p_location_id;
    select id into vid from visits
      where client_id=p_client_id and visit_type='preventive' and scheduled_visit_id is null
        and location_id is not distinct from loc and status in ('draft','rejected')
      order by created_at desc limit 1;
    if vid is not null then return vid; end if;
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

-- تقدّم الموعد الوقائي لكل مطبخ: يرجع لكل موعد قائمة مطابخ الفندق مع حالة
-- كل مطبخ (not_started / draft / submitted / approved) والزيارة المقابلة،
-- ليبني الفني شاشة اختيار المطبخ ويظهر التقدّم (مثلاً 3 من 5).
create or replace function public.schedule_kitchens(p_schedule_id uuid)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare s scheduled_visits%rowtype; cid uuid; result jsonb;
begin
  select * into s from scheduled_visits where id=p_schedule_id;
  if s.id is null then raise exception 'Schedule not found'; end if;
  select client_id into cid from contracts where id=s.contract_id;
  if not (is_staff() and can_see_client(cid)) and not (my_role()='technician' and is_scheduled_technician(s.id)) then
    raise exception 'Schedule access denied';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'name', l.name, 'name_en', l.name_en,
      'visit_id', v.id, 'status', v.status
    ) order by l.name), '[]'::jsonb)
  into result
  from locations l
  left join visits v on v.scheduled_visit_id = s.id and v.location_id = l.id
  where l.client_id = cid;
  return result;
end $function$;
revoke all on function schedule_kitchens(uuid) from public;
grant execute on function schedule_kitchens(uuid) to authenticated;

commit;
