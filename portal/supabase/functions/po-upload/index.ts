// po-upload (verify_jwt = false): رفع صورة أمر الشراء / الفاتورة بتوكن لمرة واحدة.
// التوكن يُنشأ من قاعدة البيانات: select po_create_upload('<po_id>','po'|'invoice')  — صالح 15 دقيقة ولأمر واحد فقط.
// الاستدعاء: POST /functions/v1/po-upload  رؤوس: x-upload-token, x-file-name (مُرمَّز URI), content-type — والجسم = بايتات الملف.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
const H={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'x-upload-token, x-file-name, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const R=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...H,'Content-Type':'application/json'}});
const OK:Record<string,string>={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',heic:'image/heic'};
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers:H});
  if(req.method!=='POST')return R({error:'POST only'},405);
  try{
    const token=req.headers.get('x-upload-token')||'';
    if(!/^[a-f0-9]{64}$/.test(token))return R({error:'توكن غير صالح'},401);
    const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:t}=await admin.from('po_upload_tokens').select('*').eq('token',token).maybeSingle();
    if(!t||new Date(t.expires_at)<new Date())return R({error:'التوكن منتهي أو مستخدم'},401);
    const name=decodeURIComponent(req.headers.get('x-file-name')||'file');
    const ext=((name.match(/\.([A-Za-z0-9]+)$/)||[])[1]||'').toLowerCase();
    if(!OK[ext])return R({error:'نوع الملف غير مدعوم (pdf/png/jpg/webp/heic)'},400);
    const buf=new Uint8Array(await req.arrayBuffer());
    if(!buf.length)return R({error:'ملف فارغ'},400);
    if(buf.length>26214400)return R({error:'الملف أكبر من 25 ميغابايت'},413);
    // استهلاك التوكن أولاً (مرة واحدة)
    const {data:used}=await admin.from('po_upload_tokens').delete().eq('token',token).select('token');
    if(!used?.length)return R({error:'التوكن مستخدم'},401);
    const {data:po}=await admin.from('purchase_orders').select('id,po_file_path,invoice_file_path').eq('id',t.po_id).single();
    if(!po)return R({error:'أمر الشراء غير موجود'},404);
    const old=t.kind==='po'?po.po_file_path:po.invoice_file_path;
    const path=`${po.id}/${t.kind}-${Date.now()}.${ext}`;
    const {error:ue}=await admin.storage.from('po-files').upload(path,buf,{contentType:OK[ext]});
    if(ue)return R({error:'تعذر الرفع: '+ue.message},500);
    const upd:Record<string,string>=t.kind==='po'?{po_file_path:path,po_file_name:name}:{invoice_file_path:path,invoice_file_name:name};
    const {error:de}=await admin.from('purchase_orders').update(upd).eq('id',po.id);
    if(de){await admin.storage.from('po-files').remove([path]);return R({error:'تعذر الحفظ'},500);}
    if(old)await admin.storage.from('po-files').remove([old]);
    return R({ok:true,path,kind:t.kind,size:buf.length});
  }catch(e){return R({error:'تعذر تنفيذ الطلب'},500);}
});
