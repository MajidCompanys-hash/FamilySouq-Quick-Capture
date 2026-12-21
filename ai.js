/* FamilySouq Quick Capture — AI assistant (phase 3).
   Everything the AI suggests is kept apart in p.ai and applied only after the owner ticks and approves it.
   Originals are never replaced: background removal and enhancement create separate images. */
'use strict';
S.ai = { auto: false, bg: '#ffffff', ...(S.ai || {}) };
const AI = { busy: false, ping: null };

async function aiCall(op, body) {
  if (!S.platform.key) throw new Error('أدخل مفتاح المزامنة من الإعدادات ← الربط مع السوق العائلي');
  if (!navigator.onLine) throw new Error('الذكاء الاصطناعي يحتاج اتصالاً بالإنترنت');
  let r; try { r = await api(op, body) } catch (e) { throw new Error(e.message === 'auth' ? 'مفتاح المزامنة غير صحيح' : e.message === 'not_configured' ? 'لم يُضبط FSQC_KEY في Supabase' : 'تعذّر الوصول للمنصة') }
  if (!r.ok) throw new Error({ no_key: 'لم يُضف مفتاح Anthropic (ANTHROPIC_API_KEY) في Supabase بعد', ai_busy: 'الخدمة مشغولة — حاول بعد دقيقة', ai_json: 'لم يفهم الرد — حاول مرة أخرى', image_size: 'الملف كبير جداً', image: 'لا توجد صورة' }[r.error] || ('خطأ: ' + (r.error || '')));
  return r;
}
async function mediaPart(id, max = 1280) {
  const m = await dbGet('media', id); if (!m?.blob) return null;
  if (m.type === 'application/pdf') { if (m.blob.size > 5e6) return null; return { type: 'application/pdf', data: await blobB64(m.blob) } }
  const img = await loadImg(URL.createObjectURL(m.blob)); const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { type: 'image/jpeg', data: await blobB64(await canvasBlob(c, 'image/jpeg', .85)) };
}
const aiFields = () => { const m = new Map(); S.types.forEach(t => t.fields.forEach(f => { if (!m.has(f.k)) m.set(f.k, { k: f.k, l: f.l }) })); return [...m.values()] };
const fieldLabel = k => aiFields().find(f => f.k === k)?.l || k;

