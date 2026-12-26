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
  const saveDraw = list => { if (!AD.store.set(DKEY + st.sym, list || [])) AD.store.set(DKEY + st.sym, (list || []).slice(-40)); };
  const parseWs = k => ({ t: +k.t, o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v, ct: +k.T, qv: +k.q, n: +k.n, tbb: +k.V, tbq: +k.Q });

  /* ---------------- durum satırı ---------------- */
  function setMode(m, extra) {
    mode = m;
    const box = $('#gr-state');
    const txt = { live: t('gr.live'), conn: t('gr.conn'), poll: t('gr.poll'), off: t('gr.off'), demo: t('demo.chip') }[m] || '';
    box.className = 'term-state is-' + m; box.title = txt;
    box.innerHTML = '<span class="live-dot' + (m === 'demo' ? ' demo' : m === 'live' ? '' : ' idle') + '"></span><span>' + AD.esc(txt) + '</span>';
    if (extra !== undefined) $('#gr-status').textContent = extra;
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
    const chg = lastTicker ? lastTicker.chg : null;
    const el = $('#gr-chg');
    el.textContent = chg == null ? '' : t('gr.chg') + ' ' + F.pct(chg);
    el.className = 'small ' + (chg == null ? '' : chg >= 0 ? 'up' : 'down');
    if (px != null) document.title = base(st.sym) + ' ' + F.price(px) + ' · ' + t('gr.h1') + ' · Altın Düşünce';
  }
  function headSoon() { if (!headT) headT = setTimeout(() => { headT = 0; head(); }, 250); }
  async function ticker() {
    try { const r = await AD.data.tickers([st.sym]); lastTicker = r.rows[0] || null; } catch (e) { /* başlık fiyatı mumdan gelir */ }
    head();
  }

  /* ---------------- veri ---------------- */
  async function load() {
    const my = ++req;
    stopLive();
    noMore = false; loadingMore = false;
    lastTicker = null;
    head();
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
    if (chart.data.length >= MAX_BARS) { noMore = true; status(t('gr.cap', { n: F.int(MAX_BARS) })); return; }
    const my = req, first = chart.data[0];
    loadingMore = true; status(t('gr.more'));
    try {
      const r = await AD.data.klines(st.sym, st.iv, { endTime: first.t - 1, limit: PAGE });
      if (my !== req) return;
      const rows = r.rows.filter(k => k.t < first.t);
      if (rows.length) chart.prependData(rows);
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
      chart.updateLast(parseWs(j.k));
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
      if (my === req) chart.mergeTail(r.rows);
    } catch (e) { if (mode === 'poll') setMode('off'); }
  }
  document.addEventListener('visibilitychange', () => {
    if (!chart || AD.demoMode) return;
    if (document.hidden) stopLive();
    else if (chart.data.length) { refreshTail(); startLive(); ticker(); }
  });

  /* ---------------- sembol seçimi ---------------- */
  function symItems(q) {
    const Q = (q || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const rows = LIST.filter(s => !Q || s.indexOf(Q) >= 0 || (AD.asset(s).name || '').toUpperCase().indexOf(Q) >= 0);
    const byS = {}; (symRows || []).forEach(r => { byS[r.s] = r; });
    let html = rows.map(s => {
      const r = byS[s], a = AD.asset(s);
      return '<button type="button" class="sym-row" data-s="' + s + '"' + (s === st.sym ? ' aria-current="true"' : '') + '><span class="sym-n"><b>' + AD.esc(pairLabel(s)) + '</b><span class="small dim">' + AD.esc(a.proxy ? t('asset.paxg') : AD.assets.some(x => x.s === s) ? a.name : '') + '</span></span>' +
        (r ? '<span class="sym-p"><span class="num">' + AD.esc(F.price(r.price)) + '</span><span class="small ' + (r.chg >= 0 ? 'up' : 'down') + '">' + AD.esc(F.pct(r.chg)) + '</span></span>' : '') + '</button>';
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
    const d = $('#gr-sym-sheet'); if (d.open) d.close();
    if (s === st.sym && chart.data.length) return;
    chart.setTool(null);
    st.sym = s; load();                                            // yalnızca veri gelirse kaydedilir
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
    const wrap = $('#gr-cv'), card = $('#gr-card');
    if (!wrap || !card) return;
    if (card.classList.contains('is-full')) { wrap.style.height = ''; return; }
    const top = wrap.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0);
    const foot = $('#gr-status') ? $('#gr-status').offsetHeight + 18 : 30;
    const h = Math.max(window.innerWidth < 700 ? 340 : 380, Math.round(window.innerHeight - top - foot));
    if (Math.abs((parseFloat(wrap.style.height) || 0) - h) > 1) wrap.style.height = h + 'px';
  }
  const fitSoon = () => { clearTimeout(fitT); fitT = setTimeout(fit, 60); };
  function applyPrefs(v) {
    if (!chart) return;
    chart.o.rightPad = PAD[v.space] != null ? PAD[v.space] : PAD.m;
    chart.o.utc = !!v.utc;
    fitSoon(); chart.req();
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
    chart = new AD.Chart($('#gr-chart'), { space: 8, rightPad: PAD[pf.space] != null ? PAD[pf.space] : PAD.m, utc: !!pf.utc, wheelZoom: true, touchAll: true, countdown: true, type: st.type, onNeedMore: loadMore });
    tools = AD.chartTools(chart, { bar: $('#gr-tools'), wrap: $('#gr-cv'), full: $('#gr-card'), tools: ['h', 't', 'ray', 'rect', 'fib'], undo: true, onSnap: snap, storeKey: 'ad.term.ind', onDraw: saveDraw,
      onSettings: AD.appSettings ? () => AD.appSettings.open() : null, onFull: () => fit() });
    document.addEventListener('ad:prefs', e => applyPrefs(e.detail || {}));
    fit();
    window.addEventListener('resize', fitSoon);
    window.addEventListener('orientationchange', fitSoon);
    if (window.ResizeObserver) { const ro = new ResizeObserver(fitSoon); [$('.hd'), $('.term-top'), $('#gr-err')].forEach(el => { if (el) ro.observe(el); }); }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitSoon);
    $('#gr-iv').addEventListener('click', e => {
      const b = e.target.closest('[data-iv]'); if (!b || b.dataset.iv === st.iv) return;
      st.iv = b.dataset.iv; save();
      $('#gr-iv').querySelectorAll('[data-iv]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.iv === st.iv)));
      load();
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
    $('#gr-sym-list').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) pickSym(b.dataset.s); });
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
    document.addEventListener('ad:demo', () => { if (chart) load(); });
    load();
  });
})();
