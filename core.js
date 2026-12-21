/* FamilySouq Quick Capture — core: storage, data model, calculations, naming
   تصميم وتطوير: م. ماجد الرميمي */
'use strict';
const APP_VERSION = '1.4.1';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16) }));
const num = v => { if (typeof v === 'number') return isFinite(v) ? v : 0; const n = parseFloat(String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace('٫', '.').replace(',', '.')); return isFinite(n) ? n : 0 };
const r3 = n => Math.round(n * 1000) / 1000;
const pad = (n, l = 2) => String(n).padStart(l, '0');
const dkey = t => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) };
const tkey = t => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) };
const parseDay = k => { const [y, m, d] = String(k).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1).getTime() };
const NF = new Intl.NumberFormat('ar-OM-u-nu-latn', { maximumFractionDigits: 3 });
const NF0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3, useGrouping: false });
const fmt = n => NF.format(r3(num(n)));
const money = n => fmt(n) + ' ر.ع';
const dlabel = k => new Date(parseDay(k)).toLocaleDateString('ar-OM-u-nu-latn', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const sum = (a, f) => a.reduce((t, x) => t + (f ? f(x) : x), 0);
const normName = s => String(s || '').trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652ـ]/g, '').replace(/\s+/g, ' ');

/* ================= IndexedDB ================= */
const STORES = ['products', 'suppliers', 'sessions', 'invoices', 'media', 'kv', 'log'];
const DB = { db: null, mem: {}, products: new Map(), suppliers: new Map(), sessions: new Map(), invoices: new Map() };
STORES.forEach(s => DB.mem[s] = new Map());
function dbOpen() {
  return new Promise(res => {
    try {
      const r = indexedDB.open('familysouq-qc', 1);
      r.onupgradeneeded = () => { const d = r.result; STORES.forEach(s => { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'kv' ? 'k' : 'id' }) }) };
      r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch (e) { res(null) }
  });
}
function tx(store, mode, fn) {
  return new Promise((res, rej) => {
    const t = DB.db.transaction(store, mode), s = t.objectStore(store); let out;
    const r = fn(s); if (r) r.onsuccess = () => out = r.result;
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
async function dbPut(store, obj) {
  if (DB.db) { try { await tx(store, 'readwrite', s => s.put(obj)); return true } catch (e) { console.error(e); UI.toast('تعذّر الحفظ — قد تكون مساحة التخزين ممتلئة'); return false } }
  DB.mem[store].set(obj.id ?? obj.k, obj); return true;
}
async function dbGet(store, id) { if (DB.db) { try { return await tx(store, 'readonly', s => s.get(id)) } catch (e) { } } return DB.mem[store].get(id) }
async function dbDel(store, id) { if (DB.db) { try { await tx(store, 'readwrite', s => s.delete(id)); return } catch (e) { } } DB.mem[store].delete(id) }
async function dbAll(store) { if (DB.db) { try { return await tx(store, 'readonly', s => s.getAll()) || [] } catch (e) { } } return [...DB.mem[store].values()] }
async function dbClear(store) { if (DB.db) { try { await tx(store, 'readwrite', s => s.clear()); return } catch (e) { } } DB.mem[store].clear() }
const kvGet = async k => (await dbGet('kv', k))?.v;
const kvSet = (k, v) => dbPut('kv', { k, v });

/* ================= Settings ================= */
const DEFAULT_TYPES = [
  { key: 'clothes', label: 'الملابس والأقمشة', fields: [['fabric_type', 'نوع القماش'], ['color', 'اللون'], ['size', 'المقاس'], ['length', 'الطول'], ['width', 'العرض'], ['meters', 'عدد الأمتار', 'num'], ['meter_price', 'سعر المتر', 'num'], ['material', 'نوع الخامة'], ['pattern', 'النقشة'], ['embroidery', 'نوع التطريز'], ['occasion', 'المناسبة'], ['target', 'الفئة المستهدفة'], ['piece', 'نوع القطعة'], ['season', 'الموسم'], ['care', 'تعليمات العناية'], ['extra', 'ملاحظات إضافية']] },
  { key: 'perfume', label: 'البخور والعطور', fields: [['kind', 'نوع العطر أو البخور'], ['volume', 'الحجم'], ['weight', 'الوزن'], ['scent', 'الرائحة'], ['ingredients', 'المكونات'], ['prod_date', 'تاريخ الإنتاج', 'date'], ['exp_date', 'تاريخ الانتهاء', 'date'], ['pack', 'نوع العبوة'], ['color', 'اللون']] },
  { key: 'cosmetics', label: 'مستحضرات التجميل', fields: [['kind', 'نوع المنتج'], ['shade', 'الدرجة اللونية'], ['volume', 'الحجم'], ['ingredients', 'المكونات'], ['prod_date', 'تاريخ الإنتاج', 'date'], ['exp_date', 'تاريخ الانتهاء', 'date'], ['batch', 'رقم التشغيلة'], ['skin', 'نوع البشرة المناسب'], ['color', 'اللون']] },
  { key: 'home', label: 'المنتجات المنزلية', fields: [['material', 'المادة المصنعة'], ['dims', 'الأبعاد'], ['weight', 'الوزن'], ['color', 'اللون'], ['use', 'الاستخدام'], ['pack', 'نوع التغليف']] },
  { key: 'general', label: 'عام', fields: [['color', 'اللون'], ['size', 'المقاس'], ['weight', 'الوزن']] }
].map(t => ({ ...t, fields: t.fields.map(([k, l, type]) => ({ k, l, t: type || 'text' })) }));

/* Categories mirror the FamilySouq platform (public.categories) */
const DEFAULT_CATS = [
  { slug: 'women', name: 'النساء', type: 'clothes', subs: ['أقمشة', 'عبايات', 'جلابيات', 'شيلات', 'ملابس'] },
  { slug: 'men', name: 'الرجال', type: 'clothes', subs: ['دشاديش', 'أقمشة', 'مصار', 'كمم'] },
  { slug: 'kids', name: 'الأطفال', type: 'clothes', subs: ['ملابس', 'ألعاب'] },
  { slug: 'perfume', name: 'العطور والبخور', type: 'perfume', subs: ['عطور', 'بخور', 'دخون', 'مباخر'] },
  { slug: 'sweets', name: 'الحلويات', type: 'general', subs: [] },
  { slug: 'home-food', name: 'المأكولات المنزلية', type: 'general', subs: [] },
  { slug: 'accessories', name: 'الإكسسوارات', type: 'general', subs: ['حقائب', 'مجوهرات', 'ساعات'] },
  { slug: 'care', name: 'العناية', type: 'cosmetics', subs: ['بشرة', 'شعر', 'مكياج'] },
  { slug: 'home', name: 'المنزل', type: 'home', subs: ['مطبخ', 'ديكور', 'مفارش'] },
  { slug: 'gifts', name: 'الهدايا', type: 'general', subs: [] },
  { slug: 'fresh', name: 'الأسماك واللحوم والدواجن', type: 'general', subs: [] }
];
const NAME_PARTS = { name: 'اسم المنتج', shop: 'المحل/المورد', color: 'اللون', size: 'المقاس', buy: 'سعر الشراء', qty: 'الكمية', date: 'تاريخ الشراء', no: 'الرقم التعريفي' };
const FOLDER_PARTS = { shop: 'المحل أو المورد', date: 'تاريخ الشراء', session: 'جلسة التسوق', store: 'المتجر الخاص', cat: 'التصنيف', status: 'حالة المنتج', product: 'اسم المنتج ورقمه' };
const QUICK_OPTS = { sell: 'سعر البيع المقترح', cat: 'التصنيف', color: 'اللون', size: 'المقاس', bc: 'الباركود', notes: 'ملاحظات' };
const HOME_BTNS = { ai: 'مساعد الذكاء الاصطناعي', manual: 'إضافة منتج يدوياً', products: 'المنتجات المحفوظة', session: 'جلسة تسوق جديدة', suppliers: 'المحلات والموردون', ready: 'الجاهزة للنشر', sync: 'المزامنة مع السوق', reports: 'التقارير والمشتريات', folders: 'مجلدات الصور', invoices: 'الفواتير', settings: 'الإعدادات والنسخ الاحتياطي' };

let S = {
  actor: 'المدير',
  stores: ['نَسْج', 'CELORA', 'ROSÉA'],
  cats: DEFAULT_CATS, types: DEFAULT_TYPES,
  rounding: 'half', margin: 30, catMargin: {}, commission: 10,
  imgMax: 1600, imgQ: 0.82,
  nameOrder: Object.keys(NAME_PARTS).map(k => ({ k, on: true })), shortMulti: true, priceWord: 'ريال',
  folderOrder: [{ k: 'shop', on: true }, { k: 'date', on: true }, { k: 'store', on: true }, { k: 'product', on: true }, { k: 'session', on: false }, { k: 'cat', on: false }, { k: 'status', on: false }],
  quickFields: ['sell', 'color', 'size', 'notes'], required: ['name', 'store', 'cat'],
  home: Object.fromEntries(Object.keys(HOME_BTNS).map(k => [k, true])),
  theme: 'auto', backupDays: 3, lastBackup: 0, changesSinceBackup: 0,
  seq: 0, invSeq: 0, supSeq: 0, sesSeq: 0,
  lastStore: '', lastSupplier: '', lastCat: '', activeSession: '',
  pinHash: '', pinSalt: '', bioId: '', lockMin: 5,
  platform: { url: 'https://lvupksocgkcshrssvnaf.supabase.co', fn: 'fsqc-sync', key: '', pubMode: 'draft', autoSync: true, map: {} }
};
const saveS = () => kvSet('settings', S);
const catBySlug = s => S.cats.find(c => c.slug === s);
const catName = s => catBySlug(s)?.name || s || '';
const typeFor = p => S.types.find(t => t.key === (p.type || catBySlug(p.cat)?.type)) || S.types.find(t => t.key === 'general') || S.types[0];

/* ================= Audit log ================= */
async function logAct(action, ref, detail) {
  const e = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), at: Date.now(), actor: S.actor, action, ref: ref || '', detail: detail || '' };
  await dbPut('log', e);
}

/* ================= Media ================= */
const urlCache = new Map();
async function mediaURL(id) {
  if (!id) return '';
  if (urlCache.has(id)) return urlCache.get(id);
  const m = await dbGet('media', id); if (!m) return '';
  const u = URL.createObjectURL(m.blob); urlCache.set(id, u); return u;
}
function dropURL(id) { const u = urlCache.get(id); if (u) { URL.revokeObjectURL(u); urlCache.delete(id) } }
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src }) }
const canvasBlob = (c, type = 'image/jpeg', q = 0.85) => new Promise(r => c.toBlob(r, type, q));
async function makeThumb(img, size = 220) {
  const k = size / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round((img.naturalWidth || img.width) * k)); c.height = Math.max(1, Math.round((img.naturalHeight || img.height) * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.7);
}
/* sharpness: variance of Laplacian on a 256px grey copy — low means blurry */
function sharpness(img) {
  const W = 256, k = W / Math.max(img.naturalWidth, img.naturalHeight), w = Math.round(img.naturalWidth * k), h = Math.round(img.naturalHeight * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114;
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) { const i = y * w + xx, l = g[i - 1] + g[i + 1] + g[i - w] + g[i + w] - 4 * g[i]; s += l; s2 += l * l; n++ }
  return n ? s2 / n - (s / n) ** 2 : 999;
}
/* saves a photo/video/audio/pdf to the media store right away; returns the media record (without blob) */
async function saveMedia(file, kind, extra = {}) {
  const id = uuid(); let rec = { id, kind, type: file.type || 'application/octet-stream', created: Date.now(), size: file.size, name: file.name || '', ...extra };
  if (kind === 'photo' || kind === 'enh' || kind === 'invoice-img' || kind === 'shop-img') {
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImg(url); const k = Math.min(1, S.imgMax / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = kind === 'enh' ? file : await canvasBlob(c, 'image/jpeg', S.imgQ);
      rec = { ...rec, type: 'image/jpeg', blob, w: c.width, h: c.height, size: blob.size, thumb: await makeThumb(c), sharp: Math.round(sharpness(img)) };
    } finally { URL.revokeObjectURL(url) }
  } else if (kind === 'video') {
    rec.blob = file; rec.thumb = await videoThumb(file).catch(() => '');
  } else rec.blob = file;
  const ok = await dbPut('media', rec); if (!ok) return null;
  const { blob, ...meta } = rec; return meta;
}
function videoThumb(file) {
  return new Promise((res, rej) => {
    const v = document.createElement('video'), u = URL.createObjectURL(file); v.muted = true; v.playsInline = true; v.preload = 'metadata'; v.src = u;
    v.onloadeddata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 2) };
    v.onseeked = async () => { const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); URL.revokeObjectURL(u); res(await makeThumb(c)) };
    v.onerror = () => { URL.revokeObjectURL(u); rej() }; setTimeout(() => rej(), 8000);
  });
}
async function replaceMediaBlob(id, blob) {
  const m = await dbGet('media', id); if (!m) return null;
  if (!m.orig) m.orig = m.blob; // the very first original is always kept
  m.blob = blob; m.size = blob.size; const img = await loadImg(URL.createObjectURL(blob)); m.w = img.naturalWidth; m.h = img.naturalHeight; m.thumb = await makeThumb(img); m.edited = Date.now();
  await dbPut('media', m); dropURL(id); const { blob: b, orig, ...meta } = m; return meta;
}
async function restoreOriginal(id) { const m = await dbGet('media', id); if (!m || !m.orig) return null; return replaceMediaBlob(id, m.orig).then(async meta => { const mm = await dbGet('media', id); delete mm.orig; delete mm.edited; await dbPut('media', mm); return meta }) }
async function readBarcodeFromFile(file) {
  if (!('BarcodeDetector' in window)) return null;
  try { const bd = new BarcodeDetector(); const bmp = await createImageBitmap(file); const r = await bd.detect(bmp); return r[0]?.rawValue || null } catch (e) { return null }
}
/* rotate / crop */
async function rotateBlob(blob, deg) {
  const img = await loadImg(URL.createObjectURL(blob)); const c = document.createElement('canvas'), q = deg % 180 !== 0;
  c.width = q ? img.naturalHeight : img.naturalWidth; c.height = q ? img.naturalWidth : img.naturalHeight; const x = c.getContext('2d');
  x.translate(c.width / 2, c.height / 2); x.rotate(deg * Math.PI / 180); x.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2); return canvasBlob(c, 'image/jpeg', .9);
}
/* automatic enhancement → new separate image; the original stays untouched */
async function enhanceBlob(blob, bg = '#ffffff') {
  const img = await loadImg(URL.createObjectURL(blob)); const W = img.naturalWidth, H = img.naturalHeight;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, W, H), a = d.data, n = W * H, hist = [0, 1, 2].map(() => new Uint32Array(256));
  for (let i = 0; i < a.length; i += 4) { hist[0][a[i]]++; hist[1][a[i + 1]]++; hist[2][a[i + 2]]++ }
  const lo = [], hi = [];
  for (let ch = 0; ch < 3; ch++) { let s = 0, l = 0, h = 255; for (let v = 0; v < 256; v++) { s += hist[ch][v]; if (s > n * .005) { l = v; break } } s = 0; for (let v = 255; v >= 0; v--) { s += hist[ch][v]; if (s > n * .005) { h = v; break } } lo[ch] = l; hi[ch] = Math.max(h, l + 1) }
  const lut = [0, 1, 2].map(ch => { const t = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) { const y = Math.min(1, Math.max(0, (v - lo[ch]) / (hi[ch] - lo[ch]))); t[v] = Math.pow(y, .92) * 255 } return t });
  for (let i = 0; i < a.length; i += 4) { const r = lut[0][a[i]], g = lut[1][a[i + 1]], b = lut[2][a[i + 2]], m = (r + g + b) / 3; a[i] = m + (r - m) * 1.1; a[i + 1] = m + (g - m) * 1.1; a[i + 2] = m + (b - m) * 1.1 }
  x.putImageData(d, 0, 0);
  const S2 = Math.round(Math.max(W, H) * 1.06), o = document.createElement('canvas'); o.width = o.height = S2; const ox = o.getContext('2d', { willReadFrequently: true });
  ox.fillStyle = bg; ox.fillRect(0, 0, S2, S2); ox.drawImage(c, (S2 - W) / 2, (S2 - H) / 2);
  if ('filter' in ox) { const b = document.createElement('canvas'); b.width = b.height = S2; const bx = b.getContext('2d'); bx.filter = 'blur(1.2px)'; bx.drawImage(o, 0, 0); const A = ox.getImageData(0, 0, S2, S2), B = bx.getImageData(0, 0, S2, S2); for (let i = 0; i < A.data.length; i += 4) for (let k = 0; k < 3; k++) A.data[i + k] = A.data[i + k] + (A.data[i + k] - B.data[i + k]) * .55; ox.putImageData(A, 0, 0) }
  let out = o; if (S2 > 1600) { out = document.createElement('canvas'); out.width = out.height = 1600; out.getContext('2d').drawImage(o, 0, 0, 1600, 1600) }
  return canvasBlob(out, 'image/jpeg', .9);
}

