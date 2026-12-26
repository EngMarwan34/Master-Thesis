const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const ICONS={
 ppm:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
 dispatch:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M8 14h3M8 17.5h6"/>',
 forms:'<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>',
 documents:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/><circle cx="9.5" cy="10" r=".6"/>',
 po:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
 admin:'<circle cx="12" cy="8" r="3.4"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6M18.5 4.5l1 1.5 1.7.3"/>',
 cars:'<path d="M5 16V11l2-5h10l2 5v5M3 16h18v3H3zM7.5 13h.01M16.5 13h.01"/>'}
const svg=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[k]||ICONS.forms)+'</svg>'
/* تفضيلات الحساب (المظهر واللغة): تُحفظ في user_preferences لكل مستخدم. الافتراضي: نهاري + عربي */
const SHELL_T={ar:{home:'الرئيسية',sections:'الأقسام',logout:'خروج',sup:'مشرف',tech:'فني',client:'عميل',lim:'مسؤول',greet:['صباح الخير','مساء الخير','مساء النور'],kNew:'تذاكر جديدة بانتظار الجدولة',kToday:'مهام اليوم',kRev:'تقارير بانتظار الاعتماد',soon:'قريباً',lang:'اللغة',look:'المظهر',light:'فاتح',dark:'داكن'},
 en:{home:'Home',sections:'Sections',logout:'Sign out',sup:'Supervisor',tech:'Technician',client:'Client',lim:'Admin',greet:['Good morning','Good afternoon','Good evening'],kNew:'New tickets awaiting scheduling',kToday:"Today's tasks",kRev:'Reports awaiting approval',soon:'Soon',lang:'Language',look:'Appearance',light:'Light',dark:'Dark'}}
const MODEN={ppm:['Preventive Maintenance','Visits, reports, clients and maintenance scheduling'],dispatch:['Technician Schedule','Weekly distribution of maintenance tickets to technicians'],forms:['Forms','Meal allowance, purchase requests and device receipts with serial numbers and archive'],documents:['Official Documents','Tax number, commercial registration, bank accounts, technician IDs and vehicle registrations'],po:['Purchase Orders','Credit customers, purchase orders, items, supply and invoices'],admin:['Administration','Users, permissions, sections and site settings'],cars:['Vehicles','Company vehicles and maintenance']}
let prefs={theme:'light',language:'ar'}
const L=()=>SHELL_T[prefs.language]||SHELL_T.ar
const mTitle=m=>prefs.language==='en'&&MODEN[m.id]?MODEN[m.id][0]:m.title
const mDesc=m=>prefs.language==='en'&&MODEN[m.id]?MODEN[m.id][1]:m.desc
const resolveTheme=t=>t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme:dark)').matches)?'dark':'light'
function applyTheme(t){const n=resolveTheme(t);document.documentElement.dataset.theme=n;try{localStorage.setItem('portal-theme',n)}catch(e){}
  try{$('frame').contentWindow.postMessage({portalTheme:n},location.origin)}catch(e){}
  document.querySelectorAll('#prefMenu [data-theme]').forEach(b=>b.classList.toggle('on',b.dataset.theme===n))}
function buildNav(){$('nav').innerHTML='<a href="#/" data-id="">'+L().home+'</a>'+mine().filter(m=>!m.soon).map(m=>'<a href="'+href(m)+'"'+(m.kind==='link'?' target="_blank" rel="noopener"':'')+' data-id="'+m.id+'">'+esc(mTitle(m))+'</a>').join('')}
function applyLang(rerender){const en=prefs.language==='en';if(window.I18N)window.I18N.setLang(prefs.language,true);document.documentElement.lang=en?'en':'ar';document.documentElement.dir=en?'ltr':'rtl'
  const bl=document.querySelector('.brand');if(bl&&bl.lastChild)bl.lastChild.textContent=en?'Al-Mohtaseb':(brand.company||'المحتسب')
  $('logout').textContent=L().logout;const pm=$('prefMenu');if(pm){pm.querySelector('[data-k=lang]').textContent=L().lang;pm.querySelector('[data-k=look]').textContent=L().look;pm.querySelector('[data-theme=light]').textContent=L().light;pm.querySelector('[data-theme=dark]').textContent=L().dark
    pm.querySelectorAll('[data-lang]').forEach(b=>b.classList.toggle('on',b.dataset.lang===prefs.language))}
  if(me){buildNav();if(rerender!==false){route();if(!$('home').hidden)home()}}
  try{$('frame').contentWindow.postMessage({portalLang:prefs.language},location.origin)}catch(e){}}
