const $=s=>document.querySelector(s),sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
try{document.documentElement.dataset.theme=localStorage.getItem('portal-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme)document.documentElement.dataset.theme=e.data.portalTheme})
const toast=(m,o)=>window.notify?notify(m,o):alert(m)
const INV=['لم تصدر','صدرت','مدفوعة جزئيًا','مدفوعة'],DEV=['بانتظار التوريد','قيد التنفيذ','تم الإصلاح','متوقف']
const invCls=s=>s==='مدفوعة'?'b-ok':s==='لم تصدر'?'b-bad':'b-warn',itCls=s=>s==='تم التوريد'?'b-ok':s==='توريد جزئي'?'b-warn':'b-mute'
const devCls=s=>s==='تم الإصلاح'?'b-ok':s==='متوقف'?'b-bad':s==='قيد التنفيذ'?'b-info':'b-mute'
const money=n=>n==null||n===''?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2})
const STEPS=[['issued','تم إصدار أمر الشراء'],['ordered_at','تم طلب القطع'],['arrived_at','وصلت القطع'],['delivered_at','تم تسليم القطع'],['installed_at','تم التركيب'],['invoiced_at','تم إصدار الفاتورة'],['paid_at','تم سداد قيمة أمر الشراء']]
const stepDate=(p,k)=>k==='issued'?(p.po_date||p.created_at||'مُصدر'):k==='delivered_at'?(p.delivered_at||p.installed_at):p[k]
const isDone=(p,k)=>k==='issued'||(k==='delivered_at'?!!(p.delivered_at||p.installed_at):!!p[k])
const stage=p=>{let n=1;for(let i=1;i<STEPS.length;i++)if(isDone(p,STEPS[i][0]))n=i+1;else break;return n}
const stageBadge=p=>{const n=stage(p);return '<span class="badge '+(n===STEPS.length?'b-ok':n===1?'b-mute':'b-info')+'">'+(n===STEPS.length?'✓ ':'')+STEPS[n-1][1]+'</span>'}
const num=v=>v===''||v==null?0:Number(v)
const stOf=(q,s)=>s>=q&&q>0?'تم التوريد':s>0?'توريد جزئي':'لم يتم التوريد'
let customers=[],pos=[],items=[],poAssets=[],q=''
const route=()=>{const h=location.hash.slice(1).split('=');return {k:h[0],id:h[1]}}
function go(h){location.hash=h}
addEventListener('hashchange',render)
async function guard(p){const r=await p;if(r.error){if(/permission|policy|denied/i.test(r.error.message||''))$('#app').innerHTML='<p class="empty">ليست لديك صلاحية على هذا القسم.</p>';throw r.error}return r.data||[]}
function dlg(html,onsubmit){$('#dform').innerHTML=html+'<div class="acts2"><button type="button" id="cx">إلغاء</button><button class="primary" id="sv" type="submit">حفظ</button></div>'
  $('#dlg').showModal();$('#cx').onclick=()=>$('#dlg').close()
  $('#dform').onsubmit=async e=>{e.preventDefault();const b=$('#sv');b.disabled=true;try{await onsubmit(new FormData($('#dform')));$('#dlg').close();toast('تم الحفظ')}catch(err){toast('تعذر: '+(err.message||err))}finally{b.disabled=false}}}
async function loadAll(){[customers,pos,items,poAssets]=await Promise.all([guard(sb.from('po_customers').select('*').order('name')),guard(sb.from('purchase_orders').select('id,customer_id,po_no,po_date,amount,invoice_status,invoice_no,notes,ordered_at,arrived_at,eta_days,installed_at,invoiced_at,paid_at,delivered_at,assigned_tech').order('po_date',{ascending:false})),guard(sb.from('po_items').select('id,po_id,status,lead_time_days,qty,description')),guard(sb.from('po_assets').select('po_id,assets(name_ar,asset_no)'))])}
async function render(){
  try{await loadAll()}catch(e){return}
  const r=route()
  if(r.k==='p'&&pos.find(x=>x.id===r.id))return orderPage(r.id)
  if(r.k==='c'&&customers.find(x=>x.id===r.id))return customerPage(r.id)
  home()}

/* ---------- لوحة التتبع ---------- */
let stg=0,otab=null
const dd=d=>Math.floor((Date.parse(today()+'T00:00:00Z')-Date.parse(d+'T00:00:00Z'))/864e5)
const etaOf=p=>p.ordered_at&&p.eta_days?addDays(p.ordered_at,p.eta_days):null
const cname=id=>(customers.find(c=>c.id===id)||{}).name||''
function alertsList(){
  const a=[]
  pos.forEach(p=>{if(p.paid_at)return
    const e=etaOf(p),st=stage(p)
    if(e&&!p.arrived_at&&e<today())a.push({sev:3,d:dd(e),p,t:'تأخر وصول القطع '+dd(e)+' يوم',ic:'⏰'})
    else if(!e||p.arrived_at){const late=items.filter(i=>i.po_id===p.id&&i.status!=='تم التوريد'&&i.lead_time_days!=null&&p.po_date&&addDays(p.po_date,i.lead_time_days)<today())
      if(late.length&&st<5)a.push({sev:2,d:dd(addDays(p.po_date,Math.min(...late.map(i=>i.lead_time_days)))),p,t:late.length+' بند تجاوز مدة التوريد',ic:'📦'})}
    if(p.installed_at&&!p.invoiced_at&&dd(p.installed_at)>=7)a.push({sev:2,d:dd(p.installed_at),p,t:'تم التركيب منذ '+dd(p.installed_at)+' يوم ولم تصدر الفاتورة',ic:'🧾'})
    if(p.invoiced_at&&dd(p.invoiced_at)>=30)a.push({sev:dd(p.invoiced_at)>=60?3:2,d:dd(p.invoiced_at),p,t:'فاتورة صدرت منذ '+dd(p.invoiced_at)+' يوم ولم تُسدَّد',ic:'💰'})
    if(st===1&&p.po_date&&dd(p.po_date)>=14)a.push({sev:1,d:dd(p.po_date),p,t:'لم تُطلب القطع منذ '+dd(p.po_date)+' يوم من إصدار الأمر',ic:'⏳'})})
  return a.sort((x,y)=>y.sev-x.sev||y.d-x.d)}