/* ===== product recognition ===== */
async function aiPrepare(p, quiet) {
  const photos = [p.media.find(m => m.id === p.mainMedia && m.kind === 'photo'), ...p.media.filter(m => m.kind === 'photo')].filter((m, i, a) => m && a.indexOf(m) === i).slice(0, 3);
  if (!photos.length) throw new Error('أضف صورة للمنتج أولاً');
  const images = (await Promise.all(photos.map(m => mediaPart(m.id)))).filter(Boolean);
  const r = await aiCall('ai_product', { images, cats: S.cats.map(c => ({ slug: c.slug, name: c.name, subs: c.subs })), fields: aiFields(), hint: { name: p.name, store: p.store } });
  p.ai = { at: Date.now(), model: r.model, s: r.s, src: photos.map(m => m.id), pending: true };
  await saveProduct(p, 'اقتراحات الذكاء الاصطناعي'); if (!quiet) UI.toast('وصلت الاقتراحات — راجعها واعتمد ما يناسبك');
  return p;
}
ACT.aiProd = async a => {
  if (AI.busy) return; AI.busy = true; a.disabled = true; a.textContent = 'جارٍ التحليل…';
  try { await aiPrepare(E); EDOPEN.add('ai'); renderEd(); $('.aip', EDS)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  catch (e) { UI.toast(e.message, 4500); a.disabled = false; a.textContent = '✨ تجهيز بالذكاء الاصطناعي' }
  AI.busy = false;
};
const QI = { blurry: 'الصورة غير واضحة', dark: 'الإضاءة ضعيفة', cropped: 'المنتج مقصوص من الإطار', cluttered_background: 'الخلفية مزدحمة', glare: 'انعكاس ضوء', multiple_products: 'أكثر من منتج في الصورة' };
function aiRows(p) {
  const s = p.ai.s, rows = [];
  const add = (key, label, cur, sug, show) => { if (sug === '' || sug == null || (Array.isArray(sug) && !sug.length)) return; const sv = Array.isArray(sug) ? sug.join('، ') : String(sug); if (String(cur ?? '') === sv) return; rows.push({ key, label, cur: String(cur ?? ''), sug: sv, show: show || sv, on: !cur || ['name_en', 'desc', 'desc_short'].includes(key) }) };
  add('name', 'الاسم بالعربية', p.name, s.name_ar); add('name_en', 'الاسم بالإنجليزية', p.name_en, s.name_en); add('short', 'الاسم المختصر', p.short, s.short);
  add('desc_short', 'الوصف المختصر', p.desc_short, s.desc_short); add('desc', 'الوصف التفصيلي', p.desc, s.desc);
  add('cat', 'التصنيف الرئيسي', p.cat, s.cat, catName(s.cat)); add('sub', 'التصنيف الفرعي', p.sub, s.sub);
  add('brand', 'العلامة التجارية', p.brand, s.brand); add('maker', 'الشركة المصنعة', p.maker, s.maker); add('origin', 'بلد المنشأ', p.origin, s.origin); add('model', 'رقم الموديل', p.model, s.model);
  add('bc', 'الباركود', p.bc, s.barcode); add('keywords', 'الكلمات المفتاحية', p.keywords, s.keywords);
  if (s.colors?.length && !p.variants.length) add('sp:color', 'اللون', p.specs?.color, s.colors);
  for (const [k, v] of Object.entries(s.specs || {})) if (!(k === 'color' && s.colors?.length)) add('sp:' + k, fieldLabel(k), p.specs?.[k], v);
  return rows;
}
function aiPanel(p) {
  if (!p.ai?.pending) return '';
  const s = p.ai.s, rows = aiRows(p);
  return `<div class="aip"><div class="row sb"><b>✨ اقتراحات الذكاء الاصطناعي</b><span class="pill" style="--c:#7c3aed">ثقة ${Math.round((s.confidence || 0) * 100)}%</span></div>
  <p class="hint">لن يُعتمد شيء قبل موافقتك. حدّد ما تريد ثم اضغط «اعتماد المحدد».</p>
  ${!s.quality?.ok || s.quality?.issues?.length ? `<p class="alert soft">ملاحظات على الصورة: ${(s.quality.issues || []).map(x => QI[x] || x).join('، ') || 'تحتاج تحسين'}${!s.same ? ' · الصور قد لا تكون لنفس المنتج' : ''}</p>` : ''}
  ${rows.map((r, i) => `<label class="air"><input type="checkbox" name="ai_${i}" data-ai="${i}" ${r.on ? 'checked' : ''}><div><small>${esc(r.label)}${r.cur ? ' · الحالي: ' + esc(r.cur.slice(0, 60)) : ''}</small><span>${esc(r.show)}</span></div></label>`).join('') || '<p class="mut">لا توجد اقتراحات جديدة تختلف عن بياناتك.</p>'}
  ${s.package_text ? `<details class="more"><summary>النص المقروء من العبوة</summary><p class="mut">${esc(s.package_text)}</p></details>` : ''}
  ${s.notes ? `<p class="mut">تحقق من: ${esc(s.notes)}</p>` : ''}
  <div class="row wrap"><button class="btn pri sm" data-act="aiApply">اعتماد المحدد</button><button class="btn sm" data-act="aiDismiss">تجاهل الاقتراحات</button>${s.bbox && p.mainMedia ? `<button class="btn sm" data-act="aiBgMain">إزالة خلفية الصورة الرئيسية</button>` : ''}</div></div>`;
}
ACT.aiApply = async () => {
  const rows = aiRows(E), on = new Set($$('[data-ai]', EDS).filter(x => x.checked).map(x => +x.dataset.ai)); let n = 0;
  rows.forEach((r, i) => { if (!on.has(i)) return; n++; if (r.key.startsWith('sp:')) { E.specs = E.specs || {}; E.specs[r.key.slice(3)] = r.sug } else E[r.key] = r.key === 'cat' ? E.ai.s.cat : r.sug });
  E.ai.pending = false; E.ai.applied = Date.now(); E.quick = false; await saveProduct(E, 'اعتماد اقتراحات الذكاء الاصطناعي'); renderEd(); UI.toast(`تم اعتماد ${n} حقل ✓`);
};
ACT.aiDismiss = async () => { E.ai.pending = false; E.ai.dismissed = Date.now(); await saveProduct(E); renderEd() };

/* ===== background removal (local, on the phone) =====
   Uses the product box found by the AI when available, then removes the plain background connected to the edges. */
async function removeBg(blob, bbox, bg = '#ffffff') {
  const img = await loadImg(URL.createObjectURL(blob)); const W = img.naturalWidth, H = img.naturalHeight;
  let x0 = 0, y0 = 0, x1 = W, y1 = H;
  if (bbox) { const px = (bbox[2] - bbox[0]) * W * .07, py = (bbox[3] - bbox[1]) * H * .07; x0 = Math.max(0, bbox[0] * W - px); y0 = Math.max(0, bbox[1] * H - py); x1 = Math.min(W, bbox[2] * W + px); y1 = Math.min(H, bbox[3] * H + py) }
  const k = Math.min(1, 1400 / Math.max(x1 - x0, y1 - y0)), w = Math.max(8, Math.round((x1 - x0) * k)), h = Math.max(8, Math.round((y1 - y0) * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, x0, y0, x1 - x0, y1 - y0, 0, 0, w, h);
  const id = cx.getImageData(0, 0, w, h), a = id.data, n = w * h;
  // border colour statistics
  let sr = 0, sg = 0, sb = 0, cnt = 0; const border = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x); for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  for (const i of border) { sr += a[i * 4]; sg += a[i * 4 + 1]; sb += a[i * 4 + 2]; cnt++ }
  const mr = sr / cnt, mg = sg / cnt, mb = sb / cnt; let v = 0; for (const i of border) v += (a[i * 4] - mr) ** 2 + (a[i * 4 + 1] - mg) ** 2 + (a[i * 4 + 2] - mb) ** 2;
  const std = Math.sqrt(v / cnt / 3), T = Math.min(62, Math.max(22, 20 + std * 2.2)), T2 = T * T;
  const d2 = i => (a[i * 4] - mr) ** 2 + (a[i * 4 + 1] - mg) ** 2 + (a[i * 4 + 2] - mb) ** 2;
  const nd2 = (i, j) => (a[i * 4] - a[j * 4]) ** 2 + (a[i * 4 + 1] - a[j * 4 + 1]) ** 2 + (a[i * 4 + 2] - a[j * 4 + 2]) ** 2;
  const mask = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
  for (const i of border) if (!mask[i] && d2(i) < T2 * 1.6) { mask[i] = 1; q[qt++] = i }
  while (qh < qt) { const i = q[qh++], x = i % w, y = (i / w) | 0; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !mask[j] && d2(j) < T2 * 1.6 && nd2(i, j) < T2 * .35) { mask[j] = 1; q[qt++] = j } }
  const frac = qt / n;
  // soft edge: alpha from a 5×5 box average of the mask
  const al = new Float32Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, c2 = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) { s += mask[yy * w + xx]; c2++ } } al[y * w + x] = 1 - s / c2 }
  const [br, bgc, bb] = [1, 3, 5].map(o => parseInt(bg.slice(o, o + 2), 16));
  for (let i = 0; i < n; i++) { const t = mask[i] ? Math.min(al[i], .15) : al[i]; a[i * 4] = a[i * 4] * t + br * (1 - t); a[i * 4 + 1] = a[i * 4 + 1] * t + bgc * (1 - t); a[i * 4 + 2] = a[i * 4 + 2] * t + bb * (1 - t) }
  cx.putImageData(id, 0, 0);
  const out = await canvasBlob(c, 'image/jpeg', .92);
  return { blob: await enhanceBlob(out, bg), warn: frac < .06 ? 'لم تُكتشف خلفية سادة واضحة — تم القص والتحسين فقط' : std > 38 ? 'الخلفية غير متجانسة — راجع النتيجة' : '' };
}
async function bgFor(mediaId, color) {
  const m = await dbGet('media', mediaId); const bbox = E.ai?.s?.bbox && E.ai.src?.[0] === mediaId ? E.ai.s.bbox : null;
  UI.toast('جارٍ إزالة الخلفية…', 10000);
  const r = await removeBg(m.blob, bbox, color);
  const meta = await saveMedia(new File([r.blob], 'bg.jpg', { type: 'image/jpeg' }), 'enh', { parent: mediaId, bg: color, nobg: true });
  if (meta) { E.media.push(meta); if (!E.mainMedia || E.mainMedia === mediaId) E.mainMedia = meta.id; await saveProduct(E, 'إزالة خلفية'); EDOPEN.add('media'); renderEd(); UI.toast(r.warn || 'تمت إزالة الخلفية ✓ — الأصلية محفوظة كما هي', 4000) }
}
ACT.aiBgMain = () => bgFor(E.ai.src?.[0] || E.mainMedia, S.ai.bg);
ACT.mEnh = async a => {
  const v = await UI.dialog('تجهيز الصورة للسوق', '<p class="mut">تُحفظ نسخة منفصلة وتبقى الأصلية كما هي.</p><label class="f">لون الخلفية</label><select name="bg"><option value="#ffffff">أبيض</option><option value="#eeeeee">رمادي فاتح</option><option value="#f3ebdd">بيج</option></select>',
    [{ label: 'إزالة الخلفية + تحسين', v: x => ({ m: 'bg', bg: x.bg }), cls: 'pri' }, { label: 'تحسين الإضاءة فقط', v: x => ({ m: 'enh', bg: x.bg }) }, { label: 'إلغاء', v: null }]);
  if (!v) return; S.ai.bg = v.bg; saveS();
  if (v.m === 'bg') return bgFor(a.dataset.mid, v.bg);
  UI.toast('جارٍ التحسين…', 8000); const m = await dbGet('media', a.dataset.mid); const blob = await enhanceBlob(m.blob, v.bg);
  const meta = await saveMedia(new File([blob], 'enh.jpg', { type: 'image/jpeg' }), 'enh', { parent: m.id, bg: v.bg });
  if (meta) { E.media.push(meta); if (!E.mainMedia || E.mainMedia === m.id) E.mainMedia = meta.id; await saveProduct(E, 'تحسين صورة'); EDOPEN.add('media'); renderEd(); UI.toast('تم إنشاء صورة محسّنة ✓') }
};

