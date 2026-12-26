/* توحيد سجل المتصفح (زر الرجوع) بين الغلاف وصفحات الأقسام داخل الإطار.
   المشكلة: كل تنقّل داخل الإطار كان يضيف سجلاً مستقلاً يختلط بسجل الغلاف فيعيدك لصفحات لم تزرها.
   الحل: صفحات الأقسام لا تُضيف سجلاً بنفسها؛ تُحدّث عنوانها بـ replace وتُبلغ الغلاف، والغلاف وحده يضيف سجلاً واحداً لكل تنقّل.
   الاستخدام داخل الأقسام: navHash = '#/report/ID'  (بدل location.hash = ...). الروابط <a href="#/..."> تُعترض تلقائياً. */
(function(){
  if(window.__navInit)return;window.__navInit=1
  const framed=window.parent!==window
  const norm=h=>{h=String(h==null?'':h);return h.charAt(0)==='#'?h:'#'+h}
  window.__nav=function(h){
    h=norm(h)
    if(!framed){location.hash=h;return}
    try{if(location.hash!==h&&!(h==='#'&&location.hash===''))location.replace(location.pathname+location.search+h)}catch(e){location.hash=h}
    try{parent.postMessage({portalNav:location.hash},location.origin)}catch(e){}
  }
  window.__back=function(h){   // زر «رجوع»: يعود في السجل إن أمكن
    h=norm(h);if(!framed){location.hash=h;return}
    try{parent.postMessage({portalBack:h},location.origin)}catch(e){window.__nav(h)}
  }
  Object.defineProperty(window,'navHash',{get:()=>location.hash,set:v=>window.__nav(v),configurable:true})
  document.addEventListener('click',e=>{
    if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey)return
    const a=e.target.closest&&e.target.closest('a[href^="#"]');if(!a||a.target==='_blank')return
    const h=a.getAttribute('href');if(!/^#($|\/|[A-Za-z]+=)/.test(h))return
    e.preventDefault();window.__nav(h)
  },true)
})()
