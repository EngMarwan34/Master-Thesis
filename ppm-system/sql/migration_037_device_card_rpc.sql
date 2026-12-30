-- بطاقة الجهاز: أي موظف (فني/مشرف) يمسح باركود جهاز فيرى صورته المرجعية وحالته بحسب آخر فحص،
-- دون أن يكون معيّنًا على زيارة أو صاحب صلاحية على الفندق/الفرع. للقراءة فقط.
create or replace function public.device_card(p_code text default null, p_asset_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ids uuid[];
  a assets%rowtype;
  v_client jsonb;
  v_loc jsonb;
  v_last jsonb;
  v_hist jsonb;
  v_code text := nullif(btrim(coalesce(p_code,'')),'');
begin
  if not is_staff() then
    raise exception 'not allowed' using errcode='42501';
  end if;

  if p_asset_id is not null then
    select array_agg(id) into v_ids from assets where id=p_asset_id and active;
  elsif v_code is not null then
    select array_agg(id) into v_ids from (select id from assets where active and qr_code=v_code limit 10) q;
    if v_ids is null then
      select array_agg(id) into v_ids from (select id from assets where active and asset_no=v_code order by created_at limit 10) q;
    end if;
  end if;

  if v_ids is null or array_length(v_ids,1) is null then
    return jsonb_build_object('found',false);
  end if;

  if array_length(v_ids,1) > 1 then
    return jsonb_build_object('found',true,'matches',(
      select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'asset_no',x.asset_no,'name_ar',x.name_ar,'name_en',x.name_en,
               'client_name_ar',c.name_ar,'client_name_en',c.name_en) order by c.name_ar),'[]'::jsonb)
      from assets x join clients c on c.id=x.client_id where x.id = any(v_ids)));
  end if;

  select * into a from assets where id=v_ids[1];
  select jsonb_build_object('id',c.id,'name_ar',c.name_ar,'name_en',c.name_en) into v_client from clients c where c.id=a.client_id;
  select jsonb_build_object('id',l.id,'name',l.name,'name_en',l.name_en) into v_loc from locations l where l.id=a.location_id;

  select jsonb_build_object(
      'item_id',i.id,'condition',i.condition,
      'notes_ar',i.notes_ar,'notes_en',i.notes_en,'technician_notes',i.technician_notes,
      'parts_ar',i.parts_ar,'parts_en',i.parts_en,'parts_needed_text',i.parts_needed_text,
      'visit_id',v.id,'visit_date',v.visit_date,'visit_type',v.visit_type,'status',v.status,'report_no',v.report_no,
      'technician',(select jsonb_build_object('full_name',p.full_name,'full_name_en',p.full_name_en,'full_name_en_auto',p.full_name_en_auto)
                    from profiles p where p.id = coalesce(i.performed_by, v.technician_id)),
      'photos',(select coalesce(jsonb_agg(jsonb_build_object('url',ph.url,'type',ph.type) order by ph.taken_at),'[]'::jsonb)
                from photos ph where ph.visit_item_id=i.id and not coalesce(ph.hidden,false)),
      'open_fault',(i.condition in ('يحتاج قطع غيار','يحتاج صيانة','متوقف عن العمل')
                    and not exists(select 1 from fault_resolutions fr where fr.visit_item_id=i.id)),
      'resolved',(select jsonb_build_object('resolved_at',fr.resolved_at,'notes',fr.resolution_notes)
                  from fault_resolutions fr where fr.visit_item_id=i.id)
    ) into v_last
  from visit_items i join visits v on v.id=i.visit_id
  where i.asset_id=a.id and v.status in ('submitted','approved')
  order by v.visit_date desc, v.created_at desc, i.created_at desc, i.id desc
  limit 1;

  select coalesce(jsonb_agg(h),'[]'::jsonb) into v_hist from (
    select jsonb_build_object('condition',i.condition,'visit_date',v.visit_date,'visit_id',v.id,'visit_type',v.visit_type,'status',v.status) h
    from visit_items i join visits v on v.id=i.visit_id
    where i.asset_id=a.id and v.status in ('submitted','approved')
    order by v.visit_date desc, v.created_at desc, i.created_at desc, i.id desc
    limit 8) q;

  return jsonb_build_object('found',true,
    'asset',jsonb_build_object('id',a.id,'asset_no',a.asset_no,'qr_code',a.qr_code,'name_ar',a.name_ar,'name_en',a.name_en,
        'category',a.category,'brand',a.brand,'model',a.model,'serial_no',a.serial_no,'base_photo_url',a.base_photo_url,
        'location_text',a.location_text,'location_text_en',a.location_text_en,'client_id',a.client_id,'location_id',a.location_id),
    'client',v_client,'kitchen',v_loc,
    'can_open',can_see_client(a.client_id),
    'last',v_last,'history',v_hist);
end $$;

revoke all on function public.device_card(text,uuid) from public, anon;
grant execute on function public.device_card(text,uuid) to authenticated;
