-- migration_035_backfill_missing_asset_en_names.sql
-- ملء الأسماء/المواقع الإنجليزية الناقصة لأجهزة أُضيفت بعد الترجمة الجماعية
-- (استيراد Excel). يملأ الحقل فقط إن كان فارغاً (لا يطمس أي ترجمة موجودة)،
-- ولا يغيّر أرقام الأصول ولا الباركود ولا الأسماء العربية.
begin;

update assets a set name_en = v.en
from (values
  ('k00-69',   'Lincat Water Boiler'),
  ('KCH-AD01', 'Heated Cabinet, 2 Doors 2'),
  ('KCH-AD02', 'Grill'),
  ('KCH-AD03', 'Electric Griddle'),
  ('KCH-AD04', 'Bain-Marie 2'),
  ('KCH-AD05', 'Hot Bain-Marie Cabinet, 2 Doors'),
  ('KCH-AD06', 'Electric Fryer 2'),
  ('KCH-AD07', 'Conveyor Dishwasher'),
  ('KCH-AD08', 'Hood-Type Dishwasher with Base'),
  ('KCH-AD09', 'Hood-Type Dishwasher (Bakery)'),
  ('KCH-AD10', 'Upright Refrigerator (Cold Kitchen)'),
  ('KCH-AD11', 'Convection Oven with Dough Proofer'),
  ('KCH-AD12', 'Bain-Marie 3'),
  ('KCH-AD13', 'Heated Trolley 2'),
  ('KCH-AD14', 'Heated Cabinet, 2 Doors 1'),
  ('KCH-AD15', 'Electric Fryer 3'),
  ('KCH-AD16', 'Countertop Water Boiler'),
  ('KCH-AD17', 'Bain-Marie 1'),
  ('KCH-AD18', 'Upright Refrigerator (Bakery)'),
  ('KCH-AD19', 'Electric Fryer 1'),
  ('KCH-AD20', 'Upright Refrigerator (Hot Kitchen)'),
  ('KCH-AD21', 'Under-Counter Salad Refrigerator'),
  ('KCH-AD22', 'Heated Trolley 1'),
  ('KCH-AD23', 'Upright Freezer'),
  ('KCH-AD24', 'Hood-Type Dishwasher (Pot Washing)'),
  ('MAR-131',  'Salad Section Refrigerator'),
  ('MAR-132',  'Steam Rose No. 2 (New)')
) as v(asset_no, en)
where a.asset_no = v.asset_no
  and coalesce(trim(a.name_en),'') = ''
  and a.name_ar ~ '[؀-ۿ]';

update assets a set location_text_en = v.en
from (values
  ('4333',     'Room Service'),
  ('ASL_5433', 'Room Service'),
  ('ads51441', 'Pampas Restaurant Kitchen Area')
) as v(asset_no, en)
where a.asset_no = v.asset_no
  and coalesce(trim(a.location_text_en),'') = ''
  and coalesce(trim(a.location_text),'') <> '';

commit;
