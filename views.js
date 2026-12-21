/* FamilySouq Quick Capture — sessions, suppliers, invoices, reports, folders, sync, settings, backup, boot */
'use strict';

/* ================= SESSIONS ================= */
ACT.newSession = async () => {
  const cur = activeSession();
  if (cur) { const v = await UI.dialog('جلسة جارية', `الجلسة الحالية مع <b>${esc(supName(cur.supplierId) || 'بدون محل')}</b>. ماذا تريد؟`, [{ label: 'إنهاء الحالية وبدء جديدة', v: 'end', cls: 'pri' }, { label: 'إيقافها مؤقتاً وبدء جديدة', v: 'pause' }, { label: 'إلغاء', v: null }]); if (!v) return; cur.status = v === 'end' ? 'done' : 'paused'; if (v === 'end') cur.end = Date.now(); await saveSession(cur) }
  const v = await UI.dialog('جلسة تسوق جديدة', `
    <label class="f" for="ns_sup">المحل / المورد</label><select id="ns_sup" name="sup">${supOpts(S.lastSupplier)}</select>
    <p class="mut" style="margin:6px 0">أو أضف محلاً جديداً:</p>
    <div class="g2"><input name="nname" placeholder="اسم المحل الجديد"><input name="narea" placeholder="المنطقة (مثلاً: سوق مطرح)"></div>
    <label class="f" for="ns_store" style="margin-top:8px">المتجر الذي تشتري له</label><select id="ns_store" name="store">${storeOpts(S.lastStore)}</select>
    <p class="mut">التاريخ والوقت يُسجلان تلقائياً: ${dlabel(dkey(Date.now()))} ${tkey(Date.now())}</p>`, [{ label: 'إلغاء', v: null }, { label: 'بدء الجلسة', v: x => x, cls: 'pri' }]);
  if (!v) return;
  let sid = v.sup;
  if (v.nname?.trim()) { const ex = [...DB.suppliers.values()].find(s => normName(s.shop_name) === normName(v.nname)); if (ex) sid = ex.id; else { const s = newSupplier({ shop_name: v.nname.trim(), area: v.narea || '' }); await saveSupplier(s); sid = s.id } }
  S.sesSeq = (S.sesSeq || 0) + 1;
  const ses = { id: uuid(), no: S.sesSeq, supplierId: sid || '', store: v.store || '', start: Date.now(), end: 0, status: 'active', invoices: [], transport: '', note: '', loc: DB.suppliers.get(sid)?.area || '' };
  await saveSession(ses); S.activeSession = ses.id; S.lastSupplier = sid || S.lastSupplier; S.lastStore = v.store || S.lastStore; await saveS(); logAct('بدء جلسة', 'جلسة ' + pad(ses.no, 3), supName(sid));
  D.supplierId = sid; D.store = v.store; await saveDraft(); go('capture');
};
ACT.sesPause = async a => { const s = DB.sessions.get(a.dataset.id) || activeSession(); if (!s) return; s.status = s.status === 'paused' ? 'active' : 'paused'; if (s.status === 'active') S.activeSession = s.id; await saveSession(s); await saveS(); refresh() };
ACT.sesEnd = async a => {
  const s = DB.sessions.get(a.dataset.id) || activeSession(); if (!s) return; const L = sessionLines(s.id);
  if (!await UI.ask('إنهاء الجلسة', `<p>${L.length} منتج · ${fmt(sum(L, x => lineQty(x.l)))} قطعة</p><p>المبلغ المطلوب دفعه: <b>${money(sum(L, x => lineGross(x.l)) - sum(L, x => linePaid(x.l)))}</b></p>`, 'إنهاء')) return;
  s.status = 'done'; s.end = Date.now(); if (S.activeSession === s.id) S.activeSession = ''; await saveSession(s); await saveS(); logAct('إنهاء جلسة', 'جلسة ' + pad(s.no, 3)); go('sessions', s.id);
};
ACT.sesResume = async a => { const s = DB.sessions.get(a.dataset.id); const cur = activeSession(); if (cur && cur.id !== s.id) { cur.status = 'paused'; await saveSession(cur) } s.status = 'active'; s.end = 0; S.activeSession = s.id; await saveSession(s); await saveS(); D.supplierId = s.supplierId; D.store = s.store; await saveDraft(); go('capture') };
VIEWS.sessions = id => {
  const list = [...DB.sessions.values()].sort((a, b) => b.start - a.start), cur = DB.sessions.get(id) || activeSession() || list[0];
  if (!cur) return `<div class="empty">لا توجد جلسات بعد<br><button class="btn pri" data-act="newSession" style="margin-top:12px">بدء جلسة تسوق</button></div>`;
  const L = sessionLines(cur.id), tot = sum(L, x => lineGross(x.l)), paid = sum(L, x => linePaid(x.l)), pcs = sum(L, x => lineQty(x.l));
  const invs = [...DB.invoices.values()].filter(i => i.sessionId === cur.id), invTot = sum(invs, i => num(i.total));
  return `
  <div class="card">
    <div class="row sb"><div><small class="mut">جلسة #${pad(cur.no, 3)} · ${dlabel(dkey(cur.start))} ${tkey(cur.start)}${cur.end ? ' ← ' + tkey(cur.end) : ''}</small><h2>${esc(supName(cur.supplierId) || 'بدون محل')}</h2><span class="mut">للمتجر: ${esc(cur.store || '—')}${cur.loc ? ' · ' + esc(cur.loc) : ''}</span></div>
    <span class="pill" style="--c:${cur.status === 'done' ? '#16a34a' : cur.status === 'paused' ? '#d97706' : '#0b6e99'}">${cur.status === 'done' ? 'منتهية' : cur.status === 'paused' ? 'موقوفة مؤقتاً' : 'جارية'}</span></div>
    <div class="kpis k4"><div><small>المنتجات</small><b>${L.length}</b></div><div><small>القطع</small><b>${fmt(pcs)}</b></div><div><small>الإجمالي</small><b>${money(tot)}</b></div><div><small>المطلوب دفعه</small><b class="${tot - paid > 0 ? 'neg' : ''}">${money(Math.max(0, tot - paid))}</b></div></div>
    ${invs.length ? `<p class="${Math.abs(invTot - tot) > 0.01 ? 'alert' : 'okmsg'}">إجمالي الفواتير ${money(invTot)} ${Math.abs(invTot - tot) > 0.01 ? '— يختلف عن المنتجات المسجلة بفارق ' + money(invTot - tot) : '— مطابق للمنتجات ✓'}</p>` : ''}
    <div class="row wrap">
      ${cur.status !== 'done' ? `<button class="btn pri" data-act="capture">${ic('cam', 18)} متابعة التصوير</button><button class="btn" data-act="sesPause" data-id="${cur.id}">${cur.status === 'paused' ? 'استئناف' : 'إيقاف مؤقت'}</button><button class="btn" data-act="sesEnd" data-id="${cur.id}">إنهاء الجلسة</button>` : `<button class="btn" data-act="sesResume" data-id="${cur.id}">استكمال الجلسة</button>`}
      <button class="btn" data-act="invNew" data-ses="${cur.id}">${ic('doc', 18)} تصوير الفاتورة</button><button class="btn" data-act="sesTransport" data-id="${cur.id}">توزيع مصاريف النقل</button><button class="btn" data-act="sesPay" data-id="${cur.id}">تسجيل الدفع</button>
    </div>
  </div>
  <h3 class="h3">منتجات الجلسة</h3>
  <div class="plistv">${L.map(({ p, l }) => `<div class="pc" data-act="open" data-id="${p.id}">${thumbOf(p) ? `<img src="${thumbOf(p)}" alt="">` : '<div class="ph"></div>'}<div class="pb"><b>${esc(p.name || 'منتج ' + serial(p))}</b><small>${money(num(l.unit_cost))} × ${fmt(lineQty(l))} = ${money(lineGross(l))}</small>${statusPill(status(p))}</div></div>`).join('') || '<p class="mut">لا توجد منتجات بعد</p>'}</div>
  ${invs.length ? `<h3 class="h3">فواتير الجلسة</h3>${invs.map(invRow).join('')}` : ''}
  <h3 class="h3">كل الجلسات</h3>
  <div class="list">${list.map(s => { const LL = sessionLines(s.id); return `<button class="li ${s.id === cur.id ? 'on' : ''}" data-act="go" data-go="sessions" data-arg="${s.id}"><b>#${pad(s.no, 3)} · ${esc(supName(s.supplierId) || 'بدون محل')}</b><small>${dlabel(dkey(s.start))} · ${LL.length} منتج · ${money(sum(LL, x => lineGross(x.l)))} · ${s.status === 'done' ? 'منتهية' : s.status === 'paused' ? 'موقوفة' : 'جارية'}</small></button>` }).join('')}</div>`;
};
ACT.sesTransport = async a => {
  const s = DB.sessions.get(a.dataset.id), L = sessionLines(s.id); if (!L.length) { UI.toast('لا توجد منتجات في الجلسة'); return }
  const v = await UI.dialog('توزيع مصاريف النقل', `<label class="f">إجمالي تكلفة النقل للجلسة (ر.ع)</label><input name="amt" inputmode="decimal" value="${esc(s.transport)}"><label class="f" style="margin-top:8px">طريقة التوزيع</label><select name="how"><option value="value">حسب قيمة كل منتج</option><option value="qty">حسب عدد القطع</option><option value="eq">بالتساوي على المنتجات</option></select>`, [{ label: 'إلغاء', v: null }, { label: 'توزيع', v: x => x, cls: 'pri' }]);
  if (!v) return; const amt = num(v.amt); s.transport = String(amt); await saveSession(s);
  const base = L.map(x => v.how === 'qty' ? lineQty(x.l) : v.how === 'eq' ? 1 : num(x.l.unit_cost) * lineQty(x.l)), tb = sum(base) || 1; let left = amt;
  for (let i = 0; i < L.length; i++) { const share = i === L.length - 1 ? r3(left) : r3(amt * base[i] / tb); left -= share; L[i].l.transport = String(share); await saveProduct(L[i].p) }
  UI.toast('تم توزيع ' + money(amt) + ' على ' + L.length + ' منتج'); refresh();
};
ACT.sesPay = async a => {
  const s = DB.sessions.get(a.dataset.id), L = sessionLines(s.id), due = sum(L, x => lineGross(x.l) - linePaid(x.l));
  const v = await UI.dialog('تسجيل الدفع للمورد', `<p>المتبقي: <b>${money(due)}</b></p><label class="f">طريقة الدفع</label><select name="pm">${PMS.map(x => opt(x, x, 'نقداً')).join('')}</select><label class="cb"><input type="checkbox" name="all" checked> تم دفع المبلغ كاملاً</label><label class="f">أو المبلغ المدفوع</label><input name="amt" inputmode="decimal">`, [{ label: 'إلغاء', v: null }, { label: 'حفظ', v: x => x, cls: 'pri' }]);
  if (!v) return; let pay = v.all ? Infinity : num(v.amt);
  for (const { p, l } of L) { const need = lineGross(l) - linePaid(l); if (need <= 0) continue; const x = Math.min(need, pay); pay -= x; l.paid = String(r3(linePaid(l) + x)); l.pay_status = lineGross(l) - num(l.paid) < 0.0005 ? 'paid' : 'partial'; l.pay_method = v.pm; await saveProduct(p); if (pay <= 0) break }
  logAct('دفع لمورد', 'جلسة ' + pad(s.no, 3), supName(s.supplierId)); refresh();
};

