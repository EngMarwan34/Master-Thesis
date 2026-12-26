// منشور على مشروع Supabase الجديد باسم admin-users (verify_jwt = true). للمشرف فقط:
//  - action:'create'  → إنشاء حساب (بريد + كلمة مرور) مع الدور والأقسام
//  - set_password / list_emails / update_email / delete_user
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
    const {data:me}=await caller.from('profiles').select('role,branch,active,scope').eq('id',user.id).single();
    if(me?.role!=='supervisor'||me.scope!=='full'||!me.active)return R({error:'متاح للمشرف فقط'},403);
    const b=await req.json();
    const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const sameBranch=async(id:string)=>{const {data:t}=await admin.from('profiles').select('branch').eq('id',id).single();return !!t&&t.branch===me.branch;};
    if(b.action==='list_emails'){
      const out:Record<string,string>={};
      for(let page=1;page<=10;page++){const {data,error}=await admin.auth.admin.listUsers({page,perPage:200});if(error)return R({error:error.message},400);
        data.users.forEach(u=>{out[u.id]=u.email||''});if(data.users.length<200)break;}
      return R({ok:true,emails:out});
    }
    if(b.action==='update_email'){
      const email=String(b.email||'').trim().toLowerCase();
      if(!/^\S+@\S+\.\S+$/.test(email))return R({error:'بريد غير صالح'},400);
      if(!await sameBranch(b.user_id))return R({error:'مستخدم غير تابع للفرع'},403);
      const {error}=await admin.auth.admin.updateUserById(b.user_id,{email,email_confirm:true});
      return error?R({error:error.message},400):R({ok:true});
    }
    if(b.action==='impersonate'){
      // دخول المشرف الكامل كحساب عميل/فني للاطلاع على ما يراه: رابط لمرة واحدة، لا تغيير في كلمة مرور المستخدم
      if(b.user_id===user.id)return R({error:'هذا حسابك'},400);
      const {data:t}=await admin.from('profiles').select('role,branch,active').eq('id',b.user_id).single();
      if(!t||t.branch!==me.branch)return R({error:'مستخدم غير تابع للفرع'},403);
      if(!['client','technician'].includes(t.role))return R({error:'متاح لحسابات العملاء والفنيين فقط'},403);
      const {data:u}=await admin.auth.admin.getUserById(b.user_id);const email=u?.user?.email;
      if(!email)return R({error:'لا يوجد بريد لهذا الحساب'},400);
      const {data,error}=await admin.auth.admin.generateLink({type:'magiclink',email});
      const th=data?.properties?.hashed_token;
      if(error||!th)return R({error:error?.message||'تعذر إنشاء رابط الدخول'},400);
      await admin.from('admin_audit').insert({actor:user.id,target:b.user_id,action:'impersonate'});
      return R({ok:true,token_hash:th});
    }
    if(b.action==='delete_user'){
      if(b.user_id===user.id)return R({error:'لا يمكنك حذف حسابك'},400);
      if(!await sameBranch(b.user_id))return R({error:'مستخدم غير تابع للفرع'},403);
      const {error:pe}=await admin.from('profiles').delete().eq('id',b.user_id);
      if(pe)return R({error:'لا يمكن حذفه لارتباطه بزيارات أو تقارير سابقة. أوقف الحساب بدلاً من حذفه.'},409);
      await admin.auth.admin.deleteUser(b.user_id);
      return R({ok:true});
    }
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
      const role=['supervisor','technician','client'].includes(b.role)?b.role:'technician';const scope=role==='supervisor'&&b.scope==='limited'?'limited':'full';
      const {data,error}=await admin.auth.admin.createUser({email,password:b.password,email_confirm:true,user_metadata:{full_name:name}});
      if(error||!data.user)return R({error:error?.message||'تعذر إنشاء الحساب'},400);
      const id=data.user.id;
      const {error:pe}=await admin.from('profiles').insert({id,full_name:name,phone:b.phone||null,role,branch:me.branch,scope,specialties:(Array.isArray(b.specialties)?b.specialties:[]).filter((x:string)=>['تبريد','معدات طبخ','معدات مغاسل'].includes(x)),client_id:b.client_id||null,active:true});
      if(pe){await admin.auth.admin.deleteUser(id);return R({error:'تعذر حفظ الملف الشخصي: '+pe.message},400);}
      const mods=Array.isArray(b.modules)?b.modules:[];
      if(mods.length)await admin.from('user_modules').insert(mods.map((m:string)=>({user_id:id,module_id:m})));
      const cl=Array.isArray(b.clients)?b.clients:[];
      if(cl.length)await admin.from('user_clients').insert(cl.map((c:string)=>({user_id:id,client_id:c})));
      return R({ok:true,id});
    }
    return R({error:'إجراء غير معروف'},400);
  }catch(e){return R({error:'تعذر تنفيذ الطلب'},500);}
});