function dashHTML(){
  if(!pos.length)return '<div id="dash"></div>'
  const open=pos.filter(p=>!p.paid_at),unpaid=open.reduce((s,p)=>s+num(p.amount),0),al=alertsList()
  const waitInv=pos.filter(p=>p.installed_at&&!p.invoiced_at).length
  const kp=[['أوامر مفتوحة',open.length,''],['قيمة غير مسددة (ر.س)',Math.round(unpaid),''],['تنبيهات تحتاج متابعة',al.length,al.length?'warn':''],['مركّبة بانتظار الفاتورة',waitInv,'']]
  const cnt=STEPS.map((_,i)=>pos.filter(p=>stage(p)===i+1).length),mx=Math.max(1,...cnt)
  const byC=customers.map(c=>({c,v:pos.filter(p=>p.customer_id===c.id&&!p.paid_at).reduce((s,p)=>s+num(p.amount),0),n:pos.filter(p=>p.customer_id===c.id&&!p.paid_at).length})).filter(x=>x.n).sort((a,b)=>b.v-a.v)
  const mc=Math.max(1,...byC.map(x=>x.v))
  return '<div id="dash"><div class="stats">'+kp.map(([l,v,c])=>'<div class="stat '+c+'"><b><number-flow data-v="'+v+'">'+v+'</number-flow></b><span>'+l+'</span></div>').join('')+'</div>'
   +'<div class="dgrid"><div class="card"><h3>مراحل أوامر الشراء <small class="hint">اضغط مرحلة لتصفية القائمة</small></h3><div class="funnel">'
   +STEPS.map(([k,l],i)=>'<button class="frow'+(stg===i+1?' on':'')+'" data-tip="'+esc(cnt[i]?pos.filter(p=>stage(p)===i+1).slice(0,6).map(p=>p.po_no).join('، ')+(cnt[i]>6?' …':''):'لا توجد أوامر')+'" data-stg="'+(i+1)+'"><span>'+l+'</span><i style="width:'+Math.max(cnt[i]?6:0,cnt[i]/mx*100)+'%"></i><b>'+cnt[i]+'</b></button>').join('')+'</div></div>'
   +'<div class="card"><h3>المبالغ غير المسددة حسب العميل</h3><div class="funnel">'+(byC.length?byC.map(x=>'<button class="frow" data-tip="'+x.n+' أمر غير مسدد" data-gc="'+x.c.id+'"><span>'+esc(x.c.name)+'</span><i style="width:'+Math.max(6,x.v/mc*100)+'%;background:var(--brand)"></i><b>'+money(x.v)+'</b></button>').join(''):'<p class="hint">لا توجد مبالغ معلّقة.</p>')+'</div></div></div>'
   +'<div class="card"><h3>تنبيهات ذكية'+(al.length?' <span class="badge b-bad">'+al.length+'</span>':'')+'</h3>'+(al.length?'<div class="alerts">'+al.slice(0,8).map(x=>'<button class="alert s'+x.sev+'" data-gp="'+x.p.id+'"><span>'+x.ic+'</span><b>'+esc(cname(x.p.customer_id))+' · <span dir="ltr">'+esc(x.p.po_no)+'</span></b><small>'+x.t+'</small></button>').join('')+(al.length>8?'<p class="hint">و '+(al.length-8)+' تنبيهات أخرى…</p>':'')+'</div>':'<p class="hint">لا توجد تأخيرات الآن. كل الأوامر ضمن الجدول المتوقع ✓</p>')+'</div>'
   +'<div class="sec"><h2>كل أوامر الشراء'+(stg?' · '+STEPS[stg-1][1]+' <button id="clr" style="padding:2px 12px;min-height:30px">إلغاء التصفية</button>':'')+'</h2></div><div id="otab"></div></div>'}
function dashInit(){
  if(!pos.length)return
  const rows=pos.filter(p=>!stg||stage(p)===stg)
  otab=SmartTable(document.getElementById('otab'),{rows,size:12,empty:'لا توجد أوامر في هذه المرحلة.',onRow:p=>go('p='+p.id),cols:[
    {label:'العميل',val:p=>cname(p.customer_id)},
    {label:'رقم الأمر',val:p=>p.po_no,html:p=>'<b dir="ltr">'+esc(p.po_no)+'</b>'},
    {label:'التاريخ',val:p=>p.po_date||''},
    {label:'المبلغ',val:p=>num(p.amount),html:p=>money(p.amount)},
    {label:'المرحلة',val:p=>stage(p),html:p=>stageBadge(p)},
    {label:'الوصول المتوقع',val:p=>etaOf(p)||'',html:p=>{const e=etaOf(p);if(!e)return '—';const late=!p.arrived_at&&e<today();return '<span style="'+(late?'color:var(--bad);font-weight:700':'')+'">'+e+(late?' · متأخر':'')+'</span>'}}]})
  if(window.animNums){if(!dashInit.done)animNums(document.getElementById('dash'));else document.querySelectorAll('#dash number-flow[data-v]').forEach(e=>{if(e.update){e.locales='en';e.format={maximumFractionDigits:0};e.update(+e.dataset.v)}});dashInit.done=true}
  const d=document.getElementById('dash')
  d.onclick=e=>{const f=e.target.closest('[data-stg]'),c=e.target.closest('[data-gc]'),a=e.target.closest('[data-gp]')
    if(f){stg=stg===+f.dataset.stg?0:+f.dataset.stg;redraw()}
    if(c)go('c='+c.dataset.gc);if(a)go('p='+a.dataset.gp);if(e.target.id==='clr'){stg=0;redraw()}}}
