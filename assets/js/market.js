/* Altın Düşünce — piyasa ekranı */
(function () {
  'use strict';
  const AD = window.AD, F = AD.fmt, $ = AD.$, cfg = AD.config, t = AD.t;
  const SYMS = AD.assets.map(a => a.s);
  const st = { t: {}, d: {}, tres: null, tab: AD.store.get('ad.market.tab', 'tumu') };
  const activity = s => { const x = st.t[s], d = st.d[s]; return x && d && d.avg7 ? x.qvol / d.avg7 : null; };
  const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '#');

  /* ---------- Varlık kartları ---------- */
  function cardHTML(a) {
    const x = st.t[a.s], d = st.d[a.s] || {};
    if (!x) {
      return '<article class="card asset"><div class="asset-head"><span class="coin k">' + AD.esc(a.b) + '</span><div><b>' + AD.esc(AD.assetName(a)) +
        '</b><div class="small dim">' + AD.esc(t('mk.noAsset')) + '</div></div></div></article>';
    }
    const act = activity(a.s);
    const actCls = act == null ? '' : act >= 1.5 ? 'v-hot' : act <= 0.7 ? 'v-calm' : '';
    const actTitle = act == null ? '' : act >= 1.5 ? ' title="' + AD.esc(t('mk.hot')) + '"' : act <= 0.7 ? ' title="' + AD.esc(t('mk.calm')) + '"' : '';
    const tk = d.taker, wait = d.err ? '—' : '…';
    return '<article class="card asset mk-asset" data-s="' + a.s + '">' +
      '<div class="asset-head"><span class="coin' + (a.proxy ? '' : ' k') + '">' + AD.esc(a.b) + '</span>' +
      '<div><b>' + AD.esc(AD.assetName(a)) + '</b><div class="small dim">' + (a.proxy ? AD.q('paxg', t('mk.spotNo')) : AD.esc(a.b) + '/USDT') + '</div></div>' +
      '<div class="sp">' + (d.closes ? AD.spark(d.closes) : '<div class="skel" style="height:30px"></div>') + '</div>' +
      '<div class="r"><div class="price">' + F.price(x.price) + '</div><span class="chip ' + (x.chg >= 0 ? 'chip-up' : 'chip-down') + '">' + F.pct(x.chg) + '</span></div></div>' +
      '<div class="asset-m">' +
      '<div><span class="label">' + AD.q('qvol', t('mk.lblVol')) + '</span><b>' + F.usdCompact(x.qvol) + '</b></div>' +
      '<div><span class="label">' + AD.q('range', t('mk.lblRange')) + '</span><b>' + F.pct(x.range, 2, false) + '</b></div>' +
      '<div><span class="label">' + AD.q('activity', t('mk.lblAct')) + '</span><b class="' + actCls + '"' + actTitle + '>' + (act == null ? wait : F.x(act)) + '</b></div>' +
      '<div><span class="label">' + AD.q('taker', t('mk.lblTaker')) + '</span><b>' + (tk == null ? wait : F.pct(tk, 1, false)) + '</b>' +
      (tk == null ? '' : '<div class="split" aria-hidden="true"><i style="width:' + (tk * 100).toFixed(1) + '%"></i></div>') + '</div>' +
      '</div>' +
      '<div class="row"><button type="button" class="btn btn-sm btn-glass" data-chart="' + a.s + '">' + AD.esc(t('mk.openChart')) + '</button>' +
      '<a class="btn btn-sm btn-dark" href="lab.html#' + a.s + '">' + AD.esc(t('mk.toLab')) + '</a></div>' +
      '</article>';
  }
  function renderList() {
    const el = $('#mk-list');
    if (st.tab === 'gumus') {
      el.innerHTML = '<div class="card"><h3>' + AD.esc(t('mk.silverT')) + '</h3><p class="muted" style="margin:0">' + AD.esc(t('mk.silverD')) + '</p></div>';
      return;
    }
    if (!st.tres) return;
    el.innerHTML = AD.assets.filter(a => st.tab === 'tumu' || a.cat === st.tab).map(cardHTML).join('');
    fitMetrics();
  }
  /* Dar ekranda 4 sütunlu gösterge satırına uzun etiketler (ör. "Волатильность") sığmazsa 2 sütuna geç */
  function fitMetrics() {
    const el = $('#mk-list'); if (!el) return;
    el.classList.remove('m2'); el.classList.add('measuring');
    const tight = AD.$$('.asset-m > div', el).some(d => d.scrollWidth > d.clientWidth + 1);
    el.classList.remove('measuring');
    el.classList.toggle('m2', tight);
  }
  let fitT = 0;
  window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fitMetrics, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitMetrics);   // yazı tipi yüklenince genişlik değişebilir

  /* ---------- Sıralamalar ---------- */
  function bars(items, fmt) {
    if (!items.length) return '<p class="muted small" style="margin:0">' + AD.esc(t('c.calc')) + '</p>';
    const max = Math.max.apply(null, items.map(x => x.v)) || 1;
    return '<div class="bars">' + items.map(x =>
      '<div class="bar-row"><b>' + AD.esc(x.a.b) + '</b><div class="bar-track"><div class="bar-fill" style="width:' + Math.max(3, x.v / max * 100).toFixed(1) + '%"></div></div><span class="v">' + fmt(x.v) + '</span></div>'
    ).join('') + '</div>';
  }
  function renderRanks() {
    const rows = AD.assets.filter(a => st.t[a.s]);
    const range = rows.map(a => ({ a, v: st.t[a.s].range })).filter(x => x.v != null).sort((p, q) => q.v - p.v).slice(0, 5);
    const act = rows.map(a => ({ a, v: activity(a.s) })).filter(x => x.v != null).sort((p, q) => q.v - p.v).slice(0, 5);
    $('#rk-range').innerHTML = '<h3>' + AD.q('range', t('mk.rkRange')) + '</h3><p class="small dim" style="margin:-4px 0 12px">' + AD.esc(t('mk.rkRangeSub')) + '</p>' + bars(range, v => F.pct(v, 2, false));
    $('#rk-act').innerHTML = '<h3>' + AD.q('activity', t('mk.rkAct')) + '</h3><p class="small dim" style="margin:-4px 0 12px">' + AD.esc(t('mk.rkActSub')) + '</p>' + bars(act, F.x);
  }
  function renderSrc() {
    const r = st.tres;
    $('#mk-src').innerHTML = (r ? AD.sourceChip(r, 'Binance spot') : '') +
      (r && !r.demo ? '<span class="small dim">' + AD.esc(t('mk.updated', { t: F.time(r.at) })) + '</span>' : '') +
      '<button type="button" class="btn btn-sm btn-dark" id="mk-refresh">' + AD.esc(t('mk.refresh')) + '</button>';
    $('#mk-refresh').addEventListener('click', () => { loadTickers(); loadDetails(); });
  }

  /* ---------- Veri ---------- */
  async function loadTickers() {
    try {
      const r = await AD.data.tickers(SYMS);
      r.rows.forEach(x => { st.t[x.s] = x; });
      st.tres = r;
      AD.renderTicker(r.rows);
      renderList(); renderRanks(); renderSrc();
    } catch (e) {
      if (!st.tres) {
        AD.errorBox($('#mk-list'), e, () => { loadTickers().then(loadDetails); loadFng(); });
        ['#rk-range', '#rk-act'].forEach(id => { const h = $(id).querySelector('h3'); $(id).innerHTML = (h ? h.outerHTML : '') + '<p class="muted small" style="margin:0">' + AD.esc(t('mk.rkWait')) + '</p>'; });
      }
    }
  }
  async function loadDetails() {
    const queue = SYMS.slice();
    const work = async () => {
      while (queue.length) {
        const s = queue.shift();
        try {
          const res = await Promise.all([AD.data.klines(s, '1h', { limit: 24 }), AD.data.klines(s, '1d', { limit: 8 })]);
          const h = res[0].rows, d = res[1].rows;
          const qv = h.reduce((x, k) => x + k.qv, 0), tb = h.reduce((x, k) => x + k.tbq, 0);
          const prev = d.slice(0, -1).slice(-7);
          st.d[s] = { closes: h.map(k => k.c), taker: qv > 0 ? tb / qv : null, avg7: prev.length ? prev.reduce((x, k) => x + k.qv, 0) / prev.length : null };
        } catch (e) { st.d[s] = Object.assign({}, st.d[s], { err: true }); }
      }
    };
    await Promise.all([work(), work(), work(), work()]);
    renderList(); renderRanks();
  }

  /* ---------- Korku ve Açgözlülük ---------- */
  function gauge(v) {
    const cx = 130, cy = 120, r = 96;
    const ang = x => 180 - x * 1.8;
    const pt = (a, rr) => [cx + rr * Math.cos(a * Math.PI / 180), cy - rr * Math.sin(a * Math.PI / 180)];
    const arc = (v0, v1, col) => {
      const p0 = pt(ang(v0), r), p1 = pt(ang(v1), r);
      return '<path d="M' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' A' + r + ' ' + r + ' 0 0 1 ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + '" stroke="' + col + '" stroke-width="16" stroke-linecap="round" fill="none"/>';
    };
    const n = pt(ang(v), r - 22);
    return '<svg class="gauge" viewBox="0 0 260 140" role="img" aria-label="' + v + '/100" dir="ltr">' +
      arc(1, 23.5, '#e04747') + arc(26.5, 43.5, '#ff9a3d') + arc(46.5, 53.5, '#8d99af') + arc(56.5, 73.5, '#9fe0a8') + arc(76.5, 99, '#40de9a') +
      '<line x1="' + cx + '" y1="' + cy + '" x2="' + n[0].toFixed(1) + '" y2="' + n[1].toFixed(1) + '" stroke="#ffe39b" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="#ffe39b"/></svg>';
  }
  async function loadFng() {
    const box = $('#mk-fng');
    try {
      const r = await AD.data.fng(30), rows = r.rows, now = rows[0];
      const h = (i, k) => rows[i] ? '<div><span class="dim">' + AD.esc(t(k)) + '</span><b>' + rows[i].value + '</b></div>' : '';
      box.innerHTML = '<div class="spread"><h3 style="margin:0">' + AD.q('fng', t('mk.fng')) + '</h3>' + (r.demo ? '<span class="chip chip-warn">' + AD.esc(t('demo.chip')) + '</span>' : '') + '</div>' +
        gauge(now.value) +
        '<div style="text-align:center;margin-top:-6px"><span class="price">' + now.value + '</span> <span class="muted">' + AD.esc(AD.fngName(now.cls)) + '</span></div>' +
        '<div class="fng-hist">' + h(1, 'mk.yday') + h(7, 'mk.week') + h(29, 'mk.month') + '</div>' +
        '<p class="small dim" style="margin:10px 0 0">' + (r.demo ? AD.esc(t('mk.fngDemo'))
          : AD.esc(t('c.source')) + ': <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener">Alternative.me Crypto Fear &amp; Greed Index</a>. ' + AD.esc(t('mk.fngNote'))) + '</p>';
    } catch (e) {
      box.innerHTML = '<h3>' + AD.esc(t('mk.fng')) + '</h3><p class="muted small" style="margin:0">' + AD.esc(t('mk.fngErr')) + '</p>';
    }
  }

  /* ---------- Haberler ---------- */
  async function loadNews() {
    const el = $('#mk-news');
    try {
      const j = await AD.data.news();
      const items = (j.items || []).slice(0, 14);
      if (!items.length) { el.innerHTML = '<div class="card"><p class="muted" style="margin:0">' + AD.esc(t('mk.newsEmpty')) + '</p></div>'; return; }
      el.innerHTML = items.map(n => {
        const ts = Date.parse(n.time);
        return '<a class="news-item" href="' + AD.esc(safeUrl(n.link)) + '" target="_blank" rel="noopener nofollow"><b>' + AD.esc(n.title) + '</b>' +
          '<span class="news-meta"><span>' + AD.esc(n.source) + '</span><span>·</span><span>' + (isFinite(ts) ? AD.esc(F.ago(ts)) : '') + '</span>' +
          (n.tags || []).map(x => '<span class="chip">' + AD.esc(x) + '</span>').join('') + '</span></a>';
      }).join('') + (j.updated ? '<p class="small dim" style="margin:4px 0 0">' + AD.esc(t('mk.newsUpd', { t: F.date(Date.parse(j.updated)) + ' ' + F.hm(Date.parse(j.updated)) })) + '</p>' : '');
    } catch (e) {
      el.innerHTML = '<p class="muted small">' + AD.esc(t('mk.newsErr')) + '</p>';
    }
  }

  /* ---------- Grafik penceresi ---------- */
  let dlgChart = null, dlgTools = null, dlgSym = null;
  const DKEY = 'ad.term.draw.';                                     // grafik sayfasının çizim anahtarı
  async function loadChart(iv) {
    AD.$$('#mk-iv [data-iv]').forEach(b => b.classList.toggle('btn-glass', b.dataset.iv === iv));
    dlgChart.setData([]); dlgChart.setTool(null); dlgChart.setDrawings([]);
    $('#mk-dialog-src').innerHTML = '';
    try {
      $('#mk-to-chart').href = 'grafik.html#' + dlgSym + '-' + iv;
      const k = await AD.data.klines(dlgSym, iv, { limit: 300 });
      dlgChart.setData(k.rows); dlgChart.resetView();
      $('#mk-dialog-src').innerHTML = AD.sourceChip(k);
    } catch (e) { $('#mk-dialog-src').innerHTML = '<span class="chip chip-down">' + AD.esc(t('err.live')) + '</span>'; }
  }
  function openChart(s) {
    dlgSym = s;
    const a = AD.asset(s), d = $('#mk-dialog');
    $('#mk-dialog-title').textContent = AD.assetName(a) + ' · ' + a.b + '/USDT';
    $('#mk-to-lab').href = 'lab.html#' + s;
    $('#mk-to-chart').href = 'grafik.html#' + s;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    if (!dlgChart) {
      dlgChart = new AD.Chart($('#mk-chart'), { space: 8, touchAll: true });   // grafiğin üstünde bütün dokunuşlar grafiğin; pencere dışarıdan kaydırılır
      // grafik sayfasındaki aynı çizim araçları penceresi ve favori çubuğu; çizimler grafik sayfasıyla ortak saklanır (aynı sembolde ikisinde de görünür)
      dlgTools = AD.chartTools(dlgChart, { bar: $('#mk-tools'), wrap: $('#mk-cv'), full: d, panel: true, undo: true, unit: () => AD.asset(dlgSym || 'BTCUSDT').b,
        onDraw: list => { if (!AD.store.set(DKEY + dlgSym, list || [])) AD.store.set(DKEY + dlgSym, (list || []).slice(-40)); } });
      d.addEventListener('close', () => { dlgTools.setFull(false); dlgChart.setTool(null); });
    }
    dlgChart.setDrawings(AD.store.get(DKEY + s, []));
    loadChart('1h');
  }

  AD.tickerManaged = true;
  /* ---------- Seans şeridi: şu an hangi büyük piyasa açık (ayrıntı: Piyasa saatleri sayfası) ---------- */
  function renderSess() {
    const el = $('#mk-sess-txt'), S = AD.sessions; if (!el || !S) return;
    const now = Date.now(), open = S.openAt(now);
    el.innerHTML = open.length ? '<span class="dim">' + AD.esc(t('hx.mkOpen')) + '</span> ' + open.map(x => '<b style="--c:' + x.def.col + '"><i aria-hidden="true"></i>' + AD.esc(t('hx.' + x.id)) + '</b>').join('')
      : '<span>' + AD.esc(t(S.fxOpen(now) ? 'hx.none' : 'hx.mkClosed')) + '</span>';
  }

  AD.ready(() => {
    renderSess(); setInterval(() => { if (!document.hidden) renderSess(); }, 60000);
    const tabEl = $('#tab-' + st.tab); if (tabEl) tabEl.checked = true; else st.tab = 'tumu';
    AD.$$('input[name=mk-tab]').forEach(r => r.addEventListener('change', () => { st.tab = r.value; AD.store.set('ad.market.tab', st.tab); renderList(); }));
    $('#mk-list').innerHTML = SYMS.slice(0, 6).map(() => '<div class="card"><p class="skel" style="height:190px;margin:0"></p></div>').join('');
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-chart]');
      if (b) openChart(b.dataset.chart);
      const iv = e.target.closest && e.target.closest('[data-iv]');
      if (iv && dlgSym) loadChart(iv.dataset.iv);
      if (e.target.closest && e.target.closest('[data-close]')) $('#mk-dialog').close();
    });
    $('#mk-dialog').addEventListener('click', e => { if (e.target.id === 'mk-dialog') e.target.close(); });
    loadTickers().then(loadDetails);
    loadFng(); loadNews();
    setInterval(() => { if (document.visibilityState === 'visible') loadTickers(); }, cfg.refreshTickers * 1000);
    setInterval(() => { if (document.visibilityState === 'visible') loadDetails(); }, cfg.refreshDetails * 1000);
    setInterval(() => { if (document.visibilityState === 'visible') loadFng(); }, 30 * 60 * 1000);
  });
})();
