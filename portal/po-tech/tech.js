const $=s=>document.querySelector(s),sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
try{document.documentElement.dataset.theme=localStorage.getItem('portal-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme)document.documentElement.dataset.theme=e.data.portalTheme})
const toast=(m,o)=>window.notify?notify(m,o):alert(m)
const BUCKET='po-files',num=v=>v==null||v===''?0:Number(v)
let list=[],tab='todo'
async function load(){const {data,error}=await sb.rpc('tech_po_list');if(error){$('#app').innerHTML='<p class="empty">تعذر تحميل الأوامر. راجع المشرف.</p>';throw error};list=data||[]}
const aname=a=>(a.name||'')+(a.no?' · '+a.no:'')
function card(o,hist){
  const devs=(o.assets||[]).map(aname).filter(Boolean)
  const st=(o.installed_at?'<span class="badge b-ok">تم التركيب</span>':o.delivered_at?'<span class="badge b-info">تم تسليم القطع</span>':'<span class="badge b-warn">بانتظار التسليم</span>')
  return '<div class="card" style="margin:0 0 12px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-size:17px">'+esc(o.customer)+'</b><span dir="ltr" class="badge b-mute">'+esc(o.po_no)+'</span>'+st+'</div>'
   +(devs.length?'<div class="hint">الأجهزة: '+esc(devs.join('، '))+'</div>':'')
   +'<div class="tw" style="margin:8px 0"><table><thead><tr><th>#</th><th>البند</th><th>الكمية</th></tr></thead><tbody>'+((o.items||[]).length?o.items.map((i,n)=>'<tr><td>'+(n+1)+'</td><td>'+esc(i.description)+(i.code?' <small dir="ltr">'+esc(i.code)+'</small>':'')+'</td><td>'+num(i.qty)+'</td></tr>').join(''):'<tr><td colspan="3" class="empty">—</td></tr>')+'</tbody></table></div>'
   +(hist?'<div class="hint">وُقّع من '+esc(o.signed_by||'—')+(o.signer_title?' · '+esc(o.signer_title):'')+' · '+esc(o.signed_at?new Date(o.signed_at).toLocaleDateString('ar-SA'):'')+'</div><div class="rowacts"><button class="primary" data-prn="'+o.id+'">🖨 طباعة مذكرة التسليم</button></div>'
    :'<div class="rowacts">'+(!o.delivered_at?'<button class="primary" data-mk="delivered:'+o.id+'">تم تسليم القطع</button>':'')+(!o.installed_at?'<button class="primary" data-mk="installed:'+o.id+'">تم التركيب</button>':'')+(o.delivered_at?'<button data-sg="'+o.id+'" class="primary">✍ توقيع العميل</button>':'')+'</div>')+'</div>'
}
function render(){
  const todo=list.filter(o=>!o.signature_path),done=list.filter(o=>o.signature_path)
  $('#app').innerHTML='<div class="heading"><h1>تسليم أوامر الشراء</h1></div><div class="tools" style="display:flex;gap:8px"><button class="'+(tab==='todo'?'primary':'')+'" data-tab="todo">بانتظار التسليم ('+todo.length+')</button><button class="'+(tab==='done'?'primary':'')+'" data-tab="done">سلّمتُها ('+done.length+')</button></div><div style="margin-top:12px">'
   +((tab==='todo'?todo:done).map(o=>card(o,tab==='done')).join('')||'<p class="empty">'+(tab==='todo'?'لا توجد أوامر بانتظار تسليمك. تظهر هنا بعد أن يكلّفك المشرف وتصل القطع.':'لم تسلّم أي أمر بعد.')+'</p>')+'</div>'}
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-tab],[data-mk],[data-sg],[data-prn]');if(!t)return;const d=t.dataset
  if(d.tab){tab=d.tab;return render()}
  if(d.mk){const [step,id]=d.mk.split(':');const o=list.find(x=>x.id===id);if(!confirm(step==='installed'?'تأكيد: تم تسليم القطع وتركيبها؟':'تأكيد: تم تسليم القطع للعميل؟'))return
    t.disabled=true;const {error}=await sb.rpc('tech_po_mark',{p_po:id,p_step:step});if(error){toast('تعذر: '+error.message);t.disabled=false;return}toast('تم التسجيل');await load();render();if(!o.signature_path)sigForm(list.find(x=>x.id===id))}
  if(d.sg)sigForm(list.find(x=>x.id===d.sg))
  if(d.prn)printNote(list.find(x=>x.id===d.prn))})
