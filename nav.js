/* FamilySouq Quick Capture — navigation & browsing (v1.3.0)
   Native-app feel: fixed pages (no accidental zoom), a real back stack (phone back button and edge swipe),
   swipe between tabs, pull to refresh with connection/sync status, remembered scroll and last screen,
   a photo viewer with pinch / double-tap zoom and swipe between photos, text size, guided tour and help. */
'use strict';
const TABS = ['home', 'products', 'capture', 'reports', 'more'];
const NAV = { depth: 0, scroll: {}, anim: '' };
const PARENT = { ai: 'more', sessions: 'more', suppliers: 'more', invoices: 'more', folders: 'more', sync: 'more', settings: 'more', log: 'settings' };
S.zoom = S.zoom || 1;

/* ---------- fixed pages: no pinch / double-tap zoom on the app itself ---------- */
document.addEventListener('gesturestart', e => { if (!e.target.closest('.zv')) e.preventDefault() }, { passive: false });
document.addEventListener('gesturechange', e => { if (!e.target.closest('.zv')) e.preventDefault() }, { passive: false });
document.addEventListener('touchmove', e => { if (e.touches.length > 1 && !e.target.closest('.zv')) e.preventDefault() }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => { const t = Date.now(); if (t - lastTouchEnd < 300 && !e.target.closest('input,textarea,select,.zv')) e.preventDefault(); lastTouchEnd = t }, { passive: false });
function applyZoom() { document.documentElement.style.setProperty('--z', S.zoom || 1) }

/* ---------- back stack: every screen is a history entry ---------- */
const _go = go;
go = function (v, arg, o = {}) {
  if (VIEW && !o.pop) NAV.scroll[VIEW + ':' + (VIEWARG ?? '')] = scrollY;
  const from = TABS.indexOf(VIEW), to = TABS.indexOf(v);
  NAV.anim = o.pop ? 'back' : (from >= 0 && to >= 0 ? (to > from ? 'next' : 'prev') : 'fwd');
  _go(v, arg);
  const st = { view: v, arg: arg ?? null };
  if (o.replace || !history.state?.view) history.replaceState(st, '');
  else if (!o.pop && !(history.state.view === v && history.state.arg === st.arg)) { history.pushState(st, ''); NAV.depth++ }
  const m = $('#main'); m.classList.remove('an-next', 'an-prev', 'an-back', 'an-fwd'); void m.offsetWidth; m.classList.add('an-' + NAV.anim);
  if (o.pop) { const y = NAV.scroll[v + ':' + (arg ?? '')]; if (y) requestAnimationFrame(() => scrollTo(0, y)) }
  $('#hver').hidden = v !== 'home';
  if (NAV.ready && TABS.includes(v)) kvSet('ui', { view: v === 'capture' ? 'home' : v, PF: { st: PF.st, mode: PF.mode, sort: PF.sort, store: PF.store, sup: PF.sup, cat: PF.cat } });
};
window.onNavPop = st => { if ($('#tour')) return; NAV.depth = Math.max(0, NAV.depth - 1); go(st.view, st.arg ?? undefined, { pop: true }) };
ACT.goBack = () => { if (NAV.depth > 0) history.back(); else go(PARENT[VIEW] || 'home') };
$('#htitle').addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));

