/* Altın Düşünce — ana sayfa */
(function () {
  'use strict';
  const AD = window.AD, F = AD.fmt, $ = AD.$;
  const CARDS = ['BTCUSDT', 'ETHUSDT', 'PAXGUSDT'];

  function chg(v) { return '<span class="chip ' + (v >= 0 ? 'chip-up' : 'chip-down') + '">' + F.pct(v) + '</span>'; }

  async function hero() {
    const cv = $('#hero-chart');
    const chart = new AD.Chart(cv, { space: 7, rightPad: 2, axisW: 74 });
    try {
      const k = await AD.data.klines('BTCUSDT', '1h', { limit: 72 });
      chart.setData(k.rows);
      $('#hero-src').innerHTML = AD.sourceChip(k);
    } catch (e) {
      $('#hero-src').innerHTML = '<span class="chip chip-down">Veri alınamadı</span>';
    }
  }

  function skeletonCards() {
    const el = $('#home-cards');
    el.innerHTML = CARDS.concat(['fng']).map(() => '<div class="card"><p class="skel" style="height:120px;margin:0"></p></div>').join('');
  }

  async function cards() {
    const el = $('#home-cards');
    let t;
    try { t = await AD.data.tickers(CARDS); }
    catch (e) { AD.errorBox(el, e, () => { skeletonCards(); cards(); }); return; }
    const by = {}; t.rows.forEach(r => { by[r.s] = r; });
    const btc = by.BTCUSDT;
    if (btc) {
      $('#hs-price').textContent = F.price(btc.price);
      $('#hs-chg').innerHTML = '<span class="' + (btc.chg >= 0 ? 'up' : 'down') + '">' + F.pct(btc.chg) + '</span>';
      $('#hs-vol').textContent = F.usdCompact(btc.qvol);
      ['#hs-price', '#hs-chg', '#hs-vol'].forEach(s => $(s).classList.remove('skel'));
    }
    const html = CARDS.filter(s => by[s]).map(s => {
      const a = AD.asset(s), r = by[s];
      return '<a class="card asset" href="piyasa.html" style="text-decoration:none;color:inherit" data-s="' + s + '">' +
        '<div class="asset-head"><span class="coin' + (a.proxy ? '' : ' k') + '">' + AD.esc(a.b) + '</span>' +
        '<div><b>' + AD.esc(a.proxy ? 'Altın (PAXG)' : a.name) + '</b><div class="small dim">' + (a.proxy ? 'Altın göstergesi · spot değil' : AD.esc(a.b) + '/USDT') + '</div></div>' +
        '<div class="r">' + chg(r.chg) + '</div></div>' +
        '<div class="price">' + F.price(r.price) + ' <span class="small dim">USDT</span></div>' +
        '<div class="spark-slot" data-spark="' + s + '"></div></a>';
    }).join('');
    el.innerHTML = html + '<div class="card" id="home-fng"><p class="skel" style="height:120px;margin:0"></p></div>';
    CARDS.forEach(async s => {
      try {
        const k = await AD.data.klines(s, '1h', { limit: 24 });
        const slot = el.querySelector('[data-spark="' + s + '"]');
        if (slot) slot.innerHTML = AD.spark(k.rows.map(x => x.c));
      } catch (e) { /* çizgi olmadan da kart çalışır */ }
    });
    fng();
  }

  async function fng() {
    const box = $('#home-fng');
    if (!box) return;
    try {
      const r = await AD.data.fng(2);
      const now = r.rows[0];
      const tr = AD.fngTR[now.cls] || now.cls;
      box.innerHTML = '<div class="spread"><b>' + AD.q('fng', 'Korku ve Açgözlülük') + '</b></div>' +
        '<div class="price" style="margin-top:8px">' + now.value + ' <span class="small muted">/ 100</span></div>' +
        '<div class="muted">' + AD.esc(tr) + '</div>' +
        '<div class="bar-track" style="margin-top:10px"><div class="bar-fill" style="width:' + now.value + '%"></div></div>' +
        '<p class="small dim" style="margin:10px 0 0">' + (r.demo ? 'Demo veri: gerçek endeks değeri değildir.' : 'Kaynak: <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener">Alternative.me</a>') + '</p>';
    } catch (e) {
      box.innerHTML = '<p class="muted small" style="margin:0">Korku endeksi şu an alınamadı.</p>';
    }
  }

  function termOfDay() {
    if (!AD.glossary || !AD.glossary.length) return;
    const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 8.64e7);
    const g = AD.glossary[day % AD.glossary.length];
    $('#td-term').textContent = g.term;
    $('#td-short').textContent = g.long || g.short;
    $('#td-ex').textContent = g.example ? 'Örnek: ' + g.example : '';
    $('#td-link').href = 'ogren.html#' + g.id;
  }

  function social() {
    const el = $('#home-social'); if (!el) return;
    const names = { youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', x: 'X' };
    const s = AD.config.social || {};
    el.innerHTML = Object.keys(names).map(k => s[k]
      ? '<a class="chip chip-gold" href="' + AD.esc(s[k]) + '" target="_blank" rel="noopener">' + names[k] + '</a>'
      : '<span class="chip">' + names[k] + '</span>').join('') +
      (Object.keys(names).some(k => s[k]) ? '' : '<span class="small dim" style="flex-basis:100%">Kanal bağlantıları yakında eklenecek.</span>');
  }

  AD.ready(() => { skeletonCards(); termOfDay(); social(); hero(); cards(); });
})();
