-- إعادة توزيع زيارة المطبخ الرئيسي القائمة (مسودة) على الأقسام الجديدة دون حذف أي جهاز أو تقرير أو صورة.
-- الزيارة الأصلية تبقى هي زيارة «المطبخ الرئيسي ٣» (الأكبر)، وتُنشأ مسودات للأقسام الأخرى بنفس الفريق والجدول،
-- وتنتقل إليها سجلات الأجهزة (visit_items) كما هي مع صورها وملاحظاتها.
do $$
declare
  orig uuid := '5b3f04fd-bb30-4c41-aedc-0233d5b61757';
  sid_visit uuid := '2c0e1819-a480-4147-9b2e-e467bd3697be';
  cid uuid; v visits%rowtype;
  l_m1 uuid; l_m2 uuid; l_m3 uuid; l_m4 uuid; l_club uuid; l_biz uuid; l_sid uuid;
  nv uuid; r record; total_before int; total_after int; photos_before int; photos_after int;
begin
  select * into v from visits where id=orig;
  if v.status<>'draft' then raise exception 'original visit is not a draft'; end if;
  cid := v.client_id;
  select id into l_m1 from locations where client_id=cid and name like 'المطبخ الرئيسي ١%';
  select id into l_m2 from locations where client_id=cid and name like 'المطبخ الرئيسي ٢%';
  select id into l_m3 from locations where client_id=cid and name like 'المطبخ الرئيسي ٣%';
  select id into l_m4 from locations where client_id=cid and name like 'المطبخ الرئيسي ٤%';
  select id into l_club from locations where client_id=cid and name like 'النادي%';
  select id into l_biz from locations where client_id=cid and name like 'مركز الأعمال%';
  select id into l_sid from locations where client_id=cid and name='مطبخ سيداهارتا';

  select count(*) into total_before from visit_items where visit_id in (orig,sid_visit);
  select count(*) into photos_before from photos p join visit_items i on i.id=p.visit_item_id where i.visit_id in (orig,sid_visit);

  create table if not exists public.visit_items_backup_asila_split as
    select i.id as item_id, i.visit_id as old_visit_id, now() as backed_up_at from visit_items i where i.visit_id=orig;
  alter table public.visit_items_backup_asila_split enable row level security;

  -- جهاز «منطقة المأكولات الباردة» (بلا مطبخ) فُحص ضمن هذه الزيارة: يُلحق بقسم التحضير والتبريد
  update assets set location_id=l_m4
   where id in (select i.asset_id from visit_items i join assets a on a.id=i.asset_id where i.visit_id=orig and a.location_id is null);

  -- الزيارة الأصلية تصبح زيارة «المطبخ الرئيسي ٣»
  update visits set location_id=l_m3 where id=orig;

  -- مسودة لكل قسم آخر (بنفس الفني والجدول والعقد والتاريخ)
  for r in select * from (values (l_m1),(l_m2),(l_m4),(l_club),(l_biz)) t(loc) loop
    insert into visits(client_id,contract_id,technician_id,visit_date,check_in,status,visit_type,scheduled_visit_id,location_id)
    values (v.client_id,v.contract_id,v.technician_id,v.visit_date,v.check_in,'draft','preventive',v.scheduled_visit_id,r.loc)
    returning id into nv;
    update visit_items i set visit_id=nv
     from assets a where a.id=i.asset_id and i.visit_id=orig and a.location_id=r.loc;
  end loop;

  -- جهاز «20th floor» ينتقل إلى زيارة سيداهارتا الموجودة
  update visit_items i set visit_id=sid_visit
   from assets a where a.id=i.asset_id and i.visit_id=orig and a.location_id=l_sid;

  if exists(select 1 from visit_items i join assets a on a.id=i.asset_id where i.visit_id=orig and a.location_id<>l_m3) then
    raise exception 'some items were not moved';
  end if;
  select count(*) into total_after from visit_items i join visits vv on vv.id=i.visit_id where vv.id=sid_visit or vv.id=orig
    or (vv.scheduled_visit_id=v.scheduled_visit_id and vv.location_id in (l_m1,l_m2,l_m4,l_club,l_biz));
  select count(*) into photos_after from photos p join visit_items i on i.id=p.visit_item_id join visits vv on vv.id=i.visit_id
    where vv.id=sid_visit or vv.id=orig or (vv.scheduled_visit_id=v.scheduled_visit_id and vv.location_id in (l_m1,l_m2,l_m4,l_club,l_biz));
  if total_after<>total_before or photos_after<>photos_before then
    raise exception 'count mismatch items % -> %, photos % -> %', total_before,total_after,photos_before,photos_after;
  end if;
end $$;

-- نُسخ الفريق (visit_technicians) من الزيارة الأصلية إلى المسودات الخمس الجديدة (فني ثانٍ لم يُضَف تلقائيًا).
insert into visit_technicians(visit_id,technician_id)
select v.id, t.technician_id from visits v
cross join (select technician_id from visit_technicians where visit_id='5b3f04fd-bb30-4c41-aedc-0233d5b61757') t
where v.scheduled_visit_id='67a2eae1-10ea-44aa-813b-c63538a78ccc' and v.id<>'5b3f04fd-bb30-4c41-aedc-0233d5b61757' and v.status='draft'
  and v.location_id in (select id from locations where name like 'المطبخ الرئيسي ١%' or name like 'المطبخ الرئيسي ٢%' or name like 'المطبخ الرئيسي ٤%' or name like 'النادي%' or name like 'مركز الأعمال%')
on conflict do nothing;