function redraw(){const d=document.getElementById('dash');const h=document.createElement('div');h.innerHTML=dashHTML();d.replaceWith(h.firstChild);dashInit.done=true;dashInit()}
/* ---------- العملاء ---------- */
function cgrid(){
  const m=s=>!q||s.toLowerCase().includes(q)
  const list=customers.filter(c=>m([c.name,c.contact,c.phone].join(' ')))
  return '<div class="grid">'+(list.length?list.map(c=>{const o=pos.filter(p=>p.customer_id===c.id),ids=new Set(o.map(p=>p.id)),it=items.filter(i=>ids.has(i.po_id)),pend=it.filter(i=>i.status!=='تم التوريد').length,unp=o.filter(p=>p.invoice_status!=='مدفوعة').length
    return '<div class="doc" style="cursor:pointer" data-c="'+c.id+'"><div class="top"><div class="ico">'+esc(c.name.trim().slice(0,1))+'</div><div style="min-width:0"><h3>'+esc(c.name)+'</h3><small>'+esc([c.contact,c.phone].filter(Boolean).join(' · '))+'</small></div></div>'
     +'<div><span class="badge b-info">'+o.length+' أمر شراء</span> <span class="badge '+(pend?'b-warn':'b-ok')+'">'+pend+' بند غير مورَّد</span> <span class="badge '+(unp?'b-warn':'b-ok')+'">'+unp+' فاتورة غير مسددة</span></div></div>'}).join(''):'<p class="empty">'+(customers.length?'لا نتائج مطابقة.':'لا يوجد عملاء كريدت بعد. اضغط «+ عميل كريدت».')+'</p>')+'</div>'
}
function home(){
  $('#app').innerHTML='<div class="heading"><h1>أوامر الشراء</h1><span class="spacer"></span><button class="primary" id="addC">+ عميل كريدت</button></div>'+dashHTML()+'<div class="sec"><h2>عملاء الكريدت</h2></div><div class="tools"><input id="q" type="search" placeholder="ابحث باسم العميل…" value="'+esc(q)+'"></div><div id="cg">'+cgrid()+'</div>'
  dashInit.done=false;dashInit()
  $('#addC').onclick=()=>custForm();$('#q').oninput=e=>{q=e.target.value.trim().toLowerCase();$('#cg').innerHTML=cgrid()}}
async function custForm(c){
  const {data:cl}=await sb.from('clients').select('id,name_ar').order('name_ar')
  dlg('<h2>'+(c?'تعديل العميل':'عميل كريدت جديد')+'</h2><div class="f"><label>اسم العميل<input name="name" required value="'+esc(c?.name)+'"></label><div class="two"><label>المسؤول / جهة الاتصال<input name="contact" value="'+esc(c?.contact)+'"></label><label>الجوال<input name="phone" dir="ltr" value="'+esc(c?.phone)+'"></label></div><label>إيميل العميل (لتذكيرات السداد، يمكن أكثر من إيميل)<input name="email" dir="ltr" value="'+esc(c?.email)+'" placeholder="accounts@client.com"></label>'
   +'<label>ربط بعميل في الصيانة الوقائية (لاختيار أصوله)<select name="client_id"><option value="">— بدون ربط —</option>'+(cl||[]).map(x=>'<option value="'+x.id+'" '+(c?.client_id===x.id?'selected':'')+'>'+esc(x.name_ar)+'</option>').join('')+'</select></label><label>ملاحظات<input name="notes" value="'+esc(c?.notes)+'"></label></div>',
  async f=>{const v={name:f.get('name').trim(),contact:f.get('contact').trim()||null,phone:f.get('phone').trim()||null,email:f.get('email').trim().toLowerCase()||null,client_id:f.get('client_id')||null,notes:f.get('notes').trim()||null}
    const r=c?await sb.from('po_customers').update(v).eq('id',c.id):await sb.from('po_customers').insert(v);if(r.error)throw r.error;await render()})}
