// @ts-nocheck — plain runtime code
// FamilySouq Quick Capture → FamilySouq Online sync gateway.
// The phone app never holds the service key: it sends x-fsqc-key (the owner's own secret, set as the FSQC_KEY function secret),
// and this function calls the existing bridge functions on its behalf.
// POST {op:"ping"}                                   → stores + categories (read only)
// POST {op:"check", ps, name, bc, sku, exclude}      → possible duplicates already on the platform (read only)
// POST {op:"upload", type, data(base64)}             → public product image URL; the same bytes are never stored twice
// POST {op:"sync", ps, actor, payload:{entity,cid,op_key,base,set}} → public.bridge_ps_sync (idempotent by op_key)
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

    return out({ ok: false, error: "op" }, 400);
  } catch (e) {
    await log("fsqc_sync", "exception", false, { e: String(e).slice(0, 300) });
    return out({ ok: false, error: "server", detail: String(e).slice(0, 200) }, 500);
  }
});