/* ---------- gestures: edge swipe = back, horizontal swipe = next/previous tab ---------- */
(() => {
  let s = null;
  const scrollerX = el => { for (let n = el; n && n !== document.body; n = n.parentElement) { if (n.matches?.('input,textarea,select,canvas,.zv,.gal,.hscroll,.chips,.scroll,.dthumbs,.crumbs,table')) return true; const cs = getComputedStyle(n); if (/(auto|scroll)/.test(cs.overflowX) && n.scrollWidth > n.clientWidth + 4) return true } return false };
  addEventListener('touchstart', e => { if (e.touches.length !== 1 || $('.dlg') || $('#tour')) { s = null; return } const t = e.touches[0]; s = { x: t.clientX, y: t.clientY, t: Date.now(), edge: t.clientX > innerWidth - 26 ? 'r' : t.clientX < 26 ? 'l' : '', scroller: scrollerX(e.target) } }, { passive: true });
  addEventListener('touchend', e => {
    if (!s) return; const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y, dt = Date.now() - s.t; const st = s; s = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * .6 || dt > 700) return;
    if ((st.edge === 'r' && dx < 0) || (st.edge === 'l' && dx > 0)) { navigator.vibrate?.(8); if ($('.sheet')) history.back(); else if (!TABS.includes(VIEW)) ACT.goBack(); return }
    if ($('.sheet') || st.scroller || !TABS.includes(VIEW)) return;
    const i = TABS.indexOf(VIEW), j = i + (dx > 0 ? 1 : -1); // RTL: finger moving right reveals the next tab
    if (j >= 0 && j < TABS.length) { navigator.vibrate?.(6); go(TABS[j]) }
  }, { passive: true });
})();

/* ---------- pull to refresh, with connection and sync status ---------- */
(() => {
  const el = document.createElement('div'); el.id = 'ptr'; el.innerHTML = `${ic('sync', 20)}<span>اسحب للتحديث</span>`; document.body.appendChild(el);
  let y0 = null, d = 0;
  addEventListener('touchstart', e => { y0 = scrollY <= 0 && !$('.sheet') && !$('.dlg') && e.touches.length === 1 && !e.target.closest('input,textarea,select,canvas') ? e.touches[0].clientY : null; d = 0 }, { passive: true });
  addEventListener('touchmove', e => { if (y0 === null) return; d = e.touches[0].clientY - y0; if (d <= 0 || scrollY > 0) { el.style.transform = ''; el.classList.remove('show'); return } const p = Math.min(d, 110); el.classList.add('show'); el.style.transform = `translate(-50%,${p * .7}px) rotate(${p * 3}deg)`; el.querySelector('span').textContent = d > 75 ? 'أفلت للتحديث' : 'اسحب للتحديث' }, { passive: true });
  addEventListener('touchend', async () => { if (y0 === null) return; y0 = null; if (d > 75) { el.classList.add('spin'); el.querySelector('span').textContent = 'جارٍ التحديث…'; await refreshAll(); el.classList.remove('spin') } el.style.transform = ''; el.classList.remove('show') });
})();
async function refreshAll() {
  netDot();
  const q = [...DB.products.values()].filter(p => p.sync?.state === 'queued').length;
  if (S.platform.key && navigator.onLine && q) await syncNow(true);
  if (typeof pullStatus === 'function') await pullStatus();
  refresh(); UI.toast(statusText(), 2200);
}
function statusText() {
  const q = [...DB.products.values()].filter(p => p.sync?.state === 'queued').length, f = [...DB.products.values()].filter(p => p.sync?.state === 'failed').length;
  return (navigator.onLine ? 'متصل بالإنترنت' : 'بدون إنترنت — كل شيء محفوظ على الهاتف') + (S.platform.key ? '' : ' · الربط بالسوق غير مُعدّ') + (q ? ` · ${q} في انتظار المزامنة` : '') + (f ? ` · ${f} يحتاج مراجعة` : '') + (SYNC.busy ? ' · المزامنة جارية' : '');
}
/* richer status pill in the header (tap → sync screen) */
netDot = function () {
  const d = $('#net'); if (!d) return; const q = [...DB.products.values()].filter(p => p.sync?.state === 'queued').length;
  d.className = 'net ' + (SYNC?.busy ? 'busy' : navigator.onLine ? 'on' : 'off');
  d.querySelector('span').textContent = SYNC?.busy ? 'مزامنة…' : !navigator.onLine ? 'بدون اتصال' : q ? q + ' بانتظار' : 'متصل';
  d.title = statusText();
};
$('#net').addEventListener('click', () => go('sync'));

