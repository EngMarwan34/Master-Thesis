const $=s=>document.querySelector(s),sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
try{document.documentElement.dataset.theme=localStorage.getItem('portal-theme')||'light'}catch(e){}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme)document.documentElement.dataset.theme=e.data.portalTheme})
const toast=(m,o)=>window.notify?notify(m,o):alert(m)
const ROLES={supervisor:'مشرف',technician:'فني',client:'عميل'}
const CATS=['تبريد','معدات طبخ','معدات مغاسل']
const DEPTS=['صيانة الرياض','صيانة جدة','صيانة المدينة','صيانة الخبر']
let users=[],mods=[],grants={},ucl={},clients=[],emails={},filter=''
async function api(body){const {data:{session}}=await sb.auth.getSession()
  const r=await fetch(PORTAL_CONFIG.url+'/functions/v1/admin-users',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+session.access_token,apikey:PORTAL_CONFIG.key},body:JSON.stringify(body)})
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'فشل الطلب');return j}
async function load(){
  const [u,m,g,c]=await Promise.all([sb.from('profiles').select('*').order('role').order('full_name'),sb.from('portal_modules').select('*').order('sort'),sb.from('user_modules').select('*'),sb.from('clients').select('id,name_ar')])
  const uc=await sb.from('user_clients').select('*');ucl={};(uc.data||[]).forEach(r=>(ucl[r.user_id]??=[]).push(r.client_id))
  if(u.error){document.body.innerHTML='<main><p>هذه الصفحة للمشرف فقط.</p></main>';return false}
  users=u.data;mods=m.data;clients=c.data||[];grants={};(g.data||[]).forEach(r=>(grants[r.user_id]??=[]).push(r.module_id))
  try{emails=(await api({action:'list_emails'})).emails||{}}catch(e){emails={}}
  return true}
function renderUsers(){
  const cnt=r=>users.filter(u=>u.role===r).length
  const chips=[['','الكل ('+users.length+')'],['technician','الفنيون ('+cnt('technician')+')'],['supervisor','المشرفون ('+cnt('supervisor')+')'],['client','العملاء ('+cnt('client')+')']]
  $('#users').innerHTML='<div class="tabs">'+chips.map(([k,l])=>'<button data-flt="'+k+'" class="'+(filter===k?'on':'')+'">'+l+'</button>').join('')+'</div>'
  +users.filter(u=>!filter||u.role===filter).map(u=>'<div class="card urow"><div class="face">'+esc(u.full_name.trim().slice(0,1))+'</div><div class="grow"><b>'+esc(u.full_name)+'</b><small dir="auto">'+esc(emails[u.id]||'')+'</small><small>'+(u.role==='supervisor'&&u.scope==='limited'?'مسؤول (صلاحيات محدودة)':ROLES[u.role])+((u.specialties||[]).length?' · '+esc(u.specialties.join('، ')):'')+(u.phone?' · '+esc(u.phone):'')+'</small><div>'+(u.active?'':'<span class="chip off">موقوف</span>')
   +(u.role==='supervisor'&&u.scope!=='limited'?'<span class="chip">كل الأقسام</span>':(u.role==='supervisor'?'<span class="chip">عملاء: '+((ucl[u.id]||[]).length||'لا أحد')+'</span>':'')+(grants[u.id]||[]).map(id=>'<span class="chip">'+esc((mods.find(m=>m.id===id)||{}).title||id)+'</span>').join('')||'<span class="chip off">بلا صلاحيات</span>')+'</div></div><button data-edit="'+u.id+'">تعديل</button><button data-pw="'+u.id+'">كلمة المرور</button>'+(u.role==='client'||u.role==='technician'?'<button data-as="'+u.id+'" title="يفتح بوابة المستخدم كما يراها">دخول كمستخدم</button>':'')+'<button data-del="'+u.id+'" class="danger">حذف</button></div>').join('')}
