/* لوحة البحث السريع (Ctrl+K): أقسام، عملاء، أوامر شراء، أجهزة. تُحمَّل بياناتها عند أول فتح فقط. */
(()=>{
const norm=s=>String(s??'').toLowerCase().replace(/[\u064B-\u0652\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي')
let data=null,loading=null,sel=0,list=[]
const el=document.createElement('div');el.id='cmdk';el.hidden=true
el.innerHTML='<div class="cmdk-box" role="dialog" aria-label="بحث سريع"><input id="cmdkq" type="search" placeholder="ابحث عن قسم، عميل، أمر شراء، جهاز…" autocomplete="off"><div id="cmdkl" role="listbox"></div><div class="cmdk-hint"><span>↑↓ للتنقل</span><span>Enter للفتح</span><span>Esc للإغلاق</span></div></div>'
document.body.appendChild(el)
const q=document.getElementById('cmdkq'),L=document.getElementById('cmdkl')
async function load(){
  if(data)return data
  if(loading)return loading
  return loading=(async()=>{
    const d={mods:mine().filter(m=>!m.soon).map(m=>({g:'الأقسام',t:m.title,s:m.desc,h:href(m),blank:m.kind==='link'}))}
    const jobs=[]
    if(allowed.includes('ppm')){
      jobs.push(sb.from('clients').select('id,name_ar,city').then(r=>d.clients=(r.data||[]).map(c=>({g:'عملاء الصيانة الوقائية',t:c.name_ar,s:c.city||'',h:'#/ppm/client/'+c.id}))))
      jobs.push(sb.from('assets').select('id,name_ar,asset_no,client_id,clients(name_ar)').eq('active',true).then(r=>d.assets=(r.data||[]).map(a=>({g:'الأجهزة',t:a.name_ar+(a.asset_no?' · '+a.asset_no:''),s:a.clients?.name_ar||'',h:'#/ppm/client/'+a.client_id,k:a.asset_no||''}))))}
    if(allowed.includes('po')){
      jobs.push(sb.from('po_customers').select('id,name').then(r=>d.cust=(r.data||[]).map(c=>({g:'عملاء الكريدت',t:c.name,s:'أوامر الشراء',h:'#/po/c/'+c.id}))))
      jobs.push(sb.from('purchase_orders').select('id,po_no,po_date,amount,po_customers(name)').then(r=>d.pos=(r.data||[]).map(p=>({g:'أوامر الشراء',t:'أمر '+p.po_no,s:(p.po_customers?.name||'')+(p.po_date?' · '+p.po_date:''),h:'#/po/p/'+p.id,k:p.po_no}))))}
    await Promise.all(jobs)
    return data=d})()}
function all(){return data?[...data.mods,...(data.cust||[]),...(data.clients||[]),...(data.pos||[]),...(data.assets||[])]:[]}
function render(){
  const t=norm(q.value).split(/\s+/).filter(Boolean)
  const src=all()
  list=(t.length?src.filter(x=>{const h=norm(x.t+' '+x.s+' '+(x.k||''));return t.every(w=>h.includes(w))}):src.filter(x=>x.g==='الأقسام')).slice(0,40)
  sel=Math.min(sel,Math.max(0,list.length-1))
  if(!data){L.innerHTML='<p class="cmdk-empty">جارٍ التحميل…</p>';return}
  if(!list.length){L.innerHTML='<p class="cmdk-empty">لا توجد نتائج.</p>';return}
  let g='',h=''
  list.forEach((x,i)=>{if(x.g!==g){g=x.g;h+='<div class="cmdk-g">'+esc(g)+'</div>'}
    h+='<button class="cmdk-i'+(i===sel?' on':'')+'" data-i="'+i+'" role="option"><b>'+esc(x.t)+'</b><small>'+esc(x.s)+'</small></button>'})
  L.innerHTML=h;const on=L.querySelector('.on');if(on)on.scrollIntoView({block:'nearest'})}
function open(){el.hidden=false;q.value='';sel=0;render();q.focus();load().then(render)}
function close(){el.hidden=true}
function go(i){const x=list[i];if(!x)return;close();if(x.blank)window.open(x.h,'_blank','noopener');else location.hash=x.h}
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&me){e.preventDefault();el.hidden?open():close();return}
  if(el.hidden)return
  if(e.key==='Escape')close()
  else if(e.key==='ArrowDown'){e.preventDefault();sel=Math.min(list.length-1,sel+1);render()}
  else if(e.key==='ArrowUp'){e.preventDefault();sel=Math.max(0,sel-1);render()}
  else if(e.key==='Enter'){e.preventDefault();go(sel)}})
q.addEventListener('input',()=>{sel=0;render()})
L.addEventListener('click',e=>{const b=e.target.closest('.cmdk-i');if(b)go(+b.dataset.i)})
el.addEventListener('mousedown',e=>{if(e.target===el)close()})
window.openPalette=open
})()
