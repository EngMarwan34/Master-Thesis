// po-digest (verify_jwt=false): إيميل أسبوعي بأوامر الشراء المتأخرة عبر Gmail SMTP (كلمة مرور تطبيق محفوظة في Vault).
//  - الجدولة: pg_cron يستدعيها بترويسة x-cron-token (سر في Vault).
//  - الإدارة (JWT مشرف كامل الصلاحيات): get | save | preview | test | send_now
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import nodemailer from 'npm:nodemailer@6.9.16';
const H={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type, x-cron-token','Access-Control-Allow-Methods':'POST, OPTIONS'};
const R=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...H,'Content-Type':'application/json'}});
const SITE='https://almohtaseb-portal.netlify.app/#/po';
const esc=(s:unknown)=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Riyadh'});
const dd=(d:string)=>Math.floor((Date.parse(today()+'T00:00:00Z')-Date.parse(d+'T00:00:00Z'))/864e5);
const addDays=(d:string,n:number)=>{const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const money=(n:unknown)=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
type Row={sev:number;d:number;cust:string;po:string;amount:unknown;why:string};
async function compute(admin:any):Promise<Row[]>{
  const [{data:cs},{data:ps},{data:its}]=await Promise.all([admin.from('po_customers').select('id,name'),admin.from('purchase_orders').select('*'),admin.from('po_items').select('po_id,status,lead_time_days')]);
  const cn:Record<string,string>={};(cs||[]).forEach((c:any)=>cn[c.id]=c.name);
  const a:Row[]=[],T=today();
  for(const p of ps||[]){ if(p.paid_at)continue;
    const eta=p.ordered_at&&p.eta_days?addDays(p.ordered_at,p.eta_days):null;
    let st=1;for(const k of ['ordered_at','arrived_at','installed_at','invoiced_at','paid_at']){if(p[k])st++;else break}
    const base={cust:cn[p.customer_id]||'',po:p.po_no,amount:p.amount};
    if(eta&&!p.arrived_at&&eta<T)a.push({...base,sev:3,d:dd(eta),why:`تأخر وصول القطع ${dd(eta)} يوم عن الموعد المتوقع (${eta})`});
    else if(!eta||p.arrived_at){const late=(its||[]).filter((i:any)=>i.po_id===p.id&&i.status!=='تم التوريد'&&i.lead_time_days!=null&&p.po_date&&addDays(p.po_date,i.lead_time_days)<T);
      if(late.length&&st<5)a.push({...base,sev:2,d:dd(addDays(p.po_date,Math.min(...late.map((i:any)=>i.lead_time_days)))),why:`${late.length} بند تجاوز مدة التوريد`});}
    if(p.installed_at&&!p.invoiced_at&&dd(p.installed_at)>=7)a.push({...base,sev:2,d:dd(p.installed_at),why:`تم التركيب منذ ${dd(p.installed_at)} يوم ولم تصدر الفاتورة`});
    if(p.invoiced_at&&dd(p.invoiced_at)>=30)a.push({...base,sev:dd(p.invoiced_at)>=60?3:2,d:dd(p.invoiced_at),why:`فاتورة صدرت منذ ${dd(p.invoiced_at)} يوم ولم تُسدَّد`});
    if(st===1&&p.po_date&&dd(p.po_date)>=14)a.push({...base,sev:1,d:dd(p.po_date),why:`لم تُطلب القطع منذ ${dd(p.po_date)} يوم من إصدار الأمر`});}
  return a.sort((x,y)=>y.sev-x.sev||y.d-x.d);}
function build(rows:Row[]){
  const col=(s:number)=>s>=3?'#d0495c':s===2?'#d98a1c':'#738097';
  const body=rows.length?rows.map(r=>`<tr><td style="padding:10px;border-bottom:1px solid #e8edf5"><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${col(r.sev)}"></span> ${esc(r.cust)}</td><td style="padding:10px;border-bottom:1px solid #e8edf5" dir="ltr">${esc(r.po)}</td><td style="padding:10px;border-bottom:1px solid #e8edf5">${esc(r.why)}</td><td style="padding:10px;border-bottom:1px solid #e8edf5">${money(r.amount)}</td></tr>`).join(''):'<tr><td colspan="4" style="padding:16px;text-align:center;color:#738097">لا توجد أوامر شراء متأخرة حالياً ✓</td></tr>';
  const html=`<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:760px;margin:auto;color:#17243b;text-align:right"><h2 style="margin:0 0 6px">أوامر الشراء المتأخرة${rows.length?` (${rows.length})`:''}</h2><p style="color:#738097;margin:0 0 16px">فضلاً راجع أوامر الشراء التالية ومتابعة المتأخر منها مع الجهات المعنية.</p><table dir="rtl" style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#edf2ff"><th style="padding:10px;text-align:right">العميل</th><th style="padding:10px;text-align:right">رقم الأمر</th><th style="padding:10px;text-align:right">سبب التنبيه</th><th style="padding:10px;text-align:right">المبلغ (ر.س)</th></tr></thead><tbody>${body}</tbody></table><p style="margin-top:18px"><a href="${SITE}" style="background:#255ee8;color:#fff;text-decoration:none;padding:10px 20px;border-radius:10px;display:inline-block">فتح لوحة أوامر الشراء</a></p><p style="color:#738097;font-size:12px">رسالة تلقائية من بوابة المحتسب · ${today()}</p></div>`;
  return {html,subject:rows.length?`تنبيه: ${rows.length} أمر شراء متأخر يحتاج مراجعة`:'أوامر الشراء: لا توجد متأخرات'};}
async function send(admin:any,s:any,to:string[],rows:Row[],custom?:{html:string;subject:string;cc?:string[]}){
  const pw=(await admin.rpc('mail_get_secret',{p_name:'gmail_app_password'})).data;
  if(!s.gmail_user||!pw)throw new Error('أدخل إيميل Gmail وكلمة مرور التطبيق أولاً');
  const {html,subject}=custom||build(rows);
  const tr=nodemailer.createTransport({host:'smtp.gmail.com',port:465,secure:true,auth:{user:s.gmail_user,pass:pw}});
  await tr.sendMail({from:`"${s.from_name||'المحتسب'}" <${s.gmail_user}>`,to:to.join(','),cc:custom?.cc?.length?custom.cc.join(','):undefined,subject,html});}
type Due={id:string;name:string;emails:string[];rows:{po:string;inv:string;days:number;amount:unknown}[]};
async function dueByCustomer(admin:any,days:number):Promise<Due[]>{
  const [{data:cs},{data:ps}]=await Promise.all([admin.from('po_customers').select('id,name,email'),admin.from('purchase_orders').select('customer_id,po_no,invoice_no,amount,invoiced_at,paid_at').not('invoiced_at','is',null).is('paid_at',null)]);
  const m:Record<string,Due>={};
  for(const c of cs||[])m[c.id]={id:c.id,name:c.name,emails:String(c.email||'').split(/[\n,;\s]+/).map((x:string)=>x.trim().toLowerCase()).filter((x:string)=>/^\S+@\S+\.\S+$/.test(x)),rows:[]};
  for(const p of ps||[]){const d=dd(p.invoiced_at);if(d>=days&&m[p.customer_id])m[p.customer_id].rows.push({po:p.po_no,inv:p.invoice_no||'—',days:d,amount:p.amount})}
  return Object.values(m).filter(x=>x.rows.length).map(x=>({...x,rows:x.rows.sort((a,b)=>b.days-a.days)}));}
function buildCustomer(c:Due,company:string){
  const total=c.rows.reduce((a,r)=>a+Number(r.amount||0),0);
  const body=c.rows.map(r=>`<tr><td style="padding:10px;border-bottom:1px solid #e8edf5" dir="ltr">${esc(r.po)}</td><td style="padding:10px;border-bottom:1px solid #e8edf5" dir="ltr">${esc(r.inv)}</td><td style="padding:10px;border-bottom:1px solid #e8edf5">${r.days} يوم</td><td style="padding:10px;border-bottom:1px solid #e8edf5">${money(r.amount)}</td></tr>`).join('');
  const html=`<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;max-width:700px;margin:auto;color:#17243b;text-align:right"><h2 style="margin:0 0 8px">تذكير بسداد مستحقات</h2><p>السادة / ${esc(c.name)} المحترمين،</p><p>تحية طيبة وبعد،<br>نود تذكيركم بأن الفواتير التالية الصادرة من ${esc(company)} لم يُسجَّل سدادها حتى تاريخه. نأمل التكرم بمراجعتها واتخاذ اللازم، وإفادتنا في حال تم السداد مسبقاً.</p><table dir="rtl" style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="background:#edf2ff"><th style="padding:10px;text-align:right">أمر الشراء</th><th style="padding:10px;text-align:right">رقم الفاتورة</th><th style="padding:10px;text-align:right">مدة التأخير منذ الإصدار</th><th style="padding:10px;text-align:right">المبلغ (ر.س)</th></tr></thead><tbody>${body}<tr style="background:#f6f8fc"><td colspan="3" style="padding:10px"><b>الإجمالي المستحق</b></td><td style="padding:10px"><b>${money(total)}</b></td></tr></tbody></table><p style="margin-top:18px">شاكرين لكم حسن تعاونكم.<br>${esc(company)}</p></div>`;
  return {html,subject:`تذكير بسداد مستحقات — ${c.name}`};}
async function runCustomers(admin:any,s:any,only?:string){
  const list=(await dueByCustomer(admin,s.customer_after_days||30)).filter(c=>!only||c.id===only);let sent=0,skipped:string[]=[];
  for(const c of list){if(!c.emails.length){skipped.push(c.name);continue}
    await send(admin,s,c.emails,[],{...buildCustomer(c,s.from_name||'المحتسب'),cc:(s.recipients||[]).filter((x:string)=>!c.emails.includes(x))});sent++;}
  return {sent,skipped};}
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers:H});
  try{
    const url=Deno.env.get('SUPABASE_URL')!;
    const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:s}=await admin.from('mail_settings').select('*').eq('id',1).single();
    const tok=req.headers.get('x-cron-token');
    if(tok){
      const real=(await admin.rpc('mail_get_secret',{p_name:'mail_cron_token'})).data;
      if(!real||tok!==real)return R({error:'unauthorized'},401);
      if(!s.enabled||!(s.recipients||[]).length)return R({ok:true,skipped:'disabled'});
      let cu:any=null;if(s.customer_enabled){try{cu=await runCustomers(admin,s)}catch(e){cu={error:(e as Error).message}}}
      const rows=await compute(admin);
      if(!rows.length){await admin.from('mail_settings').update({last_sent_at:new Date().toISOString(),last_result:'لا متأخرات — لم يُرسل'+(cu?` · عملاء: ${cu.sent??0}`:'')}).eq('id',1);return R({ok:true,sent:false,cu});}
      try{await send(admin,s,s.recipients,rows);await admin.from('mail_settings').update({last_sent_at:new Date().toISOString(),last_result:`أُرسل (${rows.length} متأخر)`+(cu?` · عملاء: ${cu.sent??0}`:'')}).eq('id',1);return R({ok:true,sent:true,n:rows.length,cu});}
      catch(e){await admin.from('mail_settings').update({last_result:'فشل: '+(e as Error).message}).eq('id',1);return R({error:'send failed'},500);}
    }
    const auth=req.headers.get('Authorization');if(!auth)return R({error:'تسجيل الدخول مطلوب'},401);
    const caller=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}}});
    const {data:{user}}=await caller.auth.getUser();if(!user)return R({error:'جلسة غير صالحة'},401);
    const {data:me}=await caller.from('profiles').select('role,scope,active').eq('id',user.id).single();
    if(me?.role!=='supervisor'||me.scope!=='full'||!me.active)return R({error:'متاح للمشرف الكامل فقط'},403);
    const b=await req.json().catch(()=>({}));
    if(b.action==='get'){const has=(await admin.rpc('mail_has_secret',{p_name:'gmail_app_password'})).data;return R({ok:true,settings:{customer_enabled:s.customer_enabled,customer_after_days:s.customer_after_days,enabled:s.enabled,gmail_user:s.gmail_user,from_name:s.from_name,recipients:s.recipients,last_sent_at:s.last_sent_at,last_result:s.last_result},has_password:!!has});}
    if(b.action==='save'){
      const rec=(Array.isArray(b.recipients)?b.recipients:[]).map((x:string)=>String(x).trim().toLowerCase()).filter((x:string)=>/^\S+@\S+\.\S+$/.test(x));
      const gu=String(b.gmail_user||'').trim().toLowerCase();if(gu&&!/^\S+@\S+\.\S+$/.test(gu))return R({error:'إيميل Gmail غير صالح'},400);
      const {error}=await admin.from('mail_settings').update({customer_enabled:!!b.customer_enabled,customer_after_days:Math.min(365,Math.max(1,parseInt(b.customer_after_days)||30)),enabled:!!b.enabled,gmail_user:gu||null,from_name:String(b.from_name||'').trim()||'المحتسب - أوامر الشراء',recipients:rec}).eq('id',1);
      if(error)return R({error:'تعذر الحفظ'},500);
      if(typeof b.password==='string'&&b.password.trim()){await admin.rpc('mail_set_secret',{p_name:'gmail_app_password',p_val:b.password.replace(/\s+/g,'')});}
      return R({ok:true,recipients:rec});}
    if(b.action==='cust_list'){const l=await dueByCustomer(admin,s.customer_after_days||30);return R({ok:true,list:l.map(c=>({id:c.id,name:c.name,emails:c.emails,n:c.rows.length,total:c.rows.reduce((a,r)=>a+Number(r.amount||0),0)}))});}
    if(b.action==='cust_preview'||b.action==='cust_send'){
      const c=(await dueByCustomer(admin,s.customer_after_days||30)).find(x=>x.id===b.customer_id);if(!c)return R({error:'لا توجد مستحقات متأخرة لهذا العميل'},400);
      if(b.action==='cust_preview')return R({ok:true,to:c.emails,cc:s.recipients,html:buildCustomer(c,s.from_name||'المحتسب').html});
      if(!c.emails.length)return R({error:'لا يوجد إيميل مسجّل لهذا العميل'},400);
      try{const r=await runCustomers(admin,s,c.id);await admin.from('mail_settings').update({last_sent_at:new Date().toISOString(),last_result:'تذكير عميل: '+c.name}).eq('id',1);return R({ok:true,to:c.emails,cc:s.recipients,...r});}catch(e){return R({error:'تعذر الإرسال: '+(e as Error).message},500);}}
    const rows=await compute(admin);
    if(b.action==='preview')return R({ok:true,count:rows.length,html:build(rows).html});
    if(b.action==='test'||b.action==='send_now'){
      const to=b.action==='test'?[s.gmail_user]:(s.recipients||[]);
      if(!to.filter(Boolean).length)return R({error:'لا يوجد مستلمون'},400);
      try{await send(admin,s,to,rows);await admin.from('mail_settings').update({last_sent_at:new Date().toISOString(),last_result:(b.action==='test'?'تجريبي: ':'يدوي: ')+`أُرسل (${rows.length} متأخر)`}).eq('id',1);return R({ok:true,sent:true,count:rows.length,to});}
      catch(e){const m=(e as Error).message||'';await admin.from('mail_settings').update({last_result:'فشل: '+m}).eq('id',1);return R({error:'تعذر الإرسال: '+m},500);}}
    return R({error:'إجراء غير معروف'},400);
  }catch(e){return R({error:'تعذر تنفيذ الطلب'},500);}
});