function modChecks(sel,sup){return '<div class="mods">'+mods.map(m=>'<label><input type="checkbox" name="mod" value="'+m.id+'" '+((sel||[]).includes(m.id)||sup?'checked':'')+(sup?' disabled':'')+'>'+esc(m.title)+'</label>').join('')+'</div>'+(sup?'<p class="hint">المشرف يملك كل الأقسام دائماً (بما فيها الإدارة).</p>':'')}
function userForm(u){
  const n=!u,lim=u&&u.scope==='limited',sup=u&&u.role==='supervisor'&&!lim
  $('#dform').innerHTML='<h2>'+(n?'حساب جديد':'تعديل: '+esc(u.full_name))+'</h2><div class="f">'
   +(n?'<label>البريد الإلكتروني<input name="email" type="email" required dir="ltr"></label><label>كلمة المرور (8 أحرف+)<input name="password" type="text" minlength="8" required dir="ltr"></label>':'')
   +(n?'':'<label>البريد الإلكتروني (للدخول)<input name="email" type="email" required dir="ltr" value="'+esc(emails[u.id])+'"></label>')+'<label>الاسم<input name="full_name" required value="'+esc(u?.full_name)+'"></label><div class="two"><label>الدور<select name="role">'+Object.entries(ROLES).map(([k,v])=>'<option value="'+k+'" '+((lim?'limited':(u?.role||'technician'))===k?'selected':'')+'>'+v+'</option>').join('')+'<option value="limited" '+(lim?'selected':'')+'>مسؤول (صلاحيات محدودة)</option>'+'</select></label>'
   +'<label>الجوال<input name="phone" dir="ltr" value="'+esc(u?.phone)+'"></label></div><div class="two"><label>التخصصات (للفنيين)<div class="mods">'+CATS.map(x=>'<label><input type="checkbox" name="spec" value="'+x+'" '+((u?.specialties||[]).includes(x)?'checked':'')+'>'+x+'</label>').join('')+'</div></label>'
   +'<label>العميل المرتبط (لحسابات العملاء)<select name="client_id"><option value="">—</option>'+clients.map(c=>'<option value="'+c.id+'" '+(u?.client_id===c.id?'selected':'')+'>'+esc(c.name_ar)+'</option>').join('')+'</select></label></div>'
   +(n?'':'<label><span><input type="checkbox" name="active" '+(u.active?'checked':'')+' style="width:auto;min-height:0"> الحساب مفعّل</span></label>')
   +'<div id="climit" style="display:'+(lim?'block':'none')+'"><b>العملاء المسموحون (للمسؤول فقط)</b><div class="mods">'+clients.map(c=>'<label><input type="checkbox" name="cl" value="'+c.id+'" '+((ucl[u?.id]||[]).includes(c.id)?'checked':'')+'>'+esc(c.name_ar)+'</label>').join('')+'</div></div><div><b>الأقسام المسموحة</b>'+modChecks(n?[]:grants[u.id],sup)+'</div></div><div class="acts"><button value="cancel" type="button" id="cx">إلغاء</button><button class="primary" id="sv" type="submit" value="ok">حفظ</button></div>'
  $('#dform [name=role]').onchange=e=>{$('#climit').style.display=e.target.value==='limited'?'block':'none'};
  $('#dlg').showModal();$('#cx').onclick=()=>$('#dlg').close()
  $('#dform').onsubmit=async e=>{e.preventDefault();const f=new FormData($('#dform')),mv=f.getAll('mod'),btn=$('#sv'),rl=f.get('role')==='limited'?'supervisor':f.get('role'),sc=f.get('role')==='limited'?'limited':'full';btn.disabled=true
    try{
      if(n){await api({action:'create',email:f.get('email'),password:f.get('password'),full_name:f.get('full_name').trim(),role:rl,scope:sc,clients:f.getAll('cl'),phone:f.get('phone'),specialties:f.getAll('spec'),client_id:f.get('client_id')||null,modules:mv})}
      else{const em=String(f.get('email')||'').trim().toLowerCase();if(em&&em!==(emails[u.id]||'').toLowerCase())await api({action:'update_email',user_id:u.id,email:em})
        const p={full_name:f.get('full_name').trim(),role:rl,scope:sc,phone:f.get('phone')||null,specialties:f.getAll('spec'),client_id:f.get('client_id')||null,active:f.get('active')==='on'}
        const {error}=await sb.from('profiles').update(p).eq('id',u.id);if(error)throw error
        await sb.from('user_clients').delete().eq('user_id',u.id)
        if(sc==='limited'&&f.getAll('cl').length){const {error:e3}=await sb.from('user_clients').insert(f.getAll('cl').map(c=>({user_id:u.id,client_id:c})));if(e3)throw e3}
        if(rl!=='supervisor'||sc==='limited'){await sb.from('user_modules').delete().eq('user_id',u.id)
          if(mv.length){const {error:e2}=await sb.from('user_modules').insert(mv.map(m=>({user_id:u.id,module_id:m})));if(e2)throw e2}}}
      $('#dlg').close();toast('تم الحفظ');await refresh()
    }catch(err){toast('تعذر الحفظ: '+(err.message||err))}finally{btn.disabled=false}}}