/* ================= SUPPLIERS ================= */
let SUPQ = '';
VIEWS.suppliers = () => {
  const q = normName(SUPQ), L = [...DB.suppliers.values()].filter(s => !q || normName([s.shop_name, s.supplier_name, s.contact_name, s.phone, s.whatsapp, s.area, s.wilayat, s.governorate, s.supplies, s.code].join(' ')).includes(q)).map(s => ({ s, st: supplierStats(s.id) })).sort((a, b) => b.st.total - a.st.total);
  return `<div class="srch"><input id="supq" type="search" value="${esc(SUPQ)}" placeholder="ابحث باسم المحل أو المورد أو الهاتف أو المنطقة"></div>
  <button class="btn pri wide" data-act="supNew">+ إضافة محل / مورد</button>
  <div class="list" id="suplist">${L.map(({ s, st }) => `<button class="li sup" data-act="supOpen" data-id="${s.id}">${s.front?.thumb ? `<img src="${s.front.thumb}" alt="">` : `<div class="ph">${ic('shop')}</div>`}<div><b>${esc(s.shop_name)}</b><small>${esc([s.code, s.area || s.wilayat, s.phone].filter(Boolean).join(' · '))}</small><small>${st.products} منتج · ${money(st.total)}${st.due ? ` · <span class="neg">مستحق ${money(st.due)}</span>` : ''}${st.last ? ' · آخر شراء ' + st.last : ''}</small></div></button>`).join('') || '<div class="empty">لا يوجد محلات بعد</div>'}</div>`;
};
VIEWS.suppliers_after = () => { const i = $('#supq'); i.addEventListener('input', () => { SUPQ = i.value; const pos = i.selectionStart; go('suppliers'); const n = $('#supq'); n.focus(); n.setSelectionRange(pos, pos) }) };
ACT.supNew = async () => { const s = newSupplier(); await saveSupplier(s); await saveS(); openSupplier(s.id) };
ACT.supOpen = a => openSupplier(a.dataset.id);
const SUPF = [['shop_name', 'اسم المحل'], ['supplier_name', 'اسم المورد / الشركة'], ['contact_name', 'الشخص المسؤول'], ['phone', 'رقم الهاتف', 'tel'], ['whatsapp', 'رقم الواتساب', 'tel'], ['governorate', 'المحافظة', 'gov'], ['wilayat', 'الولاية'], ['area', 'المنطقة'], ['address', 'عنوان المحل'], ['maps_url', 'رابط Google Maps', 'url'], ['supplies', 'نوع المنتجات التي يوفرها'], ['work_hours', 'أوقات العمل'], ['pay_terms', 'شروط الدفع'], ['discounts', 'الخصومات المتفق عليها'], ['opening_due', 'رصيد سابق مستحق للمورد', 'num'], ['notes', 'ملاحظات التعامل', 'area']];
const GOVS = ['مسقط', 'ظفار', 'مسندم', 'البريمي', 'الداخلية', 'شمال الباطنة', 'جنوب الباطنة', 'جنوب الشرقية', 'شمال الشرقية', 'الظاهرة', 'الوسطى'];
function openSupplier(id) {
  const s = DB.suppliers.get(id); if (!s) return; const st = supplierStats(id);
  const sh = UI.sheet(`<div class="edh"><button class="ib" data-act="close">✕</button><div class="edt"><small>${esc(s.code)}</small><b>${esc(s.shop_name || 'محل جديد')}</b></div></div>
  <div class="sb2">
    <div class="kpis k4"><div><small>إجمالي المشتريات</small><b>${money(st.total)}</b></div><div><small>المستحق للمورد</small><b class="${st.due ? 'neg' : ''}">${money(st.due)}</b></div><div><small>عدد المنتجات</small><b>${st.products}</b></div><div><small>آخر شراء</small><b>${st.last || '—'}</b></div></div>
    <div class="row wrap">${s.phone ? `<a class="btn sm" href="tel:${esc(s.phone)}">${ic('phone', 18)} ${esc(s.phone)}</a>` : ''}${s.whatsapp ? `<a class="btn sm" href="https://wa.me/${esc(s.whatsapp.replace(/[^0-9]/g, '').replace(/^(?!968)(\d{8})$/, '968$1'))}" target="_blank" rel="noopener">${ic('wa', 18)} واتساب</a>` : ''}${s.maps_url ? `<a class="btn sm" href="${esc(/^https:\/\//.test(s.maps_url) ? s.maps_url : '#')}" target="_blank" rel="noopener">${ic('map', 18)} الخريطة</a>` : s.lat ? `<a class="btn sm" href="https://maps.google.com/?q=${esc(s.lat)},${esc(s.lng)}" target="_blank" rel="noopener">${ic('map', 18)} الخريطة</a>` : ''}<button class="btn sm" data-act="supLoc" data-id="${s.id}">${ic('map', 18)} حفظ موقعي الحالي</button></div>
    <div class="front"><label class="btn sm" for="supFront">${ic('cam', 18)} صورة واجهة المحل</label><input type="file" id="supFront" accept="image/*" capture="environment" hidden>${s.front?.thumb ? `<img src="${s.front.thumb}" alt="واجهة المحل">` : ''}</div>
    <div class="fgrid" id="supf">${SUPF.map(([k, l, t]) => t === 'gov' ? `<div class="fi"><label class="f" for="s_${k}">${l}</label><select id="s_${k}" data-s="${k}">${opt('', '—', s[k])}${GOVS.map(g => opt(g, g, s[k])).join('')}</select></div>` : t === 'area' ? `<div class="fi"><label class="f" for="s_${k}">${l}</label><textarea id="s_${k}" data-s="${k}" rows="3">${esc(s[k])}</textarea></div>` : `<div class="fi"><label class="f" for="s_${k}">${l}</label><input id="s_${k}" data-s="${k}" value="${esc(s[k])}" ${t === 'tel' ? 'type="tel" dir="ltr"' : t === 'url' ? 'type="url" dir="ltr"' : t === 'num' ? 'inputmode="decimal"' : ''}></div>`).join('')}
    ${s.lat ? `<p class="mut">الإحداثيات: ${esc(s.lat)}, ${esc(s.lng)}</p>` : ''}</div>
    <h3 class="h3">المشتريات من هذا المورد</h3>
    <div class="plistv">${st.lines.sort((a, b) => b.l.date.localeCompare(a.l.date)).slice(0, 50).map(({ p, l }) => `<div class="pc" data-act="open" data-id="${p.id}">${thumbOf(p) ? `<img src="${thumbOf(p)}" alt="">` : '<div class="ph"></div>'}<div class="pb"><b>${esc(p.name || 'منتج ' + serial(p))}</b><small>${l.date} · ${money(num(l.unit_cost))} × ${fmt(lineQty(l))} = ${money(lineGross(l))}</small><small>${linePaid(l) >= lineGross(l) - 0.0005 ? 'مدفوع' : 'متبقي ' + money(lineGross(l) - linePaid(l))}</small></div></div>`).join('') || '<p class="mut">لا توجد مشتريات بعد</p>'}</div>
    <button class="btn ghost red" data-act="supDel" data-id="${s.id}">حذف المورد</button>
  </div>`);
  sh.addEventListener('input', async e => { const k = e.target.dataset.s; if (!k) return; s[k] = e.target.value; clearTimeout(openSupplier.t); openSupplier.t = setTimeout(() => saveSupplier(s), 400) });
  sh.addEventListener('change', e => { if (e.target.dataset.s) { s[e.target.dataset.s] = e.target.value; saveSupplier(s) } });
  $('#supFront', sh).addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const m = await saveMedia(f, 'shop-img'); if (m) { if (s.front) dbDel('media', s.front.id); s.front = m; await saveSupplier(s); history.back(); setTimeout(() => openSupplier(s.id), 60) } });
  sh.addEventListener('close', () => { saveSupplier(s); if (VIEW === 'suppliers') refresh() });
}
ACT.supLoc = a => { const s = DB.suppliers.get(a.dataset.id); if (!navigator.geolocation) { UI.toast('تحديد الموقع غير متاح'); return } UI.toast('جارٍ تحديد الموقع…'); navigator.geolocation.getCurrentPosition(async pos => { s.lat = pos.coords.latitude.toFixed(6); s.lng = pos.coords.longitude.toFixed(6); if (!s.maps_url) s.maps_url = `https://maps.google.com/?q=${s.lat},${s.lng}`; await saveSupplier(s); history.back(); setTimeout(() => openSupplier(s.id), 60); UI.toast('تم حفظ موقع المحل ✓') }, () => UI.toast('تعذّر تحديد الموقع — اسمح للتطبيق بالوصول للموقع'), { enableHighAccuracy: true, timeout: 15000 }) };
ACT.supDel = async a => { const st = supplierStats(a.dataset.id); if (st.lines.length) { UI.info('لا يمكن الحذف', `هذا المورد مرتبط بـ${st.lines.length} عملية شراء. انقلها لمورد آخر أولاً.`); return } if (!await UI.ask('حذف المورد', 'حذف هذا المورد نهائياً؟', 'حذف', 1)) return; DB.suppliers.delete(a.dataset.id); await dbDel('suppliers', a.dataset.id); history.back(); setTimeout(refresh, 60) };

