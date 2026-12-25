"use strict";
document.documentElement.setAttribute("dir", "rtl"); document.documentElement.setAttribute("lang", "ar");
const DAYS = ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pd = s => { if (!s) return null; const d = new Date(s + "T00:00:00Z"); return isNaN(d) ? null : d; };
const fmt = d => d ? d.toISOString().slice(0,10).replace(/-/g,"/") : "";
const dayName = d => d ? DAYS[d.getUTCDay()] : "";
const num = v => (v === "" || v == null || isNaN(+v)) ? null : +v;
const nz = v => v == null ? "" : (Math.round(v*100)/100);
const emptyRows = n => Array.from({length:n}, () => ({}));
const pad = (rows, n) => Array.from({length:n}, (_, i) => rows[i] || {});
const sig = (...t) => `<div class="sig">${t.map(x=>`<span>${x}</span>`).join("")}</div>`;
const mark = `<span style="font-size:18px">✔</span>`;

const DEPTS = ["صيانة الرياض","صيانة جدة","صيانة المدينة","صيانة الخبر"];
const NAMES = {
  "صيانة المدينة": ["علي عدنان","فرمان قدير","مصطفى بسطاوي"],
  "صيانة جدة": ["محمد رجب","محمود فتحي","محمد زبير","عمر فاروق","محمد ناصر","مد افضل","شايك","عادل"],
  "صيانة الرياض": ["زهير","افتاب","جليل","امجاد","خالد","فهد خان","شيبو","احمد الهربوك","محمد مجدي","محمد صابر"],
  "صيانة الخبر": ["اسد الله","صادق","بونا","عبدالحميد"]
};
const OTHER = "__other";
const sb = (window.supabase && window.PORTAL_CONFIG) ? window.supabase.createClient(PORTAL_CONFIG.url, PORTAL_CONFIG.key) : null;
const docs = {};   // النموذج المحفوظ حالياً لكل نوع: {id, no}
try { Object.assign(docs, JSON.parse(localStorage.getItem("forms-docs") || "{}")); } catch {}

/* يعيد ترتيب ورقة طلب الشراء حسب عدد العملاء: كتلة العميل = 5 صفوف (18-22) تتكرر، وما بعدها (28-47) ينزل/يطلع */
function restructure(ws, n) {
  const COLS = 10, jc = x => JSON.parse(JSON.stringify(x));
  const snap = (r1, r2) => { const cells = [], merges = [], heights = {};
    for (let r = r1; r <= r2; r++) { heights[r] = ws.getRow(r).height;
      for (let c = 1; c <= COLS; c++) { const cell = ws.getCell(r, c);
        cells.push({r, c, style: jc(cell.style), value: cell.isMerged && cell.master !== cell ? null : cell.value}); } }
    for (const m of ws.model.merges) { const [a, b] = m.split(":").map(x => ws.getCell(x));
      if (a.row >= r1 && b.row <= r2) merges.push([a.row, a.col, b.row, b.col]); }
    return {cells, merges, heights}; };
  const block = snap(18, 22), rest = snap(28, 47);
  for (const m of [...ws.model.merges]) if (ws.getCell(m.split(":")[0]).row >= 18) ws.unMergeCells(m);
  for (let r = 18; r <= 47; r++) { ws.getRow(r).height = undefined; for (let c = 1; c <= COLS; c++) { const x = ws.getCell(r, c); x.value = null; x.style = {}; } }
  const put = (s, off) => {
    for (const {r, c, style, value} of s.cells) { const x = ws.getCell(r + off, c); x.style = jc(style); if (value != null) x.value = value; }
    for (const [r1, c1, r2, c2] of s.merges) ws.mergeCells(r1 + off, c1, r2 + off, c2);
    for (const r in s.heights) if (s.heights[r]) ws.getRow(+r + off).height = s.heights[r]; };
  for (let k = 0; k < n; k++) { put(block, 5*k); ws.getCell(18 + 5*k, 2).value = `CUSTOMER ( ${k+1} )`; }
  put(rest, 5*n - 10);
}

/* ---------------- definitions ---------------- */
const TERMS = [
 "يقرّ العميل بأن بيانات الجهاز وحالته الظاهرية الموضحة في هذه الورقة صحيحة وقت الاستلام.",
 "قد يتطلب الفحص وتشخيص العطل فكّ الجهاز، ولا تتحمل الشركة مسؤولية أي عطل خفي لم يكن ظاهراً قبل الفحص.",
 "لا تُجرى أعمال إصلاح إضافية خارج المتفق عليه إلا بعد موافقة العميل على التكلفة.",
 "قد تُحتسب رسوم فحص وتشخيص إذا رفض العميل الإصلاح بعد التشخيص.",
 "على العميل استلام جهازه خلال 30 يوماً من تاريخ إشعاره بجاهزيته، وبعدها لا تتحمل الشركة مسؤولية الجهاز، ولها احتساب رسوم تخزين.",
 "يقتصر ضمان الإصلاح على القطع والأعمال المنفذة وللمدة المذكورة في الفاتورة، ولا يشمل سوء الاستخدام أو العبث أو أعطال الكهرباء والمياه.",
 "لا تتحمل الشركة مسؤولية أي ملحقات أو بيانات أو محتويات غير مدونة في هذه الورقة.",
 "لا يُسلَّم الجهاز إلا لحامل ورقة الاستلام الأصلية أو صورة منها، مع مطابقة رقم الورقة. وفي حال فقدها يُشترط إثبات الهوية وتعهد خطي.",
 "توقيع العميل أدناه يعني اطلاعه على هذه الشروط وموافقته عليها."];
