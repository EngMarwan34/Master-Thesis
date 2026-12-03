-- =====================================================================
-- ترقية ٢٩: أسماء إنجليزية للفنادق/المواقع/الأشخاص.
-- إضافات فقط — لا يُحذف أو يُغيَّر أي نص عربي. (طُبّقت على الإنتاج عبر MCP)
-- =====================================================================
begin;

alter table locations add column if not exists name_en text;

update clients set name_en='Nuzul Royal Hotel'       where name_ar='فندق نُزُل رويال';
update clients set name_en='Maden Hotel – Al Rawdah'  where name_ar='فندق مادن - الروضة';
update clients set name_en='Maden Hotel – Taibah'     where name_ar='فندق مادن - طيبة';
update clients set name_en='Assila Hotel'             where name_ar='فندق أصيلة';
update clients set name_en='Maden Hotel'              where name_ar='فندق مادن';

update locations l set name_en = m.en from (values
  ('المطبخ الرئيسي','Main Kitchen'),
  ('مطبخ المطعم المفتوح طوال اليوم','All-Day Dining Kitchen'),
  ('مطبخ بامباس','Pampas Kitchen'),
  ('مطبخ سيداهارتا','Siddharta Kitchen'),
  ('مقهى إل كافيه','El Café'),
  ('كافيتيريا الموظفين','Staff Cafeteria')
) as m(ar,en) where l.name = m.ar;

update profiles set full_name_en='Omar Farouk'    where full_name='عمر فاروق';
update profiles set full_name_en='Mahmoud Fathy'   where full_name='محمود فتحي';
update profiles set full_name_en='Ali Adnan'       where full_name='علي عدنان';
update profiles set full_name_en='Mostafa Bastawi' where full_name='مصطفى بسطاوي';
update profiles set full_name_en='Marwan Nasser'   where trim(full_name)='مروان ناصر';
update profiles set full_name_en='Amr Ahmed'       where full_name='عمرو احمد';

commit;
