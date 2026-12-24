/* جدول ذكي بسيط: ترتيب بالضغط على الرأس، بحث، وصفحات. SmartTable(host,{cols:[{k,label,val(r),html(r)}],rows,size,onRow(r),search}) */
window.SmartTable=function(host,o){
  var sk=null,dir=1,page=0,q='',rows=o.rows||[],size=o.size||15
  var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
  var norm=function(s){return String(s==null?'':s).toLowerCase().replace(/[\u064B-\u0652]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه')}
  function view(){var t=norm(q).split(/\s+/).filter(Boolean),r=rows.filter(function(x){var h=norm(o.cols.map(function(c){return c.val(x)}).join(' '));return t.every(function(w){return h.indexOf(w)>=0})})
    if(sk!=null){var c=o.cols[sk];r=r.slice().sort(function(a,b){var x=c.val(a),y=c.val(b);if(x==null||x==='')return 1;if(y==null||y==='')return -1;return(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),'ar'))*dir})}
    return r}
  function draw(){var r=view(),pages=Math.max(1,Math.ceil(r.length/size));if(page>=pages)page=pages-1;var s=r.slice(page*size,page*size+size)
    host.innerHTML=(o.search===false?'':'<input class="st-q" type="search" placeholder="بحث في الجدول…" value="'+esc(q)+'" style="max-width:340px;margin-bottom:10px">')
     +'<div class="tw"><table'+(o.tableClass?' class="'+o.tableClass+'"':'')+'><thead><tr>'+o.cols.map(function(c,i){return'<th data-s="'+i+'" style="cursor:pointer;user-select:none">'+esc(c.label)+(sk===i?(dir>0?' ▲':' ▼'):'')+'</th>'}).join('')+'</tr></thead><tbody>'
     +(s.length?s.map(function(x,i){return'<tr class="click" data-r="'+(page*size+i)+'">'+o.cols.map(function(c){return'<td data-label="'+esc(c.label)+'">'+(c.html?c.html(x):esc(c.val(x)))+'</td>'}).join('')+'</tr>'}).join(''):'<tr><td colspan="'+o.cols.length+'" class="empty">'+(o.empty||'لا توجد نتائج.')+'</td></tr>')+'</tbody></table></div>'
     +(pages>1?'<div class="st-p" style="display:flex;gap:8px;align-items:center;justify-content:center;margin-top:10px"><button data-pg="-1"'+(page?'':' disabled')+'>السابق</button><span class="hint">'+(page+1)+' / '+pages+' · '+r.length+' صف</span><button data-pg="1"'+(page>=pages-1?' disabled':'')+'>التالي</button></div>':'')
    window._stv=r}
  host.addEventListener('click',function(e){var th=e.target.closest('th[data-s]'),pg=e.target.closest('[data-pg]'),tr=e.target.closest('tr[data-r]')
    if(th){var i=+th.dataset.s;if(sk===i)dir=-dir;else{sk=i;dir=1}page=0;draw()}
    else if(pg){page+=+pg.dataset.pg;draw()}
    else if(tr&&o.onRow){o.onRow(view()[+tr.dataset.r])}})
  host.addEventListener('input',function(e){if(e.target.classList.contains('st-q')){q=e.target.value;page=0;var p=e.target.selectionStart;draw();var n=host.querySelector('.st-q');n.focus();n.setSelectionRange(p,p)}})
  draw()
  return{setRows:function(r){rows=r;draw()}}
}
