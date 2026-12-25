/* Altın Düşünce — ana sayfa: kapak animasyonu (altın dalgalar, ışık çizgileri, parıltılar) + canlı piyasa */
(function () {
  'use strict';
  const AD = window.AD, F = AD.fmt, $ = AD.$, t = AD.t;
  const MINI = ['ETHUSDT', 'PAXGUSDT', 'SOLUSDT'];

  /* ---------- Kapak animasyonu ---------- */
  function heroFx(cv) {
    const ctx = cv.getContext('2d');
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = window.matchMedia && matchMedia('(max-width: 640px)').matches;
    let W = 0, H = 0, raf = 0, on = true, last = 0, time = 0;
    const R = Math.random;
    const sparks = Array.from({ length: small ? 46 : 90 }, () => ({ x: R(), y: R(), r: R() * 1.5 + 0.4, vx: (R() - 0.5) * 0.00045, vy: -(R() * 0.00035 + 0.00006), p: R() * 6.28 }));
    const streaks = Array.from({ length: small ? 14 : 26 }, () => newStreak(true));
    function newStreak(init) {
      const side = R() < 0.5 ? -1 : 1;
      return { side, y: 0.32 + R() * 0.42, x: init ? R() * 0.5 : 0, v: 0.0018 + R() * 0.004, len: 0.03 + R() * 0.08, a: 0.25 + R() * 0.55 };
    }
    function size() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function ribbons() {
      const lines = small ? 7 : 11;
      for (const side of [-1, 1]) {
        for (let k = 0; k < lines; k++) {
          ctx.beginPath();
          for (let i = 0; i <= 48; i++) {
            const u = i / 48;
            const x = side < 0 ? u * W * 0.46 : W - u * W * 0.46;
            const amp = (1 - u) * H * 0.09 + 3;
            const y = H * 0.66 + Math.sin(u * 4.6 + time * 0.55 + k * 0.32 + (side > 0 ? 1.7 : 0)) * amp * (0.55 + k * 0.05) - u * H * 0.1 + k * 2.2;
            if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          }
          const g = ctx.createLinearGradient(side < 0 ? 0 : W, 0, side < 0 ? W * 0.46 : W * 0.54, 0);
          g.addColorStop(0, 'rgba(255,190,90,0)');
          g.addColorStop(0.55, 'rgba(255,205,115,' + (0.16 + k * 0.018).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(255,236,190,0)');
          ctx.strokeStyle = g; ctx.lineWidth = k % 4 === 0 ? 1.4 : 0.8; ctx.stroke();
        }
      }
    }
    function drawStreaks() {
      for (const s of streaks) {
        s.x += s.v;
        if (s.x > 0.62) Object.assign(s, newStreak(false));
        const x0 = 0.5 + s.side * (0.04 + s.x), x1 = x0 + s.side * s.len;
        const g = ctx.createLinearGradient(x0 * W, 0, x1 * W, 0);
        g.addColorStop(0, 'rgba(255,214,130,0)'); g.addColorStop(1, 'rgba(255,224,160,' + (s.a * Math.min(1, s.x * 6)).toFixed(3) + ')');
        ctx.strokeStyle = g; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x0 * W, s.y * H); ctx.lineTo(x1 * W, s.y * H); ctx.stroke();
      }
    }
    function drawSparks() {
      for (const p of sparks) {
        p.x += p.vx; p.y += p.vy; p.p += 0.045;
        if (p.y < -0.03 || p.x < -0.03 || p.x > 1.03) { p.y = 1.03; p.x = R(); }
        const a = 0.25 + 0.75 * Math.abs(Math.sin(p.p));
        ctx.fillStyle = 'rgba(255,' + (210 + (p.r * 18 | 0)) + ',140,' + (a * 0.85).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r, 0, 6.2832); ctx.fill();
        if (p.r > 1.6 && a > 0.9) {
          ctx.strokeStyle = 'rgba(255,240,200,' + ((a - 0.9) * 4).toFixed(3) + ')'; ctx.lineWidth = 0.6;
          ctx.beginPath(); ctx.moveTo(p.x * W - 5, p.y * H); ctx.lineTo(p.x * W + 5, p.y * H); ctx.moveTo(p.x * W, p.y * H - 5); ctx.lineTo(p.x * W, p.y * H + 5); ctx.stroke();
        }
      }
    }
    function frame(ts) {
      raf = 0;
      if (!on) return;
      if (ts - last < (small ? 33 : 16)) { raf = requestAnimationFrame(frame); return; }
      last = ts; time += small ? 0.033 : 0.016;
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      ribbons(); drawStreaks(); drawSparks();
      ctx.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(frame);
    }
    function start() { if (!raf && on) raf = requestAnimationFrame(frame); }
    size();
    if (still) { time = 2; ctx.globalCompositeOperation = 'lighter'; ribbons(); drawSparks(); return; }
    window.addEventListener('resize', size);
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { on = es[0].isIntersecting && document.visibilityState === 'visible'; start(); }).observe(cv);
    document.addEventListener('visibilitychange', () => { on = document.visibilityState === 'visible'; start(); });
    start();
  }

  /* ---------- Canlı piyasa ---------- */
  async function btc() {
    const chart = new AD.Chart($('#home-chart'), { space: 7, rightPad: 2, axisW: 76 });
    try {
      const k = await AD.data.klines('BTCUSDT', '1h', { limit: 72 });
      chart.setData(k.rows);
      $('#home-src').innerHTML = AD.sourceChip(k);
    } catch (e) {
      $('#home-src').innerHTML = '<span class="chip chip-down">' + AD.esc(t('err.live')) + '</span>';
    }
  }
  const chip = v => '<span class="chip ' + (v >= 0 ? 'chip-up' : 'chip-down') + '">' + F.pct(v) + '</span>';
  async function cards() {
    const box = $('#home-cards');
    let r;
    try { r = await AD.data.tickers(['BTCUSDT'].concat(MINI)); }
    catch (e) { AD.errorBox(box, e, () => { skeleton(); cards(); }); return; }
    const by = {}; r.rows.forEach(x => { by[x.s] = x; });
    const b = by.BTCUSDT;
    if (b) {
      $('#hs-price').textContent = F.price(b.price);
      $('#hs-chg').innerHTML = '<span class="' + (b.chg >= 0 ? 'up' : 'down') + '">' + F.pct(b.chg) + '</span>';
      $('#hs-vol').textContent = F.usdCompact(b.qvol);
      ['#hs-price', '#hs-chg', '#hs-vol'].forEach(s => $(s).classList.remove('skel'));
    }
    box.innerHTML = MINI.filter(s => by[s]).map(s => {
      const a = AD.asset(s), x = by[s];
      return '<a class="card mini asset" href="piyasa.html"><div class="asset-head"><span class="coin' + (a.proxy ? '' : ' k') + '">' + AD.esc(a.b) + '</span>' +
        '<div><b>' + AD.esc(AD.assetName(a)) + '</b><div class="small dim">' + AD.esc(a.proxy ? t('asset.paxgSub') : a.b + '/USDT') + '</div></div></div>' +
        '<div class="spread"><div class="price">' + F.price(x.price) + '</div>' + chip(x.chg) + '</div><div data-spark="' + s + '"></div></a>';
    }).join('') + '<div class="card mini" id="home-fng"><p class="skel" style="height:110px;margin:0"></p></div>';
    MINI.forEach(async s => {
      try {
        const k = await AD.data.klines(s, '1h', { limit: 24 });
        const slot = box.querySelector('[data-spark="' + s + '"]');
        if (slot) slot.innerHTML = AD.spark(k.rows.map(x => x.c));
      } catch (e) { /* çizgi olmadan da kart çalışır */ }
    });
    fng();
  }
  async function fng() {
    const el = $('#home-fng'); if (!el) return;
    try {
      const r = await AD.data.fng(2), now = r.rows[0];
      el.innerHTML = '<b>' + AD.q('fng', t('mk.fng')) + '</b><div class="price" style="margin-top:8px">' + now.value + ' <span class="small muted">/ 100</span></div>' +
        '<div class="muted small">' + AD.esc(AD.fngName(now.cls)) + '</div><div class="bar-track" style="margin-top:10px"><div class="bar-fill" style="width:' + now.value + '%"></div></div>' +
        '<p class="small dim" style="margin:8px 0 0">' + (r.demo ? AD.esc(t('mk.fngDemo')) : AD.esc(t('c.source')) + ': <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener">Alternative.me</a>') + '</p>';
    } catch (e) { el.innerHTML = '<p class="muted small" style="margin:0">' + AD.esc(t('mk.fngErr')) + '</p>'; }
  }
  function skeleton() {
    $('#home-cards').innerHTML = [0, 1, 2, 3].map(() => '<div class="card mini"><p class="skel" style="height:110px;margin:0"></p></div>').join('');
  }

  AD.ready(() => {
    const fx = $('#hero-fx'); if (fx) heroFx(fx);
    const soc = $('#home-social'); if (soc) soc.innerHTML = AD.socialHTML();
    skeleton(); btc(); cards();
  });
})();