/* ===== image similarity (works offline): 64-bit difference hash of each photo ===== */
async function dhash(thumb) {
  if (!thumb) return ''; const img = await loadImg(thumb); const c = document.createElement('canvas'); c.width = 9; c.height = 8; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 9, 8);
  const d = x.getImageData(0, 0, 9, 8).data, g = i => d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114; let bits = '';
  for (let y = 0; y < 8; y++) for (let xx = 0; xx < 8; xx++) bits += g(y * 9 + xx) > g(y * 9 + xx + 1) ? '1' : '0'; return bits;
}
const ham = (a, b) => { let d = 0; for (let i = 0; i < 64; i++) if (a[i] !== b[i]) d++; return d };
async function ensureHash(m) { if (m && !m.dh && m.thumb) m.dh = await dhash(m.thumb); return m?.dh || '' }
async function mainHash(p) { const m = p.media.find(x => x.id === p.mainMedia && x.kind === 'photo') || p.media.find(x => x.kind === 'photo'); const had = m?.dh; const h = await ensureHash(m); if (m && !had && h) dbPut('products', p); return h }
async function imageDups(media, exceptId) {
  const hs = (await Promise.all(media.filter(m => m.kind === 'photo').slice(0, 3).map(ensureHash))).filter(Boolean); if (!hs.length) return [];
  const out = [];
  for (const p of DB.products.values()) { if (p.id === exceptId || p.archived) continue; const h = await mainHash(p); if (h && hs.some(x => ham(x, h) <= 6)) out.push({ p, why: 'صورة مشابهة' }); if (out.length >= 3) break }
  return out;
}
async function mergeSuggestions() {
  const P = [...DB.products.values()].filter(p => !p.archived), H = []; for (const p of P) H.push([p, await mainHash(p)]);
  const pairs = [], seen = new Set();
  for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) {
    const [a, ha] = H[i], [b, hb] = H[j]; let why = '';
    if (ha && hb && ham(ha, hb) <= 6) why = 'صور متشابهة جداً'; else if (a.bc && a.bc === b.bc) why = 'نفس الباركود'; else if (a.name && normName(a.name) === normName(b.name)) why = 'نفس الاسم';
    const key = [a.id, b.id].sort().join(); if (why && !seen.has(key) && !(S.ai.ignorePairs || []).includes(key)) { seen.add(key); pairs.push({ a, b, why, key }) }
    if (pairs.length >= 30) return pairs;
  }
  return pairs;
}
async function mergeProducts(keep, other) {
  const ids = new Set(keep.media.map(m => m.id)); keep.media.push(...other.media.filter(m => !ids.has(m.id)));
  keep.purchases.push(...other.purchases); keep.variants.push(...other.variants); keep.voice = [...(keep.voice || []), ...(other.voice || [])];
  for (const k of ['name_en', 'short', 'desc_short', 'desc', 'cat', 'sub', 'brand', 'maker', 'origin', 'bc', 'model', 'sku_sup', 'keywords', 'tags', 'store', 'sell', 'notes']) if (!keep[k] && other[k]) keep[k] = other[k];
  keep.specs = { ...(other.specs || {}), ...(keep.specs || {}) }; if (keep.sync?.sid) keep.sync.qtyDirty = true;
  other.media = []; other.purchases = []; other.variants = []; other.voice = []; other.archived = true; other.mergedInto = keep.id;
  await saveProduct(keep, 'دمج منتج #' + serial(other)); await saveProduct(other, 'دُمج في #' + serial(keep));
}