async function setPw(u){const pw=prompt('كلمة مرور جديدة لـ '+u.full_name+' (8 أحرف على الأقل)');if(!pw)return
  try{await api({action:'set_password',user_id:u.id,password:pw});toast('تم تغيير كلمة المرور')}catch(e){toast('تعذر: '+e.message)}}
async function asUser(u){
  if(!confirm('سأنشئ رابط دخول لمرة واحدة بحساب «'+u.full_name+'» لتطّلع على ما يراه. لن تتغير كلمة مروره. افتح الرابط في نافذة خاصة (Incognito) حتى لا تخرج من حسابك. متابعة؟'))return
  try{const r=await api({action:'impersonate',user_id:u.id});const link=new URL('../index.html',location.href);link.searchParams.set('as',r.token_hash)
    try{await navigator.clipboard.writeText(link.href);toast('نُسخ رابط الدخول. الصقه في نافذة خاصة (صالح ساعة ولمرة واحدة)')}catch(e){prompt('انسخ الرابط وافتحه في نافذة خاصة (صالح ساعة ولمرة واحدة):',link.href)}
  }catch(e){toast('تعذر: '+e.message)}}
async function delUser(u){if(!confirm('حذف حساب «'+u.full_name+'» نهائياً؟ إن كان له زيارات سابقة فلن يُحذف (أوقفه بدلاً من ذلك).'))return
  try{await api({action:'delete_user',user_id:u.id});users=users.filter(x=>x.id!==u.id);renderUsers();toast('تم الحذف')}catch(e){toast(e.message)}}
function modCard(m){const custom=m.kind!=='builtin'
  return '<div class="card" data-m="'+m.id+'"><div class="grid2"><label>العنوان<input data-k="title" value="'+esc(m.title)+'"></label><label>الترتيب<input data-k="sort" type="number" value="'+m.sort+'"></label></div><label style="display:block;margin-top:10px">الوصف<input data-k="description" value="'+esc(m.description)+'"></label>'
   +(m.kind==='link'?'<label style="display:block;margin-top:10px">الرابط (يُفتح في نافذة جديدة)<input data-k="url" dir="ltr" value="'+esc(m.url)+'"></label>':'')
   +(m.kind==='page'?'<label style="display:block;margin-top:10px">محتوى الصفحة (نص؛ سطر فارغ = فقرة جديدة، والروابط تُحوَّل تلقائياً)<textarea data-k="content" style="min-height:160px">'+esc(m.content)+'</textarea></label>':'')
   +'<div class="urow" style="margin-top:10px"><label><input type="checkbox" data-k="enabled" '+(m.enabled?'checked':'')+' style="width:auto;min-height:0"> مفعّل</label>'+(custom?'<span class="chip">'+(m.kind==='link'?'رابط خارجي':'صفحة نصية')+'</span>':'<span class="chip">قسم أساسي</span>')+'<span class="spacer"></span>'+(custom?'<button data-delm="'+m.id+'" class="danger">حذف</button>':'')+'<button class="primary" data-savem="'+m.id+'">حفظ</button></div></div>'}
