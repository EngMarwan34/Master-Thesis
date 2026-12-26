const $=s=>document.querySelector(s),sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
try{document.documentElement.dataset.theme=localStorage.getItem('portal-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme)document.documentElement.dataset.theme=e.data.portalTheme})
const toast=(m,o)=>window.notify?notify(m,o):alert(m)
const BUCKET='po-files'
const money=n=>n==null||n===''?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2})
const num=v=>v===''||v==null?0:Number(v)
const STEPS=[['issued','تم إصدار أمر الشراء'],['ordered_at','تم طلب القطع'],['arrived_at','وصلت القطع'],['delivered_at','تم تسليم القطع'],['installed_at','تم التركيب'],['invoiced_at','تم إصدار الفاتورة'],['paid_at','تم سداد قيمة أمر الشراء']]
const HASDEL=p=>!!(p.installed_at||p.delivered_at||p.signature_path)
const isDone=(p,k)=>k==='issued'||(k==='delivered_at'?!!(p.delivered_at||p.installed_at):!!p[k])
const stage=p=>{let n=1;for(let i=1;i<STEPS.length;i++)if(isDone(p,STEPS[i][0]))n=i+1;else break;return n}
const stageBadge=p=>{const n=stage(p);return '<span class="badge '+(n===STEPS.length?'b-ok':n===1?'b-mute':'b-info')+'">'+(n===STEPS.length?'✓ ':'')+STEPS[n-1][1]+'</span>'}
const payBadge=p=>p.paid_at?'<span class="badge b-ok">مسدد</span>':p.invoiced_at?'<span class="badge b-warn">بانتظار السداد</span>':'<span class="badge b-mute">لم تصدر فاتورة</span>'
const itCls=s=>s==='تم التوريد'?'b-ok':s==='توريد جزئي'?'b-warn':'b-mute'
const devCls=s=>s==='تم الإصلاح'?'b-ok':s==='متوقف'?'b-bad':s==='قيد التنفيذ'?'b-info':'b-mute'
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'})
const addDays=(d,n)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)}
let pos=[],items=[],assetsByPo={},cname='',custs={}
const route=()=>{const h=location.hash.slice(1).split('=');return {k:h[0],id:h[1]}}
addEventListener('hashchange',render)
document.addEventListener('click',e=>{const p=e.target.closest('tr[data-p]');if(p)location.hash='p='+p.dataset.p})
async function load(){
  const [a,b,c,d]=await Promise.all([
    sb.from('purchase_orders').select('id,customer_id,po_no,po_date,amount,invoice_status,invoice_no,ordered_at,arrived_at,eta_days,installed_at,invoiced_at,paid_at,delivered_at,delivery_note,po_file_path,po_file_name,invoice_file_path,invoice_file_name,signature_path,signed_by,signer_title,signed_at').order('po_date',{ascending:false}),
    sb.from('po_items').select('id,po_id,description,code,qty,supplied_qty,status,asset_id,delivery_excluded,delivery_note').order('created_at'),
    sb.from('po_assets').select('po_id,device_status,assets(name_ar,asset_no)'),
    sb.rpc('client_po_customers')])
  const err=a.error||b.error||c.error;if(err)throw err
  pos=a.data||[];items=b.data||[];assetsByPo={};(c.data||[]).forEach(x=>(assetsByPo[x.po_id]=assetsByPo[x.po_id]||[]).push(x))
  custs={};(d.data||[]).forEach(c=>custs[c.id]=c.name);const names=Object.values(custs);cname=names.length===1?names[0]:''}
const cOf=o=>custs[o.customer_id]||cname
async function render(){
  try{await load()}catch(e){$('#app').innerHTML='<p class="empty">تعذر تحميل أوامر الشراء. حاول مرة أخرى أو راجع المشرف.</p>';return}
  const r=route();if(r.k==='p'&&pos.find(x=>x.id===r.id))return orderPage(r.id);home()}
function home(){
  const open=pos.filter(p=>!p.paid_at),unpaid=pos.filter(p=>p.invoiced_at&&!p.paid_at).reduce((s,p)=>s+num(p.amount),0)
  const kp=[['أوامر الشراء',pos.length],['أوامر قيد التنفيذ',open.length],['فواتير بانتظار السداد (ر.س)',money(unpaid)],['أوامر مسددة',pos.length-open.length]]
  $('#app').innerHTML='<div class="heading"><h1>أوامر الشراء'+(cname?' · '+esc(cname):'')+'</h1></div><div class="stats">'+kp.map(([l,v])=>'<div class="stat"><b>'+v+'</b><span>'+l+'</span></div>').join('')+'</div>'
   +'<div class="tw"><table><thead><tr>'+(MULTI()?'<th>الجهة</th>':'')+'<th>رقم الأمر</th><th>التاريخ</th><th>المبلغ</th><th>المرحلة</th><th>السداد</th><th>الوصول المتوقع</th></tr></thead><tbody>'
   +(pos.length?pos.map(p=>{const e=p.ordered_at&&p.eta_days?addDays(p.ordered_at,p.eta_days):null,late=e&&!p.arrived_at&&e<today()
     return '<tr class="click" data-p="'+p.id+'">'+(MULTI()?'<td>'+esc(cOf(p))+'</td>':'')+'<td><b dir="ltr">'+esc(p.po_no)+'</b></td><td>'+esc(p.po_date||'—')+'</td><td>'+money(p.amount)+'</td><td>'+stageBadge(p)+'</td><td>'+payBadge(p)+'</td><td>'+(e&&!p.arrived_at?'<span style="'+(late?'color:var(--bad);font-weight:700':'')+'">'+e+(late?' · متأخر':'')+'</span>':'—')+'</td></tr>'}).join(''):'<tr><td colspan="7" class="empty">لا توجد أوامر شراء حتى الآن.</td></tr>')+'</tbody></table></div>'}
