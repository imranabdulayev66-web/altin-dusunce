/* Altın Düşünce — ortak araçlar
   Dile göre biçimlendirme, veri istemcisi (Binance açık API + Alternative.me), açıkça etiketli demo veri,
   açıklama paneli, canlı fiyat şeridi, menü ve dil düğmesi. */
(function () {
  'use strict';
  const AD = window.AD = window.AD || {};
  const cfg = AD.config = Object.assign(
    { social: {}, videos: {}, demoAuto: false, demoOnly: false, refreshTickers: 30, refreshDetails: 300 },
    window.AD_CONFIG || {}
  );
  const t = (k, p) => (AD.t ? AD.t(k, p) : k);
  const ready = AD.i18nReady || Promise.resolve();
  AD.ready = fn => {
    ready.then(() => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn()));
  };

  /* ---------------- Sahip modu ----------------
     Site sahibinin kendi cihazında Challenge Lab, ayrıntılı değerlendirme ve ileride ücretli olacak her şey açık olur.
     config.owner.hash = SHA-256("ad-owner:" + kod). Kodun kendisi sitede ve depoda yoktur; yalnızca sahipte durur.
     Açmak için bir sayfayı bir kez …#sahip=KOD ile açmak yeter: kod adres çubuğundan hemen silinir, cihazda saklanır.
     Yeni kod (eskisi geçersiz olur): node tools/owner.mjs */
  const OWN_KEY = 'ad.owner';
  function sha256hex(str) {   // eşzamanlı SHA-256 (sayfa betikleri yüklenmeden karar verilsin diye)
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
      0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
      0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
      0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const b = new TextEncoder().encode(str), n = b.length, size = ((n + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(size); m.set(b); m[n] = 0x80;
    const dv = new DataView(m.buffer); dv.setUint32(size - 4, (n * 8) >>> 0); dv.setUint32(size - 8, Math.floor(n / 0x20000000));
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Uint32Array(64);
    const r = (x, k) => (x >>> k) | (x << (32 - k));
    for (let o = 0; o < size; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) w[i] = (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0;
      let [a, bb, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      [a, bb, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
    }
    return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }
  AD._sha256 = sha256hex;
  const ownHash = String((cfg.owner && cfg.owner.hash) || '').toLowerCase();
  const ownOk = code => !!(ownHash && code && /^[A-Za-z0-9_-]{16,64}$/.test(code) && sha256hex('ad-owner:' + code) === ownHash);
  let ownCode = null;
  AD.ownerMsg = '';
  try {
    const m = /^#sahip=([^&]*)$/.exec(location.hash || '');
    if (m) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* önizleme çerçevesi */ }
      if (ownOk(m[1])) { localStorage.setItem(OWN_KEY, m[1]); AD.ownerMsg = 'on'; } else AD.ownerMsg = 'bad';
    }
    ownCode = localStorage.getItem(OWN_KEY);
  } catch (e) { /* depolama kapalı */ }
  AD.owner = ownOk(ownCode);
  if (ownCode && !AD.owner) { try { localStorage.removeItem(OWN_KEY); } catch (e) { /* yok */ } }   // kod değiştirildiyse eskisi unutulur
  AD.ownerExit = () => { try { localStorage.removeItem(OWN_KEY); } catch (e) { /* yok */ } location.reload(); };
  AD.toast = function (msg, ms) {
    let el = document.getElementById('ad-toast');
    if (!el) { el = document.createElement('div'); el.id = 'ad-toast'; el.className = 'ad-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.textContent = msg; el.classList.add('show');
    clearTimeout(AD._toastT); AD._toastT = setTimeout(() => el.classList.remove('show'), ms || 5000);
  };

  /* ---------------- Dile göre biçimlendirme ---------------- */
  const loc = () => AD.fmtLocale || AD.locale || 'tr-TR';          // bkz. i18n.js: dil verisi yoksa yedek biçim
  const AZF = AD.lang === 'az' && AD.fmtLocale !== AD.locale;      // Azərbaycanca verisi olmayan tarayıcı: elle düzelt
  const cache = {};
  const ltr = AD.ltr = s => (AD.rtl ? '\u2066' + s + '\u2069' : s);         // sağdan sola dillerde "1.17×" ters dönmesin
  const cur = s => s.replace('US$', '$');                         // bazı dillerde (ör. Arapça) dar sembol yine 'US$' çıkıyor
  const NF = (key, opts) => cache[loc() + key] || (cache[loc() + key] = new Intl.NumberFormat(loc(), opts));
  const fin = v => typeof v === 'number' && isFinite(v);
  function priceDigits(a) {
    a = Math.abs(a);
    if (a >= 100) return [2, 2];
    if (a >= 1) return [2, 4];
    if (a >= 0.01) return [4, 6];
    return [6, 8];
  }
  function azCompact(v) {                                          // 46,6 mlrd · 1,23 mln · 950 min
    const a = Math.abs(v), sig = NF('c3', { maximumSignificantDigits: 3 });
    for (const [n, u] of [[1e12, 'trln'], [1e9, 'mlrd'], [1e6, 'mln'], [1e3, 'min']]) if (a >= n) return sig.format(v / n) + ' ' + u;
    return sig.format(v);
  }
  const plus = (v, d) => (Number((v).toFixed(d)) > 0 ? '+' : '');
  let rtf = null;
  AD.fmt = {
    price(v) { if (!fin(v)) return '—'; const d = priceDigits(v); return NF('p' + d, { minimumFractionDigits: d[0], maximumFractionDigits: d[1] }).format(v); },
    num(v, d) { d = d == null ? 2 : d; return fin(v) ? NF('n' + d, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v) : '—'; },
    int(v) { return fin(v) ? NF('i', { maximumFractionDigits: 0 }).format(v) : '—'; },
    /* v bir oran: 0.0525 → +%5,25 (dile göre) */
    pct(v, d, sign) {
      if (!fin(v)) return '—';
      d = d == null ? 2 : d;
      if (AZF) return (sign === false ? '' : plus(v * 100, d)) + AD.fmt.num(v * 100, d) + '%';
      return NF('pc' + d + (sign === false ? 'n' : 's'), { style: 'percent', minimumFractionDigits: d, maximumFractionDigits: d, signDisplay: sign === false ? 'auto' : 'exceptZero' }).format(v);
    },
    usd(v, d) { if (!fin(v)) return '—'; d = d == null ? 2 : d; if (AZF) return AD.fmt.num(v, d) + ' $'; return cur(NF('u' + d, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: d, maximumFractionDigits: d }).format(v)); },
    usdSigned(v, d) { if (!fin(v)) return '—'; d = d == null ? 2 : d; if (AZF) return plus(v, d) + AD.fmt.num(v, d) + ' $'; return cur(NF('us' + d, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: d, maximumFractionDigits: d, signDisplay: 'exceptZero' }).format(v)); },
    compact(v) { if (AZF && fin(v)) return azCompact(v); return fin(v) ? NF('c', { notation: 'compact', maximumSignificantDigits: 3 }).format(v) : '—'; },
    usdCompact(v) { if (AZF && fin(v)) return azCompact(v) + ' $'; return fin(v) ? cur(NF('uc', { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', notation: 'compact', maximumSignificantDigits: 3 }).format(v)) : '—'; },
    x(v) { return fin(v) ? ltr(AD.fmt.num(v, 2) + '×') : '—'; },
    time(ts) { return new Date(ts).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', second: '2-digit' }); },
    hm(ts, utc) { return new Date(ts).toLocaleTimeString(loc(), { hour: '2-digit', minute: '2-digit', timeZone: utc ? 'UTC' : undefined }); },
    date(ts, utc) { return AD.fixDate(new Date(ts).toLocaleDateString(loc(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: utc ? 'UTC' : undefined })); },
    dateShort(ts, utc) { return AD.fixDate(new Date(ts).toLocaleDateString(loc(), { day: 'numeric', month: 'short', timeZone: utc ? 'UTC' : undefined })); },
    ago(ts) {
      if (AD.relFallback) {
        const sec = (ts - Date.now()) / 1000, mn = sec / 60, hr = mn / 60;
        return Math.abs(sec) < 60 ? AD.relFallback(0, 'second') : Math.abs(mn) < 60 ? AD.relFallback(mn, 'minute') : Math.abs(hr) < 48 ? AD.relFallback(hr, 'hour') : AD.relFallback(hr / 24, 'day');
      }
      try { rtf = rtf || new Intl.RelativeTimeFormat(loc(), { numeric: 'auto', style: 'short' }); } catch (e) { return AD.fmt.hm(ts); }
      const s = Math.round((ts - Date.now()) / 1000);
      if (Math.abs(s) < 60) return rtf.format(Math.abs(s) < 5 ? 0 : s, 'second');
      const m = Math.round(s / 60); if (Math.abs(m) < 60) return rtf.format(m, 'minute');
      const h = Math.round(m / 60); if (Math.abs(h) < 48) return rtf.format(h, 'hour');
      return rtf.format(Math.round(h / 24), 'day');
    }
  };
  AD.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  AD.$ = (sel, root) => (root || document).querySelector(sel);
  AD.$$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  AD.store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* yok say */ } }
  };

  /* ---------------- Varlıklar ---------------- */
  AD.assets = [
    { s: 'BTCUSDT', b: 'BTC', name: 'Bitcoin', cat: 'kripto' },
    { s: 'ETHUSDT', b: 'ETH', name: 'Ethereum', cat: 'kripto' },
    { s: 'BNBUSDT', b: 'BNB', name: 'BNB', cat: 'kripto' },
    { s: 'SOLUSDT', b: 'SOL', name: 'Solana', cat: 'kripto' },
    { s: 'XRPUSDT', b: 'XRP', name: 'XRP', cat: 'kripto' },
    { s: 'DOGEUSDT', b: 'DOGE', name: 'Dogecoin', cat: 'kripto' },
    { s: 'ADAUSDT', b: 'ADA', name: 'Cardano', cat: 'kripto' },
    { s: 'TRXUSDT', b: 'TRX', name: 'TRON', cat: 'kripto' },
    { s: 'AVAXUSDT', b: 'AVAX', name: 'Avalanche', cat: 'kripto' },
    { s: 'LINKUSDT', b: 'LINK', name: 'Chainlink', cat: 'kripto' },
    { s: 'LTCUSDT', b: 'LTC', name: 'Litecoin', cat: 'kripto' },
    { s: 'DOTUSDT', b: 'DOT', name: 'Polkadot', cat: 'kripto' },
    { s: 'PAXGUSDT', b: 'PAXG', name: 'PAX Gold', cat: 'altin', proxy: true }
  ];
  AD.asset = s => AD.assets.find(a => a.s === s) || { s, b: s.replace(/USDT$/, ''), name: s, cat: 'kripto' };
  AD.assetName = a => (a.proxy ? t('asset.paxg') : a.name);

  /* ---------------- Veri istemcisi ---------------- */
  const BASES = ['https://data-api.binance.vision', 'https://api.binance.com', 'https://api1.binance.com', 'https://api-gcp.binance.com'];
  let liveBase = null;
  AD.demoMode = false;
  class ApiError extends Error {
    constructor(msg, code, status) { super(msg); this.code = code; this.status = status; }
  }
  AD.ApiError = ApiError;
  function timedFetch(url, ms) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tm = setTimeout(() => { if (ctl) ctl.abort(); }, ms);
    return fetch(url, { signal: ctl ? ctl.signal : undefined, cache: 'no-store' }).finally(() => clearTimeout(tm));
  }
  async function binance(path, params) {
    const qs = new URLSearchParams(params || {}).toString();
    const order = liveBase ? [liveBase].concat(BASES.filter(b => b !== liveBase)) : BASES.slice();
    let last = null;
    for (const base of order) {
      let r;
      try { r = await timedFetch(base + path + (qs ? '?' + qs : ''), 8000); }
      catch (e) { last = e; continue; }
      if (r.ok) { liveBase = base; return r.json(); }
      if (r.status === 400) {
        let j = {}; try { j = await r.json(); } catch (e) { /* boş */ }
        throw new ApiError(j.msg || 'Bad request', j.code, 400);
      }
      if (r.status === 429 || r.status === 418) throw new ApiError('rate', 'rate', r.status);
      last = new ApiError('HTTP ' + r.status, 'http', r.status);
    }
    throw last || new Error('network');
  }
  function parseTicker(x) {
    const high = +x.highPrice, low = +x.lowPrice;
    return {
      s: x.symbol, price: +x.lastPrice, chg: +x.priceChangePercent / 100, open: +x.openPrice,
      high, low, vol: +x.volume, qvol: +x.quoteVolume, trades: +x.count,
      range: low > 0 ? (high - low) / low : null, at: +x.closeTime
    };
  }
  function parseKline(k) {
    return { t: +k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], ct: +k[6], qv: +k[7], n: +k[8], tbb: +k[9], tbq: +k[10] };
  }
  AD.parseKline = parseKline;
  async function withFallback(liveFn, demoFn) {
    if (AD.demoMode) return Object.assign(demoFn(), { demo: true });
    try {
      return Object.assign(await liveFn(), { demo: false });
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) throw e;
      if (cfg.demoAuto) { AD.enableDemo(); return Object.assign(demoFn(), { demo: true }); }
      throw e;
    }
  }
  AD.data = {
    async tickers(symbols) {
      return withFallback(async () => {
        let raw;
        try {
          raw = await binance('/api/v3/ticker/24hr', { symbols: JSON.stringify(symbols) });
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 400)) throw e;
          const res = await Promise.allSettled(symbols.map(s => binance('/api/v3/ticker/24hr', { symbol: s })));
          raw = res.filter(x => x.status === 'fulfilled').map(x => x.value);
          if (!raw.length) throw e;
        }
        return { rows: raw.map(parseTicker), at: Date.now() };
      }, () => ({ rows: symbols.map(s => AD.demo.ticker(s)), at: Date.now() }));
    },
    async klines(symbol, interval, opt) {
      opt = opt || {};
      const p = { symbol, interval, limit: Math.min(opt.limit || 500, 1000) };
      if (opt.startTime != null) p.startTime = Math.round(opt.startTime);
      if (opt.endTime != null) p.endTime = Math.round(opt.endTime);
      return withFallback(
        async () => ({ rows: (await binance('/api/v3/klines', p)).map(parseKline), at: Date.now() }),
        () => ({ rows: AD.demo.klines(symbol, interval, opt).map(parseKline), at: Date.now() })
      );
    },
    async fng(limit) {
      limit = limit || 30;
      return withFallback(async () => {
        const r = await timedFetch('https://api.alternative.me/fng/?limit=' + limit, 8000);
        if (!r.ok) throw new ApiError('HTTP ' + r.status, 'http', 0);
        const j = await r.json();
        const rows = (j.data || []).map(d => ({ value: +d.value, cls: d.value_classification, t: +d.timestamp * 1000 }));
        if (!rows.length) throw new ApiError('empty', 'empty', 0);
        return { rows, at: Date.now() };
      }, () => ({ rows: AD.demo.fng(limit), at: Date.now() }));
    },
    async news() {
      const r = await fetch('data/news.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('news');
      return r.json();
    }
  };
  const FNG = { 'Extreme Fear': 'fng.xfear', 'Fear': 'fng.fear', 'Neutral': 'fng.neutral', 'Greed': 'fng.greed', 'Extreme Greed': 'fng.xgreed' };
  AD.fngName = cls => t(FNG[cls] || 'fng.neutral');
  AD.fngClass = v => (v < 25 ? 'Extreme Fear' : v < 45 ? 'Fear' : v <= 55 ? 'Neutral' : v <= 75 ? 'Greed' : 'Extreme Greed');

  /* ---------------- Demo veri (gerçek değildir, her yerde etiketlenir) ---------------- */
  function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; let x = a;
      x = Math.imul(x ^ (x >>> 15), x | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const IMS = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '1h': 3.6e6, '4h': 1.44e7, '1d': 8.64e7, '1w': 6.048e8 };
  AD.intervalMs = IMS;
  const DEMO = {
    BTCUSDT: [96000, 0.028, 1.6e9], ETHUSDT: [3400, 0.036, 8e8], BNBUSDT: [690, 0.03, 1.2e8], SOLUSDT: [185, 0.048, 3e8],
    XRPUSDT: [2.2, 0.05, 2.5e8], DOGEUSDT: [0.31, 0.055, 1.5e8], ADAUSDT: [0.88, 0.05, 8e7], TRXUSDT: [0.26, 0.03, 6e7],
    AVAXUSDT: [36, 0.055, 6e7], LINKUSDT: [21, 0.05, 7e7], LTCUSDT: [104, 0.045, 5e7], DOTUSDT: [6.8, 0.05, 4e7], PAXGUSDT: [2650, 0.009, 2e7]
  };
  /* demo verisinde gün içi döngü (UTC): kripto hacmi genelde Avrupa + Amerika saatlerinde artar, Asya gecesinde ve hafta sonu azalır.
     Hafta içi gün ortalaması ≈ 1. Yalnızca çevrimdışı/demo gösterim içindir; gerçek veride bu sayfa Binance mumlarını kullanır. */
  function seasonAt(x) {
    const H = (x / 3.6e6) % 24, d = new Date(x).getUTCDay();
    const g = (c, w) => { let z = Math.abs(H - c); z = Math.min(z, 24 - z); return Math.exp(-z * z / (2 * w * w)); };
    let v = (0.58 + 0.62 * g(14.5, 2.6) + 0.24 * g(0.5, 1.3) + 0.14 * g(8.5, 1.4)) / 0.8;
    if (d === 6 || (d === 0 && H < 20)) v *= 0.66;
    return v;
  }
  function season(x, ms) {
    if (ms >= 6.048e8) return 1;
    if (ms >= 8.64e7) { const d = new Date(x).getUTCDay(); return d === 6 || d === 0 ? 0.72 : 1.08; }
    const n = Math.max(1, Math.min(8, Math.round(ms / 3.6e6)));
    let v = 0; for (let i = 0; i < n; i++) v += seasonAt(x + (i + 0.5) * ms / n);
    return v / n;
  }
  AD.demo = {
    klines(symbol, interval, opt) {
      opt = opt || {};
      const ms = IMS[interval] || 3.6e6;
      const p = DEMO[symbol] || [50, 0.05, 3e7];
      const limit = Math.min(opt.limit || 500, 1000);
      const now = Date.now();
      let start;
      if (opt.startTime != null) start = Math.ceil(opt.startTime / ms) * ms;
      else start = (Math.floor((opt.endTime != null ? opt.endTime : now) / ms) - limit + 1) * ms;
      const end = Math.min(opt.endTime != null ? opt.endTime : start + limit * ms - 1, now);
      const sig = p[1] * Math.sqrt(ms / 8.64e7);
      const anchor = x => p[0] * Math.exp(0.18 * Math.sin(x / 7.8e9 + (hashStr(symbol) % 7)) + 0.07 * Math.sin(x / 1.3e9));
      const seedBase = hashStr(symbol + '|' + interval);
      let price = anchor(start);
      const out = [];
      for (let x = start; x <= end && out.length < limit; x += ms) {
        const r = rng(seedBase ^ hashStr(String(x / ms)));
        const regime = 0.75 + 0.6 * Math.pow(Math.sin(x / 2.6e8 + (seedBase % 11)), 2);
        const sn = season(x, ms), sg = sig * (0.7 + 0.3 * sn);
        const ret = sg * regime * gauss(r) + 0.03 * (Math.log(anchor(x)) - Math.log(price));
        const o = price, c = o * Math.exp(ret);
        const h = Math.max(o, c) * Math.exp(Math.abs(gauss(r)) * sg * 0.45 * regime);
        const l = Math.min(o, c) * Math.exp(-Math.abs(gauss(r)) * sg * 0.45 * regime);
        const qv = p[2] * (ms / 8.64e7) * sn * Math.exp(0.35 * gauss(r)) * (1 + 0.6 * Math.abs(ret) / sg);
        const buy = Math.max(0.25, Math.min(0.75, 0.5 + 0.12 * ret / sg + 0.04 * gauss(r)));
        out.push([x, o, h, l, c, qv / c, x + ms - 1, qv, Math.max(1, Math.round(qv / 900)), (qv * buy) / c, qv * buy, '0']);
        price = c;
      }
      return out;
    },
    ticker(symbol) {
      const k = AD.demo.klines(symbol, '1h', { limit: 24 }).map(parseKline);
      const high = Math.max.apply(null, k.map(x => x.h)), low = Math.min.apply(null, k.map(x => x.l));
      const first = k[0], last = k[k.length - 1];
      const sum = f => k.reduce((s, x) => s + x[f], 0);
      return { s: symbol, price: last.c, chg: last.c / first.o - 1, open: first.o, high, low, vol: sum('v'), qvol: sum('qv'), trades: sum('n'), range: (high - low) / low, at: Date.now() };
    },
    fng(limit) {
      const day = Math.floor(Date.now() / 8.64e7);
      const rows = [];
      for (let i = 0; i < limit; i++) {
        const d = day - i;
        const v = Math.max(6, Math.min(94, Math.round(50 + 24 * Math.sin(d / 9) + 9 * Math.sin(d / 2.3))));
        rows.push({ value: v, cls: AD.fngClass(v), t: d * 8.64e7 });
      }
      return rows;
    }
  };

  AD.enableDemo = function () {
    const first = !AD.demoMode;
    AD.demoMode = true;
    const head = AD.$('.hd');
    if (head && !AD.$('.demo-bar')) {
      const bar = document.createElement('div');
      bar.className = 'demo-bar';
      bar.setAttribute('role', 'status');
      bar.innerHTML = '<div class="wrap"><span><span class="live-dot demo"></span> ' + AD.esc(t(cfg.demoOnly ? 'demo.preview' : 'demo.bar')) + '</span>' +
        (cfg.demoOnly ? '' : '<button type="button" class="btn btn-sm btn-glass" id="demo-retry">' + AD.esc(t('demo.retry')) + '</button>') + '</div>';
      head.insertAdjacentElement('afterend', bar);
      const rb = AD.$('#demo-retry');
      if (rb) rb.addEventListener('click', () => location.reload());
    }
    if (first) document.dispatchEvent(new CustomEvent('ad:demo'));
  };
  if (cfg.demoOnly) { AD.demoMode = true; AD.ready(() => AD.enableDemo()); }

  AD.sourceChip = (res, label) => (res && res.demo
    ? '<span class="chip chip-warn"><span class="live-dot demo"></span> ' + AD.esc(t('demo.chip')) + '</span>'
    : '<span class="chip"><span class="live-dot"></span> ' + AD.esc(label || 'Binance') + ' · <span data-ago="' + (res ? res.at : Date.now()) + '">' + AD.esc(AD.fmt.ago(res ? res.at : Date.now())) + '</span></span>');
  setInterval(() => AD.$$('[data-ago]').forEach(el => { el.textContent = AD.fmt.ago(+el.dataset.ago); }), 10000);

  AD.errorBox = function (el, err, retry) {
    const msg = err && err.code === 'rate' ? t('err.rate') : t('err.live');
    el.innerHTML = '<div class="err"><p style="margin:0 0 10px">' + AD.esc(msg) + '</p><div class="row">' +
      '<button type="button" class="btn btn-sm btn-glass" data-act="retry">' + AD.esc(t('btn.retry')) + '</button>' +
      '<button type="button" class="btn btn-sm btn-dark" data-act="demo">' + AD.esc(t('btn.demo')) + '</button></div></div>';
    el.querySelector('[data-act=retry]').addEventListener('click', retry);
    el.querySelector('[data-act=demo]').addEventListener('click', () => { AD.enableDemo(); retry(); });
  };

  /* ---------------- Açıklama paneli (metrik ya da sözlük terimi) ---------------- */
  function ensureDialog() {
    let d = AD.$('#xp-dialog');
    if (d) return d;
    d = document.createElement('dialog');
    d.className = 'sheet'; d.id = 'xp-dialog'; d.setAttribute('aria-labelledby', 'xp-title');
    d.innerHTML = '<div class="sheet-in"><div class="sheet-head"><h3 id="xp-title"></h3><button type="button" class="sheet-close" aria-label="' + AD.esc(t('c.close')) + '">×</button></div><div id="xp-body"></div></div>';
    document.body.appendChild(d);
    d.querySelector('.sheet-close').addEventListener('click', () => d.close());
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    return d;
  }
  AD.explain = function (key) {
    let m = null;
    if (AD.th('m.' + key + '.t')) {
      m = { t: t('m.' + key + '.t'), d: AD.th('m.' + key + '.d'), m: AD.th('m.' + key + '.m'), n: AD.th('m.' + key + '.n'), f: AD.th('m.' + key + '.f'), src: key === 'fng' };
    } else if (AD.th('g.' + key + '.t')) {
      m = { t: t('g.' + key + '.t'), d: AD.th('g.' + key + '.l') || AD.th('g.' + key + '.s'), ex: AD.th('g.' + key + '.e'), m: AD.th('g.' + key + '.m'), n: AD.th('g.' + key + '.n'),
            fb: !AD.own('g.' + key + '.t') };                        // bu dilde yoksa İngilizce metin gelir
    }
    if (!m) return;
    const d = ensureDialog();
    AD.$('#xp-title', d).textContent = m.t;
    const sheetIn = AD.$('.sheet-in', d) || d;                       // İngilizce yedek metin soldan sağa okunsun
    if (m.fb) { sheetIn.setAttribute('lang', 'en'); sheetIn.setAttribute('dir', 'ltr'); } else { sheetIn.removeAttribute('lang'); sheetIn.removeAttribute('dir'); }
    let html = '<p class="muted" style="margin-top:6px">' + AD.esc(m.d) + '</p><dl class="xp">';
    if (m.ex) html += '<dt>' + AD.esc(t('c.example')) + '</dt><dd>' + AD.esc(m.ex) + '</dd>';
    if (m.m) html += '<dt>' + AD.esc(t('c.measures')) + '</dt><dd>' + AD.esc(m.m) + '</dd>';
    if (m.n) html += '<dt>' + AD.esc(t('c.notMeasures')) + '</dt><dd>' + AD.esc(m.n) + '</dd>';
    if (m.f) html += '<dt>' + AD.esc(t('c.formula')) + '</dt><dd>' + AD.esc(m.f) + '</dd>';
    html += '</dl>';
    if (m.src) html += '<p class="small dim" style="margin-top:14px">' + AD.esc(t('c.source')) + ': <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener">Alternative.me</a></p>';
    AD.$('#xp-body', d).innerHTML = html;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  };
  AD.q = (key, label) => '<button type="button" class="qb" data-x="' + key + '">' + AD.esc(label) + '</button>';
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-x]');
    if (b) { e.preventDefault(); AD.explain(b.dataset.x); }
  });

  /* ---------------- Canlı fiyat şeridi ---------------- */
  const TICK = ['BTCUSDT', 'ETHUSDT', 'PAXGUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'TRXUSDT', 'AVAXUSDT', 'LINKUSDT', 'LTCUSDT'];
  AD.renderTicker = function (rows) {
    const el = AD.$('#ticker-track');
    if (!el || !rows || !rows.length) return;
    const by = {}; rows.forEach(r => { by[r.s] = r; });
    const one = TICK.filter(s => by[s]).map(s => {
      const r = by[s], a = AD.asset(s);
      return '<span class="tk"><b>' + AD.esc(a.proxy ? 'PAXG' : a.b) + '</b>' + AD.esc(AD.fmt.price(r.price)) +
        ' <span class="' + (r.chg >= 0 ? 'up' : 'down') + '">' + AD.esc(AD.fmt.pct(r.chg)) + '</span></span>';
    }).join('');
    el.innerHTML = one + one;
    el.style.animationDuration = Math.max(30, TICK.length * 5) + 's';
  };
  async function loadTicker() {
    if (!AD.$('#ticker-track') || AD.tickerManaged) return;
    try { const r = await AD.data.tickers(TICK); AD.renderTicker(r.rows); } catch (e) { /* şerit sessizce boş kalır */ }
  }

  /* ---------------- Menü, dil, alt bilgi, görünme efekti ---------------- */
  AD.ready(() => {
    const btn = AD.$('#menu-btn'), nav = AD.$('#nav');
    if (btn && nav) {
      btn.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? '×' : '☰';
      });
    }
    const lb = AD.$('#lang-btn');
    if (lb) lb.addEventListener('click', () => AD.openLangs && AD.openLangs());
    const soc = AD.$('#foot-social');
    if (soc) soc.innerHTML = AD.socialHTML();
    const own = AD.$('#foot-owner');
    if (own && AD.owner) {
      own.innerHTML = '<span class="chip chip-gold">' + AD.esc(t('own.badge')) + '</span><button type="button" class="own-x" id="own-exit">' + AD.esc(t('own.exit')) + '</button>';
      AD.$('#own-exit').addEventListener('click', AD.ownerExit);
    }
    if (AD.ownerMsg) AD.toast(t(AD.ownerMsg === 'on' ? 'own.on' : 'own.bad'));
    const y = AD.$('#foot-year'); if (y) y.textContent = new Date().getFullYear();
    setTimeout(loadTicker, 50);
    setInterval(() => { if (document.visibilityState === 'visible') loadTicker(); }, 60000);
  });
  AD.socialHTML = function () {
    const names = { youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', x: 'X' };
    const s = cfg.social || {};
    const have = Object.keys(names).filter(k => s[k]);
    return Object.keys(names).map(k => s[k]
      ? '<a class="chip chip-gold" href="' + AD.esc(s[k]) + '" target="_blank" rel="noopener">' + names[k] + '</a>'
      : '<span class="chip">' + names[k] + '</span>').join('') +
      (have.length ? '' : '<span class="small dim" style="flex-basis:100%">' + AD.esc(t('foot.soon')) + '</span>');
  };

  /* Uygulama olarak yüklenince sayfa kabuğu çevrimdışı da açılsın (yalnızca gerçek sitede; önizlemede ve yerel denemede kapalı) */
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !cfg.demoOnly && !window.claude) {
    window.addEventListener('load', () => { try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* desteklenmiyor */ } });
  }
})();
