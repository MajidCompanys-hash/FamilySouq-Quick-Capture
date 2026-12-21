/* FamilySouq Quick Capture — UI: shell, home, capture, products, product editor */
'use strict';
const ACT = {};             // click actions: data-act="name"
let VIEW = 'home', VIEWARG = null;
const VIEWS = {};
const TAB_OF = { home: 'home', capture: 'capture', products: 'products', reports: 'reports' };

/* ================= generic UI ================= */
const UI = {
  toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(UI._t); UI._t = setTimeout(() => t.hidden = true, ms) },
  dialog(title, html, buttons) {
    return new Promise(res => {
      const d = document.createElement('div'); d.className = 'dlg';
      d.innerHTML = `<div class="dp" role="dialog" aria-modal="true"><h3>${esc(title)}</h3><div class="db">${html}</div><div class="dbt">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
      document.body.appendChild(d);
      d.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { const v = buttons[+b.dataset.i].v; const vals = {}; $$('input,select,textarea', d).forEach(x => vals[x.name || x.id] = x.type === 'checkbox' ? x.checked : x.value); d.remove(); res(v === undefined ? null : (typeof v === 'function' ? v(vals) : v)) } else if (e.target === d) { d.remove(); res(null) } });
      setTimeout(() => $('input,select,textarea', d)?.focus(), 30);
    });
  },
  ask(title, html, ok = 'موافق', danger) { return UI.dialog(title, html, [{ label: 'إلغاء', v: false }, { label: ok, v: true, cls: danger ? 'red' : 'pri' }]) },
  info(title, html) { return UI.dialog(title, html, [{ label: 'حسناً', v: true, cls: 'pri' }]) },
  prompt(title, label, val = '', type = 'text') { return UI.dialog(title, `<label class="f">${esc(label)}</label><input name="v" type="${type}" value="${esc(val)}" ${type === 'number' ? 'inputmode="decimal" step="any"' : ''}>`, [{ label: 'إلغاء', v: null }, { label: 'حفظ', v: x => x.v, cls: 'pri' }]) },
  sheet(html, cls = '') {
    const s = document.createElement('div'); s.className = 'sheet ' + cls; s.innerHTML = `<div class="sp">${html}</div>`;
    document.body.appendChild(s); document.body.classList.add('noscroll'); history.pushState({ sheet: 1 }, ''); return s;
  },
  closeSheet(s) { s = s || $$('.sheet').pop(); if (!s) return; s.dispatchEvent(new Event('close')); s.remove(); if (!$('.sheet')) document.body.classList.remove('noscroll') }
};
addEventListener('popstate', e => { if ($('.dlg')) { $$('.dlg').pop().remove(); return } if ($('.sheet')) { UI.closeSheet(); return } if (e.state?.view && window.onNavPop) window.onNavPop(e.state) });
ACT.close = () => history.back();

function go(v, arg) {
  VIEW = v; VIEWARG = arg; const fn = VIEWS[v]; if (!fn) return;
  $('#main').innerHTML = fn(arg) || ''; VIEWS[v + '_after']?.(arg);
  $$('#nav [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === (TAB_OF[v] || 'more')));
  $('#back').hidden = !!TAB_OF[v]; $('#htitle').textContent = TITLES[v] || 'السوق العائلي'; window.scrollTo({ top: 0 });
}
const TITLES = { ai: 'مساعد الذكاء الاصطناعي', home: 'السوق العائلي', capture: 'التصوير السريع', products: 'المنتجات', reports: 'التقارير والمشتريات', more: 'المزيد', sessions: 'جلسات التسوق', suppliers: 'المحلات والموردون', invoices: 'الفواتير والمستندات', folders: 'مجلدات الصور', sync: 'المزامنة مع السوق العائلي', settings: 'الإعدادات', log: 'سجل العمليات' };
const refresh = () => go(VIEW, VIEWARG);
ACT.go = a => go(a.dataset.go, a.dataset.arg);

/* small builders */
const opt = (v, l, cur) => `<option value="${esc(v)}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(l)}</option>`;
const storeOpts = cur => opt('', '— المتجر —', cur) + S.stores.map(s => opt(s, s, cur)).join('');
const catOpts = cur => opt('', '— التصنيف —', cur) + S.cats.map(c => opt(c.slug, c.name, cur)).join('');
const supOpts = cur => opt('', '— المحل / المورد —', cur) + [...DB.suppliers.values()].sort((a, b) => a.shop_name.localeCompare(b.shop_name, 'ar')).map(s => opt(s.id, s.shop_name + (s.area || s.wilayat ? ' · ' + (s.area || s.wilayat) : ''), cur)).join('');
const thumbOf = p => (p.media.find(m => m.id === p.mainMedia) || p.media.find(m => m.kind === 'enh') || p.media.find(m => m.kind === 'photo') || p.media.find(m => m.thumb))?.thumb || '';
const ICON = {
  cam: '<path d="M3 8h3l2-3h8l2 3h3v11H3z"/><circle cx="12" cy="13" r="3.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  cart: '<path d="M3 4h2l2.5 11h11L21 7H6.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>', shop: '<path d="M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>',
  check: '<path d="M5 12l5 5L20 7"/>', sync: '<path d="M20 11a8 8 0 0 0-14-5l-2 2M4 13a8 8 0 0 0 14 5l2-2"/><path d="M4 4v4h4M20 20v-4h-4"/>', chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>', folder: '<path d="M3 6h6l2 2h10v11H3z"/>', doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
  home: '<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/>', grid: '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>', video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>', img: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-6-6-9 9"/>',
  bc: '<path d="M4 5v14M7 5v14M10 5v14M14 5v14M17 5v14M20 5v14"/>', star: '<path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/>', rot: '<path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 4v5h-5"/>',
  crop: '<path d="M6 2v16h16M2 6h16v16"/>', wand: '<path d="M4 20L16 8M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.7 1.3L21 13l-1.3.7L19 15l-.7-1.3L17 13l1.3-.7z"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/>', table: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M7 4l13 8-13 8z"/>', stop: '<rect x="6" y="6" width="12" height="12"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>', wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/>', map: '<path d="M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>', phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'
};
const ic = (n, s = 22) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n] || ''}</svg>`;

/* ================= voice input (speech to text) ================= */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
ACT.mic = a => {
  const inp = document.getElementById(a.dataset.for); if (!inp) return;
  if (!SR) { UI.toast('الإدخال الصوتي غير مدعوم في هذا المتصفح — استخدم زر الميكروفون في لوحة مفاتيح الهاتف'); return }
  try {
    const r = new SR(); r.lang = 'ar-OM'; r.interimResults = false; r.maxAlternatives = 1; a.classList.add('rec');
    r.onresult = e => { const t = e.results[0][0].transcript; inp.value = (inp.value && inp.tagName === 'TEXTAREA' ? inp.value + ' ' : '') + t; inp.dispatchEvent(new Event('input', { bubbles: true })) };
    r.onend = () => a.classList.remove('rec'); r.onerror = () => { a.classList.remove('rec'); UI.toast('لم يتم التقاط الصوت') }; r.start();
  } catch (e) { a.classList.remove('rec') }
};
const micBtn = id => `<button type="button" class="ib" data-act="mic" data-for="${id}" aria-label="إدخال صوتي">${ic('mic', 20)}</button>`;

/* voice notes (MediaRecorder) */
let REC = null;
async function recordVoice(btn, onDone) {
  if (REC) { REC.stop(); return }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { UI.toast('تسجيل الصوت غير مدعوم هنا'); return }
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks = []; REC = new MediaRecorder(st);
    REC.ondataavailable = e => chunks.push(e.data);
    REC.onstop = async () => { st.getTracks().forEach(t => t.stop()); btn.classList.remove('rec'); btn.querySelector('span').textContent = 'ملاحظة صوتية'; const blob = new Blob(chunks, { type: REC.mimeType || 'audio/webm' }); REC = null; const m = await saveMedia(blob, 'audio'); if (m) onDone(m) };
    REC.start(); btn.classList.add('rec'); btn.querySelector('span').textContent = 'إيقاف التسجيل';
  } catch (e) { REC = null; UI.toast('لم يُسمح باستخدام الميكروفون') }
}

/* ================= HOME ================= */
function activeSession() { const s = DB.sessions.get(S.activeSession); return s && s.status !== 'done' ? s : null }
function sessionLines(sid) { const L = []; for (const p of DB.products.values()) p.purchases.forEach(l => { if (l.sessionId === sid) L.push({ p, l }) }); return L }
VIEWS.home = () => {
  const P = [...DB.products.values()], st = {}; P.forEach(p => { const k = status(p); st[k] = (st[k] || 0) + 1 });
  const total = sum(P, p => calc(p).gross), ses = activeSession();
  const needs = (st.need || 0) + (st.img || 0) + (st.price || 0) + (st.local || 0) + (st.draft || 0), ready = (st.ready || 0) + (st.review || 0), synced = (st.synced || 0) + (st.pub || 0);
  const backupDue = S.changesSinceBackup > 0 && Date.now() - (S.lastBackup || 0) > S.backupDays * 864e5;
  const btn = (k, icon, act, arg) => S.home[k] ? `<button class="hb" data-act="${act}" ${arg ? `data-go="${arg}"` : ''}>${ic(icon, 26)}<span>${HOME_BTNS[k]}</span></button>` : '';
  let sesHtml = '';
  if (ses) { const L = sessionLines(ses.id); sesHtml = `<div class="sesbar" data-act="go" data-go="sessions"><div><small>${ses.status === 'paused' ? 'جلسة موقوفة مؤقتاً' : 'جلسة تسوق جارية'}</small><b>${esc(supName(ses.supplierId) || 'بدون محل')}</b><span>${L.length} منتج · ${fmt(sum(L, x => lineQty(x.l)))} قطعة · ${money(sum(L, x => lineGross(x.l)))}</span></div><span class="go">${ses.status === 'paused' ? 'استكمال' : 'متابعة'}</span></div>` }
  return `
  ${backupDue ? `<div class="warn" data-act="backup">لم تأخذ نسخة احتياطية منذ ${S.lastBackup ? Math.floor((Date.now() - S.lastBackup) / 864e5) + ' أيام' : 'البداية'} — اضغط هنا لتنزيلها الآن</div>` : ''}
  <section class="hero">
    <button class="camhero" data-act="capture">${ic('cam', 46)}<b>تصوير سريع</b><small>صوّر · سعر · كمية · التالي</small></button>
    <div class="stats">
      <div data-act="filter" data-st="all"><b>${P.length}</b><small>منتج محفوظ</small></div>
      <div data-act="filter" data-st="needs"><b>${needs}</b><small>يحتاج استكمال</small></div>
      <div data-act="filter" data-st="readyall"><b>${ready}</b><small>جاهز للنشر</small></div>
      <div data-act="filter" data-st="syncedall"><b>${synced}</b><small>تمت مزامنته</small></div>
      <div class="wide" data-act="go" data-go="reports"><b>${money(total)}</b><small>إجمالي قيمة المشتريات</small></div>
    </div>
  </section>
  ${sesHtml}
  <div class="hgrid">
    ${btn('manual', 'plus', 'manual')}${btn('products', 'box', 'go', 'products')}${btn('session', 'cart', 'newSession')}${btn('suppliers', 'shop', 'go', 'suppliers')}
    ${btn('ready', 'check', 'filter')}${btn('sync', 'sync', 'go', 'sync')}${btn('reports', 'chart', 'go', 'reports')}${btn('folders', 'folder', 'go', 'folders')}
    ${btn('ai', 'wand', 'go', 'ai')}${btn('invoices', 'doc', 'go', 'invoices')}${btn('settings', 'gear', 'go', 'settings')}
  </div>
  <p class="credit">تصميم وتطوير: م. ماجد الرميمي · الإصدار ${APP_VERSION}</p>`;
};
ACT.capture = () => go('capture');
ACT.filter = a => { PF.st = a.dataset.st || 'readyall'; PF.page = 1; go('products') };
ACT.manual = async () => { const p = newProduct({ quick: false }); const ses = activeSession(); p.store = ses?.store || S.lastStore || ''; p.purchases.push(newPurchase({ supplierId: ses?.supplierId || '', sessionId: ses?.id || '' })); await saveProduct(p, 'إضافة منتج يدوياً'); await saveS(); openProduct(p.id) };

/* ================= CAPTURE ================= */
let D = null; // draft
const emptyDraft = () => ({ media: [], voice: [], name: '', buy: '', qty: '', sell: '', cat: '', color: '', size: '', bc: '', notes: '', supplierId: '', store: '' });
async function saveDraft() { await kvSet('draft', D) }
VIEWS.capture = () => {
  const ses = activeSession(), L = ses ? sessionLines(ses.id) : [];
  const qf = k => S.quickFields.includes(k);
  const names = [...new Set([...DB.products.values()].map(p => p.name).filter(Boolean))].slice(-300);
  return `
  <div class="capses ${ses ? 'on' : ''}">
    ${ses ? `<div class="row sb"><div><small>${ses.status === 'paused' ? 'الجلسة موقوفة — الحفظ يستأنفها' : 'جلسة #' + pad(ses.no, 3)}</small><b>${esc(supName(ses.supplierId) || 'بدون محل')}</b> <span class="mut">← ${esc(ses.store || 'بدون متجر')}</span></div>
      <div class="tot"><b>${money(sum(L, x => lineGross(x.l)))}</b><small>${L.length} منتج · ${fmt(sum(L, x => lineQty(x.l)))} قطعة</small></div></div>
      <div class="row"><button class="btn sm" data-act="go" data-go="sessions">مراجعة الجلسة</button><button class="btn sm" data-act="sesPause">${ses.status === 'paused' ? 'استئناف' : 'إيقاف مؤقت'}</button><button class="btn sm" data-act="sesEnd">إنهاء الجلسة</button><button class="btn sm" data-act="newSession">محل آخر</button></div>`
      : `<div class="row sb"><div><b>بدون جلسة تسوق</b><br><small class="mut">ابدأ جلسة ليُربط كل منتج بالمحل والمتجر تلقائياً</small></div><button class="btn pri" data-act="newSession">بدء جلسة</button></div>
      <div class="g2" style="margin-top:8px"><select id="q_sup" aria-label="المحل">${supOpts(D.supplierId || S.lastSupplier)}</select><select id="q_store" aria-label="المتجر">${storeOpts(D.store || S.lastStore)}</select></div>`}
  </div>
  <label class="cambig ${D.media.length ? 'small' : ''}" for="inCam">${ic('cam', D.media.length ? 26 : 54)}<b>${D.media.length ? 'صورة أخرى لنفس المنتج' : 'صوّر المنتج'}</b>${D.media.length ? '' : '<small>يفتح كاميرا الهاتف مباشرة · الفلاش من زر الكاميرا</small>'}</label>
  <div class="camrow">
    <label class="btn" for="inGal">${ic('img', 18)} المعرض</label><label class="btn" for="inVid">${ic('video', 18)} فيديو</label><label class="btn" for="inBc">${ic('bc', 18)} باركود</label>
    <button class="btn" data-act="qVoice">${ic('mic', 18)} <span>ملاحظة صوتية</span></button>
  </div>
  <div class="dthumbs" id="dthumbs">${draftThumbs()}</div>
  <form class="card qf" id="qform" autocomplete="off">
    <div class="fi"><label class="f" for="q_name">اسم المنتج</label><div class="iw"><input id="q_name" list="dl_names" value="${esc(D.name)}" placeholder="مثلاً: قماش نسائي فاخر" enterkeyhint="next">${micBtn('q_name')}</div><datalist id="dl_names">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>
    <div class="g2">
      <div class="fi"><label class="f" for="q_buy">سعر الشراء (ر.ع)</label><input id="q_buy" type="text" inputmode="decimal" value="${esc(D.buy)}" placeholder="0.000" enterkeyhint="next"><div class="chips">${[0.5, 1, 1.5, 2, 3, 5, 10].map(v => `<button type="button" class="chip" data-act="qset" data-k="buy" data-v="${v}">${v}</button>`).join('')}</div></div>
      <div class="fi"><label class="f" for="q_qty">الكمية</label><input id="q_qty" type="text" inputmode="numeric" value="${esc(D.qty)}" placeholder="1" enterkeyhint="next"><div class="chips">${[1, 2, 3, 5, 6, 10, 12, 20].map(v => `<button type="button" class="chip" data-act="qset" data-k="qty" data-v="${v}">${v}</button>`).join('')}</div></div>
    </div>
    <div id="qtot" class="qtot"></div>
    ${qf('sell') ? `<div class="fi"><label class="f" for="q_sell">سعر البيع المقترح</label><input id="q_sell" inputmode="decimal" value="${esc(D.sell)}" placeholder="اتركه فارغاً لتحديده لاحقاً"></div>` : ''}
    ${qf('cat') ? `<div class="fi"><label class="f" for="q_cat">التصنيف</label><select id="q_cat">${catOpts(D.cat || S.lastCat)}</select></div>` : ''}
    ${qf('color') || qf('size') ? `<div class="g2">${qf('color') ? `<div class="fi"><label class="f" for="q_color">اللون</label><input id="q_color" list="dl_colors" value="${esc(D.color)}"></div>` : ''}${qf('size') ? `<div class="fi"><label class="f" for="q_size">المقاس</label><input id="q_size" list="dl_sizes" value="${esc(D.size)}"></div>` : ''}</div>` : ''}
    ${qf('bc') ? `<div class="fi"><label class="f" for="q_bc">الباركود</label><input id="q_bc" inputmode="numeric" value="${esc(D.bc)}"></div>` : `<input type="hidden" id="q_bc" value="${esc(D.bc)}">`}
    ${qf('notes') ? `<div class="fi"><label class="f" for="q_notes">ملاحظات</label><div class="iw"><textarea id="q_notes" rows="2">${esc(D.notes)}</textarea>${micBtn('q_notes')}</div></div>` : ''}
    <button type="submit" class="btn pri big">${ic('cam', 20)} حفظ وتصوير المنتج التالي</button>
    <div class="g2"><button type="button" class="btn" data-act="qSaveLater">حفظ واستكمال التفاصيل لاحقاً</button><button type="button" class="btn" data-act="qRepeat">تكرار بيانات السابق</button></div>
    <button type="button" class="btn ghost" data-act="qClear">مسح المسودة</button>
  </form>
  ${COLOR_DL}${SIZE_DL}
  <div id="qrecent"></div>`;
};
const QCOLORS = ['أسود', 'أبيض', 'بيج', 'كحلي', 'رمادي', 'بني', 'أحمر', 'عنابي', 'وردي', 'أخضر', 'زيتي', 'أزرق', 'سماوي', 'بنفسجي', 'ذهبي', 'فضي', 'كريمي', 'متعدد'];
const QSIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '50', '52', '54', '56', '58', '60', '62', 'فري سايز'];
const COLOR_DL = `<datalist id="dl_colors">${QCOLORS.map(c => `<option value="${c}">`).join('')}</datalist>`, SIZE_DL = `<datalist id="dl_sizes">${QSIZES.map(c => `<option value="${c}">`).join('')}</datalist>`;
function draftThumbs() {
  return D.media.map((m, i) => `<div class="dt ${i === 0 ? 'main' : ''}">${m.thumb ? `<img src="${m.thumb}" alt="">` : `<div class="ph">${ic(m.kind === 'video' ? 'video' : 'img')}</div>`}
    ${m.kind === 'video' ? '<span class="tag">فيديو</span>' : m.sharp !== undefined && m.sharp < 60 ? '<span class="tag red">غير واضحة؟</span>' : i === 0 ? '<span class="tag">الرئيسية</span>' : ''}
    <button class="x" data-act="dDel" data-i="${i}" aria-label="حذف">✕</button>${i ? `<button class="st" data-act="dMain" data-i="${i}" aria-label="اجعلها رئيسية">${ic('star', 16)}</button>` : ''}</div>`).join('')
    + D.voice.map((m, i) => `<div class="dt au"><div class="ph">${ic('mic')}</div><span class="tag">صوت ${i + 1}</span><button class="x" data-act="dDelV" data-i="${i}" aria-label="حذف">✕</button></div>`).join('');
}
VIEWS.capture_after = () => {
  const f = $('#qform'), rd = () => { DF_read(); qTotal() };
  f.addEventListener('input', rd); f.addEventListener('change', rd); f.addEventListener('submit', e => { e.preventDefault(); quickSave('next') });
  $('#q_sup')?.addEventListener('change', e => { D.supplierId = e.target.value; saveDraft() }); $('#q_store')?.addEventListener('change', e => { D.store = e.target.value; saveDraft() });
  qTotal(); qRecent();
};
function DF_read() { ['name', 'buy', 'qty', 'sell', 'cat', 'color', 'size', 'bc', 'notes'].forEach(k => { const el = $('#q_' + k); if (el) D[k] = el.value }); clearTimeout(DF_read.t); DF_read.t = setTimeout(saveDraft, 300) }
function qTotal() { const t = num(D.buy) * (num(D.qty) || 1); $('#qtot').textContent = num(D.buy) ? `الإجمالي: ${money(t)}${num(D.sell) ? ' · ربح متوقع ' + money((num(D.sell) - num(D.buy)) * (num(D.qty) || 1)) : ''}` : '' }
function qRecent() {
  const ses = activeSession(); const list = [...DB.products.values()].filter(p => ses ? p.purchases.some(l => l.sessionId === ses.id) : true).sort((a, b) => b.created - a.created).slice(0, 10);
  $('#qrecent').innerHTML = list.length ? `<h3 class="h3">${ses ? 'منتجات هذه الجلسة' : 'آخر ما سجّلته'}</h3><div class="hscroll">${list.map(p => { const c = calc(p); return `<button class="mini" data-act="open" data-id="${p.id}">${thumbOf(p) ? `<img src="${thumbOf(p)}" alt="">` : '<div class="ph"></div>'}<b>${esc(p.name || 'منتج ' + serial(p))}</b><small>${c.lastBuy ? money(c.lastBuy) + ' × ' + fmt(c.qty) : ''}</small></button>` }).join('')}</div>` : '';
}
ACT.qset = a => { const el = $('#q_' + a.dataset.k); el.value = a.dataset.v; DF_read(); qTotal() };
async function addDraftFiles(files, kindHint) {
  for (const f of files) {
    const kind = kindHint || (f.type.startsWith('video') ? 'video' : 'photo');
    if (kind === 'video' && f.size > 80e6) { UI.toast('الفيديو كبير جداً (أكثر من 80MB) — صوّر مقطعاً أقصر'); continue }
    const m = await saveMedia(f, kind); if (!m) continue; D.media.push(m);
    if (kind === 'photo' && !D.bc) { const b = await readBarcodeFromFile(f); if (b) { D.bc = b; const el = $('#q_bc'); if (el) el.value = b; UI.toast('تمت قراءة الباركود: ' + b) } }
    if (kind === 'photo' && m.sharp < 60) UI.toast('تنبيه: الصورة قد تكون غير واضحة — يمكنك إعادة التصوير');
  }
  await saveDraft(); if (VIEW === 'capture') { $('#dthumbs').innerHTML = draftThumbs(); const cb = $('.cambig'); cb.classList.add('small'); cb.innerHTML = ic('cam', 26) + '<b>صورة أخرى لنفس المنتج</b>'; setTimeout(() => $('#q_name')?.focus({ preventScroll: true }), 80) }
}
ACT.dDel = async a => { const m = D.media.splice(+a.dataset.i, 1)[0]; if (m) dbDel('media', m.id); await saveDraft(); $('#dthumbs').innerHTML = draftThumbs() };
ACT.dDelV = async a => { const m = D.voice.splice(+a.dataset.i, 1)[0]; if (m) dbDel('media', m.id); await saveDraft(); $('#dthumbs').innerHTML = draftThumbs() };
ACT.dMain = async a => { const i = +a.dataset.i; D.media.unshift(D.media.splice(i, 1)[0]); await saveDraft(); $('#dthumbs').innerHTML = draftThumbs() };
ACT.qVoice = a => recordVoice(a, async m => { D.voice.push(m); await saveDraft(); $('#dthumbs').innerHTML = draftThumbs() });
ACT.qClear = async () => { if (!await UI.ask('مسح المسودة', 'سيتم حذف الصور والبيانات غير المحفوظة لهذا المنتج.', 'مسح', 1)) return; for (const m of [...D.media, ...D.voice]) dbDel('media', m.id); D = emptyDraft(); await saveDraft(); refresh() };
ACT.qRepeat = () => {
  const last = [...DB.products.values()].sort((a, b) => b.created - a.created)[0]; if (!last) { UI.toast('لا يوجد منتج سابق'); return }
  const l = last.purchases[last.purchases.length - 1] || {}; Object.assign(D, { name: last.name, buy: l.unit_cost || '', qty: l.qty || '', sell: last.sell || '', cat: last.cat, color: last.specs?.color || '', size: last.specs?.size || '' });
  saveDraft(); refresh(); UI.toast('تم نسخ بيانات المنتج السابق — عدّل المختلف فقط');
};
ACT.qSaveLater = () => quickSave('later');
async function quickSave(mode) {
  DF_read();
  if (!D.media.length && !D.name.trim() && !num(D.buy)) { UI.toast('صوّر المنتج أو اكتب اسمه أو سعره أولاً'); return }
  const ses = activeSession();
  if (ses?.status === 'paused') { ses.status = 'active'; await saveSession(ses) }
  const supplierId = ses?.supplierId || D.supplierId || '', store = ses?.store || D.store || '';
  const line = newPurchase({ supplierId, sessionId: ses?.id || '', unit_cost: D.buy, qty: D.qty || '1' });
  const dups = findDuplicates({ name: D.name, bc: D.bc, supplierId });
  if (!dups.length && typeof imageDups === 'function') dups.push(...await imageDups(D.media));
  if (dups.length) {
    const d = dups[0].p, c = calc(d);
    const v = await UI.dialog('هذا المنتج قد يكون مسجلاً مسبقاً', `<div class="dupc">${thumbOf(d) ? `<img src="${thumbOf(d)}" alt="">` : ''}<div><b>${esc(d.name || 'منتج ' + serial(d))}</b><br><small>#${serial(d)} · ${esc(dups[0].why)} · ${esc(supName(productSupplier(d)))} · آخر شراء ${money(c.lastBuy)} · الكمية ${fmt(c.qty)}</small></div></div>${dups.length > 1 ? `<p class="mut">ويوجد ${dups.length - 1} منتج مشابه آخر.</p>` : ''}<p class="mut">يمكنك تسجيل عملية شراء جديدة للمنتج نفسه حتى لو اختلف السعر.</p>`,
      [{ label: 'فتح المنتج الموجود', v: 'open' }, { label: 'إضافة الكمية', v: 'addqty' }, { label: 'عملية شراء جديدة له', v: 'purchase', cls: 'pri' }, { label: 'إضافة لون أو مقاس', v: 'variant' }, { label: 'منتج مستقل جديد', v: 'new' }, { label: 'إلغاء', v: null }]);
    if (!v) return;
    if (v === 'open') { openProduct(d.id); return }
    if (v !== 'new') {
      d.media.push(...D.media.map(m => ({ ...m, purchase: line.id }))); d.voice = [...(d.voice || []), ...D.voice];
      const last = d.purchases[d.purchases.length - 1];
      if (v === 'addqty' && last && num(last.unit_cost) === num(D.buy) && last.supplierId === supplierId) last.qty = String(num(last.qty) + (num(D.qty) || 1));
      else d.purchases.push(line);
      if (v === 'variant') d.variants.push({ id: uuid(), color: D.color, size: D.size, qty: D.qty || '1', bc: D.bc !== d.bc ? D.bc : '', buy: D.buy, sell: D.sell, avail: 'متوفر', media: D.media.find(m => m.kind === 'photo')?.id || '' });
      if (d.sync.state === 'synced' || d.sync.state === 'pub') d.sync.qtyDirty = true;
      await saveProduct(d, v === 'variant' ? 'إضافة خيار' : 'شراء إضافي'); await afterQuick(mode, d); return;
    }
  }
  const p = newProduct({ name: D.name.trim(), bc: D.bc, store, cat: D.cat || (S.quickFields.includes('cat') ? '' : S.lastCat), sell: D.sell, notes: D.notes, media: D.media, voice: D.voice, mainMedia: D.media.find(m => m.kind === 'photo')?.id || '', specs: { ...(D.color ? { color: D.color } : {}), ...(D.size ? { size: D.size } : {}) }, purchases: [line] });
  await saveProduct(p, 'تصوير سريع'); await afterQuick(mode, p);
}
async function afterQuick(mode, p) {
  S.lastSupplier = D.supplierId || S.lastSupplier; S.lastStore = D.store || S.lastStore; if (D.cat) S.lastCat = D.cat; await saveS();
  const keep = { supplierId: D.supplierId, store: D.store }; D = { ...emptyDraft(), ...keep }; await saveDraft();
  UI.toast('تم حفظ المنتج #' + serial(p) + ' ✓'); if (mode === 'later') go('home'); else refresh();
  if (typeof aiAutoAfterCapture === 'function') aiAutoAfterCapture(p);
}

