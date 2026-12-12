// منشور على مشروع Supabase الجديد باسم admin-users (verify_jwt = true). للمشرف فقط:
//  - action:'create'  → إنشاء حساب (بريد + كلمة مرور) مع الدور والأقسام
//  - action:'set_password' → تغيير كلمة مرور مستخدم من نفس الفرع
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
const H={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const R=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{...H,'Content-Type':'application/json'}});
Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response(null,{headers:H});
  if(req.method!=='POST')return R({error:'POST only'},405);
  try{
    const auth=req.headers.get('Authorization');if(!auth)return R({error:'تسجيل الدخول مطلوب'},401);
    const url=Deno.env.get('SUPABASE_URL')!;
    const caller=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}}});
    const {data:{user}}=await caller.auth.getUser();if(!user)return R({error:'جلسة غير صالحة'},401);
    const {data:me}=await caller.from('profiles').select('role,branch,active').eq('id',user.id).single();
    if(me?.role!=='supervisor'||!me.active)return R({error:'متاح للمشرف فقط'},403);
    const b=await req.json();
    const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    if(b.action==='set_password'){
      if(typeof b.password!=='string'||b.password.length<8)return R({error:'كلمة المرور 8 أحرف على الأقل'},400);
      const {data:t}=await admin.from('profiles').select('branch').eq('id',b.user_id).single();
      if(!t||t.branch!==me.branch)return R({error:'مستخدم غير تابع للفرع'},403);
      const {error}=await admin.auth.admin.updateUserById(b.user_id,{password:b.password});
      return error?R({error:error.message},400):R({ok:true});
    }
    if(b.action==='create'){
      const email=String(b.email||'').trim().toLowerCase(),name=String(b.full_name||'').trim();
      if(!/^\S+@\S+\.\S+$/.test(email)||!name||String(b.password||'').length<8)return R({error:'تأكد من الاسم والبريد وكلمة المرور (8 أحرف+)'},400);
      const role=['supervisor','technician','client'].includes(b.role)?b.role:'technician';
      const {data,error}=await admin.auth.admin.createUser({email,password:b.password,email_confirm:true,user_metadata:{full_name:name}});
      if(error||!data.user)return R({error:error?.message||'تعذر إنشاء الحساب'},400);
      const id=data.user.id;
      const {error:pe}=await admin.from('profiles').insert({id,full_name:name,phone:b.phone||null,role,branch:me.branch,specialty:b.specialty||null,client_id:b.client_id||null,active:true});
      if(pe){await admin.auth.admin.deleteUser(id);return R({error:'تعذر حفظ الملف الشخصي: '+pe.message},400);}
      const mods=Array.isArray(b.modules)?b.modules:[];
      if(mods.length)await admin.from('user_modules').insert(mods.map((m:string)=>({user_id:id,module_id:m})));
      return R({ok:true,id});
    }
    return R({error:'إجراء غير معروف'},400);
  }catch(e){return R({error:'تعذر تنفيذ الطلب'},500);}
});
