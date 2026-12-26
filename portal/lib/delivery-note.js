/* مذكرة تسليم / Delivery Note بقالب شركة المحتسب (عربي + English). مشتركة بين صفحات المشرف والعميل والفني.
   printDeliveryNote({customer,po_no,po_date,date,installed,assets:[str],items:[{description,code,qty}],signed_by,signer_title,signed_at,sigUrl}) */
(function(){
  const BASE=(document.currentScript&&document.currentScript.src||location.href).replace(/[^/]*$/,'')
  const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
  const dt=d=>d?new Date(d).toLocaleDateString('en-GB',{timeZone:'Asia/Riyadh',day:'2-digit',month:'2-digit',year:'numeric'}):''
  const dd=d=>d?String(d).slice(0,10).split('-').reverse().join('/'):''
  const L=(ar,en)=>'<span class="ar">'+ar+'</span><span class="en">'+en+'</span>'
  window.printDeliveryNote=function(o){
    const all=o.items||[],dl=all.filter(i=>!i.excluded),ex=all.filter(i=>i.excluded)
    const items=dl.map((i,n)=>'<tr><td>'+(n+1)+'</td><td class="l">'+esc(i.description)+'</td><td dir="ltr">'+esc(i.code||'—')+'</td><td>'+Number(i.qty||0)+'</td></tr>').join('')||'<tr><td colspan="4">—</td></tr>'
    const w=window.open('','_blank');if(!w){if(window.notify)notify('اسمح بالنوافذ المنبثقة للطباعة / Allow pop-ups to print');else alert('اسمح بالنوافذ المنبثقة للطباعة');return}
    const inst=!!o.installed
    w.document.write('<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مذكرة تسليم / Delivery Note '+esc(o.po_no)+'</title><style>'
     +'@page{size:A4;margin:10mm}*{box-sizing:border-box}body{margin:0;font-family:"Segoe UI",Tahoma,Arial,sans-serif;color:#000;direction:rtl;font-size:13px}'
     +'.hd{width:100%;display:block;margin-bottom:8px}.t{display:flex;align-items:center;justify-content:space-between;margin:6px 0 8px}.t h1{margin:0;font-size:24px}.t h1 small{font-family:Georgia,serif;font-size:16px;color:#444;margin-inline-start:8px}'
     +'.no{direction:ltr;font-weight:700;font-size:16px;border:1.5px solid #000;border-radius:6px;padding:1px 14px}'
     +'table{border-collapse:collapse;width:100%;margin-top:6px}td,th{border:1px solid #000;padding:5px 7px;text-align:center;vertical-align:middle}'
     +'td.lb{background:#e2efda;font-weight:700;width:17%}th{background:#ddebf7;font-weight:700}td.l{text-align:right}td.v{text-align:right;width:33%}'
     +'.ar{display:block}.en{display:block;direction:ltr;font-size:11px;color:#333}.lb .en{color:#333}'
     +'.ack{margin:14px 0 4px;line-height:1.7}.ack .en{text-align:left}'
     +'.sig{display:flex;gap:40px;margin-top:30px}.sig>div{flex:1;border-top:1px solid #000;padding-top:4px;min-height:120px}.sig img{height:70px;display:block}.sig .stamp{height:100px;margin:6px auto 0}.sig small{color:#444}'
     +'.ft{margin-top:26px;font-size:11px;color:#555;display:flex;justify-content:space-between}'
     +'</style></head><body>'
     +'<img class="hd" src="'+BASE+'letterhead.jpg" alt="">'
     +'<div class="t"><h1>مذكرة تسليم<small>DELIVERY NOTE</small></h1><span class="no">'+esc(o.po_no)+'</span></div>'
     +'<table><tr><td class="lb">'+L('العميل','Customer')+'</td><td class="v">'+esc(o.customer)+'</td><td class="lb">'+L('رقم أمر الشراء','PO Number')+'</td><td class="v" dir="ltr">'+esc(o.po_no)+'</td></tr>'
     +'<tr><td class="lb">'+L('تاريخ الأمر','PO Date')+'</td><td class="v">'+esc(dd(o.po_date))+'</td><td class="lb">'+L(inst?'تاريخ التسليم / التركيب':'تاريخ التسليم',inst?'Delivery / Installation Date':'Delivery Date')+'</td><td class="v">'+esc(dd(o.date))+'</td></tr>'
     +'<tr><td class="lb">'+L('الأجهزة','Equipment')+'</td><td class="v" colspan="3">'+esc((o.assets||[]).join('، ')||'—')+'</td></tr></table>'
     +'<table><thead><tr><th style="width:36px">#</th><th>'+L('البند / القطعة','Item / Part Description')+'</th><th style="width:130px">'+L('الكود','Code')+'</th><th style="width:70px">'+L('الكمية','Qty')+'</th></tr></thead><tbody>'+items+'</tbody></table>'
     +(ex.length?'<div style="margin-top:10px;font-weight:700">'+L('أصناف لم تُسلَّم','Items Not Delivered')+'</div><table><thead><tr><th style="width:36px">#</th><th>'+L('البند','Item')+'</th><th style="width:70px">'+L('الكمية','Qty')+'</th><th style="width:210px">'+L('السبب','Reason')+'</th></tr></thead><tbody>'+ex.map((i,n)=>'<tr><td>'+(n+1)+'</td><td class="l">'+esc(i.description)+'</td><td>'+Number(i.qty||0)+'</td><td class="l">'+esc(i.reason||i.delivery_note||'')+'</td></tr>').join('')+'</tbody></table>':'')
     +(o.note?'<table><tr><td class="lb">'+L('ملاحظات','Notes')+'</td><td class="v" colspan="3">'+esc(o.note)+'</td></tr></table>':'')
     +'<div class="ack"><div>أقرّ أنا الموقّع أدناه باستلام الأعمال / القطع المذكورة أعلاه بحالة سليمة'+(inst?' وتم تركيبها وتشغيلها بنجاح':'')+'.</div><div class="en">I, the undersigned, acknowledge receipt of the above-mentioned works / items in good condition'+(inst?', installed and operated successfully':'')+'.</div></div>'
     +'<div class="sig"><div>'+(o.sigUrl?'<img src="'+esc(o.sigUrl)+'" alt="">':'')+'<b>'+L('المستلم (العميل)','Receiver (Customer)')+'</b>'+esc(o.signed_by||'')+(o.signer_title?' — '+esc(o.signer_title):'')+'<br><small>'+(o.signed_at?esc(dt(o.signed_at)):'التاريخ / Date: ........')+'</small></div>'
     +'<div><b>'+L('المسلّم (المحتسب)','Delivered by (Al-Mohtaseb)')+'</b><small>الاسم والتوقيع / Name &amp; Signature</small><img class="stamp" src="'+BASE+'stamp.png" alt=""></div></div>'
     +'<div class="ft"><span>شركة المحتسب · Al-Mohtaseb Company</span><span>طُبعت بتاريخ / Printed on: '+esc(dt(new Date()))+'</span></div></body></html>')
    w.document.close()
    const im=w.document.querySelector('.sig img:not(.stamp)'),st=w.document.querySelector('.stamp'),hd=w.document.querySelector('.hd'),go=()=>setTimeout(()=>w.print(),300)
    let n=0;const need=[im,hd,st].filter(Boolean);need.forEach(x=>{if(x.complete){n++}else{x.onload=x.onerror=()=>{if(++n>=need.length)go()}}});if(n>=need.length)go()
  }
})()
