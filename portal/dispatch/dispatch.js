/* جدول الفنيين — يعمل داخل البوابة الموحدة، ويشارك جلسة الدخول مع الغلاف */
const $=id=>document.getElementById(id)
const sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
const paths={cal:'M5 5h14q2 0 2 2v13H3V7q0-2 2-2M7 3v4m10-4v4M3 10h18M7 14h2m3 0h2m-7 3h2',
users:'M15 21v-2a6 5 0 0 0-12 0v2M9 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8M16 4q6 4 0 7m2 4q4 1 4 6',
tray:'M3 14l4-10h10l4 10v6H3zM3 14h6l1 3h4l1-3h6',search:'M10 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16m6-2 6 7',
plus:'M5 12h14M12 5v14',x:'M5 5l14 14M5 19 19 5',right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',
filter:'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 6v6l4 2',
grip:'M8 5v1m8-1v1m-8 6v1m8-1v1m-8 6v1m8-1v1',
cold:'M12 2v20M8 4l4 3 4-3M8 20l4-3 4 3M3 7l18 10M3 17 21 7M3 12l4-3-1-5M3 12l4 3-1 5M21 12l-4-3 1-5M21 12l-4 3 1 5',
heat:'M12 2q0 6-5 9L5 8q-6 13 7 14 14-1 6-15l-1 4zM12 22q-5-1 0-8 5 7 0 8',
wash:'M4 2h16v20H4zM4 7h16M7 5h1m4 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10M7 14q2-2 5 0t5 0',power:'M14 2 4 14h7l-1 8 10-13h-7z'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(k==='grip'?3:1.8)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.i)))
const categories=['تبريد','معدات طبخ','معدات مغاسل'],icons=['cold','heat','wash'],priority=['عاجلة','مرتفعة','عادية']
const colors=['#e6f2ff #17548f #4494e6','#fff0df #914714 #ed9239','#f1ebff #673ca3 #9b73e6','#def6ee #126952 #24ac88']
const color=i=>{const [bg,ink,a]=colors[i<0?0:i].split(' ');return 'style="--accent:'+a+'"'}
const esc=x=>String(x??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const times=['08:00 ص','10:00 ص','01:00 م','03:00 م'],days=['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت']
const pad=n=>String(n).padStart(2,'0'),key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
const today=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Riyadh'}));today.setHours(12,0,0,0)
const shift=(d,n)=>{const a=new Date(d);a.setDate(a.getDate()+n);return a}
const start=d=>shift(d,-d.getDay()),month=d=>d.toLocaleString('ar-EG',{month:'long'})
const cIdx=c=>Math.max(0,categories.indexOf(c)),pIdx=p=>Math.max(0,priority.indexOf(p))
let me,team=[],inbox=[],week=[],date=today,selected=null,filter=-1,level=-1,timer,drag=null,canEdit=false
const get=id=>[...inbox,...week].find(t=>t.id==id)

try{document.documentElement.dataset.theme=localStorage.getItem('portal-theme')||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light')}catch(e){}
addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalTheme)document.documentElement.dataset.theme=e.data.portalTheme})
async function init(){
  $('tickets').innerHTML='<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>'
  const {data:{session}}=await sb.auth.getSession()
  if(!session){document.body.innerHTML='<div class="lock">سجّل الدخول من البوابة أولاً.</div>';return}
  me=(await sb.from('profiles').select('*').eq('id',session.user.id).single()).data
  if(!me||!me.active||me.role==='client'){document.body.innerHTML='<div class="lock">لا تملك صلاحية الوصول لهذا القسم.</div>';return}
  canEdit=me.role==='supervisor'
  if(!canEdit){document.body.classList.add('ro');$('add').hidden=true;$('team').hidden=true}
  $('branchLabel').textContent=me.branch?'فرع '+me.branch:''
  await load()
  sb.channel('dispatch').on('postgres_changes',{event:'*',schema:'public',table:'dispatch_tickets'},()=>{if(!ghost)load()}).subscribe()
}
async function load(){
  const a=start(date),from=key(a),to=key(shift(a,6))
  const [t,i,w]=await Promise.all([
    sb.from('profiles').select('id,full_name,specialties,branch').eq('role','technician').eq('active',true).order('full_name'),
    sb.from('dispatch_tickets').select('*').eq('status','new').order('id',{ascending:false}),
    sb.from('dispatch_tickets').select('*').in('status',['scheduled','done']).gte('scheduled_date',from).lte('scheduled_date',to)])
  const err=t.error||i.error||w.error;if(err){toast('تعذّر التحميل: '+err.message);return}
  team=t.data.filter(x=>!me.branch||!x.branch||x.branch===me.branch)
  const br=x=>!me.branch||!x.branch||x.branch===me.branch
  inbox=i.data.filter(br);week=w.data;render()
}
function list(){
  const q=$('query').value.trim().toLowerCase().replace(/^#/,'')
  const a=inbox.filter(t=>(filter<0||cIdx(t.category)==filter)&&(level<0||pIdx(t.priority)==level)&&[t.client_name,t.device,t.id,t.crm_ref].join(' ').toLowerCase().includes(q))
  $('count').textContent=a.length;$('filter').classList.toggle('picked',filter>=0||level>=0)
  $('tickets').innerHTML=a.map(t=>'<button draggable="false" data-id="'+t.id+'" class="ticket '+(selected==t.id?'picked':'')+'" '+color(cIdx(t.category))+'><span class="row"><bdi>#'+(t.crm_ref||t.id)+'</bdi><span class="priority p'+pIdx(t.priority)+'">'+t.priority+'</span><span class="spacer"></span>'+(canEdit?icon('grip'):'')+'</span><strong>'+esc(t.client_name)+'</strong><span class="device">'+icon(icons[cIdx(t.category)])+esc(t.device)+'</span></button>').join('')||'<div class="empty">'+(q||filter>=0||level>=0?'لا توجد نتائج مطابقة':'تمت جدولة كل التذاكر')+'</div>'
}
function render(){
  list();const a=start(date),b=shift(a,6)
  $('period').innerHTML=icon('cal')+a.getDate()+' '+(month(a)!=month(b)?month(a):'')+' – '+b.getDate()+' '+month(b)+' '+b.getFullYear()
  $('days').innerHTML=days.map((d,i)=>'<button data-day="'+i+'" class="'+(i===date.getDay()?'selected ':'')+(key(shift(a,i))===key(today)?'today':'')+'">'+d+'<b>'+shift(a,i).getDate()+'</b></button>').join('')
  let html='<div class="th">'+icon('users')+'الفني</div>'+times.map(x=>'<div class="th">'+icon('clock')+'<span dir="ltr">'+x+'</span></div>').join(''),num=0
  team.forEach(tc=>{
    const c=cIdx((tc.specialties||[])[0])
    html+='<div class="cell tech" '+color(c)+'><b class="face">'+esc(tc.full_name.split(/\s+/).slice(0,2).map(x=>x[0]).join(' '))+'</b><div><strong>'+esc(tc.full_name)+'</strong><small>'+((tc.specialties||[]).join(' · ')||'غير محدد')+'</small></div></div>'
    times.forEach((time,j)=>{
      const slot=key(date)+'_'+tc.id+'_'+j,t=week.find(t=>t.technician_id===tc.id&&t.scheduled_date===key(date)&&t.slot===j)
      if(t)num++
      html+='<div class="cell" data-slot="'+slot+'">'+(t?'<button class="slot job '+(selected==t.id?'picked':'')+(t.technician_id===me.id?' mine':'')+'" '+color(cIdx(t.category))+' draggable="false" data-id="'+t.id+'" title="'+esc(t.client_name+' — '+t.device)+'"><strong>'+(t.status==='done'?'✓ ':'')+esc(t.client_name)+'</strong><small>'+esc(t.device)+'</small></button>':'<button class="slot" aria-label="حجز '+esc(tc.full_name)+' '+time+'">'+(canEdit?icon('plus'):'')+'</button>')+'</div>'
    })})
  if(!team.length)html+='<div class="empty" style="grid-column:1/-1">لا يوجد فنيون مسجلون. أضفهم من نظام الصيانة الوقائية ← الإعدادات.</div>'
  $('grid').innerHTML=html
  $('summary').innerHTML=categories.map((x,i)=>'<span '+color(i)+'><i></i>'+x+'</span>').join('')+'<b>'+num+' من '+team.length*4+' موعدًا محجوزًا</b>'
  document.body.classList.toggle('choosing',!!selected)
}
function toast(msg,action,fn){clearTimeout(timer);const t=$('toast');t.textContent=msg;t.className='show';if(action){const b=document.createElement('button');b.textContent=action;b.onclick=fn;t.append(b)}if(!selected)timer=setTimeout(hide,4500)}
function hide(){$('toast').className=''}
function cancel(){selected=null;hide();render()}
function choose(id){if(!canEdit)return;selected=Number(id);render();toast('اختر خانة فارغة لحجز '+get(id).client_name,'إلغاء',cancel)}
async function setSlot(id,slot){ // slot='' => إعادة للقائمة
  const t=get(id);if(!t||!canEdit)return
  let patch
  if(slot){const [d,tech,j]=slot.split('_');patch={status:'scheduled',technician_id:tech,scheduled_date:d,slot:+j}}
  else patch={status:'new',technician_id:null,scheduled_date:null,slot:null}
  const old={status:t.status,technician_id:t.technician_id,scheduled_date:t.scheduled_date,slot:t.slot}
  selected=null
  const {error}=await sb.from('dispatch_tickets').update(patch).eq('id',id)
  if(error){toast(error.code==='23505'?'الموعد محجوز، اختر خانة فارغة':'تعذّر الحفظ: '+error.message,'إغلاق',cancel);await load();return}
  await load()
  toast(slot?'تم حجز الموعد مع '+team.find(x=>x.id===patch.technician_id)?.full_name:'أُعيدت التذكرة للقائمة','تراجع',async()=>{
    const r=await sb.from('dispatch_tickets').update(old).eq('id',id);if(r.error)toast('تعذّر التراجع');cancel();load()})
}
$('days').onclick=e=>{const el=e.target.closest('button');if(el){const w=start(date).getTime();date=shift(start(date),+el.dataset.day);start(date).getTime()===w?render():load()}}
$('prev').onclick=()=>{date=shift(date,-7);load()}
$('next').onclick=()=>{date=shift(date,7);load()}
$('today').onclick=()=>{date=today;load()}
$('query').oninput=list
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open)cancel()})
const dialog=document.querySelector('dialog')
$('close').onclick=()=>dialog.close()
function modal(title,html,label,run,extra='',other){
  $('title').textContent=title;$('fields').innerHTML=html;$('submit').textContent=label;$('submit').hidden=!run
  $('extra').innerHTML=extra?'<button type="button">'+extra+'</button>':'';$('extra').onclick=()=>{dialog.close();other()}
  $('form').onsubmit=e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));dialog.close();run&&run(f)};dialog.showModal()
}
const select=(label,k,options,v,all=false)=>'<label>'+label+'<select name="'+k+'">'+(all?'<option value="-1">الكل</option>':'')+options.map((x,i)=>'<option value="'+i+'" '+(i==v?'selected':'')+'>'+esc(x)+'</option>').join('')+'</select></label>'
const input=(label,k,ph='',v='',req=true)=>'<label>'+label+'<input '+(req?'required pattern=".*\\S.*" ':'')+'maxlength="120" name="'+k+'" placeholder="'+ph+'" value="'+esc(v)+'"></label>'
$('filter').onclick=()=>modal('تصفية التذاكر',select('التخصص','c',categories,filter,true)+select('الأولوية','p',priority,level,true),'تطبيق',f=>{filter=+f.c;level=+f.p;list()},'مسح التصفية',()=>{filter=level=-1;list()})
$('add').onclick=()=>modal('تذكرة جديدة',input('اسم العميل','name')+input('الجهاز','device','مثال: ثلاجة • بابين')+input('رقم مهمة CRM (اختياري)','ref','',"",false)+select('التخصص','c',categories,0)+select('الأولوية','p',priority,2)+'<label>ملاحظات<textarea name="notes" maxlength="1000"></textarea></label>','إضافة التذكرة',async f=>{
  const row={client_name:f.name.trim(),device:f.device.trim(),category:categories[+f.c],priority:priority[+f.p],notes:f.notes.trim()||null,crm_ref:f.ref.trim()||null,branch:me.branch||null}
  const {error}=await sb.from('dispatch_tickets').insert(row);if(error)return toast(error.code==='23505'?'رقم CRM مسجّل مسبقاً':'تعذّرت الإضافة: '+error.message)
  filter=level=-1;$('query').value='';cancel();load()})
