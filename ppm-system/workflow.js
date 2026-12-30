/* Contract planning and fault follow-up. Public attachment storage is unchanged. */
function todayISO(){
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Riyadh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
}
function filterClients(value){
  const query=value.trim().toLocaleLowerCase('ar');let found=0;
  document.querySelectorAll('#clientList [data-search]').forEach(el=>{
    el.hidden=!el.dataset.search.toLocaleLowerCase('ar').includes(query);if(!el.hidden)found++;
  });
  const empty=$('#noClients');if(empty)empty.hidden=found>0;
}
function contractDates(first,end,months){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(first)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||first>end||![1,3,6,12].includes(months))return [];
  const [year,month,day]=first.split('-').map(Number),dates=[];
  for(let i=0;i<=120;i++){
    const anchor=new Date(Date.UTC(year,month-1+i*months,1));
    const last=new Date(Date.UTC(anchor.getUTCFullYear(),anchor.getUTCMonth()+1,0)).getUTCDate();
    anchor.setUTCDate(Math.min(day,last));
    const date=anchor.toISOString().slice(0,10);if(date>end)break;if(dates.length===120)return [];dates.push(date);
  }
  return dates;
}
function scheduleState(row,kitchenTotal){
  if(row.completed_externally_on)return {label:'منفّذة سابقًا',tone:'ok',historical:true};
  const visits=row.visits||[];
  // الوقائية على مستوى الفندق: التقدّم محسوب بعدد المطابخ المعتمدة من إجماليها
  if(kitchenTotal>0){
    const approved=new Set(visits.filter(v=>v.status==='approved'&&v.location_id).map(v=>v.location_id)).size;
    if(approved>=kitchenTotal)return {label:'مكتملة ومعتمدة',tone:'ok',perKitchen:true,done:approved,total:kitchenTotal};
    if(visits.length)return {label:'قيد التنفيذ',tone:'brand',perKitchen:true,done:approved,total:kitchenTotal};
    if(row.due_date<todayISO())return {label:'متأخرة',tone:'danger',perKitchen:true,done:0,total:kitchenTotal};
    if(row.due_date===todayISO())return {label:'مستحقة اليوم',tone:'warning',perKitchen:true,done:0,total:kitchenTotal};
    return {label:'قادمة',tone:'neutral',perKitchen:true,done:0,total:kitchenTotal};
  }
  const v=visits[0];
  if(v)return {label:v.status==='approved'?'مكتملة ومعتمدة':v.status==='submitted'?'بانتظار الاعتماد':'قيد التنفيذ',tone:v.status==='approved'?'ok':'brand',visit:v};
  if(row.due_date<todayISO())return {label:'متأخرة',tone:'danger'};
  if(row.due_date===todayISO())return {label:'مستحقة اليوم',tone:'warning'};
  return {label:'قادمة',tone:'neutral'};
}
async function resolveFault(id){
  if(me.role!=='supervisor')return;
  openSheet(`<div class="sheet-heading"><span class="eyebrow">${tr('متابعة الأعطال')}</span><h2>${tr('إغلاق العطل')}</h2><p class="muted">${tr('وثّق الإجراء المنفذ. يبقى الفحص الأصلي محفوظًا في تقرير الزيارة.')}</p></div>
    <form onsubmit="submitResolution(event,'${id}')"><label for="resolutionNotes">${tr('ما الإجراء الذي تم؟')}</label><textarea id="resolutionNotes" required maxlength="2000" placeholder="${tr('مثال: استبدال القطعة وفحص التشغيل…')}"></textarea><div class="form-actions"><button type="button" class="btn quiet" onclick="closeSheet()">${tr('إلغاء')}</button><button class="btn" type="submit">${tr('تأكيد الإغلاق')}</button></div></form>`);
}
async function submitResolution(event,id){
  event.preventDefault();const notes=$('#resolutionNotes').value.trim();if(!notes)return toast(tr('اكتب إجراء الإغلاق'));
  const button=event.target.querySelector('[type=submit]');button.disabled=true;
  try{
    const {error}=await sb.from('fault_resolutions').insert({visit_item_id:id,resolution_notes:notes,resolved_by:me.id});
    if(error)throw error;closeSheet();toast(tr('أُغلق العطل وحُفظ سجل المعالجة'));await route();
  }catch(e){toast(tr('تعذر الإغلاق: ')+e.message,5000);button.disabled=false;}
}
async function schedulePage(){
  if(me.role==='client')return clientHome();
  if(me.role==='technician'){toast(tr('هذه الصفحة لإدارة الجدولة، متاحة للمشرف فقط'));return location.hash='#/';}
  const clientId=location.hash.split('/')[2]||null;
  const [scheduleResult,contractResult,locationResult]=await Promise.all([
    sb.from('scheduled_visits').select('*,contracts(*,clients(name_ar,name_en)),scheduled_visit_technicians(technician_id),visits!scheduled_visit_id(id,status,location_id)').order('due_date'),
    sb.from('contracts').select('*,clients(name_ar,name_en)').order('end_date'),
    sb.from('locations').select('client_id').eq('archived',false)
  ]);
  if(scheduleResult.error||contractResult.error)throw scheduleResult.error||contractResult.error;
  const rows=(scheduleResult.data||[]).filter(r=>!clientId||r.contracts.client_id===clientId);
  const contracts=(contractResult.data||[]).filter(c=>!clientId||c.client_id===clientId);
  // عدد المطابخ لكل فندق — لحساب تقدّم الوقائية (مطبخ معتمد من إجمالي المطابخ)
  const kitchenCount=new Map();(locationResult.data||[]).forEach(l=>kitchenCount.set(l.client_id,(kitchenCount.get(l.client_id)||0)+1));
  const kt=r=>kitchenCount.get(r.contracts.client_id)||0;
  window._scheduleRows=rows;
  const overdue=rows.filter(r=>scheduleState(r,kt(r)).tone==='danger').length;
  const upcoming=rows.filter(r=>!r.visits?.length&&!r.completed_externally_on&&r.due_date>=todayISO()&&r.due_date<=reminderEnd()).length;
  const showAll=window._scheduleShowAll===true;
  const today=new Date(todayISO()+'T12:00:00Z');
  const rangeStart=new Date(today);rangeStart.setUTCMonth(rangeStart.getUTCMonth()-2);
  const rangeEnd=new Date(today);rangeEnd.setUTCMonth(rangeEnd.getUTCMonth()+2);
  const rangeStartISO=rangeStart.toISOString().slice(0,10),rangeEndISO=rangeEnd.toISOString().slice(0,10);
  const visibleRows=showAll?rows:rows.filter(r=>r.due_date>=rangeStartISO&&r.due_date<=rangeEndISO);
  const hiddenCount=rows.length-visibleRows.length;
  let body=`<section class="dashboard-hero"><div><span class="eyebrow">${tr('جدولة الصيانة الوقائية')}</span><h2>${tr('خطة الصيانة الوقائية')}</h2><p>${tr('جدول الزيارات حسب العميل، وكلّف فريق التنفيذ، وراجع سجل الزيارات.')}</p></div>${me.role==='supervisor'?`<button class="btn hero-action" onclick="newContract('${clientId||''}')">${tr('+ خطة وقائية جديدة')}</button>`:''}</section>
    <div class="kpi"><div class="b"><span class="metric-icon">${icon('calendar')}</span><div class="n">${contracts.length}</div><div class="muted">${tr('خطة وقائية')}</div></div><div class="b"><span class="metric-icon danger">${icon('calendar')}</span><div class="n">${overdue}</div><div class="muted">${tr('زيارة متأخرة لم تبدأ')}</div></div><div class="b"><span class="metric-icon">${icon('check')}</span><div class="n">${upcoming}</div><div class="muted">${tr('زيارة خلال')} ${preferences.reminder_days} ${tr('أيام')}</div></div></div>
    <div class="card"><div class="spread"><h3>${tr('جدول الزيارات')}</h3><select id="scheduleFilter" aria-label="${tr('تصفية الزيارات')}" class="compact-select" onchange="filterSchedule(this.value)"><option value="all">${tr('كل الزيارات')}</option><option value="danger">${tr('المتأخرة')}</option><option value="upcoming">${tr('القادمة والمستحقة')}</option><option value="done">${tr('المكتملة')}</option></select></div>
    <p class="muted" style="margin-top:4px">${showAll?tr('عرض كل الزيارات.'):tr('الزيارات من شهرين قبل اليوم إلى شهرين بعده.')} ${!showAll&&hiddenCount?`<a href="#" onclick="toggleScheduleRange();return false">${tr('إظهار كل الزيارات (+')}${hiddenCount})</a>`:showAll?`<a href="#" onclick="toggleScheduleRange();return false">${tr('إظهار الزيارات القريبة فقط')}</a>`:''}</p>
    <div class="list" style="margin-top:16px">${visibleRows.map(r=>{
      const total=kt(r),state=scheduleState(r,total),v=state.visit;
      const canStart=me.role==='supervisor'||scheduledForMe(r);
      const dateTile=`<span class="date-tile"><strong>${r.due_date.slice(8)}</strong><small>${r.due_date.slice(0,7)}</small></span>`;
      const head=`<span class="body"><span class="t">${esc(clientName(r.contracts.clients))}</span><span class="s">${fmt(r.due_date)}${state.historical?' · '+tr('نُفّذت')+' '+fmt(r.completed_externally_on):''}${state.perKitchen?' · '+state.done+' '+tr('من')+' '+total+' '+tr('مطابخ'):''}${r.external_notes?' · '+esc(r.external_notes):''}</span></span><span class="status-tag ${state.tone}">${tr(state.label)}</span>`;
      // الوقائية على مستوى الفندق: الدخول من شاشة المطابخ (زيارة/تقرير لكل مطبخ)
      if(state.perKitchen){
        const dataAttr=state.historical||state.tone==='ok'?'done':state.done?'progress':state.tone==='danger'?'danger':'upcoming';
        const actions=state.historical?`<span class="muted">${tr('مسجّلة خارج النظام')}</span>`:canStart?`<div class="row"><button class="btn quiet sm" onclick="previewScheduleAssets('${r.id}')">${tr('عرض الأجهزة')}</button><button class="btn sm" onclick="openScheduleKitchens('${r.id}','${r.contracts.client_id}')">${tr('المطابخ')}</button>${me.role==='supervisor'&&!state.done?`<button class="btn quiet sm" onclick="recordPreviousVisit('${r.id}')">${tr('نُفّذت سابقًا')}</button>`:''}</div>`:`<span class="muted">${tr('مكلّفة لفني آخر')}</span>`;
        return `<div class="item schedule-item" data-schedule="${dataAttr}">${dateTile}${head}${actions}</div>`;
      }
      const destination=v?(v.status==='approved'?'report':v.status==='submitted'&&me.role==='supervisor'?'review':'visit'):null;
      return `<div class="item schedule-item" data-schedule="${state.historical?'done':v?(v.status==='approved'?'done':'progress'):state.tone==='danger'?'danger':'upcoming'}">${dateTile}${head}${state.historical?`<span class="muted">${tr('مسجّلة خارج النظام')}</span>`:v?`<div class="row"><a class="btn quiet sm" href="#/${destination}/${v.id}">${tr('فتح الزيارة')}</a>${me.role==='supervisor'&&['draft','rejected'].includes(v.status)?`<button class="btn quiet sm" style="color:var(--down)" onclick="resetScheduledVisit('${v.id}')">${tr('إرجاعها لم تبدأ')}</button>`:''}</div>`:canStart?`<div class="row"><button class="btn quiet sm" onclick="previewScheduleAssets('${r.id}')">${tr('عرض الأجهزة')}</button><button class="btn sm" onclick="startVisit('${r.contracts.client_id}','${r.id}','${r.contract_id}')">${tr('بدء الزيارة')}</button>${me.role==='supervisor'?`<button class="btn quiet sm" onclick="recordPreviousVisit('${r.id}')">${tr('نُفّذت سابقًا')}</button>`:''}</div>`:`<span class="muted">${tr('مكلّفة لفني آخر')}</span>`}</div>`;
    }).join('')}</div><p class="empty" id="emptySchedule" ${visibleRows.length?'hidden':''}>${rows.length&&!showAll?tr('لا توجد زيارات ضمن هذا المدى.'):tr('لا توجد زيارات مطابقة. أضف خطة وقائية باسم العميل.')}</p></div>
    <div class="card"><h3>${tr('خطط العملاء وتقدم التنفيذ')}</h3><div class="list" style="margin-top:16px">${contracts.map(c=>{
      const related=rows.filter(r=>r.contract_id===c.id),done=related.filter(r=>{const s=scheduleState(r,kt(r));return s.historical||s.tone==='ok';}).length;
      const total=related.length||c.visits_planned||0,pct=total?Math.round(done/total*100):0;
      return `<div class="contract-card"><div class="spread"><a href="#/client/${c.client_id}"><strong>${esc(clientName(c.clients))}</strong></a><span class="status-tag ${c.end_date&&c.end_date<todayISO()?'neutral':'brand'}">${c.end_date&&c.end_date<todayISO()?tr('منتهي'):tr('خطة وقائية')}</span></div><p class="muted">${esc(tr(c.frequency||'بدون دورية'))}<br>${fmt(c.start_date)} — ${fmt(c.end_date)}</p><div class="spread"><span>${tr('زيارات منفّذة')}</span><strong>${done} ${tr('من')} ${total}</strong></div><div class="rail"><span style="width:${pct}%"></span></div>${!related.length?`<p class="muted">${tr('لا توجد مواعيد لهذه الخطة بعد.')}</p>${me.role==='supervisor'?`<button class="btn quiet sm" onclick="planExistingContract('${c.id}')">${tr('جدولة الزيارات')}</button>`:''}`:''}</div>`;
    }).join('')||`<p class="empty">${tr('لا توجد خطط وقائية بعد.')}</p>`}</div></div>`;
  window._contracts=contracts;shell(tr('جدولة الوقائية'),body);
}
function filterSchedule(value){
  let count=0;document.querySelectorAll('[data-schedule]').forEach(el=>{el.hidden=value!=='all'&&el.dataset.schedule!==value;if(!el.hidden)count++;});
  $('#emptySchedule').hidden=count>0;
}
function toggleScheduleRange(){
  window._scheduleShowAll=!window._scheduleShowAll;
  schedulePage();
}
function scheduledForMe(row){
  const team=row.scheduled_visit_technicians||[];
  return team.length?team.some(t=>t.technician_id===me.id):!row.technician_id||row.technician_id===me.id;
}
function technicianFields(selected=[]){
  return `<fieldset class="team-picker"><legend>${tr('فريق الزيارة الوقائية')}</legend><p class="muted">${tr('اختر فنيًا واحدًا أو أكثر. يعمل الفريق على الزيارة نفسها.')}</p>${(window._technicians||[]).map((t,i)=>`<label class="team-option"><input type="checkbox" name="assignedTech" value="${t.id}" ${selected.includes(t.id)||(!selected.length&&i===0)?'checked':''}><span>${esc(personName(t))}</span></label>`).join('')||`<p class="empty">${tr('لا يوجد فنيون مفعّلون في الفرع.')}</p>`}</fieldset>`;
}
function selectedTechnicians(){return [...document.querySelectorAll('[name=assignedTech]:checked')].map(el=>el.value);}
async function newContract(clientId=''){
  const [clients,technicians]=await Promise.all([sb.from('clients').select('id,name_ar,name_en').order('name_ar'),sb.from('profiles').select('id,full_name,full_name_en,full_name_en_auto').eq('role','technician').eq('active',true)]);
  if(clients.error||technicians.error)return toast(tr('تعذر تحميل العملاء والفنيين'));
  window._technicians=technicians.data||[];
  openSheet(`<div class="sheet-heading"><span class="eyebrow">${tr('تخطيط الصيانة الوقائية')}</span><h2>${tr('خطة وقائية باسم العميل')}</h2><p class="muted">${tr('لا تحتاج رقم عقد. اختر الفترة والفريق، وحدّد الزيارات التي نُفّذت قبل استخدام النظام.')}</p></div><form onsubmit="saveContract(event)"><label for="contractClient">${tr('العميل')}</label><select id="contractClient" required>${(clients.data||[]).map(c=>`<option value="${c.id}" ${c.id===clientId?'selected':''}>${esc(clientName(c))}</option>`).join('')}</select><div class="grid2"><div><label for="contractStart">${tr('بداية فترة الصيانة')}</label><input type="date" id="contractStart" value="${todayISO()}" required oninput="$('#firstVisit').value=this.value;refreshHistoryOptions()"></div><div><label for="contractEnd">${tr('نهاية فترة الصيانة')}</label><input type="date" id="contractEnd" required oninput="refreshHistoryOptions()"></div></div>${planningFields()}<div id="previousVisits"></div><div class="form-actions"><button class="btn quiet" type="button" onclick="closeSheet()">${tr('إلغاء')}</button><button class="btn" type="submit">${tr('حفظ خطة الزيارات')}</button></div></form>`);
}
function planningFields(){
  return `<div class="grid2"><div><label for="firstVisit">${tr('أول موعد في الخطة')}</label><input type="date" id="firstVisit" required value="${todayISO()}" oninput="refreshHistoryOptions()"></div><div><label for="frequency">${tr('الدورية')}</label><select id="frequency" onchange="refreshHistoryOptions()">${[[1,tr('شهري')],[3,tr('ربع سنوي')],[6,tr('نصف سنوي')],[12,tr('سنوي')]].map(([n,l])=>`<option value="${n}" ${n===preferences.default_frequency?'selected':''}>${l}</option>`).join('')}</select></div></div>${technicianFields()}`;
}
function previousValues(){
  return [...document.querySelectorAll('.history-entry')].filter(el=>el.querySelector('[type=checkbox]').checked).map(el=>({due_date:el.dataset.due,completed_on:el.querySelector('[type=date]').value,notes:el.querySelector('[type=text]').value}));
}
function refreshHistoryOptions(){
  const container=$('#previousVisits');if(!container)return;
  const existing=new Map(previousValues().map(p=>[p.due_date,p]));
  const end=$('#contractEnd')?.value||window._planningEnd;
  const dates=contractDates($('#firstVisit').value,end||'',+$('#frequency').value);
  const past=dates.filter(d=>d<=todayISO());
  container.innerHTML=dates.length?`<div class="history-planning"><h3>${dates.length} ${tr('زيارة في الخطة')}</h3><p class="muted">${tr('هل نُفّذت زيارة قبل استخدام النظام؟ علّم موعدها وأدخل التاريخ الفعلي. المواعيد غير المحدّدة تبقى مستحقة.')}</p>${past.map(d=>{
    const prev=existing.get(d);return `<div class="history-entry" data-due="${d}"><label class="team-option"><input type="checkbox" ${prev?'checked':''} onchange="this.closest('.history-entry').querySelector('.history-fields').hidden=!this.checked"><span>${tr('نُفّذت زيارة موعد')} ${fmt(d)}</span></label><div class="history-fields" ${prev?'':'hidden'}><label>${tr('تاريخ التنفيذ الفعلي')}</label><input type="date" value="${prev?.completed_on||d}" max="${todayISO()}"><label>${tr('ملاحظات الزيارة السابقة')}</label><input type="text" maxlength="2000" value="${esc(prev?.notes||'')}" placeholder="${tr('مثال: زيارة منفّذة قبل تشغيل النظام')}"></div></div>`;
  }).join('')||`<p class="muted">${tr('كل مواعيد هذه الخطة قادمة.')}</p>`}</div>`:'';
}
async function saveContract(event){
  event.preventDefault();const start=$('#contractStart').value,end=$('#contractEnd').value,first=$('#firstVisit').value;
  if(start>end||first<start||first>end)return toast(tr('تأكد أن أول موعد داخل فترة الصيانة'));
  const frequency=$('#frequency'),dates=contractDates(first,end,+frequency.value),team=selectedTechnicians();
  if(!dates.length)return toast(tr('تأكد من المواعيد؛ الحد الأقصى 120 زيارة للخطة'));
  if(!team.length)return toast(tr('اختر فنيًا واحدًا على الأقل'));
  const previous=previousValues();if(previous.some(p=>!p.completed_on||p.completed_on>todayISO()||p.completed_on<start||p.completed_on>end))return toast(tr('تأكد من تواريخ تنفيذ الزيارات السابقة'));
  const button=event.target.querySelector('[type=submit]');button.disabled=true;
  try{
    const {error}=await sb.rpc('create_preventive_plan',{p_client_id:$('#contractClient').value,
      p_start_date:start,p_end_date:end,p_frequency:frequency.options[frequency.selectedIndex].text,
      p_technician_ids:team,p_dates:dates,p_previous:previous});
    if(error)throw error;closeSheet();toast(isEn()?`Plan saved; ${dates.length} visits scheduled`:`حُفظت الخطة وجُدولت ${dates.length} زيارة`);await route();
  }catch(e){toast(tr('تعذر الحفظ: ')+e.message,5000);button.disabled=false;}
}
async function planExistingContract(id){
  const c=window._contracts.find(c=>c.id===id);
  if(!c?.start_date||!c.end_date)return toast(tr('حدّد بداية ونهاية فترة الصيانة أولًا'));
  const {data,error}=await sb.from('profiles').select('id,full_name,full_name_en,full_name_en_auto').eq('role','technician').eq('active',true);
  if(error)return toast(tr('تعذر تحميل الفنيين'));window._technicians=data;window._planningEnd=c.end_date;
  openSheet(`<h2>${tr('جدولة وقائية')} · ${esc(clientName(c.clients))}</h2><p class="muted">${fmt(c.start_date)} — ${fmt(c.end_date)}</p><form onsubmit="saveExistingSchedule(event,'${id}')">${planningFields()}<div id="previousVisits"></div><div class="form-actions"><button class="btn quiet" type="button" onclick="closeSheet()">${tr('إلغاء')}</button><button class="btn" type="submit">${tr('حفظ المواعيد')}</button></div></form>`);
  $('#firstVisit').value=c.start_date;refreshHistoryOptions();
}
async function saveExistingSchedule(event,id){
  event.preventDefault();const c=window._contracts.find(c=>c.id===id),first=$('#firstVisit').value;
  if(first<c.start_date||first>c.end_date)return toast(tr('أول موعد يجب أن يكون داخل فترة الصيانة'));
  const dates=contractDates(first,c.end_date,+$('#frequency').value),team=selectedTechnicians();
  if(!dates.length||!team.length)return toast(tr('اختر الفنيين وحدّد مواعيد صالحة'));
  const button=event.target.querySelector('[type=submit]');button.disabled=true;
  try{
    const {error}=await sb.rpc('schedule_existing_plan',{p_contract_id:id,p_technician_ids:team,p_dates:dates,p_previous:previousValues()});
    if(error)throw error;closeSheet();toast(tr('حُفظ جدول الزيارات'));await route();
  }catch(e){toast(tr('تعذر الجدولة: ')+e.message,5000);button.disabled=false;}
}
async function recordPreviousVisit(id){
  const row=window._scheduleRows.find(r=>r.id===id);if(!row||me.role!=='supervisor')return;
  openSheet(`<div class="sheet-heading"><span class="eyebrow">${tr('زيارة وقائية منفّذة خارج النظام')}</span><h2>${esc(clientName(row.contracts.clients))}</h2><p class="muted">${tr('موعد الخطة: ')}${fmt(row.due_date)}${tr('. ستُحتسب الزيارة منفّذة دون إنشاء تقرير أو نتائج فحص غير مسجّلة.')}</p></div><form onsubmit="savePreviousVisit(event,'${id}')"><label for="previousDate">${tr('تاريخ التنفيذ الفعلي')}</label><input id="previousDate" type="date" required min="${row.contracts.start_date}" max="${todayISO()<row.contracts.end_date?todayISO():row.contracts.end_date}" value="${row.due_date<=todayISO()?row.due_date:todayISO()}"><label for="previousNotes">${tr('ملاحظات')}</label><textarea id="previousNotes" maxlength="2000" placeholder="${tr('تفاصيل الزيارة السابقة، إن توفرت')}"></textarea><div class="form-actions"><button class="btn quiet" type="button" onclick="closeSheet()">${tr('إلغاء')}</button><button class="btn" type="submit">${tr('تسجيل الزيارة السابقة')}</button></div></form>`);
}
async function savePreviousVisit(event,id){
  event.preventDefault();const button=event.target.querySelector('[type=submit]');button.disabled=true;
  try{
    const {error}=await sb.rpc('record_previous_preventive_visit',{p_schedule_id:id,p_completed_on:$('#previousDate').value,p_notes:$('#previousNotes').value});
    if(error)throw error;closeSheet();toast(tr('سُجّلت الزيارة السابقة واحتُسبت في تقدم الخطة'));await route();
  }catch(e){toast(tr('تعذر التسجيل: ')+e.message,5000);button.disabled=false;}
}
async function previewScheduleAssets(scheduleId){
  const row=(window._scheduleRows||[]).find(r=>r.id===scheduleId);if(!row)return;
  const clientId=row.contracts.client_id;
  const {data:assets=[],error}=await sb.from('assets').select('*').eq('client_id',clientId).eq('active',true).order('asset_no');
  if(error)return toast(tr('تعذر تحميل الأجهزة: ')+error.message);
  const byCat=CATS.map(k=>[k,assets.filter(a=>a.category===k).length]).filter(x=>x[1]);
  openSheet(`<h2>${esc(clientName(row.contracts.clients))}</h2>
    <p class="muted">${tr('معاينة قبل بدء الزيارة — ')}${assets.length} ${tr('جهازاً')}</p>
    <div class="row" style="margin:8px 0">${byCat.map(([k,n])=>`<span class="pill">${categoryLabel(k)} ${n}</span>`).join('')}</div>
    <div class="list" style="margin-top:10px">${assets.map(a=>`
      <div class="item"><span class="edge" style="background:var(--brand)"></span>
        <span class="body"><span class="t">${esc(assetName(a))}</span>
        <span class="s">${esc(a.asset_no)} · ${esc(categoryLabel(a.category))}${assetLocation(a)?' · '+esc(assetLocation(a)):''}</span></span></div>`).join('')||`<p class="empty">${tr('لا توجد أجهزة مسجّلة لهذا العميل.')}</p>`}</div>`);
}
async function resetScheduledVisit(visitId){
  if(me.role!=='supervisor')return;
  if(!confirm(tr('سيُحذف سجل بدء هذه الزيارة (وأي فحوصات وصور سُجّلت فيها) وترجع الحالة لم تبدأ. متابعة؟')))return;
  const {error}=await sb.rpc('admin_delete_visit',{p_visit_id:visitId});
  if(error)return toast(tr('تعذر الإرجاع: ')+error.message);
  toast(tr('رجعت الزيارة لحالة لم تبدأ'));await route();
}
async function chooseVisitTeam(clientId,scheduleId=null){
  const {data,error}=await sb.from('profiles').select('id,full_name,full_name_en,full_name_en_auto').eq('role','technician').eq('active',true);
  if(error)return toast(tr('تعذر تحميل الفنيين'));window._technicians=data;
  openSheet(`<h2>${tr('فريق الزيارة الوقائية')}</h2><form onsubmit="beginTeamVisit(event,'${clientId}',${scheduleId?`'${scheduleId}'`:'null'})">${technicianFields(me.role==='technician'?[me.id]:[])}<div class="form-actions"><button type="button" class="btn quiet" onclick="closeSheet()">${tr('إلغاء')}</button><button type="submit" class="btn">${tr('بدء زيارة الفريق')}</button></div></form>`);
}
async function beginTeamVisit(event,clientId,scheduleId=null){
  event.preventDefault();const team=selectedTechnicians();if(!team.length)return toast(tr('اختر فنيًا واحدًا على الأقل'));
  const button=event.target.querySelector('[type=submit]');button.disabled=true;
  try{const {data,error}=await sb.rpc('start_preventive_visit',{p_client_id:clientId,p_technician_ids:team,...(scheduleId?{p_schedule_id:scheduleId}:{})});if(error)throw error;closeSheet();location.hash='#/visit/'+data;}
  catch(e){toast(tr('تعذر البدء: ')+e.message);button.disabled=false;}
}

