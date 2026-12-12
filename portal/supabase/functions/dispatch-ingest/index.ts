// يستقبل التذاكر من المساعد الشخصي (الذي ينقل مهام CRM) ويُدرجها/يحدّثها بلا تكرار.
// الأسرار المطلوبة: DISPATCH_INGEST_TOKEN  (يُضبط في Supabase ← Edge Functions ← Secrets)
// الاستدعاء:  POST  /functions/v1/dispatch-ingest
//   Headers: x-ingest-token: <الرمز>   Content-Type: application/json
//   Body: {"tickets":[{"crm_ref":"14456","client_name":"مطعم زود","device":"ثلاجة • بابين",
//          "category":"تبريد","priority":"عاجلة","notes":"...","branch":"المدينة المنورة"}]}
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const CATS = ["تبريد", "معدات طبخ", "معدات مغاسل"];
const PRIOS = ["عاجلة", "مرتفعة", "عادية"];
const ALIAS: Record<string, string> = {
  refrigeration: "تبريد", cooling: "تبريد", cold: "تبريد", "تكييف": "تبريد",
  cooking: "معدات طبخ", "طبخ": "معدات طبخ", kitchen: "معدات طبخ",
  laundry: "معدات مغاسل", washing: "معدات مغاسل", "غسيل": "معدات مغاسل", "معدات غسيل": "معدات مغاسل", "مغاسل": "معدات مغاسل",
  urgent: "عاجلة", high: "مرتفعة", normal: "عادية",
};
const norm = (v: unknown, list: string[], dflt: string) => {
  const s = String(v ?? "").trim();
  return list.includes(s) ? s : (ALIAS[s.toLowerCase()] && list.includes(ALIAS[s.toLowerCase()]) ? ALIAS[s.toLowerCase()] : dflt);
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const token = Deno.env.get("DISPATCH_INGEST_TOKEN");
  if (!token || req.headers.get("x-ingest-token") !== token) return json({ error: "unauthorized" }, 401);

  let body: { tickets?: Record<string, unknown>[] };
  try { body = await req.json(); } catch { return json({ error: "invalid json" }, 400); }
  const list = Array.isArray(body.tickets) ? body.tickets.slice(0, 500) : [];
  if (!list.length) return json({ error: "no tickets" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const rows: Record<string, unknown>[] = [], rejected: string[] = [];
  for (const t of list) {
    const ref = String(t.crm_ref ?? "").trim(), name = String(t.client_name ?? "").trim();
    if (!ref || !name) { rejected.push(ref || "(بلا رقم)"); continue; }
    rows.push({
      crm_ref: ref, client_name: name.slice(0, 120), device: String(t.device ?? "").slice(0, 120),
      category: norm(t.category, CATS, "تبريد"), priority: norm(t.priority, PRIOS, "عادية"),
      notes: t.notes ? String(t.notes).slice(0, 2000) : null,
      branch: t.branch ? String(t.branch).slice(0, 60) : null, source: "crm",
    });
  }
  // الموجود مسبقاً: نحدّث بياناته الوصفية فقط ولا نمس الجدولة أو الحالة
  const { data: existing } = await sb.from("dispatch_tickets").select("crm_ref").in("crm_ref", rows.map((r) => r.crm_ref as string));
  const have = new Set((existing ?? []).map((e) => e.crm_ref));
  const fresh = rows.filter((r) => !have.has(r.crm_ref as string));
  const upd = rows.filter((r) => have.has(r.crm_ref as string));
  if (fresh.length) { const { error } = await sb.from("dispatch_tickets").insert(fresh); if (error) return json({ error: error.message }, 500); }
  for (const r of upd) {
    const { crm_ref, ...rest } = r;
    await sb.from("dispatch_tickets").update(rest).eq("crm_ref", crm_ref as string).in("status", ["new", "scheduled"]);
  }
  return json({ created: fresh.length, updated: upd.length, rejected });
});
