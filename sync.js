/* FamilySouq Quick Capture — live sync with FamilySouq Online through the fsqc-sync edge function.
   Each product keeps one fixed id (cid) and one pending op_key: a retry after a cut connection repeats the same
   operation, which the server answers once — so nothing is created twice, and a finished product is never re-sent. */
'use strict';
S.platform = { url: 'https://lvupksocgkcshrssvnaf.supabase.co', fn: 'fsqc-sync', key: '', pubMode: 'draft', autoSync: true, map: {}, ...S.platform };
/* (1.4.0) the platform's private stores are learned from the platform itself: a store added there appears here by itself */
const PS_DEF = [{ ps: 1, name: 'نَسْج' }, { ps: 2, name: 'ROSÉA' }, { ps: 3, name: 'CELORA' }];
const PS_STORES = PS_DEF.slice();
function psApply() { const l = Array.isArray(S.platform.psList) && S.platform.psList.length ? S.platform.psList : PS_DEF; if (l !== PS_STORES && JSON.stringify(l) !== JSON.stringify(PS_STORES)) PS_STORES.splice(0, PS_STORES.length, ...l) }
async function psLearn(stores) {
  const list = (stores || []).filter(s => s && num(s.ps_id) > 0).map(s => ({ ps: num(s.ps_id), name: String(s.name || ('متجر ' + s.ps_id)).trim() }));
  if (!list.length) return [];
  S.platform.psList = list; psApply(); const added = [];
  for (const x of list) if (!S.stores.some(n => normName(n) === normName(x.name))) { S.stores.push(x.name); added.push(x.name) }
  S.platform.psAt = Date.now(); await saveS(); return added;
}
async function refreshStores(force) {
  if (!S.platform.key || !navigator.onLine) return;
  if (!force && Date.now() - (S.platform.psAt || 0) < 10 * 60 * 1000) return;
  try { const r = await api('ping'); if (r.ok) { const added = await psLearn(r.stores); if (added.length) { UI.toast('متجر جديد من المنصة: ' + added.join('، ') + ' — تجده الآن في قائمة المتاجر', 5000); if (typeof refresh === 'function') refresh() } } } catch (e) { }
}
function psFor(p) {
  psApply();
  const m = S.platform.map?.[p.store]; if (m) return num(m);
  const hit = PS_STORES.find(x => normName(x.name) === normName(p.store)); return hit ? hit.ps : 0;
}
const SYNC = { busy: false, done: 0, total: 0, msg: '', timer: null };
async function api(op, body = {}) {
  const u = S.platform.url.replace(/\/+$/, '') + '/functions/v1/' + S.platform.fn;
  const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-fsqc-key': S.platform.key || '' }, body: JSON.stringify({ op, actor: S.actor, ...body }) });
  let j = null; try { j = await r.json() } catch (e) { }
  if (r.status === 401) { const e = new Error('auth'); e.fatal = true; throw e }
  if (r.status === 503 && j?.error === 'not_configured') { const e = new Error('not_configured'); e.fatal = true; throw e }
  if (!j) { const e = new Error('http ' + r.status); e.net = r.status >= 500 || r.status === 0; throw e }
  return j;
}
const blobB64 = b => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1]); f.onerror = rej; f.readAsDataURL(b) });
const ERRS = { name: 'اسم المنتج قصير أو فارغ', price: 'سعر البيع غير صالح', perm: 'لا توجد صلاحية', id: 'المنتج المرتبط غير موجود في هذا المتجر', entity: 'نوع غير مدعوم', busy: 'العملية قيد التنفيذ — ستُعاد المحاولة', duplicate: 'مورد مكرر', supplier_wait: 'بانتظار المورد' };

ACT.platTest = async () => {
  const el = $('#platRes'); el.textContent = 'جارٍ الاتصال…';
  try { const r = await api('ping'); let added = []; if (r.ok) added = await psLearn(r.stores);
    el.innerHTML = r.ok ? `✓ متصل بالسوق العائلي · المتاجر: ${r.stores.map(s => esc(s.name)).join('، ')}${added.length ? ` · <b>أُضيف إلى متاجرك: ${added.map(esc).join('، ')}</b>` : ''}` : 'تعذّر: ' + esc(r.error) }
  catch (e) { el.innerHTML = `<span class="neg">${e.message === 'auth' ? 'المفتاح غير صحيح' : e.message === 'not_configured' ? 'لم يُضبط FSQC_KEY في Supabase بعد' : 'تعذّر الوصول للمنصة — تحقق من الإنترنت'}</span>` }
};

