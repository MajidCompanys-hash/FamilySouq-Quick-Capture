// @ts-nocheck — plain runtime code
// FamilySouq Quick Capture → FamilySouq Online sync gateway.
// The phone app never holds the service key: it sends x-fsqc-key (the owner's own secret, set as the FSQC_KEY function secret),
// and this function calls the existing bridge functions on its behalf.
// POST {op:"ping"}                                   → stores + categories (read only)
// POST {op:"check", ps, name, bc, sku, exclude}      → possible duplicates already on the platform (read only)
// POST {op:"upload", type, data(base64)}             → public product image URL; the same bytes are never stored twice
// POST {op:"sync", ps, actor, payload:{entity,cid,op_key,base,set}} → public.bridge_ps_sync (idempotent by op_key)
// POST {op:"status", ids:[product uuids]}            → draft / active / archived for each (read only)
// POST {op:"ai_ping"}                                → is the AI key set?
// POST {op:"ai_product", images:[{type,data}], cats, fields, hint} → suggestions only (the app applies nothing until the owner approves)
// POST {op:"ai_invoice", files:[{type,data}]}        → invoice header + lines read from photos or a PDF
// AI needs the project secret ANTHROPIC_API_KEY (shared with product-ai); optional AI_MODEL.
// تصميم وتطوير: م. ماجد الرميمي
import { createClient } from "jsr:@supabase/supabase-js@2";

const BASE = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const KEY = Deno.env.get("FSQC_KEY") || "";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-fsqc-key, authorization, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400" };
const out = (o: unknown, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { ...CORS, "Content-Type": "application/json" } });
const te = new TextEncoder();
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([a, b].map(async s => new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(s)))));
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
const hex = (u: Uint8Array) => [...u].map(b => b.toString(16).padStart(2, "0")).join("");
const MIME: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const clip = (s: unknown, n: number) => String(s ?? "").slice(0, n);

async function log(fn: string, ref: string, ok: boolean, detail: unknown) {
  try { await sb.from("bridge_log").insert({ fn, ref, ok, detail }); } catch (_) { /* logging must never break a sync */ }
}


const MODEL = Deno.env.get("AI_MODEL") || "claude-sonnet-5-5";
async function claude(content: any[], maxTokens = 1800) {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw Object.assign(new Error("no_key"), { code: "no_key" });
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, messages: [{ role: "user", content }] }),
  });
  if (!r.ok) throw Object.assign(new Error("ai_http_" + r.status), { code: r.status === 429 ? "ai_busy" : "ai", detail: (await r.text()).slice(0, 300) });
  const j = await r.json();
  const txt = (j.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("\n");
  const m = txt.match(/\{[\s\S]*\}/); if (!m) throw Object.assign(new Error("ai_json"), { code: "ai_json" });
  return JSON.parse(m[0]);
}
function part(f: any) {
  const data = String(f?.data || "").replace(/^data:[^,]+,/, "");
  if (data.length < 100 || data.length > 7_000_000) throw Object.assign(new Error("size"), { code: "image_size" });
  if (f.type === "application/pdf") return { type: "document", source: { type: "base64", media_type: "application/pdf", data } };
  return { type: "image", source: { type: "base64", media_type: /^image\/(png|webp|gif|jpeg)$/.test(f.type) ? f.type : "image/jpeg", data } };
}
const S_ = (v: unknown, n: number) => (v == null ? "" : String(v)).trim().slice(0, n);
const N_ = (v: unknown) => { const n = Number(String(v ?? "").replace(/[^0-9.\-]/g, "")); return isFinite(n) ? n : null; };
const STYLE = "Arabic copy in Modern Standard Arabic for an Omani family marketplace: warm, elegant, honest, no emojis, no prices, no claims you cannot see. Arabic name 2–6 words. English name: natural shop English, 2–6 words.";

