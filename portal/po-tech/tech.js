const $=s=>document.querySelector(s),sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
try{document.documentElement.dataset.theme=localStorage.getItem('portal-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme)document.documentElement.dataset.theme=e.data.portalTheme})
const toast=(m,o)=>window.notify?notify(m,o):alert(m)
const BUCKET='po-files',num=v=>v==null||v===''?0:Number(v)
const REASONS=['غير متوفر','العميل لا يرغب فيه','تالف / غير مطابق']
let list=[],tab='todo'
async function load(){const {data,error}=await sb.rpc('tech_po_list');if(error){$('#app').innerHTML='<p class="empty">تعذر تحميل الأوامر. راجع المشرف.</p>';throw error};list=data||[]}
const aname=a=>(a.name||'')+(a.no?' · '+a.no:'')
function itemsTable(o){return '<div class="tw" style="margin:8px 0"><table><thead><tr><th>#</th><th>البند</th><th>الكمية</th></tr></thead><tbody>'+((o.items||[]).length?o.items.map((i,n)=>'<tr'+(i.excluded?' style="opacity:.7"':'')+'><td>'+(n+1)+'</td><td>'+esc(i.description)+(i.code?' <small dir="ltr">'+esc(i.code)+'</small>':'')+(i.excluded?'<div class="hint" style="color:var(--bad);margin:2px 0 0">لم يُسلَّم: '+esc(i.reason||'')+'</div>':'')+'</td><td>'+num(i.qty)+'</td></tr>').join(''):'<tr><td colspan="3" class="empty">—</td></tr>')+'</tbody></table></div>'}
function card(o,hist){
  const devs=(o.assets||[]).map(aname).filter(Boolean)
  const st=(o.installed_at?'<span class="badge b-ok">تم التركيب</span>':o.delivered_at?'<span class="badge b-info">تم تسليم القطع</span>':'<span class="badge b-warn">بانتظار التسليم</span>')
  return '<div class="card" style="margin:0 0 12px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b style="font-size:17px">'+esc(o.customer)+'</b><span dir="ltr" class="badge b-mute">'+esc(o.po_no)+'</span>'+st+'</div>'
   +(devs.length?'<div class="hint">الأجهزة: '+esc(devs.join('، '))+'</div>':'')
   +itemsTable(o)
   +(o.delivery_note?'<div class="hint">ملاحظات التسليم: '+esc(o.delivery_note)+'</div>':'')
   +(o.po_file_path?'<div class="rowacts" style="margin:4px 0"><button data-dlpo="'+o.id+'">⬇ تنزيل أمر الشراء</button></div>':'')
   +((o.delivery_photos||[]).length?'<div class="phg">'+o.delivery_photos.map(p=>'<div class="phi"><img data-ph="'+esc(p)+'" alt=""></div>').join('')+'</div>':'')
   +(hist?'<div class="hint">وُقّع من '+esc(o.signed_by||'—')+(o.signer_title?' · '+esc(o.signer_title):'')+' · '+esc(o.signed_at?new Date(o.signed_at).toLocaleDateString('ar-SA'):'')+'</div><div class="rowacts"><button class="primary" data-prn="'+o.id+'">🖨 طباعة مذكرة التسليم</button>'+(o.locked?'':'<button class="danger" data-undo="'+o.id+'">↩ تراجع عن التسليم</button>')+'</div>'
    :'<div class="rowacts"><button class="primary" data-cp="delivered:'+o.id+'">تم تسليم القطع</button><button class="primary" data-cp="installed:'+o.id+'">تم التركيب</button>'+((o.delivery_photos||[]).length<6?'<button data-ph="'+o.id+'">📷 صور التسليم</button>':'')+'</div>')+'</div>'
}
function render(){
  const todo=list.filter(o=>!o.signature_path),done=list.filter(o=>o.signature_path)
  $('#app').innerHTML='<div class="heading"><h1>تسليم أوامر الشراء</h1></div><div class="tools" style="display:flex;gap:8px"><button class="'+(tab==='todo'?'primary':'')+'" data-tab="todo">بانتظار التسليم ('+todo.length+')</button><button class="'+(tab==='done'?'primary':'')+'" data-tab="done">سلّمتُها ('+done.length+')</button></div><div style="margin-top:12px">'
   +((tab==='todo'?todo:done).map(o=>card(o,tab==='done')).join('')||'<p class="empty">'+(tab==='todo'?'لا توجد أوامر بانتظار تسليمك. تظهر هنا بعد أن يكلّفك المشرف وتصل القطع.':'لم تسلّم أي أمر بعد.')+'</p>')+'</div>';hydrateImgs(sb,BUCKET,$('#app'))}
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-tab],[data-cp],[data-prn],button[data-ph],[data-dlpo],[data-undo]');if(!t)return;const d=t.dataset
  if(d.tab){tab=d.tab;return render()}
  if(d.cp){const [step,id]=d.cp.split(':');return completeForm(list.find(x=>x.id===id),step)}
  if(d.undo){const o=list.find(x=>x.id===d.undo);const r=prompt('سبب التراجع عن التسليم (اختياري). سيعود الأمر إلى «بانتظار التسليم» ويُحذف التوقيع.');if(r===null)return
    const {error}=await sb.rpc('tech_po_undo',{p_po:o.id,p_reason:r});if(error)return toast('تعذر: '+error.message);toast('تم التراجع، يمكنك تسجيل التسليم من جديد');tab='todo';await load();return render()}
  if(d.prn)return printNote(list.find(x=>x.id===d.prn))
  if(d.dlpo){const o=list.find(x=>x.id===d.dlpo);const {data,error}=await sb.storage.from(BUCKET).createSignedUrl(o.po_file_path,120,{download:o.po_file_name||true});if(error)return toast('تعذر فتح الملف');const a=document.createElement('a');a.href=data.signedUrl;a.target='_blank';a.rel='noopener';a.download=o.po_file_name||'';document.body.append(a);a.click();a.remove();return}
  if(d.ph&&t.tagName==='BUTTON'){const id=d.ph;pickPhoto(async f=>{try{const b=await compressPhoto(f),path=id+'/delivery-'+Date.now()+Math.floor(Math.random()*90+10)+'.jpg';const {error:ue}=await sb.storage.from(BUCKET).upload(path,b,{contentType:'image/jpeg'});if(ue)throw ue;const {error}=await sb.rpc('tech_po_add_photo',{p_po:id,p_path:path});if(error)throw error;toast('تمت إضافة الصورة');await load();render()}catch(err){toast('تعذر: '+(err.message||err))}})}
})
function completeForm(o,step){
  if(!o)return
  const its=o.items||[]
  $('#dform').innerHTML='<h2>'+(step==='installed'?'تأكيد التسليم والتركيب':'تأكيد تسليم القطع')+'</h2><div class="f">'
   +(its.length?'<div><b>البنود</b> <span class="hint">أزل العلامة عن أي بند لم يُسلَّم واذكر السبب</span></div>'+its.map((i,n)=>'<div class="itc"><label class="chk"><input type="checkbox" data-ix="'+i.id+'" checked><span>'+(n+1)+'. '+esc(i.description)+' × '+num(i.qty)+'</span></label><div class="why" hidden><select data-sel="'+i.id+'">'+REASONS.map(r=>'<option>'+r+'</option>').join('')+'<option value="__o">سبب آخر…</option></select><input data-txt="'+i.id+'" placeholder="اكتب سبب عدم التسليم" hidden></div></div>').join(''):'')
   +'<label>ملاحظات التسليم (اختياري)<textarea name="note" rows="2" placeholder="أي ملاحظة على التسليم"></textarea></label>'
   +'<label>اسم المستلم *<input name="by" required autocomplete="off"></label><label>الصفة (اختياري)<input name="title" placeholder="مثال: مدير الصيانة"></label>'
   +'<div class="hint">توقيع المستلم (إجباري):</div><canvas id="sigc"></canvas><div><button type="button" id="sgc">مسح التوقيع</button></div></div>'
   +'<div class="acts2"><button type="button" id="cx">إلغاء</button><button class="primary" id="sv" type="submit">تأكيد وحفظ</button></div>'
  $('#dlg').showModal();$('#cx').onclick=()=>$('#dlg').close()
  $('#dform').onchange=e=>{const t=e.target;if(t.dataset.ix){t.closest('.itc').querySelector('.why').hidden=t.checked}
    if(t.dataset.sel){t.closest('.why').querySelector('[data-txt]').hidden=t.value!=='__o'}}
  const cv=$('#sigc'),r=cv.getBoundingClientRect(),k=2;cv.width=r.width*k;cv.height=r.height*k;const g=cv.getContext('2d');g.scale(k,k);g.lineWidth=2.4;g.lineCap=g.lineJoin='round';g.strokeStyle='#111'
  let on=false;const pt=e=>{const b=cv.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
  cv.onpointerdown=e=>{on=true;cv.setPointerCapture(e.pointerId);const [x,y]=pt(e);g.beginPath();g.moveTo(x,y);g.lineTo(x+.1,y+.1);g.stroke();cv._ink=true}
  cv.onpointermove=e=>{if(!on)return;const [x,y]=pt(e);g.lineTo(x,y);g.stroke()}
  cv.onpointerup=cv.onpointercancel=()=>{on=false}
  $('#sgc').onclick=()=>{g.clearRect(0,0,r.width,r.height);cv._ink=false}
  $('#dform').onsubmit=async e=>{e.preventDefault();const b=$('#sv')
    const ex=[];for(const c of document.querySelectorAll('[data-ix]')){if(c.checked)continue;const id=c.dataset.ix,sel=document.querySelector('[data-sel="'+id+'"]').value,txt=document.querySelector('[data-txt="'+id+'"]').value.trim(),reason=sel==='__o'?txt:sel
      if(!reason)return toast('اكتب سبب عدم تسليم البند المستبعد');ex.push({id,reason})}
    if(its.length&&ex.length>=its.length)return toast('لا يمكن استبعاد كل البنود. إن لم يُسلَّم شيء فلا تسجّل تسليماً')
    if(!cv._ink)return toast('توقيع المستلم إجباري')
    b.disabled=true
    try{const f=new FormData($('#dform')),blob=await new Promise(r=>cv.toBlob(r,'image/png')),path=o.id+'/signature-'+Date.now()+'.png'
      const {error:ue}=await sb.storage.from(BUCKET).upload(path,blob,{contentType:'image/png'});if(ue)throw ue
      const {error}=await sb.rpc('tech_po_complete',{p_po:o.id,p_step:step,p_by:String(f.get('by')),p_title:String(f.get('title')||''),p_path:path,p_items:ex,p_note:String(f.get('note')||'')});if(error)throw error
      $('#dlg').close();toast('تم تسجيل التسليم وانتهى الأمر');tab='todo';await load();render()}catch(err){toast('تعذر: '+(err.message||err))}finally{b.disabled=false}}}
async function printNote(o){let u=null;if(o.signature_path){const {data}=await sb.storage.from(BUCKET).createSignedUrl(o.signature_path,3600);u=data&&data.signedUrl}
  printDeliveryNote({customer:o.customer,po_no:o.po_no,po_date:o.po_date,date:o.installed_at||o.delivered_at,installed:!!o.installed_at,assets:(o.assets||[]).map(aname).filter(Boolean),items:o.items||[],note:o.delivery_note,signed_by:o.signed_by,signer_title:o.signer_title,signed_at:o.signed_at,sigUrl:u})}
load().then(render).catch(()=>{})