const FORMS = {
 meals: {
  title: "بدل وجبة", file: "بدل_وجبة",
  fields: [["dept","القسم","dept"],["date","التاريخ","date","today"],["client","اسم العميل","text"],["project","اسم المشروع","text"],["project_no","رقم المشروع","text"],["price","قيمة الوجبة الافتراضية","number","25"]],
  pics: [["meals",[1,76201,1,9525],[8,1485900,10,28574]]],
  nrows: 10,
  cols: [["name","الاسم","name"],["from","من","date"],["to","إلى","date"],["days","الأيام (تلقائي)","number"],["price","قيمة الوجبة","number"]],
  calc(r, d) { const a = pd(r.from), b = pd(r.to) || pd(r.from);   // بدون «إلى» = يوم واحد
    const days = num(r.days) ?? (a && b ? Math.round((b-a)/864e5)+1 : null);
    const has = r.name || a || b || days != null, price = has ? (num(r.price) ?? num(d.price)) : null;
    return {a,b,days,price,tot: days != null && price != null ? days*price : null}; },
  render(d) {
    let tot = 0;
    const body = pad(d.rows,10).map((r,i) => { const c = this.calc(r,d); if (c.tot) tot += c.tot;
      return `<tr><td>${i+1}</td><td>${esc(r.name)}</td><td>${fmt(c.a)}</td><td>${fmt(c.b)}</td><td>${nz(c.days)}</td><td>${nz(c.price)}</td><td>${nz(c.tot)}</td><td></td></tr>`; }).join("");
    return `<img class="hd" src="${IMG.meals}">
    <div class="t1" style="margin-top:14px">بدل وجبة للعاملين</div>
    <div class="t1" style="display:flex;justify-content:center;gap:50px"><span>اسم القسم :- ${esc(d.dept)}</span><span>التاريخ :- ${fmt(pd(d.date))}</span></div>
    <div class="ln" style="font-size:14px;margin-top:8px">اسم العميل: ${esc(d.client)}</div>
    <div class="ln" style="font-size:14px">اسم المشروع: ${esc(d.project)}</div>
    <div class="ln" style="font-size:14px;margin-bottom:6px">رقم المشروع : ${esc(d.project_no)}</div>
    <table><tr><th rowspan="2" style="width:34px">م</th><th rowspan="2" style="width:190px">الاســــــــم</th><th colspan="2">من</th><th rowspan="2" style="width:56px">اجمالي الايام</th><th rowspan="2" style="width:56px">قيمه الوجبه</th><th rowspan="2" style="width:72px">الاجمالي</th><th rowspan="2" style="width:110px">التوقيع</th></tr>
    <tr><th>من</th><th>الى</th></tr>${body}
    <tr class="tot"><td colspan="6">TOTAL</td><td>${nz(tot)}</td><td class="blk"></td></tr></table>
    ${sig("مدير القسم","الاداره الماليه","المدير العام")}`;
  },
  excel(ws, d) {
    ws.getCell("A13").value = `اسم القسم :-  ${d.dept}          التاريخ :-  ${fmt(pd(d.date))}`;
    ws.getCell("A14").value = `اسم العميل: ${d.client}`;
    ws.getCell("A15").value = `اسم المشروع:  ${d.project}`;
    ws.getCell("A16").value = `رقم المشروع : ${d.project_no}`;
    pad(d.rows,10).forEach((r,i) => { const n = 20+i, c = this.calc(r,d);
      ws.getCell("C"+n).value = r.name || null;
      for (const [col,v] of [["D",c.a],["E",c.b]]) { ws.getCell(col+n).value = v; ws.getCell(col+n).numFmt = "yyyy/mm/dd"; }
      ws.getCell("F"+n).value = c.days; ws.getCell("G"+n).value = c.price;
      ws.getCell("H"+n).value = c.tot != null ? {formula:`G${n}*F${n}`, result:c.tot} : null; });
    ws.getCell("H30").value = {formula:"SUM(H20:H29)"};
  }
 },
 purchase: {
  title: "طلب شراء", file: "طلب_شراء",
  fields: [["date","التاريخ","date","today"],["dept","القسم","dept"],["supplier","المورد","text","","w"]],
  customers: true,
  pics: d => [["new",[1,66675,0,57150],[8,1533525,9,171450]], ...d.custs.map((_, k) => { const r = 21 + 5*k; return ["check",[8,485776,r,7902],[8,1066800,r,307973]]; })],
  nrows: 5,
  cols: [["desc","البيان","text"],["qty","الكمية","number"],["price","سعر الوحدة","number"]],
  hint: "القيمة الكلية والإجمالي تُحسب تلقائيًا.",
  render(d) {
    const dt = pd(d.date);
    const cust = (n, c) => `<div class="sp" style="font-family:serif">CUSTOMER ( ${n} )</div>
     <table style="width:84%;margin:0 auto"><tr><td style="width:34%" class="lb">اسم المشروع / العميل</td><td>${esc(c.project)}</td></tr>
     <tr><td class="lb">رقم عرض السعر</td><td>${esc(c.quote)}</td></tr><tr><td class="lb">رقم المشروع علي النظام</td><td>${esc(c.sys)}</td></tr>
     <tr><td class="lb2">دفعه مقدمه من العميل</td><td><div style="display:flex;justify-content:space-between;align-items:center"><span style="width:60px">${nz(num(c.advance))}</span><span class="lb2" style="padding:0 6px">عميل اجل</span><span style="width:30px">${c.type==="credit"?mark:""}</span><span class="lb2" style="padding:0 6px">نقدي</span><span style="width:30px">${c.type==="cash"?mark:""}</span></div></td></tr></table>`;
    let tot = 0;
    const body = pad(d.rows,5).map((r,i) => { const q = num(r.qty), p = num(r.price), t = q!=null && p!=null ? q*p : null; if (t) tot += t;
      return `<tr><td>${i+1}</td><td style="text-align:right">${esc(r.desc)}</td><td>${nz(q)}</td><td>${nz(p)}</td><td>${nz(t)}</td></tr>`; }).join("");
    return `<img class="hd" src="${IMG.new}">
    <div class="sp" style="font-size:20px">طلب شراء</div><div class="sp" style="font-size:24px;font-family:serif">PURCHASE REQUEST</div>
    <div class="sp" style="font-size:14px">خاص بالمورد</div>
    <table style="width:84%;margin:0 auto"><tr><td style="width:34%" class="lb">اليوم</td><td>${dayName(dt)}</td></tr><tr><td class="lb">التاريخ</td><td>${fmt(dt)}</td></tr>
    <tr><td class="lb">القسم</td><td>${esc(d.dept)}</td></tr><tr><td class="lb">المورد</td><td>${esc(d.supplier)}</td></tr></table>
    ${d.custs.map((c,i) => cust(i+1,c)).join("")}
    <div style="font-size:12px;margin:2px 0">ملحوظه - في حاله دفعه مقدمه من العميل نرجو ارفاق صوره التحويل مع الطلب</div>
    <div class="sp" style="font-size:14px">بيان ( بالقطع / الاعمال ) المطلوبه</div>
    <table><tr><th style="width:34px">م</th><th>البيـــــــــــــــــــان</th><th style="width:70px">الكميه</th><th style="width:90px">سعر الوحده</th><th style="width:100px">القيمه الكليه</th></tr>${body}
    <tr class="tot"><td colspan="4">الاجمالي</td><td>${nz(tot)}</td></tr></table>
    ${sig("مقدم الطلب","مدير القسم","اداره المشتريات")}
    <div class="sp" style="margin-top:34px">اعتماد مدير الصيانه</div>`;
  },
  excel(ws, d) {
    const n = d.custs.length, S = 5*n - 10;
    restructure(ws, n);
    const dt = pd(d.date);
    ws.getCell("D14").value = dayName(dt) || null; ws.getCell("D15").value = fmt(dt) || null;
    ws.getCell("D16").value = d.dept || null; ws.getCell("D17").value = d.supplier || null;
    d.custs.forEach((c, k) => { const b = 19 + 5*k;
      ws.getCell("D"+b).value = c.project || null; ws.getCell("D"+(b+1)).value = c.quote || null; ws.getCell("D"+(b+2)).value = c.sys || null;
      const r = b+3; ws.getCell("D"+r).value = num(c.advance);
      ws.getCell("F"+r).value = c.type==="credit" ? "✔" : null; ws.getCell("H"+r).value = c.type==="cash" ? "✔" : null; });
    pad(d.rows,5).forEach((r,i) => { const n2 = 31+S+i, q = num(r.qty), p = num(r.price);
      ws.getCell("C"+n2).value = r.desc || null; ws.getCell("G"+n2).value = q; ws.getCell("H"+n2).value = p;
      ws.getCell("I"+n2).value = q!=null && p!=null ? {formula:`G${n2}*H${n2}`, result:q*p} : null; });
    ws.getCell("I"+(36+S)).value = {formula:`SUM(I${31+S}:I${35+S})`};
    ws.pageSetup.fitToPage = true; ws.pageSetup.fitToWidth = 1; ws.pageSetup.fitToHeight = 1;
    ws.pageSetup.printArea = `B1:I${47+S}`;
  }
 }
 ,
 receipt: {
  title: "استلام جهاز", file: "استلام_جهاز",
  fields: [["date","التاريخ","date","today"],["rdate","تاريخ التسليم","date","today"]],
  nrows: 0,
  panel(d) {
    const T = (n,l,w,t="text") => `<label class="${w||""}">${l}<input data-f="${n}" type="${t}" value="${esc(d[n])}"></label>`;
    const A = (n,l) => `<label class="w">${l}<textarea data-f="${n}" rows="2">${esc(d[n])}</textarea></label>`;
    const pad = (k) => `<div class="w"><canvas class="sigc" data-sig="${k}"></canvas><div><button type="button" class="sec add" data-clr="${k}">مسح التوقيع</button></div></div>`;
    const delivered = !!(d.dsig && d.rname);
    return `<h3>بيانات العميل</h3><div class="g">${T("date","التاريخ","","date")}${T("cname","اسم العميل *")}${T("cphone","رقم الجوال")}${T("ccompany","الجهة / الشركة")}${T("cid","رقم الهوية (اختياري)")}${T("rcv","الموظف المستلم")}</div>
    <h3>بيانات الجهاز</h3><div class="g">${T("dtype","نوع الجهاز *")}${T("brand","الماركة / الموديل")}${T("dserial","الرقم التسلسلي للجهاز")}${T("access","الملحقات المستلمة")}${A("fault","وصف العطل كما ذكره العميل")}${A("cond","الحالة الظاهرية للجهاز عند الاستلام")}</div>
    <h3>الشروط والأحكام</h3><div class="tbox"><ol>${TERMS.map(x => `<li>${esc(x)}</li>`).join("")}</ol></div>
    <h3>توقيع العميل بالموافقة على الشروط *</h3><div class="g">${pad("sig")}</div>
    <h3>تسليم الجهاز (على نفس ورقة الاستلام)</h3>` + (docs.receipt ? `${delivered ? `<div class="okbox">✓ تم تسجيل التسليم. احفظ لتحديث الورقة.</div>` : `<div class="hint" style="margin:0 0 8px">لا يُسلَّم الجهاز إلا بإبراز ورقة الاستلام أو صورة منها. تحقق من رقم الورقة <b>${esc(docs.receipt.no)}</b> قبل التسليم.</div>`}
     <div class="g">${T("rname","اسم المستلم")}${T("rid","رقم هوية المستلم")}<label>طريقة الاسترجاع<select data-f="rmode"><option value="">— اختر —</option>${["بإبراز الورقة الأصلية","بصورة من الورقة"].map(x => `<option ${d.rmode===x?"selected":""}>${x}</option>`).join("")}</select></label>${T("rdate","تاريخ التسليم","","date")}${T("dby","الموظف المسلِّم")}${A("rnote","ملاحظات التسليم")}${pad("dsig")}</div>` : `<div class="hint">احفظ ورقة الاستلام أولاً (زر حفظ وتنزيل PDF)، ثم يظهر هنا نموذج التسليم.</div>`);
  },
  bind(d) {
    document.querySelectorAll("canvas.sigc").forEach(cv => {
      const k = cv.dataset.sig, r = cv.getBoundingClientRect(), K = 2; cv.width = r.width*K; cv.height = r.height*K;
      const g = cv.getContext("2d"); g.scale(K,K); g.lineWidth = 2.2; g.lineCap = g.lineJoin = "round"; g.strokeStyle = "#111";
      if (d[k]) { const im = new Image(); im.onload = () => g.drawImage(im, 0, 0, r.width, r.height); im.src = d[k]; }
      let on = false; const pt = e => { const b = cv.getBoundingClientRect(); return [e.clientX-b.left, e.clientY-b.top]; };
      cv.onpointerdown = e => { on = true; cv.setPointerCapture(e.pointerId); const [x,y] = pt(e); g.beginPath(); g.moveTo(x,y); g.lineTo(x+.1,y+.1); g.stroke(); };
      cv.onpointermove = e => { if (!on) return; const [x,y] = pt(e); g.lineTo(x,y); g.stroke(); };
      cv.onpointerup = cv.onpointercancel = () => { if (!on) return; on = false; d[k] = cv.toDataURL("image/png"); save(); draw(); };
    });
    document.querySelectorAll("[data-clr]").forEach(b => b.onclick = () => { d[b.dataset.clr] = ""; save(); buildPanel(); draw(); });
  },
  validate(d) {
    if (!d.cname) return "أدخل اسم العميل";
    if (!d.dtype) return "أدخل نوع الجهاز";
    if (!d.sig) return "يلزم توقيع العميل على الشروط والأحكام";
    if (d.rname || d.dsig || d.rmode) {
      if (!docs.receipt) return "احفظ ورقة الاستلام أولاً قبل التسليم";
      if (!d.rname) return "أدخل اسم مستلم الجهاز";
      if (!d.rmode) return "اختر طريقة الاسترجاع (الورقة الأصلية أو صورة منها)";
      if (!d.dsig) return "يلزم توقيع المستلم عند التسليم";
    }
    return null;
  },
  render(d) {
    const dt = pd(d.date), rd = pd(d.rdate), delivered = !!(d.dsig && d.rname), no = docs.receipt ? docs.receipt.no : "—";
    const row = (a,b,c,e) => `<tr><td class="lb" style="width:16%">${a}</td><td style="width:34%">${esc(b)}</td><td class="lb" style="width:16%">${c}</td><td style="width:34%">${esc(e)}</td></tr>`;
    return `<img class="hd" src="${IMG.new}">
    <div style="display:flex;align-items:center;justify-content:space-between;margin:2px 0 6px"><div style="font-weight:700;font-size:22px">ورقة استلام جهاز <span style="font-family:serif;font-size:15px;color:#444">DEVICE RECEIPT</span></div>
     <div style="direction:ltr;font-weight:700;font-size:16px;border:1.5px solid #000;border-radius:6px;padding:1px 12px">${esc(no)}</div></div>
    <table>${row("العميل", d.cname, "التاريخ", fmt(dt))}${row("الجوال", d.cphone, "الجهة / الشركة", d.ccompany)}${row("رقم الهوية", d.cid, "الموظف المستلم", d.rcv)}</table>
    <table style="margin-top:6px">${row("نوع الجهاز", d.dtype, "الماركة / الموديل", d.brand)}${row("الرقم التسلسلي", d.dserial, "الملحقات المستلمة", d.access)}
     <tr><td class="lb">وصف العطل</td><td colspan="3" style="text-align:right;height:38px">${esc(d.fault)}</td></tr><tr><td class="lb">حالة الجهاز عند الاستلام</td><td colspan="3" style="text-align:right;height:38px">${esc(d.cond)}</td></tr></table>
    <div style="font-weight:700;margin:8px 0 2px;font-size:14px">الشروط والأحكام</div>
    <ol style="margin:0;padding-right:20px;font-size:11px;line-height:1.55;text-align:right">${TERMS.map(x => `<li>${esc(x)}</li>`).join("")}</ol>
    <div style="display:flex;gap:30px;margin-top:8px;align-items:flex-end"><div style="flex:1;border-top:1px solid #000;padding-top:2px;font-size:12px"><b>توقيع العميل بالموافقة على الشروط</b><br>${esc(d.cname)}${d.sig ? `<img src="${d.sig}" style="height:56px;display:block">` : `<div style="height:56px"></div>`}</div>
     <div style="flex:1;border-top:1px solid #000;padding-top:2px;font-size:12px"><b>الموظف المستلم</b><br>${esc(d.rcv)}<div style="height:56px"></div></div></div>
    <div style="margin:10px 0 4px;border:2px solid #000;padding:3px 8px;font-weight:700;font-size:13px;text-align:center;background:#f2f2f2">لا يُسلَّم الجهاز إلا بإبراز هذه الورقة أو صورة منها</div>
    <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px"><div style="font-weight:700;font-size:16px">ورقة تسليم جهاز <span style="font-size:12px;color:#444">(على نفس ورقة الاستلام ${esc(no)})</span></div>${delivered ? `<div style="border:2px solid #1a7f4b;color:#1a7f4b;border-radius:6px;padding:0 12px;font-weight:700">تم التسليم</div>` : `<div style="color:#777;font-size:12px">لم يُسلَّم بعد</div>`}</div>
    <table style="margin-top:4px">${row("اسم المستلم", d.rname, "رقم الهوية", d.rid)}${row("طريقة الاسترجاع", d.rmode, "تاريخ التسليم", delivered ? fmt(rd) : "")}${row("الموظف المسلِّم", d.dby, "ملاحظات", d.rnote)}</table>
    <div style="display:flex;gap:30px;margin-top:6px"><div style="flex:1;border-top:1px solid #000;padding-top:2px;font-size:12px"><b>توقيع المستلم عند التسليم</b>${d.dsig ? `<img src="${d.dsig}" style="height:56px;display:block">` : `<div style="height:56px"></div>`}</div>
     <div style="flex:1;border-top:1px solid #000;padding-top:2px;font-size:12px"><b>الموظف المسلِّم</b><div style="height:56px"></div></div></div>`;
  }
 }
};