/* ================= INVOICES ================= */
const invRow = i => { const lines = invLines(i.id), lt = sum(lines, x => lineGross(x.l)), diff = num(i.total) - lt; return `<button class="li" data-act="invOpen" data-id="${i.id}"><b>${esc(i.ref || 'فاتورة #' + pad(i.no, 3))} · ${esc(supName(i.supplierId) || 'بدون محل')}</b><small>${i.date || ''} · الإجمالي ${money(num(i.total))} · ${lines.length} بند مرتبط${num(i.total) && Math.abs(diff) > 0.01 ? ` · <span class="neg">فرق ${money(diff)}</span>` : num(i.total) && lines.length ? ' · مطابقة ✓' : ''}</small></button>` };
function invLines(iid) { const L = []; for (const p of DB.products.values()) p.purchases.forEach(l => { if (l.invoiceId === iid) L.push({ p, l }) }); return L }
let INVQ = '';
VIEWS.invoices = () => {
  const q = normName(INVQ), L = [...DB.invoices.values()].filter(i => !q || normName([i.ref, supName(i.supplierId), i.date, i.total, i.note].join(' ')).includes(q)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return `<div class="srch"><input id="invq" type="search" value="${esc(INVQ)}" placeholder="ابحث برقم الفاتورة أو المحل أو التاريخ"></div><button class="btn pri wide" data-act="invNew">${ic('doc', 18)} فاتورة جديدة</button><div class="list">${L.map(invRow).join('') || '<div class="empty">لا توجد فواتير</div>'}</div>`;
};
VIEWS.invoices_after = () => { const i = $('#invq'); i.addEventListener('change', () => { INVQ = i.value; go('invoices') }) };
ACT.invNew = async a => {
  S.invSeq = (S.invSeq || 0) + 1; const ses = DB.sessions.get(a.dataset.ses) || activeSession();
  const inv = { id: uuid(), no: S.invSeq, created: Date.now(), ref: '', supplierId: ses?.supplierId || '', sessionId: ses?.id || '', date: dkey(Date.now()), total: '', paid: '', note: '', media: [] };
  await saveInvoice(inv); await saveS();
  if (ses) { for (const { p, l } of sessionLines(ses.id)) if (!l.invoiceId) { l.invoiceId = inv.id; await saveProduct(p) } }
  openInvoice(inv.id, true);
};
ACT.invOpen = a => openInvoice(a.dataset.id);
function openInvoice(id, autoCam) {
  const i = DB.invoices.get(id); const lines = invLines(id), lt = sum(lines, x => lineGross(x.l)), diff = num(i.total) - lt;
  const sh = UI.sheet(`<div class="edh"><button class="ib" data-act="close">✕</button><div class="edt"><small>فاتورة #${pad(i.no, 3)}</small><b>${esc(i.ref || 'فاتورة جديدة')}</b></div></div><div class="sb2">
    <div class="row wrap"><label class="btn" for="invCam">${ic('cam', 18)} تصوير الفاتورة</label><label class="btn" for="invFile">${ic('doc', 18)} رفع PDF أو صورة</label><label class="btn" for="invRcpt">إيصال الدفع</label></div>
    <input type="file" id="invCam" accept="image/*" capture="environment" hidden><input type="file" id="invFile" accept="image/*,application/pdf" multiple hidden><input type="file" id="invRcpt" accept="image/*,application/pdf" hidden>
    <div class="gal">${(i.media || []).map(m => `<div class="gi" data-mid="${m.id}">${m.thumb ? `<img src="${m.thumb}" alt="">` : `<div class="ph">${ic('doc')}<small>PDF</small></div>`}${m.receipt ? '<span class="tag gold">إيصال</span>' : ''}<div class="gb"><button data-act="invView" data-iid="${i.id}" data-mid="${m.id}" aria-label="عرض">${ic('img', 16)}</button><button data-act="invMDel" data-iid="${i.id}" data-mid="${m.id}" aria-label="حذف">${ic('trash', 16)}</button></div></div>`).join('')}</div>
    <div class="fgrid">
      <div class="fi"><label class="f" for="i_ref">رقم الفاتورة</label><input id="i_ref" data-i="ref" value="${esc(i.ref)}" dir="ltr"></div>
      <div class="fi"><label class="f" for="i_sup">المحل / المورد</label><select id="i_sup" data-i="supplierId">${supOpts(i.supplierId)}</select></div>
      <div class="fi"><label class="f" for="i_date">التاريخ</label><input type="date" id="i_date" data-i="date" value="${esc(i.date)}"></div>
      <div class="fi"><label class="f" for="i_total">إجمالي الفاتورة</label><input id="i_total" data-i="total" inputmode="decimal" value="${esc(i.total)}"></div>
      <div class="fi"><label class="f" for="i_paid">المدفوع</label><input id="i_paid" data-i="paid" inputmode="decimal" value="${esc(i.paid)}"></div>
      <div class="fi"><label class="f" for="i_ses">جلسة التسوق</label><select id="i_ses" data-i="sessionId">${opt('', '— بدون —', i.sessionId)}${[...DB.sessions.values()].sort((a, b) => b.start - a.start).map(s => opt(s.id, '#' + pad(s.no, 3) + ' · ' + supName(s.supplierId) + ' · ' + dkey(s.start), i.sessionId)).join('')}</select></div>
    </div><div class="fi"><label class="f" for="i_note">ملاحظات</label><textarea id="i_note" data-i="note" rows="2">${esc(i.note)}</textarea></div>
    <div class="${num(i.total) && Math.abs(diff) > 0.01 ? 'alert' : 'okmsg'}">المنتجات المرتبطة: ${lines.length} بند بإجمالي ${money(lt)}${num(i.total) ? (Math.abs(diff) > 0.01 ? ` — يوجد اختلاف ${money(diff)} عن إجمالي الفاتورة` : ' — مطابق ✓') : ''}</div>
    <div class="row wrap"><button class="btn sm" data-act="invLinkSes" data-id="${i.id}">ربط كل منتجات الجلسة</button><button class="btn sm" data-act="invPick" data-id="${i.id}">اختيار منتجات</button></div>
    <div class="plistv">${lines.map(({ p, l }) => `<div class="pc" data-act="open" data-id="${p.id}">${thumbOf(p) ? `<img src="${thumbOf(p)}" alt="">` : '<div class="ph"></div>'}<div class="pb"><b>${esc(p.name || 'منتج ' + serial(p))}</b><small>${money(num(l.unit_cost))} × ${fmt(lineQty(l))} = ${money(lineGross(l))}</small></div></div>`).join('')}</div>
    <button class="btn gold" data-act="aiInv" data-id="${i.id}">✨ استخراج البيانات بالذكاء الاصطناعي</button>${i.ai?.applied ? `<p class="hint">آخر قراءة آلية اعتُمدت ${dlabel(dkey(i.ai.applied))}</p>` : ''}
    <button class="btn ghost red" data-act="invDel" data-id="${i.id}">حذف الفاتورة</button></div>`);
  sh.addEventListener('input', e => { const k = e.target.dataset.i; if (k) { i[k] = e.target.value; clearTimeout(openInvoice.t); openInvoice.t = setTimeout(() => saveInvoice(i), 400) } });
  sh.addEventListener('change', e => { const k = e.target.dataset.i; if (k) { i[k] = e.target.value; saveInvoice(i); if (k === 'total' || k === 'sessionId') { history.back(); setTimeout(() => openInvoice(i.id), 60) } } });
  const add = receipt => async e => { const fs = [...e.target.files]; for (const f of fs) { const m = await saveMedia(f, f.type.startsWith('image') ? 'invoice-img' : 'pdf', receipt ? { receipt: true } : {}); if (m) i.media.push(m) } await saveInvoice(i); history.back(); setTimeout(() => openInvoice(i.id), 60) };
  $('#invCam', sh).addEventListener('change', add(false)); $('#invFile', sh).addEventListener('change', add(false)); $('#invRcpt', sh).addEventListener('change', add(true));
  sh.addEventListener('close', () => { saveInvoice(i); if (['invoices', 'sessions'].includes(VIEW)) refresh() });
}
ACT.invView = async a => { const url = await mediaURL(a.dataset.mid); const m = DB.invoices.get(a.dataset.iid).media.find(x => x.id === a.dataset.mid); UI.sheet(`<div class="edh"><button class="ib" data-act="close">✕</button><div class="edt"><b>مستند</b></div></div><div class="viewer">${m.type === 'application/pdf' ? `<a class="btn pri" href="${url}" target="_blank" rel="noopener">فتح ملف PDF</a>` : `<img src="${url}" alt="">`}</div>`, 'dark') };
ACT.invMDel = async a => { const i = DB.invoices.get(a.dataset.iid); i.media = i.media.filter(m => m.id !== a.dataset.mid); await dbDel('media', a.dataset.mid); await saveInvoice(i); history.back(); setTimeout(() => openInvoice(i.id), 60) };
ACT.invLinkSes = async a => { const i = DB.invoices.get(a.dataset.id); if (!i.sessionId) { UI.toast('اختر جلسة التسوق أولاً'); return } for (const { p, l } of sessionLines(i.sessionId)) { l.invoiceId = i.id; await saveProduct(p) } history.back(); setTimeout(() => openInvoice(i.id), 60) };
ACT.invPick = async a => {
  const i = DB.invoices.get(a.dataset.id), rows = []; for (const p of DB.products.values()) p.purchases.forEach((l, k) => { if (!i.supplierId || l.supplierId === i.supplierId) rows.push({ p, l, k }) });
  const v = await UI.dialog('اختر بنود الفاتورة', `<div class="picklist">${rows.slice(0, 200).map((r, n) => `<label class="cb"><input type="checkbox" name="r${n}" ${r.l.invoiceId === i.id ? 'checked' : ''}> ${esc(r.p.name || 'منتج ' + serial(r.p))} · ${r.l.date} · ${money(lineGross(r.l))}</label>`).join('') || '<p class="mut">لا توجد مشتريات لهذا المورد</p>'}</div>`, [{ label: 'إلغاء', v: null }, { label: 'حفظ', v: x => x, cls: 'pri' }]);
  if (!v) return; for (let n = 0; n < rows.length && n < 200; n++) { const r = rows[n], on = v['r' + n]; if (on && r.l.invoiceId !== i.id) { r.l.invoiceId = i.id; await saveProduct(r.p) } else if (!on && r.l.invoiceId === i.id) { r.l.invoiceId = ''; await saveProduct(r.p) } }
  history.back(); setTimeout(() => openInvoice(i.id), 60);
};
ACT.invDel = async a => { if (!await UI.ask('حذف الفاتورة', 'حذف الفاتورة ومستنداتها؟ البنود المرتبطة تبقى.', 'حذف', 1)) return; const i = DB.invoices.get(a.dataset.id); for (const m of i.media) dbDel('media', m.id); for (const { p, l } of invLines(i.id)) { l.invoiceId = ''; await saveProduct(p) } DB.invoices.delete(i.id); await dbDel('invoices', i.id); history.back(); setTimeout(refresh, 60) };

/* ================= REPORTS ================= */
let RP = 'month';
function periodRange(k) { const n = new Date(), d0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime(); if (k === 'today') return [d0, d0 + 864e5]; if (k === 'week') { const wd = (n.getDay() + 1) % 7; return [d0 - wd * 864e5, d0 + 864e5] } if (k === 'month') return [new Date(n.getFullYear(), n.getMonth(), 1).getTime(), d0 + 864e5]; if (k === 'year') return [new Date(n.getFullYear(), 0, 1).getTime(), d0 + 864e5]; return [0, Infinity] }
function reportData() {
  const [a, b] = periodRange(RP), lines = [];
  for (const p of DB.products.values()) p.purchases.forEach(l => { const t = parseDay(l.date || dkey(p.created)); if (t >= a && t < b) lines.push({ p, l }) });
  const by = f => { const m = new Map(); lines.forEach(x => { const k = f(x) || '—'; m.set(k, (m.get(k) || 0) + lineGross(x.l)) }); return [...m].sort((x, y) => y[1] - x[1]) };
  const P = [...DB.products.values()].filter(p => !p.archived);
  return {
    lines, total: sum(lines, x => lineGross(x.l)), paid: sum(lines, x => linePaid(x.l)), pcs: sum(lines, x => lineQty(x.l)),
    byShop: by(x => supName(x.l.supplierId)), byStore: by(x => x.p.store), byCat: by(x => catName(x.p.cat)), byDay: by(x => x.l.date).sort((x, y) => y[0].localeCompare(x[0])),
    supCount: (() => { const m = new Map(); lines.forEach(x => m.set(x.l.supplierId, (m.get(x.l.supplierId) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 8) })(),
    allDue: sum([...DB.suppliers.values()], s => supplierStats(s.id).due) + sum([...DB.products.values()].flatMap(p => p.purchases.filter(l => !l.supplierId)), l => Math.max(0, lineGross(l) - linePaid(l))),
    invValue: sum(P, p => calc(p).value), profit: sum(P.filter(p => num(p.sell) > 0), p => calc(p).profit),
    unpub: P.filter(p => !['pub'].includes(status(p))).length, ready: P.filter(p => ['ready', 'review'].includes(status(p))).length
  };
}
const bars = (rows, f = money) => { const mx = Math.max(1, ...rows.map(r => r[1])); return rows.length ? rows.slice(0, 12).map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><div><i style="width:${Math.max(2, v / mx * 100)}%"></i></div><b>${f(v)}</b></div>`).join('') : '<p class="mut">لا توجد بيانات</p>' };
VIEWS.reports = () => {
  const R = reportData();
  return `<div class="chips seg">${[['today', 'اليوم'], ['week', 'الأسبوع'], ['month', 'الشهر'], ['year', 'السنة'], ['all', 'الكل']].map(([k, l]) => `<button class="chip ${RP === k ? 'on' : ''}" data-act="rp" data-k="${k}">${l}</button>`).join('')}</div>
  <div class="kpis hero2"><div class="big"><small>مشتريات ${({ today: 'اليوم', week: 'الأسبوع', month: 'الشهر', year: 'السنة', all: 'كل الفترات' })[RP]}</small><b>${money(R.total)}</b><span>${R.lines.length} عملية · ${fmt(R.pcs)} قطعة</span></div>
    <div><small>المدفوع</small><b>${money(R.paid)}</b></div><div><small>المتبقي للموردين (الكل)</small><b class="${R.allDue ? 'neg' : ''}">${money(R.allDue)}</b></div>
    <div><small>قيمة المخزون</small><b>${money(R.invValue)}</b></div><div><small>صافي الربح المتوقع</small><b class="pos">${money(R.profit)}</b></div>
    <div><small>غير منشورة</small><b>${R.unpub}</b></div><div><small>جاهزة للنشر</small><b>${R.ready}</b></div></div>
  <div class="row wrap"><button class="btn sm" data-act="rpCsv">تصدير Excel (CSV)</button><button class="btn sm" data-act="rpPrint">طباعة / PDF</button><button class="btn sm" data-act="rpWa">${ic('wa', 18)} مشاركة واتساب</button></div>
  <div class="card"><h3>حسب المحل / المورد</h3>${bars(R.byShop)}</div>
  <div class="card"><h3>حسب المتجر</h3>${bars(R.byStore)}</div>
  <div class="card"><h3>حسب التصنيف</h3>${bars(R.byCat)}</div>
  <div class="card"><h3>حسب التاريخ</h3>${bars(R.byDay.map(([k, v]) => [dlabel(k), v]))}</div>
  <div class="card"><h3>أكثر الموردين تعاملاً</h3>${bars(R.supCount.map(([k, v]) => [supName(k) || 'بدون محل', v]), v => v + ' عملية')}</div>
  <div class="card"><h3>مقارنة أسعار الموردين للمنتج نفسه</h3>${priceCompareTable()}</div>
  <div class="card"><h3>سجل عمليات الشراء</h3><div class="scroll"><table class="tbl"><thead><tr><th>التاريخ</th><th>المنتج</th><th>المحل</th><th>السعر</th><th>الكمية</th><th>الإجمالي</th><th>الدفع</th></tr></thead><tbody>${R.lines.sort((a, b) => b.l.date.localeCompare(a.l.date)).slice(0, 300).map(({ p, l }) => `<tr data-act="open" data-id="${p.id}"><td>${l.date}</td><td>${esc(p.name || '#' + serial(p))}</td><td>${esc(supName(l.supplierId))}</td><td>${fmt(num(l.unit_cost))}</td><td>${fmt(lineQty(l))}</td><td>${fmt(lineGross(l))}</td><td>${linePaid(l) >= lineGross(l) - 0.0005 ? 'مدفوع' : 'متبقي ' + fmt(lineGross(l) - linePaid(l))}</td></tr>`).join('')}</tbody></table></div></div>`;
};
ACT.rp = a => { RP = a.dataset.k; go('reports') };
function priceGroups() { const m = new Map(); for (const p of DB.products.values()) { const k = p.bc || normName(p.name); if (!k) continue; p.purchases.forEach(l => { if (!num(l.unit_cost)) return; if (!m.has(k)) m.set(k, { name: p.name, rows: [] }); m.get(k).rows.push({ sup: l.supplierId, price: num(l.unit_cost), date: l.date, p }) }) } return [...m.values()].filter(g => new Set(g.rows.map(r => r.sup)).size > 1 || new Set(g.rows.map(r => r.price)).size > 1) }
function priceCompareTable() { const G = priceGroups().slice(0, 30); return G.length ? G.map(g => { const mn = Math.min(...g.rows.map(r => r.price)); return `<div class="cmp"><b>${esc(g.name)}</b>${g.rows.sort((a, b) => a.price - b.price).map(r => `<div class="row sb"><span>${esc(supName(r.sup) || 'بدون محل')} · ${r.date}</span><span class="${r.price === mn ? 'pos' : ''}">${money(r.price)}${r.price === mn ? ' الأرخص' : ''}</span></div>`).join('')}</div>` }).join('') : '<p class="mut">ستظهر هنا المقارنة عند شراء المنتج نفسه من أكثر من مورد أو بأكثر من سعر.</p>' }
function priceCompare(p) { const k = p.bc || normName(p.name); const g = priceGroups().find(x => x.rows.some(r => r.p === p)) || { name: p.name, rows: p.purchases.map(l => ({ sup: l.supplierId, price: num(l.unit_cost), date: l.date })) }; UI.info('أسعار ' + (p.name || 'المنتج'), g.rows.map(r => `<div class="row sb"><span>${esc(supName(r.sup) || 'بدون محل')} · ${r.date}</span><b>${money(r.price)}</b></div>`).join('') || 'لا توجد أسعار') }
ACT.rpCsv = async () => {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const h = ['الرقم', 'التاريخ', 'الوقت', 'المنتج', 'الباركود', 'المحل', 'المتجر', 'التصنيف', 'اللون', 'المقاس', 'سعر الشراء', 'الكمية', 'الخصم', 'الضريبة', 'النقل', 'التغليف', 'إضافية', 'الإجمالي', 'المدفوع', 'المتبقي', 'رقم الفاتورة', 'سعر البيع', 'صافي ربح القطعة', 'الحالة'];
  const rows = []; for (const p of [...DB.products.values()].sort((a, b) => a.no - b.no)) { const c = calc(p); p.purchases.forEach(l => rows.push([serial(p), l.date, l.time, p.name, p.bc, supName(l.supplierId), p.store, catName(p.cat), colorsOf(p), sizesOf(p), num(l.unit_cost), lineQty(l), num(l.discount), num(l.tax), num(l.transport), num(l.packing), num(l.extra), r3(lineGross(l)), r3(linePaid(l)), r3(lineGross(l) - linePaid(l)), DB.invoices.get(l.invoiceId)?.ref || '', num(p.sell), c.eff ? r3(c.profitU) : '', STATUS[status(p)][0]].map(q).join(','))) }
  await saveFile('مشتريات_السوق_العائلي_' + dkey(Date.now()) + '.csv', new Blob(['\ufeff' + [h.map(q).join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
};
ACT.rpPrint = () => { document.body.classList.add('printing'); setTimeout(() => { try { window.print() } catch (e) { UI.toast('الطباعة غير متاحة هنا') } document.body.classList.remove('printing') }, 50) };
ACT.rpWa = async () => {
  const R = reportData(); const txt = `تقرير مشتريات السوق العائلي (${({ today: 'اليوم', week: 'الأسبوع', month: 'الشهر', year: 'السنة', all: 'الكل' })[RP]})\nالإجمالي: ${money(R.total)}\nعدد العمليات: ${R.lines.length} · القطع: ${fmt(R.pcs)}\nالمدفوع: ${money(R.paid)}\nالمتبقي للموردين: ${money(R.allDue)}\nصافي الربح المتوقع: ${money(R.profit)}\n\nحسب المحل:\n${R.byShop.slice(0, 8).map(([k, v]) => '• ' + k + ': ' + money(v)).join('\n')}`;
  if (navigator.share) { try { await navigator.share({ text: txt }); return } catch (e) { } }
  location.href = 'https://wa.me/?text=' + encodeURIComponent(txt);
};

/* ================= FOLDERS ================= */
let FPATH = [], FQ = '';
VIEWS.folders = () => {
  const idx = buildFileIndex(), q = normName(FQ), base = [ROOT, ...FPATH].join('/');
  const size = sum(idx, f => f.m.size || 0);
  let body;
  if (q) { const hits = idx.filter(f => normName(f.path).includes(q)).slice(0, 200); body = hits.map(fileRow).join('') || '<div class="empty">لا توجد صور بهذا الاسم</div>' }
  else {
    const sub = new Map(), files = [];
    idx.forEach(f => { if (f.dir === base) files.push(f); else if (f.dir.startsWith(base + '/')) { const nx = f.dir.slice(base.length + 1).split('/')[0]; const o = sub.get(nx) || { n: 0 }; o.n++; sub.set(nx, o) } });
    body = [...sub].sort((a, b) => b[0].localeCompare(a[0], 'ar')).map(([n, o]) => `<button class="fd" data-act="fIn" data-n="${esc(n)}">${ic('folder', 24)}<b>${esc(n)}</b><span>${o.n} ملف</span></button>`).join('') + files.map(fileRow).join('') || '<div class="empty">لا توجد ملفات</div>';
  }
  return `<p class="mut">${idx.length} ملف · ${fmt(size / 1048576)} MB · الترتيب: ${S.folderOrder.filter(o => o.on).map(o => FOLDER_PARTS[o.k]).join(' ← ')} <button class="lnk" data-act="go" data-go="settings">تغيير</button></p>
  <div class="srch"><input id="fq" type="search" value="${esc(FQ)}" placeholder="ابحث في أسماء الصور: أسود، محل_الهدى، 004…"></div>
  <nav class="crumbs"><button data-act="fUp" data-n="-1">${ic('folder', 16)} الرئيسي</button>${FPATH.map((p, i) => `<span>/</span><button data-act="fUp" data-n="${i}">${esc(p)}</button>`).join('')}</nav>
  <div class="row wrap"><button class="btn pri sm" data-act="fZip">تصدير هذا المجلد (ZIP)</button><button class="btn sm" data-act="fZipAll">تصدير الكل</button></div>
  <div class="flist">${body}</div>
  <p class="hint"><span class="pill" style="--c:#dc2626">خاص بالإدارة</span> أسماء هذه الملفات قد تحتوي سعر الشراء والمورد. عند الإرسال للسوق العائلي تُستخدم أسماء عامة. ملف ZIP يُفتح في تطبيق «الملفات» بالضغط عليه فتظهر المجلدات بأسمائها.</p>`;
};
const fileRow = f => `<button class="fl" data-act="fOpen" data-path="${esc(f.path)}">${f.m.thumb ? `<img src="${f.m.thumb}" alt="" loading="lazy">` : `<div class="ph">${ic(f.kind === 'audio' ? 'mic' : f.kind === 'video' ? 'video' : 'doc')}</div>`}<div><div class="fn">${esc(f.fn)}</div><div class="fp">${esc(f.dir.replace(ROOT + '/', ''))}</div></div></button>`;
VIEWS.folders_after = () => { const i = $('#fq'); i.addEventListener('input', () => { FQ = i.value; clearTimeout(i.t); i.t = setTimeout(() => { const pos = i.selectionStart; go('folders'); const n = $('#fq'); n.focus(); n.setSelectionRange(pos, pos) }, 250) }) };
ACT.fIn = a => { FPATH.push(a.dataset.n); go('folders') };
ACT.fUp = a => { FPATH = FPATH.slice(0, +a.dataset.n + 1); go('folders') };
ACT.fOpen = async a => {
  const f = buildFileIndex().find(x => x.path === a.dataset.path); if (!f) return; const url = await mediaURL(f.m.id);
  const s = UI.sheet(`<div class="edh"><button class="ib" data-act="close">✕</button><div class="edt"><b>${esc(f.fn)}</b><small>${esc(f.dir.replace(ROOT + '/', ''))}</small></div></div>
  <div class="viewer">${f.kind === 'video' ? `<video src="${url}" controls playsinline></video>` : f.kind === 'audio' ? `<audio src="${url}" controls></audio>` : f.m.type === 'application/pdf' ? `<a class="btn pri" href="${url}" target="_blank" rel="noopener">فتح PDF</a>` : `<img src="${url}" alt="">`}</div>
  <div class="sb2">${f.p ? `<div class="kv">${[['المنتج', f.p.name || '—'], ['الرقم', 'QC-' + serial(f.p) + (platNo(f.p) ? ' · ' + platNo(f.p) : '')], ['المحل', supName(productSupplier(f.p))], ['التاريخ', productDate(f.p)], ['سعر الشراء', money(calc(f.p).lastBuy)], ['الكمية', fmt(calc(f.p).qty)], ['اللون', colorsOf(f.p)], ['المقاس', sizesOf(f.p)], ['المتجر', f.p.store], ['الحالة', STATUS[status(f.p)][0]]].map(([k, v]) => `<div><small>${k}</small><b>${esc(v || '—')}</b></div>`).join('')}</div>
    <div class="row wrap"><button class="btn pri" data-act="fProd" data-id="${f.p.id}">فتح المنتج</button><button class="btn" data-act="fRename" data-id="${f.p.id}">تعديل الاسم يدوياً</button>${f.p.fname ? `<button class="btn" data-act="fAuto" data-id="${f.p.id}">إعادة التسمية التلقائية</button>` : ''}<button class="btn" data-act="fSave" data-path="${esc(f.path)}">حفظ هذا الملف</button></div>` : `<button class="btn" data-act="fSave" data-path="${esc(f.path)}">حفظ هذا الملف</button>`}</div>`, 'dark');
};
ACT.fProd = a => { history.back(); setTimeout(() => openProduct(a.dataset.id), 60) };
ACT.fRename = async a => { const p = DB.products.get(a.dataset.id); const v = await UI.prompt('اسم الصور', 'الاسم الأساسي (يُضاف رقم الصورة تلقائياً)', p.fname || autoBase(p)); if (v === null) return; p.fname = v === autoBase(p) ? '' : v; await saveProduct(p, 'إعادة تسمية'); history.back(); setTimeout(refresh, 60) };
ACT.fAuto = async a => { const p = DB.products.get(a.dataset.id); p.fname = ''; await saveProduct(p); history.back(); setTimeout(refresh, 60) };
ACT.fSave = async a => { const f = buildFileIndex().find(x => x.path === a.dataset.path); const m = await dbGet('media', f.m.id); await saveFile(f.fn, m.blob) };
ACT.fZip = () => exportFolderZip([ROOT, ...FPATH].join('/'));
ACT.fZipAll = () => exportFolderZip(ROOT);
async function exportFolderZip(prefix, onlyIds) {
  if (!window.JSZip) { UI.toast('مكتبة الضغط غير محمّلة'); return }
  const idx = buildFileIndex().filter(f => (!prefix || f.path.startsWith(prefix + '/')) && (!onlyIds || (f.p && onlyIds.has(f.p.id))));
  if (!idx.length) { UI.toast('لا توجد ملفات للتصدير'); return }
  const z = new JSZip(); UI.toast('جارٍ تجهيز الملفات…', 20000);
  for (const f of idx) { const m = await dbGet('media', f.m.id); if (m?.blob) z.file(f.path, m.blob, { date: new Date(m.created || Date.now()) }) }
  const prods = [...new Set(idx.filter(f => f.p).map(f => f.p))], q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  for (const p of prods) { const c = calc(p); z.file(folderOf(p) + '/بيانات_المنتج_' + serial(p) + '.txt', [`الرقم: QC-${serial(p)}${platNo(p) ? ' · رقم المنصة ' + platNo(p) : ''}`, `المنتج: ${p.name}`, `الإنجليزية: ${p.name_en}`, `المحل: ${supName(productSupplier(p))}`, `التاريخ: ${productDate(p)}`, `سعر الشراء: ${fmt(c.lastBuy)}`, `متوسط التكلفة: ${fmt(c.unit)}`, `الكمية: ${fmt(c.qty)}`, `سعر البيع: ${fmt(num(p.sell))}`, `اللون: ${colorsOf(p)}`, `المقاس: ${sizesOf(p)}`, `المتجر: ${p.store}`, `التصنيف: ${catName(p.cat)} ${p.sub}`, `الباركود: ${p.bc}`, `الحالة: ${STATUS[status(p)][0]}`, `ملاحظات: ${p.notes}`].join('\r\n')) }
  z.file(ROOT + '/فهرس_الصور.csv', '\ufeff' + [['المسار', 'اسم الملف', 'رقم المنتج', 'المنتج', 'المحل', 'التاريخ', 'سعر الشراء', 'الكمية', 'النوع'].map(q).join(','), ...idx.map(f => [f.path, f.fn, f.p ? 'QC-' + serial(f.p) : '', f.p?.name || '', f.p ? supName(productSupplier(f.p)) : supName(f.inv?.supplierId), f.p ? productDate(f.p) : f.inv?.date, f.p ? fmt(calc(f.p).lastBuy) : '', f.p ? fmt(calc(f.p).qty) : '', f.kind].map(q).join(','))].join('\r\n'));
  const blob = await z.generateAsync({ type: 'blob', compression: 'STORE' }, md => { if (md.percent % 10 < 1) UI.toast('التجهيز ' + Math.round(md.percent) + '%', 20000) });
  await saveFile((prefix && prefix !== ROOT ? clean(prefix.split('/').pop()) : 'FamilySouq_Products') + '_' + dkey(Date.now()) + '.zip', blob);
}

/* ================= SYNC (phase 1: package + manual confirm; phase 2: live via Supabase) ================= */
async function queueForSync(list) {
  const ok = [], bad = [];
  for (const p of list) { const m = missing(p); if (m.length || !(num(p.sell) > 0)) { bad.push(p); continue } if (!p.rev) p.rev = true; if (p.sync.state === 'synced' || p.sync.state === 'pub') { if (!p.sync.dirty && !p.sync.qtyDirty) { continue } } p.sync = { ...p.sync, state: 'queued', err: '', qAt: Date.now() }; await saveProduct(p, 'إضافة لقائمة المزامنة'); ok.push(p) }
  UI.toast(`تمت إضافة ${ok.length} منتج لقائمة المزامنة` + (bad.length ? ` · ${bad.length} ناقص البيانات` : ''));
  if (ok.length) setTimeout(() => syncNow(), 300);
  return ok;
}
const syncLog = async e => { const L = (await kvGet('synclog')) || []; L.unshift({ at: Date.now(), actor: S.actor, ...e }); await kvSet('synclog', L.slice(0, 500)) };
VIEWS.sync = () => {
  const P = [...DB.products.values()], by = k => P.filter(p => status(p) === k);
  const q = by('queued'), ready = P.filter(p => ['ready', 'review'].includes(status(p))), failed = by('failed'), synced = by('synced'), dirty = P.filter(p => (p.sync?.dirty || p.sync?.qtyDirty) && p.sync?.state !== 'queued');
  const card = p => `<div class="pc row-c" data-act="open" data-id="${p.id}">${thumbOf(p) ? `<img src="${thumbOf(p)}" alt="">` : '<div class="ph"></div>'}<div class="pb"><b>${esc(p.name)}</b><small>#${serial(p)} · ${esc(p.store)} · ${money(num(p.sell))}${p.sync?.code ? ' · ' + esc(p.sync.code) : ''}</small>${statusPill(status(p))}${p.sync?.err ? `<small class="neg">${esc(p.sync.err)}</small>` : ''}</div></div>`;
  const live = !!S.platform.key;
  return `<div class="netbox ${navigator.onLine ? 'on' : ''}"><b>${navigator.onLine ? 'متصل بالإنترنت' : 'بدون إنترنت — ستتم المزامنة عند عودة الاتصال'}</b><small>${live ? 'المزامنة المباشرة مع FamilySouq Online مفعّلة' + (S.platform.autoSync ? ' · تلقائية' : '') : 'أدخل مفتاح المزامنة من الإعدادات ← الربط مع السوق العائلي'}</small></div>
  <div class="kpis k4"><div><small>جاهز للمزامنة</small><b>${ready.length}</b></div><div><small>في الانتظار</small><b>${q.length}</b></div><div><small>تمت المزامنة</small><b>${synced.length + by('pub').length}</b></div><div><small>فشلت</small><b class="${failed.length ? 'neg' : ''}">${failed.length}</b></div></div>
  <div id="syprog" class="prog" ${SYNC.busy ? '' : 'hidden'}><div><i style="width:${SYNC.total ? Math.round(SYNC.done / SYNC.total * 100) : 0}%"></i></div><small>${esc(SYNC.msg || '')}</small></div>
  <div class="row wrap"><button class="btn" data-act="syQueueReady">إضافة كل الجاهز (${ready.length + dirty.length})</button>
    ${live ? `<button class="btn pri" data-act="syNow" ${q.length && !SYNC.busy ? '' : 'disabled'}>${ic('sync', 18)} مزامنة الآن (${q.length})</button>` : `<button class="btn pri" data-act="go" data-go="settings">إعداد الربط</button>`}</div>
  ${dirty.length ? `<div class="alert soft">${dirty.length} منتج تمت مزامنته ثم عُدّل محلياً — «إضافة كل الجاهز» تحدّثه في السوق دون إنشاء منتج جديد (البيانات والكميات تُرسل بشكل منفصل).</div>` : ''}
  ${q.length ? `<h3 class="h3">في انتظار المزامنة</h3><div class="plistv">${q.map(card).join('')}</div>` : ''}
  ${failed.length ? `<h3 class="h3">تحتاج مراجعتك</h3><div class="plistv">${failed.map(card).join('')}</div><button class="btn sm" data-act="syRetry">إعادة المحاولة للكل</button>` : ''}
  ${ready.length ? `<h3 class="h3">جاهز للمزامنة</h3><div class="plistv">${ready.slice(0, 60).map(card).join('')}</div>` : ''}
  <details class="adv"><summary>بدون إنترنت أو بدون ربط؟ حزمة يدوية</summary><div class="row wrap"><button class="btn sm" data-act="syPack" ${q.length ? '' : 'disabled'}>تنزيل حزمة الإرسال (${q.length})</button><button class="btn sm" data-act="syConfirm" ${q.length ? '' : 'disabled'}>تأكيد يدوي للنتيجة</button></div></details>
  <details class="adv"><summary>سجل المزامنة</summary><div id="sylog" class="mut">…</div></details>`;
};
VIEWS.sync_after = async () => { if (typeof pullStatus === 'function') pullStatus(); const L = (await kvGet('synclog')) || []; const el = $('#sylog'); if (el) el.innerHTML = L.slice(0, 80).map(e => `<div>${dlabel(dkey(e.at))} ${tkey(e.at)} · ${esc(e.actor)} · ${esc(e.msg)}</div>`).join('') || 'لا يوجد سجل بعد' };
ACT.syQueueReady = async () => { await queueForSync([...DB.products.values()].filter(p => ['ready', 'review'].includes(status(p)) || ((p.sync?.dirty || p.sync?.qtyDirty) && p.sync?.state !== 'queued'))); refresh(); syncNow() };
ACT.syRetry = async () => { for (const p of DB.products.values()) if (p.sync?.state === 'failed') { p.sync.state = 'queued'; p.sync.err = ''; await saveProduct(p) } refresh(); syncNow() };
ACT.syNow = () => syncNow(true);
ACT.syPack = async () => {
  const q = [...DB.products.values()].filter(p => p.sync?.state === 'queued'); if (!q.length || !window.JSZip) return;
  const z = new JSZip(), ops = [];
  for (const p of q) {
    const pl = syncPayload(p); pl.op_key = p.sync.op || (p.sync.op = uuid()); pl.base = p.sync.base || undefined; pl.update = !!p.sync.sid; pl.qty_only = !!p.sync.qtyDirty && !p.sync.dirty; ops.push(pl);
    const imgs = publishImages(p); for (let i = 0; i < imgs.length; i++) { const m = await dbGet('media', imgs[i].id); if (m?.blob) z.file('images/' + publicName(p, i), m.blob) }
    await saveProduct(p);
  }
  z.file('products.json', JSON.stringify({ source: 'FamilySouq Quick Capture', version: APP_VERSION, created: new Date().toISOString(), currency: 'OMR', target: 'public.bridge_ps_sync', note: 'كل عنصر = استدعاء واحد لـ bridge_ps_sync. cid ثابت لكل منتج و op_key يمنع التكرار. الحقل private يُرسل لجداول الإدارة فقط ولا يظهر للزبائن.', ops }, null, 2));
  const blob = await z.generateAsync({ type: 'blob' });
  if (await saveFile('familysouq_sync_' + dkey(Date.now()) + '_' + q.length + '.zip', blob)) { await syncLog({ msg: `تجهيز حزمة ${q.length} منتج` }); UI.toast('تم تجهيز الحزمة — بعد رفعها اضغط «تأكيد نجاح المزامنة»', 4000) }
};
ACT.syConfirm = async () => {
  const q = [...DB.products.values()].filter(p => p.sync?.state === 'queued');
  const v = await UI.dialog('نتيجة المزامنة', `<p>${q.length} منتج في الانتظار.</p>`, [{ label: 'تمت المزامنة (مسودة في السوق)', v: 'synced', cls: 'pri' }, { label: 'تم النشر في السوق', v: 'pub' }, { label: 'فشلت', v: 'failed' }, { label: 'إلغاء', v: null }]);
  if (!v) return; let err = ''; if (v === 'failed') { err = await UI.prompt('سبب الفشل', 'السبب', 'انقطاع الاتصال') || 'فشلت' }
  for (const p of q) { p.sync = { ...p.sync, state: v, at: Date.now(), err, dirty: false, qtyDirty: false, op: v === 'failed' ? p.sync.op : '' }; if (v !== 'failed') p.sync.hash = syncHash(p); await saveProduct(p, v === 'failed' ? 'فشل مزامنة' : 'مزامنة') }
  await syncLog({ msg: `${v === 'failed' ? 'فشل' : v === 'pub' ? 'نشر' : 'مزامنة'} ${q.length} منتج${err ? ' — ' + err : ''}` }); refresh();
};

/* ================= SETTINGS ================= */
VIEWS.settings = () => {
  const mv = (arr, i, d) => `<button class="ib" data-act="ordMv" data-arr="${arr}" data-i="${i}" data-d="${d}" aria-label="${d < 0 ? 'أعلى' : 'أسفل'}">${d < 0 ? '▲' : '▼'}</button>`;
  const sample = [...DB.products.values()].sort((a, b) => b.created - a.created)[0];
  return `
  <details class="sec" open><summary>عام والمظهر</summary><div class="sb2 fgrid">
    <div class="fi"><label class="f" for="st_actor">اسم المستخدم (يظهر في السجل)</label><input id="st_actor" data-set="actor" value="${esc(S.actor)}"></div>
    <div class="fi"><label class="f" for="st_theme">المظهر</label><select id="st_theme" data-set="theme">${opt('auto', 'تلقائي حسب الهاتف', S.theme)}${opt('light', 'نهاري', S.theme)}${opt('dark', 'ليلي', S.theme)}</select></div>
    <div class="fi"><label class="f">اللغة</label><select disabled><option>العربية (الإنجليزية لاحقاً)</option></select></div>
    <div class="fi"><label class="f">حجم الخط</label><div class="row nowrap"><button class="btn" data-act="zoomTxt" data-d="-1" aria-label="تصغير الخط">أ−</button><b id="zoomv" style="flex:1;text-align:center">${Math.round((S.zoom || 1) * 100)}%</b><button class="btn" data-act="zoomTxt" data-d="1" aria-label="تكبير الخط">أ+</button></div></div>
    <div class="fi"><label class="f">التعريف بالتطبيق</label><button class="btn" data-act="tour">عرض الجولة التعريفية</button></div></div></details>
  <details class="sec"><summary>الصفحة الرئيسية والتسجيل السريع</summary><div class="sb2">
    <p class="mut">أزرار الصفحة الرئيسية:</p><div class="chips">${Object.entries(HOME_BTNS).map(([k, l]) => `<label class="chip ${S.home[k] ? 'on' : ''}"><input type="checkbox" hidden data-home="${k}" ${S.home[k] ? 'checked' : ''}>${l}</label>`).join('')}</div>
    <p class="mut">خانات إضافية في شاشة التصوير السريع (الاسم والسعر والكمية دائماً):</p><div class="chips">${Object.entries(QUICK_OPTS).map(([k, l]) => `<label class="chip ${S.quickFields.includes(k) ? 'on' : ''}"><input type="checkbox" hidden data-qf="${k}" ${S.quickFields.includes(k) ? 'checked' : ''}>${l}</label>`).join('')}</div>
    <p class="mut">الخانات الإلزامية للنشر (الصورة وسعر البيع دائماً):</p><div class="chips">${[['name', 'الاسم'], ['store', 'المتجر'], ['cat', 'التصنيف'], ['buy', 'سعر الشراء'], ['qty', 'الكمية']].map(([k, l]) => `<label class="chip ${S.required.includes(k) ? 'on' : ''}"><input type="checkbox" hidden data-req="${k}" ${S.required.includes(k) ? 'checked' : ''}>${l}</label>`).join('')}</div></div></details>
  <details class="sec"><summary>المتاجر الخاصة</summary><div class="sb2"><div class="chips">${S.stores.map((s, i) => `<span class="chip on">${esc(s)} <button class="x0" data-act="lsDel" data-l="stores" data-i="${i}" aria-label="حذف">✕</button></span>`).join('')}</div><div class="row nowrap"><input id="newStore" placeholder="اسم متجر جديد"><button class="btn pri" data-act="lsAdd" data-l="stores" data-in="newStore">إضافة</button></div><p class="hint">متاجرك الخاصة في منصة السوق العائلي: ${PS_STORES.map(x => esc(x.name)).join('، ')}. أي متجر خاص تضيفه في المنصة يظهر هنا تلقائياً مربوطاً، وتستطيع اختياره عند التصوير.</p></div></details>
  <details class="sec"><summary>التصنيفات وأنواع المواصفات</summary><div class="sb2">
    ${S.cats.map((c, i) => `<div class="catrow"><div class="row sb"><b>${esc(c.name)}</b><div class="row"><select data-cattype="${i}" style="width:auto">${S.types.map(t => opt(t.key, t.label, c.type)).join('')}</select><input data-catm="${c.slug}" inputmode="decimal" style="width:84px" placeholder="هامش %" value="${esc(S.catMargin[c.slug] ?? '')}" aria-label="هامش الربح"></div></div>
      <div class="chips">${c.subs.map((s, j) => `<span class="chip">${esc(s)} <button class="x0" data-act="subDel" data-c="${i}" data-i="${j}" aria-label="حذف">✕</button></span>`).join('')}<button class="chip" data-act="subAdd" data-c="${i}">+ فرعي</button></div></div>`).join('')}
    <button class="btn sm" data-act="catAdd">+ تصنيف رئيسي</button>
    <h4 class="h4">أنواع المواصفات وخاناتها</h4>
    ${S.types.map((t, i) => `<div class="catrow"><b>${esc(t.label)}</b><div class="chips">${t.fields.map((f, j) => `<span class="chip">${esc(f.l)}${f.t !== 'text' ? ' · ' + (f.t === 'num' ? 'رقم' : 'تاريخ') : ''} <button class="x0" data-act="fldDel" data-t="${i}" data-i="${j}" aria-label="حذف">✕</button></span>`).join('')}<button class="chip" data-act="fldAdd" data-t="${i}">+ خانة</button></div></div>`).join('')}
    <button class="btn sm" data-act="typeAdd">+ نوع مواصفات جديد</button></div></details>
  <details class="sec"><summary>الأسعار والأرباح</summary><div class="sb2 fgrid">
    <div class="fi"><label class="f" for="st_round">تقريب أسعار البيع</label><select id="st_round" data-set="rounding">${opt('half', 'فئات نصف ريال (0.5)', S.rounding)}${opt('int', 'أعداد صحيحة', S.rounding)}${opt('none', 'بدون تقريب', S.rounding)}</select></div>
    <div class="fi"><label class="f" for="st_margin">هامش الربح الافتراضي %</label><input id="st_margin" data-set="margin" data-num="1" inputmode="decimal" value="${esc(S.margin)}"></div>
    <div class="fi"><label class="f" for="st_comm">عمولة السوق العائلي %</label><input id="st_comm" data-set="commission" data-num="1" inputmode="decimal" value="${esc(S.commission)}"></div>
    <div class="fi"><label class="f">العملة</label><input value="الريال العماني (ر.ع)" disabled></div>
    <p class="hint">السعر المقترح = التكلفة × (1 + الهامش) ÷ (1 − العمولة) ثم التقريب. الهامش لكل تصنيف من قسم التصنيفات.</p></div></details>
  <details class="sec"><summary>تسمية الصور</summary><div class="sb2">
    <p class="mut">ترتيب عناصر اسم الصورة:</p>${S.nameOrder.map((o, i) => `<div class="ord"><label class="cb"><input type="checkbox" data-nord="${i}" ${o.on ? 'checked' : ''}> ${NAME_PARTS[o.k]}</label>${mv('nameOrder', i, -1)}${mv('nameOrder', i, 1)}</div>`).join('')}
    <div class="g2"><div class="fi"><label class="f" for="st_pw">كلمة السعر في الاسم</label><input id="st_pw" data-set="priceWord" value="${esc(S.priceWord)}"></div><label class="cb"><input type="checkbox" data-set="shortMulti" ${S.shortMulti ? 'checked' : ''}> اسم مختصر عند تعدد الصور (الاسم_الرقم_صورة01)</label></div>
    <p class="mut">مثال: <code id="nsample">${esc(sample ? autoBase(sample) + '.jpg' : 'قماش_نسائي_فاخر_محل_الهدى_أسود_3ريال_5قطع_2026-12-21_001.jpg')}</code></p></div></details>
  <details class="sec"><summary>تنظيم المجلدات</summary><div class="sb2"><p class="mut">${esc(ROOT)} ← ثم:</p>${S.folderOrder.map((o, i) => `<div class="ord"><label class="cb"><input type="checkbox" data-ford="${i}" ${o.on ? 'checked' : ''}> ${FOLDER_PARTS[o.k]}</label>${mv('folderOrder', i, -1)}${mv('folderOrder', i, 1)}</div>`).join('')}<p class="hint">داخل مجلد كل منتج: «الأصلية» و«المحسّنة» و«الفيديو» و«الملاحظات_الصوتية» منفصلة.</p></div></details>
  <details class="sec"><summary>التصوير وجودة الصور</summary><div class="sb2 fgrid">
    <div class="fi"><label class="f" for="st_imax">أقصى أبعاد للصورة</label><select id="st_imax" data-set="imgMax" data-num="1">${[1200, 1600, 2048, 2560].map(v => opt(v, v + ' بكسل', S.imgMax)).join('')}</select></div>
    <div class="fi"><label class="f" for="st_iq">جودة الضغط</label><select id="st_iq" data-set="imgQ" data-num="1">${[[0.7, 'متوسطة (أصغر حجماً)'], [0.82, 'جيدة'], [0.92, 'عالية']].map(([v, l]) => opt(v, l, S.imgQ)).join('')}</select></div>
    <p class="hint">الفلاش وتبديل العدسة من أزرار كاميرا الهاتف نفسها. لفتح الكاميرا من شاشة الهاتف: ثبّت التطبيق ثم اضغط مطولاً على أيقونته واختر «تصوير سريع».</p></div></details>
  <details class="sec"><summary>الحماية والقفل</summary><div class="sb2">
    <div class="row wrap"><button class="btn" data-act="pinSet">${S.pinHash ? 'تغيير رمز المرور' : 'تفعيل رمز المرور'}</button>${S.pinHash ? '<button class="btn" data-act="pinOff">إلغاء رمز المرور</button>' : ''}<button class="btn" data-act="bioSet" id="bioBtn" hidden>${S.bioId ? 'إعادة ربط Face ID / البصمة' : 'تفعيل Face ID / البصمة'}</button></div>
    <div class="fi"><label class="f" for="st_lock">القفل التلقائي بعد</label><select id="st_lock" data-set="lockMin" data-num="1">${[[1, 'دقيقة'], [5, '5 دقائق'], [15, '15 دقيقة'], [60, 'ساعة'], [0, 'عند الفتح فقط']].map(([v, l]) => opt(v, l, S.lockMin)).join('')}</select></div>
    <p class="hint">تسجيل الدخول للمنصة وصلاحيات المدير والموظفين تُفعّل مع المزامنة في المرحلة الثانية.</p></div></details>
  <details class="sec" open><summary>التخزين والنسخ الاحتياطي</summary><div class="sb2">
    <div id="stor" class="mut">…</div>
    <div class="row wrap"><button class="btn pri" data-act="backup">تنزيل نسخة احتياطية كاملة</button><label class="btn" for="restoreIn">استرجاع / نقل من هاتف آخر</label><input type="file" id="restoreIn" accept=".zip,application/zip" hidden></div>
    <div class="fi"><label class="f" for="st_bd">تذكير النسخ الاحتياطي كل</label><select id="st_bd" data-set="backupDays" data-num="1">${[[1, 'يوم'], [3, '3 أيام'], [7, 'أسبوع']].map(([v, l]) => opt(v, l, S.backupDays)).join('')}</select></div>
    <p class="mut">آخر نسخة: ${S.lastBackup ? dlabel(dkey(S.lastBackup)) + ' ' + tkey(S.lastBackup) : 'لم تُؤخذ بعد'}</p>
    <button class="btn ghost red" data-act="wipe">حذف كل البيانات من هذا الجهاز</button></div></details>
  <details class="sec" ${S.platform.key ? '' : 'open'}><summary>الربط مع السوق العائلي</summary><div class="sb2">
    <div class="fi"><label class="f" for="pl_key">مفتاح المزامنة (نفس قيمة FSQC_KEY في Supabase)</label><input id="pl_key" type="password" autocomplete="off" data-plat="key" value="${esc(S.platform.key || '')}" placeholder="الصق المفتاح هنا"></div>
    <div class="fi"><label class="f" for="pl_url">عنوان المنصة</label><input id="pl_url" dir="ltr" data-plat="url" value="${esc(S.platform.url)}"></div>
    <p class="mut">ربط متاجرك بمتاجر المنصة:</p>
    ${S.stores.map(st => `<div class="row nowrap"><span style="flex:1">${esc(st)}</span><select data-psmap="${esc(st)}" style="width:auto">${opt('', '— غير مربوط —', psFor({ store: st }))}${PS_STORES.map(x => opt(x.ps, x.name, psFor({ store: st }))).join('')}</select></div>`).join('')}
    <div class="fi"><label class="f" for="pl_mode">عند إرسال منتج جديد</label><select id="pl_mode" data-plat="pubMode">${opt('draft', 'حفظه كمسودة في السوق (أراجعه هناك ثم أنشره)', S.platform.pubMode)}${opt('active', 'نشره مباشرة للزبائن', S.platform.pubMode)}</select><p class="hint">مع «مسودة» يمر كل منتج على شاشة «📷 للاعتماد» في «إدارة أعمالي» قبل أن يراه الزبائن.</p></div>
    <label class="cb"><input type="checkbox" data-plat="autoSync" ${S.platform.autoSync ? 'checked' : ''}> مزامنة تلقائية عند توفر الإنترنت</label>
    <div class="row wrap"><button class="btn pri" data-act="platTest">اختبار الاتصال</button></div><p class="mut" id="platRes"></p>
    <p class="hint">المفتاح يبقى على هذا الجهاز فقط ولا يدخل في النسخ الاحتياطية. أسعار الشراء والموردون تُحفظ في جداول الإدارة الخاصة بالمنصة ولا تظهر للزبائن.</p></div></details>
  <button class="btn wide" data-act="go" data-go="log">سجل العمليات</button>
  <p class="credit">FamilySouq Quick Capture ${APP_VERSION} · تصميم وتطوير: م. ماجد الرميمي</p>`;
};
VIEWS.settings_after = async () => {
  $('#restoreIn')?.addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) restoreBackup(f) });
  if (await bioAvailable() && S.pinHash) $('#bioBtn').hidden = false;
  const el = $('#stor'); try { const est = await navigator.storage?.estimate?.(); const pers = await navigator.storage?.persisted?.(); const media = await dbAll('media'); const ms = sum(media, x => x.size || 0); el.innerHTML = `الصور والملفات: <b>${fmt(ms / 1048576)} MB</b> (${media.length} ملف) · المنتجات: ${DB.products.size}<br>${est ? `المستخدم ${fmt(est.usage / 1048576)} MB من ${fmt(est.quota / 1048576)} MB المتاحة` : ''}<br>${pers ? '✓ التخزين محمي من المسح التلقائي' : '⚠️ التخزين غير محمي — ثبّت التطبيق على الشاشة الرئيسية'}${est && est.quota - est.usage < 300 * 1048576 ? '<br><b class="neg">تنبيه: مساحة التخزين منخفضة</b>' : ''}` } catch (e) { el.textContent = '' }
};
async function settingsChange(e) {
  const t = e.target; let re = false;
  if (t.dataset.set) { const k = t.dataset.set; S[k] = t.type === 'checkbox' ? t.checked : t.dataset.num ? num(t.value) : t.value; if (k === 'theme') applyTheme() }
  else if (t.dataset.home) { S.home[t.dataset.home] = t.checked; re = true }
  else if (t.dataset.qf) { S.quickFields = t.checked ? [...new Set([...S.quickFields, t.dataset.qf])] : S.quickFields.filter(x => x !== t.dataset.qf); re = true }
  else if (t.dataset.req) { S.required = t.checked ? [...new Set([...S.required, t.dataset.req])] : S.required.filter(x => x !== t.dataset.req); re = true }
  else if (t.dataset.nord !== undefined) { S.nameOrder[+t.dataset.nord].on = t.checked; re = true }
  else if (t.dataset.ford !== undefined) { S.folderOrder[+t.dataset.ford].on = t.checked }
  else if (t.dataset.cattype !== undefined) { S.cats[+t.dataset.cattype].type = t.value }
  else if (t.dataset.plat) { const k = t.dataset.plat; S.platform[k] = t.type === 'checkbox' ? t.checked : t.value.trim(); if (k === 'autoSync' && t.checked) syncNow() }
  else if (t.dataset.psmap) { S.platform.map = S.platform.map || {}; S.platform.map[t.dataset.psmap] = t.value ? num(t.value) : '' }
  else if (t.dataset.catm) { if (t.value === '') delete S.catMargin[t.dataset.catm]; else S.catMargin[t.dataset.catm] = num(t.value) }
  else return;
  await saveS(); if (re) { const y = scrollY, open = $$('#main details.sec').map(d => d.open); go('settings'); $$('#main details.sec').forEach((d, i) => d.open = open[i]); scrollTo(0, y) }
}
const keepOpen = () => { const y = scrollY, open = $$('#main details.sec').map(d => d.open); go('settings'); $$('#main details.sec').forEach((d, i) => d.open = open[i]); scrollTo(0, y) };
ACT.ordMv = async a => { const arr = S[a.dataset.arr], i = +a.dataset.i, j = i + +a.dataset.d; if (j < 0 || j >= arr.length) return;[arr[i], arr[j]] = [arr[j], arr[i]]; await saveS(); keepOpen() };
ACT.lsAdd = async a => { const v = $('#' + a.dataset.in).value.trim(); if (!v) return; S[a.dataset.l].push(v); await saveS(); keepOpen() };
ACT.lsDel = async a => { S[a.dataset.l].splice(+a.dataset.i, 1); await saveS(); keepOpen() };
ACT.subAdd = async a => { const v = await UI.prompt('تصنيف فرعي', 'الاسم'); if (!v) return; S.cats[+a.dataset.c].subs.push(v); await saveS(); keepOpen() };
ACT.subDel = async a => { S.cats[+a.dataset.c].subs.splice(+a.dataset.i, 1); await saveS(); keepOpen() };
ACT.catAdd = async () => { const v = await UI.prompt('تصنيف رئيسي جديد', 'الاسم'); if (!v) return; S.cats.push({ slug: 'c-' + Date.now().toString(36), name: v, type: 'general', subs: [] }); await saveS(); keepOpen() };
ACT.fldAdd = async a => { const v = await UI.dialog('خانة جديدة', `<label class="f">اسم الخانة</label><input name="l"><label class="f" style="margin-top:8px">النوع</label><select name="t"><option value="text">نص</option><option value="num">رقم</option><option value="date">تاريخ</option></select>`, [{ label: 'إلغاء', v: null }, { label: 'إضافة', v: x => x, cls: 'pri' }]); if (!v?.l) return; S.types[+a.dataset.t].fields.push({ k: 'f_' + Date.now().toString(36), l: v.l, t: v.t }); await saveS(); keepOpen() };
ACT.fldDel = async a => { S.types[+a.dataset.t].fields.splice(+a.dataset.i, 1); await saveS(); keepOpen() };
ACT.typeAdd = async () => { const v = await UI.prompt('نوع مواصفات جديد', 'الاسم (مثلاً: الحلويات)'); if (!v) return; S.types.push({ key: 't-' + Date.now().toString(36), label: v, fields: [{ k: 'color', l: 'اللون', t: 'text' }] }); await saveS(); keepOpen() };
ACT.pinSet = async () => { const v = await UI.dialog('رمز المرور', '<label class="f">رمز من 4 إلى 8 أرقام</label><input name="a" type="password" inputmode="numeric" autocomplete="new-password"><label class="f" style="margin-top:8px">تأكيد الرمز</label><input name="b" type="password" inputmode="numeric" autocomplete="new-password">', [{ label: 'إلغاء', v: null }, { label: 'حفظ', v: x => x, cls: 'pri' }]); if (!v) return; if (!/^\d{4,8}$/.test(v.a) || v.a !== v.b) { UI.toast('الرمز غير صالح أو غير متطابق'); return } await setPin(v.a); logAct('تفعيل رمز المرور'); UI.toast('تم تفعيل القفل ✓'); keepOpen() };
ACT.pinOff = async () => { if (!await UI.ask('إلغاء القفل', 'سيصبح التطبيق مفتوحاً بدون رمز.', 'إلغاء القفل', 1)) return; await setPin(''); S.bioId = ''; await saveS(); keepOpen() };
ACT.bioSet = async () => { try { await bioRegister(); UI.toast('تم تفعيل Face ID / البصمة ✓') } catch (e) { UI.toast('تعذّر التفعيل على هذا الجهاز') } };
ACT.wipe = async () => { if (!await UI.ask('حذف كل البيانات', '<b>سيتم حذف كل المنتجات والصور والموردين والفواتير من هذا الجهاز.</b><br>ننصح بتنزيل نسخة احتياطية أولاً.', 'حذف الكل', 1)) return; const v = await UI.prompt('تأكيد', 'اكتب كلمة: حذف'); if (v !== 'حذف') return; for (const s of STORES) await dbClear(s); location.reload() };
VIEWS.log = () => `<div id="logl" class="list">…</div>`;
VIEWS.log_after = async () => { const L = (await dbAll('log')).sort((a, b) => b.at - a.at).slice(0, 400); $('#logl').innerHTML = L.map(e => `<div class="li"><b>${esc(e.action)} · ${esc(e.ref)}</b><small>${dlabel(dkey(e.at))} ${tkey(e.at)} · ${esc(e.actor)}${e.detail ? ' · ' + esc(e.detail) : ''}</small></div>`).join('') || '<div class="empty">لا يوجد سجل</div>' };
VIEWS.more = () => `<div class="hgrid">${[['ai', 'wand', 'مساعد الذكاء الاصطناعي'], ['sessions', 'cart', 'جلسات التسوق'], ['suppliers', 'shop', 'المحلات والموردون'], ['invoices', 'doc', 'الفواتير والمستندات'], ['folders', 'folder', 'مجلدات الصور'], ['sync', 'sync', 'المزامنة مع السوق'], ['settings', 'gear', 'الإعدادات والنسخ الاحتياطي'], ['log', 'list', 'سجل العمليات']].map(([v, i, l]) => `<button class="hb" data-act="go" data-go="${v}">${ic(i, 26)}<span>${l}</span></button>`).join('')}</div>`;