const MULTI=()=>Object.keys(custs).length>1
const aname=a=>a?(a.name_ar||'')+(a.asset_no?' · '+a.asset_no:''):''
function fileBtn(o,kind,label){return o[kind+'_file_path']?'<div class="card" style="margin:0"><b>'+label+'</b><div class="hint" style="margin:6px 0;word-break:break-all">'+esc(o[kind+'_file_name']||'')+'</div><button class="primary" data-fopen="'+kind+'">عرض</button></div>':''}
function orderPage(id){
  const o=pos.find(x=>x.id===id),I=items.filter(i=>i.po_id===id),A=assetsByPo[id]||[],done=I.filter(i=>i.status==='تم التوريد').length,st=stage(o)
  const files=fileBtn(o,'po','صورة أمر الشراء')+fileBtn(o,'invoice','صورة الفاتورة')
  $('#app').innerHTML='<div class="heading"><div><div class="crumb"><a href="#" style="color:inherit">أوامر الشراء</a> / أمر شراء'+(MULTI()?' · '+esc(cOf(o)):'')+'</div><h1>أمر شراء <span dir="ltr">'+esc(o.po_no)+'</span></h1></div><span class="spacer"></span>'+(HASDEL(o)?'<button class="primary" id="prn">🖨 طباعة مذكرة التسليم</button>':'')+'</div>'
   +'<div class="stats"><div class="stat"><b>'+esc(o.po_date||'—')+'</b><span>تاريخ الأمر</span></div><div class="stat"><b>'+money(o.amount)+'</b><span>المبلغ (ر.س)</span></div><div class="stat"><b>'+payBadge(o)+'</b><span>حالة السداد'+(o.paid_at?' · '+esc(o.paid_at):'')+'</span></div><div class="stat"><b>'+done+' / '+I.length+'</b><span>بنود مورَّدة</span></div>'+(o.invoice_no?'<div class="stat"><b dir="ltr">'+esc(o.invoice_no)+'</b><span>رقم الفاتورة</span></div>':'')+'</div>'
   +'<div class="sec"><h2>مراحل أمر الشراء</h2></div><div class="steps">'+STEPS.map(([k,l],n)=>{const d=k==='issued'?(o.po_date||o.created_at||'مُصدر'):k==='delivered_at'?(o.delivered_at||o.installed_at):o[k],dn=isDone(o,k),nxt=n===st&&n<STEPS.length,eta=k==='ordered_at'&&o.eta_days&&o.ordered_at?addDays(o.ordered_at,o.eta_days):null,late=eta&&!o.arrived_at&&eta<today()
     return '<div class="step '+(dn?'done':nxt?'next':'')+'"><div class="dot">'+(dn?'✓':n+1)+'</div><b>'+l+'</b><small>'+(dn?esc(String(d).slice(0,10)):'')+'</small>'+(eta?'<small style="'+(late?'color:var(--bad);font-weight:700':'')+'">متوقع الوصول '+eta+(late?' · متأخر':'')+'</small>':'')+'</div>'}).join('')+'</div>'
   +(files?'<div class="sec"><h2>المرفقات</h2></div><div class="grid2">'+files+'</div>':'')
   +(A.length?'<div class="sec"><h2>الأجهزة</h2></div><div class="chips">'+A.map(a=>'<div class="achip"><b>'+esc(aname(a.assets))+'</b><span class="badge '+devCls(a.device_status)+'">'+esc(a.device_status||'')+'</span></div>').join('')+'</div>':'')
   +'<div class="sec"><h2>البنود</h2></div><div class="tw"><table><thead><tr><th>#</th><th>البند</th><th>الكمية</th><th>المورَّد</th><th>الحالة</th></tr></thead><tbody>'
   +(I.length?I.map((i,n)=>'<tr><td>'+(n+1)+'</td><td>'+esc(i.description)+(i.delivery_excluded?'<div class="hint" style="color:var(--bad)">لم يُسلَّم: '+esc(i.delivery_note||'')+'</div>':'')+'</td><td>'+num(i.qty)+'</td><td>'+num(i.supplied_qty)+'</td><td><span class="badge '+itCls(i.status)+'">'+esc(i.status)+'</span></td></tr>').join(''):'<tr><td colspan="5" class="empty">لا توجد بنود مسجلة بعد.</td></tr>')+'</tbody></table></div>'
  if(HASDEL(o))$('#prn').onclick=()=>printNote(o,I,A)
  $('#app').onclick=async e=>{const k=e.target.dataset.fopen;if(!k)return;const {data,error}=await sb.storage.from(BUCKET).createSignedUrl(o[k+'_file_path'],120);if(error)return toast('تعذر فتح الملف');window.open(data.signedUrl,'_blank','noopener')}}
async function printNote(o,I,A){let u=null;if(o.signature_path){const {data}=await sb.storage.from(BUCKET).createSignedUrl(o.signature_path,3600);u=data&&data.signedUrl}
  printDeliveryNote({customer:cOf(o),po_no:o.po_no,po_date:o.po_date,date:o.installed_at||o.delivered_at,installed:!!o.installed_at,assets:A.map(a=>aname(a.assets)).filter(Boolean),items:I.map(i=>({...i,excluded:i.delivery_excluded,reason:i.delivery_note})),note:o.delivery_note,signed_by:o.signed_by,signer_title:o.signer_title,signed_at:o.signed_at,sigUrl:u})}
render()