/* ---------- صفحة العميل ---------- */
function devs(pid){const a=poAssets.filter(x=>x.po_id===pid);return a.length?a.map(x=>esc((x.assets?.name_ar||'')+(x.assets?.asset_no?' · '+x.assets.asset_no:''))).join('<br>'):'—'}
function customerPage(id){
  const c=customers.find(x=>x.id===id),o=pos.filter(p=>p.customer_id===id),ids=new Set(o.map(p=>p.id)),it=items.filter(i=>ids.has(i.po_id))
  const done=it.filter(i=>i.status==='تم التوريد').length,total=o.reduce((s,p)=>s+num(p.amount),0)
  $('#app').innerHTML='<div class="heading"><div><div class="crumb"><a href="#" style="color:inherit">أوامر الشراء</a> / عميل</div><h1>'+esc(c.name)+'</h1></div><span class="spacer"></span><button id="ed">تعديل</button><button id="dl" class="danger">حذف</button><button class="primary" id="addP">+ أمر شراء</button></div>'
   +'<div class="stats"><div class="stat"><b>'+o.length+'</b><span>أمر شراء</span></div><div class="stat"><b>'+done+' / '+it.length+'</b><span>بنود مورَّدة</span></div><div class="stat"><b>'+o.filter(p=>p.invoice_status!=='مدفوعة').length+'</b><span>فواتير غير مسددة</span></div><div class="stat"><b>'+money(total)+'</b><span>إجمالي الأوامر (ر.س)</span></div></div>'
   +'<div class="tw"><table><thead><tr><th>رقم الأمر</th><th>التاريخ</th><th>الأجهزة</th><th>المبلغ</th><th>التوريد</th><th>المرحلة</th></tr></thead><tbody>'
   +(o.length?o.map(p=>{const pi=items.filter(i=>i.po_id===p.id),d=pi.filter(i=>i.status==='تم التوريد').length
     return '<tr class="click" data-p="'+p.id+'"><td><b dir="ltr">'+esc(p.po_no)+'</b></td><td>'+esc(p.po_date||'—')+'</td><td>'+devs(p.id)+'</td><td>'+money(p.amount)+'</td><td>'+d+' / '+pi.length+'<div class="bar"><i style="width:'+(pi.length?d/pi.length*100:0)+'%"></i></div></td><td>'+stageBadge(p)+'</td></tr>'}).join(''):'<tr><td colspan="6" class="empty">لا توجد أوامر شراء لهذا العميل بعد.</td></tr>')+'</tbody></table></div>'
  $('#ed').onclick=()=>custForm(c);$('#addP').onclick=()=>poForm(c)
  $('#dl').onclick=async()=>{if(!confirm('حذف العميل «'+c.name+'» مع كل أوامر الشراء والبنود؟ لا يمكن التراجع.'))return;const {error}=await sb.from('po_customers').delete().eq('id',id);if(error)return toast(error.message);toast('تم الحذف');go('')}}
