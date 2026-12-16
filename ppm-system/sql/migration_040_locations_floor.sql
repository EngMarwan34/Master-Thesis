-- رقم الدور لكل قسم/مطبخ (يظهر في التقرير). المطبخ الرئيسي بأقسامه الأربعة بلا دور محدد حتى يُحدَّد.
alter table public.locations add column if not exists floor_ar text, add column if not exists floor_en text;
update public.locations l set floor_ar=v.fa, floor_en=v.fe
from (values
  ('مطبخ سيداهارتا','الدور 20','Floor 20'),
  ('مطبخ بامباس','الدور 17','Floor 17'),
  ('مطبخ المطعم المفتوح طوال اليوم','الدور 2','Floor 2'),
  ('مقهى إل كافيه','الدور 1','Floor 1'),
  ('كافيتيريا الموظفين','الميزانين','Mezzanine'),
  ('النادي (الطابقان ١٧ و١٨)','الدوران 17 و18','Floors 17 & 18'),
  ('مركز الأعمال - الطابق ٣','الدور 3','Floor 3')
) v(n,fa,fe)
where l.name=v.n and l.client_id=(select id from public.clients where name_ar='فندق أصيلة');
