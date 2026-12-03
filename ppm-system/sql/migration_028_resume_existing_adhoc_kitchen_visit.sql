-- =====================================================================
-- ترقية ٢٨: زر "ابدأ زيارة صيانة وقائية" على مطبخ له زيارة مفتوحة
-- أصلاً كان يُنشئ زيارة جديدة فارغة بدل ما يكمل الزيارة القائمة.
--
-- المسار الفوري (بدون جدولة) في start_preventive_visit() ما كان فيه أي
-- فحص لزيارة مفتوحة موجودة مسبقاً لنفس العميل والمطبخ — على عكس مسار
-- الجدولة الذي يتحقق أصلاً من scheduled_visit_id. فكل ضغطة على الزر
-- كانت تُنشئ زيارة موازية جديدة، فتتشتت بيانات الفحص بين عدة زيارات
-- لنفس المطبخ. الآن يبحث أولاً عن زيارة وقائية فورية مفتوحة (مسودة أو
-- مُعادة للتعديل) لنفس العميل ونفس المطبخ ويُكملها بدل إنشاء واحدة جديدة.
-- =====================================================================
begin;

CREATE OR REPLACE FUNCTION public.start_preventive_visit(p_client_id uuid, p_schedule_id uuid DEFAULT NULL::uuid, p_technician_ids uuid[] DEFAULT NULL::uuid[], p_location_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

commit;
