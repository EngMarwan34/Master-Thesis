/* أرقام متحركة (number-flow): <number-flow data-v="178">178</number-flow> ثم animNums() */
window.animNums=function(root){(root||document).querySelectorAll('number-flow[data-v]').forEach(function(e){
  if(typeof e.update!=='function')return;e.locales='en';e.format={maximumFractionDigits:0};var v=+e.dataset.v;e.update(0);requestAnimationFrame(function(){setTimeout(function(){e.update(v)},60)})})}
