const $=s=>document.querySelector(s),sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
try{document.documentElement.dataset.theme=localStorage.getItem('portal-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme)document.documentElement.dataset.theme=e.data.portalTheme})
const toast=m=>{const t=$('#toast');t.textContent=m;t.className='show';setTimeout(()=>t.className='',4000)}
const INV=['لم تصدر','صدرت','مدفوعة جزئيًا','مدفوعة'],DEV=['بانتظار التوريد','قيد التنفيذ','تم الإصلاح','متوقف']
const invCls=s=>s==='مدفوعة'?'b-ok':s==='لم تصدر'?'b-bad':'b-warn',itCls=s=>s==='تم التوريد'?'b-ok':s==='توريد جزئي'?'b-warn':'b-mute'
const devCls=s=>s==='تم الإصلاح'?'b-ok':s==='متوقف'?'b-bad':s==='قيد التنفيذ'?'b-info':'b-mute'
const money=n=>n==null||n===''?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2})
const STEPS=[['issued','تم إصدار أمر الشراء'],['ordered_at','تم طلب القطع'],['arrived_at','وصلت القطع'],['installed_at','تم التركيب'],['invoiced_at','تم إصدار الفاتورة'],['paid_at','تم سداد قيمة أمر الشراء']]
const stepDate=(p,k)=>k==='issued'?(p.po_date||p.created_at||'مُصدر'):p[k]
const stage=p=>{let n=1;for(let i=1;i<STEPS.length;i++)if(p[STEPS[i][0]])n=i+1;else break;return n}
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
async function loadAll(){[customers,pos,items,poAssets]=await Promise.all([guard(sb.from('po_customers').select('*').order('name')),guard(sb.from('purchase_orders').select('id,customer_id,po_no,po_date,amount,invoice_status,invoice_no,notes,ordered_at,arrived_at,eta_days,installed_at,invoiced_at,paid_at').order('po_date',{ascending:false})),guard(sb.from('po_items').select('id,po_id,status')),guard(sb.from('po_assets').select('po_id,assets(name_ar,asset_no)'))])}
async function render(){
  try{await loadAll()}catch(e){return}
  const r=route()
  if(r.k==='p'&&pos.find(x=>x.id===r.id))return orderPage(r.id)
  if(r.k==='c'&&customers.find(x=>x.id===r.id))return customerPage(r.id)
  home()}
/* ---------- العملاء ---------- */
function home(){
  const m=s=>!q||s.toLowerCase().includes(q)
  const list=customers.filter(c=>m([c.name,c.contact,c.phone].join(' ')))
  $('#app').innerHTML='<div class="heading"><h1>أوامر الشراء</h1><span class="spacer"></span><button class="primary" id="addC">+ عميل كريدت</button></div>'
   +'<div class="tools"><input id="q" type="search" placeholder="ابحث باسم العميل…" value="'+esc(q)+'"></div>'
   +'<div class="grid">'+(list.length?list.map(c=>{const o=pos.filter(p=>p.customer_id===c.id),ids=new Set(o.map(p=>p.id)),it=items.filter(i=>ids.has(i.po_id)),pend=it.filter(i=>i.status!=='تم التوريد').length,unp=o.filter(p=>p.invoice_status!=='مدفوعة').length
    return '<div class="doc" style="cursor:pointer" data-c="'+c.id+'"><div class="top"><div class="ico">'+esc(c.name.trim().slice(0,1))+'</div><div style="min-width:0"><h3>'+esc(c.name)+'</h3><small>'+esc([c.contact,c.phone].filter(Boolean).join(' · '))+'</small></div></div>'
     +'<div><span class="badge b-info">'+o.length+' أمر شراء</span> <span class="badge '+(pend?'b-warn':'b-ok')+'">'+pend+' بند غير مورَّد</span> <span class="badge '+(unp?'b-warn':'b-ok')+'">'+unp+' فاتورة غير مسددة</span></div></div>'}).join(''):'<p class="empty">'+(customers.length?'لا نتائج مطابقة.':'لا يوجد عملاء كريدت بعد. اضغط «+ عميل كريدت».')+'</p>')+'</div>'
  $('#addC').onclick=()=>custForm();$('#q').oninput=e=>{q=e.target.value.trim().toLowerCase();home();$('#q').focus();$('#q').setSelectionRange(99,99)}}