/* ================= Product model ================= */
function newProduct(o = {}) {
  S.seq = (S.seq || 0) + 1;
  return {
    id: uuid(), no: S.seq, created: Date.now(), updated: Date.now(), quick: true, rev: false, archived: false,
    name: '', name_en: '', short: '', desc_short: '', desc: '', cat: '', sub: '', type: '', brand: '', maker: '', origin: '',
    bc: '', bc_internal: '', model: '', sku_sup: '', keywords: '', tags: '', store: '', partner: '',
    sell_sug: '', sell: '', sell_min: '', offer: '', offer_pct: '', offer_from: '', offer_to: '', price_later: false,
    specs: {}, variants: [], media: [], mainMedia: '', voice: [], purchases: [], inv: {}, notes: '', fname: '',
    ai: null, sync: { state: '', sid: '', at: 0, err: '', hash: '' }, ...o
  };
}
function newPurchase(o = {}) { return { id: uuid(), date: dkey(Date.now()), time: tkey(Date.now()), supplierId: '', sessionId: '', invoiceId: '', unit_cost: '', qty: '', cartons: '', per_carton: '', unit: 'حبة', discount: '', tax: '', transport: '', packing: '', extra: '', pay_method: '', pay_status: '', paid: '', note: '', ...o } }
const lineQty = l => num(l.qty) || (num(l.cartons) * num(l.per_carton)) || 0;
const lineGross = l => num(l.unit_cost) * lineQty(l) - num(l.discount) + num(l.tax) + num(l.transport) + num(l.packing) + num(l.extra);
const linePaid = l => l.pay_status === 'paid' && !num(l.paid) ? lineGross(l) : num(l.paid);
function offerActive(p, t = Date.now()) { if (!num(p.offer)) return false; const f = p.offer_from ? parseDay(p.offer_from) : 0, e = p.offer_to ? parseDay(p.offer_to) + 864e5 : Infinity; return t >= f && t < e }
function marginFor(p) { const m = S.catMargin?.[p.cat]; return m !== undefined && m !== '' ? num(m) : num(S.margin) }
function roundPrice(x) { if (!(x > 0)) return 0; if (S.rounding === 'int') return Math.ceil(x - 1e-9); if (S.rounding === 'half') return Math.ceil(x * 2 - 1e-9) / 2; return r3(x) }
function calc(p) {
  const L = p.purchases || [], qty = sum(L, lineQty), gross = sum(L, lineGross), paid = sum(L, linePaid);
  const last = L[L.length - 1];
  const unit = qty ? gross / qty : num(last?.unit_cost);
  const iv = p.inv || {};
  const received = iv.received !== undefined && iv.received !== '' ? num(iv.received) : qty;
  const avail = Math.max(0, received - num(iv.damaged) - num(iv.returned) - num(iv.samples));
  const sell = num(p.sell) || num(p.sell_sug), eff = offerActive(p) ? num(p.offer) : sell;
  const comm = eff * num(S.commission) / 100;
  const profitU = eff ? eff - unit - comm : 0;
  const suggest = roundPrice(unit * (1 + marginFor(p) / 100) / (1 - num(S.commission) / 100));
  return {
    qty, gross, paid, due: Math.max(0, gross - paid), unit, lastBuy: num(last?.unit_cost), avail, received,
    sell, eff, comm, profitU, profit: profitU * (avail || qty), grossProfit: (eff - unit) * (avail || qty),
    marginPct: eff ? (eff - unit) / eff * 100 : 0, suggest, below: eff > 0 && unit > 0 && eff < unit, belowMin: num(p.sell_min) > 0 && eff > 0 && eff < num(p.sell_min),
    value: unit * avail, saleValue: eff * (avail || qty), varQty: sum(p.variants || [], v => num(v.qty))
  };
}
const productDate = p => p.purchases?.[0]?.date || dkey(p.created);
const productSupplier = p => p.purchases?.[p.purchases.length - 1]?.supplierId || '';
const supName = id => DB.suppliers.get(id)?.shop_name || '';
const serial = p => pad(p.no || 0, 3);
/* the platform's own product number (as «إدارة أعمالي» shows it): FS-PRD-000026 → FSQ-000026 */
const platNo = p => { const m = /^FS-?PRD-?0*(\d+)$/i.exec(String(p?.sync?.internal || '')); return m ? 'FSQ-' + m[1].padStart(6, '0') : '' };
const colorsOf = p => { const v = (p.variants || []).map(v => v.color).filter(Boolean); return v.length ? [...new Set(v)].join('-') : (p.specs?.color || '') };
const sizesOf = p => { const v = (p.variants || []).map(v => v.size).filter(Boolean); return v.length ? [...new Set(v)].join('-') : (p.specs?.size || '') };