/* ---------- photo viewer: pinch / double-tap zoom, pan, swipe between photos ---------- */
function openViewer(items, start = 0, extra) {
  let i = start, sc = 1, tx = 0, ty = 0; const P = new Map(); let pinch = null, pan = null, lastTap = 0, swipe = null;
  const s = UI.sheet(`<div class="edh"><button class="ib" data-act="close" aria-label="إغلاق">✕</button><div class="edt"><b id="vwT"></b><small id="vwN"></small></div><button class="ib" id="vwOut" aria-label="تصغير">−</button><button class="ib" id="vwIn" aria-label="تكبير">+</button></div>
    <div class="zv" id="zv"><div class="zvi" id="zvi"></div></div>
    <div class="vwb"><button class="btn" id="vwPrev" aria-label="السابقة">→</button><div id="vwX" class="row"></div><button class="btn" id="vwNext" aria-label="التالية">←</button></div>`, 'dark viewer2');
  const zv = $('#zv', s), box = $('#zvi', s);
  const apply = (anim) => { const r = zv.getBoundingClientRect(), mx = Math.max(0, (sc - 1) * r.width / 2), my = Math.max(0, (sc - 1) * r.height / 2); tx = Math.min(mx, Math.max(-mx, tx)); ty = Math.min(my, Math.max(-my, ty)); const el = box.firstElementChild; if (!el) return; el.style.transition = anim ? 'transform .2s' : 'none'; el.style.transform = `translate(${tx}px,${ty}px) scale(${sc})` };
  const show = async () => {
    const it = items[i]; sc = 1; tx = ty = 0; const url = it.url || await mediaURL(it.id);
    box.innerHTML = it.kind === 'video' ? `<video src="${url}" controls playsinline></video>` : it.kind === 'audio' ? `<audio src="${url}" controls></audio>` : it.type === 'application/pdf' ? `<a class="btn pri" href="${url}" target="_blank" rel="noopener">فتح ملف PDF</a>` : `<img src="${url}" alt="" draggable="false">`;
    $('#vwT', s).textContent = it.title || ''; $('#vwN', s).textContent = items.length > 1 ? `${i + 1} من ${items.length}` : (it.sub || '');
    $('#vwPrev', s).disabled = i === 0; $('#vwNext', s).disabled = i === items.length - 1; $('#vwPrev', s).hidden = $('#vwNext', s).hidden = items.length < 2;
    $('#vwX', s).innerHTML = ''; if (extra) extra(it, $('#vwX', s));
  };
  const zoomAt = (k, cx, cy) => { const r = zv.getBoundingClientRect(), ns = Math.min(5, Math.max(1, sc * k)); if (cx != null) { const ox = cx - r.left - r.width / 2, oy = cy - r.top - r.height / 2; tx = ox - (ox - tx) * ns / sc; ty = oy - (oy - ty) * ns / sc } sc = ns; if (sc === 1) tx = ty = 0; apply(true) };
  const nav = d => { const j = i + d; if (j < 0 || j >= items.length) return; i = j; show(); navigator.vibrate?.(5) };
  zv.addEventListener('pointerdown', e => {
    zv.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (P.size === 2) { const [a, b] = [...P.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), sc, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; pan = swipe = null }
    else if (P.size === 1) { if (Date.now() - lastTap < 280) { sc > 1 ? (sc = 1, tx = ty = 0, apply(true)) : zoomAt(2.5, e.clientX, e.clientY); lastTap = 0; return } lastTap = Date.now(); if (sc > 1) pan = { x: e.clientX, y: e.clientY, tx, ty }; else swipe = { x: e.clientX, y: e.clientY } }
  });
  zv.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId)) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y); sc = Math.min(5, Math.max(1, pinch.sc * d / pinch.d)); apply() }
    else if (pan) { tx = pan.tx + e.clientX - pan.x; ty = pan.ty + e.clientY - pan.y; apply() }
    else if (swipe && box.firstElementChild) box.firstElementChild.style.transform = `translateX(${(e.clientX - swipe.x) * .6}px)`;
  });
  const up = e => {
    P.delete(e.pointerId); if (P.size < 2) pinch = null;
    if (swipe && P.size === 0) { const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null; if (Math.abs(dx) > 60 && Math.abs(dy) < 80) nav(dx > 0 ? 1 : -1); else if (dy > 120 && Math.abs(dx) < 60) history.back(); else apply(true) }
    if (P.size === 0) { pan = null; if (sc < 1.05) { sc = 1; tx = ty = 0; apply(true) } }
  };
  zv.addEventListener('pointerup', up); zv.addEventListener('pointercancel', up);
  zv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY) }, { passive: false });
  $('#vwIn', s).onclick = () => zoomAt(1.5); $('#vwOut', s).onclick = () => zoomAt(1 / 1.5);
  $('#vwPrev', s).onclick = () => nav(-1); $('#vwNext', s).onclick = () => nav(1);
  s.tabIndex = -1; s.addEventListener('keydown', e => { if (e.key === 'ArrowRight') nav(-1); if (e.key === 'ArrowLeft') nav(1) }); s.focus();
  show(); return s;
}
ACT.mView = async a => {
  const list = E.media.filter(m => ['photo', 'enh', 'video'].includes(m.kind)); const i = Math.max(0, list.findIndex(m => m.id === a.dataset.mid));
  openViewer(list.map(m => ({ id: m.id, kind: m.kind, title: m.kind === 'enh' ? 'صورة محسّنة' : m.kind === 'video' ? 'فيديو' : (m.id === E.mainMedia ? 'الصورة الرئيسية' : 'صورة') })), i, async (it, bar) => {
    const rec = await dbGet('media', it.id); if (rec?.orig) bar.innerHTML = `<button class="btn sm" data-act="mRestore" data-mid="${it.id}">استرجاع الأصلية</button>`;
    if (it.kind !== 'video' && it.id !== E.mainMedia) bar.insertAdjacentHTML('beforeend', `<button class="btn sm" data-act="vwMain" data-mid="${it.id}">جعلها الرئيسية</button>`);
  });
};
ACT.vwMain = async a => { E.mainMedia = a.dataset.mid; await saveProduct(E); a.remove(); UI.toast('أصبحت الصورة الرئيسية ✓'); renderEd() };
/* tapping a picture anywhere opens it in the viewer */
document.addEventListener('click', e => {
  const g = e.target.closest('#edw .gi'); if (g && !e.target.closest('.gb')) { e.preventDefault(); ACT.mView(g); return }
  const d = e.target.closest('#dthumbs .dt img'); if (d) { const ph = D.media.filter(m => m.kind === 'photo' || m.kind === 'video'); openViewer(ph.map(m => ({ id: m.id, kind: m.kind, title: 'مسودة المنتج' })), [...$$('#dthumbs .dt img')].indexOf(d)); return }
}, true);
ACT.fOpen = async a => {
  const idx = buildFileIndex(), base = idx.find(x => x.path === a.dataset.path); if (!base) return;
  const sib = (FQ ? idx.filter(f => normName(f.path).includes(normName(FQ))) : idx.filter(f => f.dir === base.dir));
  openViewer(sib.map(f => ({ id: f.m.id, kind: f.kind === 'video' || f.kind === 'audio' ? f.kind : 'photo', type: f.m.type, title: f.fn, sub: f.dir.replace(ROOT + '/', ''), f })), Math.max(0, sib.indexOf(base)), (it, bar) => {
    const f = it.f; bar.innerHTML = (f.p ? `<button class="btn sm pri" data-act="fProd" data-id="${f.p.id}">فتح المنتج</button><button class="btn sm" data-act="fRename" data-id="${f.p.id}">تعديل الاسم</button>` : '') + `<button class="btn sm" data-act="fSave" data-path="${esc(f.path)}">حفظ الملف</button>`;
  });
};