async function custForm(c){
  const {data:cl}=await sb.from('clients').select('id,name_ar').order('name_ar')
  dlg('<h2>'+(c?'تعديل العميل':'عميل كريدت جديد')+'</h2><div class="f"><label>اسم العميل<input name="name" required value="'+esc(c?.name)+'"></label><div class="two"><label>المسؤول / جهة الاتصال<input name="contact" value="'+esc(c?.contact)+'"></label><label>الجوال<input name="phone" dir="ltr" value="'+esc(c?.phone)+'"></label></div>'
   +'<label>ربط بعميل في الصيانة الوقائية (لاختيار أصوله)<select name="client_id"><option value="">— بدون ربط —</option>'+(cl||[]).map(x=>'<option value="'+x.id+'" '+(c?.client_id===x.id?'selected':'')+'>'+esc(x.name_ar)+'</option>').join('')+'</select></label><label>ملاحظات<input name="notes" value="'+esc(c?.notes)+'"></label></div>',
  async f=>{const v={name:f.get('name').trim(),contact:f.get('contact').trim()||null,phone:f.get('phone').trim()||null,client_id:f.get('client_id')||null,notes:f.get('notes').trim()||null}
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
  const [p,its,pa]=await Promise.all([sb.from('purchase_orders').select('*').eq('id',id).single(),sb.from('po_items').select('*').eq('po_id',id).order('created_at'),sb.from('po_assets').select('device_status,asset_id,assets(id,name_ar,asset_no)').eq('po_id',id)])
  if(p.error)return home()
  const o=p.data,c=customers.find(x=>x.id===o.customer_id),I=its.data||[],A=pa.data||[]
  const done=I.filter(i=>i.status==='تم التوريد').length
  const aname=a=>a?(a.name_ar||'')+(a.asset_no?' · '+a.asset_no:''):'—'
  $('#app').innerHTML='<div class="heading"><div><div class="crumb"><a href="#" style="color:inherit">أوامر الشراء</a> / <a href="#c='+c.id+'" style="color:inherit">'+esc(c.name)+'</a> / أمر شراء</div><h1>أمر شراء <span dir="ltr">'+esc(o.po_no)+'</span></h1></div><span class="spacer"></span><button id="ed">تعديل</button><button id="dl" class="danger">حذف</button></div>'
   +'<div class="stats"><div class="stat"><b>'+esc(o.po_date||'—')+'</b><span>تاريخ الأمر</span></div><div class="stat"><b>'+money(o.amount)+'</b><span>المبلغ (ر.س)</span></div><div class="stat"><b>'+done+' / '+I.length+'</b><span>بنود مورَّدة'+(I.length&&done===I.length?' · مكتمل':'')+'</span></div>'
   +'<div class="stat"><span>رقم الفاتورة</span><input id="invno" dir="ltr" placeholder="رقم الفاتورة" value="'+esc(o.invoice_no)+'" style="margin-top:6px;min-height:34px"></div></div></div>'
   +(o.notes?'<p class="hint">'+esc(o.notes)+'</p>':'')
   +'<div class="sec"><h2>مراحل أمر الشراء</h2></div><div class="steps">'+STEPS.map(([k,l],n)=>{const d=stepDate(o,k),done=k==='issued'||!!o[k],cur=stage(o)===n+1,nxt=n===stage(o)&&n<STEPS.length,eta=k==='ordered_at'&&o.eta_days&&o.ordered_at?addDays(o.ordered_at,o.eta_days):null,late=eta&&!o.arrived_at&&eta<today();return '<div class="step '+(done?'done':nxt?'next':'')+'"><div class="dot">'+(done?'✓':n+1)+'</div><b>'+l+'</b><small>'+(done?esc(String(d).slice(0,10)):'')+'</small>'+(eta?'<small style="'+(late?'color:var(--bad);font-weight:700':'')+'">متوقع الوصول '+eta+' ('+o.eta_days+' يوم)'+(late?' · متأخر':'')+'</small>':'')+(nxt?'<button class="primary" data-step="'+k+'">'+(k==='ordered_at'?'تم الطلب':k==='arrived_at'?'وصول القطع':'تم')+'</button>':'')+(done&&k!=='issued'&&cur?'<button data-undo="'+k+'" class="danger">تراجع</button>':'')+'</div>'}).join('')+'</div>'
   +'<div class="sec"><h2>المرفقات</h2></div><div class="grid2">'+fileCard(o,'po','صورة أمر الشراء')+fileCard(o,'invoice','صورة الفاتورة')+'</div>'
   +'<div class="sec"><h2>الأصول / الأجهزة المرتبطة</h2><span class="spacer"></span><button id="addA">+ ربط أصل</button></div><div class="chips" id="assets">'
   +(A.length?A.map(a=>'<div class="achip"><b>'+esc(aname(a.assets))+'</b><select data-dev="'+a.asset_id+'">'+DEV.map(s=>'<option '+(a.device_status===s?'selected':'')+'>'+s+'</option>').join('')+'</select><button data-unlink="'+a.asset_id+'" class="danger" title="فك الربط" style="padding:2px 9px;min-height:30px">×</button></div>').join(''):'<p class="hint">لم يُربط أي أصل بعد.'+(c.client_id?'':' اربط العميل بعميل في الصيانة الوقائية من «تعديل» لاختيار أصوله.')+'</p>')+'</div>'
   +'<div class="sec"><h2>البنود</h2><span class="spacer"></span><button class="primary" id="addI">+ بند</button></div><div class="tw"><table><thead><tr><th>#</th><th>البند</th><th>الكود المسحوب</th><th>الكمية</th><th>المورَّد</th><th>مدة التوريد</th><th>الحالة</th><th>الأصل</th><th></th></tr></thead><tbody>'
   +(I.length?I.map((i,n)=>{const as=A.find(a=>a.asset_id===i.asset_id);return '<tr><td>'+(n+1)+'</td><td>'+esc(i.description)+(i.notes?'<div class="hint">'+esc(i.notes)+'</div>':'')+'</td><td dir="ltr">'+esc(i.code||'—')+'</td><td>'+num(i.qty)+'</td><td>'+num(i.supplied_qty)+'</td><td>'+lead(o,i)+'</td><td><span class="badge '+itCls(i.status)+'">'+i.status+'</span></td><td>'+esc(as?aname(as.assets):'—')+'</td>'
     +'<td><div class="rowacts">'+(i.status!=='تم التوريد'?'<button data-ok="'+i.id+'" class="primary" style="padding:2px 10px">تم التوريد</button>':'')+'<button data-ei="'+i.id+'">تعديل</button><button data-di="'+i.id+'" class="danger">حذف</button></div></td></tr>'}).join(''):'<tr><td colspan="9" class="empty">لا توجد بنود. أضف البنود المطلوبة في هذا الأمر.</td></tr>')+'</tbody></table></div>'
  $('#ed').onclick=()=>poForm(c,o)
  $('#dl').onclick=async()=>{if(!confirm('حذف أمر الشراء وبنوده؟'))return;const {error}=await sb.from('purchase_orders').delete().eq('id',id);if(error)return toast(error.message);toast('تم الحذف');go('c='+c.id)}
  $('#invno').onchange=async e=>{const {error}=await sb.from('purchase_orders').update({invoice_no:e.target.value.trim()||null}).eq('id',id);toast(error?error.message:'تم حفظ رقم الفاتورة')}
  $('#addI').onclick=()=>itemForm(o,A)
  $('#addA').onclick=()=>linkForm(o,c,A)
  $('#app').onchange=async e=>{const d=e.target.dataset.dev;if(!d)return;const {error}=await sb.from('po_assets').update({device_status:e.target.value}).eq('po_id',id).eq('asset_id',d);toast(error?error.message:'تم تحديث حالة الجهاز')}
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
  return '<div class="card" style="margin:0"><b>'+label+'</b>'+(p?'<div class="hint" style="margin:6px 0;word-break:break-all">'+esc(n)+'</div><div class="rowacts"><button class="primary" data-fopen="'+kind+'">عرض</button><button data-fup="'+kind+'">استبدال</button><button class="danger" data-fdel="'+kind+'">حذف</button></div>':'<div class="hint" style="margin:6px 0">لا يوجد مرفق.</div><button data-fup="'+kind+'" class="primary">رفع صورة / PDF</button>')+'</div>'}
function pickFile(kind,o){const inp=document.createElement('input');inp.type='file';inp.accept='image/*,.pdf';inp.onchange=async()=>{const f=inp.files[0];if(!f)return
    if(f.size>26214400)return toast('الملف أكبر من 25 ميغابايت')
    try{const ext=(f.name.match(/\.([A-Za-z0-9]+)$/)||[])[1]||'bin',path=o.id+'/'+kind+'-'+Date.now()+'.'+ext.toLowerCase()
      const {error:ue}=await sb.storage.from(BUCKET).upload(path,f,{contentType:f.type||undefined});if(ue)throw ue
      const old=o[kind+'_file_path'],v={};v[kind+'_file_path']=path;v[kind+'_file_name']=f.name
      const {error}=await sb.from('purchase_orders').update(v).eq('id',o.id);if(error){await sb.storage.from(BUCKET).remove([path]);throw error}
      if(old)await sb.storage.from(BUCKET).remove([old]);toast('تم الرفع');orderPage(o.id)}catch(err){toast('تعذر الرفع: '+(err.message||err))}};inp.click()}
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