/* ================= PRODUCTS LIST ================= */
const PF = { q: '', st: 'all', store: '', sup: '', cat: '', from: '', to: '', sort: 'new', mode: 'grid', page: 1, sel: new Set(), selMode: false };
const GROUPS = { needs: ['local', 'draft', 'need', 'img', 'price'], readyall: ['review', 'ready'], syncedall: ['synced', 'pub'] };
function filtered() {
  const q = normName(PF.q), from = PF.from ? parseDay(PF.from) : 0, to = PF.to ? parseDay(PF.to) + 864e5 : Infinity;
  let L = [...DB.products.values()].filter(p => {
    const s = status(p);
    if (PF.st === 'all' ? s === 'archived' : GROUPS[PF.st] ? !GROUPS[PF.st].includes(s) : s !== PF.st) return false;
    if (PF.store && p.store !== PF.store) return false; if (PF.cat && p.cat !== PF.cat) return false;
    if (PF.sup && !p.purchases.some(l => l.supplierId === PF.sup)) return false;
    const t = parseDay(productDate(p)); if (t < from || t >= to) return false;
    return !q || q.split(' ').every(w => searchText(p).includes(w));
  });
  const S2 = { new: (a, b) => b.created - a.created, old: (a, b) => a.created - b.created, name: (a, b) => (a.name || '').localeCompare(b.name || '', 'ar'), buy: (a, b) => calc(b).gross - calc(a).gross, profit: (a, b) => calc(b).profit - calc(a).profit, no: (a, b) => a.no - b.no };
  return L.sort(S2[PF.sort] || S2.new);
}
VIEWS.products = () => {
  const cnt = { all: 0 }; for (const p of DB.products.values()) { const s = status(p); cnt[s] = (cnt[s] || 0) + 1; if (s !== 'archived') cnt.all++ }
  Object.entries(GROUPS).forEach(([g, ks]) => cnt[g] = sum(ks, k => cnt[k] || 0));
  const chips = [['all', 'الكل'], ['needs', 'يحتاج عمل'], ['readyall', 'جاهز للنشر'], ['syncedall', 'تمت مزامنته'], ...Object.entries(STATUS).map(([k, v]) => [k, v[0]])];
  const adv = PF.store || PF.sup || PF.cat || PF.from || PF.to;
  return `
  <div class="srch"><input id="pq" type="search" value="${esc(PF.q)}" placeholder="بحث: اسم، باركود، محل، فاتورة، لون، سعر، رقم…" aria-label="بحث">${micBtn('pq')}</div>
  <div class="chips scroll" id="pchips">${chips.map(([k, l]) => `<button class="chip ${PF.st === k ? 'on' : ''}" data-act="pst" data-st="${k}">${l} <i>${cnt[k] || 0}</i></button>`).join('')}</div>
  <details class="adv" ${adv ? 'open' : ''}><summary>تصفية وترتيب${adv ? ' (مفعّلة)' : ''}</summary>
    <div class="g2"><select id="pf_store">${storeOpts(PF.store).replace('— المتجر —', 'كل المتاجر')}</select><select id="pf_sup">${supOpts(PF.sup).replace('— المحل / المورد —', 'كل المحلات')}</select></div>
    <div class="g2"><select id="pf_cat">${catOpts(PF.cat).replace('— التصنيف —', 'كل التصنيفات')}</select><select id="pf_sort">${[['new', 'الأحدث'], ['old', 'الأقدم'], ['no', 'الرقم التعريفي'], ['name', 'الاسم'], ['buy', 'الأعلى تكلفة'], ['profit', 'الأعلى ربحاً']].map(([v, l]) => opt(v, l, PF.sort)).join('')}</select></div>
    <div class="g2"><div><label class="f" for="pf_from">من تاريخ</label><input type="date" id="pf_from" value="${PF.from}"></div><div><label class="f" for="pf_to">إلى تاريخ</label><input type="date" id="pf_to" value="${PF.to}"></div></div>
    ${adv ? '<button class="btn sm" data-act="pReset">إلغاء التصفية</button>' : ''}
  </details>
  <div class="row sb tools"><span class="mut" id="pcount"></span><div class="row">
    <button class="ib ${PF.selMode ? 'on' : ''}" data-act="pSelMode" aria-label="تحديد">${ic('check', 20)}</button>
    ${['grid', 'list', 'table'].map(m => `<button class="ib ${PF.mode === m ? 'on' : ''}" data-act="pMode" data-m="${m}" aria-label="${m}">${ic(m === 'grid' ? 'grid' : m === 'list' ? 'list' : 'table', 20)}</button>`).join('')}</div></div>
  <div id="plist"></div>
  <div class="bulk" id="bulk" ${PF.selMode ? '' : 'hidden'}></div>`;
};
VIEWS.products_after = () => {
  $('#pq').addEventListener('input', e => { PF.q = e.target.value; PF.page = 1; renderPList() });
  ['store', 'sup', 'cat', 'sort', 'from', 'to'].forEach(k => $('#pf_' + k).addEventListener('change', e => { PF[k] = e.target.value; PF.page = 1; go('products') }));
  renderPList();
};
function renderPList() {
  const L = filtered(), shown = L.slice(0, PF.page * 60);
  $('#pcount').textContent = L.length + ' منتج' + (L.length ? ' · ' + money(sum(L, p => calc(p).gross)) : '');
  if (!L.length) { $('#plist').innerHTML = `<div class="empty">${DB.products.size ? 'لا توجد نتائج بهذه التصفية' : 'لا توجد منتجات بعد — ابدأ بالتصوير السريع'}</div>`; renderBulk(); return }
  const ck = p => PF.selMode ? `<input type="checkbox" class="ck" data-ck="${p.id}" ${PF.sel.has(p.id) ? 'checked' : ''} aria-label="تحديد">` : '';
  let h = '';
  if (PF.mode === 'table') {
    h = `<div class="scroll"><table class="tbl"><thead><tr>${PF.selMode ? '<th></th>' : ''}<th>#</th><th>المنتج</th><th>المحل</th><th>التاريخ</th><th>الكمية</th><th>شراء</th><th>بيع</th><th>الربح</th><th>المتجر</th><th>الحالة</th></tr></thead><tbody>${shown.map(p => { const c = calc(p), s = status(p); return `<tr data-act="open" data-id="${p.id}">${PF.selMode ? `<td>${ck(p)}</td>` : ''}<td>${serial(p)}</td><td>${esc(p.name || '—')}</td><td>${esc(supName(productSupplier(p)))}</td><td>${productDate(p)}</td><td>${fmt(c.qty)}</td><td>${fmt(c.unit)}</td><td>${c.eff ? fmt(c.eff) : '—'}</td><td class="${c.profitU < 0 ? 'neg' : ''}">${c.eff ? fmt(c.profit) : '—'}</td><td>${esc(p.store)}</td><td>${statusPill(s)}</td></tr>` }).join('')}</tbody></table></div>`;
  } else {
    h = `<div class="${PF.mode === 'grid' ? 'pgrid' : 'plistv'}">${shown.map(p => { const c = calc(p), s = status(p), t = thumbOf(p); return `<div class="pc" data-act="open" data-id="${p.id}">${ck(p)}${t ? `<img src="${t}" alt="" loading="lazy">` : `<div class="ph">${ic('img', 28)}</div>`}<div class="pb"><b>${esc(p.name || 'منتج ' + serial(p))}</b><small>#${serial(p)} · ${esc(supName(productSupplier(p)) || 'بدون محل')}</small><small>${c.unit ? money(c.unit) + ' × ' + fmt(c.qty) : 'بدون سعر شراء'}${c.eff ? ' · بيع ' + fmt(c.eff) : ''}</small>${statusPill(s)}</div></div>` }).join('')}</div>`;
  }
  if (L.length > shown.length) h += `<button class="btn wide" data-act="pMore">عرض المزيد (${L.length - shown.length})</button>`;
  $('#plist').innerHTML = h; renderBulk();
}
ACT.pst = a => { PF.st = a.dataset.st; PF.page = 1; $$('#pchips .chip').forEach(c => c.classList.toggle('on', c === a)); renderPList() };
ACT.pMode = a => { PF.mode = a.dataset.m; go('products') };
ACT.pMore = () => { PF.page++; renderPList() };
ACT.pReset = () => { Object.assign(PF, { store: '', sup: '', cat: '', from: '', to: '', page: 1 }); go('products') };
ACT.pSelMode = () => { PF.selMode = !PF.selMode; if (!PF.selMode) PF.sel.clear(); go('products') };
document.addEventListener('change', e => { const c = e.target.closest('[data-ck]'); if (!c) return; c.checked ? PF.sel.add(c.dataset.ck) : PF.sel.delete(c.dataset.ck); renderBulk() });
document.addEventListener('click', e => { if (e.target.closest('[data-ck]')) e.stopPropagation() }, true);
function renderBulk() {
  const b = $('#bulk'); if (!b) return; b.hidden = !PF.selMode; if (!PF.selMode) return;
  b.innerHTML = `<div class="row sb"><b>${PF.sel.size} محدد</b><div class="row"><button class="btn sm" data-act="selAll">تحديد الكل</button><button class="btn sm" data-act="selNone">إلغاء</button></div></div>
  <div class="row wrap"><button class="btn sm" data-act="bulk" data-k="sell">سعر البيع</button><button class="btn sm" data-act="bulk" data-k="margin">سعر من هامش</button><button class="btn sm" data-act="bulk" data-k="cat">التصنيف</button><button class="btn sm" data-act="bulk" data-k="store">المتجر</button><button class="btn sm" data-act="bulk" data-k="rev">اعتماد المراجعة</button><button class="btn sm gold" data-act="bulk" data-k="ai">✨ تحليل بالذكاء الاصطناعي</button><button class="btn sm pri" data-act="bulk" data-k="queue">إضافة إلى السوق العائلي</button><button class="btn sm" data-act="bulk" data-k="zip">تصدير الصور</button><button class="btn sm" data-act="bulk" data-k="archive">أرشفة</button></div>`;
}
ACT.selAll = () => { filtered().forEach(p => PF.sel.add(p.id)); renderPList() };
ACT.selNone = () => { PF.sel.clear(); renderPList() };
ACT.bulk = async a => {
  const k = a.dataset.k, L = [...PF.sel].map(id => DB.products.get(id)).filter(Boolean); if (!L.length) { UI.toast('حدّد منتجات أولاً'); return }
  if (k === 'sell') { const v = await UI.prompt('سعر البيع لـ' + L.length + ' منتج', 'السعر بالريال', '', 'number'); if (v === null || v === '') return; for (const p of L) { p.sell = String(num(v)); p.quick = false; await saveProduct(p) } }
  if (k === 'margin') { const v = await UI.prompt('تسعير تلقائي', 'هامش الربح %', S.margin, 'number'); if (v === null) return; for (const p of L) { const c = calc(p); if (c.unit) { p.sell = String(roundPrice(c.unit * (1 + num(v) / 100) / (1 - num(S.commission) / 100))); p.quick = false; await saveProduct(p) } } }
  if (k === 'cat') { const v = await UI.dialog('التصنيف', `<select name="v">${catOpts('')}</select>`, [{ label: 'إلغاء', v: null }, { label: 'تطبيق', v: x => x.v, cls: 'pri' }]); if (!v) return; for (const p of L) { p.cat = v; p.quick = false; await saveProduct(p) } }
  if (k === 'store') { const v = await UI.dialog('المتجر', `<select name="v">${storeOpts('')}</select>`, [{ label: 'إلغاء', v: null }, { label: 'تطبيق', v: x => x.v, cls: 'pri' }]); if (!v) return; for (const p of L) { p.store = v; p.quick = false; await saveProduct(p) } }
  if (k === 'rev') { let n = 0; for (const p of L) { p.quick = false; if (!missing(p).length) { p.rev = true; n++ } await saveProduct(p, 'اعتماد مراجعة') } UI.toast(`تم اعتماد ${n} منتج` + (L.length - n ? ` · ${L.length - n} ناقص البيانات` : '')) }
  if (k === 'queue') { await queueForSync(L); }
  if (k === 'ai') { PF.sel.clear(); renderPList(); await aiBatch(L.filter(p => p.media.some(m => m.kind === 'photo')).slice(0, 30)); return }
  if (k === 'zip') { await exportFolderZip(null, new Set(L.map(p => p.id))); return }
  if (k === 'archive') { if (!await UI.ask('أرشفة', `أرشفة ${L.length} منتج؟ يمكنك إظهارها من فلتر «مؤرشف».`, 'أرشفة')) return; for (const p of L) { p.archived = true; await saveProduct(p, 'أرشفة') } }
  PF.sel.clear(); renderPList();
};
ACT.open = a => openProduct(a.dataset.id);

