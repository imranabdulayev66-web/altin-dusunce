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

  const api = { sma, ema, bollinger, rsi, macd, vwap, heikin, fibLevels, FIB, compute, DEFS, DEFAULTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ADInd = api;
})(typeof window !== 'undefined' ? window : globalThis);