$('team').onclick=()=>modal('تخصصات الفنيين (يمكن اختيار أكثر من تخصص)',team.map((t,i)=>'<div style="display:grid;gap:6px"><b>'+esc(t.full_name)+'</b><div style="display:flex;gap:14px;flex-wrap:wrap">'+categories.map(c=>'<label style="display:flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" style="width:auto;min-height:0" data-t="'+i+'" value="'+c+'" '+((t.specialties||[]).includes(c)?'checked':'')+'>'+c+'</label>').join('')+'</div></div>').join('')||'<div class="empty">لا يوجد فنيون</div>','حفظ',async()=>{
  for(const [i,t] of team.entries()){const v=[...$('fields').querySelectorAll('input[data-t="'+i+'"]:checked')].map(x=>x.value),old=t.specialties||[];if(v.join('|')!==old.join('|')){const {error}=await sb.rpc('dispatch_set_specialties',{p_id:t.id,p_specialties:v});if(error)return toast('تعذّر الحفظ: '+error.message)}}
  load()})
$('tickets').onclick=e=>{const el=e.target.closest('[data-id]');if(el&&canEdit)selected==el.dataset.id?cancel():choose(el.dataset.id)}
$('grid').onclick=e=>{
  const cell=e.target.closest('[data-slot]');if(!cell)return
  const slot=cell.dataset.slot,[d,tech,j]=slot.split('_'),t=week.find(x=>x.technician_id===tech&&x.scheduled_date===d&&x.slot===+j),tc=team.find(x=>x.id===tech)
  if(selected){if(t?.id==selected)cancel();else if(t)toast('الموعد محجوز، اختر خانة فارغة','إغلاق',cancel);else setSlot(selected,slot);return}
  if(t){
    const info='<strong>'+esc(t.client_name)+'</strong><div>'+esc(t.device)+' · '+t.priority+'</div><div>'+esc(tc.full_name)+' — '+times[j]+'</div>'+(t.notes?'<div style="color:#607087;margin-top:6px">'+esc(t.notes)+'</div>':'')+(t.status==='done'?'<div>✓ منتهية</div>':'')
    const mineOrAdmin=t.status==='scheduled'&&(canEdit||t.technician_id===me.id)
    if(mineOrAdmin&&!canEdit)modal('تذكرة #'+(t.crm_ref||t.id),info,'تم إنهاء المهمة',async()=>{const {error}=await sb.rpc('dispatch_complete',{p_ticket:t.id});error?toast(error.message):load()})
    else if(canEdit&&t.status==='scheduled')modal('تذكرة #'+(t.crm_ref||t.id),info,'نقل الموعد',()=>choose(t.id),'إعادة للقائمة',()=>setSlot(t.id,''))
    else modal('تذكرة #'+(t.crm_ref||t.id),info,'',null)
    return}
  if(!canEdit)return
  const a=inbox.slice().sort((x,y)=>((tc.specialties||[]).includes(y.category))-((tc.specialties||[]).includes(x.category)))
  if(!a.length)return toast('لا توجد تذاكر متاحة')
  modal(tc.full_name+' — '+times[j],select('اختر تذكرة','id',a.map(x=>x.client_name+' — '+x.device+' #'+(x.crm_ref||x.id)),0),'حجز الموعد',f=>setSlot(a[f.id].id,slot))
}
/* سحب وإفلات */
function clearDrag(){document.querySelectorAll('.over,.overList').forEach(x=>x.classList.remove('over','overList'))}
let pending,ghost,block=false
document.ondragstart=e=>e.preventDefault()
document.addEventListener('click',e=>{if(block){e.stopImmediatePropagation();e.preventDefault();block=false}},true)
document.onpointerdown=e=>{block=false;const el=e.target.closest('[data-id]');if(!canEdit||e.button||!el||e.pointerType==='touch')return;pending={el,x:e.clientX,y:e.clientY}}
document.onpointermove=e=>{
  if(!pending)return;const {el,x,y}=pending
  if(!ghost){if(Math.hypot(e.clientX-x,e.clientY-y)<5)return
    drag=el.dataset.id;ghost=el.cloneNode(true);ghost.removeAttribute('data-id');ghost.classList.add('ghost');ghost.style.width=el.offsetWidth+'px';document.body.append(ghost);document.body.classList.add('choosing')}
  ghost.style.top=e.clientY+8+'px';ghost.style.left=e.clientX+8+'px';clearDrag()
  const target=document.elementFromPoint(e.clientX,e.clientY),c=target?.closest('[data-slot]'),a=target?.closest('aside')
  if(c)c.querySelector('button').classList.add('over');else if(a)a.classList.add('overList')
  if(e.clientY>innerHeight-50)window.scrollBy(0,18);if(e.clientY<50)window.scrollBy(0,-18)
}
function finish(e){
  pending=null;if(!ghost)return;block=true;ghost.remove();ghost=null;clearDrag()
  const target=e&&document.elementFromPoint(e.clientX,e.clientY),c=target?.closest('[data-slot]')
  const id=drag;drag=null;document.body.classList.toggle('choosing',!!selected)
  if(c){if(!week.some(t=>t.technician_id===c.dataset.slot.split('_')[1]&&t.scheduled_date===c.dataset.slot.split('_')[0]&&t.slot===+c.dataset.slot.split('_')[2]))setSlot(id,c.dataset.slot);else toast('الموعد محجوز، اختر خانة فارغة')}
  else if(target?.closest('aside'))setSlot(id,'')
}
document.onpointerup=finish
document.onpointercancel=window.onblur=()=>finish()
init()