function renderModules(){
  $('#modules').innerHTML='<div class="urow" style="margin-bottom:12px"><p class="hint" style="margin:0;flex:1">غيّر اسم القسم ووصفه وترتيبه، أو أخفِه. أضف أقساماً جديدة (رابط أو صفحة نصية) وامنح الصلاحية عليها من تبويب المستخدمين.</p><button data-addm="link">+ قسم رابط</button><button data-addm="page">+ صفحة نصية</button></div>'+mods.map(modCard).join('')}
async function addModule(kind){const title=prompt(kind==='link'?'اسم القسم (يفتح رابطاً خارجياً)':'اسم الصفحة');if(!title)return
  const id='c'+Date.now().toString(36);const {error}=await sb.from('portal_modules').insert({id,title:title.trim(),description:'',sort:(mods.reduce((a,m)=>Math.max(a,m.sort),0)+1),kind,enabled:true,url:kind==='link'?'https://':null,content:kind==='page'?'':null})
  toast(error?'تعذر الإضافة: '+error.message:'أُضيف — أكمل بياناته ثم احفظ');await refresh()}
let brand={}
async function renderBrand(){
  const {data}=await sb.from('portal_settings').select('*').eq('key','brand').maybeSingle();brand=data?.value||{}
  $('#brand').innerHTML='<div class="card"><div class="f"><div class="two"><label>اسم الشركة<input id="b_company" value="'+esc(brand.company)+'"></label><label>لون الهوية<input id="b_color" type="color" value="'+esc(brand.color||'#255ee8')+'" style="padding:2px;height:44px"></label></div><label>شريط إعلان في الصفحة الرئيسية (اختياري)<input id="b_banner" value="'+esc(brand.banner)+'" placeholder="مثال: إجازة العيد من ... إلى ..."></label></div><div class="acts"><button class="primary" id="saveBrand">حفظ</button></div><p class="hint">يظهر التغيير لكل المستخدمين عند فتح الموقع.</p></div>'
  $('#saveBrand').onclick=async()=>{const v={...brand,company:$('#b_company').value.trim()||'المحتسب',color:$('#b_color').value,banner:$('#b_banner').value.trim()}
    const {error}=await sb.from('portal_settings').upsert({key:'brand',value:v,updated_at:new Date().toISOString()});toast(error?'تعذر الحفظ':'تم الحفظ — حدّث الصفحة لرؤية التغيير')}}
const FALLBACK={'صيانة المدينة':['علي عدنان','فرمان قدير','مصطفى بسطاوي'],'صيانة جدة':['محمد رجب','محمود فتحي','محمد زبير','عمر فاروق','محمد ناصر','مد افضل','شايك','عادل'],'صيانة الرياض':['زهير','افتاب','جليل','امجاد','خالد','فهد خان','شيبو','احمد الهربوك','محمد مجدي','محمد صابر'],'صيانة الخبر':['اسد الله','صادق','بونا','عبدالحميد']}
async function renderLists(){
  const {data}=await sb.from('portal_settings').select('*').eq('key','forms_names').maybeSingle();const v=data?.value&&Object.keys(data.value).length?data.value:FALLBACK
  $('#lists').innerHTML='<p class="hint">أسماء الفنيين التي تظهر في قائمة نموذج «بدل وجبة» لكل قسم — اسم في كل سطر.</p><div class="grid2">'+DEPTS.map(d=>'<div class="card"><b>'+d+'</b><textarea data-d="'+d+'" style="margin-top:8px;min-height:160px">'+esc((v[d]||[]).join('\n'))+'</textarea></div>').join('')+'</div><div class="acts"><button class="primary" id="saveLists">حفظ القوائم</button></div>'
  $('#saveLists').onclick=async()=>{const o={};document.querySelectorAll('#lists textarea').forEach(t=>o[t.dataset.d]=t.value.split('\n').map(x=>x.trim()).filter(Boolean))
    const {error}=await sb.from('portal_settings').upsert({key:'forms_names',value:o,updated_at:new Date().toISOString()});toast(error?'تعذر الحفظ':'تم الحفظ')}}

