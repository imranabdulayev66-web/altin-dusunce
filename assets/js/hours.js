/* Altın Düşünce — piyasa saatleri sayfası
   1) Seanslar: hangisi şu an açık, sıradaki açılış/kapanış, bugünün zaman çizelgesi (senin saatinle)
   2) Kriptoda en yoğun saatler: Binance'in açık 1 saatlik mumlarından her saatin tipik (ortanca) hacmi ve hareketi,
      gün × saat ısı haritası, son saatin normale göre yoğunluğu. Hesap kullanıcının tarayıcısında yapılır. */
(function () {
  'use strict';
  const AD = window.AD, S = AD.sessions, $ = AD.$, t = AD.t, F = AD.fmt, esc = AD.esc;
  if (!S || !$('#hx-now')) return;
  const H = S.H, D = S.D;
  const SYMS = ['BTCUSDT', 'ETHUSDT', 'PAXGUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'];
  const st = {
    tz: AD.store.get('ad.hx.tz', 'local') === 'utc' ? 'UTC' : S.userTz(),
    sym: (s => (SYMS.indexOf(s) >= 0 ? s : 'BTCUSDT'))(AD.store.get('ad.hx.sym', 'BTCUSDT')),
    metric: AD.store.get('ad.hx.m', 'vol') === 'mov' ? 'mov' : 'vol',
    cache: {}, res: null, an: null, loading: false, err: null
  };
  const WDS = () => t('hx.wdays').split(','), WDL = () => t('hx.wdaysL').split(',');   // Pazartesi'den başlar
  const wdIdx = wd => (wd + 6) % 7;                               // 0 = Pazartesi
  const name = id => t('hx.' + id);
  const col = id => S.byId(id).col;
  const pad = n => String(n).padStart(2, '0');
  const hm = x => S.hm(x, st.tz);
  const dayOf = x => S.parts(x, st.tz);
  const sameDay = (a, b) => { const p = dayOf(a), q = dayOf(b); return p.y === q.y && p.m === q.m && p.d === q.d; };
  /* "Pzt 01:00" ya da (bugünse) "01:00" */
  const when = x => (sameDay(x, Date.now()) ? hm(x) : WDS()[wdIdx(dayOf(x).wd)] + ' ' + hm(x));
  function dur(ms) {
    const m = Math.max(1, Math.round(ms / 6e4)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    if (d) return t('hx.durDH', { d, h });
    return h ? t('hx.durHM', { h, m: mm }) : t('hx.durM', { m: mm });
  }
  const AZ_CITY = { 'Asia/Baku': 'Bakı', 'Europe/Istanbul': 'İstanbul', 'Europe/Moscow': 'Moskva', 'Asia/Dubai': 'Dubay', 'Europe/Kiev': 'Kiyev', 'Europe/Kyiv': 'Kiyev' };   // tarayıcıda Azərbaycan dili verisi yoksa
  function tzName() {
    if (st.tz === 'UTC') return 'UTC';
    let n = '';
    if (AD.fmtLocale === AD.locale) {                             // tarayıcıda bu dilin verisi varsa yerel adı (ör. "Azerbaycan Standart Saati")
      try { const p = new Intl.DateTimeFormat(AD.locale, { timeZone: st.tz, timeZoneName: 'long' }).formatToParts(new Date()).find(x => x.type === 'timeZoneName'); n = p ? p.value : ''; } catch (e) { n = ''; }
    }
    if (!n || /^GMT|^UTC/.test(n)) n = (AD.lang === 'az' && AZ_CITY[st.tz]) || st.tz.split('/').pop().replace(/_/g, ' ');
    return n + ' · ' + S.offStr(Date.now(), st.tz);
  }

  /* ---------------- şu an: saat, açık seanslar, sıradaki olaylar ---------------- */
  function renderClock() {
    const now = Date.now(), p = dayOf(now);
    $('#hx-time').textContent = hm(now) + ':' + pad(p.s);
    let ds = '';
    try { ds = AD.fixDate(new Intl.DateTimeFormat(AD.fmtLocale, { timeZone: st.tz, day: 'numeric', month: 'long' }).format(now)); } catch (e) { ds = p.d + '.' + p.m; }
    $('#hx-date').textContent = t('hx.dateFmt', { wd: WDL()[wdIdx(p.wd)], date: ds });
    $('#hx-tzn').textContent = tzName();
  }
  function renderNow() {
    const now = Date.now(), open = S.openAt(now), fx = S.fxOpen(now), ev = S.events(now);
    $('#hx-open').innerHTML = open.length ? open.map(x => '<span class="hx-chip" style="--c:' + col(x.id) + '"><i aria-hidden="true"></i><b>' + esc(name(x.id)) + '</b><span>' + esc(t('hx.chipClose', { time: hm(x.eo) })) + '</span></span>').join('')
      : '<span class="hx-chip off"><i aria-hidden="true"></i><b>' + esc(t(fx ? 'hx.none' : 'hx.fxClosed')) + '</b></span>';
    let msg = '';
    if (!fx) { const nx = ev.find(e => e.kind === 'open'); msg = t('hx.weekend', { time: nx ? when(nx.t) : '—' }) + ' ' + t('hx.crypto'); }
    else if (open.length >= 2) { const ids = open.map(x => x.id); msg = t('hx.ovNow', { a: name(ids[ids.length - 2]), b: name(ids[ids.length - 1]) }); }
    else msg = t('hx.crypto');
    $('#hx-msg').textContent = msg;
    $('#hx-next').innerHTML = ev.slice(0, 3).map(e => '<li><i style="--c:' + col(e.id) + '" aria-hidden="true"></i>' +
      esc(t(e.kind === 'open' ? 'hx.opensIn' : 'hx.closesIn', { name: name(e.id), dur: dur(e.t - now), time: when(e.t) })) + '</li>').join('');
  }

  /* ---------------- bugünün zaman çizelgesi + tablo ---------------- */
  function renderDay() {
    const now = Date.now(), w = S.dayWindow(now, st.tz), span = w.to - w.from;
    const list = S.instances(w.from, w.to), ov = S.overlaps(list);
    const pct = x => ((x - w.from) / span * 100).toFixed(3) + '%';
    const wid = (a, b) => ((b - a) / span * 100).toFixed(3) + '%';
    const ticks = [];
    for (let h = 0; h <= 24; h += 3) { const x = S.zoned(w.p.y, w.p.m, w.p.d, h, 0, st.tz); ticks.push('<i style="left:' + pct(x) + '">' + (h < 24 ? pad(h) : '') + '</i>'); }
    const row = (lbl, dot, bars, cls) => '<div class="hx-row' + (cls ? ' ' + cls : '') + '"><span class="hx-lbl">' + (dot ? '<i style="background:' + dot + '" aria-hidden="true"></i>' : '') + esc(lbl) + '</span><div class="hx-track">' + bars + '</div></div>';
    let html = '<div class="hx-grid" style="--p:' + Math.max(0, Math.min(1, (now - w.from) / span)).toFixed(4) + '">' +
      '<div class="hx-row hx-axis"><span class="hx-lbl"></span><div class="hx-track">' + ticks.join('') + '</div></div>';
    for (const d of S.DEFS) {
      const mine = list.filter(x => x.id === d.id);
      html += row(name(d.id), d.col, mine.map(x => '<b class="hx-bar" style="left:' + pct(x.s) + ';width:' + wid(x.s, x.e) + ';--c:' + d.col + '" title="' + esc(name(d.id) + ' ' + hm(x.so) + '–' + hm(x.eo)) + '"></b>').join(''));
    }
    html += row(t('hx.ovRow'), '', ov.map(o => { const a = col(o.ids[0]), b = col(o.ids[1]), lbl = name(o.ids[0]) + ' + ' + name(o.ids[1]);
      return '<b class="hx-bar hx-ov" style="left:' + pct(o.s) + ';width:' + wid(o.s, o.e) + ';--a:' + a + ';--b:' + b + '" title="' + esc(lbl + ' ' + hm(o.s) + '–' + hm(o.e)) + '"><span>' + esc(lbl) + '</span></b>'; }).join(''), 'hx-ovr');
    html += '<div class="hx-nowl" aria-hidden="true"><span>' + esc(hm(now)) + '</span></div></div>';
    const tl = $('#hx-tl');
    tl.innerHTML = html;
    tl.setAttribute('aria-label', t('hx.tlAria', { list: S.DEFS.map(d => { const x = list.find(y => y.id === d.id); return name(d.id) + ' ' + (x ? hm(x.so) + '–' + hm(x.eo) : t('hx.isClosed')); }).join(', ') }));
    // ovr satırında yazı sığmıyorsa gizle
    tl.querySelectorAll('.hx-ov').forEach(b => { const s = b.querySelector('span'); b.classList.toggle('tight', s.scrollWidth > b.clientWidth - 8); });
    // tablo: her seansın şimdiki ya da sıradaki açılışı
    const near = S.instances(now - D, now + 5 * D);
    $('#hx-tbl tbody').innerHTML = S.DEFS.map(d => {
      const x = near.find(y => y.id === d.id && y.eo > now);
      const on = x && x.so <= now;
      const stt = !x ? '—' : on ? t('hx.stOpen', { time: when(x.eo) }) : t('hx.stClosed', { time: when(x.so) });
      return '<tr><th scope="row"><i style="background:' + d.col + '" aria-hidden="true"></i>' + esc(name(d.id)) + '</th><td class="num">' + (x ? esc(AD.ltr(hm(x.so) + ' – ' + hm(x.eo))) : '—') + '</td>' +
        '<td><span class="hx-st' + (on ? ' on' : '') + '">' + esc(stt) + '</span></td></tr>';
    }).join('');
    let ds = '';
    try { ds = AD.fixDate(new Intl.DateTimeFormat(AD.fmtLocale, { timeZone: st.tz, day: 'numeric', month: 'long' }).format(now)); } catch (e) { ds = ''; }
    $('#hx-day').textContent = t('hx.today') + ' · ' + t('hx.dateFmt', { wd: WDL()[wdIdx(w.p.wd)], date: ds });
  }

  /* ---------------- kriptoda en yoğun saatler ---------------- */
  const med = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
  const qv = r => (r.qv > 0 ? r.qv : r.v * r.c);
  function analyze(rows) {
    const now = Date.now(), done = rows.filter(r => r.ct < now);
    if (done.length < 24 * 5) return null;
    const hv = Array.from({ length: 24 }, () => []), hmv = Array.from({ length: 24 }, () => []), dh = Array.from({ length: 168 }, () => []);
    let mi = 0;
    for (const r of done) {
      const p = S.parts(r.t, st.tz);
      hv[p.h].push(qv(r)); hmv[p.h].push(r.o > 0 ? (r.h - r.l) / r.o : 0); dh[wdIdx(p.wd) * 24 + p.h].push(qv(r)); mi = p.mi;
    }
    const vol = hv.map(med), mov = hmv.map(med), heat = dh.map(med);
    const mean = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
    const last = done[done.length - 1], lp = S.parts(last.t, st.tz);
    return { vol, mov, heat, avgVol: mean(vol), avgMov: mean(mov), mi, days: Math.round((done[done.length - 1].t - done[0].t) / D), last, lastRatio: vol[lp.h] ? qv(last) / vol[lp.h] : null, lastH: lp.h };
  }
  const hl = (h, mi) => pad(h % 24) + ':' + pad(mi);              // yarım saatlik dilimlerde (ör. UTC+5:30) dakika da yazılır
  const rng = (h, mi) => hl(h, mi) + '\u2060–\u2060' + hl(h + 1, mi);   // satır sonunda "17:00–" diye bölünmesin
  const symLabel = s => (s === 'PAXGUSDT' ? t('asset.paxg') : s.replace('USDT', ''));
  const pairLabel = s => s.replace('USDT', '/USDT');
  /* hafta içi bir günde (bu hafta Çarşamba) hangi seans hangi saatte açık: çubukların altındaki renk şeridi */
  function weekdayStrip() {
    const now = Date.now(), p = dayOf(now), k = (3 - p.wd + 7) % 7;
    const out = [];
    for (let h = 0; h < 24; h++) { const x = S.zoned(p.y, p.m, p.d + k, h, 30, st.tz); out.push(S.openAt(x).map(o => o.id)); }
    return out;
  }
  function renderBars() {
    const a = st.an, box = $('#hx-bars-w');
    if (!a) return;
    const vals = st.metric === 'vol' ? a.vol : a.mov, avg = st.metric === 'vol' ? a.avgVol : a.avgMov;
    const max = Math.max.apply(null, vals.map(v => v || 0)) || 1;
    const order = vals.map((v, h) => [v, h]).filter(x => x[0] != null).sort((x, y) => y[0] - x[0]);
    const top = order.slice(0, 3).map(x => x[1]), low = order.slice(-3).reverse().map(x => x[1]);
    const nowH = dayOf(Date.now()).h, strip = weekdayStrip();
    const fmtV = v => (st.metric === 'vol' ? F.usdCompact(v) : F.pct(v, 2, false));
    let bars = '', marks = '', sx = '';
    for (let h = 0; h < 24; h++) {
      const v = vals[h], r = v != null && avg ? v / avg : null;
      const tip = rng(h, a.mi) + ' · ' + (v == null ? '—' : fmtV(v) + ' · ' + t('hx.vsAvg', { x: F.num(r, 2) }));
      bars += '<div class="hx-b' + (top.indexOf(h) >= 0 ? ' top' : '') + (h === nowH ? ' now' : '') + '" style="--v:' + ((v || 0) / max).toFixed(3) + '" title="' + esc(tip) + '"><i></i></div>';
      marks += '<span>' + (h % 3 === 0 ? pad(h) : '') + '</span>';
      sx += '<span>' + strip[h].map(id => '<i style="background:' + col(id) + '"></i>').join('') + '</span>';
    }
    const list = hs => hs.map(h => AD.ltr(rng(h, a.mi))).join(t('hx.sep'));
    const sumTop = t(st.metric === 'vol' ? 'hx.top' : 'hx.topMov', { list: list(top) }), sumLow = t(st.metric === 'vol' ? 'hx.calm' : 'hx.calmMov', { list: list(low) });
    box.innerHTML = '<div class="hx-bars" dir="ltr" role="img" aria-label="' + esc(t('hx.barsAria', { sym: pairLabel(st.sym), metric: t(st.metric === 'vol' ? 'hx.mVol' : 'hx.mMov') }) + ' ' + sumTop + ' ' + sumLow) + '">' + bars + '</div>' +
      '<div class="hx-bx" dir="ltr" aria-hidden="true">' + marks + '</div>' +
      '<div class="hx-bs" dir="ltr" aria-hidden="true">' + sx + '</div>' +
      '<div class="hx-leg small dim" aria-hidden="true">' + S.DEFS.map(d => '<span><i style="background:' + d.col + '"></i>' + esc(name(d.id)) + '</span>').join('') + '<span>' + esc(t('hx.stripNote')) + '</span></div>';
    $('#hx-sum').innerHTML = '<b>' + esc(sumTop) + '</b><br><span class="muted">' + esc(sumLow) + '</span>';
  }
  function renderHeat() {
    const a = st.an, box = $('#hx-heat-w');
    if (!a) { box.innerHTML = ''; return; }
    const vals = a.heat, max = Math.max.apply(null, vals.map(v => v || 0)) || 1, wds = WDS(), wdl = WDL();
    const now = dayOf(Date.now()), cur = wdIdx(now.wd) * 24 + now.h;
    let best = 0, worst = 0;
    vals.forEach((v, i) => { if ((v || 0) > (vals[best] || 0)) best = i; if (v != null && (vals[worst] == null || v < vals[worst])) worst = i; });
    let html = '<div class="hx-heat" dir="ltr" role="img" aria-label="' + esc(t('hx.heatAria', { a: wdl[Math.floor(best / 24)] + ' ' + rng(best % 24, a.mi), b: wdl[Math.floor(worst / 24)] + ' ' + rng(worst % 24, a.mi) })) + '">';
    html += '<span class="hx-hl"></span>';
    for (let h = 0; h < 24; h++) html += '<span class="hx-hh">' + (h % 3 === 0 ? pad(h) : '') + '</span>';
    for (let d = 0; d < 7; d++) {
      html += '<span class="hx-hl">' + esc(wds[d]) + '</span>';
      for (let h = 0; h < 24; h++) {
        const i = d * 24 + h, v = vals[i], r = v != null && a.avgVol ? v / a.avgVol : null;
        html += '<i class="' + (i === cur ? 'now' : '') + '" style="--a:' + (v == null ? 0 : (0.08 + 0.92 * Math.pow(v / max, 0.85)).toFixed(3)) + '" title="' + esc(wdl[d] + ' ' + rng(h, a.mi) + (r == null ? '' : ' · ' + t('hx.vsAvg', { x: F.num(r, 2) }))) + '"></i>';
      }
    }
    box.innerHTML = html + '</div><div class="hx-scale small dim" aria-hidden="true"><span>' + esc(t('hx.lvCalm')) + '</span><i></i><span>' + esc(t('hx.lvBusy')) + '</span></div>';
  }
  function renderAct() {
    const a = st.an, el = $('#hx-act-body');
    if (!a || a.lastRatio == null) return;
    const r = a.lastRatio, lv = r < 0.75 ? 'lvCalm' : r < 1.3 ? 'lvNorm' : r < 2 ? 'lvBusy' : 'lvHot';
    el.innerHTML = '<div class="hx-gauge"><b class="num">' + esc(F.x(r)) + '</b><span class="chip ' + (lv === 'lvCalm' ? '' : lv === 'lvNorm' ? 'chip-gold' : 'chip-up') + '">' + esc(t('hx.' + lv)) + '</span></div>' +
      '<div class="hx-meter" aria-hidden="true"><i style="width:' + Math.min(100, r / 3 * 100).toFixed(1) + '%"></i><span style="left:33.333%">1×</span><span style="left:66.667%">2×</span></div>' +
      '<p class="small" style="margin:10px 0 4px">' + esc(t('hx.actLast', { range: rng(a.lastH, a.mi), sym: pairLabel(st.sym) })) + '</p>' +
      '<p class="small dim" style="margin:0">' + esc(t('hx.actNote', { d: a.days })) + '</p>';
  }
  function renderData() {
    $('#hx-volsub').textContent = t('hx.volSub', { d: st.an ? st.an.days : 41 });
    $('#hx-src').innerHTML = st.res ? AD.sourceChip(st.res, 'Binance') : '';
    $('#hx-srcnote').textContent = t('hx.src', { d: st.an ? st.an.days : 41 });
    renderBars(); renderHeat(); renderAct();
  }
  async function load(force) {
    const sym = st.sym;
    if (!force && st.cache[sym] && Date.now() - st.cache[sym].at < 10 * 6e4) { st.res = st.cache[sym]; st.an = analyze(st.res.rows); renderData(); return; }
    st.loading = true;
    try {
      const res = await AD.data.klines(sym, '1h', { limit: 1000 });
      st.cache[sym] = res;
      if (sym !== st.sym) return;
      st.res = res; st.an = analyze(res.rows);
      if (!st.an) throw new Error('short');
      renderData();
    } catch (e) {
      if (sym !== st.sym) return;
      AD.errorBox($('#hx-bars-w'), e, () => load(true));
      $('#hx-sum').textContent = ''; $('#hx-heat-w').innerHTML = '';
    } finally { st.loading = false; }
  }

  /* ---------------- denetimler ---------------- */
  function controls() {
    $('#hx-syms').innerHTML = SYMS.map(s => '<label><input type="radio" name="hx-sym" value="' + s + '"' + (s === st.sym ? ' checked' : '') + '><span>' + esc(symLabel(s)) + '</span></label>').join('');
    $('#hx-syms').addEventListener('change', e => { if (e.target.name !== 'hx-sym') return; st.sym = e.target.value; AD.store.set('ad.hx.sym', st.sym); $('#hx-bars-w').innerHTML = '<p class="skel" style="height:200px"></p>'; load(); });
    const m = document.querySelector('input[name="hx-m"][value="' + st.metric + '"]'); if (m) m.checked = true;
    $('#hx-metric').addEventListener('change', e => { if (e.target.name !== 'hx-m') return; st.metric = e.target.value; AD.store.set('ad.hx.m', st.metric); renderBars(); });
    const z = document.querySelector('input[name="hx-tz"][value="' + (st.tz === 'UTC' ? 'utc' : 'local') + '"]'); if (z) z.checked = true;
    $('#hx-tz').addEventListener('change', e => {
      if (e.target.name !== 'hx-tz') return;
      st.tz = e.target.value === 'utc' ? 'UTC' : S.userTz(); AD.store.set('ad.hx.tz', e.target.value);
      renderClock(); renderNow(); renderDay();
      if (st.res) { st.an = analyze(st.res.rows); renderData(); }
    });
  }
  AD.ready(() => {
    controls();
    renderClock(); renderNow(); renderDay();
    load();
    let lastMin = -1;
    setInterval(() => {
      if (document.hidden) return;
      renderClock();
      const p = dayOf(Date.now());
      if (p.mi !== lastMin) { lastMin = p.mi; renderNow(); renderDay(); }
    }, 1000);
    setInterval(() => { if (!document.hidden) load(true); }, 15 * 6e4);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderClock(); renderNow(); renderDay(); } });
    document.addEventListener('ad:demo', () => load(true));
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(renderDay, 150); });
  });
})();
