/* Altın Düşünce — fiyat alarmları (sahip modunda açık). Alarmlar yalnızca bu cihazda saklanır (ad.alerts).
   Site açıkken her alarmın sembolü canlı fiyatla denetlenir (Binance canlı akış; olmazsa 10 saniyede bir).
   Çalınca: ses, titreşim, ekranda kapanana kadar duran uyarı, izin verildiyse tarayıcı bildirimi.
   AD.alerts.init({ onChange }) · open(sembol, şimdiki fiyat, hazır fiyat) · tick(sembol, fiyat) · lines(sembol) · count() */
(function () {
  'use strict';
  const AD = window.AD, t = AD.t, F = AD.fmt, esc = AD.esc;
  const KEY = 'ad.alerts', MAX = 50, KEEP_HIT = 30, POLL_MS = 10000;
  const WS = ['wss://data-stream.binance.vision/stream?streams=', 'wss://stream.binance.com:9443/stream?streams='];
  const SYM = /^[A-Z0-9]{2,15}USDT$/;
  const okA = a => !!a && typeof a.s === 'string' && SYM.test(a.s) && isFinite(a.p) && a.p > 0 && (a.dir === 'up' || a.dir === 'dn');
  const pair = s => (AD.asset ? AD.asset(s).b : s.replace(/USDT$/, '')) + '/USDT';
  const icon = n => (AD.chartIcon ? AD.chartIcon(n) : '');
  let list = (() => { const v = AD.store.get(KEY, []); return Array.isArray(v) ? v.filter(okA) : []; })();
  let ws = null, wsKey = '', wsFails = 0, wsBase = 0, pollT = 0, retryT = 0, audio = null, onChange = null, started = false;
  const last = {};                                                   // sembol başına son canlı fiyat
  let dlg = null, cur = { s: '', px: null };

  const active = () => list.filter(a => !a.hit);
  const syms = () => Array.from(new Set(active().map(a => a.s))).sort();
  function save() {
    // çalanlardan en yeni KEEP_HIT tanesi kalır
    const hits = list.filter(a => a.hit).sort((a, b) => b.hit - a.hit).slice(0, KEEP_HIT);
    list = active().concat(hits);
    AD.store.set(KEY, list);
    if (onChange) onChange();
    renderBody();
  }

  /* ---------- fiyat denetimi ---------- */
  function tick(s, p) {
    p = +p; if (AD.demoMode || !SYM.test(s || '') || !isFinite(p) || p <= 0) return;   // örnek veride alarm çalmaz
    last[s] = p;
    let fired = false;
    for (const a of list) {
      if (a.hit || a.s !== s) continue;
      if ((a.dir === 'up' && p >= a.p) || (a.dir === 'dn' && p <= a.p)) { a.hit = Date.now(); a.hp = p; fired = true; ring(a); }
    }
    if (fired) { save(); resub(); }
  }
  function resub() {
    if (!started) return;
    const S = syms(), key = S.join(',');
    if (key === wsKey && (ws || pollT || retryT)) return;
    stop(); wsKey = key;
    if (!S.length) return;
    if (AD.demoMode || typeof WebSocket === 'undefined' || wsFails >= 2) { poll(); return; }
    let opened = false;
    try { ws = new WebSocket(WS[wsBase % WS.length] + S.map(s => s.toLowerCase() + '@miniTicker').join('/')); }
    catch (e) { wsFails++; poll(); return; }
    ws.onopen = () => { opened = true; wsFails = 0; };
    ws.onmessage = ev => { let j; try { j = JSON.parse(ev.data); } catch (e) { return; } const d = j && (j.data || j); if (d && d.s && d.c != null) tick(d.s, d.c); };
    ws.onclose = () => {
      ws = null;
      if (!opened) { wsFails++; wsBase++; }
      clearTimeout(retryT); retryT = setTimeout(() => { retryT = 0; wsKey = ''; resub(); }, opened ? 2000 : 3000);
    };
    ws.onerror = () => { /* onclose ardından gelir */ };
    once();                                                         // akış açılana kadar bir kez de fiyat sor
  }
  async function once() { const S = syms(); if (!S.length) return; try { const r = await AD.data.tickers(S); r.rows.forEach(x => tick(x.s, x.price)); } catch (e) { /* sonra */ } }
  function poll() {
    clearTimeout(pollT);
    const go = async () => { if (!syms().length) { pollT = 0; return; } await once(); pollT = setTimeout(go, POLL_MS); };
    pollT = setTimeout(go, 30);
  }
  function stop() {
    if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch (e) { /* kapalı */ } ws = null; }
    clearTimeout(pollT); clearTimeout(retryT); pollT = retryT = 0;
  }

  /* ---------- çalma: ses, titreşim, uyarı, bildirim ---------- */
  function unlock() {                                                // ses için tarayıcı bir dokunuş ister: alarm kurulurken hazırlanır
    try { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; audio = audio || new C(); if (audio.state === 'suspended') audio.resume(); } catch (e) { /* sessiz */ }
  }
  function beep() {
    try {
      unlock(); if (!audio) return;
      const t0 = audio.currentTime + 0.02;
      [0, 0.3, 0.6].forEach(dt => {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = 'sine'; o.frequency.value = dt === 0.6 ? 1175 : 880;
        g.gain.setValueAtTime(0.0001, t0 + dt); g.gain.exponentialRampToValueAtTime(0.3, t0 + dt + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.24);
        o.connect(g); g.connect(audio.destination); o.start(t0 + dt); o.stop(t0 + dt + 0.26);
      });
    } catch (e) { /* ses yok */ }
  }
  const firedTxt = a => t(a.dir === 'up' ? 'al.firedUp' : 'al.firedDn', { s: pair(a.s), p: F.price(a.p) }) + (a.note ? ' · ' + a.note : '');
  function ring(a) {
    const msg = firedTxt(a);
    beep();
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([220, 120, 220]); } catch (e) { /* yok */ }
    pop(msg);
    notify(msg, a);
  }
  function pop(msg) {
    let box = document.getElementById('al-pops');
    if (!box) { box = document.createElement('div'); box.id = 'al-pops'; box.className = 'al-pops'; document.body.appendChild(box); }
    const el = document.createElement('div');
    el.className = 'al-pop'; el.setAttribute('role', 'alert');
    el.innerHTML = '<span class="al-pi">' + icon('bell') + '</span><span class="al-pt"></span><button type="button" class="al-px" aria-label="' + esc(t('c.close')) + '">×</button>';
    el.querySelector('.al-pt').textContent = msg;
    el.querySelector('.al-px').addEventListener('click', () => el.remove());
    box.appendChild(el);
    while (box.children.length > 4) box.firstElementChild.remove();
  }
  async function notify(msg, a) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const opt = { body: msg, icon: 'assets/img/favicon-64.png', tag: 'ad-alert-' + a.id, renotify: true };
    try {
      const reg = navigator.serviceWorker && navigator.serviceWorker.getRegistration ? await navigator.serviceWorker.getRegistration() : null;
      if (reg && reg.showNotification) { await reg.showNotification(t('al.title'), opt); return; }
    } catch (e) { /* aşağıdaki yol */ }
    try { new Notification(t('al.title'), opt); } catch (e) { /* telefonda yalnızca servis çalışanıyla olur */ }
  }

  /* ---------- fiyat yazımı: "106000", "106.000", "106,000.5", "106.000,5" ---------- */
  function parsePrice(v) {
    let s = String(v || '').trim().replace(/[\s\u00a0\u202f']/g, '');
    if (!s) return NaN;
    const loc = AD.fmtLocale || AD.locale || 'en';
    let dec = '.'; try { dec = new Intl.NumberFormat(loc).format(1.5).replace(/\d/g, '')[0] || '.'; } catch (e) { /* nokta */ }
    const other = dec === ',' ? '.' : ',';
    const hasD = s.indexOf(dec) >= 0, hasO = s.indexOf(other) >= 0;
    if (hasD && hasO) s = s.lastIndexOf(dec) > s.lastIndexOf(other) ? s.split(other).join('').replace(dec, '.') : s.split(dec).join('').replace(other, '.');
    else if (hasD) s = (s.split(dec).length === 2 ? s.replace(dec, '.') : s.split(dec).join(''));
    else if (hasO) { const parts = s.split(other); s = parts.length === 2 && parts[1].length !== 3 ? parts.join('.') : parts.join(''); }
    if (!/^\d*\.?\d+$/.test(s)) return NaN;
    return +s;
  }

  /* ---------- alarm kur / sil ---------- */
  function add(s, p, px, note) {
    if (!SYM.test(s) || !isFinite(p) || p <= 0) return null;
    if (active().length >= MAX) { AD.toast(t('al.max', { n: MAX })); return null; }
    const ref = isFinite(px) && px > 0 ? px : last[s];
    const a = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), s, p, dir: ref != null && p < ref ? 'dn' : 'up', at: Date.now() };
    if (note) a.note = String(note).slice(0, 60);
    list.push(a); save(); resub();
    if (ref != null) tick(s, ref);                                   // tam o fiyattaysa hemen çalar
    return a;
  }
  function remove(id) { list = list.filter(a => a.id !== id); save(); resub(); }
  function clearHits() { list = active(); save(); }

  /* ---------- pencere ---------- */
  function sheet() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'sheet al-sheet'; dlg.id = 'al-sheet'; dlg.setAttribute('aria-labelledby', 'al-title');
    dlg.innerHTML = '<div class="sheet-in"><div class="sheet-head"><h3 id="al-title">' + esc(t('al.title')) + '</h3><button type="button" class="sheet-close" aria-label="' + esc(t('c.close')) + '">×</button></div>' +
      '<form class="al-form" novalidate><div class="al-cur"></div>' +
      '<label class="al-l"><span>' + esc(t('al.price')) + '</span><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" class="al-p" name="p"></label>' +
      '<p class="al-dir small" aria-live="polite"></p>' +
      '<label class="al-l"><span>' + esc(t('al.note')) + '</span><input type="text" maxlength="60" autocomplete="off" class="al-n" name="n"></label>' +
      '<button type="submit" class="btn btn-sm al-go">' + icon('bell') + '<span>' + esc(t('al.add')) + '</span></button></form>' +
      '<div class="al-perm"></div><div class="al-body"></div>' +
      '<p class="small dim al-foot">' + esc(t('al.open')) + '</p></div>';
    document.body.appendChild(dlg);
    dlg.querySelector('.sheet-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => {
      if (e.target === dlg) { dlg.close(); return; }
      const x = e.target.closest('[data-al-del]'); if (x) { remove(x.dataset.alDel); return; }
      if (e.target.closest('[data-al-clear]')) { clearHits(); return; }
      if (e.target.closest('[data-al-perm]')) {
        try { Notification.requestPermission().then(() => renderPerm()); } catch (err) { /* eski tarayıcı */ }
      }
    });
    const inp = dlg.querySelector('.al-p');
    inp.addEventListener('input', renderDir);
    dlg.querySelector('.al-form').addEventListener('submit', e => {
      e.preventDefault(); unlock();
      const p = parsePrice(inp.value);
      if (!isFinite(p) || p <= 0) { dlg.querySelector('.al-dir').textContent = t('al.bad'); dlg.querySelector('.al-dir').className = 'al-dir small down'; inp.focus(); return; }
      const a = add(cur.s, p, cur.px, dlg.querySelector('.al-n').value.trim());
      if (a) { AD.toast(t('al.added')); dlg.querySelector('.al-n').value = ''; renderDir(); }
    });
    return dlg;
  }
  function renderDir() {
    if (!dlg) return;
    const el = dlg.querySelector('.al-dir'), p = parsePrice(dlg.querySelector('.al-p').value);
    if (!isFinite(p) || p <= 0) { el.textContent = ''; el.className = 'al-dir small'; return; }
    const ref = cur.px != null ? cur.px : last[cur.s], up = !(ref != null && p < ref);
    el.textContent = t(up ? 'al.whenUp' : 'al.whenDn', { p: F.price(p) });
    el.className = 'al-dir small ' + (up ? 'up' : 'down');
  }
  function renderPerm() {
    if (!dlg) return;
    const box = dlg.querySelector('.al-perm');
    if (!('Notification' in window)) { box.innerHTML = '<p class="small dim">' + esc(t('al.notifNo')) + '</p>'; return; }
    const st = Notification.permission;
    box.innerHTML = st === 'granted' ? '<p class="small up">' + esc(t('al.notifOn')) + '</p>'
      : st === 'denied' ? '<p class="small dim">' + esc(t('al.notifNo')) + '</p>'
      : '<button type="button" class="btn btn-sm btn-glass" data-al-perm>' + esc(t('al.notif')) + '</button>';
  }
  function row(a) {
    const when = AD.fixDate(new Date(a.hit || a.at).toLocaleString(AD.fmtLocale || AD.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
    return '<div class="al-row' + (a.hit ? ' hit' : '') + '" role="listitem"><span class="al-ri ' + (a.dir === 'up' ? 'up' : 'down') + '" aria-hidden="true">' + (a.dir === 'up' ? '▲' : '▼') + '</span>' +
      '<span class="al-rt"><b>' + esc(pair(a.s)) + '</b> <span class="num">' + esc(t(a.dir === 'up' ? 'al.whenUp' : 'al.whenDn', { p: F.price(a.p) })) + '</span>' +
      (a.note ? '<span class="small dim al-rn">' + esc(a.note) + '</span>' : '') + '<span class="small dim">' + esc(when) + '</span></span>' +
      (a.hit ? '' : '<button type="button" class="ib al-x" data-al-del="' + esc(a.id) + '" aria-label="' + esc(t('al.del') + ': ' + pair(a.s) + ' ' + F.price(a.p)) + '">×</button>') + '</div>';
  }
  function renderBody() {
    if (!dlg || !dlg.open) return;
    const A = active().sort((a, b) => (a.s === cur.s ? 0 : 1) - (b.s === cur.s ? 0 : 1) || a.at - b.at), H = list.filter(a => a.hit).sort((a, b) => b.hit - a.hit);
    dlg.querySelector('.al-body').innerHTML =
      '<h4 class="al-h">' + esc(t('al.list')) + ' <span class="dim">' + A.length + '</span></h4>' +
      (A.length ? '<div class="al-rows" role="list">' + A.map(row).join('') + '</div>' : '<p class="small dim">' + esc(t('al.none')) + '</p>') +
      (H.length ? '<h4 class="al-h">' + esc(t('al.hit')) + ' <button type="button" class="btn btn-xs btn-glass" data-al-clear>' + esc(t('al.clear')) + '</button></h4><div class="al-rows" role="list">' + H.map(row).join('') + '</div>' : '');
  }
  function open(s, px, preset) {
    if (!SYM.test(s || '')) return;
    unlock();
    const d = sheet();
    cur = { s, px: isFinite(px) && px > 0 ? px : (last[s] != null ? last[s] : null) };
    d.querySelector('.al-cur').innerHTML = '<b>' + esc(pair(s)) + '</b>' + (cur.px != null ? ' <span class="small dim">' + esc(t('al.cur')) + ': <span class="num">' + esc(F.price(cur.px)) + '</span></span>' : '');
    const v = isFinite(preset) && preset > 0 ? preset : cur.px;
    d.querySelector('.al-p').value = v != null ? F.price(v) : '';
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    renderDir(); renderPerm(); renderBody();
    if (window.matchMedia && matchMedia('(pointer:fine)').matches) setTimeout(() => { const i = d.querySelector('.al-p'); i.focus(); i.select(); }, 30);
  }

  AD.alerts = {
    init(o) {
      o = o || {}; onChange = o.onChange || null; started = true; resub(); if (onChange) onChange();
      // sayfa yeniden açıldıysa ses ancak bir dokunuştan sonra çalabilir: ilk dokunuşta / tuşta hazırlanır
      const once = () => { unlock(); document.removeEventListener('pointerdown', once, true); document.removeEventListener('keydown', once, true); };
      document.addEventListener('pointerdown', once, true); document.addEventListener('keydown', once, true);
    },
    open, tick, add, remove, parsePrice,
    count: () => active().length,
    list: () => list.slice(),
    // grafikte gösterilecek alarm çizgileri (kesik altın çizgi, solda "Alarm")
    lines: s => active().filter(a => a.s === s).map(a => ({ price: a.p, color: '#ffd166', dash: true, label: t('al.line') + (a.note ? ': ' + a.note : '') }))
  };
})();