async function mailApi(body){const {data:{session}}=await sb.auth.getSession()
  const r=await fetch(PORTAL_CONFIG.url+'/functions/v1/po-digest',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+session.access_token,apikey:PORTAL_CONFIG.key},body:JSON.stringify(body)})
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'فشل الطلب');return j}
async function renderMail(){
  let d;try{d=await mailApi({action:'get'})}catch(e){$('#mail').innerHTML='<div class="card">'+esc(e.message)+'</div>';return}
  const s=d.settings
  $('#mail').innerHTML='<p class="hint">إيميل أسبوعي (الأحد 8:00 صباحاً بتوقيت الرياض) بأوامر الشراء المتأخرة. يُرسل من حساب Gmail أدناه عبر «كلمة مرور التطبيق». لا يُرسل شيء إذا لا توجد متأخرات.</p>'
  +'<div class="card"><div class="f"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="m_on" '+(s.enabled?'checked':'')+' style="width:auto"> تفعيل الإرسال الأسبوعي</label>'
  +'<div class="two"><label>إيميل Gmail المُرسِل<input id="m_user" dir="ltr" value="'+esc(s.gmail_user||'')+'" placeholder="name@gmail.com"></label><label>اسم المُرسِل<input id="m_name" value="'+esc(s.from_name||'')+'"></label></div>'
  +'<label>كلمة مرور التطبيق (16 حرفاً) '+(d.has_password?'<span class="hint">— محفوظة، اتركها فارغة للإبقاء عليها</span>':'')+'<input id="m_pw" type="password" dir="ltr" autocomplete="new-password" placeholder="xxxx xxxx xxxx xxxx"></label>'
  +'<div class="card" style="margin:0"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="m_con" '+(s.customer_enabled?'checked':'')+' style="width:auto"> إرسال تذكير سداد تلقائي للعملاء (أسبوعياً، مع نسخة للمستلمين أدناه)</label><label style="max-width:300px">تذكير الفواتير غير المسددة بعد (يوم من الإصدار)<input id="m_cd" type="number" min="1" max="365" value="'+(s.customer_after_days||30)+'"></label><div id="m_cl" class="hint">جارٍ تحميل العملاء…</div></div>'
  +'<label>المستلمون ونسخة التذكيرات (إيميل في كل سطر)<textarea id="m_rec" dir="ltr" style="min-height:90px">'+esc((s.recipients||[]).join('\n'))+'</textarea></label>'
  +'<div class="hint">آخر إرسال: '+(s.last_sent_at?new Date(s.last_sent_at).toLocaleString('ar-SA'):'—')+' · '+esc(s.last_result||'—')+'</div>'
  +'<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="primary" id="m_save">حفظ</button><button id="m_prev">معاينة</button><button id="m_test">إرسال تجربة لي (Gmail المُرسِل)</button><button id="m_now">أرسل الآن للمستلمين</button></div></div></div><div id="m_view"></div>'
  mailApi({action:'cust_list'}).then(r=>{$('#m_cl').innerHTML=r.list.length?'<table><thead><tr><th>العميل</th><th>فواتير متأخرة</th><th>المبلغ</th><th>الإيميل</th><th></th></tr></thead><tbody>'+r.list.map(c=>'<tr><td>'+esc(c.name)+'</td><td>'+c.n+'</td><td>'+Number(c.total).toLocaleString('en-US')+'</td><td dir="ltr">'+(c.emails.join(', ')||'<span style="color:#d0495c">لا يوجد — أضفه من صفحة العميل</span>')+'</td><td class="rowacts"><button data-cp="'+c.id+'">معاينة</button>'+(c.emails.length?'<button class="primary" data-cs="'+c.id+'" data-cn="'+esc(c.name)+'">أرسل الآن</button>':'')+'</td></tr>').join('')+'</tbody></table>':'لا توجد فواتير متأخرة حالياً.'}).catch(()=>{$('#m_cl').textContent='تعذر التحميل'})
  $('#mail').onclick=async e=>{const t=e.target;if(t.dataset.cp){try{const r=await mailApi({action:'cust_preview',customer_id:t.dataset.cp});$('#m_view').innerHTML='<div class="card"><b>معاينة تذكير العميل</b><div class="hint" dir="ltr">إلى: '+esc(r.to.join(', ')||'— لا يوجد إيميل —')+' | نسخة: '+esc((r.cc||[]).join(', '))+'</div><div style="margin-top:10px;border:1px solid var(--line);border-radius:12px;padding:12px">'+r.html+'</div></div>'}catch(x){toast('تعذر: '+x.message,{type:'error'})}}
    if(t.dataset.cs&&confirm('سيُرسل تذكير سداد فعلي إلى إيميل العميل «'+t.dataset.cn+'» مع نسخة لك. متابعة؟')){t.disabled=true;try{const r=await mailApi({action:'cust_send',customer_id:t.dataset.cs});toast('تم الإرسال إلى '+r.to.join('، '))}catch(x){toast('تعذر: '+x.message,{type:'error'})}t.disabled=false}}
  const save=async()=>{await mailApi({action:'save',enabled:$('#m_on').checked,customer_enabled:$('#m_con').checked,customer_after_days:$('#m_cd').value,gmail_user:$('#m_user').value,from_name:$('#m_name').value,password:$('#m_pw').value,recipients:$('#m_rec').value.split(/[\n,;\s]+/).filter(Boolean)})}
  const run=(id,fn)=>{$(id).onclick=async()=>{const b=$(id);b.disabled=true;try{await fn()}catch(e){toast('تعذر: '+e.message,{type:'error'})}b.disabled=false}}
  run('#m_save',async()=>{await save();toast('تم الحفظ');renderMail()})
  run('#m_prev',async()=>{const r=await mailApi({action:'preview'});$('#m_view').innerHTML='<div class="card"><b>معاينة ('+r.count+' متأخر)</b><div style="margin-top:10px;border:1px solid var(--line);border-radius:12px;padding:12px">'+r.html+'</div></div>'})
  run('#m_test',async()=>{await save();const r=await mailApi({action:'test'});toast('تم إرسال تجربة إلى '+r.to.join('، '))})
  run('#m_now',async()=>{if(!confirm('إرسال الإيميل الآن إلى كل المستلمين؟'))return;await save();const r=await mailApi({action:'send_now'});toast('تم الإرسال إلى '+r.to.length+' مستلم');renderMail()})}
