-- 030: صفحة أوامر الشراء للعميل (قراءة فقط) — قسم mypo
-- العميل يرى فقط أوامر العملاء المرتبطين (po_customers.client_id) بنفس client_id في ملفه الشخصي.

insert into portal_modules (id,title,description,sort,enabled,kind)
values ('mypo','أوامر الشراء','تتبع حالة أوامر الشراء والسداد وطباعة مذكرة التسليم',6,true,'builtin')
on conflict (id) do nothing;

create or replace function public.client_can_see_po_customer(cid uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from profiles p join po_customers pc on pc.id = cid
    where p.id = auth.uid() and p.active and p.role = 'client' and p.client_id is not null
      and pc.client_id = p.client_id
      and exists (select 1 from user_modules u join portal_modules pm on pm.id = u.module_id
                  where u.user_id = p.id and u.module_id = 'mypo' and pm.enabled));
$$;

create or replace function public.client_can_see_po(pid uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from purchase_orders o where o.id = pid and client_can_see_po_customer(o.customer_id));
$$;

drop policy if exists po_client_read on purchase_orders;
create policy po_client_read on purchase_orders for select using (client_can_see_po_customer(customer_id));
drop policy if exists po_client_read on po_items;
create policy po_client_read on po_items for select using (client_can_see_po(po_id));
drop policy if exists po_client_read on po_assets;
create policy po_client_read on po_assets for select using (client_can_see_po(po_id));

-- ملفات الأمر (صورة الأمر/الفاتورة/التوقيع) داخل مجلد باسم معرّف الأمر
drop policy if exists po_files_client_select on storage.objects;
create policy po_files_client_select on storage.objects for select using (
  bucket_id = 'po-files'
  and case when split_part(name,'/',1) ~ '^[0-9a-f-]{36}$' then client_can_see_po(split_part(name,'/',1)::uuid) else false end);