/* ---------------- UI ---------------- */
let cur = "meals";
const state = {};
const today = () => { const n = new Date(), p = x => String(x).padStart(2,"0"); return `${n.getFullYear()}-${p(n.getMonth()+1)}-${p(n.getDate())}`; };
function blank(k) {
  const f = FORMS[k], o = {rows: emptyRows(f.nrows)};
  f.fields.forEach(x => o[x[0]] = x[3] === "today" ? today() : (x[3] || ""));
  if (f.customers) o.custs = [{type:""}];
  return o;
}
for (const k in FORMS) state[k] = blank(k);
try { const s = JSON.parse(localStorage.getItem("forms-v3")); if (s) for (const k in s) if (state[k]) state[k] = s[k]; } catch {}

const inp = (attrs, val) => `<input ${attrs} value="${esc(val)}">`;
function nameCell(d, r, i) {
  const names = NAMES[d.dept] || [], other = r.other || (r.name && !names.includes(r.name));
  return `<select data-r="${i}" data-nm="1"><option value="">— اختر الفني —</option>${names.map(x => `<option ${!other && r.name===x?"selected":""}>${x}</option>`).join("")}<option value="${OTHER}" ${other?"selected":""}>غير موجود (اكتب الاسم)</option></select>` +
    (other ? `<input data-r="${i}" data-f="name" type="text" placeholder="اسم الفني" value="${esc(r.name)}">` : "");
}
function buildPanel() {
  const f = FORMS[cur], d = state[cur];
  if (f.panel) { $("#panel").innerHTML = f.panel(d); if (f.bind) f.bind(d); return; }
  let h = `<div class="g">` + f.fields.map(([n,l,t,,w]) => t === "dept" ? `<label class="${w||""}">${l}<select data-f="dept"><option value="">— اختر —</option>${DEPTS.map(x => `<option ${d.dept===x?"selected":""}>${x}</option>`).join("")}</select></label>` : `<label class="${w||""}">${l}${inp(`data-f="${n}" type="${t}" ${t==="number"?'step="any"':""}`, d[n])}</label>`).join("") + `</div>`;
  if (f.customers) {
    d.custs.forEach((cu, i) => {
      h += `<h3>العميل (${i+1})${i>0?` <button type="button" class="sec add" data-act="delc" data-i="${i}">حذف</button>`:""}</h3><div class="g">` +
       [["project","اسم المشروع / العميل","text","w"],["quote","رقم عرض السعر","text"],["sys","رقم المشروع على النظام","text"],["advance","دفعة مقدمة (مبلغ)","number"]].map(([n,l,ty,w]) => `<label class="${w||""}">${l}${inp(`data-c="${i}" data-f="${n}" type="${ty}" step="any"`, cu[n])}</label>`).join("") +
       `<label>النوع<select data-c="${i}" data-f="type">${[["","—"],["credit","عميل آجل"],["cash","نقدي"]].map(([v,tx])=>`<option value="${v}" ${cu.type===v?"selected":""}>${tx}</option>`).join("")}</select></label></div>`;
    });
    if (d.custs.length < 4) h += `<button type="button" class="sec add" data-act="addc">+ إضافة عميل (${d.custs.length+1})</button>`;
  }
  h += `<h3>${f.customers ? "البنود" : "الصفوف"} (حتى ${f.nrows})</h3><div class="rows"><table><tr><td></td>${f.cols.map(c=>`<td class="h">${c[1]}</td>`).join("")}</tr>` +
    d.rows.map((r,i) => `<tr><td class="n">${i+1}</td>${f.cols.map(([n,,t]) => t === "name" ? `<td>${nameCell(d, r, i)}</td>` : `<td>${inp(`data-r="${i}" data-f="${n}" type="${t}" ${t==="number"?'step="any"':""} ${n==="days"&&f.calc?`placeholder="${nz(f.calc(r,d).days)}"`:""}`, r[n]||"")}</td>`).join("")}</tr>`).join("") + `</table></div>`;
  if (f.hint) h += `<div class="hint">${f.hint}</div>`;
  $("#panel").innerHTML = h;
}
function scale() {   // يصغّر المعاينة لتظهر كاملة في الشاشة، وتأخذ لوحة الحقول باقي العرض
  const wrap = $(".wrap"), bar = $(".bar"), wide = matchMedia("(min-width:901px)").matches;
  let s;
  if (wide) {
    const h = wrap.clientHeight - 20 - bar.offsetHeight - 10, w = wrap.clientWidth - 28 - 12 - 380;
    s = Math.min(1, Math.max(h, 300) / 1123, Math.max(w, 300) / 794);
  } else s = Math.min(1, ((wrap.clientWidth - 28) || 794) / 794);
  $("#page").style.transform = `scale(${s})`; $("#page").style.marginInline = "0";
  $(".prev").style.width = wide ? (794*s + 2) + "px" : "";
  $("#scaler").style.width = (794*s + 2) + "px"; $("#scaler").style.height = (1123*s + 2) + "px";
}
function draw() {
  const pg = $("#page"); pg.innerHTML = `<div class="in">${FORMS[cur].render(state[cur])}</div>` + (docs[cur] && cur !== "receipt" ? `<div class="docno" style="top:${cur === "meals" ? 176 : 262}px">رقم: ${esc(docs[cur].no)}</div>` : "");
  const st = $("#docstate"); if (st) st.innerHTML = docs[cur] ? `رقم النموذج <b>${esc(docs[cur].no)}</b> · عند الحفظ يُحدَّث نفس الرقم` : "نموذج جديد · يُخصَّص الرقم التسلسلي عند التنزيل";
  const inn = pg.firstChild, room = 1123 - 56, h = inn.offsetHeight;   // يصغّر المحتوى ليبقى في صفحة واحدة
  if (h > room) { const k = room / h; inn.style.cssText = `transform:scale(${k});transform-origin:top right;width:${100/k}%`; }
  scale();
}
function save() { try { localStorage.setItem("forms-v3", JSON.stringify(state)); localStorage.setItem("forms-docs", JSON.stringify(docs)); } catch {} }