/* ================= FILE SAVE / BACKUP ================= */
let DLCAP = null; // Claude artifact download capability (preview only)
async function saveFile(name, blob) {
  if (DLCAP) { try { await DLCAP.save({ filename: name, data: blob }); return true } catch (e) { return false } }
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (navigator.canShare?.({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) { try { await navigator.share({ files: [file], title: name }); return true } catch (e) { if (e.name === 'AbortError') return false } }
  try { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); return true } catch (e) { UI.toast('تعذّر حفظ الملف'); return false }
}
ACT.backup = async () => {
  if (!window.JSZip) { UI.toast('مكتبة الضغط غير محمّلة'); return }
  UI.toast('جارٍ تجهيز النسخة الاحتياطية…', 30000); const z = new JSZip(), media = await dbAll('media');
  z.file('backup.json', JSON.stringify({ app: 'familysouq-qc', version: APP_VERSION, at: Date.now(), settings: { ...S, platform: { ...S.platform, key: '' } }, products: [...DB.products.values()], suppliers: [...DB.suppliers.values()], sessions: [...DB.sessions.values()], invoices: [...DB.invoices.values()], log: await dbAll('log'), synclog: (await kvGet('synclog')) || [], media: media.map(({ blob, orig, ...m }) => ({ ...m, hasOrig: !!orig })) }));
  for (const m of media) { if (m.blob) z.file('media/' + m.id, m.blob); if (m.orig) z.file('media/' + m.id + '.orig', m.orig) }
  const blob = await z.generateAsync({ type: 'blob', compression: 'STORE' });
  if (await saveFile('FamilySouq_QC_backup_' + dkey(Date.now()) + '_' + tkey(Date.now()).replace(':', '') + '.zip', blob)) { S.lastBackup = Date.now(); S.changesSinceBackup = 0; await saveS(); logAct('نسخة احتياطية'); if (VIEW === 'home' || VIEW === 'settings') refresh() }
};
async function restoreBackup(file) {
  try {
    const z = await JSZip.loadAsync(file), j = JSON.parse(await z.file('backup.json').async('string')); if (j.app !== 'familysouq-qc') throw 0;
    if (!await UI.ask('استرجاع النسخة', `النسخة من ${dlabel(dkey(j.at))}: ${j.products.length} منتج، ${j.suppliers.length} مورد، ${j.media.length} ملف.<br>ستُدمج مع البيانات الحالية (العناصر بنفس المعرّف تُستبدل).`, 'استرجاع')) return;
    UI.toast('جارٍ الاسترجاع…', 60000);
    for (const m of j.media) { const f = z.file('media/' + m.id); if (!f) continue; const rec = { ...m, blob: new Blob([await f.async('arraybuffer')], { type: m.type }) }; delete rec.hasOrig; const o = z.file('media/' + m.id + '.orig'); if (o) rec.orig = new Blob([await o.async('arraybuffer')], { type: m.type }); await dbPut('media', rec) }
    for (const [st, arr] of [['products', j.products], ['suppliers', j.suppliers], ['sessions', j.sessions], ['invoices', j.invoices], ['log', j.log || []]]) for (const x of arr) await dbPut(st, x);
    const keep = { pinHash: S.pinHash, pinSalt: S.pinSalt, bioId: S.bioId, platform: { ...S.platform, ...(j.settings.platform || {}), key: S.platform.key } }; S = { ...S, ...j.settings, ...keep, seq: Math.max(S.seq, j.settings.seq || 0, ...j.products.map(p => p.no || 0)), supSeq: Math.max(S.supSeq, j.settings.supSeq || 0), invSeq: Math.max(S.invSeq, j.settings.invSeq || 0), sesSeq: Math.max(S.sesSeq, j.settings.sesSeq || 0) };
    await saveS(); if (j.synclog) await kvSet('synclog', j.synclog); logAct('استرجاع نسخة'); UI.toast('تم الاسترجاع ✓'); setTimeout(() => location.reload(), 800);
  } catch (e) { console.error(e); UI.info('تعذّر الاسترجاع', 'الملف ليس نسخة احتياطية صالحة من هذا التطبيق.') }
}

/* ================= LOCK ================= */
let hiddenAt = 0;
async function showLock() {
  if (!S.pinHash || $('#lock')) return; const l = document.createElement('div'); l.id = 'lock';
  l.innerHTML = `<div class="lk">${ic('lock', 40)}<h2>السوق العائلي</h2><p>أدخل رمز المرور</p><input id="lkpin" type="password" inputmode="numeric" autocomplete="current-password" aria-label="رمز المرور"><button class="btn pri big" id="lkok">فتح</button>${S.bioId ? '<button class="btn big" id="lkbio">Face ID / البصمة</button>' : ''}<p class="err" id="lkerr"></p></div>`;
  document.body.appendChild(l); const tryPin = async () => { if (await checkPin($('#lkpin').value)) l.remove(); else { $('#lkerr').textContent = 'رمز غير صحيح'; $('#lkpin').value = '' } };
  $('#lkok').onclick = tryPin; $('#lkpin').addEventListener('keydown', e => { if (e.key === 'Enter') tryPin() });
  const bio = async () => { if (await bioUnlock()) l.remove() }; if (S.bioId) { $('#lkbio').onclick = bio; bio() } else setTimeout(() => $('#lkpin').focus(), 100);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (S.pinHash && S.lockMin && Date.now() - hiddenAt > S.lockMin * 60000 && hiddenAt) showLock() });