/* ===== statuses (12) — computed automatically from the data ===== */
const STATUS = {
  local: ['محفوظ محلياً', '#64748b'], draft: ['مسودة', '#94a3b8'], need: ['يحتاج استكمال البيانات', '#dc2626'], img: ['يحتاج تعديل الصور', '#ea580c'],
  price: ['يحتاج تحديد السعر', '#d97706'], review: ['جاهز للمراجعة', '#0891b2'], ready: ['جاهز للمزامنة', '#0b6e99'], queued: ['في انتظار المزامنة', '#7c3aed'],
  synced: ['بانتظار اعتمادك في إدارة أعمالي', '#0d9488'], pub: ['تم النشر في السوق العائلي', '#16a34a'], failed: ['فشلت المزامنة', '#b91c1c'], archived: ['مؤرشف', '#475569']
};
function missing(p) {
  const m = [];
  if (!p.media.some(x => x.kind === 'photo')) m.push('صورة');
  if (S.required.includes('name') && !p.name) m.push('الاسم');
  if (!(num(p.sell) > 0) && !p.price_later) m.push('سعر البيع');
  if (S.required.includes('store') && !p.store) m.push('المتجر');
  if (S.required.includes('cat') && !p.cat) m.push('التصنيف');
  if (S.required.includes('buy') && !p.purchases.some(l => num(l.unit_cost) > 0)) m.push('سعر الشراء');
  if (S.required.includes('qty') && !p.purchases.some(l => lineQty(l) > 0)) m.push('الكمية');
  return m;
}
function status(p) {
  if (p.archived) return 'archived';
  const s = p.sync?.state; if (s === 'failed') return 'failed'; if (s === 'pub') return 'pub'; if (s === 'synced') return 'synced'; if (s === 'queued') return 'queued';
  const photos = p.media.filter(x => x.kind === 'photo');
  if (!p.name && !p.purchases.some(l => num(l.unit_cost) > 0)) return 'draft';
  if (p.quick) return 'local';
  if (!photos.length || photos.some(x => x.sharp !== undefined && x.sharp < 60 && !p.media.some(e => e.kind === 'enh'))) return 'img';
  if (!(num(p.sell) > 0)) return p.price_later ? (missing(p).length ? 'need' : 'review') : 'price';
  if (missing(p).length) return 'need';
  return p.rev ? 'ready' : 'review';
}
const statusPill = k => `<span class="pill" style="--c:${STATUS[k][1]}">${STATUS[k][0]}</span>`;

