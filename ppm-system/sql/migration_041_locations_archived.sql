-- إخفاء المطبخ القديم الفارغ («المطبخ الرئيسي» بعد التقسيم) من قوائم الوقائية دون حذفه.
alter table public.locations add column if not exists archived boolean not null default false;
update public.locations set archived=true
 where client_id=(select id from public.clients where name_ar='فندق أصيلة') and name='المطبخ الرئيسي'
   and not exists (select 1 from public.assets a where a.location_id=locations.id and a.active)
   and not exists (select 1 from public.visits v where v.location_id=locations.id);
-- schedule_kitchens: يستثني المؤرشفة ويُرجع الدور (راجع النسخة المطبّقة في قاعدة البيانات)