async function savePref(patch){prefs={...prefs,...patch}
  if(!me||sessionStorage.getItem('viewAs'))return   // وضع «دخول كمستخدم»: لا نغيّر تفضيلاته
  const {error}=await sb.from('user_preferences').upsert({user_id:me.id,...patch,updated_at:new Date().toISOString()})
  if(error)toast(prefs.language==='en'?'Could not save your preference':'تعذر حفظ تفضيلك')}
/* سجل الأقسام: لإضافة قسم جديد أضف سطراً هنا (src = صفحة القسم داخل البوابة). soon:true = بطاقة «قريباً». */
const MODULES=[
 {id:'ppm',title:'الصيانة الوقائية',desc:'الزيارات والتقارير والعملاء وجدولة الصيانة',src:'ppm/index.html'},
 {id:'dispatch',title:'جدول الفنيين',desc:'توزيع تذاكر الصيانة على الفنيين أسبوعياً',src:'dispatch/index.html'},
 {id:'forms',title:'النماذج',desc:'بدل وجبة وطلب شراء بأرقام تسلسلية وأرشيف، وقريباً: إجازة وعهدة وسلفة وصيانة',src:'forms/index.html'},
 {id:'documents',title:'الأوراق الرسمية',desc:'الرقم الضريبي والسجل التجاري والحسابات البنكية وهويات الفنيين واستمارات السيارات',src:'documents/index.html'},
 {id:'po',title:'أوامر الشراء',desc:'عملاء الكريدت وأوامر الشراء والبنود والتوريد والفواتير وربطها بأصول العملاء',src:'po/index.html'},
 {id:'admin',title:'الإدارة',desc:'المستخدمون والصلاحيات والأقسام وإعدادات الموقع',src:'admin/index.html',sup:true},
 {id:'cars',title:'السيارات',desc:'إدارة سيارات الشركة وصيانتها',sup:true,soon:true}]
