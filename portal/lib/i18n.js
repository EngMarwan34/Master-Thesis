/* محرّك الترجمة المشترك (عربي ↔ English) لكل أقسام البوابة.
   - اللغة من localStorage['portal-lang'] (يضبطها الغلاف من تفضيلات الحساب) وتتحدث فوراً عبر postMessage/storage.
   - يترجم نصوص الصفحة وخصائصها (placeholder/title/aria-label…) من قاموس الواجهة (i18n-dict.js) ومن قاموس البيانات (جدول i18n_terms:
     أسماء العملاء والفنادق والأجهزة والمواقع والموظفين). الأسماء ثنائية الاتجاه: إن كان الاسم مخزّناً بالإنجليزية يُعرض بالعربية عند اللغة العربية.
   - يحفظ الأصل لكل عقدة فيرجع للعربية عند التبديل، ويراقب الـ DOM فيترجم المحتوى المُضاف لاحقاً.
   - لا يلمس: script/style/textarea/قيم الحقول، ولا [data-no-i18n]، ولا معاينة الورقة الرسمية .page ولا التقارير .report. */
(function(){
  if(window.I18N)return
  const LS='portal-lang',AR=/[\u0600-\u06FF]/,EN=/[A-Za-z]/
  let lang='ar';try{lang=localStorage.getItem(LS)==='en'?'en':'ar'}catch(e){}
  const UI=window.I18N_UI||{},GL={},GLR={},cache={en:new Map(),ar:new Map()}
  let reALL=null,ALL={}
  const norm=s=>s.replace(/[\u0640\u200f\u200e]/g,'').replace(/\s+/g,' ').trim()
  const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const B=['(?<![\\u0600-\\u06FF])','(?![\\u0600-\\u06FF])']
  function build(){
    ALL={...UI,...GL}   // أسماء البيانات (القاموس) لها الأولوية على قاموس الواجهة
    const ks=Object.keys(ALL).filter(k=>k&&AR.test(k)).sort((a,b)=>b.length-a.length)   // الأطول أولاً: «معدات طبخ» قبل «طبخ»
    reALL=ks.length?new RegExp(B[0]+'(?:'+ks.map(esc).join('|')+')'+B[1],'g'):null
    cache.en.clear();cache.ar.clear()
  }
  const PAT=[[/(\d+)\s+day\b/g,(m,n)=>n+(n==1?' day':' days')]]
  const digits=s=>s.replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-1632)).replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-1776)).replace(/،/g,',').replace(/؟/g,'?').replace(/؛/g,';')
  function toEn(s){
    const k=norm(s);if(!k)return s
    if(cache.en.has(k)){const v=cache.en.get(k);return v==null?s:lead(s)+v+trail(s)}
    let out=GL[k]??UI[k]
    if(out==null&&AR.test(k)){
      out=reALL?k.replace(/(^|\s)و\s*(?=\d)/g,'$1+').replace(reALL,m=>ALL[m]??m):k
      PAT.forEach(([r,f])=>out=out.replace(r,f))
      if(AR.test(out))out=k          // ترجمة جزئية تُربك القارئ: نُبقي الأصل العربي حتى تكتمل ترجمته (راجع «القاموس»)
    }
    out=AR.test(out)?out:digits(out??k)
    cache.en.set(k,out===k?null:out)
    return out===k?s:lead(s)+out+trail(s)
  }
  const lead=s=>s.match(/^\s*/)[0],trail=s=>s.match(/\s*$/)[0]
  function toAr(s){   // أسماء مخزّنة بالإنجليزية → عربي (للكيانات فقط)
    const k=norm(s);if(!k||!EN.test(k))return s
    if(cache.ar.has(k)){const v=cache.ar.get(k);return v==null?s:lead(s)+v+trail(s)}
    const out=GLR[k.toLowerCase()];cache.ar.set(k,out??null);return out?lead(s)+out+trail(s):s
  }
  const tr=s=>lang==='en'?toEn(s):toAr(s)
  const SKIP='SCRIPT,STYLE,TEXTAREA,NOSCRIPT,CODE,PRE'
  const skip=el=>!el||(el.closest&&el.closest(SKIP+',[data-no-i18n],.page,.report,[contenteditable=true]'))
  const origT=new WeakMap(),outT=new WeakMap(),origA=new WeakMap()
  const ATTR=['placeholder','title','aria-label','data-tip','alt']
  function doText(n){
    if(!n.nodeValue||!n.nodeValue.trim())return
    const p=n.parentElement;if(!p||skip(p))return
    let o=origT.get(n);if(o==null||outT.get(n)!==n.nodeValue){o=n.nodeValue;origT.set(n,o)}
    if(lang==='en'&&p.tagName==='OPTION'&&!p.hasAttribute('value')&&AR.test(o))p.setAttribute('value',o.trim())
    const v=lang==='en'?(AR.test(o)||/[\u0660-\u0669]/.test(o)?toEn(o):o):toAr(o)
    if(v!==n.nodeValue){n.nodeValue=v}
    outT.set(n,n.nodeValue)
  }
  function doAttrs(el){
    if(skip(el))return
    for(const a of ATTR){if(!el.hasAttribute||!el.hasAttribute(a))continue
      let m=origA.get(el);if(!m){m={};origA.set(el,m)}
      const cur=el.getAttribute(a);if(m[a]==null||m[a].out!==cur)m[a]={o:cur,out:cur}
      const v=lang==='en'?toEn(m[a].o):toAr(m[a].o);if(v!==cur){el.setAttribute(a,v)};m[a].out=v}
  }
  function walk(root){
    if(!root)return
    if(root.nodeType===3){doText(root);return}
    if(root.nodeType!==1&&root.nodeType!==9&&root.nodeType!==11)return
    if(root.nodeType===1){doAttrs(root)}
    const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT,null)
    let n;while((n=tw.nextNode())){n.nodeType===3?doText(n):doAttrs(n)}
  }
  let pend=new Set(),sched=false
  function queue(n){pend.add(n);if(!sched){sched=true;requestAnimationFrame(()=>{sched=false;const l=[...pend];pend=new Set();obs&&obs.disconnect();try{l.forEach(walk)}finally{obs&&obs.observe(document,OPTS)}})}}
  const OPTS={childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTR}
  let obs=null
  function start(){
    document.documentElement.lang=lang;if(!document.documentElement.hasAttribute('data-i18n-dir-off'))document.documentElement.dir=lang==='en'?'ltr':'rtl'
    walk(document.body||document.documentElement);doTitle()
    obs=new MutationObserver(ms=>{for(const m of ms){if(m.type==='childList')m.addedNodes.forEach(queue);else queue(m.target)}});obs.observe(document,OPTS)
  }
  function doTitle(){const t=document.querySelector('title');if(!t)return;if(!doTitle.o||doTitle.out!==t.textContent)doTitle.o=t.textContent;const v=lang==='en'?toEn(doTitle.o):doTitle.o;if(v!==t.textContent)t.textContent=v;doTitle.out=v}
  /* نوافذ المتصفح الأصلية */
  ;['alert','confirm','prompt'].forEach(k=>{const f=window[k];window[k]=function(m,...r){return f.call(window,typeof m==='string'?tr(m):m,...r)}})
  /* قاموس البيانات من قاعدة البيانات (مخزّن 15 دقيقة) */
  function setTerms(rows){
    rows.forEach(([ar,en,kind])=>{if(!ar||!en)return;GL[norm(ar)]=en.trim();if(kind!=='ui')GLR[norm(en).toLowerCase()]=ar.trim()})
    build()
  }
  function loadTerms(){
    let c=null;try{c=JSON.parse(localStorage.getItem('i18n-gl')||'null')}catch(e){}
    if(c&&c.rows)setTerms(c.rows)
    if(c&&Date.now()-c.t<9e5)return
    if(!window.supabase||!window.PORTAL_CONFIG)return
    try{const sb=window.supabase.createClient(PORTAL_CONFIG.url,PORTAL_CONFIG.key)
      sb.from('i18n_terms').select('ar,en,kind').limit(5000).then(({data,error})=>{if(error||!data)return
        const rows=data.map(r=>[r.ar,r.en,r.kind]);try{localStorage.setItem('i18n-gl',JSON.stringify({t:Date.now(),rows}))}catch(e){}
        setTerms(rows);refresh()})}catch(e){}
  }
  function setLang(l,persist){l=l==='en'?'en':'ar';if(l===lang&&!persist&&document.documentElement.lang===l)return;lang=l
    if(persist!==false){try{localStorage.setItem(LS,l)}catch(e){}}
    document.documentElement.lang=l;if(!document.documentElement.hasAttribute('data-i18n-dir-off'))document.documentElement.dir=l==='en'?'ltr':'rtl'
    refresh();(listeners||[]).forEach(f=>{try{f(l)}catch(e){}})}
  function refresh(){if(obs)obs.disconnect();try{walk(document.body||document.documentElement);doTitle()}finally{if(obs)obs.observe(document,OPTS)}}
  let listeners=[]
  addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.portalLang)setLang(e.data.portalLang,true)})
  addEventListener('storage',e=>{if(e.key===LS)setLang(e.newValue==='en'?'en':'ar',false)})
  window.I18N={t:tr,lang:()=>lang,setLang,refresh,addTerms:setTerms,onChange:f=>listeners.push(f),reloadTerms(){try{localStorage.removeItem('i18n-gl')}catch(e){};loadTerms()}}
  build();loadTerms()
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start()
})()