/* ---------- long-press a product card = select it (like the iPhone) ---------- */
(() => {
  let t = null, fired = false;
  document.addEventListener('pointerdown', e => { const c = e.target.closest('#plist .pc, #plist tr[data-id]'); if (!c || VIEW !== 'products') return; fired = false; t = setTimeout(() => { fired = true; navigator.vibrate?.(15); PF.selMode = true; PF.sel.add(c.dataset.id); go('products', undefined, { replace: true }) }, 520) });
  ['pointerup', 'pointercancel', 'pointermove'].forEach(ev => document.addEventListener(ev, e => { if (ev === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return; clearTimeout(t) }));
  document.addEventListener('click', e => { if (fired && e.target.closest('#plist')) { e.stopPropagation(); e.preventDefault(); fired = false } }, true);
})();

/* ---------- keyboard: "Next" moves to the next field, Enter in the last one saves ---------- */
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'search') return;
  const form = e.target.closest('#qform'); if (!form) return; e.preventDefault();
  const f = $$('input:not([type=hidden]),select,textarea', form).filter(x => x.offsetParent); const i = f.indexOf(e.target);
  if (i >= 0 && i < f.length - 1 && f[i + 1].tagName !== 'TEXTAREA') f[i + 1].focus(); else quickSave('next');
});

