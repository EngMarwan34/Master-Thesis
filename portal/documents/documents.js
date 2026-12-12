const $=s=>document.querySelector(s),sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
try{document.documentElement.dataset.theme=localStorage.getItem('portal-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme)document.documentElement.dataset.theme=e.data.portalTheme})
const toast=m=>{const t=$('#toast');t.textContent=m;t.className='show';setTimeout(()=>t.className='',4000)}
const BUCKET='official-docs'
const DEFAULT_CATS=['الرقم الضريبي','السجل التجاري','العنوان الوطني','الحساب البنكي الراجحي','الحساب البنكي السعودي الفرنسي','هويات الفنيين','استمارات السيارات','أخرى']
let docs=[],cats=[],cat='',me=null
const fmtSize=n=>!n?'':n>1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB'
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'})
const daysLeft=d=>Math.round((new Date(d+'T00:00:00Z')-new Date(today()+'T00:00:00Z'))/864e5)
const kind=d=>{const m=(d.mime||'').toLowerCase(),n=d.file_name.toLowerCase();return m.includes('pdf')||n.endsWith('.pdf')?'PDF':m.startsWith('image/')?'IMG':/\.(docx?|xlsx?)$/.test(n)?n.split('.').pop().toUpperCase():'ملف'}
async function load(){
  const {data:{session}}=await sb.auth.getSession();if(!session)return
  const [{data:p},{data:d,error},{data:c}]=await Promise.all([sb.from('profiles').select('full_name').eq('id',session.user.id).single(),sb.from('official_docs').select('*').order('created_at',{ascending:false}),sb.from('portal_settings').select('value').eq('key','doc_categories').maybeSingle()])
  if(error){$('#list').innerHTML='<p class="empty">ليست لديك صلاحية على هذا القسم.</p>';return}
  me=p;docs=d;cats=Array.isArray(c?.value)&&c.value.length?c.value:DEFAULT_CATS;render()}
function render(){
  const q=$('#q').value.trim().toLowerCase()
  $('#cats').innerHTML=[['','الكل ('+docs.length+')'],...cats.map(c=>[c,c+' ('+docs.filter(d=>d.category===c).length+')'])].map(([k,l])=>'<button data-cat="'+esc(k)+'" class="'+(cat===k?'on':'')+'">'+esc(l)+'</button>').join('')
  const soon=docs.filter(d=>d.expires_on&&daysLeft(d.expires_on)<=60).sort((a,b)=>a.expires_on.localeCompare(b.expires_on))
  $('#warn').innerHTML=soon.length?'<div class="card"><b>تنبيه الانتهاء</b><div class="hint">'+soon.map(d=>esc(d.title)+' — '+(daysLeft(d.expires_on)<0?'منتهية منذ '+(-daysLeft(d.expires_on))+' يوم':'تنتهي بعد '+daysLeft(d.expires_on)+' يوم')).join('<br>')+'</div></div>':''
  const a=docs.filter(d=>(!cat||d.category===cat)&&(!q||[d.title,d.doc_no,d.owner_name,d.category,d.notes].join(' ').toLowerCase().includes(q)))
  $('#list').innerHTML=a.length?a.map(d=>{const dl=d.expires_on?daysLeft(d.expires_on):null
    return '<div class="doc"><div class="top"><div class="ico">'+esc(kind(d))+'</div><div style="min-width:0"><h3>'+esc(d.title)+'</h3><small>'+esc(d.category)+(d.owner_name?' · '+esc(d.owner_name):'')+'</small></div></div>'
     +(d.doc_no?'<small>الرقم: <b dir="ltr">'+esc(d.doc_no)+'</b></small>':'')
     +(d.expires_on?'<div><span class="badge '+(dl<0?'b-bad':dl<=60?'b-warn':'b-ok')+'">'+(dl<0?'منتهية':dl<=60?'تنتهي بعد '+dl+' يوم':'سارية حتى '+d.expires_on)+'</span> <small style="display:inline">'+d.expires_on+'</small></div>':'')
     +(d.notes?'<small>'+esc(d.notes)+'</small>':'')+'<small>'+esc(d.file_name)+' '+fmtSize(d.size)+' · رُفعت '+d.created_at.slice(0,10)+(d.created_by_name?' · '+esc(d.created_by_name):'')+'</small>'
     +'<div class="acts"><button data-open="'+d.id+'" class="primary" style="padding:4px 14px">عرض</button><button data-dl="'+d.id+'">تنزيل</button><button data-edit="'+d.id+'">تعديل</button><button data-del="'+d.id+'" class="danger">حذف</button></div></div>'}).join(''):'<p class="empty">لا توجد أوراق'+(docs.length?' مطابقة':' بعد — اضغط «رفع ورقة» للبدء')+'.</p>'}
async function signed(d,download){const {data,error}=await sb.storage.from(BUCKET).createSignedUrl(d.file_path,120,download?{download:d.file_name}:undefined);if(error)throw error;return data.signedUrl}
function form(d){
  const n=!d
  $('#dform').innerHTML='<h2>'+(n?'رفع ورقة رسمية':'تعديل بيانات الورقة')+'</h2><div class="f">'
   +(n?'<div class="drop" id="drop">اسحب الملف هنا أو اضغط للاختيار (PDF أو صورة، حتى 25 ميغابايت)<div id="fname" style="margin-top:6px;color:var(--ink);font-weight:700"></div><input type="file" id="file" hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.heic,.doc,.docx,.xls,.xlsx"></div>':'')
   +'<div class="two"><label>الفئة<select name="category">'+cats.map(c=>'<option '+((d?d.category:cat)===c?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label><label>العنوان<input name="title" required value="'+esc(d?.title)+'" placeholder="مثال: شهادة الرقم الضريبي"></label></div>'
   +'<div class="two"><label>رقم الورقة (اختياري)<input name="doc_no" dir="ltr" value="'+esc(d?.doc_no)+'"></label><label>تاريخ الانتهاء (اختياري)<input name="expires_on" type="date" value="'+esc(d?.expires_on)+'"></label></div>'
   +'<label>تخص (اسم الفني أو السيارة — اختياري)<input name="owner_name" value="'+esc(d?.owner_name)+'"></label><label>ملاحظات<input name="notes" value="'+esc(d?.notes)+'"></label></div>'
   +'<div class="acts2"><button type="button" id="cx">إلغاء</button><button class="primary" id="sv" type="submit">'+(n?'رفع':'حفظ')+'</button></div>'
  $('#dlg').showModal();$('#cx').onclick=()=>$('#dlg').close()
  let file=null
  if(n){const drop=$('#drop'),inp=$('#file');const pick=f=>{if(!f)return;if(f.size>26214400){toast('الملف أكبر من 25 ميغابايت');return}file=f;$('#fname').textContent=f.name;if(!$('#dform').elements.title.value)$('#dform').elements.title.value=f.name.replace(/\.[^.]+$/,'')}
    drop.onclick=()=>inp.click();inp.onchange=()=>pick(inp.files[0]);drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');pick(e.dataTransfer.files[0])}}
  $('#dform').onsubmit=async e=>{e.preventDefault();const f=new FormData($('#dform')),btn=$('#sv');btn.disabled=true
    const meta={category:f.get('category'),title:f.get('title').trim(),doc_no:f.get('doc_no').trim()||null,expires_on:f.get('expires_on')||null,owner_name:f.get('owner_name').trim()||null,notes:f.get('notes').trim()||null}
    try{
      if(n){if(!file)throw new Error('اختر ملفاً أولاً');const id=crypto.randomUUID(),ext=(file.name.match(/\.([A-Za-z0-9]+)$/)||[])[1]||'bin',path=id+'.'+ext.toLowerCase()
        const {error:ue}=await sb.storage.from(BUCKET).upload(path,file,{contentType:file.type||undefined});if(ue)throw ue
        const {data:{session}}=await sb.auth.getSession()
        const {error}=await sb.from('official_docs').insert({id,...meta,file_path:path,file_name:file.name,mime:file.type||null,size:file.size,created_by:session.user.id,created_by_name:me?.full_name||null})
        if(error){await sb.storage.from(BUCKET).remove([path]);throw error}}
      else{const {error}=await sb.from('official_docs').update({...meta,updated_at:new Date().toISOString()}).eq('id',d.id);if(error)throw error}
      $('#dlg').close();toast('تم الحفظ');await load()
    }catch(err){toast('تعذر الحفظ: '+(err.message||err))}finally{btn.disabled=false}}}
document.addEventListener('click',async e=>{const t=e.target
  if(t.dataset.cat!==undefined&&t.closest('#cats')){cat=t.dataset.cat;render()}
  const d=docs.find(x=>x.id===(t.dataset.open||t.dataset.dl||t.dataset.edit||t.dataset.del))
  try{
    if(t.dataset.open&&d)window.open(await signed(d),'_blank','noopener')
    if(t.dataset.dl&&d){const a=document.createElement('a');a.href=await signed(d,true);document.body.append(a);a.click();a.remove()}
    if(t.dataset.edit&&d)form(d)
    if(t.dataset.del&&d&&confirm('حذف «'+d.title+'» نهائياً مع ملفها؟')){await sb.storage.from(BUCKET).remove([d.file_path]);const {error}=await sb.from('official_docs').delete().eq('id',d.id);if(error)throw error;toast('تم الحذف');await load()}
  }catch(err){toast('تعذر: '+(err.message||err))}})
$('#upload').onclick=()=>form(null)
$('#addCat').onclick=async()=>{const n=prompt('اسم الفئة الجديدة');if(!n||!n.trim())return;const v=[...new Set([...cats,n.trim()])]
  const {error}=await sb.from('portal_settings').upsert({key:'doc_categories',value:v,updated_at:new Date().toISOString()});toast(error?'تعذر الحفظ (للمشرف فقط)':'أُضيفت الفئة');if(!error){cats=v;render()}}
$('#q').oninput=render
load()