async function poForm(c,p){
  const as=!p&&c.client_id?((await sb.from('assets').select('id,name_ar,asset_no').eq('client_id',c.client_id).eq('active',true).order('asset_no')).data||[]):[]
  dlg('<h2>'+(p?'تعديل أمر الشراء':'أمر شراء جديد · '+esc(c.name))+'</h2><div class="f"><div class="two"><label>رقم أمر الشراء<input name="po_no" required dir="ltr" value="'+esc(p?.po_no)+'"></label><label>التاريخ<input name="po_date" type="date" value="'+esc(p?.po_date||new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'}))+'"></label></div>'
   +'<div class="two"><label>المبلغ (ر.س)<input name="amount" type="number" step="0.01" value="'+esc(p?.amount)+'"></label><label>ملاحظات<input name="notes" value="'+esc(p?.notes)+'"></label></div>'+(as.length?'<div><b>الجهاز / الأجهزة</b> <small class="hint">(اختياري، يمكن الربط لاحقاً)</small><input id="aq" type="search" placeholder="ابحث بالاسم أو رقم الأصل…" style="margin:6px 0"><div class="plist" id="pl">'+as.map(a=>'<label style="display:flex;gap:8px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:6px 12px" data-t="'+esc((a.name_ar+' '+(a.asset_no||'')).toLowerCase())+'"><input type="checkbox" name="a" value="'+a.id+'" style="width:auto;min-height:0">'+esc(a.name_ar)+(a.asset_no?' · '+esc(a.asset_no):'')+'</label>').join('')+'</div></div>':'')+'</div>',
  async f=>{const v={po_no:f.get('po_no').trim(),po_date:f.get('po_date')||null,amount:f.get('amount')===''?null:Number(f.get('amount')),notes:f.get('notes').trim()||null}
    let r;if(p)r=await sb.from('purchase_orders').update(v).eq('id',p.id);else r=await sb.from('purchase_orders').insert({...v,customer_id:c.id}).select('id').single()
    if(r.error)throw r.error
    if(!p&&r.data&&f.getAll('a').length){const {error}=await sb.from('po_assets').insert(f.getAll('a').map(x=>({po_id:r.data.id,asset_id:x})));if(error)throw error}
    await render();if(!p&&r.data)go('p='+r.data.id)})
  const aq=$('#aq');if(aq)aq.oninput=e=>{const v=e.target.value.trim().toLowerCase();document.querySelectorAll('#pl label').forEach(l=>l.hidden=v&&!l.dataset.t.includes(v))}}
/* ---------- صفحة أمر الشراء ---------- */
async function orderPage(id){
  const [p,its,pa,tq]=await Promise.all([sb.from('purchase_orders').select('*').eq('id',id).single(),sb.from('po_items').select('*').eq('po_id',id).order('created_at'),sb.from('po_assets').select('device_status,asset_id,assets(id,name_ar,asset_no)').eq('po_id',id),sb.from('profiles').select('id,full_name').eq('role','technician').eq('active',true).order('full_name')])
  if(p.error)return home()
  const o=p.data,c=customers.find(x=>x.id===o.customer_id),I=its.data||[],A=pa.data||[]
  const done=I.filter(i=>i.status==='تم التوريد').length,TL=tq.data||[]
  const aname=a=>a?(a.name_ar||'')+(a.asset_no?' · '+a.asset_no:''):'—'
  $('#app').innerHTML='<div class="heading"><div><div class="crumb"><a href="#" style="color:inherit">أوامر الشراء</a> / <a href="#c='+c.id+'" style="color:inherit">'+esc(c.name)+'</a> / أمر شراء</div><h1>أمر شراء <span dir="ltr">'+esc(o.po_no)+'</span></h1></div><span class="spacer"></span><button id="ed">تعديل</button><button id="dl" class="danger">حذف</button></div>'
   +'<div class="stats"><div class="stat"><b>'+esc(o.po_date||'—')+'</b><span>تاريخ الأمر</span></div><div class="stat"><b>'+money(o.amount)+'</b><span>المبلغ (ر.س)</span></div><div class="stat"><b>'+done+' / '+I.length+'</b><span>بنود مورَّدة'+(I.length&&done===I.length?' · مكتمل':'')+'</span></div>'
   +'<div class="stat"><span>رقم الفاتورة</span><input id="invno" dir="ltr" placeholder="رقم الفاتورة" value="'+esc(o.invoice_no)+'" style="margin-top:6px;min-height:34px"></div></div></div>'
   +(o.notes?'<p class="hint">'+esc(o.notes)+'</p>':'')
   +'<div class="card" style="margin:0 0 6px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b>الفني المكلّف بتسليم القطع</b><select id="tsel" style="max-width:260px"><option value="">— لم يُحدَّد —</option>'+TL.map(t=>'<option value="'+t.id+'" '+(o.assigned_tech===t.id?'selected':'')+'>'+esc(t.full_name)+'</option>').join('')+'</select><span class="hint" style="margin:0">يظهر الأمر للفني بعد الضغط على «وصول القطع»'+(o.delivered_at?' · سُلّمت القطع '+esc(o.delivered_at):'')+'</span></div>'
   +'<div class="sec"><h2>مراحل أمر الشراء</h2></div><div class="steps">'+STEPS.map(([k,l],n)=>{const d=stepDate(o,k),done=isDone(o,k),cur=stage(o)===n+1,nxt=n===stage(o)&&n<STEPS.length,eta=k==='ordered_at'&&o.eta_days&&o.ordered_at?addDays(o.ordered_at,o.eta_days):null,late=eta&&!o.arrived_at&&eta<today();return '<div class="step '+(done?'done':nxt?'next':'')+'"><div class="dot">'+(done?'✓':n+1)+'</div><b>'+l+'</b><small>'+(done?esc(String(d).slice(0,10)):'')+'</small>'+(eta?'<small style="'+(late?'color:var(--bad);font-weight:700':'')+'">متوقع الوصول '+eta+' ('+o.eta_days+' يوم)'+(late?' · متأخر':'')+'</small>':'')+(nxt?'<button class="primary" data-step="'+k+'">'+(k==='ordered_at'?'تم الطلب':k==='arrived_at'?'وصول القطع':k==='delivered_at'?'تسليم القطع':'تم')+'</button>':'')+(done&&k!=='issued'&&cur?'<button data-undo="'+k+'" class="danger">تراجع</button>':'')+'</div>'}).join('')+'</div>'
   +(o.installed_at?'<div class="sec"><h2>التسليم وتوقيع العميل</h2><span class="spacer"></span><button id="prn">🖨 طباعة مذكرة تسليم</button></div><div class="card" id="sigbox" style="margin:0 0 6px"><div class="hint">جارٍ التحميل…</div></div>':'')
   +'<div class="sec"><h2>المرفقات</h2></div><div class="grid2">'+fileCard(o,'po','صورة أمر الشراء')+fileCard(o,'invoice','صورة الفاتورة')+'</div>'
   +'<div class="sec"><h2>الأصول / الأجهزة المرتبطة</h2><span class="spacer"></span><button id="addA">+ ربط أصل</button></div><div class="chips" id="assets">'
   +(A.length?A.map(a=>'<div class="achip"><b>'+esc(aname(a.assets))+'</b><select data-dev="'+a.asset_id+'">'+DEV.map(s=>'<option '+(a.device_status===s?'selected':'')+'>'+s+'</option>').join('')+'</select><button data-unlink="'+a.asset_id+'" class="danger" title="فك الربط" style="padding:2px 9px;min-height:30px">×</button></div>').join(''):'<p class="hint">لم يُربط أي أصل بعد.'+(c.client_id?'':' اربط العميل بعميل في الصيانة الوقائية من «تعديل» لاختيار أصوله.')+'</p>')+'</div>'
   +'<div class="sec"><h2>البنود</h2><span class="spacer"></span><button class="primary" id="addI">+ بند</button></div><div class="tw"><table><thead><tr><th>#</th><th>البند</th><th>الكود المسحوب</th><th>الكمية</th><th>المورَّد</th><th>مدة التوريد</th><th>الحالة</th><th>الأصل</th><th></th></tr></thead><tbody>'
   +(I.length?I.map((i,n)=>{const as=A.find(a=>a.asset_id===i.asset_id);return '<tr><td>'+(n+1)+'</td><td>'+esc(i.description)+(i.notes?'<div class="hint">'+esc(i.notes)+'</div>':'')+'</td><td dir="ltr">'+esc(i.code||'—')+'</td><td>'+num(i.qty)+'</td><td>'+num(i.supplied_qty)+'</td><td>'+lead(o,i)+'</td><td><span class="badge '+itCls(i.status)+'">'+i.status+'</span></td><td>'+esc(as?aname(as.assets):'—')+'</td>'
     +'<td><div class="rowacts">'+(i.status!=='تم التوريد'?'<button data-ok="'+i.id+'" class="primary" style="padding:2px 10px">تم التوريد</button>':'')+'<button data-ei="'+i.id+'">تعديل</button><button data-di="'+i.id+'" class="danger">حذف</button></div></td></tr>'}).join(''):'<tr><td colspan="9" class="empty">لا توجد بنود. أضف البنود المطلوبة في هذا الأمر.</td></tr>')+'</tbody></table></div>'
  $('#ed').onclick=()=>poForm(c,o)
  if(o.installed_at){sigBox(o);$('#prn').onclick=()=>printNote(o,c,I,A)}
  $('#dl').onclick=async()=>{if(!confirm('حذف أمر الشراء وبنوده؟'))return;const {error}=await sb.from('purchase_orders').delete().eq('id',id);if(error)return toast(error.message);toast('تم الحذف');go('c='+c.id)}
  $('#invno').onchange=async e=>{const {error}=await sb.from('purchase_orders').update({invoice_no:e.target.value.trim()||null}).eq('id',id);toast(error?error.message:'تم حفظ رقم الفاتورة')}
  document.querySelectorAll('.dz').forEach(z=>{z.ondragover=e=>{e.preventDefault();z.classList.add('over')};z.ondragleave=()=>z.classList.remove('over');z.ondrop=e=>{e.preventDefault();z.classList.remove('over');const f=e.dataTransfer.files[0];if(f)uploadFile(z.dataset.dz,o,f)}})
    $('#addI').onclick=()=>itemForm(o,A)
  $('#addA').onclick=()=>linkForm(o,c,A)
  $('#app').onchange=async e=>{if(e.target.id==='tsel'){const {error}=await sb.from('purchase_orders').update({assigned_tech:e.target.value||null}).eq('id',id);return toast(error?error.message:'تم تحديد الفني')}
    const d=e.target.dataset.dev;if(!d)return;const {error}=await sb.from('po_assets').update({device_status:e.target.value}).eq('po_id',id).eq('asset_id',d);toast(error?error.message:'تم تحديث حالة الجهاز')}
  $('#app').onclick=async e=>{const t=e.target,d=t.dataset
    try{
    if(d.unlink){await sb.from('po_items').update({asset_id:null}).eq('po_id',id).eq('asset_id',d.unlink);const {error}=await sb.from('po_assets').delete().eq('po_id',id).eq('asset_id',d.unlink);if(error)throw error;orderPage(id)}
    if(d.step==='ordered_at'){return etaForm(o)}
    if(d.step||d.undo){const k=d.step||d.undo,v={};v[k]=d.step?today():null;if(k==='ordered_at')v.eta_days=null
      const nx={...o,...v};v.invoice_status=nx.paid_at?'مدفوعة':nx.invoiced_at?'صدرت':'لم تصدر'
      const {error}=await sb.from('purchase_orders').update(v).eq('id',id);if(error)throw error;orderPage(id)}
    if(d.fup)pickFile(d.fup,o)
    if(d.fopen){const {data,error}=await sb.storage.from(BUCKET).createSignedUrl(o[d.fopen+'_file_path'],120);if(error)throw error;window.open(data.signedUrl,'_blank','noopener')}
    if(d.fdel&&confirm('حذف المرفق؟')){await sb.storage.from(BUCKET).remove([o[d.fdel+'_file_path']]);const v={};v[d.fdel+'_file_path']=null;v[d.fdel+'_file_name']=null;const {error}=await sb.from('purchase_orders').update(v).eq('id',id);if(error)throw error;orderPage(id)}
    if(d.ok){const i=I.find(x=>x.id===d.ok),{error}=await sb.from('po_items').update({supplied_qty:i.qty,status:'تم التوريد'}).eq('id',i.id);if(error)throw error;orderPage(id)}
    if(d.ei)itemForm(o,A,I.find(x=>x.id===d.ei))
    if(d.di&&confirm('حذف البند؟')){const {error}=await sb.from('po_items').delete().eq('id',d.di);if(error)throw error;orderPage(id)}
    }catch(err){toast('تعذر: '+(err.message||err))}}}
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'})
const addDays=(d,n)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
function lead(o,i){if(i.lead_time_days==null)return '—';let t=i.lead_time_days+' يوم';if(o.po_date){const e=addDays(o.po_date,i.lead_time_days),late=i.status!=='تم التوريد'&&e<new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});t+='<div class="hint" style="'+(late?'color:var(--bad);font-weight:700':'')+'">حتى '+e+(late?' · متأخر':'')+'</div>'}return t}
function etaForm(o){
  dlg('<h2>تم طلب القطع</h2><div class="f"><label>المدة المتوقعة لوصول القطع (بالأيام)<select name="eta">'+Array.from({length:90},(_,k)=>'<option value="'+(k+1)+'">'+(k+1)+' يوم</option>').join('')+'</select></label></div>',
  async f=>{const {error}=await sb.from('purchase_orders').update({ordered_at:today(),eta_days:Number(f.get('eta'))}).eq('id',o.id);if(error)throw error;await orderPage(o.id)})}
