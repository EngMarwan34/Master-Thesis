// receipt-view (verify_jwt = false): يعرض إيصال استلام الجهاز لصاحبه عبر رابط خاص برمز طويل.
// POST { id, t }  ->  JSON بالإيصال وروابط مؤقتة للصور. لا يُرجع رمز التسليم ولا التوكن.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
const H={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type, apikey, authorization','Access-Control-Allow-Methods':'POST, OPTIONS'};
const R=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...H,'Content-Type':'application/json','Cache-Control':'no-store'}});
const eq=(a:string,b:string)=>{if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0};
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers:H});
  if(req.method!=='POST')return R({error:'POST only'},405);
  try{
    const {id,t}=await req.json();
    if(!/^[0-9a-f-]{36}$/.test(String(id))||!/^[a-f0-9]{40}$/.test(String(t)))return R({error:'رابط غير صالح'},404);
    const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:row}=await admin.from('form_docs').select('doc_no,data,created_by_name').eq('id',id).eq('form_type','receipt').maybeSingle();
    if(!row||!row.data||!eq(String(row.data.token||''),String(t)))return R({error:'الرابط غير صالح أو منتهٍ'},404);
    const d=row.data as Record<string,any>;
    const paths:string[]=[];
    (d.devs||[]).forEach((v:any)=>(v.photos||[]).forEach((p:any)=>paths.push(p.p)));
    ((d.delivery&&d.delivery.photos)||[]).forEach((p:any)=>paths.push(p.p));
    const urls:Record<string,string>={};
    if(paths.length){const {data:s}=await admin.storage.from('receipt-photos').createSignedUrls(paths,3600);(s||[]).forEach((x:any)=>{if(x.path&&x.signedUrl)urls[x.path]=x.signedUrl});}
    const {code,token,...pub}=d;
    return R({no:row.doc_no,by:row.created_by_name,data:pub,urls});
  }catch(e){return R({error:'تعذر تنفيذ الطلب'},500);}
});