$("#panel").addEventListener("click", e => {
  const a = e.target.dataset.act; if (!a) return;
  const cs = state[cur].custs;
  if (a === "addc" && cs.length < 4) cs.push({type:""});
  if (a === "delc") cs.splice(+e.target.dataset.i, 1);
  save(); buildPanel(); draw();
});
$("#panel").addEventListener("input", e => {
  const t = e.target, f = t.dataset.f, d = state[cur];
  if (t.dataset.nm) {                       // قائمة أسماء الفنيين
    const r = d.rows[+t.dataset.r];
    if (t.value === OTHER) { r.other = true; r.name = ""; } else { r.other = false; r.name = t.value; }
    save(); buildPanel(); draw(); return;
  }
  if (f === "dept" && t.tagName === "SELECT") {   // تغيير القسم يحدّث قوائم الفنيين
    d.dept = t.value; const names = NAMES[d.dept] || [];
    (d.rows || []).forEach(r => { if (r.name && !r.other && !names.includes(r.name)) r.name = ""; });
    save(); buildPanel(); draw(); return;
  }
  if (!f) return;
  if (t.dataset.r != null) { d.rows[+t.dataset.r][f] = t.value;
    const dy = t.closest("tr") && t.closest("tr").querySelector('input[data-f="days"]');   // يحدّث «الأيام (تلقائي)» فوراً
    if (dy && FORMS[cur].calc) dy.placeholder = nz(FORMS[cur].calc(d.rows[+t.dataset.r], d).days); }
  else if (t.dataset.c != null) d.custs[+t.dataset.c][f] = t.value;
  else d[f] = t.value;
  save(); draw();
});
const tabs = $("#tabs");
for (const k in FORMS) { const b = document.createElement("button"); b.textContent = FORMS[k].title; b.dataset.k = k; b.onclick = () => go(k); tabs.append(b); }
for (const t of ["طلب إجازة","زيادة عهدة","طلب سلفة","طلب صيانة"]) { const b = document.createElement("button"); b.className = "soon"; b.disabled = true; b.innerHTML = `${t}<span class="tag">قريباً</span>`; tabs.append(b); }
function go(k) { cur = k; $("#dlxls").hidden = !FORMS[k].excel; tabs.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.k === k)); buildPanel(); draw(); $("#msg").textContent = ""; }
$("#clr").onclick = () => { if (confirm("بدء نموذج جديد؟ (لن يُحذف المحفوظ في الأرشيف)")) { state[cur] = blank(cur); docs[cur] = null; save(); buildPanel(); draw(); } };
window.addEventListener("resize", scale);