async function refresh(){if(await load()){renderUsers();renderModules()}}
document.addEventListener('click',async e=>{const t=e.target
  if(t.dataset.edit)userForm(users.find(u=>u.id===t.dataset.edit))
  if(t.dataset.pw)setPw(users.find(u=>u.id===t.dataset.pw))
  if(t.dataset.as)asUser(users.find(u=>u.id===t.dataset.as))
  if(t.dataset.del)delUser(users.find(u=>u.id===t.dataset.del))
  if(t.dataset.flt!==undefined&&t.closest('#users')){filter=t.dataset.flt;renderUsers()}
  if(t.dataset.addm)addModule(t.dataset.addm)
  if(t.dataset.delm&&confirm('حذف هذا القسم نهائياً؟ ستُزال صلاحيات الوصول إليه من الجميع.')){const {error}=await sb.from('portal_modules').delete().eq('id',t.dataset.delm);toast(error?'تعذر الحذف':'تم الحذف');await refresh()}
  if(t.dataset.savem){const c=t.closest('.card'),g=k=>c.querySelector('[data-k='+k+']'),p={title:g('title').value.trim(),description:g('description').value.trim(),sort:+g('sort').value||0,enabled:g('enabled').checked};if(g('url'))p.url=g('url').value.trim();if(g('content'))p.content=g('content').value
    const {error}=await sb.from('portal_modules').update(p).eq('id',t.dataset.savem);toast(error?'تعذر الحفظ':'تم الحفظ — حدّث الصفحة لرؤية التغيير')}
  if(t.closest('#tabs')&&t.dataset.t){document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b===t));['users','modules','brand','lists','mail','glossary'].forEach(id=>$('#'+id).hidden=id!==t.dataset.t)
    if(t.dataset.t==='brand')renderBrand();if(t.dataset.t==='lists')renderLists();if(t.dataset.t==='mail')renderMail();if(t.dataset.t==='glossary')renderGlossary()}})
