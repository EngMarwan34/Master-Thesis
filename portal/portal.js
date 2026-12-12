const $=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
/* سجل الأقسام: لإضافة قسم جديد أضف سطراً هنا (src = مجلد القسم داخل البوابة).
   roles: من يراه. soon:true يعرضه كبطاقة «قريباً» بلا رابط. */
const MODULES=[
 {id:'ppm',title:'الصيانة الوقائية',icon:'🛠️',desc:'الزيارات والتقارير والعملاء والجدولة',src:'ppm/index.html',roles:['supervisor','technician','client']},
 {id:'dispatch',title:'جدول الفنيين',icon:'📅',desc:'توزيع تذاكر الصيانة على الفنيين',src:'dispatch/index.html',roles:['supervisor','technician']},
 {id:'forms',title:'النماذج',icon:'📝',desc:'ساعات إضافية، بدل وجبة، طلب شراء وغيرها',src:'forms/index.html',roles:['supervisor','technician']},
 {id:'cars',title:'السيارات',icon:'🚗',desc:'إدارة سيارات الشركة',roles:['supervisor'],soon:true}]
let me=null
const toast=m=>{const t=$('toast');t.textContent=m;t.className='show';setTimeout(()=>t.className='',4000)}
const mine=()=>MODULES.filter(m=>m.roles.includes(me.role))
async function boot(){
  const {data:{session}}=await sb.auth.getSession()
  if(!session)return showLogin()
  const {data:p}=await sb.from('profiles').select('*').eq('id',session.user.id).single()
  if(!p||!p.active){await sb.auth.signOut();return showLogin('الحساب غير مفعّل أو لا يملك صلاحيات. راجع المشرف.')}
  me=p;$('login').hidden=true;$('shell').hidden=false
  $('who').textContent=p.full_name
  $('nav').innerHTML=mine().filter(m=>!m.soon).map(m=>'<a href="#/'+m.id+'" data-id="'+m.id+'">'+m.title+'</a>').join('')
  addEventListener('hashchange',route);route()
}
function showLogin(msg){$('shell').hidden=true;$('login').hidden=false;$('loginErr').hidden=!msg;$('loginErr').textContent=msg||''}
function route(){
  const id=(location.hash.match(/^#\/(\w+)/)||[])[1],m=mine().find(x=>x.id===id&&!x.soon)
  document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('active',a.dataset.id===id));$('nav').classList.remove('open')
  if(!m){$('frame').hidden=true;$('frame').removeAttribute('src');$('home').hidden=false;return home()}
  $('home').hidden=true;$('frame').hidden=false
  if($('frame').dataset.id!==m.id){$('frame').dataset.id=m.id;$('frame').src=m.src}
}
function home(){
  $('home').innerHTML='<h1>أهلاً '+esc(me.full_name)+'</h1><p>اختر القسم الذي تريد العمل عليه.</p><div class="grid">'+mine().map(m=>
   (m.soon?'<div class="mod soon">':'<a class="mod" href="#/'+m.id+'">')+'<div class="ic">'+m.icon+'</div><h2>'+m.title+(m.soon?' <span class="soon-tag">قريباً</span>':'')+'</h2><p>'+m.desc+'</p>'+(m.soon?'</div>':'</a>')).join('')+'</div>'
}
$('loginForm').onsubmit=async e=>{e.preventDefault()
  const {error}=await sb.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value})
  if(error){$('loginErr').hidden=false;$('loginErr').textContent='تعذر الدخول: تحقق من البريد وكلمة المرور';return}
  location.hash='#/';boot()}
$('forgot').onclick=async e=>{e.preventDefault();const email=$('email').value.trim()||prompt('أدخل بريدك المسجّل')
  if(!email)return;const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname})
  toast(error?'تعذر الإرسال: '+error.message:'أُرسل رابط الاستعادة إلى بريدك')}
$('logout').onclick=async()=>{await sb.auth.signOut();location.hash='';location.reload()}
$('menu').onclick=()=>$('nav').classList.toggle('open')
boot()