const stamp = () => { const n = new Date(), p = x => String(x).padStart(2,"0"); return `${n.getFullYear()}${p(n.getMonth()+1)}${p(n.getDate())}_${p(n.getHours())}${p(n.getMinutes())}`; };
async function save_blob(blob, name) {
  const dl = window.claude && window.claude.use ? await window.claude.use("downloads") : null;
  if (dl) { await dl.save({filename: name, data: blob}); return; }   // داخل claude.ai
  saveLocal(blob, name);
}
function saveLocal(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }


const titleOf = (k, d) => k === "receipt" ? [d.cname, d.dtype].filter(Boolean).join(" - ") : k === "meals" ? [d.client, d.project].filter(Boolean).join(" - ") : (d.supplier || (d.custs[0] && d.custs[0].project) || "");
async function issue() {
  if (!sb) throw new Error("لا يوجد اتصال بالنظام");
  const {data:{session}} = await sb.auth.getSession(); if (!session) throw new Error("سجّل الدخول من البوابة أولاً");
  const d = JSON.parse(JSON.stringify(state[cur])), dt = d.date || null, title = titleOf(cur, d) || null;
  const bad = FORMS[cur].validate && FORMS[cur].validate(d); if (bad) throw new Error(bad);
  const call = docs[cur] ? sb.rpc("form_update", {p_id: docs[cur].id, p_data: d, p_title: title, p_date: dt}) : sb.rpc("form_issue", {p_type: cur, p_data: d, p_title: title, p_date: dt});
  const {data, error} = await call; if (error) throw new Error(error.message);
  docs[cur] = {id: data.id, no: data.doc_no}; save(); if (FORMS[cur].panel) buildPanel(); draw();
  return docs[cur];
}
$("#dlpdf").onclick = async () => {
  const page = $("#page"); $("#msg").textContent = "جاري الحفظ وإنشاء PDF…";
  try {
    const dc = await issue(); const fname = `${FORMS[cur].file}_${dc.no}.pdf`;
    page.style.transform = "none"; page.style.marginInline = "0";
    const pdf = await html2pdf().set({margin:0, filename:fname, image:{type:"jpeg",quality:0.98},
      html2canvas:{scale:2, useCORS:true, backgroundColor:"#fff", scrollX:0, scrollY:0}, jsPDF:{unit:"px", format:[794,1123], hotfixes:["px_scaling"]}}).from(page).outputPdf("blob");
    await save_blob(pdf, fname);
    $("#msg").textContent = `تم الحفظ برقم ${dc.no} ✓`;
  } catch (e) { $("#msg").textContent = e && e.code === "declined" ? "" : "تعذر إنشاء PDF: " + (e.message || e); }
  scale();
};
$("#dlxls").onclick = async () => {
  $("#msg").textContent = "جاري الحفظ وإنشاء Excel…";
  try {
    const dc = await issue();
    const bin = atob(window.TEMPLATES[cur]), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(u.buffer);
    const ws = wb.worksheets[0];
    FORMS[cur].excel(ws, state[cur]);
    const pics = typeof FORMS[cur].pics === "function" ? FORMS[cur].pics(state[cur]) : FORMS[cur].pics;
    for (const [key, tl, br] of pics) {
      const id = wb.addImage({base64: IMG[key], extension: "jpeg"});
      const a = ([c,co,r,ro]) => ({nativeCol:c, nativeColOff:co, nativeRow:r, nativeRowOff:ro});
      ws.addImage(id, {tl:a(tl), br:a(br), editAs:"oneCell"});
    }
    const buf = await wb.xlsx.writeBuffer();
    await save_blob(new Blob([buf], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}), `${FORMS[cur].file}_${dc.no}.xlsx`);
    $("#msg").textContent = `تم الحفظ برقم ${dc.no} ✓`;
  } catch (e) { $("#msg").textContent = e && e.code === "declined" ? "" : "تعذر إنشاء Excel: " + (e.message || e); }
};