/* ===== duplicate detection ===== */
function findDuplicates(d, exceptId) {
  const out = [], n = normName(d.name);
  for (const p of DB.products.values()) {
    if (p.id === exceptId || p.archived) continue; let why = '';
    if (d.bc && (p.bc === d.bc || p.variants.some(v => v.bc && v.bc === d.bc))) why = 'نفس الباركود';
    else if (d.sku_sup && p.sku_sup && p.sku_sup.toLowerCase() === d.sku_sup.toLowerCase()) why = 'نفس رقم الصنف لدى المورد';
    else if (n && normName(p.name) === n) why = d.supplierId && productSupplier(p) === d.supplierId ? 'نفس الاسم ونفس المورد' : 'نفس الاسم';
    else if (n && n.length > 5 && normName(p.name).length > 5 && (normName(p.name).includes(n) || n.includes(normName(p.name)))) why = 'اسم مشابه';
    if (why) out.push({ p, why });
  }
  return out.slice(0, 5);
}

/* ================= Image naming & folders ================= */
const ROOT = 'FamilySouq Products – منتجات السوق العائلي';
const clean = s => String(s ?? '').trim().replace(/[\\/:*?"<>|#%&{}$!'@+`=,،؛;\[\]\(\)]+/g, '').replace(/\s+/g, '_').replace(/\.+/g, '-').replace(/_+/g, '_').replace(/^[_-]+|[_-]+$/g, '').slice(0, 48);
function namePart(p, k) {
  const c = calc(p);
  switch (k) {
    case 'name': return clean(p.name) || 'منتج_مؤقت';
    case 'shop': return clean(supName(productSupplier(p)));
    case 'color': return clean(colorsOf(p));
    case 'size': return clean(sizesOf(p));
    case 'buy': return c.lastBuy ? NF0.format(r3(c.lastBuy)) + clean(S.priceWord) : '';
    case 'qty': return c.qty ? NF0.format(c.qty) + 'قطع' : '';
    case 'date': return productDate(p);
    case 'no': return serial(p);
  }
  return '';
}
const autoBase = p => S.nameOrder.filter(o => o.on).map(o => namePart(p, o.k)).filter(Boolean).join('_') || ('منتج_مؤقت_' + serial(p));
const baseName = p => clean(p.fname) || autoBase(p);
function folderOf(p) {
  const seg = [ROOT];
  for (const o of S.folderOrder) {
    if (!o.on) continue;
    if (o.k === 'shop') seg.push(clean(supName(productSupplier(p))) || 'بدون_محل');
    if (o.k === 'date') seg.push(productDate(p));
    if (o.k === 'session') { const s = DB.sessions.get(p.purchases?.[p.purchases.length - 1]?.sessionId); seg.push(s ? 'جلسة_' + pad(s.no, 3) + '_' + dkey(s.start) : 'بدون_جلسة') }
    if (o.k === 'store') seg.push(clean(p.store) || 'بدون_متجر');
    if (o.k === 'cat') seg.push(clean(catName(p.cat)) || 'بدون_تصنيف');
    if (o.k === 'status') seg.push(clean(STATUS[status(p)][0]));
    if (o.k === 'product') seg.push((clean(p.name) || 'منتج_مؤقت') + '_' + serial(p));
  }
  return seg.join('/');
}
const EXT = t => /png/.test(t) ? 'png' : /jpe?g/.test(t) ? 'jpg' : /mp4/.test(t) ? 'mp4' : /quicktime/.test(t) ? 'mov' : /webm/.test(t) ? 'webm' : /pdf/.test(t) ? 'pdf' : /ogg/.test(t) ? 'ogg' : /mpeg|mp3/.test(t) ? 'mp3' : /aac|m4a|mp4a/.test(t) ? 'm4a' : 'bin';
/* builds the virtual file tree: every product media item gets a unique, readable path */
function buildFileIndex() {
  const out = [], used = new Set();
  const push = (dir, base, ext, o) => { let fn = base + '.' + ext, j = 2; while (used.has((dir + '/' + fn).toLowerCase())) fn = base + '-' + (j++) + '.' + ext; used.add((dir + '/' + fn).toLowerCase()); out.push({ dir, fn, path: dir + '/' + fn, ...o }) };
  const prods = [...DB.products.values()].sort((a, b) => a.no - b.no);
  for (const p of prods) {
    const dir = folderOf(p), b = baseName(p), photos = p.media.filter(m => m.kind === 'photo'), short = (clean(p.name) || 'منتج_مؤقت') + '_' + serial(p);
    photos.forEach((m, i) => {
      const v = p.variants.find(v => v.media === m.id);
      let n = photos.length > 1 ? (S.shortMulti && !p.fname ? short : b) + '_صورة' + pad(i + 1) : b;
      if (v) n = (S.shortMulti && !p.fname ? short : b) + '_' + clean([v.color, v.size].filter(Boolean).join('_')) + (photos.length > 1 ? '_صورة' + pad(i + 1) : '');
      push(dir + '/الأصلية', n, 'jpg', { p, m, kind: 'photo', priv: true });
    });
    p.media.filter(m => m.kind === 'enh').forEach((m, i, arr) => push(dir + '/المحسّنة', (S.shortMulti && !p.fname ? short : b) + '_محسّنة' + (arr.length > 1 ? pad(i + 1) : ''), 'jpg', { p, m, kind: 'enh', priv: true }));
    p.media.filter(m => m.kind === 'video').forEach((m, i) => push(dir + '/الفيديو', short + '_فيديو' + pad(i + 1), EXT(m.type), { p, m, kind: 'video', priv: true }));
    (p.voice || []).forEach((m, i) => push(dir + '/الملاحظات_الصوتية', short + '_ملاحظة' + pad(i + 1), EXT(m.type), { p, m, kind: 'audio', priv: true }));
  }
  for (const inv of DB.invoices.values()) {
    const dir = ROOT + '/الفواتير/' + (clean(supName(inv.supplierId)) || 'بدون_محل') + '/' + (inv.date || dkey(inv.created));
    (inv.media || []).forEach((m, i) => push(dir, 'فاتورة_' + (clean(inv.ref) || pad(inv.no, 3)) + '_' + pad(i + 1), EXT(m.type), { inv, m, kind: 'invoice', priv: true }));
  }
  return out;
}
/* public (customer-safe) image names for FamilySouq — no prices, no suppliers */
const publicName = (p, i, ext = 'jpg') => (clean(p.name_en || p.name) || 'product') + '_FS' + serial(p) + '_' + pad(i + 1) + '.' + ext;
function publishImages(p) { const enh = p.media.filter(m => m.kind === 'enh' && !m.skip), ph = p.media.filter(m => m.kind === 'photo' && !m.skip); const main = p.media.find(m => m.id === p.mainMedia); const list = [...(main ? [main] : []), ...enh, ...ph].filter((m, i, a) => a.findIndex(x => x.id === m.id) === i); return list.slice(0, 12) }

/* ================= Persistence helpers ================= */
async function saveProduct(p, action) {
  p.updated = Date.now();
  if (p.sync?.state === 'synced' || p.sync?.state === 'pub') { if (syncHash(p) !== p.sync.hash) p.sync.dirty = true; if (p.sync.qsig && qtySig(p) !== p.sync.qsig) p.sync.qtyDirty = true }
  DB.products.set(p.id, p); const ok = await dbPut('products', p);
  S.changesSinceBackup = (S.changesSinceBackup || 0) + 1; saveS();
  if (action) logAct(action, 'منتج ' + serial(p), p.name);
  return ok;
}
async function deleteProduct(p) {
  for (const m of [...p.media, ...(p.voice || [])]) { await dbDel('media', m.id); dropURL(m.id) }
  DB.products.delete(p.id); await dbDel('products', p.id); logAct('حذف منتج', 'منتج ' + serial(p), p.name);
}
async function saveSupplier(s) { s.updated = Date.now(); DB.suppliers.set(s.id, s); await dbPut('suppliers', s); S.changesSinceBackup++; saveS() }
async function saveSession(s) { DB.sessions.set(s.id, s); await dbPut('sessions', s) }
async function saveInvoice(i) { DB.invoices.set(i.id, i); await dbPut('invoices', i); S.changesSinceBackup++; saveS() }
function newSupplier(o = {}) { S.supSeq = (S.supSeq || 0) + 1; return { id: uuid(), code: 'SUP-' + pad(S.supSeq, 3), created: Date.now(), shop_name: '', supplier_name: '', contact_name: '', phone: '', whatsapp: '', governorate: '', wilayat: '', area: '', address: '', lat: '', lng: '', maps_url: '', front: null, supplies: '', work_hours: '', notes: '', pay_terms: '', discounts: '', opening_due: '', ...o } }
function supplierStats(id) {
  const lines = []; for (const p of DB.products.values()) for (const l of p.purchases) if (l.supplierId === id) lines.push({ p, l });
  const total = sum(lines, x => lineGross(x.l)), paid = sum(lines, x => linePaid(x.l)), s = DB.suppliers.get(id);
  return { lines, total, paid, due: Math.max(0, total - paid) + num(s?.opening_due), products: new Set(lines.map(x => x.p.id)).size, last: lines.reduce((m, x) => x.l.date > m ? x.l.date : m, '') };
}

/* ================= Sync payload (matches public.bridge_ps_sync on FamilySouq) ================= */
function syncPayload(p) {
  const c = calc(p), imgs = publishImages(p);
  return {
    entity: 'product', cid: p.id, op_key: uuid(),
    set: {
      name: p.name, name_en: p.name_en || undefined, description: [p.desc_short, p.desc].filter(Boolean).join('\n\n'), category: catName(p.cat) + (p.sub ? ' / ' + p.sub : ''),
      unit: p.purchases[0]?.unit || 'حبة', sku: p.bc_internal || ('QC-' + serial(p)), price: num(p.sell), compare_at: offerActive(p) ? num(p.sell) : undefined, brand: p.brand || undefined,
      attrs: { ...p.specs, model: p.model || undefined, origin: p.origin || undefined, maker: p.maker || undefined, keywords: p.keywords || undefined, tags: p.tags || undefined, variants: p.variants.map(v => ({ color: v.color, size: v.size, qty: num(v.qty), barcode: v.bc, price: num(v.sell) || undefined, availability: v.avail })) },
      barcode: p.bc || undefined, qty_known: Math.round(c.avail || c.qty) || undefined, status: 'draft',
      images: imgs.map((m, i) => publicName(p, i))
    },
    private: { cost: r3(c.unit), supplier_code: DB.suppliers.get(productSupplier(p))?.code, internal_note: p.notes || undefined },
    store: p.store
  };
}
function qtySig(p) { const c = calc(p); return Math.round(c.avail || c.qty) + '|' + r3(c.unit) }
function syncHash(p) { const x = syncPayload(p); delete x.op_key; delete x.set.qty_known; delete x.private; return JSON.stringify([x.set, x.private]).length + ':' + [...JSON.stringify([x.set, x.private])].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7) }

/* ================= Search ================= */
function searchText(p) {
  const s = DB.suppliers.get(productSupplier(p)), c = calc(p);
  return normName([p.name, p.name_en, p.short, p.bc, p.bc_internal, p.sku_sup, p.model, p.brand, catName(p.cat), p.sub, p.store, s?.shop_name, s?.supplier_name, s?.contact_name, colorsOf(p), sizesOf(p), p.tags, p.keywords, serial(p), 'QC-' + serial(p), 'FSQ-' + serial(p), platNo(p), productDate(p), fmt(c.lastBuy), fmt(num(p.sell)), STATUS[status(p)][0],
    ...p.purchases.map(l => DB.invoices.get(l.invoiceId)?.ref || ''), ...p.variants.map(v => v.bc)].join(' '));
}

/* ================= Lock (PIN + device biometrics) ================= */
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') }
async function setPin(pin) { S.pinSalt = uuid(); S.pinHash = pin ? await sha(S.pinSalt + pin) : ''; await saveS() }
async function checkPin(pin) { return S.pinHash && (await sha(S.pinSalt + pin)) === S.pinHash }
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function bioAvailable() { try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) } catch (e) { return false } }
async function bioRegister() {
  const cred = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'FamilySouq Quick Capture' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'admin', displayName: S.actor }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' }, timeout: 60000 } });
  S.bioId = b64u(cred.rawId); await saveS();
}
async function bioUnlock() {
  if (!S.bioId) return false;
  try { await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64u(S.bioId) }], userVerification: 'required', timeout: 60000 } }); return true } catch (e) { return false }
}