const BUCKET='po-files'
function fileCard(o,kind,label){const p=o[kind+'_file_path'],n=o[kind+'_file_name']
  return '<div class="card dz" data-dz="'+kind+'" style="margin:0"><b>'+label+'</b>'+(p?'<div class="hint" style="margin:6px 0;word-break:break-all">'+esc(n)+'</div><div class="rowacts"><button class="primary" data-fopen="'+kind+'">عرض</button><button data-fup="'+kind+'">استبدال</button><button class="danger" data-fdel="'+kind+'">حذف</button></div>':'<div class="hint" style="margin:6px 0">اسحب الصورة أو الـ PDF وأفلتها هنا، أو اضغط الزر.</div><button data-fup="'+kind+'" class="primary">رفع صورة / PDF</button>')+'</div>'}
async function uploadFile(kind,o,f){{
    if(f.size>26214400)return toast('الملف أكبر من 25 ميغابايت',{type:'error'})
    try{const ext=(f.name.match(/\.([A-Za-z0-9]+)$/)||[])[1]||'bin',path=o.id+'/'+kind+'-'+Date.now()+'.'+ext.toLowerCase()
      const {error:ue}=await sb.storage.from(BUCKET).upload(path,f,{contentType:f.type||undefined});if(ue)throw ue
      const old=o[kind+'_file_path'],v={};v[kind+'_file_path']=path;v[kind+'_file_name']=f.name
      const {error}=await sb.from('purchase_orders').update(v).eq('id',o.id);if(error){await sb.storage.from(BUCKET).remove([path]);throw error}
      if(old)await sb.storage.from(BUCKET).remove([old]);toast('تم الرفع');orderPage(o.id)}catch(err){toast('تعذر الرفع: '+(err.message||err))}}}