/* ---------------- الأرشيف ---------------- */
const totalOf = (k, d) => { let t = 0;
  if (k === "meals") (d.rows || []).forEach(r => { const c = FORMS.meals.calc(r, d); if (c.tot) t += c.tot; });
  else (d.rows || []).forEach(r => { const q = num(r.qty), p = num(r.price); if (q != null && p != null) t += q*p; });
  return t; };
let archive = [];
async function openArchive() {
  $("#arch").showModal(); $("#alist").innerHTML = "<p class='hint'>جارٍ التحميل…</p>";
  const {data, error} = await sb.from("form_docs").select("*").order("created_at", {ascending:false}).limit(1000);
  if (error) { $("#alist").innerHTML = `<p class="hint">تعذر التحميل: ${esc(error.message)}</p>`; return; }
  archive = data; drawArchive();
}
function filtered() {
  const t = $("#af_type").value, q = $("#af_q").value.trim().toLowerCase(), a = $("#af_from").value, b = $("#af_to").value;
  return archive.filter(r => (!t || r.form_type === t) && (!a || (r.doc_date || "") >= a) && (!b || (r.doc_date || "") <= b) &&
    (!q || (r.doc_no + " " + (r.title || "") + " " + (r.created_by_name || "")).toLowerCase().includes(q)));
}
function drawArchive() {
  const rows = filtered();
  $("#acount").textContent = rows.length + " نموذج";
  $("#alist").innerHTML = rows.length ? rows.map(r => `<div class="arow"><div class="no">${esc(r.doc_no)}</div><div class="grow"><b>${esc(r.title || "—")}</b><small>${esc(FORMS[r.form_type].title)} · ${esc(r.doc_date || "")} · ${esc(r.created_by_name || "")} · ${r.form_type === "receipt" ? (r.data.dsig ? "✓ تم التسليم" : "بانتظار التسليم") : nz(totalOf(r.form_type, r.data)) + " ر.س"}</small></div><button class="sec" data-open="${r.id}">فتح / تعديل / إعادة طباعة</button><button class="del" data-del="${r.id}" title="حذف">حذف</button></div>`).join("") : "<p class='hint'>لا توجد نتائج.</p>";
}
$("#archbtn").onclick = openArchive;
$("#aclose").onclick = () => $("#arch").close();
["af_type","af_q","af_from","af_to"].forEach(id => $("#" + id).addEventListener("input", drawArchive));
$("#alist").addEventListener("click", async e => {
  const did = e.target.dataset.del;
  if (did) { const r = archive.find(x => x.id === did); if (!r || !confirm(`حذف النموذج ${r.doc_no} نهائياً من الأرشيف؟ لن يُعاد استخدام رقمه.`)) return;
    const {error} = await sb.from("form_docs").delete().eq("id", did); if (error) { alert("تعذر الحذف: " + error.message); return; }
    archive = archive.filter(x => x.id !== did); if (docs[r.form_type] && docs[r.form_type].id === did) { docs[r.form_type] = null; save(); draw(); } drawArchive(); return; }
  const id = e.target.dataset.open; if (!id) return; const r = archive.find(x => x.id === id); if (!r) return;
  state[r.form_type] = r.data; docs[r.form_type] = {id: r.id, no: r.doc_no}; save(); $("#arch").close(); go(r.form_type);
});
$("#aexp").onclick = async () => {
  const rows = filtered(); if (!rows.length) return;
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("النماذج", {views:[{rightToLeft:true}]});
  ws.addRow(["الرقم","النوع","التاريخ","القسم","البيان","المبلغ الإجمالي","أصدره","تاريخ الإصدار"]).font = {bold:true};
  rows.forEach(r => ws.addRow([r.doc_no, FORMS[r.form_type].title, r.doc_date, r.data.dept || "", r.title || "", totalOf(r.form_type, r.data), r.created_by_name || "", r.created_at.slice(0,10)]));
  const det = wb.addWorksheet("تفاصيل بدل الوجبة", {views:[{rightToLeft:true}]});
  det.addRow(["الرقم","القسم","العميل","المشروع","الاسم","من","إلى","الأيام","قيمة الوجبة","الإجمالي"]).font = {bold:true};
  rows.filter(r => r.form_type === "meals").forEach(r => (r.data.rows || []).forEach(x => { const c = FORMS.meals.calc(x, r.data); if (!(x.name || c.a || c.b)) return;
    det.addRow([r.doc_no, r.data.dept, r.data.client, r.data.project, x.name, fmt(c.a), fmt(c.b), c.days, c.price, c.tot]); }));
  ws.columns.forEach(c => c.width = 20); det.columns.forEach(c => c.width = 18);
  const buf = await wb.xlsx.writeBuffer();
  saveLocal(new Blob([buf], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}), `ارشيف_النماذج_${stamp()}.xlsx`);
};
// أسماء الفنيين من إعدادات المشرف (إن وُجدت)
(async () => { try { const {data} = await sb.from("portal_settings").select("value").eq("key","forms_names").maybeSingle();
  if (data && data.value) { Object.assign(NAMES, data.value); buildPanel(); } } catch {} })();
// الثيم
try { document.documentElement.dataset.theme = localStorage.getItem("portal-theme") || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"); } catch {}
addEventListener("message", e => { if (e.origin === location.origin && e.data && e.data.portalTheme) document.documentElement.dataset.theme = e.data.portalTheme; });
(async () => { try { const {data} = await sb.from("portal_settings").select("value").eq("key","receipt_terms").maybeSingle();
  if (data && Array.isArray(data.value) && data.value.length) { TERMS.splice(0, TERMS.length, ...data.value); if (cur === "receipt") { buildPanel(); draw(); } } } catch {} })();
go("meals");
