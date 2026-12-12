-- =====================================================================
-- المحتسب — البوابة الموحدة: قسم جدول الفنيين (Dispatch)
-- شغّله بعد schema.sql وملفات ppm-system/sql/migration_002..009 بالترتيب.
-- آمن التكرار.
-- =====================================================================

alter table profiles add column if not exists specialty text
  check (specialty is null or specialty in ('تبريد','معدات طبخ','معدات غسيل','كهرباء'));

create table if not exists dispatch_tickets (
  id            bigint generated always as identity (start with 18433) primary key,
  crm_ref       text unique,                       -- رقم المهمة في CRM (للمزامنة بلا تكرار)
  client_name   text not null,
  device        text not null default '',
  category      text not null default 'تبريد'
                check (category in ('تبريد','معدات طبخ','معدات غسيل','كهرباء')),
  priority      text not null default 'عادية' check (priority in ('عاجلة','مرتفعة','عادية')),
  status        text not null default 'new' check (status in ('new','scheduled','done','cancelled')),
  branch        text,
  notes         text,
  technician_id uuid references profiles(id) on delete set null,
  scheduled_date date,
  slot          smallint check (slot between 0 and 3),   -- 0=08:00 ص 1=10:00 ص 2=01:00 م 3=03:00 م
  source        text not null default 'manual',          -- manual | crm
  created_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint dispatch_slot_consistent check (
    (status in ('scheduled','done') and technician_id is not null and scheduled_date is not null and slot is not null)
    or (status in ('new','cancelled') and technician_id is null and scheduled_date is null and slot is null))
);
-- لا يُحجز نفس الفني في نفس الموعد مرتين
create unique index if not exists dispatch_one_per_slot
  on dispatch_tickets (technician_id, scheduled_date, slot) where status in ('scheduled','done');
create index if not exists dispatch_by_date on dispatch_tickets (scheduled_date);
create index if not exists dispatch_by_status on dispatch_tickets (status);

create or replace function dispatch_touch() returns trigger as $$
begin new.updated_at := now(); return new; end $$ language plpgsql;
drop trigger if exists dispatch_touch_t on dispatch_tickets;
create trigger dispatch_touch_t before update on dispatch_tickets
  for each row execute function dispatch_touch();

alter table dispatch_tickets enable row level security;
drop policy if exists dispatch_read on dispatch_tickets;
create policy dispatch_read on dispatch_tickets for select to authenticated
  using (is_staff());
drop policy if exists dispatch_write on dispatch_tickets;
create policy dispatch_write on dispatch_tickets for all to authenticated
  using (my_role() = 'supervisor') with check (my_role() = 'supervisor');

-- الفني ينهي مهمته هو فقط
create or replace function dispatch_complete(p_ticket bigint) returns void as $$
begin
  update dispatch_tickets set status='done'
   where id=p_ticket and status='scheduled'
     and (technician_id=auth.uid() or my_role()='supervisor');
  if not found then raise exception 'لا يمكن إنهاء هذه التذكرة'; end if;
end $$ language plpgsql security definer set search_path = public;

-- المشرف يحدد تخصص الفني
create or replace function dispatch_set_specialty(p_id uuid, p_specialty text) returns void as $$
begin
  if my_role() <> 'supervisor' then raise exception 'غير مصرّح'; end if;
  update profiles set specialty = p_specialty where id = p_id and role = 'technician';
end $$ language plpgsql security definer set search_path = public;

-- تحديث لحظي بين الأجهزة
do $$ begin
  alter publication supabase_realtime add table dispatch_tickets;
exception when duplicate_object then null; when undefined_object then null; end $$;