$('#newUser').onclick=()=>userForm(null)
refresh()

/* ===== القاموس: ترجمة أسماء العملاء والفنادق والأجهزة والمواقع والموظفين (عربي ↔ English) ===== */
const KINDS={client:'عميل / فندق',asset:'جهاز',location:'موقع',person:'موظف',other:'تصنيف / حالة',ui:'واجهة'}
let gl={rows:[],miss:[],q:'',f:'all'}
async function renderGlossary(){
  const box=$('#glossary');box.innerHTML='<p class="hint">جارٍ التحميل…</p>'
  const [a,b]=await Promise.all([sb.from('i18n_terms').select('*').order('kind').order('ar').limit(5000),sb.rpc('i18n_missing')])
  if(a.error){box.innerHTML='<p class="hint">تعذر التحميل: '+esc(a.error.message)+'</p>';return}
  gl.rows=a.data||[];gl.miss=b.data||[];drawGlossary()}
function drawGlossary(){
  const q=gl.q.trim().toLowerCase(),rows=gl.rows.filter(r=>(gl.f==='all'||(gl.f==='review'?!r.reviewed:r.kind===gl.f))&&(!q||(r.ar+' '+r.en).toLowerCase().includes(q))).slice(0,300)
  const miss=gl.miss.filter(m=>!q||m.ar.toLowerCase().includes(q)).slice(0,200)
  $('#glossary').innerHTML='<p class="hint">كل اسم هنا يُعرض بلغة كل مستخدم تلقائياً في كل الصفحات. الأسماء بالحروف اللاتينية تُعرض بالعربية عند اختيار العربية.</p>'
   +'<div class="card" style="display:grid;gap:8px"><div class="two" style="display:grid;grid-template-columns:2fr 1fr;gap:8px"><input id="gq" type="search" placeholder="ابحث بالعربية أو الإنجليزية…" value="'+esc(gl.q)+'"><select id="gf"><option value="all">كل الأنواع</option><option value="review"'+(gl.f==='review'?' selected':'')+'>غير مراجَع</option>'+Object.keys(KINDS).map(k=>'<option value="'+k+'"'+(gl.f===k?' selected':'')+'>'+KINDS[k]+'</option>').join('')+'</select></div>'
   +'<div class="two" style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:8px"><input id="nar" placeholder="العربية"><input id="nen" placeholder="English" dir="ltr"><select id="nk">'+Object.keys(KINDS).filter(k=>k!=='ui').map(k=>'<option value="'+k+'">'+KINDS[k]+'</option>').join('')+'</select><button class="primary" id="nadd">+ إضافة</button></div></div>'
   +(miss.length?'<div class="sec"><h2>بيانات بلا ترجمة ('+gl.miss.length+')</h2></div><div class="card" style="display:grid;gap:8px">'+miss.map(m=>'<div style="display:grid;grid-template-columns:2fr 2fr auto;gap:8px;align-items:center"><span>'+esc(m.ar)+' <small class="hint">'+(KINDS[m.kind]||'')+'</small></span><input data-mar="'+esc(m.ar)+'" data-mk="'+m.kind+'" dir="ltr" placeholder="English"><button data-msave="1">حفظ</button></div>').join('')+'</div>':'<p class="hint">✓ كل بيانات الأسماء لها ترجمة.</p>')
   +'<div class="sec"><h2>القاموس ('+gl.rows.length+')</h2></div><div class="card" style="display:grid;gap:6px">'+(rows.length?rows.map(r=>'<div style="display:grid;grid-template-columns:2fr 2fr 110px 70px auto;gap:6px;align-items:center" data-t="'+esc(r.ar)+'"><span>'+esc(r.ar)+'</span><input data-en value="'+esc(r.en)+'" dir="ltr"><small class="hint">'+(KINDS[r.kind]||r.kind)+'</small><label style="display:flex;gap:4px;align-items:center;font-size:12px"><input type="checkbox" data-rv '+(r.reviewed?'checked':'')+' style="width:auto;min-height:0"> مراجَع</label><button data-gdel class="danger" style="padding:2px 10px;min-height:30px">×</button></div>').join(''):'<p class="hint">لا نتائج.</p>')+(gl.rows.length>300&&!q?'<p class="hint">يُعرض أول 300؛ استخدم البحث.</p>':'')+'</div>'}
