-- =====================================================================
-- ترقية ٢٦: السماح للعميل بإرسال طلب صيانة طارئة فعلياً.
--
-- guard_visit_workflow() كانت تشترط is_staff() (فني أو مشرف) على أي
-- إدخال في جدول visits بلا استثناء، فكانت ترفض دائماً الإدخال الذي
-- تقوم به request_emergency_visit() نيابةً عن العميل نفسه — رغم أن تلك
-- الدالة مصممة أصلاً للسماح لحساب العميل بذلك. النتيجة: زر "إرسال
-- الطلب" في شاشة العميل كان يفشل دائماً برسالة "Visit access denied".
--
-- الإصلاح: استثناء ضيّق جداً يسمح فقط بإدخال عميل لزيارة طارئة بحالة
-- "مسودة"، بدون فني معيّن وبدون أي حقل اعتماد — وهو بالضبط ما تفعله
-- request_emergency_visit() ولا شيء غيره؛ أي محاولة أخرى من حساب عميل
-- تبقى مرفوضة كما كانت.
-- =====================================================================
begin;

create or replace function public.guard_visit_workflow()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare actor text := my_role();
begin
  -- SQL Editor imports and service-role maintenance have no end-user identity.
  if auth.uid() is null then return new; end if;
  if not can_see_client(new.client_id) then raise exception 'Visit access denied'; end if;
  if not is_staff() then
    if actor = 'client' and tg_op = 'INSERT' and new.visit_type = 'emergency' and new.status = 'draft'
       and new.technician_id is null and new.approved_by is null and new.approved_at is null
       and new.report_no is null and new.crm_ticket_no is null and new.quote_url is null then
      -- allowed: client requesting an emergency visit via request_emergency_visit()
      return new;
    end if;
    raise exception 'Visit access denied';
  end if;
  if actor = 'technician' then
    if tg_op = 'INSERT' and new.technician_id is distinct from auth.uid() then raise exception 'Visit ownership required'; end if;
    if tg_op = 'UPDATE' and not is_visit_technician(old.id) then raise exception 'Visit team membership required'; end if;
    if tg_op = 'INSERT' then
      if new.status <> 'draft' or new.approved_by is not null or new.approved_at is not null
        or new.report_no is not null or new.crm_ticket_no is not null or new.quote_url is not null then
        raise exception 'Technician must create a draft visit';
      end if;
    else
      if old.status not in ('draft','rejected') or new.status not in ('draft','submitted') then
        raise exception 'Only supervisors can approve or reject visits';
      end if;
      if (to_jsonb(new) - array['status','check_out','recommendations','reject_reason'])
        is distinct from (to_jsonb(old) - array['status','check_out','recommendations','reject_reason']) then
        raise exception 'Technician cannot change assignment, CRM or approval fields';
      end if;
    end if;
  end if;
  if new.technician_id is not null and (tg_op='INSERT' or old.technician_id is distinct from new.technician_id or old.client_id is distinct from new.client_id) and not exists (
    select 1 from profiles p join clients c on c.id = new.client_id
    where p.id = new.technician_id and p.role in ('technician','supervisor') and p.active and p.branch = c.branch
  ) then raise exception 'Invalid assigned staff member'; end if;
  if new.contract_id is not null and not exists (
    select 1 from contracts c where c.id = new.contract_id and c.client_id = new.client_id
  ) then raise exception 'Contract belongs to another client'; end if;
  if new.target_asset_id is not null and not exists (
    select 1 from assets a where a.id = new.target_asset_id and a.client_id = new.client_id
  ) then raise exception 'Asset belongs to another client'; end if;
  if new.scheduled_visit_id is not null and not exists (
    select 1 from scheduled_visits s join contracts c on c.id = s.contract_id
    where s.id = new.scheduled_visit_id and c.client_id = new.client_id
      and new.contract_id = c.id and new.visit_type = 'preventive'
      and s.completed_externally_on is null and (actor = 'supervisor' or is_scheduled_technician(s.id))
  ) then raise exception 'Invalid scheduled visit assignment'; end if;
  if new.status = 'approved' then
    if tg_op = 'INSERT' or old.status not in ('submitted','approved') then
      raise exception 'Submit visit before approval';
    end if;
    new.approved_by := auth.uid();
  end if;
  return new;
end $function$;

commit;