async function syncSupplier(id, ps) {
  const s = DB.suppliers.get(id); if (!s) return '';
  s.remote = s.remote || {}; if (s.remote[ps]) return s.remote[ps];
  s.cids = s.cids || {}; s.ops = s.ops || {};
  const cid = s.cids[ps] || (s.cids[ps] = ps === 1 ? s.id : uuid()); const op_key = s.ops[ps] || (s.ops[ps] = uuid()); await saveSupplier(s);
  const set = { shop_name: s.shop_name || 'محل بدون اسم', contact_name: s.contact_name || s.supplier_name || undefined, phone: s.phone || undefined, whatsapp: s.whatsapp || undefined, city: s.wilayat || s.governorate || undefined, address: [s.area, s.address].filter(Boolean).join('، ') || undefined, lat: s.lat || undefined, lng: s.lng || undefined, maps_url: /^https:\/\//.test(s.maps_url) ? s.maps_url : undefined, supplies: s.supplies || undefined, work_hours: s.work_hours || undefined, agreed_prices: [s.pay_terms, s.discounts].filter(Boolean).join(' · ') || undefined, notes: s.notes || undefined };
  const r = await api('sync', { ps, payload: { entity: 'supplier', cid, op_key, set } });
  if (r.ok) { s.remote[ps] = r.sid; s.code_remote = r.record?.code; delete s.ops[ps]; await saveSupplier(s); return r.sid }
  if (r.error === 'duplicate' && r.existing?.id) { s.remote[ps] = r.existing.id; delete s.ops[ps]; await saveSupplier(s); await syncLog({ msg: `ربط المورد «${s.shop_name}» بالمورد الموجود ${r.existing.code || ''}` }); return r.existing.id }
  delete s.ops[ps]; await saveSupplier(s); return '';
}
function buildAttrs(p) {
  const a = {}; for (const [k, v] of Object.entries(p.specs || {})) if (v !== '' && v != null && /^[a-z][a-z0-9_]{0,40}$/.test(k)) a[k] = typeof v === 'number' ? v : String(v);
  const cols = [...new Set(p.variants.map(v => v.color).filter(Boolean))], sizes = [...new Set(p.variants.map(v => v.size).filter(Boolean))];
  if (cols.length) a.color = cols; if (sizes.length) a[sizes.every(x => /^\d+$/.test(x)) ? 'size_num' : 'size_letter'] = sizes;
  if (p.variants.length) a.variant_stock = p.variants.map(v => [v.color, v.size].filter(Boolean).join(' / ') + ': ' + fmt(num(v.qty)) + (num(v.sell) ? ' · ' + fmt(num(v.sell)) : '') + (v.avail && v.avail !== 'متوفر' ? ' · ' + v.avail : ''));
  if (p.origin) a.origin = p.origin; if (p.model) a.model = p.model; if (p.maker) a.maker = p.maker; if (p.keywords) a.keywords = p.keywords.split(/[،,]/).map(x => x.trim()).filter(Boolean); if (p.tags) a.tags = p.tags.split(/[،,]/).map(x => x.trim()).filter(Boolean);
  return a;
}
async function syncOne(p) {
  const ps = psFor(p); if (!ps) return fail(p, 'المتجر «' + (p.store || 'بدون متجر') + '» غير مربوط بمتجر في المنصة — اربطه من الإعدادات', true);
  const c = calc(p), qtyOnly = !!p.sync.sid && p.sync.qtyDirty && !p.sync.dirty;
  // 1) a new product: ask the platform first whether it already has it
  if (!p.sync.sid && !p.sync.link && !p.sync.skipCheck) {
    const r = await api('check', { ps, name: p.name, bc: p.bc, sku: p.sku_sup });
    const m = [...(r.certain || []), ...(r.high || [])];
    if (m.length) { p.sync.dups = m.slice(0, 3).map(x => ({ uid: x.uid, name: x.name, code: x.id, price: x.price, why: x.reason })); return fail(p, 'يوجد منتج مشابه في السوق: ' + m.slice(0, 2).map(x => x.name + ' (' + x.id + ')').join('، ') + ' — افتح المنتج لتختار الربط أو الإنشاء', true) }
  }
  // 2) supplier (admin-only tables)
  const supId = productSupplier(p); const supRemote = supId && !qtyOnly ? await syncSupplier(supId, ps) : '';
  // 3) images — each uploaded once; the URL is kept so a retry resumes where it stopped
  const urls = [];
  if (!qtyOnly) for (const meta of publishImages(p)) {
    const m = p.media.find(x => x.id === meta.id); if (!m) continue;
    if (!m.url) { const rec = await dbGet('media', m.id); if (!rec?.blob) continue; SYNC.msg = `رفع صور «${p.name}»…`; drawProg(); const r = await api('upload', { type: 'image/jpeg', data: await blobB64(rec.blob) }); if (!r.ok) return fail(p, 'تعذّر رفع الصورة'); m.url = r.url; await saveProduct(p) }
    urls.push(m.url);
  }
  // 4) the product itself — data and quantities are sent separately
  const off = offerActive(p);
  const set = qtyOnly ? { qty_known: Math.round(c.avail || c.qty), cost: r3(c.unit) } : {
    name: p.name, name_en: p.name_en || '', description: [p.desc_short, p.desc].filter(Boolean).join('\n\n'), category: catName(p.cat) + (p.sub ? ' / ' + p.sub : ''),
    unit: p.purchases[0]?.unit || 'حبة', sku: p.bc_internal || ('QC-' + serial(p)), price: off ? num(p.offer) : num(p.sell), compare_at: off ? num(p.sell) : null, brand: p.brand || '',
    attrs: buildAttrs(p), barcode: p.bc || '', qty_known: Math.round(c.avail || c.qty) || null, images: urls,
    cost: c.unit ? r3(c.unit) : null, internal_note: p.notes || '', ...(supRemote ? { supplier_id: supRemote } : {}),
    ...(!p.sync.sid ? { status: S.platform.pubMode === 'active' ? 'active' : 'draft' } : p.sync.wantPub ? { status: 'active' } : {})
  };
  const cid = p.sync.link || p.id; if (!p.sync.op) { p.sync.op = uuid(); await saveProduct(p) }
  const base = {}; for (const k of Object.keys(set)) if (p.sync.base && k in p.sync.base) base[k] = p.sync.base[k];
  SYNC.msg = `إرسال «${p.name}»…`; drawProg();
  const r = await api('sync', { ps, payload: { entity: 'product', cid, op_key: p.sync.op, base, set } });
  if (!r.ok) { if (r.error === 'busy') { p.sync.err = ERRS.busy; await saveProduct(p); return 'retry' } return fail(p, ERRS[r.error] || ('رفضت المنصة: ' + (r.error || r.detail || 'غير معروف')), true) }
  const pub = (r.record?.status || set.status) === 'active';
  p.sync = { ...p.sync, state: pub ? 'pub' : 'synced', sid: r.sid, ps, at: Date.now(), err: '', op: '', dirty: false, qtyDirty: false, wantPub: false, dups: null, base: { ...(p.sync.base || {}), ...set }, code: r.record?.code || p.sync.code, internal: r.record?.internal_code || p.sync.internal, conflicts: r.conflicts?.length ? r.conflicts : null };
  p.sync.hash = syncHash(p); p.sync.qsig = qtySig(p); await saveProduct(p, pub ? 'نشر في السوق' : 'مزامنة');
  if (r.conflicts?.length) await syncLog({ msg: `تعارض في «${p.name}»: ${r.conflicts.map(x => x.field).join('، ')} — تم اعتماد نسختك والاحتفاظ بالسابقة في سجل المنصة` });
  return 'ok';
}
async function fail(p, msg, clearOp) { p.sync.state = 'failed'; p.sync.err = msg; if (clearOp) p.sync.op = ''; await saveProduct(p, 'فشل مزامنة'); return 'failed' }
function drawProg() { const el = $('#syprog'); if (!el) return; el.hidden = !SYNC.busy; el.querySelector('i').style.width = (SYNC.total ? Math.round(SYNC.done / SYNC.total * 100) : 0) + '%'; el.querySelector('small').textContent = SYNC.msg }
async function syncNow(manual) {
  if (SYNC.busy || !S.platform.key) { if (manual && !S.platform.key) UI.toast('أدخل مفتاح المزامنة من الإعدادات'); return }
  await refreshStores(manual);
  if (!manual && !S.platform.autoSync) return;
  if (!navigator.onLine) { if (manual) UI.toast('لا يوجد اتصال — ستتم المزامنة تلقائياً عند عودة الإنترنت'); return }
  const list = [...DB.products.values()].filter(p => p.sync?.state === 'queued').sort((a, b) => (a.sync.qAt || 0) - (b.sync.qAt || 0)); if (!list.length) return;
  clearTimeout(SYNC.timer); Object.assign(SYNC, { busy: true, done: 0, total: list.length, msg: 'بدء المزامنة…' }); drawProg(); netDot();
  let ok = 0, bad = 0, stop = '';
  for (const p of list) {
    try { const r = await syncOne(p); if (r === 'ok') ok++; else if (r === 'failed') bad++; else { stop = 'busy'; } }
    catch (e) { if (e.fatal) { stop = e.message; break } stop = 'net'; p.sync.err = 'انقطع الاتصال — ستُستكمل من هذه النقطة'; await saveProduct(p); break }
    SYNC.done++; drawProg();
  }
  SYNC.busy = false; SYNC.msg = '';
  const summary = `مزامنة: ${ok} نجح${bad ? ' · ' + bad + ' يحتاج مراجعة' : ''}${stop === 'net' ? ' · توقفت بسبب الاتصال وستُستأنف' : stop === 'auth' ? ' · مفتاح المزامنة غير صحيح' : stop === 'not_configured' ? ' · لم يُضبط المفتاح في Supabase' : ''}`;
  await syncLog({ msg: summary }); UI.toast(summary, 4000); netDot();
  if (stop === 'net' || stop === 'busy') SYNC.timer = setTimeout(() => syncNow(), 60000);
  if (ok) setTimeout(() => pullStatus(true), 1500);
  if (VIEW === 'sync' || VIEW === 'home') refresh();
}
/* (1.4.1) after approval in «إدارة أعمالي» (متجري الخاص ← 📷 للاعتماد) the phone learns it by itself:
   «بانتظار الاعتماد» becomes «تم النشر»; a rejected product (archived there) comes back here to be reviewed. Read-only. */
async function pullStatus(quiet) {
  if (!S.platform.key || !navigator.onLine) return;
  const P = [...DB.products.values()].filter(p => p.sync?.sid && ['synced', 'pub'].includes(p.sync.state)); if (!P.length) return;
  let r; try { r = await api('status', { ids: P.map(p => p.sync.sid).slice(0, 300) }) } catch (e) { return }
  if (!r?.ok) return; const by = new Map(r.l.map(x => [x.id, x.status])); let pub = 0, back = 0;
  for (const p of P) {
    const st = by.get(p.sync.sid); if (!st || st === p.sync.remote) continue; p.sync.remote = st;
    if (st === 'active' && p.sync.state !== 'pub') { p.sync.state = 'pub'; p.sync.pubAt = Date.now(); pub++; await saveProduct(p, 'اعتُمد ونُشر في السوق') }
    else if (st === 'draft' && p.sync.state === 'pub') { p.sync.state = 'synced'; await saveProduct(p) }
    else if (st === 'archived') { p.sync.state = 'failed'; p.sync.err = 'رُفض في «إدارة أعمالي» (نُقل للأرشيف هناك) — عدّله وأعد إرساله أو أرشفه هنا'; back++; await saveProduct(p, 'رُفض في إدارة أعمالي') }
    else await dbPut('products', p);
  }
  if ((pub || back) && !quiet) UI.toast((pub ? `✅ اعتُمد ونُشر ${pub} منتج في السوق العائلي` : '') + (pub && back ? ' · ' : '') + (back ? `${back} رُفض — راجعه في المزامنة` : ''), 4500);
  if ((pub || back) && ['sync', 'home', 'products'].includes(VIEW)) refresh();
}
setTimeout(() => pullStatus(), 4500);
addEventListener('online', () => setTimeout(() => pullStatus(), 2000));
/* duplicate found on the platform: link to it (update) or create a separate product */
ACT.syLink = async a => { E.sync.link = a.dataset.uid; E.sync.sid = ''; E.sync.skipCheck = true; E.sync.state = 'queued'; E.sync.err = ''; E.sync.op = ''; E.sync.dups = null; await saveProduct(E, 'ربط بمنتج في السوق'); renderEd(); syncNow(true) };
ACT.syNew = async () => { E.sync.skipCheck = true; E.sync.state = 'queued'; E.sync.err = ''; E.sync.dups = null; await saveProduct(E); renderEd(); syncNow(true) };
/* learn new private stores soon after opening and whenever the connection returns */
addEventListener('online', () => refreshStores());
setTimeout(() => { psApply(); refreshStores() }, 3000);
ACT.syPub = async () => { E.sync.wantPub = true; E.sync.dirty = true; await queueForSync([E]); renderEd() };