async function showResolutionHistory(){
  if(me.role!=='supervisor')return;
  const {data,error}=await sb.from('fault_resolutions')
    .select('*,resolver:profiles!resolved_by(full_name,full_name_en,full_name_en_auto),visit_items!inner(assets(name_ar,name_en,asset_no),visits!inner(clients(name_ar,name_en)))')
    .order('resolved_at',{ascending:false}).limit(50);
  if(error)return toast(tr('تعذر تحميل سجل الإغلاق: ')+error.message);
  openSheet(`<div class="sheet-heading"><span class="eyebrow">${tr('آخر 50 إجراء')}</span><h2>${tr('سجل إغلاق الأعطال')}</h2></div><div class="list">${(data||[]).map(r=>`<article class="contract-card"><div class="spread"><strong>${esc(r.visit_items?.assets?assetName(r.visit_items.assets):tr('جهاز'))}</strong><span class="status-tag ok">${tr('تم الإغلاق')}</span></div><p class="muted">${esc(r.visit_items?.visits?.clients?clientName(r.visit_items.visits.clients):'')} · ${esc(r.visit_items?.assets?.asset_no||'')}</p><p>${esc(r.resolution_notes)}</p><small class="muted">${fmt(r.resolved_at)} · ${esc(r.resolver?personName(r.resolver):tr('المشرف'))}</small></article>`).join('')||`<p class="empty">${tr('لا توجد إجراءات إغلاق مسجلة بعد.')}</p>`}</div><div class="form-actions"><button class="btn quiet" onclick="closeSheet()">${tr('إغلاق')}</button></div>`);
}
