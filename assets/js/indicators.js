/* Altın Düşünce — teknik göstergeler (bağımlılıksız)
   Tarayıcıda window.ADInd, Node'da module.exports olarak çalışır.
   Hepsi "geriye bakan" hesaptır: i. mumun değeri yalnızca 0..i mumlarıyla bulunur, gelecek mumu görmez.
   Yeterli mum yoksa değer null döner. */
(function (root) {
  'use strict';

  /* Basit hareketli ortalama: son n değerin ortalaması */
  function sma(vals, n) {
    const out = new Array(vals.length).fill(null);
    let sum = 0;
    for (let i = 0; i < vals.length; i++) {
      sum += vals[i];
      if (i >= n) sum -= vals[i - n];
      if (i >= n - 1) out[i] = sum / n;
    }
    return out;
  }

  /* Üstel hareketli ortalama: ilk değer n mumun basit ortalaması, sonra k = 2 / (n + 1) ağırlıkla güncellenir */
  function ema(vals, n) {
    const out = new Array(vals.length).fill(null);
    const k = 2 / (n + 1);
    let prev = null, sum = 0, cnt = 0;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (v == null || !isFinite(v)) { if (prev != null) out[i] = prev; continue; }
      if (prev == null) {
        sum += v; cnt++;
        if (cnt === n) { prev = sum / n; out[i] = prev; }
      } else {
        prev = prev + k * (v - prev);
        out[i] = prev;
      }
    }
    return out;
  }

  /* Bollinger bantları: orta = SMA(n), bantlar = orta ± k × standart sapma (n mum, nüfus sapması) */
  function bollinger(vals, n, k) {
    const mid = sma(vals, n), up = new Array(vals.length).fill(null), lo = new Array(vals.length).fill(null);
    for (let i = n - 1; i < vals.length; i++) {
      const m = mid[i];
      let s = 0;
      for (let j = i - n + 1; j <= i; j++) s += (vals[j] - m) * (vals[j] - m);
      const sd = Math.sqrt(s / n);
      up[i] = m + k * sd; lo[i] = m - k * sd;
    }
    return { mid, up, lo };
  }

  /* RSI (Wilder): son n mumdaki ortalama yükseliş ÷ ortalama düşüş, 0–100 arasına çevrilir */
  function rsi(vals, n) {
    const out = new Array(vals.length).fill(null);
    if (vals.length <= n) return out;
    let g = 0, l = 0;
    for (let i = 1; i <= n; i++) {
      const d = vals[i] - vals[i - 1];
      if (d > 0) g += d; else l -= d;
    }
    g /= n; l /= n;
    const val = () => (l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
    out[n] = val();
    for (let i = n + 1; i < vals.length; i++) {
      const d = vals[i] - vals[i - 1];
      g = (g * (n - 1) + (d > 0 ? d : 0)) / n;
      l = (l * (n - 1) + (d < 0 ? -d : 0)) / n;
      out[i] = val();
    }
    return out;
  }

  /* MACD: EMA(hızlı) − EMA(yavaş); sinyal = MACD'nin EMA(s)'si; histogram = MACD − sinyal */
  function macd(vals, fast, slow, sig) {
    const ef = ema(vals, fast), es = ema(vals, slow);
    const line = vals.map((_, i) => (ef[i] != null && es[i] != null ? ef[i] - es[i] : null));
    const first = line.findIndex(v => v != null);
    const signal = new Array(vals.length).fill(null);
    if (first >= 0) {
      const s = ema(line.slice(first), sig);
      for (let i = 0; i < s.length; i++) signal[first + i] = s[i];
    }
    const hist = line.map((v, i) => (v != null && signal[i] != null ? v - signal[i] : null));
    return { line, signal, hist };
  }

  /* VWAP: (yüksek+düşük+kapanış)/3 fiyatın hacimle ağırlıklı ortalaması.
     Gün içi mumlarda her UTC gününde sıfırlanır; günlük ve üstü mumlarda ilk mumdan itibaren birikir. */
  function vwap(rows, intervalMs) {
    const out = new Array(rows.length).fill(null);
    const daily = !(intervalMs >= 8.64e7);
    let pv = 0, vv = 0, day = null;
    for (let i = 0; i < rows.length; i++) {
      const k = rows[i];
      const d = Math.floor(k.t / 8.64e7);
      if (daily && d !== day) { pv = 0; vv = 0; day = d; }
      const tp = (k.h + k.l + k.c) / 3;
      pv += tp * (k.v || 0); vv += (k.v || 0);
      out[i] = vv > 0 ? pv / vv : tp;
    }
    return out;
  }

  /* Grafiğin kullandığı göstergeler ve varsayılan ayarları */
  const DEFS = Object.freeze({
    ema9: { pane: 'price', color: '#5ab8ff', label: 'EMA 9', help: 'hareketli-ortalama' },
    ema21: { pane: 'price', color: '#c38bff', label: 'EMA 21', help: 'hareketli-ortalama' },
    sma20: { pane: 'price', color: '#ffd166', label: 'SMA 20', help: 'hareketli-ortalama' },
    sma50: { pane: 'price', color: '#ff9f5a', label: 'SMA 50', help: 'hareketli-ortalama' },
    bb: { pane: 'price', color: '#8fb8ff', label: 'Bollinger (20, 2)', help: 'bollinger' },
    vwap: { pane: 'price', color: '#ff7ac0', label: 'VWAP', help: 'vwap' },
    vol: { pane: 'price', color: '#40de9a', label: null, help: 'hacim' },
    rsi: { pane: 'sub', color: '#c38bff', label: 'RSI (14)', help: 'rsi' },
    macd: { pane: 'sub', color: '#5ab8ff', label: 'MACD (12, 26, 9)', help: 'macd' }
  });
  const DEFAULTS = Object.freeze({ ema9: true, ema21: true, sma20: false, sma50: false, bb: false, vwap: false, vol: true, rsi: true, macd: false });

  /* Seçili göstergeleri tek seferde hesapla (rows: {t,o,h,l,c,v}) */
  function compute(rows, cfg, intervalMs) {
    const c = rows.map(k => k.c), r = {};
    if (cfg.ema9) r.ema9 = ema(c, 9);
    if (cfg.ema21) r.ema21 = ema(c, 21);
    if (cfg.sma20) r.sma20 = sma(c, 20);
    if (cfg.sma50) r.sma50 = sma(c, 50);
    if (cfg.bb) r.bb = bollinger(c, 20, 2);
    if (cfg.vwap) r.vwap = vwap(rows, intervalMs);
    if (cfg.rsi) r.rsi = rsi(c, 14);
    if (cfg.macd) r.macd = macd(c, 12, 26, 9);
    return r;
  }

  /* Heikin Ashi mumları: her değer yalnızca o mum ve öncekilerle hesaplanır */
  function heikin(rows) {
    const n = rows.length, o = new Array(n), h = new Array(n), l = new Array(n), c = new Array(n);
    for (let i = 0; i < n; i++) {
      const k = rows[i];
      const hc = (k.o + k.h + k.l + k.c) / 4;
      const ho = i ? (o[i - 1] + c[i - 1]) / 2 : (k.o + k.c) / 2;
      o[i] = ho; c[i] = hc; h[i] = Math.max(k.h, ho, hc); l[i] = Math.min(k.l, ho, hc);
    }
    return { o, h, l, c };
  }

  /* Fibonacci düzeltme seviyeleri: a başlangıç, b bitiş fiyatı; 0 = b, 1 = a */
  const FIB = Object.freeze([0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]);
  function fibLevels(a, b) { return FIB.map(r => ({ r, p: b + (a - b) * r })); }


  /* ======================================================================
     Gösterge kataloğu (grafik sayfası, Lab ve piyasa penceresi bunu kullanır)
     Her gösterge: girdiler (inputs), çizgiler (plots), dolgular (fills), seviyeler (levels), hesap (calc).
     Hesaplar geriye bakar; Lab'da yalnızca açılmış mumlar verilir, gelecek görülmez.
     ====================================================================== */
  const nulls = n => new Array(n).fill(null);
  const fin = v => v != null && isFinite(v);
  /* Başında boş değer olan dizilere hesap uygulamak için (ör. bir göstergenin ortalaması) */
  function chain(arr, f) {
    let first = -1;
    for (let i = 0; i < arr.length; i++) if (fin(arr[i])) { first = i; break; }
    if (first < 0) return nulls(arr.length);
    return nulls(first).concat(f(arr.slice(first)));
  }
  function srcOf(R, s) {
    switch (s) {
      case 'open': return R.map(k => k.o);
      case 'high': return R.map(k => k.h);
      case 'low': return R.map(k => k.l);
      case 'hl2': return R.map(k => (k.h + k.l) / 2);
      case 'hlc3': return R.map(k => (k.h + k.l + k.c) / 3);
      case 'ohlc4': return R.map(k => (k.o + k.h + k.l + k.c) / 4);
      default: return R.map(k => k.c);
    }
  }
  /* Ağırlıklı ortalama: en yeni değerin ağırlığı en büyük */
  function wma(vals, n) {
    const out = nulls(vals.length), den = n * (n + 1) / 2;
    let S = 0, W = 0;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (i < n) { S += v; W += (i + 1) * v; if (i === n - 1) out[i] = W / den; continue; }
      W = W + n * v - S; S = S + v - vals[i - n];
      out[i] = W / den;
    }
    return out;
  }
  /* Wilder ortalaması (RMA / SMMA) */
  function rma(vals, n) {
    const out = nulls(vals.length);
    let prev = null, sum = 0, cnt = 0;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (!fin(v)) { if (prev != null) out[i] = prev; continue; }
      if (prev == null) { sum += v; cnt++; if (cnt === n) { prev = sum / n; out[i] = prev; } }
      else { prev = (prev * (n - 1) + v) / n; out[i] = prev; }
    }
    return out;
  }
  const sumW = (vals, n) => { const out = nulls(vals.length); let s = 0; for (let i = 0; i < vals.length; i++) { s += vals[i]; if (i >= n) s -= vals[i - n]; if (i >= n - 1) out[i] = s; } return out; };
  function vwmaF(vals, vol, n) {
    const a = sumW(vals.map((v, i) => v * (vol[i] || 0)), n), b = sumW(vol.map(v => v || 0), n);
    return a.map((x, i) => (x == null ? null : b[i] ? x / b[i] : vals[i]));
  }
  /* VAR (Chande VIDYA, CMO 9): OTT'nin varsayılan ortalaması */
  function vidya(vals, n) {
    const out = nulls(vals.length), a = 2 / (n + 1), up = [], dn = [];
    let su = 0, sd = 0, prev = vals.length ? vals[0] : 0;
    for (let i = 0; i < vals.length; i++) {
      const d = i ? vals[i] - vals[i - 1] : 0;
      up.push(d > 0 ? d : 0); dn.push(d < 0 ? -d : 0); su += up[i]; sd += dn[i];
      if (i >= 9) { su -= up[i - 9]; sd -= dn[i - 9]; }
      const cmo = su + sd ? Math.abs((su - sd) / (su + sd)) : 0;
      prev = a * cmo * vals[i] + (1 - a * cmo) * prev;
      if (i >= 8) out[i] = prev;
    }
    return out;
  }
  function maBy(type, vals, n, vol) {
    switch (type) {
      case 'EMA': return chain(vals, a => ema(a, n));
      case 'WMA': return chain(vals, a => wma(a, n));
      case 'RMA': return chain(vals, a => rma(a, n));
      case 'VWMA': return vol ? vwmaF(vals, vol, n) : chain(vals, a => sma(a, n));
      case 'VAR': return chain(vals, a => vidya(a, n));
      default: return chain(vals, a => sma(a, n));
    }
  }
  function stdev(vals, n) {
    const out = nulls(vals.length), m = sma(vals, n);
    for (let i = n - 1; i < vals.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) { const d = vals[j] - m[i]; s += d * d; } out[i] = Math.sqrt(s / n); }
    return out;
  }
  function highest(vals, n) { const out = nulls(vals.length); for (let i = n - 1; i < vals.length; i++) { let m = -Infinity; for (let j = i - n + 1; j <= i; j++) if (vals[j] > m) m = vals[j]; out[i] = m; } return out; }
  function lowest(vals, n) { const out = nulls(vals.length); for (let i = n - 1; i < vals.length; i++) { let m = Infinity; for (let j = i - n + 1; j <= i; j++) if (vals[j] < m) m = vals[j]; out[i] = m; } return out; }
  const trueRange = R => R.map((k, i) => (i ? Math.max(k.h - k.l, Math.abs(k.h - R[i - 1].c), Math.abs(k.l - R[i - 1].c)) : k.h - k.l));
  const atrF = (R, n) => rma(trueRange(R), n);
  const zip = (a, b, f) => a.map((v, i) => (fin(v) && fin(b[i]) ? f(v, b[i], i) : null));
  function hmaF(v, n) { const h = Math.max(1, Math.floor(n / 2)), s = Math.max(1, Math.round(Math.sqrt(n))); return chain(zip(wma(v, h), wma(v, n), (a, b) => 2 * a - b), x => wma(x, s)); }
  function demaF(v, n) { const e1 = ema(v, n), e2 = chain(e1, x => ema(x, n)); return zip(e1, e2, (a, b) => 2 * a - b); }
  function temaF(v, n) { const e1 = ema(v, n), e2 = chain(e1, x => ema(x, n)), e3 = chain(e2, x => ema(x, n)); return e1.map((a, i) => (fin(a) && fin(e2[i]) && fin(e3[i]) ? 3 * a - 3 * e2[i] + e3[i] : null)); }
  /* Tillson T3: altı katlı EMA, "hacim faktörü" (a) ile ağırlıklandırılır */
  function t3F(v, n, a) {
    const E = x => chain(x, y => ema(y, n));
    const e1 = E(v), e2 = E(e1), e3 = E(e2), e4 = E(e3), e5 = E(e4), e6 = E(e5);
    const c1 = -a * a * a, c2 = 3 * a * a + 3 * a * a * a, c3 = -6 * a * a - 3 * a - 3 * a * a * a, c4 = 1 + 3 * a + a * a * a + 3 * a * a;
    return e6.map((x, i) => (fin(x) ? c1 * x + c2 * e5[i] + c3 * e4[i] + c4 * e3[i] : null));
  }
  /* İz süren stop (OTT ve MOST'un ortak çekirdeği, Anıl Özekşi'nin yöntemi) */
  function trail(mav, pct) {
    const out = nulls(mav.length); let ls = null, ss = null, dir = 1;
    for (let i = 0; i < mav.length; i++) {
      const m = mav[i]; if (!fin(m)) continue;
      const f = m * pct / 100;
      let l = m - f, s = m + f;
      const lp = ls == null ? l : ls, sp = ss == null ? s : ss;
      if (m > lp) l = Math.max(l, lp);
      if (m < sp) s = Math.min(s, sp);
      if (dir === -1 && m > sp) dir = 1; else if (dir === 1 && m < lp) dir = -1;
      ls = l; ss = s;
      out[i] = { mt: dir === 1 ? l : s, dir };
    }
    return out;
  }
  const periodKey = (t, per) => {
    const day = Math.floor(t / 864e5);
    if (per === 'W') return Math.floor((day + 3) / 7);          // pazartesi başlar
    if (per === 'M') { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }
    return day;
  };

  /* --- giriş ve çizim tanımı kısaltmaları --- */
  const LEN = (def, k, min, max) => ({ k: k || 'len', t: 'int', def, min: min == null ? 1 : min, max: max || 500 });
  const NUM = (k, def, min, max, step) => ({ k, t: 'num', def, min, max, step });
  const SRC = def => ({ k: 'src', t: 'sel', def: def || 'close', opts: ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'], lab: 'src' });
  const MAT = (def, extra) => ({ k: 'maType', t: 'sel', def: def || 'SMA', opts: ['SMA', 'EMA', 'WMA', 'RMA'].concat(extra || []) });
  const BOOL = (k, def) => ({ k, t: 'bool', def });
  const L = (k, c, o) => Object.assign({ k, t: 'line', c, w: 1.5 }, o || {});
  const H = (k, c, pal, lab) => ({ k, t: 'hist', c, w: 1, pal, lab });
  const SES = (k, c, lab) => ({ k, t: 'sess', c, w: 1, lab });         // seans şeridi: yalnızca aç/kapa ve renk
  const BAND = (c, f) => ({ plots: [L('up', c, { w: 1, lab: 'pl.upper' }), L('mid', c, { w: 1, dash: [4, 4], lab: 'pl.basis' }), L('lo', c, { w: 1, lab: 'pl.lower' })], fills: f ? [{ a: 'up', b: 'lo', c: f }] : [] });
  const MA1 = (id, abbr, c, fn, extra) => Object.assign({ cat: 'ma', abbr, pane: 'price', help: 'hareketli-ortalama', inputs: [LEN(20), SRC()], plots: [L('v', c, { lab: abbr })], calc: (R, p) => ({ v: fn(srcOf(R, p.src), p.len, R) }) }, extra || {});

  const CAT = {
    // ---------------- hareketli ortalamalar ----------------
    sma: MA1('sma', 'SMA', '#ffd166', (v, n) => sma(v, n)),
    ema: MA1('ema', 'EMA', '#5ab8ff', (v, n) => ema(v, n)),
    wma: MA1('wma', 'WMA', '#c38bff', (v, n) => wma(v, n)),
    hma: MA1('hma', 'HMA', '#ff9f5a', (v, n) => hmaF(v, n), { inputs: [LEN(21), SRC()] }),
    vwma: MA1('vwma', 'VWMA', '#7fe3b5', (v, n, R) => vwmaF(v, R.map(k => k.v), n)),
    smma: MA1('smma', 'SMMA', '#ffa8d0', (v, n) => rma(v, n), { inputs: [LEN(14), SRC()] }),
    dema: MA1('dema', 'DEMA', '#8fd3ff', (v, n) => demaF(v, n)),
    tema: MA1('tema', 'TEMA', '#ffcf7a', (v, n) => temaF(v, n)),
    t3: { cat: 'ma', abbr: 'T3', pane: 'price', inputs: [LEN(8), NUM('vf', 0.7, 0, 1, 0.05), SRC()], plots: [L('v', '#ff7ac0', { w: 2, lab: 'T3' })],
      calc: (R, p) => ({ v: t3F(srcOf(R, p.src), p.len, p.vf) }) },
    ott: { cat: 'ma', abbr: 'OTT', pane: 'price', by: 'Anıl Özekşi', inputs: [LEN(2), NUM('pct', 1.4, 0.1, 50, 0.1), { k: 'maType', t: 'sel', def: 'VAR', opts: ['VAR', 'EMA', 'SMA', 'WMA'] }],
      plots: [L('ott', '#ff5ab4', { w: 2, lab: 'OTT', shift: 2 }), L('mavg', '#5ab8ff', { w: 1.2, lab: 'pl.ma' })],
      calc: (R, p) => {
        const mav = maBy(p.maType, srcOf(R, 'close'), p.len, R.map(k => k.v)), t = trail(mav, p.pct);
        return { ott: t.map((x, i) => (x ? (mav[i] > x.mt ? x.mt * (200 + p.pct) / 200 : x.mt * (200 - p.pct) / 200) : null)), mavg: mav };
      } },
    most: { cat: 'ma', abbr: 'MOST', pane: 'price', by: 'Anıl Özekşi', inputs: [LEN(3), NUM('pct', 2, 0.1, 50, 0.1), { k: 'maType', t: 'sel', def: 'EMA', opts: ['EMA', 'SMA', 'WMA', 'VAR'] }, SRC()],
      plots: [L('most', '#ff6f6f', { w: 2, lab: 'MOST' }), L('ma', '#40de9a', { w: 1.2, lab: 'pl.ma' })],
      calc: (R, p) => { const ma = maBy(p.maType, srcOf(R, p.src), p.len, R.map(k => k.v)); return { most: trail(ma, p.pct).map(x => (x ? x.mt : null)), ma }; } },
    // ---------------- bantlar ve kanallar ----------------
    bb: Object.assign({ cat: 'band', abbr: 'BB', pane: 'price', help: 'bollinger', inputs: [LEN(20), NUM('mult', 2, 0.1, 10, 0.1), SRC(), MAT('SMA')],
      calc: (R, p) => { const s = srcOf(R, p.src), mid = maBy(p.maType, s, p.len), sd = stdev(s, p.len); return { mid, up: zip(mid, sd, (m, d) => m + p.mult * d), lo: zip(mid, sd, (m, d) => m - p.mult * d) }; } }, BAND('#8fb8ff', 'rgba(143,184,255,0.07)')),
    kc: Object.assign({ cat: 'band', abbr: 'KC', pane: 'price', inputs: [LEN(20), NUM('mult', 2, 0.1, 10, 0.1), LEN(10, 'atrLen'), SRC()],
      calc: (R, p) => { const mid = ema(srcOf(R, p.src), p.len), a = atrF(R, p.atrLen); return { mid, up: zip(mid, a, (m, x) => m + p.mult * x), lo: zip(mid, a, (m, x) => m - p.mult * x) }; } }, BAND('#7fe3b5', 'rgba(127,227,181,0.06)')),
    dc: Object.assign({ cat: 'band', abbr: 'DC', pane: 'price', inputs: [LEN(20)],
      calc: (R, p) => { const up = highest(R.map(k => k.h), p.len), lo = lowest(R.map(k => k.l), p.len); return { up, lo, mid: zip(up, lo, (a, b) => (a + b) / 2) }; } }, BAND('#ff9f5a', 'rgba(255,159,90,0.06)')),
    env: Object.assign({ cat: 'band', abbr: 'ENV', pane: 'price', inputs: [LEN(20), NUM('pct', 2.5, 0.1, 50, 0.1), SRC(), MAT('SMA')],
      calc: (R, p) => { const mid = maBy(p.maType, srcOf(R, p.src), p.len); return { mid, up: mid.map(m => (fin(m) ? m * (1 + p.pct / 100) : null)), lo: mid.map(m => (fin(m) ? m * (1 - p.pct / 100) : null)) }; } }, BAND('#c38bff', null)),
    vwap: { cat: 'band', abbr: 'VWAP', pane: 'price', help: 'vwap', inputs: [{ k: 'anchor', t: 'sel', def: 'D', opts: ['D', 'W', 'M'], lab: 'anc' }, BOOL('bands', false), NUM('mult', 1, 0.1, 5, 0.1)],
      plots: [L('v', '#ff7ac0', { w: 1.6, dash: [6, 3], lab: 'VWAP' }), L('up', '#ff7ac0', { w: 1, lab: 'pl.upper' }), L('lo', '#ff7ac0', { w: 1, lab: 'pl.lower' })],
      calc: (R, p) => {
        const n = R.length, v = nulls(n), up = nulls(n), lo = nulls(n);
        let pv = 0, vv = 0, p2 = 0, key = null;
        for (let i = 0; i < n; i++) {
          const k = R[i], kk = periodKey(k.t, p.anchor);
          if (kk !== key) { pv = vv = p2 = 0; key = kk; }
          const tp = (k.h + k.l + k.c) / 3, w = k.v || 0;
          pv += tp * w; vv += w; p2 += tp * tp * w;
          const m = vv > 0 ? pv / vv : tp;
          v[i] = m;
          if (p.bands) { const sd = vv > 0 ? Math.sqrt(Math.max(0, p2 / vv - m * m)) : 0; up[i] = m + p.mult * sd; lo[i] = m - p.mult * sd; }
        }
        return { v, up, lo };
      } },
    // ---------------- trend ----------------
    psar: { cat: 'trend', abbr: 'SAR', pane: 'price', inputs: [NUM('start', 0.02, 0.001, 1, 0.01), NUM('inc', 0.02, 0.001, 1, 0.01), NUM('max', 0.2, 0.01, 2, 0.01)],
      plots: [L('v', '#eab654', { t: 'dots', lab: 'SAR' })],
      calc: (R, p) => {
        const n = R.length, out = nulls(n); if (n < 2) return { v: out };
        let up = R[1].c >= R[0].c, af = p.start, ep = up ? R[0].h : R[0].l, sar = up ? R[0].l : R[0].h;
        for (let i = 1; i < n; i++) {
          const k = R[i], pk = R[i - 1], pk2 = i > 1 ? R[i - 2] : pk;
          sar = sar + af * (ep - sar);
          if (up) {
            sar = Math.min(sar, pk.l, pk2.l);
            if (k.l < sar) { up = false; sar = ep; ep = k.l; af = p.start; }
            else if (k.h > ep) { ep = k.h; af = Math.min(af + p.inc, p.max); }
          } else {
            sar = Math.max(sar, pk.h, pk2.h);
            if (k.h > sar) { up = true; sar = ep; ep = k.h; af = p.start; }
            else if (k.l < ep) { ep = k.l; af = Math.min(af + p.inc, p.max); }
          }
          out[i] = sar;
        }
        return { v: out };
      } },
    st: { cat: 'trend', abbr: 'Supertrend', pane: 'price', inputs: [LEN(10, 'atrLen'), NUM('factor', 3, 0.1, 20, 0.1)],
      plots: [L('up', '#40de9a', { w: 2, lab: 'pl.up' }), L('dn', '#ff6f6f', { w: 2, lab: 'pl.down' })],
      calc: (R, p) => {
        const n = R.length, a = atrF(R, p.atrLen), up = nulls(n), dn = nulls(n);
        let pu = null, pl = null, tUp = false, started = false;
        for (let i = 0; i < n; i++) {
          if (!fin(a[i])) continue;
          const k = R[i], m = (k.h + k.l) / 2, pc = i ? R[i - 1].c : k.c;
          let bu = m + p.factor * a[i], bl = m - p.factor * a[i];
          if (pu != null) { if (!(bu < pu || pc > pu)) bu = pu; if (!(bl > pl || pc < pl)) bl = pl; }
          if (!started) { tUp = false; started = true; }
          else if (!tUp) tUp = k.c > bu;
          else tUp = !(k.c < bl);
          pu = bu; pl = bl;
          if (tUp) up[i] = bl; else dn[i] = bu;
        }
        return { up, dn };
      } },
    ichi: { cat: 'trend', abbr: 'Ichimoku', pane: 'price', inputs: [LEN(9, 'conv'), LEN(26, 'base'), LEN(52, 'spanB'), LEN(26, 'disp')],
      plots: [L('conv', '#5ab8ff', { w: 1.2, lab: 'pl.conv' }), L('base', '#ff6f6f', { w: 1.2, lab: 'pl.base' }), L('lag', '#7fe3b5', { w: 1, lab: 'pl.lag', shift: p => 1 - p.disp }),
        L('spanA', '#40de9a', { w: 1, lab: 'pl.spanA', shift: p => p.disp - 1 }), L('spanB', '#ff6f6f', { w: 1, lab: 'pl.spanB', shift: p => p.disp - 1 })],
      fills: [{ a: 'spanA', b: 'spanB', up: 'rgba(64,222,154,0.13)', dn: 'rgba(255,111,111,0.13)' }],
      calc: (R, p) => {
        const Hh = R.map(k => k.h), Ll = R.map(k => k.l);
        const mid = n => zip(highest(Hh, n), lowest(Ll, n), (a, b) => (a + b) / 2);
        const conv = mid(p.conv), base = mid(p.base);
        return { conv, base, spanA: zip(conv, base, (a, b) => (a + b) / 2), spanB: mid(p.spanB), lag: R.map(k => k.c) };
      } },
    alli: { cat: 'trend', abbr: 'Alligator', pane: 'price', inputs: [LEN(13, 'jaw'), LEN(8, 'teeth'), LEN(5, 'lips')],
      plots: [L('jaw', '#5ab8ff', { lab: 'in.jaw', shift: 8 }), L('teeth', '#ff6f6f', { lab: 'in.teeth', shift: 5 }), L('lips', '#40de9a', { lab: 'in.lips', shift: 3 })],
      calc: (R, p) => { const m = srcOf(R, 'hl2'); return { jaw: rma(m, p.jaw), teeth: rma(m, p.teeth), lips: rma(m, p.lips) }; } },
    zz: { cat: 'trend', abbr: 'ZigZag', pane: 'price', kind: 'zz', inputs: [NUM('dev', 5, 0.1, 50, 0.1), LEN(10, 'depth', 1, 200)], plots: [L('v', '#eab654', { w: 1.6, lab: 'ZigZag' })],
      calc: (R, p) => {
        const pts = []; const n = R.length; if (n < 2) return { pts };
        let trend = 0, hi = R[0].h, hiI = 0, lo = R[0].l, loI = 0, last = -Infinity;
        for (let i = 1; i < n; i++) {
          const k = R[i];
          if (trend >= 0) {
            if (k.h > hi) { hi = k.h; hiI = i; }
            if ((hi - k.l) / hi * 100 >= p.dev && hiI - last >= p.depth && (trend === 1 || hiI > loI)) { pts.push([hiI, hi]); last = hiI; trend = -1; lo = k.l; loI = i; continue; }
          }
          if (trend <= 0) {
            if (k.l < lo) { lo = k.l; loI = i; }
            if ((k.h - lo) / lo * 100 >= p.dev && loI - last >= p.depth && (trend === -1 || loI > hiI)) { pts.push([loI, lo]); last = loI; trend = 1; hi = k.h; hiI = i; }
          }
        }
        if (trend === 1) pts.push([hiI, hi]); else if (trend === -1) pts.push([loI, lo]);
        return { pts };
      } },
    piv: { cat: 'trend', abbr: 'Pivot', pane: 'price', kind: 'piv', inputs: [{ k: 'period', t: 'sel', def: 'auto', opts: ['auto', 'D', 'W', 'M'], lab: 'anc' }], plots: [L('v', '#eab654', { w: 1, lab: 'Pivot' })],
      calc: (R, p, iv) => {
        const per = p.period === 'auto' ? (iv < 864e5 ? 'D' : iv < 6048e5 ? 'W' : 'M') : p.period;
        const segs = []; let key = null, h = -Infinity, l = Infinity, c = null, seg = null;
        for (let i = 0; i < R.length; i++) {
          const k = R[i], kk = periodKey(k.t, per);
          if (kk !== key) {
            if (key !== null && c != null) {
              const P = (h + l + c) / 3, rg = h - l;
              seg = { i0: i, i1: i, P, R1: 2 * P - l, S1: 2 * P - h, R2: P + rg, S2: P - rg, R3: h + 2 * (P - l), S3: l - 2 * (h - P) };
              segs.push(seg);
            }
            key = kk; h = -Infinity; l = Infinity;
          }
          if (k.h > h) h = k.h; if (k.l < l) l = k.l; c = k.c;
          if (seg) seg.i1 = i;
        }
        return { segs };
      } },
    // ---------------- hacim ----------------
    vol: { cat: 'vol', abbr: 'Vol', pane: 'vol', help: 'hacim', inputs: [BOOL('showMa', true), LEN(20, 'maLen'), MAT('SMA'), NUM('hPct', 20, 5, 60, 1)],
      plots: [H('v', '#40de9a', 'vol', 'Vol'), L('ma', '#eab654', { w: 1.4, lab: 'pl.ma' })], fmt: 'vol',
      calc: (R, p) => { const v = R.map(k => k.v || 0); return { v, ma: p.showMa ? maBy(p.maType, v, p.maLen) : nulls(R.length) }; } },
    vp: { cat: 'vol', abbr: 'VP', pane: 'price', kind: 'vp', inputs: [LEN(24, 'rows', 6, 120), LEN(70, 'va', 10, 95)],
      plots: [L('up', 'rgba(64,222,154,0.42)', { lab: 'pl.up' }), L('dn', 'rgba(255,111,111,0.42)', { lab: 'pl.down' }), L('poc', '#eab654', { w: 1.4, lab: 'POC' })],
      calc: () => ({}) },
    obv: { cat: 'vol', abbr: 'OBV', pane: 'sub', inputs: [], plots: [L('v', '#5ab8ff', { lab: 'OBV' })], fmt: 'vol',
      calc: R => { let s = 0; return { v: R.map((k, i) => { if (i) s += k.c > R[i - 1].c ? k.v : k.c < R[i - 1].c ? -k.v : 0; return s; }) }; } },
    cmf: { cat: 'vol', abbr: 'CMF', pane: 'sub', inputs: [LEN(20)], plots: [L('v', '#40de9a', { lab: 'CMF' })], levels: [0],
      calc: (R, p) => { const mfv = R.map(k => (k.h > k.l ? ((k.c - k.l) - (k.h - k.c)) / (k.h - k.l) * k.v : 0)); return { v: zip(sumW(mfv, p.len), sumW(R.map(k => k.v || 0), p.len), (a, b) => (b ? a / b : 0)) }; } },
    ad: { cat: 'vol', abbr: 'A/D', pane: 'sub', inputs: [], plots: [L('v', '#5ab8ff', { lab: 'A/D' })], fmt: 'vol',
      calc: R => { let s = 0; return { v: R.map(k => { s += k.h > k.l ? ((k.c - k.l) - (k.h - k.c)) / (k.h - k.l) * k.v : 0; return s; }) }; } },
    vo: { cat: 'vol', abbr: 'VO', pane: 'sub', inputs: [LEN(5, 'short'), LEN(10, 'long')], plots: [L('v', '#ff9f5a', { lab: 'VO %' })], levels: [0],
      calc: (R, p) => { const v = R.map(k => k.v || 0), a = ema(v, p.short), b = ema(v, p.long); return { v: zip(a, b, (x, y) => (y ? (x - y) / y * 100 : 0)) }; } },
    // piyasa seansları: fiyat penceresinin altında ince renkli şeritler (ya da arka plan). Hesap grafik motorunda, AD.sessions ile yapılır;
    // seans saatleri takvim bilgisidir, fiyat verisi değildir (geleceği göstermez, yalnızca mumların olduğu aralığa çizilir).
    sess: { cat: 'vol', abbr: 'Sessions', labKey: 'ix.sessAbbr', pane: 'price', kind: 'sess',
      inputs: [{ k: 'style', t: 'sel', def: 'strip', opts: ['strip', 'bg'], lab: 'sty' }],
      plots: [SES('syd', '#5fc8e6', 'hx.syd'), SES('tok', '#ff8fa8', 'hx.tok'), SES('lon', '#eab654', 'hx.lon'), SES('ny', '#a98bff', 'hx.ny')],
      calc: () => ({}) },
    rvol: { cat: 'vol', abbr: 'RVOL', pane: 'sub', inputs: [LEN(20)], plots: [H('v', '#40de9a', 'rvol', 'RVOL')], levels: [1, 2],
      calc: (R, p) => { const v = R.map(k => k.v || 0), s = sma(v, p.len); return { v: v.map((x, i) => (i > 0 && fin(s[i - 1]) && s[i - 1] > 0 ? x / s[i - 1] : null)) }; } },
    // ---------------- osilatörler ----------------
    rsi: { cat: 'osc', abbr: 'RSI', pane: 'sub', help: 'rsi', inputs: [LEN(14), SRC(), BOOL('showMa', false), LEN(14, 'maLen'), MAT('SMA')],
      plots: [L('v', '#c38bff', { lab: 'RSI' }), L('ma', '#eab654', { w: 1.2, lab: 'pl.ma' })], levels: [70, 30], range: [0, 100], zone: true,
      calc: (R, p) => { const v = rsi(srcOf(R, p.src), p.len); return { v, ma: p.showMa ? maBy(p.maType, v, p.maLen) : nulls(R.length) }; } },
    macd: { cat: 'osc', abbr: 'MACD', pane: 'sub', help: 'macd', inputs: [LEN(12, 'fast'), LEN(26, 'slow'), LEN(9, 'signal'), SRC()],
      plots: [H('hist', '#40de9a', 'macd', 'pl.hist'), L('macd', '#5ab8ff', { lab: 'MACD' }), L('signal', '#ff9f5a', { lab: 'pl.signal' })], levels: [0],
      calc: (R, p) => { const m = macd(srcOf(R, p.src), p.fast, p.slow, p.signal); return { macd: m.line, signal: m.signal, hist: m.hist }; } },
    stoch: { cat: 'osc', abbr: 'Stoch', pane: 'sub', inputs: [LEN(14, 'k'), LEN(3, 'smoothK'), LEN(3, 'd')],
      plots: [L('k', '#5ab8ff', { lab: '%K' }), L('d', '#ff9f5a', { lab: '%D' })], levels: [80, 20], range: [0, 100], zone: true,
      calc: (R, p) => {
        const hh = highest(R.map(k => k.h), p.k), ll = lowest(R.map(k => k.l), p.k);
        const raw = R.map((k, i) => (fin(hh[i]) ? (hh[i] > ll[i] ? (k.c - ll[i]) / (hh[i] - ll[i]) * 100 : 50) : null));
        const kk = chain(raw, x => sma(x, p.smoothK)); return { k: kk, d: chain(kk, x => sma(x, p.d)) };
      } },
    srsi: { cat: 'osc', abbr: 'Stoch RSI', pane: 'sub', inputs: [LEN(3, 'smoothK'), LEN(3, 'd'), LEN(14, 'rsiLen'), LEN(14, 'stochLen'), SRC()],
      plots: [L('k', '#5ab8ff', { lab: '%K' }), L('d', '#ff9f5a', { lab: '%D' })], levels: [80, 20], range: [0, 100], zone: true,
      calc: (R, p) => {
        const r = rsi(srcOf(R, p.src), p.rsiLen);
        const raw = chain(r, x => { const hh = highest(x, p.stochLen), ll = lowest(x, p.stochLen); return x.map((v, i) => (fin(hh[i]) ? (hh[i] > ll[i] ? (v - ll[i]) / (hh[i] - ll[i]) * 100 : 50) : null)); });
        const kk = chain(raw, x => sma(x, p.smoothK)); return { k: kk, d: chain(kk, x => sma(x, p.d)) };
      } },
    cci: { cat: 'osc', abbr: 'CCI', pane: 'sub', inputs: [LEN(20), SRC('hlc3')], plots: [L('v', '#7fe3b5', { lab: 'CCI' })], levels: [100, -100], zone: true,
      calc: (R, p) => {
        const tp = srcOf(R, p.src), m = sma(tp, p.len), out = nulls(R.length);
        for (let i = p.len - 1; i < tp.length; i++) { let md = 0; for (let j = i - p.len + 1; j <= i; j++) md += Math.abs(tp[j] - m[i]); md /= p.len; out[i] = md ? (tp[i] - m[i]) / (0.015 * md) : 0; }
        return { v: out };
      } },
    mfi: { cat: 'osc', abbr: 'MFI', pane: 'sub', inputs: [LEN(14)], plots: [L('v', '#c38bff', { lab: 'MFI' })], levels: [80, 20], range: [0, 100], zone: true,
      calc: (R, p) => {
        const tp = srcOf(R, 'hlc3'), pos = tp.map((v, i) => (i && v > tp[i - 1] ? v * R[i].v : 0)), neg = tp.map((v, i) => (i && v < tp[i - 1] ? v * R[i].v : 0));
        return { v: zip(sumW(pos, p.len), sumW(neg, p.len), (a, b) => (b ? 100 - 100 / (1 + a / b) : 100)).map((v, i) => (i >= p.len ? v : null)) };
      } },
    wpr: { cat: 'osc', abbr: '%R', pane: 'sub', inputs: [LEN(14)], plots: [L('v', '#c38bff', { lab: '%R' })], levels: [-20, -80], range: [-100, 0], zone: true,
      calc: (R, p) => { const hh = highest(R.map(k => k.h), p.len), ll = lowest(R.map(k => k.l), p.len); return { v: R.map((k, i) => (fin(hh[i]) ? (hh[i] > ll[i] ? (hh[i] - k.c) / (hh[i] - ll[i]) * -100 : -50) : null)) }; } },
    mom: { cat: 'osc', abbr: 'MOM', pane: 'sub', inputs: [LEN(10), SRC()], plots: [L('v', '#5ab8ff', { lab: 'MOM' })], levels: [0],
      calc: (R, p) => { const s = srcOf(R, p.src); return { v: s.map((v, i) => (i >= p.len ? v - s[i - p.len] : null)) }; } },
    roc: { cat: 'osc', abbr: 'ROC', pane: 'sub', inputs: [LEN(9), SRC()], plots: [L('v', '#5ab8ff', { lab: 'ROC' })], levels: [0],
      calc: (R, p) => { const s = srcOf(R, p.src); return { v: s.map((v, i) => (i >= p.len && s[i - p.len] ? (v / s[i - p.len] - 1) * 100 : null)) }; } },
    ao: { cat: 'osc', abbr: 'AO', pane: 'sub', inputs: [LEN(5, 'fast'), LEN(34, 'slow')], plots: [H('v', '#40de9a', 'ao', 'AO')], levels: [0],
      calc: (R, p) => { const m = srcOf(R, 'hl2'); return { v: zip(sma(m, p.fast), sma(m, p.slow), (a, b) => a - b) }; } },
    uo: { cat: 'osc', abbr: 'UO', pane: 'sub', inputs: [LEN(7, 'p1'), LEN(14, 'p2'), LEN(28, 'p3')], plots: [L('v', '#ff9f5a', { lab: 'UO' })], levels: [70, 30], range: [0, 100],
      calc: (R, p) => {
        const bp = R.map((k, i) => k.c - Math.min(k.l, i ? R[i - 1].c : k.l)), tr = R.map((k, i) => Math.max(k.h, i ? R[i - 1].c : k.h) - Math.min(k.l, i ? R[i - 1].c : k.l));
        const avg = n => zip(sumW(bp, n), sumW(tr, n), (a, b) => (b ? a / b : 0));
        const a1 = avg(p.p1), a2 = avg(p.p2), a3 = avg(p.p3);
        return { v: a1.map((v, i) => (fin(v) && fin(a2[i]) && fin(a3[i]) ? 100 * (4 * v + 2 * a2[i] + a3[i]) / 7 : null)) };
      } },
    bbp: { cat: 'osc', abbr: '%B', pane: 'sub', inputs: [LEN(20), NUM('mult', 2, 0.1, 10, 0.1), SRC()], plots: [L('v', '#8fb8ff', { lab: '%B' })], levels: [1, 0], zone: true,
      calc: (R, p) => { const s = srcOf(R, p.src), m = sma(s, p.len), sd = stdev(s, p.len); return { v: s.map((v, i) => (fin(m[i]) ? (sd[i] ? (v - (m[i] - p.mult * sd[i])) / (2 * p.mult * sd[i]) : 0.5) : null)) }; } },
    aroon: { cat: 'trend', abbr: 'Aroon', pane: 'sub', inputs: [LEN(14)], plots: [L('up', '#ff9f5a', { lab: 'pl.up' }), L('dn', '#5ab8ff', { lab: 'pl.down' })], range: [0, 100], levels: [70, 30],
      calc: (R, p) => {
        const n = R.length, up = nulls(n), dn = nulls(n);
        for (let i = p.len; i < n; i++) {
          let hi = -Infinity, hiI = i, lo = Infinity, loI = i;
          for (let j = i - p.len; j <= i; j++) { if (R[j].h >= hi) { hi = R[j].h; hiI = j; } if (R[j].l <= lo) { lo = R[j].l; loI = j; } }
          up[i] = 100 * (p.len - (i - hiI)) / p.len; dn[i] = 100 * (p.len - (i - loI)) / p.len;
        }
        return { up, dn };
      } },
    adx: { cat: 'trend', abbr: 'ADX', pane: 'sub', inputs: [LEN(14, 'diLen'), LEN(14, 'adxLen')],
      plots: [L('adx', '#eab654', { w: 1.8, lab: 'ADX' }), L('plus', '#40de9a', { w: 1.2, lab: '+DI' }), L('minus', '#ff6f6f', { w: 1.2, lab: '−DI' })], levels: [25],
      calc: (R, p) => {
        const pdm = R.map((k, i) => { if (!i) return 0; const u = k.h - R[i - 1].h, d = R[i - 1].l - k.l; return u > d && u > 0 ? u : 0; });
        const mdm = R.map((k, i) => { if (!i) return 0; const u = k.h - R[i - 1].h, d = R[i - 1].l - k.l; return d > u && d > 0 ? d : 0; });
        const trr = rma(trueRange(R), p.diLen), plus = zip(rma(pdm, p.diLen), trr, (a, b) => (b ? 100 * a / b : 0)), minus = zip(rma(mdm, p.diLen), trr, (a, b) => (b ? 100 * a / b : 0));
        const dx = zip(plus, minus, (a, b) => (a + b ? Math.abs(a - b) / (a + b) : 0));
        return { adx: chain(dx, x => rma(x, p.adxLen)).map(v => (fin(v) ? v * 100 : null)), plus, minus };
      } },
    // ---------------- oynaklık ----------------
    atr: { cat: 'volat', abbr: 'ATR', pane: 'sub', inputs: [LEN(14), MAT('RMA')], plots: [L('v', '#ff7ac0', { lab: 'ATR' })],
      calc: (R, p) => ({ v: maBy(p.maType, trueRange(R), p.len) }) },
    bbw: { cat: 'volat', abbr: 'BBW', pane: 'sub', inputs: [LEN(20), NUM('mult', 2, 0.1, 10, 0.1), SRC()], plots: [L('v', '#8fb8ff', { lab: 'BBW' })],
      calc: (R, p) => { const s = srcOf(R, p.src), m = sma(s, p.len), sd = stdev(s, p.len); return { v: zip(m, sd, (a, b) => (a ? 2 * p.mult * b / a : 0)) }; } }
  };
  Object.keys(CAT).forEach(id => { CAT[id].id = id; CAT[id].fills = CAT[id].fills || []; CAT[id].levels = CAT[id].levels || []; });
  const CATS = ['ma', 'band', 'trend', 'osc', 'vol', 'volat'];

  /* Girdileri tanıma göre düzelt (eksik → varsayılan, sınır dışı → sınıra çek) */
  function params(id, p) {
    const m = CAT[id], out = {};
    if (!m) return out;
    for (const inp of m.inputs) {
      let v = p && p[inp.k] !== undefined ? p[inp.k] : inp.def;
      if (inp.t === 'int') { v = Math.round(+v); if (!isFinite(v)) v = inp.def; v = Math.max(inp.min, Math.min(inp.max, v)); }
      else if (inp.t === 'num') { v = +v; if (!isFinite(v)) v = inp.def; v = Math.max(inp.min, Math.min(inp.max, v)); }
      else if (inp.t === 'bool') v = !!v;
      else if (inp.t === 'sel') { if (inp.opts.indexOf(v) < 0) v = inp.def; }
      out[inp.k] = v;
    }
    return out;
  }
  function run(id, rows, p, iv) {
    const m = CAT[id];
    if (!m || !rows || !rows.length) return {};
    try { return m.calc(rows, params(id, p), iv || 3.6e6) || {}; } catch (e) { return {}; }
  }
  /* Grafik açıklama satırındaki kısa ad: "EMA 20", "BB 20 2", "MACD 12 26 9" */
  function shortLabel(id, p) {
    const m = CAT[id]; if (!m) return id;
    if (m.labKey) return root.AD && root.AD.t ? root.AD.t(m.labKey) : m.abbr;
    const q = params(id, p), parts = [m.abbr];
    for (const inp of m.inputs) {
      const v = q[inp.k];
      if (inp.k === 'maLen' && !q.showMa) continue;
      if (inp.t === 'int' || inp.t === 'num') parts.push(String(v));
      else if (inp.k === 'src' && v !== inp.def) parts.push(v);
      else if (inp.k === 'maType' && v !== inp.def) parts.push(v);
    }
    if (id === 'vol') return q.showMa ? m.abbr + ' ' + q.maLen : m.abbr;
    if (id === 'vwap' || id === 'piv') return m.abbr;
    return parts.join(' ');
  }
  /* Eski açık/kapalı ayarlarını yeni listeye çevir */
  function migrate(old) {
    const map = { ema9: ['ema', { len: 9 }], ema21: ['ema', { len: 21 }], sma20: ['sma', { len: 20 }], sma50: ['sma', { len: 50 }], bb: ['bb', {}], vwap: ['vwap', {}], vol: ['vol', {}], rsi: ['rsi', {}], macd: ['macd', {}] };
    const list = [];
    Object.keys(map).forEach(k => { if (old && old[k]) list.push({ type: map[k][0], p: map[k][1] }); });
    return list;
  }
  const DEFAULT_LIST = Object.freeze([{ type: 'vol', p: {} }, { type: 'ema', p: { len: 9 } }, { type: 'ema', p: { len: 21 } }, { type: 'rsi', p: {} }]);

  const api = { sma, ema, wma, rma, bollinger, rsi, macd, vwap, heikin, fibLevels, FIB, compute, DEFS, DEFAULTS,
    CAT, CATS, params, run, shortLabel, migrate, DEFAULT_LIST, srcOf, maBy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ADInd = api;
})(typeof window !== 'undefined' ? window : globalThis);