let allowed=[],brand={}
let me=null
const toast=(m,o)=>window.notify?notify(m,o):alert(m)
const href=m=>m.kind==='link'&&/^https?:\/\//i.test(m.url||'')?m.url:'#/'+m.id
const pageDoc=m=>'<!doctype html><meta charset=utf-8><body dir=rtl style="font:17px/1.9 Tahoma,Arial;padding:28px;max-width:820px;margin:auto;color:'+(document.documentElement.dataset.theme==='dark'?'#e8edf7':'#17243b')+';background:transparent"><h1>'+esc(m.title)+'</h1>'+esc(m.content||'').split(/\n\s*\n/).map(p=>'<p>'+p.replace(/\n/g,'<br>').replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target=_blank rel=noopener>$1</a>')+'</p>').join('')
const mine=()=>MODULES.filter(m=>m.sup?(me.role==='supervisor'&&me.scope!=='limited'):allowed.includes(m.id))
const ROLE={supervisor:'مشرف',technician:'فني',client:'عميل'}
const riyadhToday=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'})

async function boot(){
  try{
    const asTok=new URLSearchParams(location.search).get('as')
    if(asTok){history.replaceState(null,'',location.pathname+location.hash);await sb.auth.signOut().catch(()=>{});const {error}=await sb.auth.verifyOtp({token_hash:asTok,type:'magiclink'});if(error)return showLogin('رابط الدخول منتهٍ أو مستخدم. أنشئ رابطاً جديداً من الإدارة.');sessionStorage.setItem('viewAs','1')}
    const {data:{session}}=await sb.auth.getSession()
    if(location.hash.includes('type=recovery')&&session)return recoveryScreen()
    if(!session)return showLogin()
    const {data:p}=await sb.from('profiles').select('*').eq('id',session.user.id).single()
    if(!p||!p.active){await sb.auth.signOut();return showLogin('الحساب غير مفعّل أو لا يملك صلاحيات. راجع المشرف.')}
    me=p
    if(p.role==='technician'){const pm=MODULES.find(x=>x.id==='po');if(pm){pm.src='po-tech/index.html';pm.desc='تسليم القطع وتوقيع العميل للأوامر المكلّف بها'}}
    if(p.role==='client'){const pm=MODULES.find(x=>x.id==='po');if(pm){pm.src='po-client/index.html';pm.desc='تتبع حالة أوامر الشراء والسداد وطباعة مذكرة التسليم'}}
    const [mods,al,st,pf]=await Promise.all([sb.from('portal_modules').select('*'),sb.rpc('my_modules'),sb.from('portal_settings').select('*').eq('key','brand').maybeSingle(),sb.from('user_preferences').select('theme,language').eq('user_id',p.id).maybeSingle()])
    allowed=al.data||[]
    ;(mods.data||[]).forEach(r=>{let m=MODULES.find(x=>x.id===r.id)
      if(!m&&r.kind!=='builtin'){m={id:r.id,custom:true};MODULES.push(m)}
      if(m){m.title=r.title;m.desc=r.description||m.desc||'';m.sort=r.sort;if(m.custom){m.kind=r.kind;m.url=r.url;m.content=r.content}}})
    MODULES.sort((a,b)=>(a.sort??99)-(b.sort??99))
    brand=(st.data&&st.data.value)||{};applyBrand()
    prefs={theme:(pf.data&&pf.data.theme)||'light',language:(pf.data&&pf.data.language)==='en'?'en':'ar'};applyTheme(prefs.theme)
    if(sessionStorage.getItem('viewAs')&&!document.getElementById('viewAsBar')){const b=document.createElement('div');b.id='viewAsBar';b.textContent='وضع الاطلاع: أنت داخل بحساب '+p.full_name+' كما يراه. أغلق هذه النافذة عند الانتهاء.';b.style.cssText='background:#b45309;color:#fff;text-align:center;padding:6px 10px;font-size:13px;font-weight:700';document.body.prepend(b)}
    $('login').hidden=true;$('shell').hidden=false
    $('who').textContent=p.full_name;$('avatar').textContent=[...p.full_name.trim().split(/\s+/).slice(0,2).map(x=>x[0])].join('')
    applyLang(false);buildNav();if(window.I18N&&window.I18N.reloadTerms)window.I18N.reloadTerms()
    addEventListener('hashchange',route);route()
  }catch(e){console.error('boot',e);showLogin('تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة.')}
  finally{$('boot').classList.add('gone')}
}
function applyBrand(){
  if(brand.color&&/^#[0-9a-f]{6}$/i.test(brand.color)){const st=document.getElementById('brandStyle')||document.head.appendChild(Object.assign(document.createElement('style'),{id:'brandStyle'}))
    st.textContent=':root{--brand:'+brand.color+';--brand-deep:color-mix(in srgb,'+brand.color+' 80%,#000);--brand-soft:color-mix(in srgb,'+brand.color+' 12%,#fff)}[data-theme=dark]{--brand-soft:color-mix(in srgb,'+brand.color+' 20%,#0e1524)}'}
  const b=document.querySelector('.brand');if(b&&brand.company)b.lastChild.textContent=brand.company
}
function showLogin(msg){$('shell').hidden=true;$('login').hidden=false;$('loginErr').hidden=!msg;$('loginErr').textContent=msg||''}
function recoveryScreen(){
  showLogin();$('loginForm').innerHTML='<img class="auth-logo" src="logo.png" alt=""><h1>كلمة مرور جديدة</h1><p class="muted">اختر كلمة مرور قوية لحسابك</p><p id="loginErr" class="err" hidden></p><label>كلمة المرور الجديدة<input id="np" type="password" minlength="8" autocomplete="new-password" dir="ltr" required></label><button class="primary" type="submit">حفظ والدخول</button>'
  $('loginForm').onsubmit=async e=>{e.preventDefault();const {error}=await sb.auth.updateUser({password:$('np').value})
    if(error){$('loginErr').hidden=false;$('loginErr').textContent='تعذّر الحفظ: '+error.message;return}
    location.hash='#/';location.reload()}
}
const frameHash=()=>{try{return $('frame').contentWindow.location.hash}catch(e){return ''}}
const sameSub=(id,x,y)=>id==='ppm'?x.replace(/^#\/?/,'')===y.replace(/^#\/?/,''):x.replace(/^#/,'')===y.replace(/^#/,'')
/* لا نستخدم frame.src بعد التحميل الأول: replace لا يضيف سجلاً، فيبقى زر الرجوع تحت سيطرة الغلاف وحده */
function loadFrame(m,sub){const f=$('frame');f.removeAttribute('srcdoc');const u=new URL(m.src,location.href);let ok=false
  try{const w=f.contentWindow;if(w){w.location.replace(u.pathname+u.search+(sub||''));ok=true}}catch(e){}
  if(!ok)f.src=m.src+(sub||'')}
function route(){
  const hm=location.hash.match(/^#\/(\w+)(?:\/(.+))?/)||[],id=hm[1]||'',rest=hm[2]||'',m=mine().find(x=>x.id===id&&!x.soon)
  const sub=rest?(id==='ppm'?'#/'+rest:'#'+rest.replace('/','=')):''
  document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('active',a.dataset.id===(m?id:'')));$('nav').classList.remove('open')
  if(!m){$('frame').hidden=true;$('frame').dataset.id='';$('frame').removeAttribute('src');$('bar').hidden=true;$('home').hidden=false;document.title=prefs.language==='en'?'Al-Mohtaseb | Unified Portal':'المحتسب | البوابة الموحدة';return home()}
  $('home').hidden=true;$('frame').hidden=false;document.title=(prefs.language==='en'?'Al-Mohtaseb | ':'المحتسب | ')+mTitle(m)
  if($('frame').dataset.id!==m.id){$('frame').dataset.id=m.id;$('bar').hidden=false;$('frame').onload=()=>$('bar').hidden=true
    if(m.custom){$('frame').removeAttribute('src');$('frame').srcdoc=pageDoc(m)}else loadFrame(m,sub)}
  else if(!m.custom){const want=sub||(id==='ppm'?'#/':'#');if(!sameSub(id,frameHash(),want)){try{const w=$('frame').contentWindow;w.location.replace(w.location.pathname+w.location.search+want)}catch(e){}}}
}
/* صفحات الأقسام تُبلغ الغلاف بتنقّلها؛ الغلاف يضيف سجلاً واحداً فقط */
const toShell=(id,h)=>{const rest=id==='ppm'?h.replace(/^#\/?/,''):h.slice(1).replace('=','/');return '#/'+id+(rest?'/'+rest:'')}
addEventListener('message',e=>{if(e.origin!==location.origin||!e.data)return
  const id=$('frame').dataset.id;if(!id)return
  if(typeof e.data.portalBack==='string'){   // زر «رجوع» داخل الصفحة: إن كانت الوجهة هي الصفحة السابقة في السجل نرجع فعلاً بدل إضافة سجل جديد
    const nh=toShell(id,e.data.portalBack);if(history.state&&typeof history.state.prev==='string'&&(history.state.prev===nh||history.state.prev.startsWith('#/'+id))){history.back();return}   // نرجع إلى الصفحة التي جئت منها فعلاً
    if(location.hash!==nh)location.hash=nh;return}
  if(typeof e.data.portalNav!=='string')return
  const nh=toShell(id,e.data.portalNav)
  if(location.hash!==nh){const prev=location.hash;location.hash=nh;try{history.replaceState({prev},'')}catch(_){}}})
function greeting(){const h=+new Date().toLocaleString('en-US',{timeZone:'Asia/Riyadh',hour:'numeric',hour12:false}),g=L().greet;return h<12?g[0]:h<18?g[1]:g[2]}
const roleName=()=>me.role==='supervisor'&&me.scope==='limited'?L().lim:({supervisor:L().sup,technician:L().tech,client:L().client}[me.role]||'')
async function home(){
  const date=new Date().toLocaleDateString(prefs.language==='en'?'en-GB':'ar-SA-u-ca-gregory',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Riyadh'})
  $('home').innerHTML='<div class="hero"><h1>'+greeting()+(prefs.language==='en'?', ':'، ')+esc(me.full_name.split(' ')[0])+'</h1><p>'+date+' · '+roleName()+'</p></div>'
   +(brand.banner?'<div class="banner">'+esc(brand.banner)+'</div>':'')+'<div class="kpis" id="kpis"></div><h2 class="sec">'+L().sections+'</h2><div class="grid">'+mine().map((m,i)=>
   (m.soon?'<div class="mod soon"':'<a class="mod" href="'+href(m)+'"'+(m.kind==='link'?' target="_blank" rel="noopener"':''))+' style="animation-delay:'+i*60+'ms"><div class="ic">'+svg(m.id)+'</div><h3>'+esc(mTitle(m))+(m.soon?'<span class="tag">'+L().soon+'</span>':'')+'</h3><p>'+esc(mDesc(m))+'</p>'+(m.soon?'</div>':'</a>')).join('')+'</div>'
  if(me.role==='client'||!allowed.includes('dispatch'))return
  const cnt=(q)=>Promise.resolve(q).then(r=>r.error?'—':(r.count??0))
  const today=riyadhToday()
  const [a,b,c]=await Promise.all([
    cnt(sb.from('dispatch_tickets').select('id',{count:'exact',head:true}).eq('status','new')),
    cnt(sb.from('dispatch_tickets').select('id',{count:'exact',head:true}).eq('scheduled_date',today).eq('status','scheduled')),
    cnt(sb.from('visits').select('id',{count:'exact',head:true}).eq('status','submitted'))])
  const k=[[L().kNew,a],[L().kToday,b]].concat(me.role==='supervisor'?[[L().kRev,c]]:[])
  if($('kpis'))$('kpis').innerHTML=k.map(([l,v],i)=>'<div class="kpi" style="animation-delay:'+i*70+'ms"><b>'+v+'</b><span>'+l+'</span></div>').join('')
}
$('loginForm').onsubmit=async e=>{e.preventDefault();const btn=$('loginBtn');btn.disabled=true;btn.textContent='جارٍ الدخول…'
  const {error}=await sb.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value})
  btn.disabled=false;btn.textContent='دخول'
  if(error){$('loginErr').hidden=false;$('loginErr').textContent='تعذر الدخول: تحقق من البريد وكلمة المرور';return}
  if(!location.hash.startsWith('#/'))location.hash='#/';boot()}
$('showPw').onclick=()=>{const i=$('password');i.type=i.type==='password'?'text':'password'}
$('forgot').onclick=async e=>{e.preventDefault();const email=$('email').value.trim()||prompt('أدخل بريدك المسجّل')
  if(!email)return;const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname})
  toast(error?'تعذر الإرسال: '+error.message:'أُرسل رابط الاستعادة إلى بريدك — تفقّد الوارد أو الرسائل غير المرغوبة')}
$('logout').onclick=async()=>{await sb.auth.signOut();sessionStorage.removeItem('viewAs');try{localStorage.removeItem('portal-theme');localStorage.removeItem('portal-lang')}catch(e){}location.hash='';location.reload()}
$('search').onclick=()=>window.openPalette&&window.openPalette()
$('menu').onclick=()=>$('nav').classList.toggle('open')
$('theme').onclick=()=>{const n=document.documentElement.dataset.theme==='dark'?'light':'dark';applyTheme(n);savePref({theme:n})}
$('who').parentElement.onclick=e=>{e.stopPropagation();$('prefMenu').hidden=!$('prefMenu').hidden}
document.addEventListener('click',e=>{if(!e.target.closest('#prefMenu'))$('prefMenu').hidden=true})
$('prefMenu').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.lang){prefs.language=b.dataset.lang;applyLang();savePref({language:b.dataset.lang})}if(b.dataset.theme){applyTheme(b.dataset.theme);savePref({theme:b.dataset.theme})}}
boot()
