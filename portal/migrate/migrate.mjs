// ترحيل بيانات نظام الصيانة الوقائية من مشروع Supabase القديم إلى الجديد.
//   OLD_URL=... OLD_SERVICE_KEY=... NEW_URL=... NEW_SERVICE_KEY=... node migrate.mjs [--dry-run]
// المتطلبات: Node 18+ و npm i @supabase/supabase-js ، وأن تكون سكربتات SQL قد شُغّلت على المشروع الجديد.
// مفاتيح service_role سرّية: شغّل السكربت على جهازك ولا ترسلها في أي محادثة.
// الآمن للتكرار: يستخدم upsert بالمعرّفات نفسها.
// ⚠ المشروع القديم للقراءة فقط: السكربت لا يكتب فيه ولا يحذف منه أي شيء إطلاقاً (كل الكتابة على الجديد).
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const need = ["OLD_URL", "OLD_SERVICE_KEY", "NEW_URL", "NEW_SERVICE_KEY"];
for (const k of need) if (!process.env[k]) { console.error("ينقص المتغير " + k); process.exit(1); }
const dry = process.argv.includes("--dry-run");
const opt = { auth: { persistSession: false, autoRefreshToken: false } };
const oldDb = createClient(process.env.OLD_URL, process.env.OLD_SERVICE_KEY, opt);
const newDb = createClient(process.env.NEW_URL, process.env.NEW_SERVICE_KEY, opt);
const OLD_HOST = new URL(process.env.OLD_URL).host, NEW_HOST = new URL(process.env.NEW_URL).host;
const BUCKET = "visit-photos";

// ترتيب يراعي المفاتيح الأجنبية؛ ما يفشل يُعاد في جولة لاحقة
const TABLES = ["clients", "profiles", "locations", "assets", "contracts", "scheduled_visits",
  "scheduled_visit_technicians", "visits", "visit_technicians", "visit_items", "photos",
  "fault_resolutions", "inspection_checklists", "visit_comments", "schedule_changes",
  "visit_start_resets", "branch_settings", "user_preferences"];

const fix = (v) => typeof v === "string" ? v.replaceAll(OLD_HOST, NEW_HOST)
  : Array.isArray(v) ? v.map(fix)
  : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)])) : v;

async function users() {
  let page = 1, n = 0;
  for (;;) {
    const { data, error } = await oldDb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    for (const u of data.users) {
      n++; if (dry) continue;
      const { error: e } = await newDb.auth.admin.createUser({
        id: u.id, email: u.email, email_confirm: true, phone: u.phone || undefined,
        password: randomBytes(18).toString("base64url"),   // كلمات المرور لا تُصدَّر؛ سيستعيدها المستخدم برابط «نسيت كلمة المرور»
        user_metadata: u.user_metadata, app_metadata: u.app_metadata });
      if (e && !/already|exists|registered/i.test(e.message)) console.warn("مستخدم", u.email, e.message);
    }
    if (data.users.length < 200) break; page++;
  }
  console.log(`المستخدمون: ${n}`);
}

async function copyTable(t) {
  let from = 0, total = 0;
  for (;;) {
    const { data, error } = await oldDb.from(t).select("*").range(from, from + 499);
    if (error) throw new Error(`${t}: قراءة — ${error.message}`);
    if (!data.length) break;
    if (!dry) { const { error: e } = await newDb.from(t).upsert(fix(data)); if (e) throw new Error(`${t}: ${e.message}`); }
    total += data.length; if (data.length < 500) break; from += 500;
  }
  console.log(`${t}: ${total}`);
}

async function photos() {
  let n = 0;
  const walk = async (prefix) => {
    for (let off = 0; ; off += 100) {
      const { data, error } = await oldDb.storage.from(BUCKET).list(prefix, { limit: 100, offset: off });
      if (error) throw error; if (!data.length) break;
      for (const f of data) {
        const p = prefix ? `${prefix}/${f.name}` : f.name;
        if (!f.id) { await walk(p); continue; }          // مجلد
        n++; if (dry) continue;
        const { data: blob, error: de } = await oldDb.storage.from(BUCKET).download(p);
        if (de) { console.warn("تنزيل", p, de.message); continue; }
        const { error: ue } = await newDb.storage.from(BUCKET).upload(p, blob, { upsert: true, contentType: f.metadata?.mimetype });
        if (ue) console.warn("رفع", p, ue.message);
      }
      if (data.length < 100) break;
    }
  };
  await walk(""); console.log(`ملفات الصور: ${n}`);
}

console.log(dry ? "— تجربة بلا كتابة —" : "— ترحيل فعلي —");
await users();
let pending = [...TABLES];
for (let pass = 1; pending.length && pass <= 4; pass++) {
  const failed = [];
  for (const t of pending) { try { await copyTable(t); } catch (e) { console.warn("تأجيل " + e.message); failed.push(t); } }
  pending = failed;
}
if (pending.length) console.error("لم تكتمل الجداول: " + pending.join(", "));
await photos();
console.log(`
بعد الانتهاء شغّل في SQL Editor للمشروع الجديد (يضبط عدّاد أرقام التقارير):
  select setval('report_seq', coalesce((select max(substring(report_no from '[0-9]+$')::int) from visits where report_no is not null),0)+1, false);
وأرسل لكل مستخدم رابط «نسيت كلمة المرور» لتعيين كلمة مرور جديدة.`);
