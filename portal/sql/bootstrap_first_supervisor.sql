-- أول حساب مشرف في المشروع الجديد:
-- 1) Supabase ← Authentication ← Users ← Add user (البريد + كلمة مرور، مع تفعيل Auto Confirm).
-- 2) انسخ الـ UUID ثم شغّل (بعد تعديل الاسم والفرع):
insert into profiles (id, full_name, role, branch)
values ('PASTE_UUID', 'مروان صالح ناصر', 'supervisor', 'المدينة المنورة');
-- لفني:  role = 'technician' و specialty = 'تبريد' | 'معدات طبخ' | 'معدات مغاسل' | 'كهرباء'
-- ملاحظة: إن رحّلت البيانات بـ migrate.mjs فالحسابات والملفات الشخصية تُنقل تلقائياً ولا حاجة لهذا الملف.
