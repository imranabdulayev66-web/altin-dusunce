/* Altın Düşünce — piyasa ekranı */
(function () {
  'use strict';
  const AD = window.AD, F = AD.fmt, $ = AD.$, cfg = AD.config;
  const SYMS = AD.assets.map(a => a.s);
  const st = { t: {}, d: {}, tres: null, tab: AD.store.get('ad.market.tab', 'tumu') };

  const activity = s => { const t = st.t[s], d = st.d[s]; return t && d && d.avg7 ? t.qvol / d.avg7 : null; };
  const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '#');

  /* ---------- Varlık kartları ---------- */
  function cardHTML(a) {
    const t = st.t[a.s], d = st.d[a.s] || {};
    if (!t) {
      return '<article class="card asset"><div class="asset-head"><span class="coin k">' + AD.esc(a.b) + '</span><div><b>' + AD.esc(a.name) +
        '</b><div class="small dim">Bu varlık için veri alınamadı</div></div></div></article>';
    }
    const act = activity(a.s);
    const actCls = act == null ? '' : act >= 1.5 ? 'v-hot' : act <= 0.7 ? 'v-calm' : '';
    const actTitle = act == null ? '' : act >= 1.5 ? ' title="Normalden yoğun"' : act <= 0.7 ? ' title="Normalden sakin"' : '';
    const tk = d.taker;
    const wait = d.err ? '—' : '…';
    return '<article class="card asset mk-asset" data-s="' + a.s + '">' +
      '<div class="asset-head"><span class="coin' + (a.proxy ? '' : ' k') + '">' + AD.esc(a.b) + '</span>' +
      '<div><b>' + AD.esc(a.name) + '</b><div class="small dim">' + (a.proxy ? AD.q('paxg', 'spot altın değil') : AD.esc(a.b) + '/USDT') + '</div></div>' +
      '<div class="sp">' + (d.closes ? AD.spark(d.closes) : '<div class="skel" style="height:30px"></div>') + '</div>' +
      '<div class="r"><div class="price">' + F.price(t.price) + '</div><span class="chip ' + (t.chg >= 0 ? 'chip-up' : 'chip-down') + '">' + F.pct(t.chg) + '</span></div></div>' +
      '<div class="asset-m">' +
      '<div><span class="label">' + AD.q('qvol', 'Hacim') + '</span><b>' + F.usdCompact(t.qvol) + '</b></div>' +
      '<div><span class="label">' + AD.q('range', 'Oynaklık') + '</span><b>' + F.pct(t.range, 2, false) + '</b></div>' +
      '<div><span class="label">' + AD.q('activity', 'Aktivite') + '</span><b class="' + actCls + '"' + actTitle + '>' + (act == null ? wait : F.x(act)) + '</b></div>' +
      '<div><span class="label">' + AD.q('taker', 'Alıcılar') + '</span><b>' + (tk == null ? wait : F.pct(tk, 1, false)) + '</b>' +
      (tk == null ? '' : '<div class="split" aria-hidden="true"><i style="width:' + (tk * 100).toFixed(1) + '%"></i></div>') + '</div>' +
      '</div>' +
      '<div class="row"><button type="button" class="btn btn-sm btn-ghost" data-chart="' + a.s + '">Grafiği aç</button>' +
      '<a class="btn btn-sm btn-dark" href="lab.html#' + a.s + '">Lab\'de pratik yap</a></div>' +
      '</article>';
  }

  function renderList() {
    const el = $('#mk-list');
    if (st.tab === 'gumus') {
      el.innerHTML = '<div class="card"><h3>Gümüş verisi yakında</h3><p class="muted" style="margin:0">Gümüş (XAGUSD) için lisansı uygun bir veri kaynağı seçilince bu sekme dolacak.</p></div>';
      return;
    }
    if (!st.tres) return;
    el.innerHTML = AD.assets.filter(a => st.tab === 'tumu' || a.cat === st.tab).map(cardHTML).join('');
  }

  /* ---------- Sıralamalar ---------- */
  function bars(items, fmt) {
    if (!items.length) return '<p class="muted small" style="margin:0">Hesaplanıyor…</p>';
    const max = Math.max.apply(null, items.map(x => x.v)) || 1;
    return '<div class="bars">' + items.map(x =>
      '<div class="bar-row"><b>' + AD.esc(x.a.b) + '</b><div class="bar-track"><div class="bar-fill" style="width:' + Math.max(3, x.v / max * 100).toFixed(1) + '%"></div></div><span class="v">' + fmt(x.v) + '</span></div>'
    ).join('') + '</div>';
  }
  function renderRanks() {
    const rows = AD.assets.filter(a => st.t[a.s]);
    const range = rows.map(a => ({ a, v: st.t[a.s].range })).filter(x => x.v != null).sort((p, q) => q.v - p.v).slice(0, 5);
    const act = rows.map(a => ({ a, v: activity(a.s) })).filter(x => x.v != null).sort((p, q) => q.v - p.v).slice(0, 5);
    $('#rk-range').innerHTML = '<h3>' + AD.q('range', 'En oynak 5') + '</h3><p class="small dim" style="margin:-4px 0 12px">Son 24 saatte en düşükten en yükseğe fark</p>' + bars(range, v => F.pct(v, 2, false));
    $('#rk-act').innerHTML = '<h3>' + AD.q('activity', 'Normalden en yoğun 5') + '</h3><p class="small dim" style="margin:-4px 0 12px">24s hacim ÷ önceki 7 günün ortalaması</p>' + bars(act, F.x);
  }

  function renderSrc() {
    const r = st.tres;
    $('#mk-src').innerHTML = (r ? AD.sourceChip(r, 'Binance spot') : '') +
      (r && !r.demo ? '<span class="small dim">Güncelleme: ' + F.time(r.at) + ' · her ' + cfg.refreshTickers + ' sn</span>' : '') +
      '<button type="button" class="btn btn-sm btn-dark" id="mk-refresh">Yenile</button>';
    $('#mk-refresh').addEventListener('click', () => { loadTickers(); loadDetails(); });
  }

  /* ---------- Veri yükleme ---------- */
  async function loadTickers() {
    try {
      const r = await AD.data.tickers(SYMS);
      r.rows.forEach(t => { st.t[t.s] = t; });
      st.tres = r;
      renderList(); renderRanks(); renderSrc();
    } catch (e) {
      if (!st.tres) {
        AD.errorBox($('#mk-list'), e, () => { loadTickers().then(loadDetails); loadFng(); });
        ['#rk-range', '#rk-act'].forEach(id => { const h = $(id).querySelector('h3'); $(id).innerHTML = (h ? h.outerHTML : '') + '<p class="muted small" style="margin:0">Veri gelince burada sıralanacak.</p>'; });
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
          st.d[s] = {
            closes: h.map(k => k.c),
            taker: qv > 0 ? tb / qv : null,
            avg7: prev.length ? prev.reduce((x, k) => x + k.qv, 0) / prev.length : null
          };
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
      return '<path d="M' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' A' + r + ' ' + r + ' 0 0 1 ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + '" stroke="' + col + '" stroke-width="16" fill="none"/>';
    };
    const n = pt(ang(v), r - 22);
    return '<svg class="gauge" viewBox="0 0 260 140" role="img" aria-label="Endeks değeri ' + v + '">' +
      arc(0, 24.5, '#c93a47') + arc(25.5, 44.5, '#e9873b') + arc(45.5, 55, '#8d8778') + arc(56, 75, '#8fd19e') + arc(76, 100, '#2fbf7f') +
      '<line x1="' + cx + '" y1="' + cy + '" x2="' + n[0].toFixed(1) + '" y2="' + n[1].toFixed(1) + '" stroke="#f5e2a2" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="#f5e2a2"/>' +
      '<text x="18" y="138" fill="#8d8778" font-size="11" font-family="Inter, sans-serif">0</text><text x="234" y="138" fill="#8d8778" font-size="11" font-family="Inter, sans-serif">100</text></svg>';
  }
  async function loadFng() {
    const box = $('#mk-fng');
    try {
      const r = await AD.data.fng(30);
      const rows = r.rows, now = rows[0];
      const h = (i, lab) => rows[i] ? '<div><span class="dim">' + lab + '</span><b>' + rows[i].value + '</b></div>' : '';
      box.innerHTML = '<div class="spread"><h3 style="margin:0">' + AD.q('fng', 'Korku ve Açgözlülük') + '</h3>' +
        (r.demo ? '<span class="chip chip-warn">Demo veri</span>' : '') + '</div>' +
        gauge(now.value) +
        '<div style="text-align:center;margin-top:-6px"><span class="price">' + now.value + '</span> <span class="muted">' + AD.esc(AD.fngTR[now.cls] || now.cls) + '</span></div>' +
        '<div class="fng-hist">' + h(1, 'Dün') + h(7, '1 hafta önce') + h(29, '1 ay önce') + '</div>' +
        (r.demo
          ? '<p class="small dim" style="margin:10px 0 0">Demo veri: gerçek endeks değeri değildir.</p>'
          : '<p class="small dim" style="margin:10px 0 0">Kaynak: <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener">Alternative.me Crypto Fear &amp; Greed Index</a>. Tek başına işlem sinyali değildir.</p>');
    } catch (e) {
      box.innerHTML = '<h3>Korku ve Açgözlülük</h3><p class="muted small" style="margin:0">Endeks şu an alınamadı.</p>';
    }
  }

  /* ---------- Haberler ---------- */
  async function loadNews() {
    const el = $('#mk-news');
    try {
      const j = await AD.data.news();
      const items = (j.items || []).slice(0, 14);
      if (!items.length) {
        el.innerHTML = '<div class="card"><p class="muted" style="margin:0">Haber akışı hazırlanıyor. Başlıkları otomatik toplayan sistem kuruldu; site yayına alındıktan sonra başlıklar burada kaynak ve saatleriyle görünecek.</p></div>';
        return;
      }
      el.innerHTML = items.map(n => {
        const t = Date.parse(n.time);
        return '<a class="news-item" href="' + AD.esc(safeUrl(n.link)) + '" target="_blank" rel="noopener nofollow"><b>' + AD.esc(n.title) + '</b>' +
          '<span class="news-meta"><span>' + AD.esc(n.source) + '</span><span>·</span><span>' + (isFinite(t) ? F.ago(t) : '') + '</span>' +
          (n.tags || []).map(x => '<span class="chip">' + AD.esc(x) + '</span>').join('') + '</span></a>';
      }).join('') + (j.updated ? '<p class="small dim" style="margin:4px 0 0">Liste güncellemesi: ' + F.date(Date.parse(j.updated)) + ' ' + F.hm(Date.parse(j.updated)) + '</p>' : '');
    } catch (e) {
      el.innerHTML = '<p class="muted small">Haber akışı şu an okunamadı.</p>';
    }
  }

  /* ---------- Grafik penceresi ---------- */
  let dlgChart = null, dlgSym = null;
  async function loadChart(iv) {
    AD.$$('#mk-iv [data-iv]').forEach(b => b.classList.toggle('btn-ghost', b.dataset.iv === iv));
    dlgChart.setData([]);
    $('#mk-dialog-src').innerHTML = '';
    try {
      const k = await AD.data.klines(dlgSym, iv, { limit: 150 });
      dlgChart.setData(k.rows); dlgChart.resetView();
      $('#mk-dialog-src').innerHTML = AD.sourceChip(k);
    } catch (e) { $('#mk-dialog-src').innerHTML = '<span class="chip chip-down">Veri alınamadı</span>'; }
  }
  function openChart(s) {
    dlgSym = s;
    const a = AD.asset(s), d = $('#mk-dialog');
    $('#mk-dialog-title').textContent = a.name + ' · ' + a.b + '/USDT';
    $('#mk-to-lab').href = 'lab.html#' + s;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    if (!dlgChart) dlgChart = new AD.Chart($('#mk-chart'), { space: 8 });
    loadChart('1h');
  }

  AD.ready(() => {
    const tabEl = $('#tab-' + st.tab); if (tabEl) tabEl.checked = true; else st.tab = 'tumu';
    AD.$$('input[name=mk-tab]').forEach(r => r.addEventListener('change', () => {
      st.tab = r.value; AD.store.set('ad.market.tab', st.tab); renderList();
    }));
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
