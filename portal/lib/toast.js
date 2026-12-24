/* إشعارات بأسلوب sonner: تتكدس، تتوقف عند المرور بالماوس، تُغلق تلقائياً. notify(msg,{type:'success|error|info',action,fn,duration}) */
(function(){
var css='#ntf{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column-reverse;gap:10px;z-index:200;width:min(420px,92vw);pointer-events:none}'
+'.ntf-i{pointer-events:auto;display:flex;align-items:center;gap:10px;background:var(--card,#fff);color:var(--ink,#17243b);border:1px solid var(--line,#e8edf5);border-radius:16px;padding:12px 16px;box-shadow:0 12px 40px #17243b2e;font:14px/1.5 "IBM Plex Sans Arabic",Tahoma,sans-serif;animation:ntfin .28s cubic-bezier(.2,.9,.3,1.2) both;position:relative;overflow:hidden}'
+'.ntf-i.out{animation:ntfout .2s ease both}.ntf-i i{flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:13px;font-weight:700;color:#fff;background:#738097}'
+'.ntf-i.success i{background:#18836c}.ntf-i.error i{background:#d0495c}.ntf-i.info i{background:#255ee8}.ntf-i span{flex:1}.ntf-i button{border:0;background:none;color:inherit;font:inherit;cursor:pointer;padding:2px 8px;border-radius:8px;font-weight:700;color:#255ee8}.ntf-i button:hover{background:#255ee81a}'
+'.ntf-i b{position:absolute;bottom:0;inset-inline:0;height:3px;background:currentColor;opacity:.18;transform-origin:right;animation:ntfbar linear both}.ntf-i:hover b{animation-play-state:paused}'
+'@keyframes ntfin{from{opacity:0;transform:translateY(16px) scale(.96)}}@keyframes ntfout{to{opacity:0;transform:translateY(8px) scale(.96)}}@keyframes ntfbar{to{transform:scaleX(0)}}'
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st)
var box;function host(){if(!box){box=document.createElement('div');box.id='ntf';box.setAttribute('role','status');box.setAttribute('aria-live','polite');document.body.appendChild(box)}return box}
window.notify=function(msg,o){o=o||{};var type=o.type||(/^(تعذر|تعذّر|فشل|خطأ|ليست|لا يمكن)/.test(msg)?'error':/^(تم|أُضيف|أُرسل)/.test(msg)?'success':'info')
  var d=o.duration||(type==='error'?6000:3800),e=document.createElement('div');e.className='ntf-i '+type
  e.innerHTML='<i>'+(type==='success'?'✓':type==='error'?'!':'i')+'</i><span></span>';e.querySelector('span').textContent=msg
  if(o.action){var b=document.createElement('button');b.textContent=o.action;b.onclick=function(){close();o.fn&&o.fn()};e.appendChild(b)}
  var bar=document.createElement('b');bar.style.animationDuration=d+'ms';e.appendChild(bar)
  var h=host();h.appendChild(e);while(h.children.length>3)h.firstChild.remove()
  var t=setTimeout(close,d),left=d,t0=Date.now()
  e.onmouseenter=function(){clearTimeout(t);left-=Date.now()-t0};e.onmouseleave=function(){t0=Date.now();t=setTimeout(close,Math.max(800,left))}
  function close(){clearTimeout(t);e.classList.add('out');setTimeout(function(){e.remove()},200)}
  return{dismiss:close}}
})()