async function saveTerm(ar,en,kind,reviewed){const {error}=await sb.from('i18n_terms').upsert({ar,en,kind,reviewed,updated_at:new Date().toISOString()});if(error){toast('تعذر الحفظ: '+error.message);return false}
  try{localStorage.removeItem('i18n-gl')}catch(e){};window.I18N&&I18N.reloadTerms();return true}
document.addEventListener('input',e=>{if(e.target.id==='gq'){gl.q=e.target.value;clearTimeout(drawGlossary.t);drawGlossary.t=setTimeout(()=>{drawGlossary();const i=$('#gq');i.focus();i.setSelectionRange(i.value.length,i.value.length)},250)}})
document.addEventListener('change',async e=>{const t=e.target
  if(t.id==='gf'){gl.f=t.value;drawGlossary();return}
  const row=t.closest('[data-t]');if(!row)return;const r=gl.rows.find(x=>x.ar===row.dataset.t);if(!r)return
  if(t.hasAttribute('data-en')||t.hasAttribute('data-rv')){const en=row.querySelector('[data-en]').value.trim(),rv=row.querySelector('[data-rv]').checked;if(!en)return toast('اكتب الترجمة');if(await saveTerm(r.ar,en,r.kind,rv)){r.en=en;r.reviewed=rv;toast('تم الحفظ')}}})
document.addEventListener('click',async e=>{const t=e.target
  if(t.id==='nadd'){const ar=$('#nar').value.trim(),en=$('#nen').value.trim(),k=$('#nk').value;if(!ar||!en)return toast('أدخل العربية والإنجليزية');if(await saveTerm(ar,en,k,true)){toast('تمت الإضافة');renderGlossary()}}
  if(t.dataset&&t.dataset.msave){const i=t.previousElementSibling,en=i.value.trim();if(!en)return toast('اكتب الترجمة');if(await saveTerm(i.dataset.mar,en,i.dataset.mk,true)){toast('تم الحفظ');renderGlossary()}}
  if(t.hasAttribute&&t.hasAttribute('data-gdel')){const row=t.closest('[data-t]');if(!confirm('حذف هذه الترجمة؟'))return;const {error}=await sb.from('i18n_terms').delete().eq('ar',row.dataset.t);if(error)return toast('تعذر الحذف');try{localStorage.removeItem('i18n-gl')}catch(e2){};gl.rows=gl.rows.filter(x=>x.ar!==row.dataset.t);drawGlossary();toast('تم الحذف')}})