function pickFile(kind,o){const inp=document.createElement('input');inp.type='file';inp.accept='image/*,.pdf';inp.onchange=()=>inp.files[0]&&uploadFile(kind,o,inp.files[0]);inp.click()}
function itemForm(o,A,i){
  dlg('<h2>'+(i?'تعديل البند':'بند جديد')+'</h2><div class="f"><label>وصف البند<input name="description" required value="'+esc(i?.description)+'"></label><label>الكود المسحوب<input name="code" dir="ltr" value="'+esc(i?.code)+'" placeholder="كود الصنف المسحوب من المستودع"></label>'
   +'<div class="two"><label>الكمية المطلوبة<input name="qty" type="number" min="0" step="any" value="'+esc(i?.qty??1)+'"></label><label>الكمية المورَّدة<input name="supplied_qty" type="number" min="0" step="any" value="'+esc(i?.supplied_qty??0)+'"></label></div><label>مدة التوريد (بالأيام من تاريخ الأمر)<input name="lead_time_days" type="number" min="0" step="1" value="'+esc(i?.lead_time_days)+'"></label>'
   +'<label>الأصل المرتبط<select name="asset_id"><option value="">— غير محدد —</option>'+A.map(a=>'<option value="'+a.asset_id+'" '+(i?.asset_id===a.asset_id?'selected':'')+'>'+esc((a.assets?.name_ar||'')+(a.assets?.asset_no?' · '+a.assets.asset_no:''))+'</option>').join('')+'</select></label><label>ملاحظات<input name="notes" value="'+esc(i?.notes)+'"></label></div>',
  async f=>{const qy=num(f.get('qty')),sp=num(f.get('supplied_qty')),v={description:f.get('description').trim(),code:f.get('code').trim()||null,qty:qy,supplied_qty:sp,status:stOf(qy,sp),asset_id:f.get('asset_id')||null,lead_time_days:f.get('lead_time_days')===''?null:Number(f.get('lead_time_days')),notes:f.get('notes').trim()||null}
    const r=i?await sb.from('po_items').update(v).eq('id',i.id):await sb.from('po_items').insert({...v,po_id:o.id});if(r.error)throw r.error;await orderPage(o.id)})}
async function linkForm(o,c,A){
  if(!c.client_id){toast('اربط العميل بعميل في الصيانة الوقائية أولاً (تعديل العميل) لاختيار أصوله');return}
  const {data:as=[]}=await sb.from('assets').select('id,name_ar,asset_no').eq('client_id',c.client_id).eq('active',true).order('asset_no'),have=new Set(A.map(a=>a.asset_id))
  dlg('<h2>ربط أصول بأمر الشراء</h2><div class="f"><input id="aq" type="search" placeholder="ابحث بالاسم أو رقم الأصل…"><div class="plist" id="pl">'+as.map(a=>'<label class="mods" style="display:flex;gap:8px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:6px 12px" data-t="'+esc((a.name_ar+' '+(a.asset_no||'')).toLowerCase())+'"><input type="checkbox" name="a" value="'+a.id+'" '+(have.has(a.id)?'checked disabled':'')+' style="width:auto;min-height:0">'+esc(a.name_ar)+(a.asset_no?' · '+esc(a.asset_no):'')+'</label>').join('')+'</div></div>',
  async f=>{const add=f.getAll('a').filter(x=>!have.has(x));if(add.length){const {error}=await sb.from('po_assets').insert(add.map(x=>({po_id:o.id,asset_id:x})));if(error)throw error}await orderPage(o.id)})
  $('#aq').oninput=e=>{const v=e.target.value.trim().toLowerCase();document.querySelectorAll('#pl label').forEach(l=>l.hidden=v&&!l.dataset.t.includes(v))}}
document.addEventListener('click',e=>{const c=e.target.closest('[data-c]'),p=e.target.closest('tr[data-p]');if(c)go('c='+c.dataset.c);if(p)go('p='+p.dataset.p)})
$('#dform').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id==='aq')e.preventDefault()})
render()

async function sigUrl(o){if(!o.signature_path)return null;const {data}=await sb.storage.from(BUCKET).createSignedUrl(o.signature_path,3600);return data?data.signedUrl:null}
async function sigBox(o){
  const box=$('#sigbox');if(!box)return
  if(!o.signature_path){box.innerHTML='<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div class="hint" style="flex:1;margin:0">لم يوقّع العميل بعد. سلّم الجوال للعميل ليوقّع على استلام التركيب.</div><button class="primary" id="sgo">✍ توقيع العميل</button></div>';$('#sgo').onclick=()=>sigForm(o);return}
  const u=await sigUrl(o)
  box.innerHTML='<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><img src="'+esc(u||'')+'" alt="توقيع العميل" style="height:90px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:4px"><div style="flex:1"><b>'+esc(o.signed_by||'—')+'</b>'+(o.signer_title?' <span class="hint">· '+esc(o.signer_title)+'</span>':'')+'<div class="hint">وُقّع بتاريخ '+esc(o.signed_at?new Date(o.signed_at).toLocaleString('ar-SA'):'—')+'</div></div><div class="rowacts"><button id="sgo">إعادة التوقيع</button><button id="sgd" class="danger">حذف</button></div></div>'
  $('#sgo').onclick=()=>sigForm(o)
  $('#sgd').onclick=async()=>{if(!confirm('حذف توقيع العميل؟'))return;try{await sb.storage.from(BUCKET).remove([o.signature_path]);const {error}=await sb.from('purchase_orders').update({signature_path:null,signed_by:null,signer_title:null,signed_at:null}).eq('id',o.id);if(error)throw error;orderPage(o.id)}catch(e){toast('تعذر: '+(e.message||e))}}}
