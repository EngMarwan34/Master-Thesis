const $=s=>document.querySelector(s),sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
try{document.documentElement.dataset.theme=localStorage.getItem('portal-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme)document.documentElement.dataset.theme=e.data.portalTheme})
const toast=m=>{const t=$('#toast');t.textContent=m;t.className='show';setTimeout(()=>t.className='',3800)}
const ROLES={supervisor:'مشرف',technician:'فني',client:'عميل'}
const DEPTS=['صيانة الرياض','صيانة جدة','صيانة المدينة','صيانة الخبر']
let users=[],mods=[],grants={},clients=[]
async function load(){
  const [u,m,g,c]=await Promise.all([sb.from('profiles').select('*').order('role').order('full_name'),sb.from('portal_modules').select('*').order('sort'),sb.from('user_modules').select('*'),sb.from('clients').select('id,name_ar')])
  if(u.error){document.body.innerHTML='<main><p>هذه الصفحة للمشرف فقط.</p></main>';return false}
  users=u.data;mods=m.data;clients=c.data||[];grants={};(g.data||[]).forEach(r=>(grants[r.user_id]??=[]).push(r.module_id));return true}
function renderUsers(){
  $('#users').innerHTML=users.map(u=>'<div class="card urow"><div class="face">'+esc(u.full_name.trim().slice(0,1))+'</div><div class="grow"><b>'+esc(u.full_name)+'</b><small>'+ROLES[u.role]+(u.specialty?' · '+esc(u.specialty):'')+(u.phone?' · '+esc(u.phone):'')+'</small><div>'+(u.active?'':'<span class="chip off">موقوف</span>')
   +(u.role==='supervisor'?'<span class="chip">كل الأقسام</span>':(grants[u.id]||[]).map(id=>'<span class="chip">'+esc((mods.find(m=>m.id===id)||{}).title||id)+'</span>').join('')||'<span class="chip off">بلا صلاحيات</span>')+'</div></div><button data-edit="'+u.id+'">تعديل</button><button data-pw="'+u.id+'">كلمة المرور</button></div>').join('')}
function modChecks(sel,sup){return '<div class="mods">'+mods.map(m=>'<label><input type="checkbox" name="mod" value="'+m.id+'" '+((sel||[]).includes(m.id)||sup?'checked':'')+(sup?' disabled':'')+'>'+esc(m.title)+'</label>').join('')+'</div>'+(sup?'<p class="hint">المشرف يملك كل الأقسام دائماً (بما فيها الإدارة).</p>':'')}
function userForm(u){
  const n=!u,sup=u&&u.role==='supervisor'
  $('#dform').innerHTML='<h2>'+(n?'حساب جديد':'تعديل: '+esc(u.full_name))+'</h2><div class="f">'
   +(n?'<label>البريد الإلكتروني<input name="email" type="email" required dir="ltr"></label><label>كلمة المرور (8 أحرف+)<input name="password" type="text" minlength="8" required dir="ltr"></label>':'')
   +'<label>الاسم<input name="full_name" required value="'+esc(u?.full_name)+'"></label><div class="two"><label>الدور<select name="role">'+Object.entries(ROLES).map(([k,v])=>'<option value="'+k+'" '+((u?.role||'technician')===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
   +'<label>الجوال<input name="phone" dir="ltr" value="'+esc(u?.phone)+'"></label></div><div class="two"><label>التخصص (للفنيين)<select name="specialty"><option value="">—</option>'+['تبريد','معدات طبخ','معدات غسيل','كهرباء'].map(x=>'<option '+(u?.specialty===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'
   +'<label>العميل المرتبط (لحسابات العملاء)<select name="client_id"><option value="">—</option>'+clients.map(c=>'<option value="'+c.id+'" '+(u?.client_id===c.id?'selected':'')+'>'+esc(c.name_ar)+'</option>').join('')+'</select></label></div>'
   +(n?'':'<label><span><input type="checkbox" name="active" '+(u.active?'checked':'')+' style="width:auto;min-height:0"> الحساب مفعّل</span></label>')
   +'<div><b>الأقسام المسموحة</b>'+modChecks(n?[]:grants[u.id],sup)+'</div></div><div class="acts"><button value="cancel" type="button" id="cx">إلغاء</button><button class="primary" id="sv" type="submit" value="ok">حفظ</button></div>'
  $('#dlg').showModal();$('#cx').onclick=()=>$('#dlg').close()
  $('#dform').onsubmit=async e=>{e.preventDefault();const f=new FormData($('#dform')),mv=f.getAll('mod'),btn=$('#sv');btn.disabled=true
    try{
      if(n){const {data:{session}}=await sb.auth.getSession()
        const r=await fetch(PORTAL_CONFIG.url+'/functions/v1/admin-users',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+session.access_token,apikey:PORTAL_CONFIG.key},body:JSON.stringify({action:'create',email:f.get('email'),password:f.get('password'),full_name:f.get('full_name').trim(),role:f.get('role'),phone:f.get('phone'),specialty:f.get('specialty')||null,client_id:f.get('client_id')||null,modules:mv})})
        const j=await r.json();if(!r.ok)throw new Error(j.error||'فشل')}
      else{const p={full_name:f.get('full_name').trim(),role:f.get('role'),phone:f.get('phone')||null,specialty:f.get('specialty')||null,client_id:f.get('client_id')||null,active:f.get('active')==='on'}
        const {error}=await sb.from('profiles').update(p).eq('id',u.id);if(error)throw error
        if(!sup){await sb.from('user_modules').delete().eq('user_id',u.id)
          if(mv.length){const {error:e2}=await sb.from('user_modules').insert(mv.map(m=>({user_id:u.id,module_id:m})));if(e2)throw e2}}}
      $('#dlg').close();toast('تم الحفظ');await refresh()
    }catch(err){toast('تعذر الحفظ: '+(err.message||err))}finally{btn.disabled=false}}}
async function setPw(u){const pw=prompt('كلمة مرور جديدة لـ '+u.full_name+' (8 أحرف على الأقل)');if(!pw)return
  const {data:{session}}=await sb.auth.getSession()
  const r=await fetch(PORTAL_CONFIG.url+'/functions/v1/admin-users',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+session.access_token,apikey:PORTAL_CONFIG.key},body:JSON.stringify({action:'set_password',user_id:u.id,password:pw})})
  const j=await r.json();toast(r.ok?'تم تغيير كلمة المرور':'تعذر: '+(j.error||''))}
function renderModules(){
  $('#modules').innerHTML='<p class="hint">غيّر اسم القسم ووصفه وترتيبه، أو أخفِه عن الجميع مؤقتاً.</p>'+mods.map(m=>'<div class="card" data-m="'+m.id+'"><div class="grid2"><label>العنوان<input data-k="title" value="'+esc(m.title)+'"></label><label>الترتيب<input data-k="sort" type="number" value="'+m.sort+'"></label></div><label style="display:block;margin-top:10px">الوصف<input data-k="description" value="'+esc(m.description)+'"></label><div class="urow" style="margin-top:10px"><label><input type="checkbox" data-k="enabled" '+(m.enabled?'checked':'')+' style="width:auto;min-height:0"> مفعّل</label><span class="spacer"></span><button class="primary" data-savem="'+m.id+'">حفظ</button></div></div>').join('')}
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
async function refresh(){if(await load()){renderUsers();renderModules()}}
document.addEventListener('click',async e=>{const t=e.target
  if(t.dataset.edit)userForm(users.find(u=>u.id===t.dataset.edit))
  if(t.dataset.pw)setPw(users.find(u=>u.id===t.dataset.pw))
  if(t.dataset.savem){const c=t.closest('.card'),g=k=>c.querySelector('[data-k='+k+']'),p={title:g('title').value.trim(),description:g('description').value.trim(),sort:+g('sort').value||0,enabled:g('enabled').checked}
    const {error}=await sb.from('portal_modules').update(p).eq('id',t.dataset.savem);toast(error?'تعذر الحفظ':'تم الحفظ — حدّث الصفحة لرؤية التغيير')}
  if(t.closest('#tabs')&&t.dataset.t){document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b===t));['users','modules','brand','lists'].forEach(id=>$('#'+id).hidden=id!==t.dataset.t)
    if(t.dataset.t==='brand')renderBrand();if(t.dataset.t==='lists')renderLists()}})
$('#newUser').onclick=()=>userForm(null)
refresh()
