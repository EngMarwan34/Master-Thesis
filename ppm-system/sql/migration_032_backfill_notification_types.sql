-- =====================================================================
-- ترقية ٣٢: تحويل الإشعارات القديمة (171) إلى type+params ثنائي اللغة.
-- يملأ type/params فقط عبر UPDATE ... WHERE type is null — عمود message
-- يبقى كما هو. (طُبّقت على الإنتاج عبر MCP)
-- =====================================================================
begin;

create temp table _cmap on commit drop as
  select name_ar as ar, coalesce(nullif(name_en,''),name_ar) as en from clients
  union all select 'فندق مادن - الأساسي','Maden Hotel';
create temp table _amap on commit drop as
  select full_name as ar, coalesce(nullif(full_name_en,''),nullif(full_name_en_auto,''),full_name) as en from profiles;

update notifications n set type='visit_approved',
  params=jsonb_build_object('client_ar',c.ar,'client_en',c.en)
from _cmap c
where n.type is null and n.message ~ '^اعتُمدت زيارة '
  and c.ar = substring(n.message from '^اعتُمدت زيارة (.*)$');

update notifications n set type='added_to_team',
  params=jsonb_build_object('client_ar',c.ar,'client_en',c.en)
from _cmap c
where n.type is null and n.message ~ '^أُضفت لفريق زيارة '
  and c.ar = substring(n.message from '^أُضفت لفريق زيارة (.*)$');

update notifications n set type='visit_start_reset',
  params=jsonb_build_object('client_ar',c.ar,'client_en',c.en)
from _cmap c
where n.type is null and n.message ~ '^أُلغى بدء زيارة .* بواسطة المشرف$'
  and c.ar = substring(n.message from '^أُلغى بدء زيارة (.*) بواسطة المشرف$');

update notifications n set type='emergency_new',
  params=jsonb_build_object('client_ar',c.ar,'client_en',c.en)
from _cmap c
where n.type is null and n.message ~ '^طلب صيانة طارئة جديد: '
  and c.ar = substring(n.message from '^طلب صيانة طارئة جديد: (.*)$');

update notifications n set type='emergency_from_client',
  params=jsonb_build_object('client_ar',c.ar,'client_en',c.en)
from _cmap c
where n.type is null and n.message ~ '^طلب صيانة طارئة من العميل: '
  and c.ar = substring(n.message from '^طلب صيانة طارئة من العميل: (.*) — يحتاج تكليف فني$');

update notifications n set type='visit_submitted',
  params=jsonb_build_object('client_ar',c.ar,'client_en',c.en,
     'actor_ar', substring(n.message from '^(.*) أرسل زيارة '),
     'actor_en', coalesce((select en from _amap a where a.ar = substring(n.message from '^(.*) أرسل زيارة ')),
                          substring(n.message from '^(.*) أرسل زيارة ')))
from _cmap c
where n.type is null and n.message ~ ' أرسل زيارة .* للاعتماد$'
  and c.ar = substring(n.message from ' أرسل زيارة (.*) للاعتماد$');

update notifications n set type='visit_returned',
  params=jsonb_build_object('client_ar',c.ar,'client_en',c.en,
     'reason', coalesce(substring(n.message from 'للتعديل: (.*)$'),''))
from _cmap c
where n.type is null and n.message ~ '^أُعيدت زيارة .* للتعديل'
  and c.ar = substring(n.message from '^أُعيدت زيارة (.*) للتعديل');

update notifications n set type='asset_deleted',
  params=jsonb_build_object(
     'actor_ar', substring(n.message from '^(.*) حذف الجهاز '),
     'actor_en', coalesce((select en from _amap a where a.ar = substring(n.message from '^(.*) حذف الجهاز ')), 'Technician'),
     'asset_name_ar', substring(n.message from 'حذف الجهاز "(.*)" \('),
     'asset_name_en', '',
     'asset_no', substring(n.message from '\(([^()]*)\) — السبب'),
     'reason_ar', substring(n.message from '— السبب: (.*)$'),
     'reason_en', case btrim(coalesce(substring(n.message from '— السبب: (.*)$'),''))
        when 'الجهاز غير موجود في الموقع' then 'Device not on site'
        when 'تم بيع الجهاز' then 'Device sold'
        when 'سبب آخر' then 'Other reason'
        else coalesce(substring(n.message from '— السبب: (.*)$'),'') end)
where n.type is null and n.message ~ ' حذف الجهاز ';

commit;