/* ================= BOOT ================= */
function applyTheme() { if (S.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = S.theme }
function netDot() { const d = $('#net'); const q = [...DB.products.values()].filter(p => p.sync?.state === 'queued').length; d.className = 'net ' + (navigator.onLine ? 'on' : 'off'); d.title = (navigator.onLine ? 'متصل' : 'بدون إنترنت') + (q ? ' · ' + q + ' في انتظار المزامنة' : ''); d.querySelector('span').textContent = q ? q : '' }
document.addEventListener('change', e => { if (VIEW === 'settings' && !e.target.closest('.sheet,.dlg') && e.target.closest('#main')) settingsChange(e) });
addEventListener('online', () => { netDot(); syncNow() }); addEventListener('offline', netDot);
document.addEventListener('click', e => { const a = e.target.closest('[data-act]'); if (!a || a.disabled) return; if (a.tagName === 'A') return; const f = ACT[a.dataset.act]; if (f) { e.preventDefault(); f(a, e) } });
addEventListener('beforeunload', () => { if (E) dbPut('products', E) });
(async function boot() {
  DB.db = await dbOpen();
  const s = await kvGet('settings'); if (s) S = { ...S, ...s, platform: { ...S.platform, ...(s.platform || {}) }, home: { ...S.home, ...(s.home || {}) } };
  applyTheme();
  const [P, SU, SE, IV] = await Promise.all(['products', 'suppliers', 'sessions', 'invoices'].map(dbAll));
  P.forEach(p => DB.products.set(p.id, p)); SU.forEach(x => DB.suppliers.set(x.id, x)); SE.forEach(x => DB.sessions.set(x.id, x)); IV.forEach(x => DB.invoices.set(x.id, x));
  D = { ...emptyDraft(), ...((await kvGet('draft')) || {}) };
  if (!DB.db) UI.toast('التخزين الدائم غير متاح في هذا المتصفح — البيانات مؤقتة', 6000);
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist() } catch (e) { }
  netDot();
  const start = location.hash === '#capture' ? 'capture' : location.hash === '#products' ? 'products' : 'home';
  go(start); document.dispatchEvent(new Event('fsqc-ready')); if (D.media.length || D.name) { if (start !== 'capture') UI.toast('لديك منتج غير محفوظ في شاشة التصوير — تم الاحتفاظ به') }
  await showLock();
  setTimeout(() => syncNow(), 2500);
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claudeusercontent|claude\.ai/.test(location.host)) navigator.serviceWorker.register('./sw.js').catch(() => { });
  try { if (window.claude?.use) window.claude.use('downloads').then(d => DLCAP = d).catch(() => { }) } catch (e) { }
})();
ACT.goBack = () => go(['ai', 'sessions', 'suppliers', 'invoices', 'folders', 'sync', 'settings', 'log'].includes(VIEW) ? 'more' : 'home');