function sigForm(o){
  if(!o)return
  $('#dform').innerHTML='<h2>توقيع العميل على استلام القطع</h2><div class="f"><label>اسم المستلم<input name="by" required></label><label>الصفة (اختياري)<input name="title" placeholder="مثال: مدير الصيانة"></label><div class="hint">وقّع بإصبعك داخل المربع:</div><canvas id="sigc" style="width:100%;height:200px;background:#fff;border:2px dashed var(--line);border-radius:12px;touch-action:none;cursor:crosshair"></canvas><div><button type="button" id="sgc">مسح</button></div></div><div class="acts2"><button type="button" id="cx">لاحقاً</button><button class="primary" id="sv" type="submit">حفظ التوقيع</button></div>'
  $('#dlg').showModal();$('#cx').onclick=()=>$('#dlg').close()
  const cv=$('#sigc'),r=cv.getBoundingClientRect(),k=2;cv.width=r.width*k;cv.height=r.height*k;const g=cv.getContext('2d');g.scale(k,k);g.lineWidth=2.4;g.lineCap=g.lineJoin='round';g.strokeStyle='#111'
  let on=false;const pt=e=>{const b=cv.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
  cv.onpointerdown=e=>{on=true;cv.setPointerCapture(e.pointerId);const [x,y]=pt(e);g.beginPath();g.moveTo(x,y);g.lineTo(x+.1,y+.1);g.stroke();cv._ink=true}
  cv.onpointermove=e=>{if(!on)return;const [x,y]=pt(e);g.lineTo(x,y);g.stroke()}
  cv.onpointerup=cv.onpointercancel=()=>{on=false}
  $('#sgc').onclick=()=>{g.clearRect(0,0,r.width,r.height);cv._ink=false}
  $('#dform').onsubmit=async e=>{e.preventDefault();const b=$('#sv');if(!cv._ink)return toast('الرجاء التوقيع أولاً');b.disabled=true
    try{const f=new FormData($('#dform')),blob=await new Promise(r=>cv.toBlob(r,'image/png')),path=o.id+'/signature-'+Date.now()+'.png'
      const {error:ue}=await sb.storage.from(BUCKET).upload(path,blob,{contentType:'image/png'});if(ue)throw ue
      const {error}=await sb.rpc('tech_po_sign',{p_po:o.id,p_by:String(f.get('by')),p_title:String(f.get('title')||''),p_path:path});if(error)throw error
      $('#dlg').close();toast('تم حفظ التوقيع وانتهى الأمر');await load();render()}catch(err){toast('تعذر: '+(err.message||err))}finally{b.disabled=false}}}
async function printNote(o){
  let u=null;if(o.signature_path){const {data}=await sb.storage.from(BUCKET).createSignedUrl(o.signature_path,3600);u=data&&data.signedUrl}
  const d=new Date().toLocaleDateString('ar-SA',{timeZone:'Asia/Riyadh'})
  const rows=(o.items||[]).map((i,n)=>'<tr><td>'+(n+1)+'</td><td>'+esc(i.description)+'</td><td dir="ltr">'+esc(i.code||'—')+'</td><td>'+num(i.qty)+'</td></tr>').join('')||'<tr><td colspan="4">—</td></tr>'
  const w=window.open('','_blank');if(!w)return toast('اسمح بالنوافذ المنبثقة للطباعة')
  w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مذكرة تسليم '+esc(o.po_no)+'</title><style>@page{size:A4;margin:16mm}body{font-family:Tahoma,Arial,sans-serif;color:#111;direction:rtl;text-align:right}h1{text-align:center;margin:0 0 4px}.sub{text-align:center;color:#555;margin-bottom:18px}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #888;padding:7px 9px;text-align:right}th{background:#eee}.meta td{border:0;padding:3px 0}.sig{display:flex;gap:40px;margin-top:36px}.sig>div{flex:1;border-top:1px solid #333;padding-top:6px}.sig img{height:70px;display:block}</style></head><body>'
   +'<h1>مذكرة تسليم</h1><div class="sub">شركة المحتسب</div>'
   +'<table class="meta"><tr><td><b>العميل:</b> '+esc(o.customer)+'</td><td><b>رقم أمر الشراء:</b> <span dir="ltr">'+esc(o.po_no)+'</span></td></tr><tr><td><b>تاريخ الأمر:</b> '+esc(o.po_date||'—')+'</td><td><b>تاريخ التسليم'+(o.installed_at?' / التركيب':'')+':</b> '+esc(o.installed_at||o.delivered_at||'—')+'</td></tr><tr><td colspan="2"><b>الأجهزة:</b> '+esc((o.assets||[]).map(aname).filter(Boolean).join('، ')||'—')+'</td></tr></table>'
   +'<table><thead><tr><th>#</th><th>البند / القطعة</th><th>الكود</th><th>الكمية</th></tr></thead><tbody>'+rows+'</tbody></table>'
   +'<p>أقرّ أنا الموقّع أدناه باستلام الأعمال / القطع المذكورة أعلاه بحالة سليمة'+(o.installed_at?' وتم تركيبها وتشغيلها بنجاح':'')+'.</p>'
   +'<div class="sig"><div>'+(u?'<img src="'+esc(u)+'">':'')+'<b>المستلم (العميل)</b><br>'+esc(o.signed_by||'')+(o.signer_title?' — '+esc(o.signer_title):'')+'<br><small>'+(o.signed_at?new Date(o.signed_at).toLocaleDateString('ar-SA'):'التاريخ: ........')+'</small></div><div><b>المسلّم (المحتسب)</b><br><small>الاسم والتوقيع</small></div></div>'
   +'<p style="color:#777;font-size:12px;margin-top:30px">طُبعت بتاريخ '+d+'</p></body></html>');w.document.close()
  const im=w.document.querySelector('.sig img');const go=()=>setTimeout(()=>w.print(),250);if(im&&!im.complete)im.onload=go;else go()}
load().then(render).catch(()=>{})