/* ===== invoices ===== */
function simScore(a, b) { const A = new Set(normName(a).split(' ').filter(w => w.length > 1)), B = new Set(normName(b).split(' ').filter(w => w.length > 1)); if (!A.size || !B.size) return 0; let n = 0; A.forEach(w => { if (B.has(w)) n++ }); const s = n / Math.min(A.size, B.size); return normName(a).includes(normName(b)) || normName(b).includes(normName(a)) ? Math.max(s, .8) : s }
ACT.aiInv = async a => {
  const inv = DB.invoices.get(a.dataset.id); const files = (inv.media || []).filter(m => !m.receipt).slice(0, 4); if (!files.length) { UI.toast('صوّر الفاتورة أو ارفعها أولاً'); return }
  if (AI.busy) return; AI.busy = true; UI.toast('جارٍ قراءة الفاتورة…', 30000);
  try {
    const parts = (await Promise.all(files.map(m => mediaPart(m.id, 1800)))).filter(Boolean);
    const r = await aiCall('ai_invoice', { files: parts }); inv.ai = { at: Date.now(), s: r.s }; await saveInvoice(inv); AI.busy = false; $('#toast').hidden = true; invReview(inv);
  } catch (e) { AI.busy = false; UI.toast(e.message, 4500) }
};
function invCandidates(inv) {
  const L = []; for (const p of DB.products.values()) if (!p.archived) p.purchases.forEach((l, k) => { if (l.invoiceId === inv.id || (inv.sessionId && l.sessionId === inv.sessionId) || (inv.supplierId && l.supplierId === inv.supplierId && Math.abs(parseDay(l.date) - parseDay(inv.date || dkey(Date.now()))) < 7 * 864e5)) L.push({ p, l, k }) });
  return L;
}
function invReview(inv) {
  const s = inv.ai.s, C = invCandidates(inv), used = new Set();
  const supMatch = [...DB.suppliers.values()].map(x => ({ x, sc: simScore(x.shop_name, s.supplier) })).sort((a, b) => b.sc - a.sc)[0];
  const items = s.items.map(it => { const best = C.map((c, ci) => ({ ci, sc: simScore(c.p.name, it.name) + (num(c.l.unit_cost) && it.unit_price && Math.abs(num(c.l.unit_cost) - it.unit_price) < .001 ? .3 : 0) })).filter(x => !used.has(x.ci)).sort((a, b) => b.sc - a.sc)[0]; const pick = best && best.sc >= .5 ? 'l' + best.ci : 'new'; if (pick !== 'new') used.add(best.ci); return { it, pick } });
  const sumItems = sum(s.items, x => num(x.total) || num(x.qty) * num(x.unit_price));
  const sh = UI.sheet(`<div class="edh"><button class="ib" data-act="close">✕</button><div class="edt"><small>اقتراحات الذكاء الاصطناعي · ثقة ${Math.round((s.confidence || 0) * 100)}%</small><b>مراجعة الفاتورة</b></div></div><div class="sb2">
    <p class="hint">راجع القيم وعدّلها قبل الاعتماد. لن يتغير شيء قبل الضغط على «اعتماد».</p>
    <div class="fgrid">
      <div class="fi"><label class="f">رقم الفاتورة</label><input id="ai_ref" value="${esc(s.ref || inv.ref)}" dir="ltr"></div>
      <div class="fi"><label class="f">التاريخ</label><input id="ai_date" type="date" value="${esc(s.date || inv.date)}"></div>
      <div class="fi"><label class="f">الإجمالي</label><input id="ai_total" inputmode="decimal" value="${esc(s.total ?? inv.total)}"></div>
      <div class="fi"><label class="f">المدفوع</label><input id="ai_paid" inputmode="decimal" value="${esc(s.paid ?? inv.paid)}"></div>
      <div class="fi"><label class="f">المحل / المورد${s.supplier ? ' (مقروء: ' + esc(s.supplier) + ')' : ''}</label><select id="ai_sup">${opt('', '— بدون تغيير —', '')}${s.supplier && !(supMatch && supMatch.sc >= .6) ? opt('__new', '+ إضافة محل جديد: ' + s.supplier, '__new') : ''}${[...DB.suppliers.values()].map(x => opt(x.id, x.shop_name, supMatch && supMatch.sc >= .6 ? supMatch.x.id : (inv.supplierId || ''))).join('')}</select></div>
    </div>
    ${s.total != null && Math.abs(num(s.total) - sumItems) > .01 ? `<p class="alert soft">مجموع البنود المقروءة ${money(sumItems)} يختلف عن إجمالي الفاتورة ${money(num(s.total))}${num(s.discount) ? ' (خصم ' + money(num(s.discount)) + ')' : ''}${num(s.tax) ? ' (ضريبة ' + money(num(s.tax)) + ')' : ''}</p>` : ''}
    <h3 class="h3">البنود (${s.items.length})</h3>
    ${items.map(({ it, pick }, i) => `<div class="pl"><b>${esc(it.name)}</b><small class="mut">${fmt(num(it.qty))} ${esc(it.unit || '')} × ${money(num(it.unit_price))} = ${money(num(it.total) || num(it.qty) * num(it.unit_price))}</small>
      <select id="ai_it${i}">${opt('new', '+ منتج جديد (مسودة)', pick)}${C.map((c, ci) => opt('l' + ci, 'ربط بـ: ' + (c.p.name || 'منتج ' + serial(c.p)) + ' · ' + money(num(c.l.unit_cost)) + ' × ' + fmt(lineQty(c.l)), pick)).join('')}${opt('skip', 'تجاهل هذا البند', pick)}</select></div>`).join('')}
    <label class="cb"><input type="checkbox" id="ai_upd" checked> تحديث سعر الشراء والكمية للبنود المربوطة من الفاتورة</label>
    ${s.notes ? `<p class="mut">تحقق من: ${esc(s.notes)}</p>` : ''}
    <button class="btn pri big" id="ai_ok">اعتماد</button></div>`);
  $('#ai_ok', sh).onclick = async () => {
    inv.ref = $('#ai_ref', sh).value; inv.date = $('#ai_date', sh).value; inv.total = $('#ai_total', sh).value; inv.paid = $('#ai_paid', sh).value;
    const sv = $('#ai_sup', sh).value; if (sv === '__new') { const ns = newSupplier({ shop_name: s.supplier, phone: s.phone || '' }); await saveSupplier(ns); await saveS(); inv.supplierId = ns.id } else if (sv) inv.supplierId = sv;
    const upd = $('#ai_upd', sh).checked; let linked = 0, created = 0;
    for (let i = 0; i < items.length; i++) {
      const v = $('#ai_it' + i, sh).value, it = items[i].it; if (v === 'skip') continue;
      if (v === 'new') { const p = newProduct({ name: it.name, store: DB.sessions.get(inv.sessionId)?.store || S.lastStore || '', purchases: [newPurchase({ supplierId: inv.supplierId, sessionId: inv.sessionId, invoiceId: inv.id, date: inv.date || dkey(Date.now()), unit_cost: String(num(it.unit_price) || (num(it.qty) ? r3(num(it.total) / num(it.qty)) : '')), qty: String(num(it.qty) || 1), unit: UNITS.includes(it.unit) ? it.unit : 'حبة' })] }); await saveProduct(p, 'إضافة من فاتورة'); created++ }
      else { const c = C[+v.slice(1)]; c.l.invoiceId = inv.id; if (upd) { if (it.unit_price) c.l.unit_cost = String(it.unit_price); if (it.qty) c.l.qty = String(it.qty) } await saveProduct(c.p, 'مطابقة فاتورة'); linked++ }
    }
    inv.ai.applied = Date.now(); await saveInvoice(inv); await saveS(); logAct('اعتماد قراءة فاتورة', inv.ref || 'فاتورة ' + pad(inv.no, 3), `${linked} مربوط · ${created} جديد`);
    history.back(); setTimeout(() => { history.back(); setTimeout(() => openInvoice(inv.id), 80) }, 80); UI.toast(`تم: ${linked} بند مربوط · ${created} منتج جديد`);
  };
}

