-- =====================================================================
-- ترقية ٣٠: تعبئة location_text_en الفارغة لمواقع الأجهزة.
-- لا يُمسّ الموجود ولا النص العربي. location_text_en_auto=true = يحتاج مراجعة
-- (تُرجم خارج المسرد المعتمد). (طُبّقت على الإنتاج عبر MCP)
-- =====================================================================
begin;

alter table assets add column if not exists location_text_en_auto boolean default false;

with map(ar,en,glossary) as (values
  ('20th floor','20th Floor',false),
  ('3rd floor','3rd Floor',false),
  ('B1 kitchen','B1 Kitchen',false),
  ('B4 main kitchen','B4 Main Kitchen',false),
  ('b5 kitchen','B5 Kitchen',false),
  ('bakery area','Bakery Area',false),
  ('bakery dishwasher area','Bakery Dishwashing Area',false),
  ('chocolate area','Chocolate Area',false),
  ('g floor','Ground Floor',false),
  ('G floor','Ground Floor',false),
  ('hot area','Hot Area',false),
  ('kitchen area','Kitchen Area',false),
  ('main kitchen','Main Kitchen',false),
  ('pot wash area','Pot Wash Area',false),
  ('المطبخ B1','Kitchen B1',false),
  ('المطبخ البارد','Cold Kitchen',false),
  ('المطبخ الرئيسي','Main Kitchen',false),
  ('المطبخ الرئيسي - الجانب الخلفي','Main Kitchen – Back Side',true),
  ('المطبخ الرئيسي - جناح خدمة الغرف','Main Kitchen – Room Service Section',true),
  ('بار العصائر - الطابق ١٨','Juice Bar – 18th Floor',true),
  ('بار عصائر سبا الرجال - الطابق ١٨','Men''s Spa Juice Bar – 18th Floor',true),
  ('بار مطعم بامباس - الطابق ١٧','Pampas Restaurant Bar – 17th Floor',false),
  ('تحضير الأسماك','Fish Preparation Area',false),
  ('تحضير الفواكه والخضار','Fruit & Vegetable Preparation Area',false),
  ('تحضير اللحوم والدواجن','Meat & Poultry Preparation Area',false),
  ('تحضير المخبز والحلويات','Bakery & Pastry Preparation Area',false),
  ('جيم الرجال _ الدور ١٨','Men''s Gym – 18th Floor',true),
  ('خدمة التموين الخارجي','Outside Catering',true),
  ('سبا السيدات - الطابق ١٧','Ladies'' Spa – 17th Floor',true),
  ('صالة المطعم المفتوح طوال اليوم - الطابق ٢','All-Day Dining Hall – 2nd Floor',false),
  ('صالة جيم الرجال - الطابق ١٨','Men''s Gym – 18th Floor',true),
  ('صالة مطعم بامباس - الطابق ١٧','Pampas Restaurant Hall – 17th Floor',false),
  ('صالة مطعم سيداهارتا - الطابق ٢٠','Siddharta Restaurant Hall – 20th Floor',false),
  ('صالة مقهى إل كافيه - الطابق ١','El Café Hall – 1st Floor',false),
  ('غرفة التبريد','Cold Room',true),
  ('قسم الجزار','Butchery',false),
  ('قسم السلطات','Salad Section',false),
  ('قسم المقبلات الباردة','Garde Manger (Cold Kitchen)',true),
  ('كافتيريا الموظفين','Staff Cafeteria',false),
  ('كافتيريا الموظفين - الميزانين','Staff Cafeteria – Mezzanine',false),
  ('مخزن المشروبات','Beverage Store',true),
  ('مخزن المطعم المفتوح طوال اليوم - الطابق ٢','All-Day Dining Store – 2nd Floor',false),
  ('مخزن بار العصائر - الطابق ١٨','Juice Bar Store – 18th Floor',true),
  ('مخزن بار عصائر سبا الرجال - الطابق ١٨','Men''s Spa Juice Bar Store – 18th Floor',false),
  ('مخزن مطعم بامباس - الطابق ١٧','Pampas Restaurant Store – 17th Floor',false),
  ('مطبخ الحميات الغذائية','Diet Kitchen',false),
  ('مطبخ المأكولات الباردة','Cold Food Kitchen',false),
  ('مطبخ المطعم المفتوح طوال اليوم - الطابق ٢','All-Day Dining Kitchen – 2nd Floor',false),
  ('مطبخ سيداهارتا - الطابق ٢٠','Siddharta Kitchen – 20th Floor',false),
  ('مطبخ مركز الأعمال - الطابق ٣','Business Center Kitchen – 3rd Floor',true),
  ('مطبخ مطعم بامباس - الطابق ١٧','Pampas Restaurant Kitchen – 17th Floor',false),
  ('مطبخ مقهى إل كافيه - الطابق ١','El Café Kitchen – 1st Floor',false),
  ('منطقة الألبان','Dairy Area',true),
  ('منطقة الاستلام','Receiving Area',true),
  ('منطقة التجميد العامة','General Freezer Area',false),
  ('منطقة التخزين البارد','Cold Storage Area',false),
  ('منطقة الطبخ الساخن','Hot Cooking Area',false),
  ('منطقة الطبخ المباشر - مطعم بامباس - الطابق ١٧','Live Cooking Area – Pampas Restaurant – 17th Floor',false),
  ('منطقة اللحوم','Meat Area',false),
  ('منطقة المأكولات الباردة','Cold Food Area',false),
  ('منطقة المخبز والحلويات','Bakery & Pastry Area',true),
  ('منطقة المطبخ الرئيسي _ خدمة الغرف','Main Kitchen Area – Room Service',false),
  ('منطقة المطبخ الرئيسي - جناح خدمة الغرف','Main Kitchen Area – Room Service Section',false),
  ('منطقة المطبخ الرئيسي - خدمة الغرف','Main Kitchen Area – Room Service',false),
  ('منطقة المطبخ الساخن','Hot Kitchen Area',false),
  ('منطقة النفايات','Garbage Area',true),
  ('منطقة تجهيز الصواني','Tray Preparation Area',false),
  ('منطقة تحضير الأسماك','Fish Preparation Area',true),
  ('منطقة تحضير الزهور','Flower Preparation Area',true),
  ('منطقة تحضير الفواكه والخضار','Fruit & Vegetable Preparation Area',true),
  ('منطقة تحضير اللحوم (الجزارة)','Butchery',true),
  ('منطقة خدمة الغرف','Room Service Area',true),
  ('منطقة خدمة الولائم','Banquet Area',true),
  ('منطقة غسيل الأطباق','Dishwashing Area',true),
  ('منطقة غسيل الاطباق','Dishwashing Area',true),
  ('منطقة نحت الثلج','Ice Carving Area',true),
  ('نُزُل مادن','Nuzul Maden',false),
  ('نُزُل مادن – قسم السخن','Nuzul Maden – Hot Section',false),
  ('نُزُل مادن بوفيه دور ثاني','Nuzul Maden – 2nd Floor Buffet',false)
)
update assets a set
   location_text_en = m.en,
   location_text_en_auto = (not m.glossary)
from map m
where a.location_text = m.ar
  and coalesce(nullif(a.location_text_en,''), null) is null;

commit;
