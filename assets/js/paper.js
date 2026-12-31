/* Altın Düşünce — demo hesap (şimdilik yalnızca sahip modunda; sonra ücretli sürüm).
   Sanal bakiyeyle alıştırma: piyasa, limit ve stop emirleri; stop ve hedefe gelince kendiliğinden kapanış; canlı kâr / zarar;
   işlem geçmişi ve günlüğü (her işleme not), istatistik (kazanma oranı, kâr faktörü, ortalama R, en büyük düşüş), gün gün sonuç, CSV.
   Hepsi yalnızca bu cihazda saklanır (ad.pt). Fiyat: Binance canlı akışı (olmazsa 10 saniyede bir).
   Site kapalıyken (ya da telefon uykudayken) geçen süre, açılınca mumlarla denetlenir: stop ve hedef aynı mumdaysa önce stop sayılır.
   AD.paper.init({ onChange, sym(), px(), onPick(s) }) · tick(s, p) · fromPos(s, bilgi, fiyat) · drag(id, fiyat) · lines(s) · markers(s) · open(sekme) */
(function () {
  'use strict';
  const AD = window.AD, t = AD.t, F = AD.fmt, esc = AD.esc;
  const KEY = 'ad.pt', TK_KEY = 'ad.pt.tk', MAX_POS = 50, MAX_ORD = 50, MAX_HIST = 1000, POLL_MS = 10000, LEV_MAX = 100, DEF_START = 10000;
  const WS = ['wss://data-stream.binance.vision/stream?streams=', 'wss://stream.binance.com:9443/stream?streams='];
  const SYM = /^[A-Z0-9]{2,15}USDT$/;
  const unitOf = s => (AD.asset ? AD.asset(s).b : s.replace(/USDT$/, ''));
  const pair = s => unitOf(s) + '/USDT';
  const icon = n => (AD.chartIcon ? AD.chartIcon(n) : '');
  const fin = v => typeof v === 'number' && isFinite(v);
  const pos0 = v => fin(v) && v > 0;
  const num = v => (AD.parseNum ? AD.parseNum(v) : parseFloat(String(v).replace(',', '.')));
  const USD = (v, sign) => { if (!fin(v)) return '—'; const d = Math.abs(v) >= 1000 ? 0 : 2; return sign ? F.usdSigned(v, d) : F.usd(v, d); };
  const LOT = v => (AD.lotTxt ? AD.lotTxt(v) : F.num(v, 2));
  const PX = v => F.price(v);
  const cls = v => (v > 0 ? 'up' : v < 0 ? 'down' : '');
  // al / sat renkleri: uygulama ayarındaki renkler (yoksa varsayılan)
  const COL = () => { const p = AD.store.get('ad.app.set', {}) || {}, h = /^#[0-9a-fA-F]{6}$/; return { up: h.test(p.up || '') ? p.up : '#40de9a', dn: h.test(p.down || '') ? p.down : '#ff6f6f' }; };

  /* ---------------- hesap ---------------- */
  const okP = q => q && SYM.test(q.s) && (q.side === 1 || q.side === -1) && pos0(q.u) && pos0(q.e) && fin(q.t);
  const okO = o => o && SYM.test(o.s) && (o.side === 1 || o.side === -1) && (o.typ === 'lim' || o.typ === 'stp') && pos0(o.p) && pos0(o.u) && fin(o.t);
  const okH = h => h && SYM.test(h.s) && (h.side === 1 || h.side === -1) && pos0(h.u) && pos0(h.e) && pos0(h.x) && fin(h.pl) && fin(h.tx);
  const blank = start => ({ v: 1, start, bal: start, fee: 0, seq: 1, pos: [], ord: [], hist: [], last: Date.now() });
  function load() {
    const v = AD.store.get(KEY, null);
    if (!v || typeof v !== 'object' || v.v !== 1) return blank(DEF_START);
    const s = blank(pos0(v.start) ? v.start : DEF_START);
    s.bal = fin(v.bal) ? v.bal : s.start;
    s.fee = fin(v.fee) && v.fee >= 0 && v.fee <= 1 ? v.fee : 0;
    s.seq = fin(v.seq) && v.seq > 0 ? Math.floor(v.seq) : 1;
    s.pos = Array.isArray(v.pos) ? v.pos.filter(okP) : [];
    s.ord = Array.isArray(v.ord) ? v.ord.filter(okO) : [];
    s.hist = Array.isArray(v.hist) ? v.hist.filter(okH).slice(-MAX_HIST) : [];
    s.last = fin(v.last) ? v.last : Date.now();
    return s;
  }
  let st = load();
  let onChange = null, symFn = null, pxFn = null, onPick = null, started = false;
  const last = {};                                                    // sembol → bu oturumdaki son fiyat
  const wait = new Set();                                             // mumlarla denetlenmeyi bekleyen semboller
  let ws = null, wsKey = '', wsFails = 0, wsBase = 0, pollT = 0, retryT = 0, liveAt = 0, syncing = false, chgT = 0, paintT = 0;
  const nid = () => 'p' + (st.seq++).toString(36) + Date.now().toString(36).slice(-4);
  const feeOf = notional => notional * st.fee / 100;
  const upl = (q, px) => (pos0(px) ? q.side * (px - q.e) * q.u : NaN);
  function equity() { let e = st.bal; for (const q of st.pos) { const px = last[q.s]; if (pos0(px)) e += upl(q, px); } return e; }
  function openPl() { let e = 0, ok = true; for (const q of st.pos) { const v = upl(q, last[q.s]); if (fin(v)) e += v; else ok = false; } return ok ? e : NaN; }
  const exposure = () => st.pos.reduce((a, q) => a + q.u * (last[q.s] || q.e), 0);
  const syms = () => Array.from(new Set(st.pos.map(q => q.s).concat(st.ord.map(o => o.s)))).sort();
  function save() {
    AD.store.set(KEY, st);
    changed(); render();
  }
  function changed() { if (onChange && !chgT) chgT = setTimeout(() => { chgT = 0; if (onChange) onChange(); }, 120); }

  /* ---------------- emir ve işlem ---------------- */
  // stop ve hedef girişin doğru yanında mı (uzunda stop altta, hedef üstte)
  // now: piyasa fiyatından açılışta giriş şimdiki fiyattır (mesaj da öyle söyler)
  function sides(side, px, sl, tp, now) {
    if (pos0(sl) && !(side > 0 ? sl < px : sl > px)) return t(now ? (side > 0 ? 'pt.errSlNowL' : 'pt.errSlNowS') : side > 0 ? 'pt.errSlL' : 'pt.errSlS');
    if (pos0(tp) && !(side > 0 ? tp > px : tp < px)) return t(now ? (side > 0 ? 'pt.errTpNowL' : 'pt.errTpNowS') : side > 0 ? 'pt.errTpL' : 'pt.errTpS');
    return '';
  }
  function roomFor(u, px) { return exposure() + u * px <= LEV_MAX * Math.max(equity(), 0); }
  function market(s, side, u, cs, sl, tp, px) {
    px = pos0(px) ? px : last[s];
    if (!SYM.test(s || '') || !pos0(px)) return { err: t('pt.errPx') };
    if (!pos0(u)) return { err: t('pt.errSize') };
    const e = sides(side, px, sl, tp, true); if (e) return { err: e };
    if (st.pos.length >= MAX_POS) return { err: t('pt.errMax', { n: MAX_POS }) };
    if (!roomFor(u, px)) return { err: t('pt.errLev', { x: LEV_MAX }) };
    const q = { id: nid(), s, side, u, cs: pos0(cs) ? cs : 1, e: px, t: Date.now(), from: 'mkt' };
    if (pos0(sl)) q.sl = q.sl0 = sl;
    if (pos0(tp)) q.tp = q.tp0 = tp;
    q.fo = feeOf(u * px); st.bal -= q.fo;
    st.pos.push(q); if (!last[s]) last[s] = px;
    save(); resub();
    AD.toast(t(side > 0 ? 'pt.okBuy' : 'pt.okSell', { n: LOT(q.u / q.cs), s: pair(s), p: PX(px) }), 3500);
    return { ok: true, id: q.id };
  }
  function pending(s, side, typ, p, u, cs, sl, tp) {
    if (!SYM.test(s || '') || !pos0(p)) return { err: t('pt.errBad') };
    if (!pos0(u)) return { err: t('pt.errSize') };
    const e = sides(side, p, sl, tp); if (e) return { err: e };
    if (st.ord.length >= MAX_ORD) return { err: t('pt.errMaxO', { n: MAX_ORD }) };
    const o = { id: nid(), s, side, typ: typ === 'stp' ? 'stp' : 'lim', p, u, cs: pos0(cs) ? cs : 1, t: Date.now() };
    if (pos0(sl)) o.sl = sl;
    if (pos0(tp)) o.tp = tp;
    st.ord.push(o);
    save(); resub();
    AD.toast(t('pt.okOrd', { n: LOT(o.u / o.cs), s: pair(s), p: PX(p) }), 3500);
    return { ok: true, id: o.id };
  }
  /* Pozisyon aracından: hemen piyasa fiyatından (riskten hesapta lot gerçek fiyata göre yeniden hesaplanır) ya da fiyat girişe gelince */
  function fromPos(s, v, px) {
    if (!v || !(v.side === 1 || v.side === -1)) return { err: t('pt.errSize') };
    const z = v.z || {}, cs = pos0(z.cs) ? z.cs : 1;
    px = pos0(px) ? px : last[s];
    if (v.exec === 'm') {
      if (!pos0(px)) return { err: t('pt.errPx') };
      const pc = AD.posCalc(v.side, px, v.tp, v.sl, z);
      if (!pos0(pc.units)) return { err: sides(v.side, px, v.sl, v.tp, true) || t('pt.errSize') };
      return market(s, v.side, pc.units, cs, v.sl, v.tp, px);
    }
    const typ = !pos0(px) ? 'lim' : v.side > 0 ? (v.e < px ? 'lim' : 'stp') : (v.e > px ? 'lim' : 'stp');
    const pc = AD.posCalc(v.side, v.e, v.tp, v.sl, z);
    if (!pos0(pc.units)) return { err: t('pt.errSize') };
    return pending(s, v.side, typ, v.e, pc.units, cs, v.sl, v.tp);
  }
  function fillOrder(o, px, tm) {
    st.ord = st.ord.filter(x => x !== o);
    const q = { id: o.id, s: o.s, side: o.side, u: o.u, cs: o.cs, e: px, t: tm, from: o.typ };
    if (pos0(o.sl)) q.sl = q.sl0 = o.sl;
    if (pos0(o.tp)) q.tp = q.tp0 = o.tp;
    q.fo = feeOf(q.u * px); st.bal -= q.fo;
    st.pos.push(q);
    return q;
  }
  function closePos(q, px, why, tm) {
    st.pos = st.pos.filter(x => x !== q);
    const gross = q.side * (px - q.e) * q.u, fc = feeOf(q.u * px), fee = (q.fo || 0) + fc;
    st.bal += gross - fc;
    const h = { id: q.id, s: q.s, side: q.side, u: q.u, cs: q.cs, e: q.e, x: px, t: q.t, tx: tm || Date.now(), pl: gross - fee, fee, why };
    if (pos0(q.sl0)) h.sl0 = q.sl0;
    if (pos0(q.tp0)) h.tp0 = q.tp0;
    st.hist.push(h);
    if (st.hist.length > MAX_HIST) st.hist.splice(0, st.hist.length - MAX_HIST);
    return h;
  }
  const whyTxt = w => t(w === 'tp' ? 'pt.wTp' : w === 'sl' ? 'pt.wSl' : w === 'mc' ? 'pt.wMc' : 'pt.wMan');
  function told(h) { AD.toast(t('pt.closed', { s: pair(h.s), w: whyTxt(h.why), v: USD(h.pl, true) }), 5000); }
  function close(id) {
    const q = st.pos.find(x => x.id === id); if (!q) return false;
    const px = last[q.s]; if (!pos0(px)) { AD.toast(t('pt.errPx')); return false; }
    told(closePos(q, px, 'man', Date.now())); save(); resub(); return true;
  }
  function closeAll() { const P = st.pos.filter(q => pos0(last[q.s])); P.forEach(q => closePos(q, last[q.s], 'man', Date.now())); if (P.length) { save(); resub(); } }
  function cancel(id) { const n = st.ord.length; st.ord = st.ord.filter(o => o.id !== id); if (st.ord.length !== n) { save(); resub(); return true; } return false; }
  /* Stop / hedef / bekleyen emir fiyatı değişir. Açık işlemde stop ve hedef şimdiki fiyatın doğru yanında olmalı (yoksa hemen kapanırdı). */
  function setLevel(id, k, v) {
    const q = st.pos.find(x => x.id === id), o = st.ord.find(x => x.id === id);
    if (!q && !o) return { err: t('pt.errGone') };
    if (v != null && !pos0(v)) return { err: t('pt.errBad') };
    if (q) {
      const ref = pos0(last[q.s]) ? last[q.s] : q.e;
      if (k === 'sl') { if (v != null && !(q.side > 0 ? v < ref : v > ref)) return { err: t(q.side > 0 ? 'pt.errSlNowL' : 'pt.errSlNowS') }; if (v == null) delete q.sl; else q.sl = v; }
      else if (k === 'tp') { if (v != null && !(q.side > 0 ? v > ref : v < ref)) return { err: t(q.side > 0 ? 'pt.errTpNowL' : 'pt.errTpNowS') }; if (v == null) delete q.tp; else q.tp = v; }
      else return { err: t('pt.errBad') };
    } else {
      const p = k === 'p' ? v : o.p, sl = k === 'sl' ? v : o.sl, tp = k === 'tp' ? v : o.tp;
      if (!pos0(p)) return { err: t('pt.errBad') };
      const e = sides(o.side, p, sl, tp); if (e) return { err: e };
      if (k === 'p') { o.p = p; const px = last[o.s]; if (pos0(px)) o.typ = o.side > 0 ? (p < px ? 'lim' : 'stp') : (p > px ? 'lim' : 'stp'); }
      else if (k === 'sl') { if (v == null) delete o.sl; else o.sl = v; }
      else if (k === 'tp') { if (v == null) delete o.tp; else o.tp = v; }
    }
    save(); return { ok: true };
  }
  // grafikte sürüklenen çizgi: "pt:<kimlik>:<sl|tp|p>"
  function drag(lid, price) {
    const m = /^pt:([a-z0-9]+):(sl|tp|p)$/.exec(lid || ''); if (!m) return false;
    const r = setLevel(m[1], m[2], price);
    if (r.err) { AD.toast(r.err, 3500); changed(); return false; }
    AD.toast(t(m[2] === 'sl' ? 'pt.movedSl' : m[2] === 'tp' ? 'pt.movedTp' : 'pt.movedP', { p: PX(price) }), 2200);
    return true;
  }
  function reset(start) {
    start = pos0(start) ? Math.min(start, 1e12) : st.start;
    const fee = st.fee; st = blank(start); st.fee = fee; wait.clear();
    save(); resub();
  }
  function setFee(v) { if (!(fin(v) && v >= 0 && v <= 1)) return false; st.fee = v; save(); return true; }
  function setNote(id, txt) { const h = st.hist.find(x => x.id === id); if (!h) return; txt = String(txt || '').trim().slice(0, 500); if (txt) h.note = txt; else delete h.note; save(); }

  /* ---------------- fiyat ---------------- */
  function tick(s, p) {
    p = +p; if (AD.demoMode || !SYM.test(s || '') || !pos0(p)) return;
    const prev = last[s], now = Date.now(); last[s] = p;
    if (!started) return;
    if (wait.has(s) || syncing) { paintSoon(); return; }
    // uzun aradan sonra gelen fiyat (uyku, kapalı sekme): önce geçen süre mumlarla denetlenir
    if (liveAt && now - liveAt > 60000 && syms().length) { liveAt = now; catchUp(); return; }
    liveAt = now; st.last = now;
    const gap = prev == null;                                         // bu oturumun ilk fiyatı: arada sıçrama olabilir
    const fills = [], outs = [];
    for (const o of st.ord.slice()) {
      if (o.s !== s) continue;
      const hit = o.side > 0 ? (o.typ === 'lim' ? p <= o.p : p >= o.p) : (o.typ === 'lim' ? p >= o.p : p <= o.p);
      if (!hit) continue;
      // limit: emir fiyatından ya da daha iyisinden; stop: tetik fiyatından ya da daha kötüsünden (fiyat zaten geçmişse şimdiki fiyattan)
      const better = o.side > 0 ? Math.min(o.p, p) : Math.max(o.p, p), worse = o.side > 0 ? Math.max(o.p, p) : Math.min(o.p, p);
      fills.push(fillOrder(o, o.typ === 'lim' ? better : worse, now));
    }
    for (const q of st.pos.slice()) {
      if (q.s !== s) continue;
      const slHit = pos0(q.sl) && (q.side > 0 ? p <= q.sl : p >= q.sl);
      const tpHit = pos0(q.tp) && (q.side > 0 ? p >= q.tp : p <= q.tp);
      if (slHit) outs.push(closePos(q, gap ? p : q.sl, 'sl', now));
      else if (tpHit) outs.push(closePos(q, q.tp, 'tp', now));
    }
    const mc = marginCheck();
    fills.forEach(q => AD.toast(t('pt.filled', { n: LOT(q.u / q.cs), s: pair(q.s), p: PX(q.e) }), 4000));
    outs.forEach(told);
    if (fills.length || outs.length || mc) { save(); resub(); }
    else { changed(); paintSoon(); }
  }
  // varlık sıfıra inerse bütün işlemler kapanır
  function marginCheck() {
    if (!st.pos.length || st.pos.some(q => !pos0(last[q.s]) || wait.has(q.s))) return false;
    if (equity() > 0) return false;
    st.pos.slice().forEach(q => closePos(q, last[q.s], 'mc', Date.now()));
    AD.toast(t('pt.mc'), 6000);
    return true;
  }
  /* Site kapalıyken geçen süre: her sembolün mumları sırayla denetlenir (önce emirler, sonra stop / hedef; ikisi aynı mumdaysa stop) */
  const IVS = [['1m', 6e4], ['5m', 3e5], ['15m', 9e5], ['1h', 36e5], ['4h', 144e5], ['1d', 864e5]];
  async function catchUp() {
    if (syncing) return;
    const S = syms(), from = st.last, to = Date.now();
    if (AD.demoMode || !S.length || to - from < 60000) { wait.clear(); st.last = to; return; }
    syncing = true; S.forEach(s => wait.add(s)); render();
    const n0 = st.hist.length, f0 = st.pos.map(q => q.id).join();
    for (const s of S) {
      try {
        const iv = IVS.find(x => (to - from) / x[1] <= 990) || IVS[IVS.length - 1];
        const r = await AD.data.klines(s, iv[0], { startTime: from - iv[1], limit: 1000 });
        if (!r.demo) r.rows.filter(k => k.t + iv[1] > from && k.t <= to).forEach(k => stepCandle(s, k, iv[1]));
      } catch (e) { /* mumlar gelmedi: canlı fiyatla sürer */ }
      wait.delete(s);
    }
    syncing = false; st.last = to; liveAt = Date.now();
    const outs = st.hist.slice(n0);
    if (outs.length) AD.toast(t('pt.caught', { n: outs.length }), 6000);
    if (outs.length || f0 !== st.pos.map(q => q.id).join()) resub();
    save();
  }
  function stepCandle(s, k, ms) {
    const tEnd = k.t + ms - 1;
    for (const o of st.ord.slice()) {
      if (o.s !== s || o.t > tEnd) continue;
      const whole = k.t >= o.t;                                       // emir bu mumdan önce verilmiş: açılıştaki sıçrama sayılır
      let fx = null;
      if (o.side > 0) {
        if (o.typ === 'lim' && k.l <= o.p) fx = whole ? Math.min(o.p, k.o) : o.p;
        else if (o.typ === 'stp' && k.h >= o.p) fx = whole ? Math.max(o.p, k.o) : o.p;
      } else {
        if (o.typ === 'lim' && k.h >= o.p) fx = whole ? Math.max(o.p, k.o) : o.p;
        else if (o.typ === 'stp' && k.l <= o.p) fx = whole ? Math.min(o.p, k.o) : o.p;
      }
      if (fx != null) fillOrder(o, fx, Math.max(k.t, o.t));
    }
    for (const q of st.pos.slice()) {
      if (q.s !== s || q.t > tEnd) continue;
      const slHit = pos0(q.sl) && (q.side > 0 ? k.l <= q.sl : k.h >= q.sl);
      const tpHit = pos0(q.tp) && (q.side > 0 ? k.h >= q.tp : k.l <= q.tp);
      const at = Math.max(k.t, q.t);
      if (slHit) { const gapO = k.t >= q.t && (q.side > 0 ? k.o < q.sl : k.o > q.sl); closePos(q, gapO ? k.o : q.sl, 'sl', at); }
      else if (tpHit) closePos(q, q.tp, 'tp', at);
    }
    last[s] = k.c;
  }
  function resub() {
    if (!started || window.__ptNoFeed) return;                        // __ptNoFeed: tarayıcı testleri fiyatı kendisi verir
    const S = syms(), key = S.join(',');
    if (key === wsKey && (ws || pollT || retryT)) return;
    stopFeed(); wsKey = key;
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
    once();
  }
  async function once() { const S = syms(); if (!S.length) return; try { const r = await AD.data.tickers(S); r.rows.forEach(x => tick(x.s, x.price)); } catch (e) { /* sonra */ } }
  function poll() {
    clearTimeout(pollT);
    const go = async () => { if (!syms().length) { pollT = 0; return; } await once(); pollT = setTimeout(go, POLL_MS); };
    pollT = setTimeout(go, 30);
  }
  function stopFeed() {
    if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch (e) { /* kapalı */ } ws = null; }
    clearTimeout(pollT); clearTimeout(retryT); pollT = retryT = 0;
  }

  /* ---------------- grafik: işlem çizgileri ve işaretler ---------------- */
  function lines(s) {
    const out = [], c = COL(), px = last[s];
    const lvl = (id, price, ref, side, u, key, col) => ({ id, price, color: col, dash: true, drag: true,
      label: t(key) + ' · ' + USD(side * (price - ref) * u, true), live: v => t(key) + ' · ' + USD(side * (v - ref) * u, true) + ' · ' + PX(v) });
    for (const q of st.pos) {
      if (q.s !== s) continue;
      const v = upl(q, px);
      out.push({ id: 'pt:' + q.id + ':e', price: q.e, color: '#e6ecf7', w: 1.5, bg: 1,
        label: t(q.side > 0 ? 'pt.lnBuy' : 'pt.lnSell', { n: LOT(q.u / q.cs) }) + (fin(v) ? ' · ' + USD(v, true) : '') });
      if (pos0(q.sl)) out.push(lvl('pt:' + q.id + ':sl', q.sl, q.e, q.side, q.u, 'dt.sl', c.dn));
      if (pos0(q.tp)) out.push(lvl('pt:' + q.id + ':tp', q.tp, q.e, q.side, q.u, 'dt.tp', c.up));
    }
    for (const o of st.ord) {
      if (o.s !== s) continue;
      const key = o.typ === 'lim' ? (o.side > 0 ? 'pt.lnLimB' : 'pt.lnLimS') : (o.side > 0 ? 'pt.lnStpB' : 'pt.lnStpS');
      out.push({ id: 'pt:' + o.id + ':p', price: o.p, color: '#ffd166', dash: true, drag: true, bg: 1,
        label: t(key, { n: LOT(o.u / o.cs) }), live: v => t(key, { n: LOT(o.u / o.cs) }) + ' · ' + PX(v) });
      if (pos0(o.sl)) out.push(lvl('pt:' + o.id + ':sl', o.sl, o.p, o.side, o.u, 'dt.sl', c.dn));
      if (pos0(o.tp)) out.push(lvl('pt:' + o.id + ':tp', o.tp, o.p, o.side, o.u, 'dt.tp', c.up));
    }
    return out;
  }
  function markers(s) {
    const c = COL(), out = [];
    for (const q of st.pos) if (q.s === s) out.push({ t: q.t, price: q.e, type: q.side > 0 ? 'buy' : 'sell', color: q.side > 0 ? c.up : c.dn });
    const H = st.hist.filter(h => h.s === s).slice(-150);
    for (const h of H) {
      out.push({ t: h.t, price: h.e, type: h.side > 0 ? 'buy' : 'sell', color: h.side > 0 ? c.up : c.dn });
      out.push({ t: h.tx, price: h.x, type: 'exit', color: h.pl >= 0 ? c.up : c.dn });
    }
    return out;
  }

  /* ---------------- istatistik ---------------- */
  const rOf = h => (pos0(h.sl0) ? h.pl / (h.u * Math.abs(h.e - h.sl0)) : NaN);
  function stats() {
    const H = st.hist.slice().sort((a, b) => a.tx - b.tx), n = H.length;
    let gw = 0, gl = 0, w = 0, l = 0, best = -Infinity, worst = Infinity, fees = 0;
    const rs = [];
    for (const h of H) {
      if (h.pl > 0) { w++; gw += h.pl; } else if (h.pl < 0) { l++; gl -= h.pl; }
      best = Math.max(best, h.pl); worst = Math.min(worst, h.pl); fees += h.fee || 0;
      const r = rOf(h); if (fin(r)) rs.push(r);
    }
    let eq = st.start, peak = eq, mdd = 0, mddP = 0;
    const curve = [{ t: H.length ? H[0].t : Date.now(), v: eq }];
    for (const h of H) { eq += h.pl; curve.push({ t: h.tx, v: eq }); if (eq > peak) peak = eq; const dd = peak - eq; if (dd > mdd) { mdd = dd; mddP = peak > 0 ? dd / peak : 0; } }
    let streak = 0;
    for (let i = H.length - 1; i >= 0; i--) {
      const s = H[i].pl > 0 ? 1 : H[i].pl < 0 ? -1 : 0;
      if (!s) break;
      if (!streak) streak = s; else if (Math.sign(streak) === s) streak += s; else break;
    }
    return { n, w, l, wr: n ? w / n : NaN, net: gw - gl, gw, gl, pf: gl > 0 ? gw / gl : gw > 0 ? Infinity : NaN,
      aw: w ? gw / w : NaN, al: l ? -gl / l : NaN, ar: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : NaN,
      best: n ? best : NaN, worst: n ? worst : NaN, mdd, mddP, curve, streak, fees };
  }
  const dayKey = ts => { const d = new Date(ts); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  function days() {
    const m = new Map();
    for (const h of st.hist) { const k = dayKey(h.tx); const r = m.get(k) || { k, ts: h.tx, n: 0, w: 0, pl: 0 }; r.n++; if (h.pl > 0) r.w++; r.pl += h.pl; m.set(k, r); }
    return Array.from(m.values()).sort((a, b) => b.k - a.k);
  }
  function csv() {
    const head = t('pt.csvHead').split('|');
    const q = v => { const s = String(v == null ? '' : v); return /[",;\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const iso = ts => new Date(ts).toISOString().replace('T', ' ').slice(0, 19);
    const rows = st.hist.slice().sort((a, b) => a.tx - b.tx).map(h => [pair(h.s), t(h.side > 0 ? 'pt.buy' : 'pt.sell'), +(h.u / h.cs).toFixed(8), +h.u.toFixed(8), h.e, h.x,
      h.sl0 != null ? h.sl0 : '', h.tp0 != null ? h.tp0 : '', iso(h.t), iso(h.tx), h.pl.toFixed(2), (h.fee || 0).toFixed(2), fin(rOf(h)) ? rOf(h).toFixed(2) : '', whyTxt(h.why), h.note || '']);
    const text = '\ufeff' + [head].concat(rows).map(r => r.map(q).join(',')).join('\r\n');
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'altin-dusunce-demo-hesap.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------------- pencere ---------------- */
  let dlg = null, tab = 'trade', histN = 40, editId = null, noteId = null;
  const tk = Object.assign({ side: 1, typ: 'mkt', q: '', r: '', last: 'q' }, (() => { const v = AD.store.get(TK_KEY, null); return v && typeof v === 'object' ? { q: v.q || '', r: v.r || '', last: v.last === 'r' ? 'r' : 'q' } : {}; })());
  const wide = () => !!(window.matchMedia && matchMedia('(min-width: 1000px)').matches);
  const curSym = () => (symFn ? symFn() : 'BTCUSDT');
  const csOf = s => { const m = AD.store.get('ad.pos.cs', {}) || {}, u = unitOf(s); return m[u] > 0 ? m[u] : 1; };
  const curPx = s => { const v = s === curSym() && pxFn ? pxFn() : null; return pos0(v) ? v : last[s]; };
  const timeTxt = ts => AD.fixDate(new Date(ts).toLocaleString(AD.fmtLocale || AD.locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
  function durTxt(ms) {
    const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60), d = Math.floor(h / 24);
    if (d) return t('pt.dD', { n: d }) + (h % 24 ? ' ' + t('pt.dH', { n: h % 24 }) : '');
    if (h) return t('pt.dH', { n: h }) + (m % 60 ? ' ' + t('pt.dM', { n: m % 60 }) : '');
    return t('pt.dM', { n: m });
  }
  function sheet() {
    if (dlg) return dlg;
    dlg = document.createElement('dialog');
    dlg.className = 'sheet pt-sheet'; dlg.id = 'pt-sheet'; dlg.setAttribute('aria-labelledby', 'pt-title');
    const tb = (k, key) => '<button type="button" role="tab" data-tab="' + k + '" aria-selected="false">' + esc(t(key)) + (k === 'open' ? ' <b class="pt-n"></b>' : '') + '</button>';
    dlg.innerHTML = '<div class="sheet-in"><div class="sheet-head"><h3 id="pt-title">' + icon('wallet') + '<span>' + esc(t('pt.title')) + '</span></h3><button type="button" class="sheet-close" aria-label="' + esc(t('c.close')) + '">×</button></div>' +
      '<div class="pt-sum" aria-live="polite"></div>' +
      '<div class="pt-tabs" role="tablist">' + tb('trade', 'pt.tTrade') + tb('open', 'pt.tOpen') + tb('hist', 'pt.tHist') + tb('stats', 'pt.tStats') + '</div>' +
      '<div class="pt-body" role="tabpanel"></div>' +
      '<p class="small dim pt-foot">' + esc(t('pt.foot')) + '</p></div>';
    document.body.appendChild(dlg);
    dlg.querySelector('.sheet-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('keydown', e => { if (e.key === 'Escape' && dlg.classList.contains('dock')) { e.preventDefault(); dlg.close(); } });   // yandaki pencere de Esc ile kapanır
    dlg.addEventListener('click', onClick);
    dlg.addEventListener('input', onInput);
    dlg.addEventListener('close', () => { editId = null; noteId = null; document.body.classList.remove('pt-on'); });
    return dlg;
  }
  function open(which, focusId) {
    const d = sheet();
    if (which) tab = which;
    if (!d.open) {
      const w = wide(), row = document.querySelector('.term-row'), inRow = w && !!row && !document.body.classList.contains('mc-on');
      const host = inRow ? row : document.body; if (d.parentElement !== host) host.appendChild(d);
      d.classList.toggle('dock', w); d.classList.toggle('in-row', inRow);
      if (w) { d.show(); document.body.classList.add('pt-on'); } else if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
      d.querySelector('.pt-sum')._h = null;   // genişlik değişmiş olabilir: özet kutuları yeniden ölçülsün
    }
    render();
    if (focusId) setTimeout(() => { const el = d.querySelector('[data-id="' + focusId + '"]'); if (el) el.scrollIntoView({ block: 'nearest' }); }, 30);
  }
  function render() {
    if (!dlg || !dlg.open) return;
    dlg.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    const n = st.pos.length + st.ord.length, nb = dlg.querySelector('.pt-n'); if (nb) nb.textContent = n ? String(n) : '';
    const body = dlg.querySelector('.pt-body');
    body.innerHTML = tab === 'trade' ? tradeHtml() : tab === 'open' ? openHtml() : tab === 'hist' ? histHtml() : statsHtml();
    if (tab === 'trade') tkCalc();
    if (tab === 'stats') drawCurve();
    paint();
  }
  const paintSoon = () => { if (!paintT) paintT = setTimeout(() => { paintT = 0; paint(); }, 400); };
  // canlı değerler: özet, açık işlemlerin kârı / zararı, işlem penceresindeki fiyat (yazılan kutular yerinde kalır)
  function paint() {
    if (!dlg || !dlg.open) return;
    const eq = equity(), op = openPl();
    const sumH = '<div><span>' + esc(t('pt.bal')) + '</span><b class="num">' + esc(USD(st.bal)) + '</b></div>' +
      '<div><span>' + esc(t('pt.eq')) + '</span><b class="num">' + esc(USD(eq)) + '</b></div>' +
      '<div><span>' + esc(t('pt.open')) + '</span><b class="num ' + cls(op) + '">' + esc(st.pos.length ? USD(op, true) : '—') + '</b></div>' +
      '<div><span>' + esc(t('pt.ret')) + '</span><b class="num ' + cls(eq - st.start) + '">' + esc(F.pct(eq / st.start - 1, 2)) + '</b></div>' +
      (wait.size ? '<p class="small dim pt-sync">' + esc(t('pt.sync')) + '</p>' : '') + (AD.demoMode ? '<p class="small dim pt-sync">' + esc(t('pt.noLive')) + '</p>' : '');
    const sm = dlg.querySelector('.pt-sum');
    if (sm._h !== sumH) {
      sm._h = sumH; sm.innerHTML = sumH;
      // dört kutu yan yana sığmıyorsa (uzun dil, büyük sayı) ikişerli diz: önce dörtlü dener, taşarsa ikiye geçer
      sm.classList.remove('tight');
      if ([...sm.querySelectorAll('b, span')].some(el => el.scrollWidth > el.clientWidth + 1)) sm.classList.add('tight');
    }
    dlg.querySelectorAll('[data-live]').forEach(el => {
      const q = st.pos.find(x => x.id === el.dataset.live); if (!q) return;
      const px = last[q.s], v = upl(q, px);
      const pl = el.querySelector('.pt-pl'); if (pl) { pl.textContent = fin(v) ? USD(v, true) : '—'; pl.className = 'num pt-pl ' + cls(v); }
      const nw = el.querySelector('.pt-now'); if (nw) nw.textContent = pos0(px) ? PX(px) : '—';
    });
    const tp = dlg.querySelector('.pt-tkpx'); if (tp) { const px = curPx(curSym()); tp.textContent = pos0(px) ? PX(px) : '—'; if (tk.typ === 'mkt') tkCalc(true); }
  }

  /* --- İşlem sekmesi: grafikteki sembolde al / sat --- */
  function tradeHtml() {
    const s = curSym(), u = unitOf(s), cs = csOf(s);
    const seg = (k, v, txt, c) => '<button type="button" data-tk="' + k + '" data-v="' + v + '" aria-pressed="' + (String(tk[k]) === String(v)) + '"' + (c ? ' class="' + c + '"' : '') + '>' + txt + '</button>';
    const inp = (k, key, ph) => '<label class="pos-l"><span>' + esc(t(key)) + '</span><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-tkv="' + k + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + ' value="' + esc(tk[k] || '') + '"></label>';
    return '<div class="pt-tk"><div class="pt-tkh"><b>' + esc(pair(s)) + '</b><span class="num pt-tkpx">—</span></div>' +
      '<div class="pt-seg pt-sidebtn">' + seg('side', 1, '▲ ' + esc(t('pt.buy')), 'buy') + seg('side', -1, '▼ ' + esc(t('pt.sell')), 'sell') + '</div>' +
      '<div class="pt-seg">' + seg('typ', 'mkt', esc(t('pt.mkt'))) + seg('typ', 'lim', esc(t('pt.lim'))) + seg('typ', 'stp', esc(t('pt.stp'))) + '</div>' +
      '<div class="pt-tkp"' + (tk.typ === 'mkt' ? ' hidden' : '') + '>' + inp('p', 'pt.ordPx') + '</div>' +
      '<div class="pt-two">' + inp('sl', 'dt.sl', t('pt.opt')) + inp('tp', 'dt.tp', t('pt.opt')) + '</div>' +
      '<div class="pt-two">' + inp('q', 'pos.lot') + inp('r', 'pt.riskUsd') + '</div>' +
      '<p class="small dim pt-cs">' + esc(t('pos.csIs', { n: F.num(cs, cs % 1 ? 2 : 0), u })) + '</p>' +
      '<div class="pt-calc small"></div><p class="pt-err small" role="alert" hidden></p>' +
      '<button type="button" class="btn pt-go" data-act="go"></button>' +
      '<p class="small dim pt-tip">' + esc(t('pt.tip')) + '</p></div>';
  }
  function tkRead() {
    const s = curSym(), cs = csOf(s), px = curPx(s);
    const g = k => { const el = dlg && dlg.querySelector('[data-tkv="' + k + '"]'); return el ? num(el.value) : NaN; };
    const e = tk.typ === 'mkt' ? px : g('p'), sl = g('sl'), tp = g('tp');
    let q = g('q'), r = g('r'), err = '';
    const dist = pos0(sl) && pos0(e) ? Math.abs(e - sl) : NaN;
    if (tk.last === 'r' && pos0(r) && pos0(dist)) q = r / dist / cs;
    const u = pos0(q) ? q * cs : NaN;
    if (!pos0(e)) err = tk.typ === 'mkt' ? t('pt.errPx') : t('pt.errOrdPx');
    else err = sides(tk.side, e, pos0(sl) ? sl : null, pos0(tp) ? tp : null, tk.typ === 'mkt');
    if (!err && tk.last === 'r' && pos0(r) && !pos0(sl)) err = t('pt.errRiskSl');
    return { s, cs, px, e, sl: pos0(sl) ? sl : null, tp: pos0(tp) ? tp : null, q, u, r, err };
  }
  // lot ile risk birbirinden hesaplanır (son yazılan esas alınır)
  function tkCalc(live) {
    if (!dlg) return;
    const v = tkRead(), box = dlg.querySelector('.pt-calc'), errEl = dlg.querySelector('.pt-err'), go = dlg.querySelector('.pt-go');
    if (!box) return;
    const qEl = dlg.querySelector('[data-tkv="q"]'), rEl = dlg.querySelector('[data-tkv="r"]');
    if (tk.last === 'r' && qEl && document.activeElement !== qEl) qEl.value = pos0(v.q) ? LOT(v.q) : '';
    if (tk.last === 'q' && rEl && document.activeElement !== rEl && pos0(v.u) && v.sl && pos0(v.e)) rEl.value = F.num(v.u * Math.abs(v.e - v.sl), 2);
    const parts = [];
    if (pos0(v.u) && pos0(v.e)) {
      parts.push(esc(t('pos.value')) + ': <b class="num">' + esc(USD(v.u * v.e)) + '</b>');
      if (v.sl) parts.push(esc(t('pos.loss')) + ': <b class="num down">' + esc(USD(-v.u * Math.abs(v.e - v.sl), true)) + '</b>');
      if (v.tp) parts.push(esc(t('pos.gain')) + ': <b class="num up">' + esc(USD(v.u * Math.abs(v.tp - v.e), true)) + '</b>');
      if (v.sl && v.tp) parts.push(esc(t('dt.rr')) + ': <b class="num">' + esc(F.num(Math.abs(v.tp - v.e) / Math.abs(v.e - v.sl), 2)) + '</b>');
    }
    const ch = parts.join(' · '); if (box._h !== ch) { box._h = ch; box.innerHTML = ch; }
    if (!live) { errEl.textContent = v.err && (pos0(v.q) || tk.typ !== 'mkt') ? v.err : ''; errEl.hidden = !errEl.textContent; }
    go.className = 'btn pt-go ' + (tk.side > 0 ? 'btn-up' : 'btn-down');
    go.textContent = t(tk.side > 0 ? (tk.typ === 'mkt' ? 'pt.buyN' : 'pt.ordBuyN') : (tk.typ === 'mkt' ? 'pt.sellN' : 'pt.ordSellN'), { n: pos0(v.q) ? LOT(v.q) : '—' });
    go.disabled = !!v.err || !pos0(v.u);
  }
  function tkGo() {
    const v = tkRead();
    const errEl = dlg.querySelector('.pt-err');
    if (v.err || !pos0(v.u)) { errEl.textContent = v.err || t('pt.errSize'); errEl.hidden = false; return; }
    const typ = tk.typ === 'mkt' ? null : tk.typ;
    const r = typ ? pending(v.s, tk.side, typ, v.e, v.u, v.cs, v.sl, v.tp) : market(v.s, tk.side, v.u, v.cs, v.sl, v.tp, v.px);
    if (r.err) { errEl.textContent = r.err; errEl.hidden = false; return; }
    AD.store.set(TK_KEY, { q: tk.q, r: tk.r, last: tk.last });
    tab = 'open'; render();
  }

  /* --- Açık sekmesi: açık işlemler ve bekleyen emirler --- */
  function openHtml() {
    const s0 = curSym(), sorter = (a, b) => (a.s === s0 ? 0 : 1) - (b.s === s0 ? 0 : 1) || b.t - a.t;
    const P = st.pos.slice().sort(sorter), O = st.ord.slice().sort(sorter);
    const sd = side => '<span class="pt-sd ' + (side > 0 ? 'up' : 'down') + '">' + (side > 0 ? '▲ ' : '▼ ') + esc(t(side > 0 ? 'pt.buy' : 'pt.sell')) + '</span>';
    const edit = (x, isO) => editId === x.id ? '<div class="pt-ed">' + (isO ? '<label class="pos-l"><span>' + esc(t('pt.ordPx')) + '</span><input type="text" inputmode="decimal" data-ed="p" value="' + esc(PX(x.p)) + '"></label>' : '') +
      '<label class="pos-l"><span>' + esc(t('dt.sl')) + '</span><input type="text" inputmode="decimal" data-ed="sl" value="' + esc(pos0(x.sl) ? PX(x.sl) : '') + '" placeholder="' + esc(t('pt.opt')) + '"></label>' +
      '<label class="pos-l"><span>' + esc(t('dt.tp')) + '</span><input type="text" inputmode="decimal" data-ed="tp" value="' + esc(pos0(x.tp) ? PX(x.tp) : '') + '" placeholder="' + esc(t('pt.opt')) + '"></label>' +
      '<div class="pt-eda"><button type="button" class="btn btn-sm btn-glass" data-act="edNo">' + esc(t('pay.cancel')) + '</button><button type="button" class="btn btn-sm" data-act="edOk" data-id="' + esc(x.id) + '">' + esc(t('tp.save')) + '</button></div>' +
      '<p class="pt-err small" role="alert" hidden></p></div>' : '';
    const lv = (x, ref) => [pos0(x.sl) ? esc(t('dt.sl')) + ' ' + esc(PX(x.sl)) + ' <span class="down">(' + esc(USD(x.side * (x.sl - ref) * x.u, true)) + ')</span>' : '',
      pos0(x.tp) ? esc(t('dt.tp')) + ' ' + esc(PX(x.tp)) + ' <span class="up">(' + esc(USD(x.side * (x.tp - ref) * x.u, true)) + ')</span>' : ''].filter(Boolean).join(' · ');
    let h = '<h4 class="pt-h">' + esc(t('pt.posH')) + ' <span class="dim">' + P.length + '</span>' + (P.length > 1 ? '<button type="button" class="btn btn-xs btn-glass" data-act="closeAll">' + esc(t('pt.closeAll')) + '</button>' : '') + '</h4>';
    h += P.length ? '<div class="pt-list">' + P.map(q => '<div class="pt-it" data-id="' + esc(q.id) + '" data-live="' + esc(q.id) + '">' +
      '<div class="pt-ith">' + sd(q.side) + '<button type="button" class="pt-sym" data-act="go2" data-s="' + esc(q.s) + '">' + esc(pair(q.s)) + '</button><span class="num small">' + esc(LOT(q.u / q.cs)) + ' ' + esc(t('pos.lotU')) + '</span><b class="num pt-pl">—</b></div>' +
      '<div class="small dim pt-itd">' + esc(t('pos.entry')) + ' <span class="num">' + esc(PX(q.e)) + '</span> · ' + esc(t('pt.now')) + ' <span class="num pt-now">—</span>' + (lv(q, q.e) ? ' · ' + lv(q, q.e) : '') + ' · ' + esc(timeTxt(q.t)) + '</div>' +
      '<div class="pt-ita"><button type="button" class="btn btn-xs btn-glass" data-act="ed" data-id="' + esc(q.id) + '">' + esc(t('pt.edit')) + '</button>' +
      '<button type="button" class="btn btn-xs btn-dark pt-x" data-act="close" data-id="' + esc(q.id) + '">' + esc(t('pt.close')) + '</button></div>' + edit(q, false) + '</div>').join('') + '</div>'
      : '<p class="small dim">' + esc(t('pt.noPos')) + '</p>';
    h += '<h4 class="pt-h">' + esc(t('pt.ordH')) + ' <span class="dim">' + O.length + '</span></h4>';
    h += O.length ? '<div class="pt-list">' + O.map(o => '<div class="pt-it" data-id="' + esc(o.id) + '">' +
      '<div class="pt-ith">' + sd(o.side) + '<button type="button" class="pt-sym" data-act="go2" data-s="' + esc(o.s) + '">' + esc(pair(o.s)) + '</button><span class="num small">' + esc(LOT(o.u / o.cs)) + ' ' + esc(t('pos.lotU')) + '</span><span class="pt-typ">' + esc(t(o.typ === 'lim' ? 'pt.lim' : 'pt.stp')) + ' <span class="num">' + esc(PX(o.p)) + '</span></span></div>' +
      (lv(o, o.p) ? '<div class="small dim pt-itd">' + lv(o, o.p) + ' · ' + esc(timeTxt(o.t)) + '</div>' : '<div class="small dim pt-itd">' + esc(timeTxt(o.t)) + '</div>') +
      '<div class="pt-ita"><button type="button" class="btn btn-xs btn-glass" data-act="ed" data-id="' + esc(o.id) + '">' + esc(t('pt.edit')) + '</button>' +
      '<button type="button" class="btn btn-xs btn-dark pt-x" data-act="cancel" data-id="' + esc(o.id) + '">' + esc(t('pt.cancel')) + '</button></div>' + edit(o, true) + '</div>').join('') + '</div>'
      : '<p class="small dim">' + esc(t('pt.noOrd')) + '</p>';
    return h + '<p class="small dim pt-tip">' + esc(t('pt.dragTip')) + '</p>';
  }

  /* --- Geçmiş sekmesi: işlem günlüğü (not eklenir) --- */
  function histHtml() {
    const H = st.hist.slice().sort((a, b) => b.tx - a.tx), show = H.slice(0, histN);
    let h = '<div class="pt-hh"><span class="small dim">' + esc(t('lab.nTrades', { n: H.length })) + '</span>' + (H.length ? '<button type="button" class="btn btn-xs btn-glass" data-act="csv">' + esc(t('pt.csv')) + '</button>' : '') + '</div>';
    if (!H.length) return h + '<p class="small dim">' + esc(t('pt.noHist')) + '</p>';
    h += '<div class="pt-list">' + show.map(x => {
      const r = rOf(x);
      const note = noteId === x.id
        ? '<div class="pt-noted"><label class="sr" for="pt-n-' + esc(x.id) + '">' + esc(t('pt.note')) + '</label><textarea id="pt-n-' + esc(x.id) + '" class="tx-in" rows="3" maxlength="500" data-note="' + esc(x.id) + '" placeholder="' + esc(t('pt.notePh')) + '">' + esc(x.note || '') + '</textarea>' +
          '<div class="pt-eda"><button type="button" class="btn btn-sm btn-glass" data-act="noteNo">' + esc(t('pay.cancel')) + '</button><button type="button" class="btn btn-sm" data-act="noteOk" data-id="' + esc(x.id) + '">' + esc(t('tp.save')) + '</button></div></div>'
        : x.note ? '<p class="pt-note">' + esc(x.note) + ' <button type="button" class="pt-lnk" data-act="note" data-id="' + esc(x.id) + '">' + esc(t('pt.noteEdit')) + '</button></p>'
          : '<button type="button" class="pt-lnk" data-act="note" data-id="' + esc(x.id) + '">+ ' + esc(t('pt.noteAdd')) + '</button>';
      return '<div class="pt-it" data-id="' + esc(x.id) + '"><div class="pt-ith"><span class="pt-sd ' + (x.side > 0 ? 'up' : 'down') + '">' + (x.side > 0 ? '▲ ' : '▼ ') + esc(t(x.side > 0 ? 'pt.buy' : 'pt.sell')) + '</span>' +
        '<button type="button" class="pt-sym" data-act="go2" data-s="' + esc(x.s) + '">' + esc(pair(x.s)) + '</button><span class="num small">' + esc(LOT(x.u / x.cs)) + ' ' + esc(t('pos.lotU')) + '</span>' +
        '<b class="num ' + cls(x.pl) + '">' + esc(USD(x.pl, true)) + '</b><span class="pt-why ' + esc(x.why) + '">' + esc(whyTxt(x.why)) + '</span></div>' +
        '<div class="small dim pt-itd"><span class="num">' + esc(PX(x.e)) + ' → ' + esc(PX(x.x)) + '</span>' + (fin(r) ? ' · <span class="num">' + esc(F.num(r, 2)) + 'R</span>' : '') +
        ' · ' + esc(timeTxt(x.t)) + ' → ' + esc(timeTxt(x.tx)) + ' (' + esc(durTxt(x.tx - x.t)) + ')</div>' + note + '</div>';
    }).join('') + '</div>';
    if (H.length > show.length) h += '<button type="button" class="btn btn-sm btn-glass pt-more" data-act="more">' + esc(t('pt.more')) + '</button>';
    return h;
  }

  /* --- İstatistik sekmesi --- */
  function statsHtml() {
    const S = stats(), D = days();
    const card = (key, val, c, sub) => '<div class="pt-card"><span>' + esc(t(key)) + '</span><b class="num ' + (c || '') + '">' + val + '</b>' + (sub ? '<small class="dim">' + sub + '</small>' : '') + '</div>';
    let h = '';
    if (!S.n) h += '<p class="small dim">' + esc(t('pt.noHist')) + '</p>';
    else {
      h += '<div class="pt-cards">' +
        card('pt.sN', esc(F.int(S.n)), '', esc(t('pt.sWL', { w: F.int(S.w), l: F.int(S.l) }))) +
        card('pt.sWr', esc(F.pct(S.wr, 1, false)), S.wr >= 0.5 ? 'up' : 'down') +
        card('pt.sNet', esc(USD(S.net, true)), cls(S.net)) +
        card('pt.sPf', esc(S.pf === Infinity ? '∞' : fin(S.pf) ? F.num(S.pf, 2) : '—')) +
        card('pt.sAw', esc(USD(S.aw, true)), 'up') +
        card('pt.sAl', esc(USD(S.al, true)), 'down') +
        card('pt.sAr', esc(fin(S.ar) ? F.num(S.ar, 2) + 'R' : '—'), cls(S.ar)) +
        card('pt.sBest', esc(USD(S.best, true)), cls(S.best), esc(t('pt.sWorst')) + ' ' + esc(USD(S.worst, true))) +
        card('pt.sDd', esc(USD(-S.mdd, true)), S.mdd ? 'down' : '', esc(F.pct(-S.mddP, 1))) +
        card('pt.sStreak', esc(S.streak ? F.int(Math.abs(S.streak)) : '—'), S.streak > 0 ? 'up' : S.streak < 0 ? 'down' : '', S.streak ? esc(t(S.streak > 0 ? 'pt.sWin' : 'pt.sLoss')) : '') +
        '</div>' + (S.fees ? '<p class="small dim">' + esc(t('pt.sFees', { v: USD(S.fees) })) + '</p>' : '') +
        '<h4 class="pt-h">' + esc(t('pt.curve')) + '</h4><div class="pt-cvw"><canvas class="pt-curve" aria-label="' + esc(t('pt.curve')) + '"></canvas></div>' +
        '<h4 class="pt-h">' + esc(t('pt.days')) + '</h4><div class="pt-days"><table><thead><tr><th>' + esc(t('pt.dDay')) + '</th><th>' + esc(t('pt.dN')) + '</th><th>' + esc(t('pt.sWr')) + '</th><th>' + esc(t('pt.dPl')) + '</th></tr></thead><tbody>' +
        D.slice(0, 60).map(r => '<tr><td>' + esc(F.date(r.ts)) + '</td><td class="num">' + r.n + '</td><td class="num">' + esc(F.pct(r.w / r.n, 0, false)) + '</td><td class="num ' + cls(r.pl) + '">' + esc(USD(r.pl, true)) + '</td></tr>').join('') +
        '</tbody></table></div>';
    }
    h += '<h4 class="pt-h">' + esc(t('pt.setH')) + '</h4><div class="pt-set">' +
      '<label class="pos-l"><span>' + esc(t('pt.fee')) + '</span><input type="text" inputmode="decimal" data-set="fee" value="' + esc(F.num(st.fee, st.fee ? 3 : 0)) + '"></label>' +
      '<button type="button" class="btn btn-sm btn-glass" data-act="fee">' + esc(t('tp.save')) + '</button></div>' +
      '<div class="pt-set"><label class="pos-l"><span>' + esc(t('pt.start')) + '</span><input type="text" inputmode="decimal" data-set="start" value="' + esc(F.num(st.start, 0)) + '"></label>' +
      '<button type="button" class="btn btn-sm btn-dark" data-act="reset">' + esc(t('pt.reset')) + '</button></div>';
    return h;
  }
  function drawCurve() {
    const cv = dlg && dlg.querySelector('.pt-curve'); if (!cv) return;
    const pts = stats().curve; if (pts.length < 2) { cv.parentElement.hidden = true; return; }
    const W = cv.parentElement.clientWidth || 320, H = 120, dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    let lo = Infinity, hi = -Infinity; pts.forEach(p => { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); });
    lo = Math.min(lo, st.start); hi = Math.max(hi, st.start); if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
    const x = i => 4 + (W - 8) * i / (pts.length - 1), y = v => 8 + (H - 16) * (1 - (v - lo) / (hi - lo));
    const col = COL(), up = pts[pts.length - 1].v >= st.start, lc = up ? col.up : col.dn;
    c.strokeStyle = 'rgba(170,190,235,0.25)'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(0, y(st.start)); c.lineTo(W, y(st.start)); c.stroke(); c.setLineDash([]);
    c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(x(i), y(p.v)) : c.moveTo(x(i), y(p.v))));
    c.strokeStyle = lc; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke();
    c.lineTo(x(pts.length - 1), H); c.lineTo(x(0), H); c.closePath();
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, lc + '55'); g.addColorStop(1, lc + '00'); c.fillStyle = g; c.fill();
  }

  /* --- olaylar --- */
  function onClick(e) {
    if (e.target === dlg && !dlg.classList.contains('dock')) { dlg.close(); return; }
    const tb = e.target.closest('[data-tab]'); if (tb) { tab = tb.dataset.tab; editId = null; noteId = null; render(); return; }
    const sg = e.target.closest('[data-tk]');
    if (sg) { const k = sg.dataset.tk; tk[k] = k === 'side' ? +sg.dataset.v : sg.dataset.v; render(); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, id = b.dataset.id;
    if (a === 'go') tkGo();
    else if (a === 'close') { if (close(id)) render(); }
    else if (a === 'closeAll') { if (confirm(t('pt.closeAllQ'))) closeAll(); }
    else if (a === 'cancel') cancel(id);
    else if (a === 'ed') { editId = editId === id ? null : id; render(); }
    else if (a === 'edNo') { editId = null; render(); }
    else if (a === 'edOk') edSave(id, b);
    else if (a === 'go2') { if (onPick) onPick(b.dataset.s); if (!dlg.classList.contains('dock')) dlg.close(); }
    else if (a === 'note') { noteId = id; render(); setTimeout(() => { const ta = dlg.querySelector('[data-note]'); if (ta) ta.focus(); }, 30); }
    else if (a === 'noteNo') { noteId = null; render(); }
    else if (a === 'noteOk') { const ta = dlg.querySelector('[data-note="' + id + '"]'); noteId = null; setNote(id, ta ? ta.value : ''); }
    else if (a === 'more') { histN += 60; render(); }
    else if (a === 'csv') csv();
    else if (a === 'fee') { const v = num(dlg.querySelector('[data-set="fee"]').value); if (setFee(fin(v) ? v : -1)) AD.toast(t('pt.feeOk')); else AD.toast(t('pt.errFee')); }
    else if (a === 'reset') {
      const v = num(dlg.querySelector('[data-set="start"]').value);
      if (!pos0(v)) { AD.toast(t('pt.errStart')); return; }
      if (confirm(t('pt.resetQ', { v: USD(v) }))) { reset(v); tab = 'trade'; render(); AD.toast(t('pt.resetOk')); }
    }
  }
  function edSave(id, btn) {
    const box = btn.closest('.pt-ed'), g = k => { const el = box.querySelector('[data-ed="' + k + '"]'); if (!el) return undefined; const s = el.value.trim(); return s ? num(s) : null; };
    const errEl = box.querySelector('.pt-err');
    const o = st.ord.find(x => x.id === id), steps = o ? [['p', g('p')], ['sl', g('sl')], ['tp', g('tp')]] : [['sl', g('sl')], ['tp', g('tp')]];
    // önce değişen alanlar sırayla denenir; hata olursa hiçbiri kalmaz
    const before = JSON.stringify(st);
    for (const [k, v] of steps) {
      if (v === undefined) continue;
      if (v !== null && !pos0(v)) { st = JSON.parse(before); errEl.textContent = t('pt.errBad'); errEl.hidden = false; return; }
      const cur = o ? o[k] : (st.pos.find(x => x.id === id) || {})[k];
      if ((cur == null && v === null) || cur === v) continue;
      const r = setLevel(id, k, v);
      if (r.err) { st = JSON.parse(before); AD.store.set(KEY, st); errEl.textContent = r.err; errEl.hidden = false; changed(); return; }
    }
    editId = null; render(); changed();
  }
  function onInput(e) {
    const el = e.target;
    if (el.dataset.tkv) {
      const k = el.dataset.tkv;
      tk[k] = el.value;
      if (k === 'q' || k === 'r') tk.last = k;
      tkCalc();
    }
  }

  AD.paper = {
    init(o) {
      o = o || {};
      onChange = o.onChange || null; symFn = o.sym || null; pxFn = o.px || null; onPick = o.onPick || null;
      if (started) return;
      started = true;
      syms().forEach(s => wait.add(s));
      resub(); catchUp().then(() => { resub(); changed(); });
      setInterval(() => { if (syms().length && !syncing && !wait.size && liveAt) { st.last = Math.max(st.last, liveAt); AD.store.set(KEY, st); } }, 15000);
      let hidAt = 0;
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) { hidAt = Date.now(); if (syms().length && !syncing) { st.last = Math.max(st.last, liveAt || st.last); AD.store.set(KEY, st); } }
        else if (hidAt && Date.now() - hidAt > 30000) { liveAt = 0; catchUp(); }
      });
      if (window.matchMedia) { const mq = matchMedia('(min-width: 1000px)'), re = () => { if (dlg && dlg.open) { dlg.close(); open(); } }; if (mq.addEventListener) mq.addEventListener('change', re); else if (mq.addListener) mq.addListener(re); }
      window.addEventListener('pagehide', () => { if (syms().length && !syncing && liveAt) { st.last = Math.max(st.last, liveAt); AD.store.set(KEY, st); } });
      changed();
    },
    open, tick, fromPos, drag, close, cancel, reset, lines, markers, stats, setLevel, refresh: () => render(),
    redock() { if (dlg && dlg.open) { dlg.close(); open(); } },
    equity, isOpen: () => !!(dlg && dlg.open),
    state: () => JSON.parse(JSON.stringify(st)),
    count: () => st.pos.length + st.ord.length
  };
})();