/* ================= PRODUCT EDITOR ================= */
let E = null, EDS = null, edTimer = null;
const BASIC = [['name', 'اسم المنتج بالعربية', 'mic'], ['name_en', 'اسم المنتج بالإنجليزية', 'ltr'], ['short', 'الاسم المختصر'], ['desc_short', 'الوصف المختصر', 'area'], ['desc', 'الوصف التفصيلي', 'area'], ['cat', 'التصنيف الرئيسي', 'cat'], ['sub', 'التصنيف الفرعي', 'sub'], ['store', 'المتجر الخاص', 'store'], ['brand', 'العلامة التجارية'], ['maker', 'الشركة المصنعة'], ['origin', 'بلد المنشأ'], ['bc', 'الباركود الخارجي', 'ltr'], ['bc_internal', 'الباركود الداخلي (السوق العائلي)', 'ltr'], ['model', 'رقم الموديل', 'ltr'], ['sku_sup', 'رقم الصنف لدى المورد', 'ltr'], ['keywords', 'الكلمات المفتاحية'], ['tags', 'الوسوم'], ['partner', 'الشريك أو التاجر المسؤول']];
const BASIC_MAIN = ['name', 'name_en', 'cat', 'sub', 'store', 'desc_short', 'bc'];
const PL = [['date', 'تاريخ الشراء', 'date'], ['time', 'وقت الشراء', 'time'], ['supplierId', 'المحل / المورد', 'sup'], ['invoiceId', 'فاتورة الشراء', 'inv'], ['unit_cost', 'سعر شراء القطعة', 'num'], ['qty', 'عدد القطع', 'num'], ['cartons', 'عدد الكراتين / الحزم', 'num'], ['per_carton', 'القطع في كل كرتون', 'num'], ['unit', 'وحدة الشراء', 'unit'], ['discount', 'خصم المورد (مبلغ)', 'num'], ['tax', 'الضريبة', 'num'], ['transport', 'تكلفة النقل', 'num'], ['packing', 'تكلفة التغليف', 'num'], ['extra', 'مصاريف إضافية', 'num'], ['pay_method', 'طريقة الدفع', 'pm'], ['pay_status', 'حالة الدفع', 'ps'], ['paid', 'المبلغ المدفوع', 'num'], ['note', 'ملاحظات الشراء', 'text']];
const UNITS = ['حبة', 'متر', 'كرتون', 'حزمة', 'درزن', 'لفة', 'كيلو', 'علبة', 'طقم'], PMS = ['نقداً', 'تحويل بنكي', 'بطاقة', 'آجل', 'أخرى'], PSS = [['paid', 'مدفوع'], ['partial', 'مدفوع جزئياً'], ['unpaid', 'غير مدفوع']];
const INV = [['received', 'الكمية المستلمة فعلياً', 'num'], ['damaged', 'الكمية التالفة', 'num'], ['returned', 'المرتجعة للمورد', 'num'], ['samples', 'للتصوير أو العينات', 'num'], ['location', 'موقع التخزين'], ['shelf', 'رقم الرف أو الصندوق'], ['recv_date', 'تاريخ الاستلام', 'date'], ['cond', 'حالة البضاعة', 'cond']];
function fieldHTML(id, label, type, val, attrs = '') {
  let inp;
  if (type === 'area') inp = `<div class="iw"><textarea id="${id}" ${attrs} rows="3">${esc(val)}</textarea>${micBtn(id)}</div>`;
  else if (type === 'cat') inp = `<select id="${id}" ${attrs}>${catOpts(val)}</select>`;
  else if (type === 'sub') { const c = catBySlug(E.cat); inp = `<input id="${id}" ${attrs} list="dl_sub" value="${esc(val)}"><datalist id="dl_sub">${(c?.subs || []).map(s => `<option value="${esc(s)}">`).join('')}</datalist>` }
  else if (type === 'store') inp = `<select id="${id}" ${attrs}>${storeOpts(val)}</select>`;
  else if (type === 'sup') inp = `<select id="${id}" ${attrs}>${supOpts(val)}</select>`;
  else if (type === 'inv') inp = `<select id="${id}" ${attrs}>${opt('', '— بدون —', val)}${[...DB.invoices.values()].map(i => opt(i.id, (i.ref || '#' + pad(i.no, 3)) + ' · ' + supName(i.supplierId), val)).join('')}</select>`;
  else if (type === 'unit') inp = `<select id="${id}" ${attrs}>${UNITS.map(u => opt(u, u, val)).join('')}</select>`;
  else if (type === 'pm') inp = `<select id="${id}" ${attrs}>${opt('', '—', val)}${PMS.map(u => opt(u, u, val)).join('')}</select>`;
  else if (type === 'ps') inp = `<select id="${id}" ${attrs}>${opt('', '—', val)}${PSS.map(([v, l]) => opt(v, l, val)).join('')}</select>`;
  else if (type === 'cond') inp = `<select id="${id}" ${attrs}>${opt('', '—', val)}${['سليمة', 'بها ملاحظات', 'تالفة جزئياً', 'لم تصل بعد'].map(u => opt(u, u, val)).join('')}</select>`;
  else if (type === 'select') inp = `<select id="${id}" ${attrs}>${opt('', '—', val)}${(attrs.opts || []).map(u => opt(u, u, val)).join('')}</select>`;
  else if (type === 'num') inp = `<input id="${id}" ${attrs} inputmode="decimal" value="${esc(val)}">`;
  else if (type === 'date' || type === 'time') inp = `<input id="${id}" ${attrs} type="${type}" value="${esc(val)}">`;
  else if (type === 'mic') inp = `<div class="iw"><input id="${id}" ${attrs} value="${esc(val)}">${micBtn(id)}</div>`;
  else inp = `<input id="${id}" ${attrs} ${type === 'ltr' ? 'dir="ltr"' : ''} value="${esc(val)}">`;
  return `<div class="fi"><label class="f" for="${id}">${esc(label)}</label>${inp}</div>`;
}
function openProduct(id) {
  const p = DB.products.get(id); if (!p) return; E = p;
  EDS = UI.sheet(`<div id="edw"></div>`, 'ed');
  EDS.addEventListener('input', edInput); EDS.addEventListener('change', edInput);
  EDS.addEventListener('close', () => { clearTimeout(edTimer); saveProduct(E); E = null; EDS = null; if (VIEW === 'products') renderPList(); else if (['home', 'capture', 'sessions', 'sync', 'folders'].includes(VIEW)) refresh() });
  renderEd();
}
function renderEd() {
  const p = E, s = status(p), c = calc(p), miss = missing(p), t = typeFor(p);
  const photos = p.media.filter(m => m.kind === 'photo' || m.kind === 'video'), enh = p.media.filter(m => m.kind === 'enh');
  const myFiles = buildFileIndex().filter(f => f.p === p);
  const sec = (k, title, body, open, badge) => `<details class="sec" data-sec="${k}" ${open || EDOPEN.has(k) ? 'open' : ''}><summary>${title}${badge ? `<span class="badge">${badge}</span>` : ''}</summary><div class="sb2">${body}</div></details>`;
  $('#edw').innerHTML = `
  <div class="edh"><button class="ib" data-act="close" aria-label="إغلاق">✕</button><div class="edt"><small>QC-${serial(p)}${platNo(p) ? ' · رقم المنصة ' + platNo(p) : ''}</small><b>${esc(p.name || 'منتج بدون اسم')}</b></div><div class="row"><button class="ib" data-act="edMenu" aria-label="المزيد">${ic('more')}</button></div></div>
  <div class="edst">${statusPill(s)}${miss.length && !['synced', 'pub', 'archived'].includes(s) ? `<span class="mut">ناقص: ${miss.join('، ')}</span>` : ''}${p.sync?.dirty ? '<span class="pill" style="--c:#d97706">تعديلات لم تُزامن</span>' : ''}${p.ai?.pending ? '<span class="pill" style="--c:#7c3aed">اقتراحات تنتظر مراجعتك</span>' : ''}${p.sync?.err ? `<span class="neg" style="font-size:14px">${esc(p.sync.err)}</span>` : ''}</div>
  ${typeof aiPanel === 'function' ? aiPanel(p) : ''}${!p.ai?.pending && p.media.some(m => m.kind === 'photo') ? `<div class="aibar"><button class="btn gold" data-act="aiProd">✨ تجهيز بالذكاء الاصطناعي</button><small>اسم عربي وإنجليزي، تصنيف، وصف، مواصفات، قراءة العبوة</small></div>` : ''}
  ${sec('media', 'الصور والفيديو', `
    <div class="gal" id="gal">${photos.map(m => galItem(m, p)).join('') || '<div class="empty sm">لا توجد صور</div>'}</div>
    <p class="hint">اسحب الصورة مع الضغط المطوّل لتغيير الترتيب · النجمة = الصورة الرئيسية</p>
    <div class="row wrap"><label class="btn sm" for="edCam">${ic('cam', 18)} تصوير</label><label class="btn sm" for="edGal">${ic('img', 18)} من المعرض</label><label class="btn sm" for="edVid">${ic('video', 18)} فيديو</label></div>
    <h4 class="h4">الصور المحسّنة <small class="mut">(منفصلة — الأصلية لا تُستبدل)</small></h4>
    <div class="gal">${enh.map(m => galItem(m, p)).join('') || '<div class="empty sm">لم يتم تحسين أي صورة بعد — اضغط ✨ على أي صورة</div>'}</div>`, true, photos.length)}
  ${sec('basic', 'المعلومات الأساسية', `<div class="fgrid">${BASIC.filter(b => BASIC_MAIN.includes(b[0])).map(([k, l, ty]) => fieldHTML('e_' + k, l, ty || 'text', p[k], `data-f="${k}"`)).join('')}</div>
    <details class="more" ${EDOPEN.has('basicmore') ? 'open' : ''} data-more="basicmore"><summary>المزيد من التفاصيل (العلامة، المنشأ، الموديل، الكلمات المفتاحية…)</summary><div class="fgrid">${BASIC.filter(b => !BASIC_MAIN.includes(b[0])).map(([k, l, ty]) => fieldHTML('e_' + k, l, ty || 'text', p[k], `data-f="${k}"`)).join('')}</div></details>`, true)}
  ${sec('buy', 'بيانات الشراء', `${p.purchases.map((l, i) => purchaseCard(l, i)).join('')}<button class="btn sm" data-act="plAdd">+ عملية شراء جديدة لنفس المنتج</button>
    <div class="calc" id="buyCalc"></div>`, false, p.purchases.length > 1 ? p.purchases.length + ' عمليات' : '')}
  ${sec('sell', 'بيانات البيع والأرباح', `<div class="fgrid">
      <div class="fi"><label class="f" for="e_sell_sug">سعر البيع المقترح</label><div class="iw"><input id="e_sell_sug" data-f="sell_sug" inputmode="decimal" value="${esc(p.sell_sug)}"><button type="button" class="ib txt" data-act="suggest">احسب</button></div></div>
      ${fieldHTML('e_sell', 'سعر البيع النهائي', 'num', p.sell, 'data-f="sell"')}${fieldHTML('e_sell_min', 'أقل سعر مسموح', 'num', p.sell_min, 'data-f="sell_min"')}
      ${fieldHTML('e_offer', 'سعر العرض', 'num', p.offer, 'data-f="offer"')}${fieldHTML('e_offer_pct', 'نسبة الخصم %', 'num', p.offer_pct, 'data-f="offer_pct"')}
      ${fieldHTML('e_offer_from', 'بداية العرض', 'date', p.offer_from, 'data-f="offer_from"')}${fieldHTML('e_offer_to', 'نهاية العرض', 'date', p.offer_to, 'data-f="offer_to"')}
    </div><label class="cb"><input type="checkbox" data-f="price_later" ${p.price_later ? 'checked' : ''}> تحديد سعر البيع لاحقاً</label>
    <div class="calc" id="sellCalc"></div>`, false)}
  ${sec('specs', 'المواصفات', `<div class="fi"><label class="f" for="e_type">نوع المواصفات</label><select id="e_type" data-f="type">${opt('', 'تلقائي حسب التصنيف (' + t.label + ')', p.type)}${S.types.map(x => opt(x.key, x.label, p.type)).join('')}</select></div>
    <div class="fgrid">${t.fields.map(f => fieldHTML('sp_' + f.k, f.l, f.t === 'num' ? 'num' : f.t === 'date' ? 'date' : 'text', p.specs?.[f.k], `data-sp="${f.k}" ${f.k === 'color' ? 'list="dl_colors"' : f.k === 'size' ? 'list="dl_sizes"' : ''}`)).join('')}</div>${COLOR_DL}${SIZE_DL}
    <p class="hint">أضف أنواعاً وخانات جديدة من الإعدادات ← المواصفات والتصنيفات.</p>`, false)}
  ${sec('var', 'الألوان والمقاسات والخيارات', `
    <div class="chips">${QCOLORS.slice(0, 12).map(x => `<button class="chip" data-act="vAdd" data-color="${x}">+ ${x}</button>`).join('')}</div>
    <div class="chips">${QSIZES.map(x => `<button class="chip" data-act="vAdd" data-size="${x}">+ ${x}</button>`).join('')}</div>
    <div id="vlist">${p.variants.map((v, i) => variantRow(v, i)).join('') || '<p class="mut">لا توجد خيارات — المنتج بخيار واحد.</p>'}</div>
    ${p.variants.length ? `<p class="mut" id="vsum"></p>` : ''}<button class="btn sm" data-act="vAdd">+ خيار مخصص</button>`, false, p.variants.length || '')}
  ${sec('inv', 'المخزون والاستلام', `<div class="fgrid">${INV.map(([k, l, ty]) => fieldHTML('in_' + k, l, ty || 'text', p.inv?.[k], `data-inv="${k}"`)).join('')}</div><div class="calc" id="invCalc"></div>`, false)}
  ${sec('notes', 'الملاحظات', `<div class="fi"><label class="f" for="e_notes">ملاحظات خاصة (لا تظهر للزبائن)</label><div class="iw"><textarea id="e_notes" data-f="notes" rows="3">${esc(p.notes)}</textarea>${micBtn('e_notes')}</div></div>
    <div id="voices">${(p.voice || []).map((m, i) => `<div class="voice"><audio controls preload="none" data-mid="${m.id}"></audio><button class="ib" data-act="vDel" data-i="${i}" aria-label="حذف">${ic('trash', 18)}</button></div>`).join('')}</div>
    <button class="btn sm" data-act="edVoice">${ic('mic', 18)} <span>ملاحظة صوتية</span></button>`, false, (p.voice || []).length || '')}
  ${sec('files', 'أسماء الملفات والمجلد', `<div class="fi"><label class="f" for="e_fname">اسم الصور (اتركه فارغاً للتسمية التلقائية)</label><input id="e_fname" data-f="fname" value="${esc(p.fname)}" placeholder="${esc(autoBase(p))}"></div>
    <p class="mut">المجلد: <code>${esc(folderOf(p))}</code></p><ul class="files">${myFiles.map(f => `<li><code>${esc(f.fn)}</code></li>`).join('') || '<li class="mut">لا توجد ملفات</li>'}</ul>
    <p class="hint">الاسم يتحدث تلقائياً عند تعديل البيانات. عند الإرسال للسوق تُستخدم أسماء عامة مثل <code>${esc(publicName(p, 0))}</code></p>`, false)}
  ${sec('hist', 'السجل والمزامنة', `<p class="mut">أُنشئ ${dlabel(dkey(p.created))} ${tkey(p.created)} · آخر تعديل ${dlabel(dkey(p.updated))} ${tkey(p.updated)}</p>
    <p class="mut">المزامنة: ${esc(p.sync?.state ? STATUS[p.sync.state === 'pub' ? 'pub' : p.sync.state]?.[0] || p.sync.state : 'لم تتم')}${p.sync?.at ? ' · ' + dlabel(dkey(p.sync.at)) : ''}${p.sync?.err ? ' · ' + esc(p.sync.err) : ''}</p>
    ${p.sync?.code ? `<p class="mut">في السوق العائلي: ${esc(p.sync.code)}${p.sync.internal ? ' · ' + esc(p.sync.internal) : ''}</p>` : ''}
    ${p.sync?.dups?.length ? `<div class="alert soft">المنصة فيها منتج مشابه. اختر:</div>${p.sync.dups.map(d => `<div class="row sb"><span>${esc(d.name)} <small class="mut">${esc(d.code || '')} · ${money(num(d.price))}</small></span><button class="btn sm pri" data-act="syLink" data-uid="${esc(d.uid)}">ربط وتحديثه</button></div>`).join('')}<button class="btn sm" data-act="syNew">إرسال كمنتج مستقل جديد</button>` : ''}
    ${p.sync?.conflicts?.length ? `<p class="alert soft">آخر مزامنة وجدت تعديلاً على المنصة في: ${p.sync.conflicts.map(x => esc(x.field)).join('، ')} — اعتُمدت نسختك وبقيت السابقة في سجل المنصة.</p>` : ''}
    <div class="row wrap">${p.sync?.state === 'synced' ? '<button class="btn sm" data-act="syPub">نشره للزبائن الآن</button>' : ''}<button class="btn sm" data-act="edPriceCmp">مقارنة أسعار الموردين لهذا المنتج</button></div>`, !!p.sync?.dups?.length)}
  <div class="edf"><button class="btn" data-act="edRev">${p.rev ? 'إلغاء الاعتماد' : 'مراجعة واعتماد'}</button><button class="btn pri" data-act="edQueue">${p.sync?.state === 'synced' || p.sync?.state === 'pub' ? 'تحديث في السوق العائلي' : 'إضافة إلى السوق العائلي'}</button></div>
  <input type="file" id="edCam" accept="image/*" capture="environment" multiple hidden><input type="file" id="edGal" accept="image/*,video/*" multiple hidden><input type="file" id="edVid" accept="video/*" capture="environment" hidden>`;
  $$('details[data-more]', EDS).forEach(d => d.addEventListener('toggle', () => d.open ? EDOPEN.add(d.dataset.more) : EDOPEN.delete(d.dataset.more)));
  $$('details.sec', EDS).forEach(d => d.addEventListener('toggle', () => d.open ? EDOPEN.add(d.dataset.sec) : EDOPEN.delete(d.dataset.sec)));
  $$('audio[data-mid]', EDS).forEach(async a => a.src = await mediaURL(a.dataset.mid));
  ['edCam', 'edGal', 'edVid'].forEach(id => $('#' + id).addEventListener('change', async e => { const f = [...e.target.files]; e.target.value = ''; for (const x of f) { const m = await saveMedia(x, x.type.startsWith('video') ? 'video' : 'photo'); if (m) { E.media.push(m); if (!E.mainMedia && m.kind === 'photo') E.mainMedia = m.id } } E.quick = false; await saveProduct(E, 'إضافة صور'); renderEd() }));
  galDrag(); edCalc();
}
const EDOPEN = new Set();
function galItem(m, p) {
  return `<div class="gi ${m.id === p.mainMedia ? 'main' : ''}" data-mid="${m.id}">${m.thumb ? `<img src="${m.thumb}" alt="" draggable="false">` : `<div class="ph">${ic('video')}</div>`}
  ${m.kind === 'video' ? '<span class="tag">فيديو</span>' : m.kind === 'enh' ? '<span class="tag gold">محسّنة</span>' : m.sharp !== undefined && m.sharp < 60 ? '<span class="tag red">غير واضحة</span>' : m.id === p.mainMedia ? '<span class="tag">الرئيسية</span>' : ''}
  <div class="gb">${m.kind !== 'video' ? `<button data-act="mMain" data-mid="${m.id}" aria-label="رئيسية">${ic('star', 16)}</button>` : ''}<button data-act="mView" data-mid="${m.id}" aria-label="عرض">${ic('img', 16)}</button>${m.kind === 'photo' ? `<button data-act="mRot" data-mid="${m.id}" aria-label="تدوير">${ic('rot', 16)}</button><button data-act="mCrop" data-mid="${m.id}" aria-label="قص">${ic('crop', 16)}</button><button data-act="mEnh" data-mid="${m.id}" aria-label="تحسين">${ic('wand', 16)}</button>` : ''}<button data-act="mDel" data-mid="${m.id}" aria-label="حذف">${ic('trash', 16)}</button></div></div>`;
}
function purchaseCard(l, i) {
  const ses = DB.sessions.get(l.sessionId);
  return `<div class="pl" data-pl="${i}"><div class="row sb"><b>عملية شراء ${i + 1}${ses ? ` · جلسة #${pad(ses.no, 3)}` : ''}</b>${E.purchases.length > 1 ? `<button class="ib" data-act="plDel" data-i="${i}" aria-label="حذف">${ic('trash', 18)}</button>` : ''}</div>
  <div class="fgrid">${PL.slice(0, 6).map(([k, lb, ty]) => fieldHTML(`pl${i}_${k}`, lb, ty, l[k], `data-pl="${i}" data-k="${k}"`)).join('')}</div>
  <details class="more"><summary>تكاليف ودفع وتفاصيل إضافية</summary><div class="fgrid">${PL.slice(6).map(([k, lb, ty]) => fieldHTML(`pl${i}_${k}`, lb, ty, l[k], `data-pl="${i}" data-k="${k}"`)).join('')}</div></details>
  <div class="plc" id="plc${i}"></div></div>`;
}
function variantRow(v, i) {
  const photos = E.media.filter(m => m.kind === 'photo' || m.kind === 'enh');
  return `<div class="vr"><div class="fgrid v">
    ${fieldHTML(`v${i}_color`, 'اللون', 'text', v.color, `data-v="${i}" data-k="color" list="dl_colors"`)}${fieldHTML(`v${i}_size`, 'المقاس', 'text', v.size, `data-v="${i}" data-k="size" list="dl_sizes"`)}
    ${fieldHTML(`v${i}_qty`, 'الكمية', 'num', v.qty, `data-v="${i}" data-k="qty"`)}${fieldHTML(`v${i}_bc`, 'الباركود', 'ltr', v.bc, `data-v="${i}" data-k="bc"`)}
    ${fieldHTML(`v${i}_buy`, 'سعر شراء خاص', 'num', v.buy, `data-v="${i}" data-k="buy"`)}${fieldHTML(`v${i}_sell`, 'سعر بيع خاص', 'num', v.sell, `data-v="${i}" data-k="sell"`)}
    <div class="fi"><label class="f" for="v${i}_avail">التوفر</label><select id="v${i}_avail" data-v="${i}" data-k="avail">${['متوفر', 'كمية محدودة', 'نفد', 'قريباً'].map(x => opt(x, x, v.avail)).join('')}</select></div>
    <div class="fi"><label class="f" for="v${i}_media">صورة الخيار</label><select id="v${i}_media" data-v="${i}" data-k="media">${opt('', '— بدون —', v.media)}${photos.map((m, j) => opt(m.id, (m.kind === 'enh' ? 'محسّنة ' : 'صورة ') + (j + 1), v.media)).join('')}</select></div>
  </div><button class="btn sm ghost" data-act="vDelRow" data-i="${i}">حذف الخيار</button></div>`;
}
function edInput(e) {
  const t = e.target; if (!E || !t.matches('input,select,textarea') || t.type === 'file') return;
  const val = t.type === 'checkbox' ? t.checked : t.value; let rerender = false;
  if (t.dataset.f) { const k = t.dataset.f; E[k] = val; if (k === 'cat' || k === 'type') rerender = e.type === 'change'; if (k === 'offer_pct' && num(val) && num(E.sell)) { E.offer = String(roundPrice(num(E.sell) * (1 - num(val) / 100))); const o = $('#e_offer'); if (o) o.value = E.offer } if (k === 'offer' && num(val) && num(E.sell)) { E.offer_pct = String(Math.round((1 - num(val) / num(E.sell)) * 100)); const o = $('#e_offer_pct'); if (o) o.value = E.offer_pct } }
  else if (t.dataset.sp) { E.specs = E.specs || {}; E.specs[t.dataset.sp] = val }
  else if (t.dataset.pl !== undefined && t.dataset.k) { E.purchases[+t.dataset.pl][t.dataset.k] = val }
  else if (t.dataset.v !== undefined && t.dataset.k) { E.variants[+t.dataset.v][t.dataset.k] = val }
  else if (t.dataset.inv) { E.inv = E.inv || {}; E.inv[t.dataset.inv] = val }
  else return;
  E.quick = false; if (E.rev && missing(E).length) E.rev = false;
  clearTimeout(edTimer); edTimer = setTimeout(() => saveProduct(E), 500);
  if (rerender) renderEd(); else edCalc();
}
function edCalc() {
  if (!E || !EDS) return; const c = calc(E);
  E.purchases.forEach((l, i) => { const el = $('#plc' + i); if (el) el.innerHTML = `الإجمالي <b>${money(lineGross(l))}</b> · تكلفة القطعة النهائية <b>${money(lineQty(l) ? lineGross(l) / lineQty(l) : 0)}</b> · المدفوع ${money(linePaid(l))} · المتبقي للمورد <b class="${lineGross(l) - linePaid(l) > 0.0005 ? 'neg' : ''}">${money(Math.max(0, lineGross(l) - linePaid(l)))}</b>` });
  const bc = $('#buyCalc'); if (bc) bc.innerHTML = `<div><small>إجمالي القطع</small><b>${fmt(c.qty)}</b></div><div><small>إجمالي تكلفة الشراء</small><b>${money(c.gross)}</b></div><div><small>متوسط تكلفة القطعة</small><b>${money(c.unit)}</b></div><div><small>المتبقي للموردين</small><b class="${c.due ? 'neg' : ''}">${money(c.due)}</b></div>`;
  const sc = $('#sellCalc'); if (sc) sc.innerHTML = `<div><small>التكلفة النهائية للقطعة</small><b>${money(c.unit)}</b></div><div><small>سعر البيع المعتمد${offerActive(E) ? ' (عرض)' : ''}</small><b>${c.eff ? money(c.eff) : '—'}</b></div>
    <div><small>عمولة السوق العائلي ${fmt(S.commission)}%</small><b>${money(c.comm)}</b></div><div><small>صافي ربح القطعة</small><b class="${c.profitU < 0 ? 'neg' : 'pos'}">${c.eff ? money(c.profitU) : '—'}</b></div>
    <div><small>الربح الإجمالي (قبل العمولة)</small><b>${c.eff ? money(c.grossProfit) : '—'}</b></div><div><small>صافي الربح المتوقع</small><b class="${c.profit < 0 ? 'neg' : 'pos'}">${c.eff ? money(c.profit) : '—'}</b></div>
    <div><small>هامش الربح</small><b>${c.eff ? fmt(Math.round(c.marginPct * 10) / 10) + '%' : '—'}</b></div><div><small>السعر المقترح (هامش ${fmt(marginFor(E))}%)</small><b>${c.suggest ? money(c.suggest) : '—'}</b></div>
    ${c.below ? '<p class="alert">⚠️ سعر البيع أقل من التكلفة</p>' : ''}${c.belowMin ? '<p class="alert">⚠️ سعر البيع أقل من أقل سعر مسموح</p>' : ''}${c.eff && S.rounding !== 'none' && roundPrice(c.eff) !== r3(c.eff) ? `<p class="alert soft">السعر لا يطابق سياسة التقريب (${S.rounding === 'int' ? 'أعداد صحيحة' : 'نصف ريال'}) — المقترح ${money(roundPrice(c.eff))}</p>` : ''}`;
  const ic2 = $('#invCalc'); if (ic2) ic2.innerHTML = `<div><small>المشتراة</small><b>${fmt(c.qty)}</b></div><div><small>المستلمة</small><b>${fmt(c.received)}</b></div><div><small>المتاحة للبيع</small><b>${fmt(c.avail)}</b></div><div><small>قيمة المخزون</small><b>${money(c.value)}</b></div>`;
  const vs = $('#vsum'); if (vs) vs.textContent = `مجموع كميات الخيارات: ${fmt(c.varQty)} من ${fmt(c.qty)} قطعة مشتراة` + (c.varQty !== c.qty ? ' — غير متطابق' : ' ✓');
  const st = $('.edst .pill', EDS); if (st) { const s = status(E); st.outerHTML = statusPill(s) }
}
ACT.suggest = () => { const c = calc(E); if (!c.unit) { UI.toast('أدخل سعر الشراء أولاً'); return } E.sell_sug = String(c.suggest); $('#e_sell_sug').value = E.sell_sug; if (!num(E.sell)) { E.sell = E.sell_sug; $('#e_sell').value = E.sell } saveProduct(E); edCalc() };
ACT.plAdd = async () => { const ses = activeSession(); E.purchases.push(newPurchase({ supplierId: ses?.supplierId || productSupplier(E), sessionId: ses?.id || '', unit: E.purchases[0]?.unit || 'حبة' })); EDOPEN.add('buy'); await saveProduct(E, 'شراء إضافي'); renderEd() };
ACT.plDel = async a => { if (!await UI.ask('حذف عملية الشراء', 'حذف هذه العملية من سجل المنتج؟', 'حذف', 1)) return; E.purchases.splice(+a.dataset.i, 1); await saveProduct(E); renderEd() };
ACT.vAdd = async a => { E.variants.push({ id: uuid(), color: a.dataset.color || '', size: a.dataset.size || '', qty: '', bc: '', buy: '', sell: '', avail: 'متوفر', media: '' }); EDOPEN.add('var'); E.quick = false; await saveProduct(E); renderEd(); setTimeout(() => $(`#v${E.variants.length - 1}_qty`)?.focus(), 50) };
ACT.vDelRow = async a => { E.variants.splice(+a.dataset.i, 1); await saveProduct(E); renderEd() };
ACT.edVoice = a => recordVoice(a, async m => { E.voice = [...(E.voice || []), m]; await saveProduct(E); EDOPEN.add('notes'); renderEd() });
ACT.vDel = async a => { const m = E.voice.splice(+a.dataset.i, 1)[0]; if (m) dbDel('media', m.id); await saveProduct(E); renderEd() };
ACT.mMain = async a => { E.mainMedia = a.dataset.mid; await saveProduct(E); renderEd() };
ACT.mDel = async a => { if (!await UI.ask('حذف', 'حذف هذا الملف نهائياً؟', 'حذف', 1)) return; const id = a.dataset.mid; E.media = E.media.filter(m => m.id !== id); E.variants.forEach(v => { if (v.media === id) v.media = '' }); if (E.mainMedia === id) E.mainMedia = E.media.find(m => m.kind === 'photo')?.id || ''; await dbDel('media', id); dropURL(id); await saveProduct(E, 'حذف صورة'); renderEd() };
ACT.mRot = async a => { const id = a.dataset.mid, m = await dbGet('media', id); const meta = await replaceMediaBlob(id, await rotateBlob(m.blob, 90)); updMeta(meta); await saveProduct(E); renderEd() };
function updMeta(meta) { if (!meta) return; const i = E.media.findIndex(m => m.id === meta.id); if (i >= 0) E.media[i] = { ...E.media[i], ...meta } }
ACT.mView = async a => {
  const id = a.dataset.mid, m = E.media.find(x => x.id === id), url = await mediaURL(id), rec = await dbGet('media', id);
  const s = UI.sheet(`<div class="edh"><button class="ib" data-act="close">✕</button><div class="edt"><b>${m.kind === 'video' ? 'فيديو' : 'صورة'}</b><small>${m.w ? m.w + '×' + m.h + ' · ' : ''}${fmt(m.size / 1024)} KB</small></div></div><div class="viewer">${m.kind === 'video' ? `<video src="${url}" controls playsinline></video>` : `<img src="${url}" alt="">`}</div>${rec?.orig ? '<div class="row" style="padding:12px"><button class="btn" data-act="mRestore" data-mid="' + id + '">استرجاع الصورة الأصلية</button></div>' : ''}`, 'dark');
};
ACT.mRestore = async a => { const meta = await restoreOriginal(a.dataset.mid); updMeta(meta); await saveProduct(E); history.back(); setTimeout(renderEd, 50); UI.toast('تم استرجاع الأصلية') };
ACT.mEnh = async a => {
  const bg = await UI.dialog('تحسين الصورة', '<p class="mut">تحسين الإضاءة والألوان والوضوح ووضع المنتج على خلفية مربعة. تُحفظ نسخة منفصلة وتبقى الأصلية كما هي.</p>', [{ label: 'خلفية بيضاء', v: '#ffffff', cls: 'pri' }, { label: 'رمادية فاتحة', v: '#eeeeee' }, { label: 'بيج', v: '#f3ebdd' }, { label: 'إلغاء', v: null }]);
  if (!bg) return; UI.toast('جارٍ التحسين…', 8000);
  const m = await dbGet('media', a.dataset.mid); const blob = await enhanceBlob(m.blob, bg);
  const meta = await saveMedia(new File([blob], 'enh.jpg', { type: 'image/jpeg' }), 'enh', { parent: m.id, bg });
  if (meta) { E.media.push(meta); if (!E.mainMedia || E.mainMedia === m.id) E.mainMedia = meta.id; await saveProduct(E, 'تحسين صورة'); EDOPEN.add('media'); renderEd(); UI.toast('تم إنشاء صورة محسّنة ✓') }
};
ACT.mCrop = async a => {
  const id = a.dataset.mid, rec = await dbGet('media', id), url = URL.createObjectURL(rec.blob), img = await loadImg(url);
  const s = UI.sheet(`<div class="edh"><button class="ib" data-act="close">✕</button><div class="edt"><b>قص الصورة</b><small>اسحب الصورة لتحديد المنطقة</small></div><button class="btn pri sm" id="cropOk">تطبيق</button></div>
    <div class="cropw"><canvas id="cropc"></canvas></div><div class="row wrap" style="padding:12px"><select id="cropAr" style="width:auto">${opt('1', 'مربع 1:1', '1')}${opt('0.75', 'عمودي 3:4', '')}${opt('1.333', 'أفقي 4:3', '')}${opt('0', 'الأصلي', '')}</select><label class="f" style="flex:1">تكبير<input type="range" id="cropZ" min="1" max="3" step="0.01" value="1"></label></div>`, 'dark');
  const cv = $('#cropc', s), cx = cv.getContext('2d'); let ar = 1, z = 1, ox = 0, oy = 0;
  const box = () => { const W = Math.min(innerWidth - 24, 600); const a2 = ar || img.naturalWidth / img.naturalHeight; return { W, H: Math.round(W / a2) } };
  const draw = () => { const { W, H } = box(); cv.width = W; cv.height = H; const sc = Math.max(W / img.naturalWidth, H / img.naturalHeight) * z; const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc; ox = Math.min(0, Math.max(W - dw, ox)); oy = Math.min(0, Math.max(H - dh, oy)); cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H); cx.drawImage(img, ox, oy, dw, dh); return { sc, W, H } };
  const center = () => { const { W, H } = box(); const sc = Math.max(W / img.naturalWidth, H / img.naturalHeight) * z; ox = (W - img.naturalWidth * sc) / 2; oy = (H - img.naturalHeight * sc) / 2; draw() };
  center(); let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, ox, oy }; cv.setPointerCapture(e.pointerId) });
  cv.addEventListener('pointermove', e => { if (!drag) return; ox = drag.ox + (e.clientX - drag.x); oy = drag.oy + (e.clientY - drag.y); draw() });
  cv.addEventListener('pointerup', () => drag = null);
  $('#cropAr', s).onchange = e => { ar = num(e.target.value); center() }; $('#cropZ', s).oninput = e => { z = num(e.target.value); center() };
  $('#cropOk', s).onclick = async () => {
    const { sc, W, H } = draw(); const k = 1 / sc, out = document.createElement('canvas'); out.width = Math.round(W * k); out.height = Math.round(H * k);
    out.getContext('2d').drawImage(img, -ox * k, -oy * k, out.width, out.height, 0, 0, out.width, out.height);
    const meta = await replaceMediaBlob(id, await canvasBlob(out, 'image/jpeg', .9)); URL.revokeObjectURL(url); updMeta(meta); await saveProduct(E, 'قص صورة'); history.back(); setTimeout(renderEd, 60); UI.toast('تم القص — الأصلية محفوظة ويمكن استرجاعها');
  };
};
function galDrag() {
  const g = $('#gal', EDS); if (!g) return; let dragEl = null, timer = null;
  g.addEventListener('pointerdown', e => { const it = e.target.closest('.gi'); if (!it || e.target.closest('button')) return; timer = setTimeout(() => { dragEl = it; it.classList.add('drag'); g.setPointerCapture(e.pointerId); navigator.vibrate?.(20) }, 280) });
  g.addEventListener('pointermove', e => { if (!dragEl) { return } e.preventDefault(); const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('.gi'); if (over && over !== dragEl && over.parentNode === g) { const r = over.getBoundingClientRect(), after = (e.clientX - r.left) < r.width / 2; g.insertBefore(dragEl, after ? over.nextSibling : over) } });
  const end = async () => { clearTimeout(timer); if (!dragEl) return; dragEl.classList.remove('drag'); dragEl = null; const order = $$('.gi', g).map(x => x.dataset.mid); const rest = E.media.filter(m => !order.includes(m.id)); E.media = [...order.map(id => E.media.find(m => m.id === id)), ...rest]; await saveProduct(E); UI.toast('تم تغيير الترتيب') };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end); g.addEventListener('contextmenu', e => e.preventDefault());
}
ACT.edRev = async () => { if (!E.rev) { E.quick = false; const m = missing(E); if (m.length) { UI.toast('أكمل أولاً: ' + m.join('، ')); return } } E.rev = !E.rev; await saveProduct(E, E.rev ? 'اعتماد مراجعة' : 'إلغاء اعتماد'); renderEd(); UI.toast(E.rev ? 'جاهز للمزامنة ✓' : 'تم إلغاء الاعتماد') };
ACT.edQueue = async () => { E.quick = false; await queueForSync([E]); renderEd() };
ACT.edMenu = async () => {
  const v = await UI.dialog('خيارات المنتج #' + serial(E), '', [{ label: 'نسخ المنتج وتعديل الاختلافات', v: 'copy' }, { label: E.archived ? 'إلغاء الأرشفة' : 'أرشفة', v: 'arch' }, { label: 'تصدير صوره (ZIP)', v: 'zip' }, { label: 'نشر — تأكيد يدوي', v: 'pub' }, { label: 'حذف المنتج نهائياً', v: 'del', cls: 'red' }, { label: 'إغلاق', v: null }]);
  if (v === 'copy') { const c = newProduct({ ...JSON.parse(JSON.stringify(E)), id: uuid(), created: Date.now(), media: [], voice: [], mainMedia: '', sync: { state: '' }, rev: false, quick: false, fname: '' }); c.no = S.seq; c.purchases = c.purchases.map(l => ({ ...l, id: uuid() })); c.variants = c.variants.map(x => ({ ...x, id: uuid(), media: '' })); c.name = E.name + ' (نسخة)'; await saveProduct(c, 'نسخ منتج'); await saveS(); history.back(); setTimeout(() => openProduct(c.id), 80) }
  if (v === 'arch') { E.archived = !E.archived; await saveProduct(E, E.archived ? 'أرشفة' : 'إلغاء أرشفة'); renderEd() }
  if (v === 'zip') exportFolderZip(null, new Set([E.id]));
  if (v === 'pub') { E.sync = { ...E.sync, state: 'pub', at: Date.now() }; await saveProduct(E, 'تأكيد نشر'); renderEd() }
  if (v === 'del') { if (!await UI.ask('حذف المنتج', 'سيتم حذف المنتج وكل صوره وملاحظاته نهائياً من الجهاز.', 'حذف نهائياً', 1)) return; const p = E; history.back(); await deleteProduct(p); refresh() }
};
ACT.edPriceCmp = () => priceCompare(E);
