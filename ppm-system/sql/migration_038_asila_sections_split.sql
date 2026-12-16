-- تقسيم أجهزة فندق أصيلة إلى أقسام بحسب الأدوار (النادي، مركز الأعمال، 4 أقسام للمطبخ الرئيسي).
-- لا يغيّر أرقام الأصول ولا الباركودات ولا الأسماء ولا نصوص المواقع. ينقل location_id فقط.
-- النسخة الاحتياطية: public.asset_location_backup_asila_split (للتراجع).
do $$
declare
  cid uuid; main_id uuid; sid_id uuid;
  club uuid; biz uuid; m1 uuid; m2 uuid; m3 uuid; m4 uuid;
  n int;
begin
  select c.id into cid from clients c where c.name_ar='فندق أصيلة';
  select id into main_id from locations where client_id=cid and name='المطبخ الرئيسي';
  select id into sid_id  from locations where client_id=cid and name='مطبخ سيداهارتا';
  if cid is null or main_id is null or sid_id is null then raise exception 'asila locations not found'; end if;

  create table if not exists public.asset_location_backup_asila_split as
    select a.id as asset_id, a.location_id as old_location_id, now() as backed_up_at
    from assets a where a.client_id=cid;
  alter table public.asset_location_backup_asila_split enable row level security;

  insert into locations(client_id,name,name_en) values (cid,'النادي (الطابقان ١٧ و١٨)','Club (Floors 17 & 18)') returning id into club;
  insert into locations(client_id,name,name_en) values (cid,'مركز الأعمال - الطابق ٣','Business Center - Floor 3') returning id into biz;
  insert into locations(client_id,name,name_en) values (cid,'المطبخ الرئيسي ١ - التموين والولائم','Main Kitchen 1 - Catering & Banquets') returning id into m1;
  insert into locations(client_id,name,name_en) values (cid,'المطبخ الرئيسي ٢ - المخبز وخدمة الغرف','Main Kitchen 2 - Bakery & Room Service') returning id into m2;
  insert into locations(client_id,name,name_en) values (cid,'المطبخ الرئيسي ٣ - الممر والجانب الخلفي','Main Kitchen 3 - Corridor & Back Side') returning id into m3;
  insert into locations(client_id,name,name_en) values (cid,'المطبخ الرئيسي ٤ - التحضير والتبريد والخدمات','Main Kitchen 4 - Prep, Cold Storage & Services') returning id into m4;

  create temp table _map(loc_text text, target uuid) on commit drop;
  insert into _map values
   ('بار العصائر - الطابق ١٨',club),('بار عصائر سبا الرجال - الطابق ١٨',club),('جيم الرجال _ الدور ١٨',club),
   ('سبا السيدات - الطابق ١٧',club),('صالة جيم الرجال - الطابق ١٨',club),('مخزن بار العصائر - الطابق ١٨',club),
   ('مخزن بار عصائر سبا الرجال - الطابق ١٨',club),
   ('مطبخ مركز الأعمال - الطابق ٣',biz),('3rd floor',biz),
   ('20th floor',sid_id),
   ('خدمة التموين الخارجي',m1),('منطقة خدمة الولائم',m1),('benquite area',m1),
   ('منطقة المخبز والحلويات',m2),('chocolate area',m2),('المطبخ الرئيسي - جناح خدمة الغرف',m2),('منطقة خدمة الغرف',m2),
   ('خدمة الغرف',m2),('منطقة المطبخ الرئيسي _ خدمة الغرف',m2),('منطقة المطبخ الرئيسي - خدمة الغرف',m2),
   ('منطقة المطبخ الرئيسي - جناح خدمة الغرف',m2),('منطقة تحضير الزهور',m2),('flower area',m2),('beverage/flower area',m2),
   ('مخزن المشروبات',m2),('منطقة نحت الثلج',m2),
   ('main kitchen. corridor',m3),('main kitchen.  corridor',m3),('المطبخ الرئيسي - الجانب الخلفي',m3),('service room area',m3),
   ('منطقة تحضير اللحوم (الجزارة)',m4),('منطقة اللحوم',m4),('غرفة التبريد',m4),('منطقة تحضير الأسماك',m4),
   ('منطقة تحضير الفواكه والخضار',m4),('قسم المقبلات الباردة',m4),('منطقة الألبان',m4),('منطقة غسيل الأطباق',m4),
   ('منطقة النفايات',m4),('منطقة الاستلام',m4),('g floor',m4),('G floor',m4),('المطبخ الرئيسي',m4),('main kitchen',m4);

  update assets a set location_id=m.target
  from _map m
  where a.client_id=cid and a.active and a.location_id=main_id and a.location_text=m.loc_text;
  get diagnostics n = row_count;
  if n<>229 then raise exception 'expected 229 moved, got %', n; end if;
end $$;