async function aiProduct(b: any) {
  const imgs = (b.images || []).slice(0, 3).map(part);
  if (!imgs.length) throw Object.assign(new Error("image"), { code: "image" });
  const cats = (b.cats || []).slice(0, 40).map((c: any) => `${S_(c.slug, 40)}: ${S_(c.name, 60)}${c.subs?.length ? " — " + c.subs.slice(0, 20).map((x: any) => S_(x, 40)).join(" | ") : ""}`);
  const fields = (b.fields || []).slice(0, 60).map((f: any) => `${S_(f.k, 40)}: ${S_(f.l, 60)}`);
  const hint = b.hint || {};
  const prompt = `You help the owner of a small Omani online marketplace prepare a product from shop photos taken while buying stock (fabrics, clothes, perfumes, incense, cosmetics, home goods).
${hint.name ? `The owner typed this name while shopping: "${S_(hint.name, 120)}".` : ""}${hint.store ? ` It will be sold in the store "${S_(hint.store, 60)}".` : ""}
Look at every photo. Read any text on labels or packaging (brand, maker, origin, size/volume/weight, ingredients, production/expiry dates, batch number, model, barcode digits).
Categories (choose one slug, and a sub-category from its list or a short new Arabic one):
${cats.join("\n")}
Specification fields (fill only what you can actually see or read; use the field key):
${fields.join("\n")}
${STYLE}
Also judge the FIRST photo: is it sharp, well lit, the product fully in frame, background plain? Give the product's bounding box in the FIRST photo as fractions [x0,y0,x1,y1].
Reply with JSON only:
{"name_ar":"","name_en":"","short":"","desc_short":"one sentence","desc":"2-3 sentences","cat":"slug","sub":"","brand":"","maker":"","origin":"","model":"","barcode":"digits only if clearly readable","keywords":["3-8 Arabic search words"],"specs":{"field_key":"value"},"colors":["Arabic color names you see"],"package_text":"short transcript of the important label text","quality":{"ok":true,"issues":["blurry|dark|cropped|cluttered_background|glare|multiple_products"]},"bbox":[0,0,1,1],"bg_plain":true,"same_product_in_all_photos":true,"confidence":0.0,"notes":"what the owner should double-check, short Arabic"}`;
  const r = await claude([...imgs, { type: "text", text: prompt }]);
  const okF = new Set((b.fields || []).map((f: any) => String(f.k)));
  const specs: Record<string, string> = {}; for (const [k, v] of Object.entries(r.specs || {})) if (okF.has(k) && v != null && String(v).trim()) specs[k] = S_(Array.isArray(v) ? v.join("، ") : v, 120);
  const okC = new Set((b.cats || []).map((c: any) => String(c.slug)));
  const bb = Array.isArray(r.bbox) && r.bbox.length === 4 ? r.bbox.map((x: any) => Math.max(0, Math.min(1, Number(x) || 0))) : null;
  const issues = ["blurry", "dark", "cropped", "cluttered_background", "glare", "multiple_products"];
  return { ok: true, model: MODEL, s: {
    name_ar: S_(r.name_ar, 120), name_en: S_(r.name_en, 120), short: S_(r.short, 60), desc_short: S_(r.desc_short, 300), desc: S_(r.desc, 1200),
    cat: okC.has(r.cat) ? r.cat : "", sub: S_(r.sub, 60), brand: S_(r.brand, 80), maker: S_(r.maker, 80), origin: S_(r.origin, 60), model: S_(r.model, 60),
    barcode: /^\d{8,14}$/.test(String(r.barcode || "")) ? String(r.barcode) : "", keywords: (Array.isArray(r.keywords) ? r.keywords : []).map((x: any) => S_(x, 40)).filter(Boolean).slice(0, 10),
    specs, colors: (Array.isArray(r.colors) ? r.colors : []).map((x: any) => S_(x, 30)).filter(Boolean).slice(0, 8), package_text: S_(r.package_text, 600),
    quality: { ok: r.quality?.ok !== false, issues: (r.quality?.issues || []).filter((x: string) => issues.includes(x)) },
    bbox: bb && bb[2] > bb[0] && bb[3] > bb[1] ? bb : null, bg_plain: r.bg_plain !== false, same: r.same_product_in_all_photos !== false,
    confidence: Math.max(0, Math.min(1, Number(r.confidence) || 0)), notes: S_(r.notes, 300) } };
}