/* ---------- text size ---------- */
ACT.zoomTxt = async a => { const steps = [.9, 1, 1.1, 1.2, 1.3]; let k = steps.indexOf(S.zoom); if (k < 0) k = 1; k = Math.min(steps.length - 1, Math.max(0, k + (+a.dataset.d))); S.zoom = steps[k]; applyZoom(); await saveS(); const el = $('#zoomv'); if (el) el.textContent = Math.round(S.zoom * 100) + '%' };

/* ---------- help for every screen + guided tour + what's new ---------- */
const HELP = {
  home: ['الزر الكبير «تصوير سريع» يفتح الكاميرا مباشرة.', 'اضغط على أي رقم في الإحصائيات لعرض تلك المنتجات.', 'اسحب الشاشة للأسفل للتحديث ومعرفة حالة الاتصال والمزامنة.', 'اسحب يميناً أو يساراً للتنقل بين الصفحات السفلية.'],
  capture: ['ابدأ «جلسة تسوق» مرة واحدة لكل محل، فتُربط كل المنتجات به تلقائياً.', 'صوّر المنتج، ثم اكتب السعر والكمية — أو اضغط الأزرار السريعة.', 'زر «التالي» في لوحة المفاتيح ينقلك للخانة التالية، وآخر خانة تحفظ مباشرة.', 'كل صورة تُحفظ فور التقاطها؛ لن تضيع حتى لو أُغلق التطبيق.', 'اضغط على الصورة المصغرة لعرضها بالحجم الكامل وتكبيرها.'],
  products: ['ابحث بأي شيء: الاسم، الباركود، المحل، الفاتورة، اللون، السعر أو الرقم.', 'اضغط مطولاً على منتج لتحديده، ثم حدد غيره لتطبيق سعر أو تصنيف دفعة واحدة.', 'غيّر طريقة العرض: صور، قائمة، أو جدول.', 'الفلتر والترتيب يُحفظان حتى في المرة القادمة.'],
  reports: ['اختر الفترة من الأعلى: اليوم، الأسبوع، الشهر، السنة.', 'صدّر إلى Excel أو اطبع PDF أو شارك الملخص عبر واتساب.', 'اضغط على أي سطر في سجل المشتريات لفتح المنتج.'],
  more: ['من هنا تصل للجلسات والموردين والفواتير والمجلدات والمزامنة والإعدادات.'],
  sessions: ['أوقف الجلسة مؤقتاً إذا خرجت من المحل وستكملها لاحقاً.', 'صوّر الفاتورة وستتم مطابقتها مع منتجات الجلسة.', '«توزيع مصاريف النقل» يضيفها لتكلفة كل منتج.'],
  suppliers: ['احفظ موقع المحل وأنت داخله بزر «حفظ موقعي الحالي».', 'يظهر لكل مورد إجمالي المشتريات والمبلغ المستحق له.'],
  invoices: ['صوّر الفاتورة أو ارفع PDF، ثم «استخراج البيانات بالذكاء الاصطناعي».', 'التطبيق ينبهك إذا اختلف إجمالي الفاتورة عن المنتجات المسجلة.'],
  folders: ['الصور مسماة ومرتبة تلقائياً حسب المحل والتاريخ والمتجر.', 'اضغط على صورة لعرضها، واسحب يميناً ويساراً للتنقل، وقرّب بإصبعين أو بضغطتين.', '«تصدير ZIP» يحفظ المجلدات بأسمائها في تطبيق الملفات.'],
  sync: ['المنتجات «جاهزة للمزامنة» بعد مراجعتها واعتمادها.', 'بعد الإرسال يصل المنتج كمسودة إلى «إدارة أعمالي» ← متجري الخاص ← «📷 للاعتماد». عند اعتماده هناك يتحول هنا تلقائياً إلى «تم النشر».', 'إذا انقطع الاتصال تُستكمل المزامنة تلقائياً من نفس النقطة.', 'المنتج الذي سبق إرساله يُحدَّث ولا يتكرر.'],
  settings: ['من «حجم الخط» تكبّر أو تصغّر نصوص التطبيق.', 'خذ نسخة احتياطية بانتظام، وبها تنقل بياناتك لهاتف جديد.'],
  ai: ['التحليل يقترح فقط — لا يُعتمد شيء قبل موافقتك.', 'مقارنة الصور تعمل بدون إنترنت وتكشف المنتجات المكررة.']
};
ACT.help = () => UI.dialog('مساعدة — ' + (TITLES[VIEW] || ''), `<ul class="helpl">${(HELP[VIEW] || HELP.home).map(t => `<li>${esc(t)}</li>`).join('')}</ul><p class="hint">في أي شاشة: السحب من حافة الشاشة يرجعك للخلف، والسحب للأسفل يحدّث.</p>`, [{ label: 'الجولة التعريفية', v: 'tour' }, { label: 'حسناً', v: null, cls: 'pri' }]).then(v => v === 'tour' && showTour());
const TOUR = [
  ['cam', 'صوّر بسرعة', 'افتح التطبيق، اضغط «تصوير سريع»، اكتب السعر والكمية، ثم «حفظ وتصوير التالي». البيانات الأخرى تكملها لاحقاً.'],
  ['cart', 'جلسة لكل محل', 'ابدأ جلسة تسوق عند دخول المحل؛ كل ما تصوّره يُربط به وبالمتجر تلقائياً، ويُحسب المبلغ المطلوب دفعه.'],
  ['wand', 'جهّز بذكاء', 'في وقت فراغك افتح المنتج واضغط ✨ لاقتراح الاسم والوصف والتصنيف، وحسّن الصورة أو أزل خلفيتها.'],
  ['sync', 'أرسل للسوق العائلي', 'اعتمد المنتجات الجاهزة وأرسلها دفعة واحدة؛ لا تتكرر، وتُستكمل إذا انقطع الاتصال.'],
  ['grid', 'تنقّل كتطبيق', 'اسحب للأسفل للتحديث، واسحب من الحافة للرجوع، وبين الصفحات السفلية يميناً ويساراً، واضغط ؟ لمساعدة أي شاشة.']
];
function showTour() {
  const t = document.createElement('div'); t.id = 'tour';
  t.innerHTML = `<div class="tr" id="trs">${TOUR.map(([i, h, p], k) => `<section>${ic(i, 56)}<h2>${h}</h2><p>${p}</p><small>${k + 1} / ${TOUR.length}</small></section>`).join('')}</div><div class="trb"><button class="btn" id="trSkip">تخطي</button><button class="btn pri" id="trNext">التالي</button></div>`;
  document.body.appendChild(t); const sc = $('#trs', t); let k = 0;
  const done = async () => { t.remove(); S.onboarded = true; S.seenVersion = APP_VERSION; await saveS() };
  const to = n => { k = n; sc.children[k].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); $('#trNext', t).textContent = k === TOUR.length - 1 ? 'ابدأ' : 'التالي' };
  sc.addEventListener('scroll', () => { const n = Math.round(Math.abs(sc.scrollLeft) / sc.clientWidth); if (n !== k) { k = n; $('#trNext', t).textContent = k === TOUR.length - 1 ? 'ابدأ' : 'التالي' } }, { passive: true });
  $('#trNext', t).onclick = () => k < TOUR.length - 1 ? to(k + 1) : done(); $('#trSkip', t).onclick = done;
}
ACT.tour = () => showTour();
const CHANGES = {
  '1.4.1': ['رقم المنتج في التطبيق صار QC-001 بدل FSQ-001 حتى لا يختلط برقم المنصة FSQ-000026 في «إدارة أعمالي»، ويظهر رقم المنصة بعد المزامنة', 'المنتج المُرسل يظهر «بانتظار اعتمادك في إدارة أعمالي» ← تبويب «📷 للاعتماد»', 'عند اعتماده هناك يتحول هنا تلقائياً إلى «تم النشر»، وإذا رُفض يعود إليك للمراجعة'],
  '1.4.0': ['المتاجر الخاصة تأتي من المنصة تلقائياً'],
  '1.3.0': ['تنقل كتطبيق حقيقي: زر الرجوع في الهاتف والسحب من الحافة يرجعانك للشاشة السابقة', 'السحب بين الصفحات السفلية، والسحب للأسفل للتحديث مع حالة الاتصال والمزامنة', 'عارض صور بالتكبير بإصبعين أو بضغطتين والتنقل بين الصور بالسحب', 'الصفحات ثابتة لا تتكبّر بالخطأ، مع إعداد لحجم الخط', 'مساعدة لكل شاشة، وجولة تعريفية، ورقم الإصدار أعلى الرئيسية', 'التطبيق يفتح على آخر صفحة وفلاتر كنت تستخدمها، والضغط المطوّل يحدد المنتجات'],
  '1.2.0': ['مساعد الذكاء الاصطناعي: الأسماء والوصف والتصنيف وقراءة العبوة', 'إزالة الخلفية، وقراءة الفواتير، وكشف التكرار بالصور والدمج'],
  '1.1.0': ['المزامنة المباشرة مع السوق العائلي دون تكرار'], '1.0.0': ['الإصدار الأول']
};
function whatsNew() { UI.dialog('ما الجديد في الإصدار ' + APP_VERSION, `<ul class="helpl">${(CHANGES[APP_VERSION] || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul>`, [{ label: 'رائع', v: true, cls: 'pri' }]); S.seenVersion = APP_VERSION; saveS() }

/* ---------- start-up: header extras, resume last screen, first run ---------- */
(async () => {
  $('#htitle').insertAdjacentHTML('afterend', `<span id="hver" class="hver">الإصدار ${APP_VERSION}</span><button class="hhelp" data-act="help" aria-label="مساعدة">؟</button>`);
})();
document.addEventListener('fsqc-ready', async () => {
  applyZoom();
  const ui = await kvGet('ui'); if (ui?.PF) Object.assign(PF, ui.PF);
  NAV.ready = true;
  if (!location.hash && ui?.view && ui.view !== 'home' && TABS.includes(ui.view)) go(ui.view, undefined, { replace: true }); else go(VIEW, VIEWARG, { replace: true });
  if (!S.onboarded && !DB.products.size) showTour(); else if (S.seenVersion !== APP_VERSION) setTimeout(whatsNew, 600);
  netDot();
});
