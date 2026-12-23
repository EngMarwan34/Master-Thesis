# 022: أوامر الشراء (مطبّق على المشروع الجديد)
جداول: po_customers, purchase_orders, po_items, po_assets — الصلاحية عبر has_module('po') (قسم «أوامر الشراء» في portal_modules).

## رفع الملفات من جلسة الإدراج (026/027)
دالة po_create_upload(po_id, 'po'|'invoice') تنشئ توكناً لمرة واحدة (15 دقيقة)، والدالة po-upload (verify_jwt=false) ترفع الملف إلى المخزن po-files وتحدّث أعمدة الملف.