function sigForm(o){
  dlg('<h2>توقيع العميل على استلام التركيب</h2><div class="f"><label>اسم المستلم<input name="by" required value="'+esc(o.signed_by)+'"></label><label>الصفة (اختياري)<input name="title" value="'+esc(o.signer_title)+'" placeholder="مثال: مدير الصيانة"></label>'
   +'<div class="hint">وقّع بإصبعك داخل المربع:</div><canvas id="sigc" style="width:100%;height:200px;background:#fff;border:2px dashed var(--line);border-radius:12px;touch-action:none;cursor:crosshair"></canvas><div><button type="button" id="sgc">مسح</button></div></div>',
  async f=>{const cv=$('#sigc');if(!cv._ink)throw new Error('الرجاء التوقيع أولاً')
    const blob=await new Promise(r=>cv.toBlob(r,'image/png')),path=o.id+'/signature-'+Date.now()+'.png'
    const {error:ue}=await sb.storage.from(BUCKET).upload(path,blob,{contentType:'image/png'});if(ue)throw ue
    const {error}=await sb.from('purchase_orders').update({signature_path:path,signed_by:String(f.get('by')).trim(),signer_title:String(f.get('title')).trim()||null,signed_at:new Date().toISOString()}).eq('id',o.id)
    if(error){await sb.storage.from(BUCKET).remove([path]);throw error}
    if(o.signature_path)await sb.storage.from(BUCKET).remove([o.signature_path]);orderPage(o.id)})
  const cv=$('#sigc'),r=cv.getBoundingClientRect(),k=2;cv.width=r.width*k;cv.height=r.height*k;const g=cv.getContext('2d');g.scale(k,k);g.lineWidth=2.4;g.lineCap=g.lineJoin='round';g.strokeStyle='#111'
  let on=false;const pt=e=>{const b=cv.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
  cv.onpointerdown=e=>{on=true;cv.setPointerCapture(e.pointerId);const [x,y]=pt(e);g.beginPath();g.moveTo(x,y);g.lineTo(x+.1,y+.1);g.stroke();cv._ink=true}
  cv.onpointermove=e=>{if(!on)return;const [x,y]=pt(e);g.lineTo(x,y);g.stroke()}
  cv.onpointerup=cv.onpointercancel=()=>{on=false}
  $('#sgc').onclick=()=>{g.clearRect(0,0,r.width,r.height);cv._ink=false}}
async function printNote(o,c,I,A){
  const u=await sigUrl(o),aname=a=>a?(a.name_ar||'')+(a.asset_no?' · '+a.asset_no:''):'',d=new Date().toLocaleDateString('ar-SA',{timeZone:'Asia/Riyadh'})
  const rows=I.map((i,n)=>'<tr><td>'+(n+1)+'</td><td>'+esc(i.description)+'</td><td dir="ltr">'+esc(i.code||'—')+'</td><td>'+num(i.qty)+'</td></tr>').join('')||'<tr><td colspan="4">—</td></tr>'
  const w=window.open('','_blank');if(!w)return toast('اسمح بالنوافذ المنبثقة للطباعة',{type:'error'})
  w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مذكرة تسليم '+esc(o.po_no)+'</title><style>@page{size:A4;margin:16mm}body{font-family:Tahoma,Arial,sans-serif;color:#111;direction:rtl;text-align:right}h1{text-align:center;margin:0 0 4px}.sub{text-align:center;color:#555;margin-bottom:18px}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #888;padding:7px 9px;text-align:right}th{background:#eee}.meta td{border:0;padding:3px 0}.sig{display:flex;gap:40px;margin-top:36px}.sig>div{flex:1;border-top:1px solid #333;padding-top:6px;text-align:center;min-height:110px}.sig img{max-height:90px;display:block;margin:0 auto 4px}</style></head><body>'
   +'<h1>مذكرة تسليم</h1><div class="sub">شركة المحتسب</div>'
   +'<table class="meta"><tr><td><b>العميل:</b> '+esc(c.name)+'</td><td><b>رقم أمر الشراء:</b> <span dir="ltr">'+esc(o.po_no)+'</span></td></tr><tr><td><b>تاريخ الأمر:</b> '+esc(o.po_date||'—')+'</td><td><b>تاريخ التركيب:</b> '+esc(o.installed_at||'—')+'</td></tr><tr><td colspan="2"><b>الأجهزة:</b> '+esc(A.map(a=>aname(a.assets)).filter(Boolean).join('، ')||'—')+'</td></tr></table>'
   +'<table><thead><tr><th>#</th><th>البند / القطعة</th><th>الكود</th><th>الكمية</th></tr></thead><tbody>'+rows+'</tbody></table>'
   +'<p>أقرّ أنا الموقّع أدناه باستلام الأعمال / القطع المذكورة أعلاه بحالة سليمة وتم تركيبها وتشغيلها بنجاح.</p>'
   +'<div class="sig"><div>'+(u?'<img src="'+esc(u)+'">':'')+'<b>المستلم (العميل)</b><br>'+esc(o.signed_by||'')+(o.signer_title?' — '+esc(o.signer_title):'')+'<br><small>'+(o.signed_at?new Date(o.signed_at).toLocaleDateString('ar-SA'):'التاريخ: ........')+'</small></div><div><b>المسلّم (المحتسب)</b><br><small>الاسم والتوقيع</small></div></div>'
   +'<p style="color:#777;font-size:12px;margin-top:30px">طُبعت بتاريخ '+d+'</p></body></html>');w.document.close()
  const im=w.document.querySelector('.sig img');const go=()=>setTimeout(()=>w.print(),250);if(im&&!im.complete)im.onload=go;else go()}
