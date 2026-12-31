/* Altın Düşünce — Grafik sayfası: canlı mum grafiği, zaman dilimleri, grafik türleri, göstergeler, çizimler.
   Veri: Binance spot (REST + canlı akış). Ayarlar ve çizimler yalnızca bu cihazda saklanır. */
(function () {
  'use strict';
  const AD = window.AD, F = AD.fmt, $ = AD.$, t = AD.t;
  const KEY = 'ad.term', DKEY = 'ad.term.draw.';
  const IVS = [['1m', 'gr.iv1'], ['5m', 'gr.iv5'], ['15m', 'mk.iv15'], ['1h', 'mk.iv1h'], ['4h', 'mk.iv4h'], ['1d', 'mk.iv1d'], ['1w', 'gr.iv1w']];
  const TYPES = [['candle', 'ch.tCandle'], ['heikin', 'ch.tHeikin'], ['bars', 'ch.tBars'], ['line', 'ch.tLine'], ['area', 'ch.tArea']];
  const EXTRA = ['TON', 'SHIB', 'BCH', 'NEAR', 'UNI', 'ATOM', 'XLM', 'ETC', 'FIL', 'APT', 'ARB', 'OP', 'SUI', 'PEPE', 'INJ', 'AAVE'].map(b => b + 'USDT');
  const LIST = AD.assets.map(a => a.s).concat(EXTRA);
  const PAGE = 1000, MAX_BARS = 6000, POLL_MS = 5000;
  const PAD = { s: 2, m: 6, l: 12 };                                // ayarlar: son mumdan sonra boşluk
  const WS_BASES = ['wss://data-stream.binance.vision/ws/', 'wss://stream.binance.com:9443/ws/'];
  const validIv = v => IVS.some(x => x[0] === v);
  const validSym = s => /^[A-Z0-9]{2,15}USDT$/.test(s || '');

  let st = Object.assign({ sym: 'BTCUSDT', iv: '1h', type: 'candle' }, AD.store.get(KEY, {}));
  // adres çubuğundan: grafik.html#ETHUSDT ya da #ETHUSDT-15m
  (function () {
    const m = /^#([A-Za-z0-9]{2,20}?)(?:-(\w+))?$/.exec(location.hash || '');
    if (!m) return;
    const s = m[1].toUpperCase();
    if (validSym(s)) st.sym = s;
    if (m[2] && validIv(m[2].toLowerCase())) st.iv = m[2].toLowerCase();
  })();
  if (!validSym(st.sym)) st.sym = 'BTCUSDT';
  if (!validIv(st.iv)) st.iv = '1h';

  let chart = null, tools = null, ws = null, wsBase = 0, wsFails = 0, wsTimer = 0, pollT = 0, cdT = 0, tickT = 0;
  let req = 0, loadingMore = false, noMore = false, mode = 'conn', lastTicker = null, headT = 0, symRows = null, symAt = 0;

  const base = s => AD.asset(s).b;
  const pairLabel = s => base(s) + '/USDT';
  const save = () => AD.store.set(KEY, { sym: st.sym, iv: st.iv, type: st.type });
  const loadDraw = s => AD.store.get(DKEY + s, []);
  const saveDraw = list => saveDrawFor(st.sym, list, chart);
  function saveDrawFor(s, list, src) {
    if (!AD.store.set(DKEY + s, list || [])) AD.store.set(DKEY + s, (list || []).slice(-40));
    // çoklu grafikte aynı sembolü gösteren öbür grafikler de aynı çizimleri gösterir
    allCharts().forEach(x => { if (x.c !== src && x.s === s) x.c.setDrawings(list || []); });
  }
  const alertOn = () => AD.owner === true && !!AD.alerts;
  const ptOn = () => AD.owner === true && !!AD.paper;               // demo hesap (sahip modu)
  const parseWs = k => ({ t: +k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v, ct: +k.T, qv: +k.q, n: +k.n, tbb: +k.V, tbq: +k.Q });

  /* ---------------- durum satırı ---------------- */
  function setMode(m, extra) {
    mode = m; paintState();
    if (extra !== undefined) $('#gr-status').textContent = extra;
  }
  function paintState() {
    const box = $('#gr-state'); if (!box) return;
    if (rp.on) {                                                     // zamanı geri alırken canlı değil: "Geri sarma"
      box.className = 'term-state is-replay'; box.title = t('rp.title');
      box.innerHTML = '<span class="live-dot rp"></span><span>' + AD.esc(t('rp.title')) + '</span>';
      return;
    }
    const m = mode, txt = { live: t('gr.live'), conn: t('gr.conn'), poll: t('gr.poll'), off: t('gr.off'), demo: t('demo.chip') }[m] || '';
    box.className = 'term-state is-' + m; box.title = txt;
    box.innerHTML = '<span class="live-dot' + (m === 'demo' ? ' demo' : m === 'live' ? '' : ' idle') + '"></span><span>' + AD.esc(txt) + '</span>';
  }
  function status(msg) { $('#gr-status').textContent = msg || ''; }

  /* ---------------- başlık: fiyat, 24 saatlik değişim ---------------- */
  function head() {
    const d = chart && chart.data.length ? chart.data[chart.data.length - 1] : null;
    $('#gr-sym').textContent = pairLabel(st.sym);
    const a = AD.asset(st.sym);
    $('#gr-name').textContent = a.proxy ? t('asset.paxg') : (AD.assets.some(x => x.s === st.sym) ? a.name : '');
    const px = d ? d.c : lastTicker ? lastTicker.price : null;
    $('#gr-price').textContent = px == null ? '—' : F.price(px);
    const chg = rpCut() ? null : lastTicker ? lastTicker.chg : null;
    const el = $('#gr-chg');
    el.textContent = chg == null ? '' : t('gr.chg') + ' ' + F.pct(chg);
    el.className = 'small ' + (chg == null ? '' : chg >= 0 ? 'up' : 'down');
    if (px != null) document.title = base(st.sym) + ' ' + F.price(px) + ' · ' + t('gr.h1') + ' · Altın Düşünce';
    if (px != null && wlRows[st.sym] && !rpCut()) { wlRows[st.sym].price = px; if (chg != null) wlRows[st.sym].chg = chg; wlCell(st.sym); }
  }
  function headSoon() { if (!headT) headT = setTimeout(() => { headT = 0; head(); }, 250); }
  async function ticker() {
    try { const r = await AD.data.tickers([st.sym]); lastTicker = r.rows[0] || null; } catch (e) { /* başlık fiyatı mumdan gelir */ }
    head();
  }

  /* ---------------- veri ---------------- */
  async function load(resume) {
    const my = ++req;
    rpReset();
    alertLines();
    stopLive();
    noMore = false; loadingMore = false;
    lastTicker = null;
    head(); wlRender();
    if (ptOn() && AD.paper.isOpen()) AD.paper.refresh();
    setMode(AD.demoMode ? 'demo' : 'conn', '');
    $('#gr-err').innerHTML = '';
    chart.setDrawings([]);
    chart.setData([]);
    try {
      const r = await AD.data.klines(st.sym, st.iv, { limit: PAGE });
      if (my !== req) return;
      chart.setData(r.rows);
      chart.resetView();
      chart.setDrawings(loadDraw(st.sym));
      save();
      noMore = r.rows.length < PAGE;
      head();
      ticker();
      if (r.demo || AD.demoMode) setMode('demo', '');
      else startLive();
      if (resume) rpResume(resume, my);
    } catch (e) {
      if (my !== req) return;
      setMode('off', '');
      if (e instanceof AD.ApiError && e.status === 400) {
        $('#gr-err').innerHTML = '<div class="err"><p style="margin:0">' + AD.esc(t('gr.notFound', { s: st.sym })) + '</p></div>';
      } else AD.errorBox($('#gr-err'), e, load);
    }
    try { history.replaceState(null, '', '#' + st.sym + '-' + st.iv); } catch (e) { /* korumalı çerçevede izin yok */ }
  }
  async function loadMore() {
    if (loadingMore || noMore || !chart.data.length) return;
    if ((rpCut() ? rp.full.length : chart.data.length) >= MAX_BARS) { noMore = true; status(t('gr.cap', { n: F.int(MAX_BARS) })); return; }
    const my = req, first = chart.data[0];
    loadingMore = true; status(t('gr.more'));
    try {
      const r = await AD.data.klines(st.sym, st.iv, { endTime: first.t - 1, limit: PAGE });
      if (my !== req) return;
      const rows = r.rows.filter(k => k.t < first.t);
      if (rows.length) {
        chart.prependData(rows);
        if (rp.on) { if (rpCut()) { rp.full = rows.concat(rp.full); rp.k += rows.length; } else rp.full = chart.data; }   // geri alırken arkadaki tam liste de uzar
      }
      if (r.rows.length < PAGE || !rows.length) { noMore = true; status(t('gr.all')); } else status('');
    } catch (e) { if (my === req) status(''); }
    finally { if (my === req) loadingMore = false; }
  }

  /* ---------------- canlı akış (WebSocket; olmazsa 5 saniyede bir yenileme) ---------------- */
  function startLive() {
    stopLive();
    if (AD.demoMode) { setMode('demo'); return; }
    if (typeof WebSocket === 'undefined' || wsFails >= 2) { startPoll(); return; }
    setMode('conn');
    const my = req;
    let opened = false;
    try { ws = new WebSocket(WS_BASES[wsBase % WS_BASES.length] + st.sym.toLowerCase() + '@kline_' + st.iv); }
    catch (e) { wsFails++; startPoll(); return; }
    ws.onopen = () => { if (my !== req) return; opened = true; wsFails = 0; setMode('live'); };
    ws.onmessage = ev => {
      if (my !== req) return;
      let j; try { j = JSON.parse(ev.data); } catch (e) { return; }
      if (!j || !j.k) return;
      feedLast(parseWs(j.k));
      headSoon();
    };
    ws.onclose = () => {
      if (my !== req || document.hidden) return;
      ws = null;
      if (!opened) { wsFails++; wsBase++; }
      if (wsFails >= 2) { startPoll(); return; }
      setMode(opened ? 'off' : 'conn');                                 // hiç açılmadıysa hâlâ bağlanmaya çalışıyoruz
      wsTimer = setTimeout(() => { if (my === req) { refreshTail(); startLive(); } }, opened ? 1500 : 3000);
    };
    ws.onerror = () => { /* onclose ardından gelir */ };
  }
  function startPoll() {
    stopLive();
    setMode('poll');
    const my = req;
    const tick = async () => { if (my !== req || document.hidden) return; await refreshTail(); headSoon(); pollT = setTimeout(tick, POLL_MS); };
    pollT = setTimeout(tick, POLL_MS);
  }
  function stopLive() {
    if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch (e) { /* zaten kapalı */ } ws = null; }
    clearTimeout(wsTimer); clearTimeout(pollT); wsTimer = pollT = 0;
  }
  async function refreshTail() {
    if (!chart.data.length) return;
    const my = req;
    try {
      const r = await AD.data.klines(st.sym, st.iv, { limit: 100 });
      if (my === req) feedTail(r.rows);
    } catch (e) { if (mode === 'poll') setMode('off'); }
  }
  document.addEventListener('visibilitychange', () => {
    if (!chart || AD.demoMode) return;
    if (document.hidden) { stopLive(); minis.forEach(m => { if (m) miniStop(m); }); }
    else {
      if (chart.data.length) { refreshTail(); startLive(); ticker(); }
      minis.forEach(m => { if (m && !m.card.hidden && m.chart.data.length) { miniTail(m); miniLive(m); } });
    }
  });

  /* ---------------- sembol seçimi ---------------- */
  function symItems(q) {
    const Q = (q || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const rows = LIST.filter(s => !Q || s.indexOf(Q) >= 0 || (AD.asset(s).name || '').toUpperCase().indexOf(Q) >= 0);
    const byS = {}; (symRows || []).forEach(r => { byS[r.s] = r; });
    let html = rows.map(s => {
      const r = byS[s], a = AD.asset(s);
      return '<div class="sym-w"><button type="button" class="sym-row" data-s="' + s + '"' + (s === st.sym ? ' aria-current="true"' : '') + '><span class="sym-n"><b>' + AD.esc(pairLabel(s)) + '</b><span class="small dim">' + AD.esc(a.proxy ? t('asset.paxg') : AD.assets.some(x => x.s === s) ? a.name : '') + '</span></span>' +
        (r ? '<span class="sym-p"><span class="num">' + AD.esc(F.price(r.price)) + '</span><span class="small ' + (r.chg >= 0 ? 'up' : 'down') + '">' + AD.esc(F.pct(r.chg)) + '</span></span>' : '') + '</button>' + starBtn(s) + '</div>';
    }).join('');
    const guess = Q && !/USDT$/.test(Q) ? Q + 'USDT' : Q;
    if (guess && validSym(guess) && LIST.indexOf(guess) < 0) html = '<button type="button" class="sym-row sym-try" data-s="' + guess + '"><span class="sym-n"><b>' + AD.esc(t('gr.try', { s: guess.replace(/USDT$/, '/USDT') })) + '</b></span></button>' + html;
    return html || '<p class="muted small" style="padding:12px">' + AD.esc(t('gr.noResult')) + '</p>';
  }
  async function openSym() {
    const d = $('#gr-sym-sheet');
    $('#gr-q').value = '';
    $('#gr-sym-list').innerHTML = symItems('');
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    setTimeout(() => { if (window.matchMedia && matchMedia('(pointer:fine)').matches) $('#gr-q').focus(); }, 50);
    if (!symRows || Date.now() - symAt > 60000) {
      try { const r = await AD.data.tickers(LIST); symRows = r.rows; symAt = Date.now(); $('#gr-sym-list').innerHTML = symItems($('#gr-q').value); } catch (e) { /* liste fiyatsız kalır */ }
    }
  }
  function pickSym(s) {
    if (!validSym(s)) return;
    wlBack = false;
    const d = $('#gr-sym-sheet'); if (d.open) d.close();
    if (s === st.sym && chart.data.length) return;
    chart.setTool(null);
    st.sym = s; load();                                            // yalnızca veri gelirse kaydedilir (geri alma kapanır)
  }

  /* ---------------- izleme listesi: favori semboller, canlı fiyat; geniş ekranda grafiğin yanında açık kalır ---------------- */
  const WKEY = 'ad.wl', WOPEN = 'ad.wl.open', WL_MAX = 40;
  const WL_DEF = ['BTCUSDT', 'ETHUSDT', 'PAXGUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'];
  const STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17.3l-5.7 3 1.1-6.3-4.6-4.5 6.4-.9z"/></svg>';
  const XI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  let wl = (() => { const v = AD.store.get(WKEY, null); return Array.isArray(v) ? v.filter(validSym).filter((x, i, a) => a.indexOf(x) === i).slice(0, WL_MAX) : WL_DEF.slice(); })();
  let wlRows = {}, wlT = 0, wlInline = false, wlAt = 0, wlBack = false;
  const WIDE = window.matchMedia ? matchMedia('(min-width: 1100px)') : { matches: false };
  const inWl = s => wl.indexOf(s) >= 0;
  const wlDlg = () => $('#gr-wl');
  const wlIsOpen = () => !!(wlDlg() && wlDlg().open);
  function starBtn(s) {
    const on = inWl(s);
    return '<button type="button" class="sym-star" data-star="' + s + '" aria-pressed="' + on + '" aria-label="' + AD.esc(t(on ? 'wl.remove' : 'wl.star') + ': ' + pairLabel(s)) + '">' + STAR + '</button>';
  }
  function wlToggle(s) {
    if (!validSym(s)) return;
    if (inWl(s)) wl = wl.filter(x => x !== s); else if (wl.length < WL_MAX) wl.push(s);
    AD.store.set(WKEY, wl);
    document.querySelectorAll('[data-star="' + s + '"]').forEach(b => { const on = inWl(s); b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-label', t(on ? 'wl.remove' : 'wl.star') + ': ' + pairLabel(s)); });
    wlRender();
    if (inWl(s) && !wlRows[s]) wlFetch();
  }
  function wlRow(s) {
    const r = wlRows[s], a = AD.asset(s), cur = s === st.sym;
    const nm = a.proxy ? t('asset.paxg') : AD.assets.some(x => x.s === s) ? a.name : '';
    return '<div class="wl-item' + (cur ? ' cur' : '') + '" role="listitem"><button type="button" class="wl-row" data-s="' + s + '"' + (cur ? ' aria-current="true"' : '') + '>' +
      '<span class="wl-n"><b>' + AD.esc(pairLabel(s)) + '</b><span class="small dim">' + AD.esc(nm) + '</span></span>' +
      '<span class="wl-p" data-p="' + s + '">' + wlPx(r) + '</span></button>' +
      '<button type="button" class="ib wl-x" data-wlx="' + s + '" aria-label="' + AD.esc(t('wl.remove') + ': ' + pairLabel(s)) + '">' + XI + '</button></div>';
  }
  const wlPx = r => (r ? '<span class="num">' + AD.esc(F.price(r.price)) + '</span><span class="small ' + (r.chg >= 0 ? 'up' : 'down') + '">' + AD.esc(F.pct(r.chg)) + '</span>' : '<span class="small dim">—</span>');
  function wlCell(s) { const el = document.querySelector('#gr-wl-list [data-p="' + s + '"]'); if (el) { const h = wlPx(wlRows[s]); if (el._h !== h) { el._h = h; el.innerHTML = h; } } }
  function wlRender() {
    if (!wlDlg() || !wlIsOpen()) return;
    const on = inWl(st.sym);
    $('#gr-wl-cur').innerHTML = '<span class="small dim">' + AD.esc(t('wl.cur')) + '</span> <b>' + AD.esc(pairLabel(st.sym)) + '</b>' +
      '<button type="button" class="wl-star" data-star="' + st.sym + '" aria-pressed="' + on + '">' + STAR + '<span>' + AD.esc(t(on ? 'wl.inList' : 'wl.addCur')) + '</span></button>';
    $('#gr-wl-list').innerHTML = wl.length ? wl.map(wlRow).join('') : '<p class="small muted wl-empty">' + AD.esc(t('wl.empty')) + '</p>';
  }
  async function wlFetch() {
    if (!wl.length) return;
    try {
      const r = await AD.data.tickers(wl.slice()); r.rows.forEach(x => { wlRows[x.s] = x; }); wlAt = Date.now();
      const d = chart && chart.data.length ? chart.data[chart.data.length - 1] : null;      // açık grafiğin satırı grafikle aynı fiyatı göstersin
      if (d && wlRows[st.sym] && !rpCut()) { wlRows[st.sym].price = d.c; if (lastTicker && lastTicker.chg != null) wlRows[st.sym].chg = lastTicker.chg; }
      wl.forEach(wlCell);
    }
    catch (e) { /* fiyatlar bir sonraki denemede gelir */ }
  }
  function wlLoop() {
    clearTimeout(wlT);
    if (!wlIsOpen()) return;
    wlT = setTimeout(async () => { if (!document.hidden) await wlFetch(); wlLoop(); }, 10000);
  }
  /* Geniş ekranda (tam ekran değilken) grafiğin yanında sütun; telefonda ve tam ekranda açılır pencere */
  function wlShow(focus) {
    const d = wlDlg(); if (!d) return;
    const inline = WIDE.matches && !(tools && tools.isFull()) && mc.n <= 1;
    if (d.open) d.close();
    wlInline = inline;
    d.classList.toggle('inline', inline);
    document.body.classList.toggle('wl-on', inline);
    if (inline) d.show(); else if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    if (inline) AD.store.set(WOPEN, true);
    $('#gr-wl-btn').setAttribute('aria-expanded', 'true');
    wlRender();
    if (Date.now() - wlAt > 8000) wlFetch();
    wlLoop(); fitSoon();
    if (focus && !inline) setTimeout(() => { const c = d.querySelector('.sheet-close'); if (c) c.focus(); }, 30);
  }
  function wlInit() {
    const d = wlDlg(); if (!d) return;
    $('#gr-wl-btn').addEventListener('click', () => { if (wlIsOpen()) { AD.store.set(WOPEN, false); d.close(); } else wlShow(true); });
    d.querySelector('.sheet-close').addEventListener('click', () => { if (wlInline) AD.store.set(WOPEN, false); d.close(); });
    d.addEventListener('click', e => {
      if (e.target === d && !wlInline) { d.close(); return; }
      const sb = e.target.closest('[data-star]'); if (sb) { wlToggle(sb.dataset.star); return; }
      const x = e.target.closest('[data-wlx]'); if (x) { wlToggle(x.dataset.wlx); return; }
      const r = e.target.closest('[data-s]');
      if (r) { if (!wlInline) d.close(); pickSym(r.dataset.s); return; }
    });
    $('#gr-wl-add').addEventListener('click', () => { if (!wlInline) { d.close(); wlBack = true; } openSym(); });
    $('#gr-sym-sheet').addEventListener('close', () => { if (wlBack) { wlBack = false; wlShow(false); } });   // yıldızlayıp kapatınca listeye dön
    d.addEventListener('close', () => {
      if (d.open) return;                                          // görünüm değişirken kapatılıp yeniden açıldı
      document.body.classList.remove('wl-on'); d.classList.remove('inline');
      $('#gr-wl-btn').setAttribute('aria-expanded', 'false');
      clearTimeout(wlT); fitSoon();
    });
    const re = () => { if (wlIsOpen()) wlShow(false); else if (WIDE.matches && AD.store.get(WOPEN, false) && !tools.isFull() && mc.n <= 1) wlShow(false); };
    if (WIDE.addEventListener) WIDE.addEventListener('change', re); else if (WIDE.addListener) WIDE.addListener(re);
    if (WIDE.matches && AD.store.get(WOPEN, false) && !tools.isFull() && mc.n <= 1) wlShow(false);
  }
  /* tam ekrana girerken yandaki sütun kapanır (çıkınca geri gelir) */
  function wlOnFull(on) {
    if (on && wlIsOpen() && wlInline) { const d = wlDlg(); d.close(); }
    else if (!on && WIDE.matches && AD.store.get(WOPEN, false) && !wlIsOpen() && mc.n <= 1) setTimeout(() => wlShow(false), 0);
  }

  /* ---------------- zamanı geri alma (yalnızca sahip modunda) ----------------
     Bir mum seçilir; grafik o mumda kesilir (sonrası gizlenir). Oradan mum mum ileri / geri gidilir ya da seçilen hızla oynatılır.
     Göstergeler yalnızca görünen mumlarla hesaplanır (gelecekten bilgi sızmaz). Canlı veri arkada tam listeye yazılmaya devam eder.
     Zaman dilimi değişince aynı andan sürer (o ana kadar kapanmış son mum). "Canlıya dön" bütün mumları geri getirir. */
  const RP_SPD = [0.5, 1, 2, 4, 10], RP_KEY = 'ad.rp.spd';
  const IV_MS = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '1h': 36e5, '4h': 144e5, '1d': 864e5, '1w': 6048e5 };
  const rp = { on: false, pick: false, full: null, k: -1, now: 0, timer: 0, spd: 1 };
  (function () { const v = +AD.store.get(RP_KEY, 1); rp.spd = RP_SPD.indexOf(v) >= 0 ? v : 1; })();
  const rpCut = () => rp.on && !rp.pick && rp.k >= 0 && !!rp.full;      // grafik geçmişin bir anında kesik
  const IC = n => (AD.chartIcon ? AD.chartIcon(n) : '');
  const ctOf = k => (k.ct > k.t ? k.ct : k.t + (IV_MS[st.iv] || 36e5) - 1);
  const kOfNow = (d, now) => { let lo = 0, hi = d.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (ctOf(d[m]) <= now) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
  const spdTxt = v => new Intl.NumberFormat(AD.fmtLocale || AD.locale).format(v) + '×';
  function rpTime(k) {
    if (!k) return '';
    const o = { day: 'numeric', month: 'short', year: 'numeric' };
    if ((IV_MS[st.iv] || 0) < 864e5) { o.hour = '2-digit'; o.minute = '2-digit'; }
    if (chart && chart.o.utc) o.timeZone = 'UTC';
    try { return AD.fixDate(new Date(k.t).toLocaleString(AD.fmtLocale || AD.locale, o)); } catch (e) { return new Date(k.t).toISOString().slice(0, 16).replace('T', ' '); }
  }
  function rpBar() {
    const b = $('#gr-rp'); if (!b) return null;
    if (!b.dataset.ok) {
      b.dataset.ok = '1';
      b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', t('rp.title'));
      const bt = (k, ic, key, cls, extra) => '<button type="button" class="rp-b' + (cls ? ' ' + cls : '') + '" data-rp="' + k + '"' + (extra || '') + ' title="' + AD.esc(t(key)) + '" aria-label="' + AD.esc(t(key)) + '">' + IC(ic) + '</button>';
      b.innerHTML = '<span class="rp-tag">' + IC('history') + '<b>' + AD.esc(t('rp.title')) + '</b></span>' +
        '<span class="rp-ctl">' + bt('pick', 'cut', 'rp.pick', '', ' aria-pressed="false"') + bt('back', 'stepb', 'rp.back') + bt('play', 'play', 'rp.play', 'rp-play', ' aria-pressed="false"') +
        bt('fwd', 'stepf', 'rp.fwd') + '<button type="button" class="rp-b rp-spd" data-rp="spd" title="' + AD.esc(t('rp.speed')) + '" aria-label="' + AD.esc(t('rp.speed')) + '"></button></span>' +
        '<span class="rp-t num" aria-live="polite"></span>' +
        '<button type="button" class="rp-b rp-exit" data-rp="exit" title="' + AD.esc(t('rp.exit')) + '">' + IC('live') + '<span>' + AD.esc(t('rp.exit')) + '</span></button>';
      b.addEventListener('click', e => { const x = e.target.closest('[data-rp]'); if (x && !x.disabled) rpAct(x.dataset.rp); });
    }
    return b;
  }
  function rpRender() {
    const xb = document.querySelector('#gr-tools [data-act="x-rp"]'); if (xb) xb.setAttribute('aria-pressed', String(rp.on));
    const b = rpBar(); if (!b) return;
    const was = !b.hidden; b.hidden = !rp.on;
    if (rp.on) {
      const cut = rpCut(), atEnd = cut && rp.k >= rp.full.length - 1;
      b.classList.toggle('picking', rp.pick);
      b.querySelector('[data-rp="pick"]').setAttribute('aria-pressed', String(rp.pick));
      b.querySelector('[data-rp="back"]').disabled = !cut || rp.k <= 0;
      b.querySelector('[data-rp="fwd"]').disabled = !cut || atEnd;
      const pl = b.querySelector('[data-rp="play"]'), on = !!rp.timer;
      pl.disabled = !cut || (atEnd && !on);
      if (pl.dataset.s !== String(on)) { pl.dataset.s = String(on); pl.innerHTML = IC(on ? 'pause' : 'play'); pl.title = t(on ? 'rp.pause' : 'rp.play'); pl.setAttribute('aria-label', pl.title); pl.setAttribute('aria-pressed', String(on)); }
      b.querySelector('[data-rp="spd"]').textContent = spdTxt(rp.spd);
      const tx = rp.pick ? t('rp.pickNow') : cut ? rpTime(rp.full[rp.k]) : '';
      const te = b.querySelector('.rp-t'); if (te.textContent !== tx) te.textContent = tx;
    }
    if (was !== rp.on) fitSoon();
  }
  function rpAct(a) {
    if (a === 'exit') rpExit();
    else if (a === 'pick') { if (rp.pick) rpPickCancel(); else rpPickStart(); }
    else if (a === 'play') rpPlay(!rp.timer);
    else if (a === 'fwd') { rpPlay(false); rpStep(1); }
    else if (a === 'back') { rpPlay(false); rpStep(-1); }
    else if (a === 'spd') {
      const i = RP_SPD.indexOf(rp.spd); rp.spd = RP_SPD[(i + 1) % RP_SPD.length]; AD.store.set(RP_KEY, rp.spd);
      if (rp.timer) rpPlay(true); else rpRender();
    }
  }
  function rpToggle() { if (rp.on) rpExit(); else rpBegin(); }
  function rpBegin() {
    if (!AD.owner || !chart || !chart.data.length) return;
    rp.on = true; rp.k = -1; rp.full = chart.data;
    rpPickStart(); paintState();
  }
  // başlangıç mumu seçimi: bütün mumlar görünür, imlecin sağı karartılır; dokunulan / tıklanan mum başlangıç olur
  function rpPickStart() {
    rpPlay(false);
    if (rpCut()) {                                                    // kesik grafikten yeniden seçime: şimdiki mum ekranda yerinde kalır
      const shift = rp.full.length - 1 - rp.k, off = chart.offset;
      chart.setData(rp.full); chart.offset = off + shift; chart.draw();
    }
    rp.pick = true; rp.full = chart.data;
    chart.setCutPick(true);
    rpRender();
  }
  function rpPickCancel() {
    if (!rp.pick) return;
    rp.pick = false; chart.setCutPick(false);
    const k = rp.now ? kOfNow(rp.full, rp.now) : -1;
    if (rp.k >= 0 && k >= 0) rpCutAt(k, true); else rpExit();
  }
  function rpCutAt(i, keepNow) {
    const full = rp.full; if (!full || !full.length) return;
    i = Math.max(0, Math.min(full.length - 1, i));
    rp.k = i; rp.pick = false;
    if (!keepNow || !rp.now) rp.now = ctOf(full[i]);
    chart.setCutPick(false);
    chart.o.countdown = false;                                       // geçmişte "mumun kapanmasına kalan süre" anlamsız
    chart.setData(full.slice(0, i + 1));
    chart.offset = 0; chart.draw();                                  // seçilen mum sağ kenara gelir
    rpRender(); head();
  }
  function rpStep(n) {
    if (!rpCut()) return false;
    const full = rp.full;
    if (n > 0) {
      if (rp.k >= full.length - 1) { rpPlay(false); AD.toast(t('rp.end')); return false; }
      rp.k++; chart.updateLast(full[rp.k]);
    } else {
      if (rp.k <= 0 || chart.data.length < 2) return false;
      rp.k--; chart.popLast();
    }
    rp.now = ctOf(full[rp.k]);
    rpRender(); headSoon();
    return true;
  }
  function rpPlay(on) {
    clearInterval(rp.timer); rp.timer = 0;
    if (on && rpCut()) {
      if (rp.k >= rp.full.length - 1) { AD.toast(t('rp.end')); rpRender(); return; }
      rp.timer = setInterval(() => { if (!rpStep(1)) { clearInterval(rp.timer); rp.timer = 0; rpRender(); } }, Math.round(1000 / rp.spd));
    }
    rpRender();
  }
  // geri almayı kapatmadan durumu temizler (veri yeniden yüklenirken)
  function rpReset() {
    if (!rp.on) return;
    clearInterval(rp.timer); rp.timer = 0;
    rp.on = false; rp.pick = false; rp.k = -1; rp.full = null;
    if (chart) { chart.setCutPick(false); chart.o.countdown = true; }
    rpRender(); paintState();
  }
  function rpExit() {
    if (!rp.on) return;
    const full = rp.full;
    rpReset(); rp.now = 0;
    if (full && chart.data !== full) chart.setData(full);
    chart.offset = 0; chart.autoScale();
    head();
  }
  // zaman dilimi değişti: aynı "şimdi"ye kadar kapanmış son mumdan sürer (gerekirse eski mumlar yüklenir)
  async function rpResume(now, my) {
    let guard = 0;
    while (my === req && chart.data.length && ctOf(chart.data[0]) > now && !noMore && chart.data.length < MAX_BARS && guard++ < 12) {
      if (loadingMore) { await new Promise(r => setTimeout(r, 250)); continue; }
      await loadMore();
    }
    if (my !== req || !chart.data.length) return;
    rp.on = true; rp.full = chart.data; rp.now = now; rp.k = 0;
    rpCutAt(Math.max(0, kOfNow(rp.full, now)), true); paintState();
  }
  // canlı mumlar: geri alırken arkadaki tam listeye yazılır, kesik grafik değişmez
  function feedLast(k) { if (alertOn()) AD.alerts.tick(st.sym, k.c); if (ptOn()) AD.paper.tick(st.sym, k.c); if (rpCut()) rpPutTail([k]); else chart.updateLast(k); }
  function feedTail(rows) {
    if (ptOn() && rows && rows.length) AD.paper.tick(st.sym, rows[rows.length - 1].c);
    if (rpCut()) rpPutTail(rows); else chart.mergeTail(rows);
  }
  function rpPutTail(rows) {
    const d = rp.full; if (!d || !d.length || !rows || !rows.length) return;
    const n0 = d.length;
    for (const k of rows) {
      const last = d[d.length - 1];
      if (k.t > last.t) { d.push(k); continue; }
      let lo = 0, hi = d.length - 1, r = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (d[m].t <= k.t) { r = m; lo = m + 1; } else hi = m - 1; }
      if (r > rp.k && d[r].t === k.t) d[r] = k;                       // gösterilen mumlar değişmez
    }
    if (d.length !== n0) rpRender();
  }
  // klavye: Boşluk oynat / duraklat, Shift+→ bir mum ileri, Shift+← bir mum geri, Esc mum seçimini bırakır
  window.addEventListener('keydown', e => {
    if (!rp.on || (e.target.closest && e.target.closest('input, textarea, select, dialog[open]'))) return;
    if (e.key === 'Escape' && rp.pick) { e.preventDefault(); e.stopPropagation(); rpPickCancel(); return; }
    if (!rpCut()) return;
    if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); e.stopPropagation(); rpPlay(false); rpStep(e.key === 'ArrowRight' ? 1 : -1); return; }
    if ((e.key === ' ' || e.code === 'Space') && !(e.target.closest && e.target.closest('button, a, [role="button"]'))) { e.preventDefault(); rpPlay(!rp.timer); }
  }, true);

  /* ---------------- fiyat alarmı (yalnızca sahip modunda): pencere alerts.js'te; burada grafik çizgileri ve canlı fiyat ---------------- */
  // canlı fiyat (geri alırken de: arkadaki tam listenin son mumu)
  const livePx = () => { const d = rpCut() ? rp.full : chart && chart.data; return d && d.length ? d[d.length - 1].c : lastTicker ? lastTicker.price : null; };
  const ovFor = s => ({ lines: (alertOn() ? AD.alerts.lines(s) : []).concat(ptOn() ? AD.paper.lines(s) : []), markers: ptOn() ? AD.paper.markers(s) : [] });
  function alertLines() {
    if (!chart) return;
    allCharts().forEach(x => x.c.setOverlays(ovFor(x.s)));
    const b = document.querySelector('#gr-tools [data-act="x-al"]');
    if (b && alertOn()) { const n = AD.alerts.count(); b.classList.toggle('has', n > 0); b.dataset.n = n > 9 ? '9+' : String(n); }
    const pb = document.querySelector('#gr-tools [data-act="x-pt"]');
    if (pb && ptOn()) { const n = AD.paper.count(); pb.classList.toggle('has', n > 0); pb.dataset.n = n > 9 ? '9+' : String(n); }
  }
  // demo işlemin çizgisi sürüklenip bırakıldı: yeni stop / hedef / emir fiyatı (geçersizse eski yerine döner)
  const lineDrag = (id, p) => { if (ptOn()) AD.paper.drag(id, p); alertLines(); };
  const lineTap = id => { if (ptOn() && /^pt:/.test(id || '')) AD.paper.open('open', String(id).split(':')[1]); };

  /* ---------------- çoklu grafik (yalnızca sahip modunda): ana grafiğin yanında 1 ya da 3 grafik daha ----------------
     Her küçük grafiğin kendi sembolü, zaman dilimi, göstergeleri ve canlı akışı var; çizimler sembolle ortak saklanır. */
  const MC_KEY = 'ad.mc', MC_DEF_IV = ['4h', '15m', '1d'];
  const mc = (() => { const v = AD.store.get(MC_KEY, null) || {}; return { n: [1, 2, 4].indexOf(v.n) >= 0 ? v.n : 1, c: Array.isArray(v.c) ? v.c.slice(0, 3) : [] }; })();
  const minis = [null, null, null];
  let pf0 = {};
  const allCharts = () => [{ c: chart, s: st.sym }].concat(minis.filter(m => m && !m.card.hidden).map(m => ({ c: m.chart, s: m.s }))).filter(x => x.c);
  const mcSave = () => AD.store.set(MC_KEY, { n: mc.n, c: [0, 1, 2].map(i => minis[i] ? { s: minis[i].s, iv: minis[i].iv } : (mc.c[i] || null)) });
  const MC_T = { 1: 'mc.n1', 2: 'mc.n2', 4: 'mc.n4' };
  const MC_IC = {
    1: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/></svg>',
    2: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4.5" width="8" height="15" rx="1.6"/><rect x="13" y="4.5" width="8" height="15" rx="1.6"/></svg>',
    4: AD.chartIcon ? AD.chartIcon('grid') : ''
  };
  function miniMake(i) {
    const cfg = mc.c[i] || {};
    const m = { i, s: validSym(cfg.s) ? cfg.s : st.sym, iv: validIv(cfg.iv) ? cfg.iv : MC_DEF_IV[i], card: null, chart: null, tools: null,
      ws: null, wsFails: 0, wsBase: 0, wsT: 0, pollT: 0, req: 0, more: false, noMore: false, loaded: false, headT: 0 };
    const n = i + 2, card = document.createElement('div');
    card.className = 'card chart-card term-card mc-card'; card.dataset.mc = String(n); card.hidden = true;
    card.innerHTML = '<div class="mc-top">' +
      '<select class="mc-sym" aria-label="' + AD.esc(t('gr.sym')) + '"></select>' +
      '<span class="mc-px"><b class="num">—</b></span>' +
      '<select class="mc-iv" aria-label="' + AD.esc(t('gr.iv')) + '">' + IVS.map(([v, k]) => '<option value="' + v + '">' + AD.esc(t(k)) + '</option>').join('') + '</select>' +
      '<span class="mc-st live-dot idle" role="img"></span>' +
      '<div class="mc-tools" id="mc-tools-' + n + '"></div></div>' +
      '<div class="cv-wrap term-cv mc-cv"><canvas id="mc-chart-' + n + '" aria-label="' + AD.esc(t('mc.chart', { n })) + '"></canvas></div>';
    const prev = i === 0 ? $('#gr-card') : (minis[i - 1] && minis[i - 1].card) || $('#gr-card');
    prev.insertAdjacentElement('afterend', card);
    m.card = card;
    m.chart = new AD.Chart(card.querySelector('canvas'), { space: 7, rightPad: PAD[pf0.space] != null ? PAD[pf0.space] : PAD.m, utc: !!pf0.utc, wheelZoom: true, touchAll: true, countdown: true, type: 'candle',
      onNeedMore: () => miniMore(m), onLineDrag: lineDrag, onLineTap: lineTap });
    m.tools = AD.chartTools(m.chart, { bar: card.querySelector('.mc-tools'), wrap: card.querySelector('.mc-cv'), full: card, panel: true, undo: true, storeKey: 'ad.mc.ind.' + n,
      onDraw: list => saveDrawFor(m.s, list, m.chart), onLineAlarm: alertOn() ? p => AD.alerts.open(m.s, miniPx(m), p) : null, onFull: () => fitSoon(),
      unit: () => base(m.s), livePx: () => miniPx(m), onPosTrade: ptOn() ? v => AD.paper.fromPos(m.s, v, miniPx(m)) : null });
    const sel = card.querySelector('.mc-sym'), ivs = card.querySelector('.mc-iv');
    miniSymOpts(m); ivs.value = m.iv;
    sel.addEventListener('change', () => { if (!validSym(sel.value)) return; m.s = sel.value; mcSave(); miniLoad(m); });
    ivs.addEventListener('change', () => { if (!validIv(ivs.value)) return; m.iv = ivs.value; mcSave(); miniLoad(m); });
    return m;
  }
  function miniSymOpts(m) {
    const sel = m.card.querySelector('.mc-sym'), L = LIST.indexOf(m.s) >= 0 ? LIST : [m.s].concat(LIST);
    sel.innerHTML = L.map(s => '<option value="' + s + '">' + AD.esc(pairLabel(s)) + '</option>').join('');
    sel.value = m.s;
  }
  const miniPx = m => (m.chart.data.length ? m.chart.data[m.chart.data.length - 1].c : null);
  function miniHead(m) { const b = m.card.querySelector('.mc-px b'), px = miniPx(m); b.textContent = px == null ? '—' : F.price(px); }
  const miniHeadSoon = m => { if (!m.headT) m.headT = setTimeout(() => { m.headT = 0; miniHead(m); }, 250); };
  function miniState(m, md) {
    const el = m.card.querySelector('.mc-st'), txt = { live: t('gr.live'), conn: t('gr.conn'), poll: t('gr.poll'), off: t('gr.off'), demo: t('demo.chip') }[md] || '';
    el.className = 'mc-st live-dot' + (md === 'demo' ? ' demo' : md === 'live' ? '' : ' idle'); el.title = txt; el.setAttribute('aria-label', txt);
  }
  async function miniLoad(m) {
    const my = ++m.req;
    miniStop(m); m.noMore = false; m.more = false; m.loaded = true;
    m.chart.setTool(null); m.chart.setDrawings([]); m.chart.setData([]); miniHead(m); miniState(m, 'conn');
    m.chart.setOverlays(ovFor(m.s));
    try {
      const r = await AD.data.klines(m.s, m.iv, { limit: PAGE });
      if (my !== m.req) return;
      m.chart.setData(r.rows); m.chart.resetView(); m.chart.setDrawings(loadDraw(m.s));
      m.noMore = r.rows.length < PAGE; miniHead(m);
      if (r.demo || AD.demoMode) miniState(m, 'demo'); else miniLive(m);
    } catch (e) { if (my === m.req) miniState(m, 'off'); }
  }
  async function miniMore(m) {
    if (m.more || m.noMore || !m.chart.data.length || m.chart.data.length >= MAX_BARS) return;
    const my = m.req, first = m.chart.data[0]; m.more = true;
    try {
      const r = await AD.data.klines(m.s, m.iv, { endTime: first.t - 1, limit: PAGE });
      if (my !== m.req) return;
      const rows = r.rows.filter(k => k.t < first.t);
      if (rows.length) m.chart.prependData(rows);
      if (r.rows.length < PAGE || !rows.length) m.noMore = true;
    } catch (e) { /* sonra yeniden */ }
    finally { if (my === m.req) m.more = false; }
  }
  function miniLive(m) {
    miniStop(m);
    if (AD.demoMode) { miniState(m, 'demo'); return; }
    if (typeof WebSocket === 'undefined' || m.wsFails >= 2) { miniPoll(m); return; }
    const my = m.req; let opened = false;
    try { m.ws = new WebSocket(WS_BASES[m.wsBase % WS_BASES.length] + m.s.toLowerCase() + '@kline_' + m.iv); }
    catch (e) { m.wsFails++; miniPoll(m); return; }
    m.ws.onopen = () => { if (my !== m.req) return; opened = true; m.wsFails = 0; miniState(m, 'live'); };
    m.ws.onmessage = ev => {
      if (my !== m.req) return;
      let j; try { j = JSON.parse(ev.data); } catch (e) { return; }
      if (!j || !j.k) return;
      const k = parseWs(j.k); m.chart.updateLast(k);
      if (alertOn()) AD.alerts.tick(m.s, k.c);
      if (ptOn()) AD.paper.tick(m.s, k.c);
      miniHeadSoon(m);
    };
    m.ws.onclose = () => {
      if (my !== m.req || document.hidden) return;
      m.ws = null;
      if (!opened) { m.wsFails++; m.wsBase++; }
      if (m.wsFails >= 2) { miniPoll(m); return; }
      miniState(m, opened ? 'off' : 'conn');
      m.wsT = setTimeout(() => { if (my === m.req) { miniTail(m); miniLive(m); } }, opened ? 1500 : 3000);
    };
    m.ws.onerror = () => { /* onclose ardından gelir */ };
  }
  function miniPoll(m) {
    miniStop(m); miniState(m, 'poll');
    const my = m.req;
    const go = async () => { if (my !== m.req || document.hidden) return; await miniTail(m); miniHead(m); m.pollT = setTimeout(go, POLL_MS); };
    m.pollT = setTimeout(go, POLL_MS);
  }
  async function miniTail(m) {
    if (!m.chart.data.length) return;
    const my = m.req;
    try {
      const r = await AD.data.klines(m.s, m.iv, { limit: 100 });
      if (my === m.req) {
        m.chart.mergeTail(r.rows);
        if (r.rows.length) { const c = r.rows[r.rows.length - 1].c; if (alertOn()) AD.alerts.tick(m.s, c); if (ptOn()) AD.paper.tick(m.s, c); }
      }
    }
    catch (e) { /* sonra */ }
  }
  function miniStop(m) {
    if (m.ws) { m.ws.onclose = null; m.ws.onmessage = null; try { m.ws.close(); } catch (e) { /* kapalı */ } m.ws = null; }
    clearTimeout(m.wsT); clearTimeout(m.pollT); m.wsT = m.pollT = 0;
  }
  function mcSet(n) {
    if (!AD.owner || [1, 2, 4].indexOf(n) < 0) n = 1;
    if (n > 1 && tools && tools.isFull()) tools.setFull(false);
    mc.n = n;
    for (let i = 0; i < 3; i++) {
      const on = i < n - 1;
      if (on && !minis[i]) minis[i] = miniMake(i);
      const m = minis[i]; if (!m) continue;
      if (!on && m.tools && m.tools.isFull()) m.tools.setFull(false);
      m.card.hidden = !on;
      if (!on) miniStop(m);
      else if (!m.loaded) miniLoad(m);
      else {
        if (m.chart.data.length) m.chart.setDrawings(loadDraw(m.s));   // gizliyken öbür grafikte değişen çizimler
        if (!m.ws && !m.pollT && !AD.demoMode) { miniTail(m); miniLive(m); }
      }
    }
    const row = $('.term-row');
    if (row) { row.classList.toggle('mc-2', n === 2); row.classList.toggle('mc-4', n === 4); }
    document.body.classList.toggle('mc-on', n > 1);
    if (n > 1 && wlIsOpen() && wlInline) wlDlg().close();
    const b = document.querySelector('#gr-tools [data-act="x-mc"]');
    if (b) { b.setAttribute('aria-pressed', String(n > 1)); b.dataset.n = n > 1 ? String(n) : ''; }
    mcSave(); alertLines();
    if (ptOn()) AD.paper.redock();                                   // demo hesap penceresi yeni düzene göre yerleşir
    if (n <= 1) { const r2 = $('.term-row'); if (r2) r2.style.removeProperty('--mc-h'); }
    fit();
    setTimeout(fit, 80);
  }
  // çoklu grafikte hücre yüksekliği: geniş ekranda ekranı doldurur (4 grafikte iki sıra), telefonda alt alta
  function mcFit() {
    const row = $('.term-row'); if (!row) return;
    const wide = window.innerWidth >= 900;
    const top = row.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
    const avail = window.innerHeight - top - 12, rows = wide && mc.n === 4 ? 2 : 1;
    const h = wide ? Math.max(300, Math.floor((avail - (rows - 1) * 10) / rows)) : Math.max(380, Math.round(window.innerHeight * 0.7));
    if (row.style.getPropertyValue('--mc-h') !== h + 'px') row.style.setProperty('--mc-h', h + 'px');
    const w = $('#gr-cv'); if (w && w.style.height) w.style.height = '';
  }
  function mcMenu(btn) {
    let m = document.getElementById('mc-menu');
    if (m) { m.remove(); return; }
    m = document.createElement('div'); m.id = 'mc-menu'; m.className = 'mc-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', t('mc.btn'));
    m.innerHTML = [1, 2, 4].map(n => '<button type="button" role="menuitemradio" aria-checked="' + (mc.n === n) + '" data-mcn="' + n + '">' + MC_IC[n] + '<span>' + AD.esc(t(MC_T[n])) + '</span></button>').join('');
    document.body.appendChild(m);
    const r = btn.getBoundingClientRect(), w = m.offsetWidth || 180, h = m.offsetHeight || 150;
    m.style.left = Math.round(Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2))) + 'px';
    m.style.top = Math.round(r.bottom + 6 + h > window.innerHeight ? Math.max(6, r.top - h - 6) : r.bottom + 6) + 'px';
    const close = () => { m.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', esc, true); };
    const off = e => { if (!m.contains(e.target) && !btn.contains(e.target)) close(); };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); btn.focus(); } };
    m.addEventListener('click', e => { const b = e.target.closest('[data-mcn]'); if (b) { close(); mcSet(+b.dataset.mcn); } });
    setTimeout(() => { document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', esc, true); }, 0);
    const first = m.querySelector('[aria-checked="true"]') || m.querySelector('button'); if (first) first.focus();
  }

  /* ---------------- ekran görüntüsü ---------------- */
  function snap() {
    const label = pairLabel(st.sym) + ' · ' + t(IVS.find(x => x[0] === st.iv)[1]) + ' · ' + AD.fixDate(new Date().toLocaleString(AD.fmtLocale || AD.locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
    const c = chart.snapshot(label);
    if (!c) return;
    c.toBlob(blob => {
      if (!blob) return;
      const name = 'altin-dusunce-' + base(st.sym).toLowerCase() + '-' + st.iv + '.png';
      const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer:coarse)').matches) {
        navigator.share({ files: [file], title: pairLabel(st.sym) }).catch(() => {});
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      status(t('gr.snapOk'));
    }, 'image/png');
  }

  /* ---------------- uygulama olarak yükleme ---------------- */
  let installEvt = null;
  function installUI() {
    const box = $('#gr-install');
    const standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
    if (standalone) { box.hidden = true; return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
    box.hidden = !(installEvt || ios);
    $('#gr-install-btn').hidden = !installEvt;
    $('#gr-install-ios').hidden = !(ios && !installEvt);
  }
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; installUI(); });
  window.addEventListener('appinstalled', () => { installEvt = null; installUI(); });

  /* ---------------- grafik ekranı doldursun (tam ekranda CSS yeter) ---------------- */
  let fitT = 0;
  function fit() {
    if (mc.n > 1) { mcFit(); return; }
    const wrap = $('#gr-cv'), card = $('#gr-card');
    if (!wrap || !card) return;
    if (card.classList.contains('is-full')) { wrap.style.height = ''; return; }
    const top = wrap.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
    const foot = $('#gr-status') ? $('#gr-status').offsetHeight + 18 : 30;
    // alçak ekranda (yan çevrilmiş telefon) grafik en fazla bir ekran boyu olur; sayfa kaydırılınca tamamı görünür
    const min = Math.min(window.innerWidth < 700 ? 340 : 380, window.innerHeight - 16);
    const h = Math.max(min, Math.round(window.innerHeight - top - foot));
    if (Math.abs((parseFloat(wrap.style.height) || 0) - h) > 1) wrap.style.height = h + 'px';
  }
  const fitSoon = () => { clearTimeout(fitT); fitT = setTimeout(fit, 60); };
  /* Telefon yan çevrilince grafik kendiliğinden tam ekran olur (dik tutunca geri döner); elle çıkılırsa bir dahaki çevirmeye kadar zorlanmaz */
  let autoFull = false;
  const LAND = window.matchMedia ? matchMedia('(orientation: landscape) and (max-height: 520px) and (pointer: coarse)') : null;
  function landscape() {
    if (!LAND || !tools) return;
    const apply = () => {
      if (LAND.matches) { if (!tools.isFull()) { tools.setFull(true); autoFull = true; } }
      else if (autoFull) { autoFull = false; if (tools.isFull()) tools.setFull(false); }
    };
    if (LAND.addEventListener) LAND.addEventListener('change', apply); else if (LAND.addListener) LAND.addListener(apply);
    apply();
  }
  function applyPrefs(v) {
    if (!chart) return;
    allCharts().forEach(x => { x.c.o.rightPad = PAD[v.space] != null ? PAD[v.space] : PAD.m; x.c.o.utc = !!v.utc; x.c.req(); });
    fitSoon();
  }

  /* ---------------- kurulum ---------------- */
  function controls() {
    $('#gr-iv').innerHTML = IVS.map(([v, k]) => '<button type="button" data-iv="' + v + '" aria-pressed="' + (v === st.iv) + '">' + AD.esc(t(k)) + '</button>').join('');
    $('#gr-type').innerHTML = TYPES.map(([v, k]) => '<option value="' + v + '"' + (v === st.type ? ' selected' : '') + '>' + AD.esc(t(k)) + '</option>').join('');
  }
  AD.ready(() => {
    if (!$('#gr-chart')) return;
    controls();
    const pf = AD.appSettings ? AD.appSettings.get() : {};
    // dokunmatikte grafiğin üstündeki bütün dokunuşlar grafiğindir: tek parmakla her yöne kaydırma, fiyat ölçeğini doğrudan sürükleme, çizim.
    // Sayfa, grafiğin dışından (üstteki düğmeler, alttaki yazılar) kaydırılır.
    chart = new AD.Chart($('#gr-chart'), { space: 8, rightPad: PAD[pf.space] != null ? PAD[pf.space] : PAD.m, utc: !!pf.utc, wheelZoom: true, touchAll: true, countdown: true, type: st.type, onNeedMore: loadMore,
      onCut: i => { if (rp.on && rp.pick) rpCutAt(i); }, onLineDrag: lineDrag, onLineTap: lineTap });
    // sahip modunda: zamanı geri alma (ücretli sürümün özellikleri sahibe açık)
    const own = AD.owner === true;
    pf0 = pf;
    const extra = own ? [{ act: 'rp', icon: 'history', title: t('rp.btn') }, { act: 'al', icon: 'bell', title: t('al.btn') }, { act: 'mc', icon: 'grid', title: t('mc.btn') }]
      .concat(AD.paper ? [{ act: 'pt', icon: 'wallet', title: t('pt.title') }] : []) : null;
    tools = AD.chartTools(chart, { bar: $('#gr-tools'), wrap: $('#gr-cv'), full: $('#gr-card'), panel: true, undo: true, onSnap: snap, storeKey: 'ad.term.ind', onDraw: saveDraw,
      extra, onExtra: (act, btn) => {
        if (act === 'rp') rpToggle(); else if (act === 'al' && alertOn()) AD.alerts.open(st.sym, livePx()); else if (act === 'mc') mcMenu(btn);
        else if (act === 'pt' && ptOn()) { if (AD.paper.isOpen()) document.getElementById('pt-sheet').close(); else AD.paper.open(); }
      },
      onLineAlarm: own && AD.alerts ? p => AD.alerts.open(st.sym, livePx(), p) : null,
      unit: () => base(st.sym), livePx: () => livePx(), onPosTrade: own && AD.paper ? v => AD.paper.fromPos(st.sym, v, livePx()) : null,
      onSettings: AD.appSettings ? () => AD.appSettings.open() : null, onFull: on => { if (!on) autoFull = false; wlOnFull(on); fit(); } });
    if (own) { const a = $('#gr-soon'), b = $('#gr-own'); if (a) a.hidden = true; if (b) b.hidden = false; }
    if (alertOn()) AD.alerts.init({ onChange: alertLines });
    if (ptOn()) AD.paper.init({ onChange: alertLines, sym: () => st.sym, px: () => livePx(), onPick: s => pickSym(s) });
    landscape();
    document.addEventListener('ad:prefs', e => applyPrefs(e.detail || {}));
    fit();
    window.addEventListener('resize', fitSoon);
    window.addEventListener('orientationchange', fitSoon);
    if (window.ResizeObserver) { const ro = new ResizeObserver(fitSoon); [$('.hd'), $('.term-top'), $('#gr-err')].forEach(el => { if (el) ro.observe(el); }); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSoon);
    $('#gr-iv').addEventListener('click', e => {
      const b = e.target.closest('[data-iv]'); if (!b || b.dataset.iv === st.iv) return;
      const resume = rpCut() ? rp.now : 0;                          // geri alırken: yeni zaman diliminde aynı andan sürer
      st.iv = b.dataset.iv; save();
      $('#gr-iv').querySelectorAll('[data-iv]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.iv === st.iv)));
      load(resume);
    });
    $('#gr-type').addEventListener('change', e => { st.type = e.target.value; chart.setType(st.type); save(); });
    $('#gr-sym-btn').addEventListener('click', openSym);
    $('#gr-q').addEventListener('input', e => { $('#gr-sym-list').innerHTML = symItems(e.target.value); });
    $('#gr-q').addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();                                          // yoksa Enter, kapanınca odaklanan sembol düğmesine basar
      const first = $('#gr-sym-list').querySelector('[data-s]');
      if (first) pickSym(first.dataset.s);
    });
    $('#gr-sym-list').addEventListener('click', e => {
      const sb = e.target.closest('[data-star]'); if (sb) { wlToggle(sb.dataset.star); return; }
      const b = e.target.closest('[data-s]'); if (b) pickSym(b.dataset.s);
    });
    wlInit();
    const sh = $('#gr-sym-sheet');
    sh.querySelector('.sheet-close').addEventListener('click', () => sh.close());
    sh.addEventListener('click', e => { if (e.target === sh) sh.close(); });
    $('#gr-install-btn').addEventListener('click', async () => {
      if (!installEvt) return;
      installEvt.prompt();
      try { await installEvt.userChoice; } catch (e) { /* vazgeçti */ }
      installEvt = null; installUI();
    });
    installUI();
    // klavye: oklar kaydırır, + − yakınlaştırır, Ctrl+Z geri alır
    document.addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('input, textarea, select, dialog[open]')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); chart.stopMotion(); chart.offset += (e.key === 'ArrowLeft' ? 1 : -1) * Math.max(1, Math.round(40 / chart.space)); chart.req(); }
      else if (e.key === '+' || e.key === '=') chart.zoom(1.2);
      else if (e.key === '-' || e.key === '_') chart.zoom(1 / 1.2);
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); chart.undo(); }
    });
    // mumun kapanmasına kalan süre her saniye güncellensin
    cdT = setInterval(() => { if (chart && !document.hidden && chart.data.length && st.iv !== '1w') chart.req(); }, 1000);
    tickT = setInterval(() => { if (!document.hidden && !AD.demoMode) ticker(); }, 60000);
    document.addEventListener('ad:demo', () => { if (chart) { load(); minis.forEach(m => { if (m && !m.card.hidden) miniLoad(m); }); } });
    load();
    if (own && mc.n > 1) mcSet(mc.n);
  });
})();