async function aiInvoice(b: any) {
  const files = (b.files || []).slice(0, 4).map(part);
  if (!files.length) throw Object.assign(new Error("file"), { code: "image" });
  const prompt = `Read this supplier purchase invoice or receipt from a shop in Oman (Arabic and/or English; currency usually OMR, prices may have 3 decimals; Arabic-Indic digits possible).
Extract exactly what is printed — do not guess missing numbers. Dates as YYYY-MM-DD.
Reply with JSON only:
{"supplier":"shop or company name","phone":"","ref":"invoice number","date":"","currency":"OMR","items":[{"name":"","qty":0,"unit":"","unit_price":0,"total":0,"sku":""}],"subtotal":null,"discount":null,"tax":null,"total":null,"paid":null,"payment":"cash|card|transfer|credit|","confidence":0.0,"notes":"anything unclear, short Arabic"}`;
  const r = await claude([...files, { type: "text", text: prompt }], 3000);
  return { ok: true, model: MODEL, s: {
    supplier: S_(r.supplier, 120), phone: S_(r.phone, 30), ref: S_(r.ref, 60), date: /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || "")) ? r.date : "", currency: S_(r.currency || "OMR", 6),
    items: (Array.isArray(r.items) ? r.items : []).slice(0, 120).map((x: any) => ({ name: S_(x.name, 160), qty: N_(x.qty), unit: S_(x.unit, 20), unit_price: N_(x.unit_price), total: N_(x.total), sku: S_(x.sku, 60) })).filter((x: any) => x.name),
    subtotal: N_(r.subtotal), discount: N_(r.discount), tax: N_(r.tax), total: N_(r.total), paid: N_(r.paid), payment: S_(r.payment, 20),
    confidence: Math.max(0, Math.min(1, Number(r.confidence) || 0)), notes: S_(r.notes, 300) } };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return out({ ok: false, error: "method" }, 405);
  if (KEY.length < 20) return out({ ok: false, error: "not_configured" }, 503);
  if (!(await same(req.headers.get("x-fsqc-key") || "", KEY))) { await new Promise(r => setTimeout(r, 600)); return out({ ok: false, error: "auth" }, 401); }
  let b: any; try { b = await req.json(); } catch { return out({ ok: false, error: "json" }, 400); }

  const { data: stores } = await sb.from("private_store_settings_all").select("ps_id,name,name_en").order("ps_id");
  const psList = (stores || []).map((s: any) => s.ps_id);
  const ps = psList.includes(Number(b.ps)) ? Number(b.ps) : 1;
  const actor = "التقاط سريع · " + clip(b.actor || "المدير", 40);

  try {
    if (b.op === "ping") {
      const { data: cats } = await sb.from("categories").select("slug,name_ar,parent_id").eq("is_active", true).order("sort");
      return out({ ok: true, stores, cats, now: new Date().toISOString() });
    }

    if (b.op === "check") {
      const seller = ps === 1 ? "__private__" : "__private__:" + ps;
      const { data, error } = await sb.rpc("bridge_product_check", { p: { seller, name: clip(b.name, 160), bc: clip(b.bc, 40), sku: clip(b.sku, 60), exclude: clip(b.exclude, 60) } });
      if (error) return out({ ok: false, error: "check", detail: error.message }, 500);
      return out(data);
    }

    if (b.op === "upload") {
      const type = String(b.type || "image/jpeg"); if (!MIME[type]) return out({ ok: false, error: "type" }, 400);
      let bytes: Uint8Array; try { bytes = Uint8Array.from(atob(String(b.data || "")), c => c.charCodeAt(0)); } catch { return out({ ok: false, error: "data" }, 400); }
      if (bytes.length < 100 || bytes.length > 8 * 1024 * 1024) return out({ ok: false, error: "size" }, 400);
      const h = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
      const path = "ps/fsqc-" + h.slice(0, 40) + "." + MIME[type];
      const { error } = await sb.storage.from("product-public").upload(path, bytes, { contentType: type, upsert: false, cacheControl: "31536000" });
      const existed = !!error && /exist|duplicate|409/i.test(error.message + (error.statusCode || ""));
      if (error && !existed) return out({ ok: false, error: "upload", detail: error.message }, 500);
      return out({ ok: true, url: `${BASE}/storage/v1/object/public/product-public/${path}`, hash: h, existed });
    }

    if (b.op === "sync") {
      const p = b.payload || {};
      if (!["product", "supplier"].includes(p.entity)) return out({ ok: false, error: "entity" }, 400);
      const call = { entity: p.entity, cid: p.cid, op_key: p.op_key, base: p.base || {}, set: p.set || {}, force: !!p.force, ps: String(ps), owner: true, actor };
      const { data, error } = await sb.rpc("bridge_ps_sync", { p: call });
      if (error) { await log("fsqc_sync", String(p.cid), false, { e: error.message, entity: p.entity }); return out({ ok: false, error: "rpc", detail: error.message }, 500); }
      await log("fsqc_sync", String(p.cid), !!data?.ok, { entity: p.entity, ps, sid: data?.sid, new: data?.new, dup: data?.dup || false, err: data?.error || null, conflicts: (data?.conflicts || []).length });
      return out(data);
    }

    if (b.op === "status") {
      // read-only: the current status of products this app sent (draft = waiting for approval in «إدارة أعمالي», active = published, archived = rejected)
      const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter((x: string) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 300);
      if (!ids.length) return out({ ok: true, l: [] });
      const { data, error } = await sb.from("products").select("id,status,updated_at").in("id", ids);
      if (error) return out({ ok: false, error: "status", detail: error.message }, 500);
      return out({ ok: true, l: data || [] });
    }
    if (b.op === "ai_ping") return out({ ok: true, ai: !!Deno.env.get("ANTHROPIC_API_KEY"), model: MODEL });
    if (b.op === "ai_product") { const r = await aiProduct(b); await log("fsqc_ai", "product", true, { conf: r.s.confidence }); return out(r); }
    if (b.op === "ai_invoice") { const r = await aiInvoice(b); await log("fsqc_ai", "invoice", true, { items: r.s.items.length }); return out(r); }

    return out({ ok: false, error: "op" }, 400);
  } catch (e) {
    if (e?.code && ["no_key", "ai", "ai_busy", "ai_json", "image", "image_size"].includes(e.code)) return out({ ok: false, error: e.code, detail: e.detail }, e.code === "no_key" ? 503 : e.code === "ai_busy" ? 429 : 400);
    await log("fsqc_sync", "exception", false, { e: String(e).slice(0, 300) });
    return out({ ok: false, error: "server", detail: String(e).slice(0, 200) }, 500);
  }
});
