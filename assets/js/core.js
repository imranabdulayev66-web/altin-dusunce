/* Altın Düşünce — ortak araçlar
   Biçimlendirme, veri istemcisi (Binance açık API + Alternative.me), açıkça etiketli demo veri,
   metrik açıklama paneli ve menü. */
(function () {
  'use strict';
  const AD = window.AD = window.AD || {};
  const cfg = AD.config = Object.assign(
    { social: {}, videos: {}, demoAuto: false, refreshTickers: 30, refreshDetails: 300 },
    window.AD_CONFIG || {}
  );

  /* ---------------- Biçimlendirme (Türkçe) ---------------- */
  const nfCache = {};
  const N = (min, max) => nfCache[min + '-' + max] ||
    (nfCache[min + '-' + max] = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: min, maximumFractionDigits: max }));
  const compactNF = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumSignificantDigits: 3 });
  const fin = v => typeof v === 'number' && isFinite(v);
  function priceDigits(a) {
    a = Math.abs(a);
    if (a >= 100) return [2, 2];
    if (a >= 1) return [2, 4];
    if (a >= 0.01) return [4, 6];
    return [6, 8];
  }
  const minus = '\u2212';
  AD.fmt = {
    price(v) { if (!fin(v)) return '—'; const d = priceDigits(v); return (v < 0 ? minus : '') + N(d[0], d[1]).format(Math.abs(v)); },
    num(v, d) { d = d == null ? 2 : d; return fin(v) ? (v < 0 ? minus : '') + N(d, d).format(Math.abs(v)) : '—'; },
    int(v) { return fin(v) ? N(0, 0).format(v) : '—'; },
    /* v bir oran: 0.0525 → +%5,25 */
    pct(v, d, sign) {
      if (!fin(v)) return '—';
      d = d == null ? 2 : d;
      const s = v < 0 ? minus : (sign !== false && v > 0 ? '+' : '');
      return s + '%' + N(d, d).format(Math.abs(v * 100));
    },
    usd(v, d) { if (!fin(v)) return '—'; d = d == null ? 2 : d; return (v < 0 ? minus : '') + '$' + N(d, d).format(Math.abs(v)); },
    usdSigned(v, d) { if (!fin(v)) return '—'; return (v > 0 ? '+' : '') + AD.fmt.usd(v, d); },
    compact(v) { return fin(v) ? compactNF.format(v) : '—'; },
    usdCompact(v) { return fin(v) ? '$' + compactNF.format(v) : '—'; },
    x(v) { return fin(v) ? N(2, 2).format(v) + '×' : '—'; },
    time(t) { return new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); },
    hm(t, utc) { return new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: utc ? 'UTC' : undefined }); },
    date(t, utc) { return new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: utc ? 'UTC' : undefined }); },
    dateShort(t, utc) { return new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: utc ? 'UTC' : undefined }); },
    ago(t) {
      const s = Math.max(0, Math.round((Date.now() - t) / 1000));
      if (s < 5) return 'az önce';
      if (s < 60) return s + ' sn önce';
      const m = Math.round(s / 60); if (m < 60) return m + ' dk önce';
      const h = Math.round(m / 60); if (h < 48) return h + ' sa önce';
      return Math.round(h / 24) + ' gün önce';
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
  AD.ready = fn => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn());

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
    { s: 'PAXGUSDT', b: 'PAXG', name: 'Altın (PAXG)', cat: 'altin', proxy: true }
  ];
  AD.asset = s => AD.assets.find(a => a.s === s) || { s, b: s.replace(/USDT$/, ''), name: s, cat: 'kripto' };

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
        throw new ApiError(j.msg || 'Geçersiz istek', j.code, 400);
      }
      if (r.status === 429 || r.status === 418) throw new ApiError('Çok fazla istek gönderildi; biraz bekleyip tekrar dene.', 'rate', r.status);
      last = new ApiError('HTTP ' + r.status, 'http', r.status);
    }
    throw last || new Error('Bağlantı kurulamadı');
  }
  AD.sourceHost = () => (liveBase || BASES[0]).replace('https://', '');

  function parseTicker(t) {
    const high = +t.highPrice, low = +t.lowPrice;
    return {
      s: t.symbol, price: +t.lastPrice, chg: +t.priceChangePercent / 100, open: +t.openPrice,
      high, low, vol: +t.volume, qvol: +t.quoteVolume, trades: +t.count,
      range: low > 0 ? (high - low) / low : null, at: +t.closeTime
    };
  }
  function parseKline(k) {
    return { t: +k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4], v: +k[5], ct: +k[6], qv: +k[7], n: +k[8], tbb: +k[9], tbq: +k[10] };
  }
  AD.parseKline = parseKline;

  async function withFallback(liveFn, demoFn) {
    if (AD.demoMode) return Object.assign(demoFn(), { demo: true });
    try {
      const r = await liveFn();
      return Object.assign(r, { demo: false });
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
        if (!rows.length) throw new ApiError('Boş yanıt', 'empty', 0);
        return { rows, at: Date.now() };
      }, () => ({ rows: AD.demo.fng(limit), at: Date.now() }));
    },
    async news() {
      const r = await fetch('data/news.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('Haber dosyası okunamadı');
      return r.json();
    }
  };

  AD.fngTR = { 'Extreme Fear': 'Aşırı korku', 'Fear': 'Korku', 'Neutral': 'Nötr', 'Greed': 'Açgözlülük', 'Extreme Greed': 'Aşırı açgözlülük' };
  AD.fngClass = v => v < 25 ? 'Extreme Fear' : v < 45 ? 'Fear' : v <= 55 ? 'Neutral' : v <= 75 ? 'Greed' : 'Extreme Greed';

  /* ---------------- Demo veri (gerçek değildir, her yerde etiketlenir) ---------------- */
  function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  const IMS = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '1h': 3.6e6, '4h': 1.44e7, '1d': 8.64e7 };
  AD.intervalMs = IMS;
  const DEMO = {
    BTCUSDT: [96000, 0.028, 1.6e9], ETHUSDT: [3400, 0.036, 8e8], BNBUSDT: [690, 0.03, 1.2e8], SOLUSDT: [185, 0.048, 3e8],
    XRPUSDT: [2.2, 0.05, 2.5e8], DOGEUSDT: [0.31, 0.055, 1.5e8], ADAUSDT: [0.88, 0.05, 8e7], TRXUSDT: [0.26, 0.03, 6e7],
    AVAXUSDT: [36, 0.055, 6e7], LINKUSDT: [21, 0.05, 7e7], LTCUSDT: [104, 0.045, 5e7], DOTUSDT: [6.8, 0.05, 4e7], PAXGUSDT: [2650, 0.009, 2e7]
  };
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
      const anchor = t => p[0] * Math.exp(0.18 * Math.sin(t / 7.8e9 + (hashStr(symbol) % 7)) + 0.07 * Math.sin(t / 1.3e9));
      const seedBase = hashStr(symbol + '|' + interval);
      let price = anchor(start);
      const out = [];
      for (let t = start; t <= end && out.length < limit; t += ms) {
        const r = rng(seedBase ^ hashStr(String(t / ms)));
        const regime = 0.75 + 0.6 * Math.pow(Math.sin(t / 2.6e8 + (seedBase % 11)), 2);
        const ret = sig * regime * gauss(r) + 0.03 * (Math.log(anchor(t)) - Math.log(price));
        const o = price, c = o * Math.exp(ret);
        const h = Math.max(o, c) * Math.exp(Math.abs(gauss(r)) * sig * 0.45 * regime);
        const l = Math.min(o, c) * Math.exp(-Math.abs(gauss(r)) * sig * 0.45 * regime);
        const qv = p[2] * (ms / 8.64e7) * Math.exp(0.35 * gauss(r)) * (1 + 0.6 * Math.abs(ret) / sig);
        const buy = Math.max(0.25, Math.min(0.75, 0.5 + 0.12 * ret / sig + 0.04 * gauss(r)));
        const n = Math.max(1, Math.round(qv / 900));
        out.push([t, o, h, l, c, qv / c, t + ms - 1, qv, n, (qv * buy) / c, qv * buy, '0']);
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
    const head = AD.$('.site-head');
    if (head && !AD.$('.demo-bar')) {
      const bar = document.createElement('div');
      bar.className = 'demo-bar';
      bar.setAttribute('role', 'status');
      bar.innerHTML = cfg.demoOnly
        ? '<div class="wrap"><span><span class="live-dot demo"></span> <b>Önizleme:</b> Bu önizleme dış sitelere bağlanamadığı için fiyatlar ve mumlar örnektir. Yayındaki sitede canlı Binance verisi görünür.</span></div>'
        : '<div class="wrap"><span><span class="live-dot demo"></span> <b>Demo modu:</b> Canlı veriye bağlanılamadı. Görülen fiyatlar ve mumlar örnektir, gerçek piyasa verisi değildir.</span>' +
          '<button type="button" class="btn btn-sm btn-ghost" id="demo-retry">Canlı veriyi tekrar dene</button></div>';
      head.insertAdjacentElement('afterend', bar);
      const rb = AD.$('#demo-retry');
      if (rb) rb.addEventListener('click', () => location.reload());
    }
    if (first) document.dispatchEvent(new CustomEvent('ad:demo'));
  };
  /* Yalnızca önizleme kopyasında açılır: canlı bağlantı hiç denenmez */
  if (cfg.demoOnly) { AD.demoMode = true; AD.ready(() => AD.enableDemo()); }

  /* Kaynak satırı: "Binance · 3 sn önce" ya da "DEMO" */
  AD.sourceChip = (res, label) => res && res.demo
    ? '<span class="chip chip-warn"><span class="live-dot demo"></span> Demo veri</span>'
    : '<span class="chip"><span class="live-dot"></span> ' + AD.esc(label || 'Binance') + ' · <span data-ago="' + (res ? res.at : Date.now()) + '">' + AD.fmt.ago(res ? res.at : Date.now()) + '</span></span>';
  setInterval(() => AD.$$('[data-ago]').forEach(el => { el.textContent = AD.fmt.ago(+el.dataset.ago); }), 5000);

  /* Hata kutusu + demo düğmesi */
  AD.errorBox = function (el, err, retry) {
    const msg = err && err.code === 'rate' ? err.message : 'Canlı veriye şu an ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene.';
    el.innerHTML = '<div class="err"><p style="margin:0 0 10px">' + AD.esc(msg) + '</p><div class="row">' +
      '<button type="button" class="btn btn-sm btn-ghost" data-act="retry">Tekrar dene</button>' +
      '<button type="button" class="btn btn-sm btn-dark" data-act="demo">Demo verilerle göster</button></div></div>';
    el.querySelector('[data-act=retry]').addEventListener('click', retry);
    el.querySelector('[data-act=demo]').addEventListener('click', () => { AD.enableDemo(); retry(); });
  };

  /* ---------------- Metrik açıklamaları ---------------- */
  AD.metrics = {
    price: { t: 'Fiyat', d: 'Bu varlığın Binance\'te en son alınıp satıldığı fiyat. USDT cinsindendir; 1 USDT yaklaşık 1 dolardır.', m: 'Şu anki piyasa fiyatını.', n: 'Başka borsalardaki fiyatı ya da varlığın "gerçek değerini" göstermez.' },
    chg: { t: '24 saatlik değişim', d: 'Şu anki fiyatın, tam 24 saat önceki fiyata göre yüzde kaç değiştiği. Yeşil yükseliş, kırmızı düşüş demektir.', m: 'Son 24 saatin toplam sonucunu.', n: 'Gün içinde ne kadar inip çıktığını göstermez. Yarın ne olacağını söylemez.' },
    qvol: { t: '24 saatlik hacim', d: 'Son 24 saatte Binance\'te bu varlıkla yapılan bütün alım-satımların toplam dolar (USDT) tutarı.', m: 'İlginin ve işlem yoğunluğunun büyüklüğünü.', n: 'Bütün piyasanın hacmini göstermez; yalnızca Binance spot piyasasını gösterir. Fiyatın yönünü söylemez.' },
    range: { t: 'Oynaklık (24 saatlik aralık)', d: 'Son 24 saatte en düşük fiyattan en yüksek fiyata yüzde kaç fark oluştuğu. Yüksekse fiyat çok sallanıyor demektir; hem risk hem fırsat büyür.', m: 'Fiyatın ne kadar geniş bir alanda gidip geldiğini.', n: 'Yönü göstermez. Geçmiş 24 saati anlatır, gelecek 24 saati değil.', f: '(24s en yüksek − 24s en düşük) ÷ 24s en düşük' },
    activity: { t: 'Aktivite (normale göre)', d: 'Son 24 saatlik hacmin, önceki 7 günün günlük ortalama hacmine oranı. 1,00× normal, 2,00× normalin iki katı yoğunluk demektir.', m: 'Bugün bu varlıkla her zamankinden daha çok ilgilenilip ilgilenilmediğini.', n: 'Yoğunluğun alımdan mı satıştan mı geldiğini göstermez. Yalnızca Binance verisidir.', f: '24s hacim ÷ önceki 7 tam günün ortalama günlük hacmi' },
    taker: { t: 'Alıcı payı (yaklaşık gösterge)', d: 'Son 24 saatte Binance\'te "beklemeden hemen al" (piyasa emriyle alım) işlemlerinin toplam hacimdeki payı. %50\'nin üstü aceleci alıcıların, altı aceleci satıcıların daha fazla olduğunu gösterir.', m: 'Binance\'te hangi tarafın daha aceleci olduğunu, yaklaşık olarak.', n: 'Bütün piyasayı temsil etmez. Bekleyen emirleri (emir defterini) göstermez. Tek başına al-sat sinyali değildir.', f: 'Son 24 saatlik mumlarda: piyasa emriyle alım hacmi ÷ toplam hacim' },
    fng: { t: 'Korku ve Açgözlülük Endeksi', d: 'Kripto piyasasındaki genel duyguyu 0 ile 100 arasında gösteren bir puan. 0\'a yakın değerler korkuyu, 100\'e yakın değerler açgözlülüğü gösterir. Alternative.me hesaplar; oynaklık, hacim, sosyal medya, Bitcoin hakimiyeti ve arama trendleri gibi verileri birleştirir. Günde bir kez güncellenir.', m: 'Piyasanın genel ruh halini.', n: 'Alıcı-satıcı baskısını ölçmez. Fiyatın yönünü söylemez; tek başına işlem sinyali değildir.', src: '<a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener">Alternative.me yöntem sayfası</a>' },
    paxg: { t: 'PAXG (altın göstergesi)', d: 'PAXG, her birinin 1 ons fiziksel altına dayandığı belirtilen bir kripto token. Fiyatı genelde spot altına yakın gider; bu yüzden burada altının yaklaşık göstergesi olarak kullanılıyor.', m: 'Altın fiyatının seviyesini ve yönünü, yaklaşık olarak.', n: 'Spot altın (XAUUSD) fiyatının kendisi değildir; arada küçük farklar olabilir. Hacmi altın piyasasının hacmi değildir.' },
    spark: { t: '24 saatlik çizgi', d: 'Son 24 saatteki saatlik kapanış fiyatlarından çizilen küçük grafik. Yönü bir bakışta görmek içindir.', m: 'Son 24 saatin genel yönünü.', n: 'Ayrıntılı analiz için yeterli değildir.' },
    trades: { t: 'İşlem sayısı', d: 'Son 24 saatte Binance\'te gerçekleşen alım-satım işlemlerinin adedi.', m: 'Kaç kez işlem yapıldığını.', n: 'İşlemlerin büyüklüğünü ve yönünü göstermez.' }
  };

  function ensureDialog() {
    let d = AD.$('#xp-dialog');
    if (d) return d;
    d = document.createElement('dialog');
    d.className = 'sheet'; d.id = 'xp-dialog'; d.setAttribute('aria-labelledby', 'xp-title');
    d.innerHTML = '<div class="sheet-in"><button type="button" class="sheet-close" aria-label="Kapat">×</button><h3 id="xp-title"></h3><div id="xp-body"></div></div>';
    document.body.appendChild(d);
    d.querySelector('.sheet-close').addEventListener('click', () => d.close());
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    return d;
  }
  AD.explain = function (key) {
    let m = AD.metrics[key];
    if (!m && AD.glossary) {
      const g = AD.glossary.find(x => x.id === key);
      if (g) m = { t: g.term, d: g.long || g.short, m: g.measures, n: g.notMeasures, ex: g.example };
    }
    if (!m) return;
    const d = ensureDialog();
    AD.$('#xp-title', d).textContent = m.t;
    let html = '<p class="muted" style="margin-top:6px">' + AD.esc(m.d) + '</p><dl class="xp">';
    if (m.ex) html += '<dt>Örnek</dt><dd>' + AD.esc(m.ex) + '</dd>';
    if (m.m) html += '<dt>Ne ölçer?</dt><dd>' + AD.esc(m.m) + '</dd>';
    if (m.n) html += '<dt>Ne ölçmez?</dt><dd>' + AD.esc(m.n) + '</dd>';
    if (m.f) html += '<dt>Nasıl hesaplanır?</dt><dd>' + AD.esc(m.f) + '</dd>';
    html += '</dl>';
    if (m.src) html += '<p class="small dim" style="margin-top:14px">Kaynak: ' + m.src + '</p>';
    AD.$('#xp-body', d).innerHTML = html;
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  };
  AD.q = (key, label) => '<button type="button" class="qb" data-x="' + key + '">' + AD.esc(label) + '</button>';
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-x]');
    if (b) { e.preventDefault(); AD.explain(b.dataset.x); }
  });

  /* ---------------- Menü ve alt bilgi ---------------- */
  AD.ready(() => {
    const btn = AD.$('.menu-btn'), nav = AD.$('.nav');
    if (btn && nav) {
      btn.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        btn.textContent = open ? '×' : '☰';
      });
    }
    const soc = AD.$('#foot-social');
    if (soc) {
      const names = { youtube: 'YouTube', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', x: 'X' };
      const links = Object.keys(names).filter(k => cfg.social[k]);
      soc.innerHTML = links.length
        ? links.map(k => '<a class="chip chip-gold" href="' + AD.esc(cfg.social[k]) + '" target="_blank" rel="noopener">' + names[k] + '</a>').join('')
        : Object.keys(names).map(k => '<span class="chip">' + names[k] + '</span>').join('') + '<span class="small dim" style="flex-basis:100%">Bağlantılar yakında eklenecek.</span>';
    }
    const y = AD.$('#foot-year'); if (y) y.textContent = new Date().getFullYear();
  });
})();