/* ===== assistant screen ===== */
VIEWS.ai = () => {
  const P = [...DB.products.values()].filter(p => !p.archived), pend = P.filter(p => p.ai?.pending), todo = P.filter(p => !p.ai && p.media.some(m => m.kind === 'photo') && !['synced', 'pub'].includes(status(p)));
  return `<div class="netbox ${S.platform.key && navigator.onLine ? 'on' : ''}"><b>مساعد الذكاء الاصطناعي</b><small id="aiState">${!S.platform.key ? 'أدخل مفتاح المزامنة من الإعدادات أولاً' : !navigator.onLine ? 'بدون إنترنت — التحليل يعمل عند عودة الاتصال، والتشابه بين الصور يعمل الآن' : 'جارٍ التحقق…'}</small></div>
  <div class="card"><h3>تجهيز المنتجات دفعة واحدة</h3><p class="mut">${todo.length} منتج بصور لم يُحلَّل بعد. يقترح الاسم بالعربية والإنجليزية والتصنيف والوصف والمواصفات، ويقرأ العبوة ويقيّم جودة الصورة. لا يُعتمد شيء دون مراجعتك.</p>
    <div id="aiprog" class="prog" hidden><div><i style="width:0"></i></div><small></small></div>
    <button class="btn pri" data-act="aiBatch" ${todo.length ? '' : 'disabled'}>تحليل ${Math.min(todo.length, 20)} منتج</button></div>
  <div class="card"><h3>تنتظر مراجعتك (${pend.length})</h3><div class="plistv">${pend.map(p => `<div class="pc" data-act="open" data-id="${p.id}">${thumbOf(p) ? `<img src="${thumbOf(p)}" alt="">` : '<div class="ph"></div>'}<div class="pb"><b>${esc(p.ai.s.name_ar || p.name || 'منتج ' + serial(p))}</b><small>${esc(p.ai.s.name_en || '')}</small><small>#${serial(p)} · ثقة ${Math.round(p.ai.s.confidence * 100)}%</small></div></div>`).join('') || '<p class="mut">لا شيء</p>'}</div></div>
  <div class="card"><h3>منتجات قد تكون مكررة</h3><p class="mut">مقارنة الصور تعمل على الهاتف بدون إنترنت.</p><div id="mergeBox" class="mut">جارٍ المقارنة…</div></div>
  <div class="card"><h3>الإعدادات</h3><label class="cb"><input type="checkbox" id="aiAuto" ${S.ai.auto ? 'checked' : ''}> تحليل كل منتج تلقائياً بعد تصويره (عند توفر الإنترنت)</label>
    <div class="fi"><label class="f" for="aiBg">لون الخلفية الافتراضي</label><select id="aiBg">${[['#ffffff', 'أبيض'], ['#eeeeee', 'رمادي فاتح'], ['#f3ebdd', 'بيج']].map(([v, l]) => opt(v, l, S.ai.bg)).join('')}</select></div></div>`;
};
VIEWS.ai_after = async () => {
  $('#aiAuto').onchange = e => { S.ai.auto = e.target.checked; saveS() }; $('#aiBg').onchange = e => { S.ai.bg = e.target.value; saveS() };
  if (S.platform.key && navigator.onLine) api('ai_ping').then(r => { const el = $('#aiState'); if (el) el.textContent = r.ai ? 'متصل · النموذج ' + r.model : 'المزامنة متصلة، لكن مفتاح Anthropic (ANTHROPIC_API_KEY) غير مضاف في Supabase' }).catch(e => { const el = $('#aiState'); if (el) el.textContent = e.message === 'auth' ? 'مفتاح المزامنة غير صحيح' : 'تعذّر الوصول للمنصة' });
  const pairs = await mergeSuggestions(); const box = $('#mergeBox'); if (!box) return;
  box.innerHTML = pairs.length ? pairs.map((x, i) => `<div class="pair"><div class="row">${[x.a, x.b].map(p => `<button class="mini" data-act="open" data-id="${p.id}">${thumbOf(p) ? `<img src="${thumbOf(p)}" alt="">` : '<div class="ph"></div>'}<b>${esc(p.name || 'منتج ' + serial(p))}</b><small>#${serial(p)} · ${esc(supName(productSupplier(p)))}</small></button>`).join('')}</div><small>${esc(x.why)}</small><div class="row"><button class="btn sm pri" data-act="aiMerge" data-i="${i}">دمج</button><button class="btn sm" data-act="aiNotDup" data-k="${x.key}">ليسا مكررين</button></div></div>`).join('') : 'لا توجد منتجات متشابهة ✓';
  AI.pairs = pairs;
};
ACT.aiNotDup = async a => { S.ai.ignorePairs = [...(S.ai.ignorePairs || []), a.dataset.k]; await saveS(); refresh() };
ACT.aiMerge = async a => {
  const x = AI.pairs[+a.dataset.i]; const [old, nw] = x.a.created <= x.b.created ? [x.a, x.b] : [x.b, x.a];
  const v = await UI.dialog('دمج منتجين', `<p>ستُنقل الصور وعمليات الشراء والخيارات إلى المنتج الذي تختاره، ويُؤرشف الآخر (لا يُحذف).</p>${[old, nw].some(p => p.sync?.sid) ? '<p class="alert soft">أحدهما موجود في السوق العائلي — المنتج المؤرشف يبقى هناك حتى تؤرشفه من لوحة السوق.</p>' : ''}`,
    [{ label: `الإبقاء على #${serial(old)} ${old.name || ''}`, v: 'old', cls: 'pri' }, { label: `الإبقاء على #${serial(nw)} ${nw.name || ''}`, v: 'new' }, { label: 'إلغاء', v: null }]);
  if (!v) return; if (v === 'old') await mergeProducts(old, nw); else await mergeProducts(nw, old); UI.toast('تم الدمج ✓'); refresh();
};
async function aiBatch(list) {
  if (AI.busy) return; AI.busy = true; let ok = 0, err = '';
  const pr = $('#aiprog'); if (pr) pr.hidden = false;
  for (let i = 0; i < list.length; i++) {
    if (pr) { pr.querySelector('i').style.width = Math.round(i / list.length * 100) + '%'; pr.querySelector('small').textContent = `تحليل ${i + 1} من ${list.length}: ${list[i].name || 'منتج ' + serial(list[i])}` }
    try { await aiPrepare(list[i], true); ok++ } catch (e) { err = e.message; if (/مفتاح|يحتاج اتصال|تعذّر الوصول|ANTHROPIC/.test(err)) break }
  }
  AI.busy = false; UI.toast(`تم تحليل ${ok} منتج` + (err ? ' · ' + err : ''), 4500); logAct('تحليل دفعة بالذكاء الاصطناعي', ok + ' منتج'); if (VIEW === 'ai' || VIEW === 'products') refresh();
}
ACT.aiBatch = () => aiBatch([...DB.products.values()].filter(p => !p.archived && !p.ai && p.media.some(m => m.kind === 'photo') && !['synced', 'pub'].includes(status(p))).slice(0, 20));
async function aiAutoAfterCapture(p) { if (!S.ai.auto || !S.platform.key || !navigator.onLine || !p.media.some(m => m.kind === 'photo')) return; try { await aiPrepare(p, true) } catch (e) { } }
