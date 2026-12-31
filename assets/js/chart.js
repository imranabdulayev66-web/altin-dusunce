/* Altın Düşünce — bağımlılıksız grafik motoru (canvas)
   Akıcı kaydırma (bırakınca süzülür), imleç ya da parmak merkezli yakınlaştırma (tekerlek, iki parmak, düğmeler),
   fiyat ekseninden dikey, zaman ekseninden yatay ölçekleme, çift dokunuşla sıfırlama, dokunarak gezilen artı imleç,
   grafik türleri (mum, Heikin Ashi, çubuk, çizgi, alan), gösterge kataloğundaki her gösterge (aynı göstergeden birden çok),
   alt pencereler, hacim profili, pivotlar, ZigZag; çizimler (çizgiler, kanal, Fibonacci, Gann, Elliott, XABCD, şekiller, fırça, notlar,
   ölçüm, uzun / kısa pozisyon): basıp sürükleyerek ya da noktaları sırayla koyarak çizilir, dokununca seçilir, sürükleyerek taşınır,
   uçlarından değişir, silinir; mıknatıs noktaları mumun fiyatına yapıştırır; geri al bütün değişiklikleri geri getirir;
   göstergenin çizgisine çift tıklayınca ya da basılı tutunca ayar açma; canlı mum güncelleme, sola kaydırınca eski veri.
   Göstergeler yalnızca grafikte görünen (açılmış) mumlarla hesaplanır. */
(function () {
  'use strict';
  const AD = window.AD = window.AD || {};
  const C = {
    up: '#40de9a', down: '#ff6f6f', grid: 'rgba(170,190,235,0.065)', axis: '#8d99af', text: '#c7d0e0',
    gold: '#eab654', goldHi: '#ffe39b', cross: 'rgba(245,226,162,0.55)', link: 'rgba(143,211,255,0.75)', volUp: 'rgba(64,222,154,0.30)', volDown: 'rgba(255,111,111,0.30)',
    sep: 'rgba(170,190,235,0.13)', hline: '#8fd3ff', tline: '#ffd166', ray: '#c9a7ff', rect: '#8fd3ff', fib: '#eab654', line: '#f3c766', tag: '#1d2536'
  };
  /* Fiyat ölçeği ve eksen yazıları: küçük / orta / büyük (uygulama ayarı, bütün grafiklerde geçerli) */
  const SIZES = { s: [11, 10], m: [12, 11], l: [13, 12] };
  let FONT, FONT_B, FONT_S, FS = 12;
  function setFonts(sz) {
    const z = SIZES[sz] || SIZES.s; FS = z[0];
    FONT = z[0] + 'px Montserrat, system-ui, sans-serif';
    FONT_B = '600 ' + z[1] + 'px Montserrat, system-ui, sans-serif';
    FONT_S = z[1] + 'px Montserrat, system-ui, sans-serif';
  }
  const PREF = { scale: 's', grid: true, lastTag: true, countdown: true, ymode: 'lin' };
  const YMODES = ['lin', 'log', 'pct'];                           // fiyat ölçeği: normal, logaritmik, yüzde
  const DEF_UP = '#40de9a', DEF_DN = '#ff6f6f';
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; };
  const ALL = new Set();                                          // açık grafikler: ayar değişince yeniden çizilir
  /* Uygulama ayarlarını uygular: { scale:'s'|'m'|'l', grid, lastTag, countdown, up:'#rrggbb', down:'#rrggbb', ymode:'lin'|'log'|'pct' } */
  AD.chartPrefs = function (p) {
    p = p || {};
    PREF.scale = SIZES[p.scale] ? p.scale : 's';
    PREF.grid = p.grid !== false; PREF.lastTag = p.lastTag !== false; PREF.countdown = p.countdown !== false;
    const ym = YMODES.indexOf(p.ymode) >= 0 ? p.ymode : 'lin', ymChanged = ym !== PREF.ymode;
    PREF.ymode = ym;
    setFonts(PREF.scale);
    C.up = HEX.test(p.up || '') ? p.up : DEF_UP; C.down = HEX.test(p.down || '') ? p.down : DEF_DN;
    C.volUp = hexA(C.up, 0.30); C.volDown = hexA(C.down, 0.30);
    ALL.forEach(c => { c._aw = 0; if (ymChanged) c.autoScale(); else c.req(); });   // ölçek türü değişince elle ölçek sıfırlanır
    return Object.assign({}, PREF, { up: C.up, down: C.down });
  };
  setFonts('s');
  try { AD.chartPrefs(JSON.parse(localStorage.getItem('ad.app.set') || '{}') || {}); } catch (e) { /* varsayılanlar */ }
  /* Çizim araçları: kaç noktayla konduğu (0: serbest fırça). Uzun / kısa pozisyon tek dokunuşla konur, üç noktayla saklanır. */
  const DTOOL = {
    t: 2, ray: 2, ext: 2, h: 1, hray: 1, v: 1, cross: 1, chan: 3,
    fib: 2, fibx: 3, fibt: 2, gfan: 2, gbox: 2,
    ew5: 6, ew3: 4, xabcd: 5,
    rect: 2, ell: 2, tri: 3, brush: 0,
    txt: 1, arrow: 2, mup: 1, mdn: 1,
    prng: 2, drng: 2, meas: 2, long: 1, short: 1
  };
  const isTool = k => Object.prototype.hasOwnProperty.call(DTOOL, k);
  const PANE_MIN = 22, PANE_SHOW = 30;                             // katlanmış alt pencere (yalnızca adı) ve çizginin çizildiği en küçük yükseklik
  const NEED = ty => (ty === 'long' || ty === 'short' ? 3 : DTOOL[ty] || 0);   // kayıttaki nokta sayısı (fırçada 0: en az iki)
  const BRUSH_MAX = 400;
  const BOXY = { rect: 1, ell: 1, gbox: 1, prng: 1, drng: 1, meas: 1 };      // dört köşesinden ve kenar ortalarından tutulan araçlar
  /* Üstüne metin yazılabilen çizimler (seçiliyken "+" düğmesi çıkar; yazı aracının kendisi ayrı: txt) */
  const LBL = { t: 1, ray: 1, ext: 1, arrow: 1, h: 1, hray: 1, v: 1, rect: 1, ell: 1, tri: 1, chan: 1 };
  const TSIZE = { 1: 0, 2: 3, 3: 7 };                             // yazı boyutu: küçük / orta / büyük (eksen yazısına eklenen piksel)
  const LBL_MAX = 160;
  const HEX6 = /^#[0-9a-f]{6}$/i;
  /* Çizimin görünüşü: c renk (#rrggbb), op koyuluk (0,1–1), w kalınlık (1–4), ls çizgi türü ('d' kesik, 'p' noktalı), ts yazı boyutu (1–3) */
  const pickStyle = o => {
    const r = {}; if (!o || typeof o !== 'object') return r;
    if (typeof o.c === 'string' && HEX6.test(o.c)) r.c = o.c.toLowerCase();
    if (o.op != null && isFinite(o.op)) r.op = Math.round(clampN(+o.op, 0.1, 1) * 100) / 100;
    if (o.w != null && isFinite(o.w)) r.w = clampN(Math.round(+o.w), 1, 4);
    if (o.ls === 'd' || o.ls === 'p') r.ls = o.ls;
    if (o.ts === 1 || o.ts === 2 || o.ts === 3) r.ts = o.ts;
    return r;
  };
  /* Pozisyon hesabı (uzun / kısa pozisyon çiziminde z): m 'r' riskten lot, 'q' lottan risk; r risk tutarı, u '$' ya da '%',
     a kasa ($), q lot, cs bir lotun kaç birim (coin) olduğu */
  const posNum = v => (v != null && v !== '' && isFinite(v) && +v > 0 ? +v : 0);
  function posNorm(z) {
    if (!z || typeof z !== 'object') return null;
    const o = { m: z.m === 'q' ? 'q' : 'r', u: z.u === '%' ? '%' : '$' };
    const r = posNum(z.r), a = posNum(z.a), q = posNum(z.q), cs = posNum(z.cs);
    if (r) o.r = Math.min(r, o.u === '%' ? 100 : 1e12);
    if (a) o.a = Math.min(a, 1e13);
    if (q) o.q = Math.min(q, 1e12);
    if (cs) o.cs = Math.min(cs, 1e9);
    return o.r || o.q || o.a ? o : null;
  }
  /* Pozisyon büyüklüğü: s 1 uzun / -1 kısa; e giriş, tp hedef, sl stop. Riskten: birim = risk ÷ (giriş ile stop arası);
     lottan: birim = lot × bir lotun birimi. Kâr / zarar fiyat farkıyla hesaplanır (komisyon ve kayma hariç). */
  function posCalc(s, e, tp, sl, z) {
    const out = { rr: NaN, units: NaN, lots: NaN, risk: NaN, gain: NaN, notional: NaN, lev: NaN, rpct: NaN, gpct: NaN, money: NaN };
    const rk = s * (e - sl), rw = s * (tp - e);                      // bir birimde stopta kayıp / hedefte kazanç
    out.rr = rk > 0 ? rw / rk : NaN;
    z = posNorm(z); if (!z) return out;
    const cs = z.cs || 1, acc = z.a || 0;
    let units = NaN;
    if (z.m === 'q') units = z.q ? z.q * cs : NaN;
    else {
      const money = z.u === '%' ? (acc && z.r ? acc * z.r / 100 : NaN) : z.r || NaN;
      out.money = money;
      units = money > 0 && rk > 0 ? money / rk : NaN;
    }
    if (!(units > 0) || !isFinite(units)) return out;
    out.units = units; out.lots = units / cs;
    out.risk = units * rk; out.gain = units * rw; out.notional = units * e;
    if (acc) { out.lev = out.notional / acc; out.rpct = out.risk / acc; out.gpct = out.gain / acc; }
    return out;
  }
  AD.posCalc = posCalc; AD.posNorm = posNorm;
  AD.DRAW_LABEL = Object.assign({}, LBL);
  AD.DRAW_TOOLS = Object.assign({}, DTOOL);
  const TYPES = ['candle', 'heikin', 'bars', 'line', 'area'];
  const DAY = 8.64e7;
  const nfc = {};
  const LOC = () => AD.fmtLocale || AD.locale || 'tr-TR';
  const T = (k, p) => (AD.t ? AD.t(k, p) : k);
  const NF = d => { d = Math.max(0, Math.min(20, d | 0)); return nfc[LOC() + d] || (nfc[LOC() + d] = new Intl.NumberFormat(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d })); };   // çok küçük grafikte bile geçerli basamak
  const IND = () => window.ADInd;
  const META = t => (IND() && IND().CAT[t]) || null;
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const fin = v => v != null && isFinite(v);
  const now = () => (window.performance && performance.now ? performance.now() : Date.now());
  const raf = window.requestAnimationFrame ? f => window.requestAnimationFrame(f) : f => setTimeout(() => f(now()), 16);
  const caf = window.cancelAnimationFrame ? id => window.cancelAnimationFrame(id) : id => clearTimeout(id);
  const pad2 = v => (v < 10 ? '0' : '') + v;
  const compact = v => (AD.fmt && AD.fmt.compact ? AD.fmt.compact(v) : String(Math.round(v)));
  function niceStep(range, count) {
    const raw = range / Math.max(1, count);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  }
  function decFor(step) { return step >= 1 ? 0 : Math.min(8, Math.ceil(-Math.log10(step) - 1e-9)); }
  const nice125 = raw => { const mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag; return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag; };
  /* Logaritmik ölçek etiketleri: log uzayında eşit aralıklı noktalar, her biri o bölgeye uygun yuvarlak bir sayıya oturur */
  function logTicks(lo, hi, count) {
    const a = Math.log(lo), b = Math.log(hi), d = (b - a) / Math.max(1, count), out = [];
    if (!(d > 0) || !isFinite(d)) return out;
    for (let i = 0; i <= count + 1; i++) {
      const v = Math.exp(a + d * i), s = nice125(v * (Math.exp(d) - 1));
      const r = Math.round(v / s) * s;
      if (r <= lo || r >= hi) continue;
      if (out.length && Math.abs(Math.log(r) - Math.log(out[out.length - 1].v)) < d * 0.5) continue;   // çok sık olmasın
      out.push({ v: r, s });
    }
    return out;
  }
  const PCT = (f, d) => (AD.fmt && AD.fmt.pct ? AD.fmt.pct(f, d) : (f > 0 ? '+' : '') + (f * 100).toFixed(d) + '%');
  /* Para ($, işaretli ya da değil) ve lot: küçük lotta daha çok basamak */
  const MONEY = (v, sign) => {
    const d = Math.abs(v) >= 1000 ? 0 : 2, f = AD.fmt;
    if (f && f.usd) return sign ? f.usdSigned(v, d) : f.usd(v, d);
    return (sign && v > 0 ? '+' : v < 0 ? '-' : '') + '$' + Math.abs(v).toFixed(d);
  };
  const lfc = {};
  const lotDec = v => { const a = Math.abs(v); return a >= 100 ? 1 : a >= 1 ? 2 : a >= 0.1 ? 3 : a >= 0.01 ? 4 : 6; };
  const LOT = v => { const d = lotDec(v), k = LOC() + d; return (lfc[k] || (lfc[k] = new Intl.NumberFormat(LOC(), { minimumFractionDigits: Math.min(2, d), maximumFractionDigits: d }))).format(v); };
  AD.lotTxt = LOT;
  /* Metni satırlara böler (en fazla max satır; sözcük sığmıyorsa olduğu gibi kalır) */
  function wrapTxt(ctx, s, maxW, max) {
    const lines = [];
    for (const para of String(s || '').split('\n')) {
      let cur = '';
      for (const w of para.split(/\s+/).filter(Boolean)) {
        const t = cur ? cur + ' ' + w : w;
        if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
        if (lines.length >= max) break;
      }
      if (lines.length < max) lines.push(cur);
      if (lines.length >= max) break;
    }
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    return lines;
  }
  const YZ_MIN = 0.08, YZ_MAX = 12;                               // elle ölçekte sınır: mumlar ne çizgiye döner ne kaybolur
  const HOLD_MS = 280;                                            // sayfadaki grafikte "basılı tut, sonra sürükle"
  const decAbs = v => { const a = Math.abs(v); return a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? 2 : a >= 0.01 ? 4 : 6; };
  let uidN = 0;
  const newId = () => 's' + Date.now().toString(36) + (uidN++).toString(36);
  /* Gösterge örneğinin bir çizgisinin görünüşü: kullanıcı ayarı yoksa katalogdaki */
  const plotStyle = (st, pl) => { const s = (st.st && st.st[pl.k]) || {}; return { c: s.c || pl.c, w: s.w || pl.w || 1.5, on: s.on !== false }; };
  const shiftOf = (pl, p) => (typeof pl.shift === 'function' ? pl.shift(p) : pl.shift || 0);
  /* Bir noktanın doğru parçasına uzaklığı (piksel): çizime dokunuldu mu? */
  function distSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
    const t = L2 ? clampN(((px - x1) * dx + (py - y1) * dy) / L2, 0, 1) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  /* Işının ekran kenarındaki ucu: a'dan b'ye doğru grafiğin kenarına kadar */
  function rayEnd(a, b, pw, ph) {
    if (Math.abs(b.x - a.x) < 0.5) return { x: a.x, y: b.y < a.y ? 0 : ph };
    const ex = b.x > a.x ? pw : 0;
    return { x: ex, y: a.y + (b.y - a.y) / (b.x - a.x) * (ex - a.x) };
  }
  /* Çizimlerin rengi (seçim noktaları da bu renkte); al / sat renkleri kullanıcı ayarından gelir */
  const DCOL = { t: '#ffd166', ray: '#c9a7ff', ext: '#ffd166', h: '#8fd3ff', hray: '#8fd3ff', v: '#8fd3ff', cross: '#8fd3ff', chan: '#5fd4c8',
    fib: '#eab654', fibx: '#eab654', fibt: '#eab654', gfan: '#7fe3b5', gbox: '#7fe3b5', ew5: '#ffb86b', ew3: '#ff8fa3', xabcd: '#8fb8ff',
    rect: '#8fd3ff', ell: '#c9a7ff', tri: '#ffd166', brush: '#ffe39b', txt: '#eab654', arrow: '#ff9f5a', prng: '#8fb8ff', drng: '#8fb8ff', meas: '#8fb8ff' };
  const dcol = k => (k === 'mup' || k === 'long' ? C.up : k === 'mdn' || k === 'short' ? C.down : DCOL[k] || C.gold);
  AD.drawColor = k => dcol(k);                                    // aracın varsayılan rengi (ayar penceresi gösterir)
  const TXT_C = '#ffe39b';
  const FIBX = [0, 0.618, 1, 1.272, 1.618, 2, 2.618];                       // Fibonacci uzatma seviyeleri
  const FIBT = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];                      // Fibonacci zaman dilimleri
  const GFAN = [[1, 8], [1, 4], [1, 3], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [8, 1]];   // Gann açıları: [fiyat, zaman]
  const GBOX = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
  /* Nokta çokgenin içinde mi (ışın kesme) */
  function inPoly(x, y, P) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = P[i], b = P[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }
  /* Paralel kanal: üçüncü noktanın taban çizgisinden dikey uzaklığı (ekranda) */
  function chanOff(S) {
    const a = S[0], b = S[1], c = S[2], dx = b.x - a.x;
    return c.y - (Math.abs(dx) < 0.5 ? a.y : a.y + (b.y - a.y) / dx * (c.x - a.x));
  }
  /* Gann yelpazesi: başlangıçtan her açıya grafiğin kenarına kadar */
  function fanRays(S, pw, ph) {
    const o = S[0], dx = S[1].x - o.x, dy = S[1].y - o.y;
    if (Math.hypot(dx, dy) < 1) return [];
    return GFAN.map(([pf, tf]) => ({ r: pf + 'x' + tf, e: rayEnd(o, { x: o.x + dx * tf, y: o.y + dy * pf }, pw, ph) }));
  }

  class Chart {
    constructor(canvas, opt) {
      this.cv = canvas;
      canvas.setAttribute('dir', 'ltr');
      this.ctx = canvas.getContext('2d');
      this.o = Object.assign({ volume: true, interactive: true, axisW: 'auto', timeH: 22, minSpace: 1, maxSpace: 40, space: 9, rightPad: 3, utc: false, legend: true, dec: null,
        wheelZoom: false, touchAll: false, countdown: false, type: 'candle',
        onDraw: null, onTool: null, onView: null, onNeedMore: null, onWheelHint: null, onFrame: null, onStudyPick: null, onSel: null, onPanes: null, onCut: null, onHover: null }, opt || {});
      this.type = TYPES.indexOf(this.o.type) >= 0 ? this.o.type : 'candle';
      this.data = []; this.ver = 0; this.visible = null;
      this.offset = 0;                     // sağ kenardan geriye kaç mum kaydırıldı (kesirli olabilir)
      this.space = this.o.space;           // mum başına piksel
      this.autoY = true; this.fixY = null; this.yZoom = 1; this.yShift = 0;
      this.hover = -1; this.hx = null; this.hy = null;
      this.studies = this.o.volume ? [{ id: 'vol0', type: 'vol', p: { showMa: false } }] : [];
      this.res = {};
      this.ha = null; this.haKey = '';
      this.drawings = []; this.tool = null; this.pend = null; this.pp = null;
      this.sel = -1;                       // seçili çizimin sırası (-1: yok)
      this.dp = null;                      // basılıyken çizilmekte olan şekil (parmak ya da fare sürükledikçe ikinci nokta izler)
      this.guide = null;                   // sürüklenen noktanın yardımcı çizgileri ve eksen etiketleri { x, y }
      this.uh = [];                        // çizimlerin geri alma geçmişi (ekleme, taşıma, silme)
      this.lastTouch = false; this._sbKey = '';
      this.lastTap = null;
      this.ov = { lines: [], markers: [], vlines: [] };
      this.ptr = new Map();
      this.kin = 0; this.anim = 0; this.rq = 0; this.lp = 0; this.lpFired = false;
      this.full = false; this.hold = 0; this._holdFx = null; this._autoR = null;
      this._aw = 0; this._dec = null; this._hl = null; this._subW = 0; this._lblW = 0;
      this.paneF = {};                     // alt pencerelerin kullanıcının ayarladığı yüksekliği (grafik yüksekliğine oranla), gösterge kimliğiyle
      this.dstyle = {};                    // araç başına varsayılan görünüş (yeni çizimler bununla başlar)
      this.cutPick = false;                // zamanı geri alma: başlangıç mumu seçiliyor (dokunuş / tık mumu seçer, çizimler tutulmaz)
      this._ovDrag = null;                 // sürüklenen yatay çizgi (demo işlemin stop / hedefi): { id, price }
      this._sepOn = -1; this._sepHover = -1; this._sepTap = null;
      this.link = null;                    // başka grafikteki imleç { t, p }: aynı ana kesik çizgi (aynı sembolse fiyata da)
      this._hT = null; this._hP = null;   // son bildirilen imleç (onHover)
      this.coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
      ALL.add(this);
      this.active = this.o.wheelZoom === true;
      this.needAt = -1; this.scrolled = null; this.manual = null;
      const host = canvas.parentElement || canvas;
      if (typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(host); }
      else window.addEventListener('resize', () => this.draw());
      if (this.o.interactive) this._bind();
    }

    /* ---------- veri ---------- */
    setData(d) { this.data = d || []; this.ver++; this.hover = -1; this.needAt = -1; this.autoY = true; this.fixY = null; this.stopMotion(); this.draw(); }
    /* Sola (geçmişe) mum ekler; görünüm yerinde kalır */
    prependData(rows) {
      if (!rows || !rows.length) return;
      this.data = rows.concat(this.data); this.ver++;
      if (this.hover >= 0) this.hover += rows.length;
      if (this.visible != null) this.visible += rows.length;
      for (const d of this.drawings) if (!d.tm && d.pts) d.pts.forEach(q => { q[0] += rows.length; });
      this.draw();
    }
    /* Canlı güncelleme: son mumu değiştirir ya da yeni mum ekler */
    updateLast(k) {
      if (!k) return;
      const n = this.data.length;
      if (!n) { this.setData([k]); return; }
      const last = this.data[n - 1];
      if (k.t === last.t) this.data[n - 1] = k;
      else if (k.t > last.t) { this.data.push(k); if (this.offset > 0.5) this.offset += 1; }
      else return;
      this.ver++; this.req();
    }
    /* Birden çok son mumu birleştirir (yeniden bağlanınca aradaki boşluğu doldurmak için) */
    mergeTail(rows) {
      if (!rows || !rows.length) return;
      if (!this.data.length) { this.setData(rows.slice()); return; }
      let pushed = 0;
      for (const k of rows) {
        const last = this.data[this.data.length - 1];
        if (k.t > last.t) { this.data.push(k); pushed++; continue; }
        const i = this._find(k.t);
        if (i >= 0 && this.data[i].t === k.t) this.data[i] = k;
      }
      if (pushed && this.offset > 0.5) this.offset += pushed;
      this.ver++; this.req();
    }
    /* Son mumu kaldırır (zamanı geri alırken bir mum geri); geçmişe kaydırılmışsa görünüm yerinde kalır */
    popLast() {
      if (this.data.length < 2) return;
      this.data.pop(); this.ver++;
      if (this.offset > 0.5) this.offset = Math.max(0, this.offset - 1);
      if (this.hover >= this.data.length) this.hover = -1;
      this.req();
    }
    /* Başlangıç mumu seçme kipi (zamanı geri alma) */
    setCutPick(on) { this.cutPick = !!on; if (on) { this.setTool(null); this.select(-1); } this.hover = -1; this.cv.style.cursor = ''; this.req(); }
    setVisible(n) { this.visible = n; this.draw(); }
    /* Çoklu grafikte öbür grafiğin imleci: zamanı (ve aynı sembolse fiyatı) burada kesik çizgiyle gösterilir; null kaldırır */
    setLink(v) {
      const n = v && isFinite(v.t) ? { t: +v.t, p: v.p != null && isFinite(v.p) ? +v.p : null } : null, a = this.link;
      if (!a && !n) return;
      if (a && n && a.t === n.t && a.p === n.p) return;
      this.link = n; this.req();
    }
    setOverlays(ov) { this.ov = Object.assign({ lines: [], markers: [], vlines: [] }, ov || {}); this.req(); }
    /* Sürüklenebilen yatay çizgi (drag + id) ekrandaki noktanın yakınında mı */
    _ovHit(x, y, touch) {
      const L = this.L; if (!L || this.tool || this.cutPick || x > L.pw || y < L.top - 2 || y > L.top + L.priceH + 2) return null;
      let best = null, bd = (touch ? 12 : 5) + 0.01;
      for (const ln of this.ov.lines) {
        if (!ln.drag || !ln.id || ln.price == null) continue;
        const dd = Math.abs(L.yOf(ln.price) - y);
        if (dd < bd) { bd = dd; best = ln; }
      }
      return best;
    }
    _ovGrab(dg, ln) { dg.mode = 'ovl'; dg.ln = ln.id; dg.block = true; dg.scrub = false; this._ovDrag = { id: ln.id, price: ln.price }; this.hover = -1; this.req(); }
    setType(tp) { if (TYPES.indexOf(tp) >= 0 && tp !== this.type) { this.type = tp; this.draw(); } }

    /* ---------- göstergeler ---------- */
    /* list: [{ id, type, p: girdiler, st: { çizgi: { c, w, on } }, lv: seviyeler, hide }] */
    setStudies(list) {
      this.studies = (list || []).filter(s => s && META(s.type)).map(s => Object.assign({}, s, { id: s.id || newId() }));
      const keep = {}; this.studies.forEach(s => { if (this.res[s.id]) keep[s.id] = this.res[s.id]; });
      this.res = keep;
      this.draw();
    }
    /* Eski çağrılar: açık/kapalı nesnesi ya da liste */
    setIndicators(cfg) { this.setStudies(Array.isArray(cfg) ? cfg : IND() ? IND().migrate(cfg) : []); }
    subCount() { return this.studies.filter(s => META(s.type) && META(s.type).pane === 'sub').length; }
    _out(s, n) {
      const key = this.ver + '|' + n + '|' + s.type + '|' + JSON.stringify(s.p || {});
      const r = this.res[s.id];
      if (r && r.key === key) return r.out;
      const out = IND() ? IND().run(s.type, this.data.slice(0, n), s.p || {}, this.ivc || this._iv()) : {};
      this.res[s.id] = { key, out };
      return out;
    }

    /* ---------- çizimler ----------
       Bir çizim: { type, pts: [[zaman, fiyat], …], tm: 1, s?: metin }. Eski kayıtlar (a / b / p) yüklenirken bu biçime çevrilir. */
    _norm(d) {
      if (!d || typeof d !== 'object' || !isTool(d.type)) return null;
      let pts = Array.isArray(d.pts) ? d.pts : null, tm = d.tm ? 1 : 0;
      if (!pts) {
        if (d.type === 'h' && isFinite(d.p)) { pts = [[this.data.length ? this.data[this.data.length - 1].t : 0, +d.p]]; tm = 1; }
        else if (Array.isArray(d.a)) pts = Array.isArray(d.b) ? [d.a, d.b] : [d.a];
        else return null;
      }
      pts = pts.filter(q => Array.isArray(q) && q.length === 2 && isFinite(q[0]) && isFinite(q[1])).map(q => [+q[0], +q[1]]);
      const need = NEED(d.type);
      if (need ? pts.length !== need : pts.length < 2 || pts.length > BRUSH_MAX) return null;
      const o = Object.assign({ type: d.type, pts, tm }, pickStyle(d));
      if (d.lk) o.lk = 1;
      if (d.type === 'txt') { if (typeof d.s !== 'string' || !d.s.trim()) return null; o.s = d.s.slice(0, 400); }
      else if (LBL[d.type] && typeof d.s === 'string' && d.s.trim()) o.s = d.s.trim().slice(0, LBL_MAX);
      if ((d.type === 'long' || d.type === 'short') && d.z) { const z = posNorm(d.z); if (z) o.z = z; }
      return o;
    }
    _toTime(d) { if (d && !d.tm) { d.pts = d.pts.map(q => [Math.round(this._idxToT(q[0])), q[1]]); d.tm = 1; } }
    setDrawings(list) {
      this.drawings = (Array.isArray(list) ? list : []).map(d => this._norm(d)).filter(Boolean);
      // eski kayıtlar (mum sırasıyla) zamana çevrilir: böylece taşınabilir ve eski mumlar yüklenince yerinde kalır
      if (this.data.length) this.drawings.forEach(d => this._toTime(d));
      this.pend = null; this.dp = null; this.guide = null; this.sel = -1; this.uh = []; this.draw();
    }
    clearDrawings() {
      if (this.drawings.length) this._push(JSON.stringify(this.drawings));         // "hepsini sil" de geri alınabilir
      this.drawings = []; this.pend = null; this.dp = null; this.sel = -1; this._drawChanged(); this.draw();
    }
    /* Geri al: yarım kalan çizimin son noktasını, yoksa son değişikliği (ekleme, taşıma, silme) geri getirir */
    undo() {
      if (this.dp) { this.dp = null; this.guide = null; this.draw(); return true; }
      if (this.pend) {
        this.pend.pop(); if (!this.pend.length) this.pend = null;
        if (this.o.onTool) this.o.onTool(this.tool, this.pend ? this.pend.length + 1 : null);
        this.draw(); return true;
      }
      if (!this.uh.length) return false;
      this.drawings = JSON.parse(this.uh.pop()); this.sel = -1; this._drawChanged(); this.draw(); return true;
    }
    canUndo() { return !!(this.dp || this.pend || this.uh.length); }
    setTool(tl) {
      this.tool = isTool(tl) ? tl : null; this.pend = null; this.pp = null; this.dp = null; this.guide = null;
      if (this.tool) { this.hover = -1; this.sel = -1; if (this.hideDr) this.setHidden(false); }
      if (this.o.onTool) this.o.onTool(this.tool, null); this.draw();
    }
    /* Mıknatıs: konan ya da uçtan taşınan nokta, yakınındaki mumun açılış, en yüksek, en düşük ya da kapanış fiyatına yapışır */
    setMagnet(on) { this.magnet = !!on; }
    /* Çizimleri gizle / göster (gizliyken seçilemez; yeni bir araç seçilince yeniden görünür) */
    setHidden(on) {
      on = !!on; if (on === !!this.hideDr) return;
      this.hideDr = on; if (on) this.sel = -1;
      if (this.o.onHide) this.o.onHide(on);
      this.draw();
    }
    _drawChanged() { if (this.o.onDraw) this.o.onDraw(this.drawings.map(d => JSON.parse(JSON.stringify(d)))); }
    _push(state) { this.uh.push(state); if (this.uh.length > 60) this.uh.shift(); }
    /* Çizim seçimi: seçili çizimin uçlarında tutma noktaları çıkar; sürükleyince taşınır, uçlarından değişir */
    select(i) { i = i >= 0 && i < this.drawings.length ? i : -1; if (i !== this.sel) { this.sel = i; this.draw(); } }
    deleteSel() {
      if (this.sel < 0 || this.sel >= this.drawings.length) return false;
      this._push(JSON.stringify(this.drawings));
      this.drawings.splice(this.sel, 1); this.sel = -1; this._drawChanged(); this.draw(); return true;
    }
    /* Yazının metnini değiştirir (boş bırakılırsa yazı silinir). Öbür çizimlerde üstündeki metin (boş bırakılırsa metin kalkar, çizim kalır). */
    setText(i, txt) {
      const d = this.drawings[i]; if (!d) return false;
      txt = String(txt || '').trim();
      if (d.type === 'txt') {
        if (!txt) { this.sel = i; return this.deleteSel(); }
        if (txt === d.s) return false;
        this._push(JSON.stringify(this.drawings)); d.s = txt.slice(0, 400); this._drawChanged(); this.draw(); return true;
      }
      if (!LBL[d.type]) return false;
      txt = txt.slice(0, LBL_MAX);
      if (txt === (d.s || '')) return false;
      this._push(JSON.stringify(this.drawings));
      if (txt) d.s = txt; else delete d.s;
      this._sbKey = null; this._drawChanged(); this.draw(); return true;
    }
    /* Çizim ayarı: renk / koyuluk / kalınlık / çizgi türü / yazı boyutu (null verilen alan varsayılana döner). first: geri al için bir kez kaydet */
    setStyle(i, patch, first) {
      const d = this.drawings[i]; if (!d || !patch) return false;
      if (first) this._push(JSON.stringify(this.drawings));
      for (const k of ['c', 'op', 'w', 'ls', 'ts']) if (k in patch) delete d[k];
      Object.assign(d, pickStyle(Object.assign({}, patch)));
      this._drawChanged(); this.draw(); return true;
    }
    /* Pozisyon: giriş / hedef / stop fiyatı (pr: { e, tp, sl }) ve hesap ayarı (z; null verilirse kalkar).
       Hedef ve stop girişin öbür yanlarındaysa yön kendiliğinden uzun / kısa olur. */
    setPos(i, pr, z) {
      const d = this.drawings[i]; if (!d || (d.type !== 'long' && d.type !== 'short')) return false;
      this._toTime(d);
      const e = pr && fin(pr.e) ? +pr.e : d.pts[0][1], tp = pr && fin(pr.tp) ? +pr.tp : d.pts[1][1], sl = pr && fin(pr.sl) ? +pr.sl : d.pts[2][1];
      if (!((tp - e) * (e - sl) > 0)) return false;                  // hedef ve stop girişin aynı yanında olamaz
      this._push(JSON.stringify(this.drawings));
      d.pts[0][1] = e; d.pts[1][1] = tp; d.pts[2][1] = sl;
      d.type = tp > e ? 'long' : 'short';
      if (z !== undefined) { const n = z ? posNorm(z) : null; if (n) d.z = n; else delete d.z; }
      this._sbKey = null; this._drawChanged(); this.draw(); return true;
    }
    /* Kilit: kilitli çizim seçilebilir (açmak, ayarlamak, silmek için) ama taşınmaz, uçlarından değişmez */
    setLock(i, on) {
      const d = this.drawings[i]; if (!d || !!d.lk === !!on) return false;
      this._push(JSON.stringify(this.drawings));
      if (on) d.lk = 1; else delete d.lk;
      this._sbKey = null; this._drawChanged(); this.draw(); return true;
    }
    /* Araç başına varsayılan görünüş (kullanıcının son seçtiği): yeni çizimler bununla başlar */
    setDefStyle(map) { this.dstyle = {}; if (map && typeof map === 'object') for (const k of Object.keys(map)) if (isTool(k)) { const st = pickStyle(map[k]); if (Object.keys(st).length) this.dstyle[k] = st; } }
    /* Yeni çizim eklenir, araç bırakılır ve çizim seçili kalır (hemen taşınıp düzeltilebilsin) */
    _add(dr) {
      Object.assign(dr, pickStyle((this.dstyle || {})[dr.type]));
      this._push(JSON.stringify(this.drawings));
      this.drawings.push(dr); this.sel = this.drawings.length - 1;
      this.tool = null; this.pend = null; this.pp = null; this.dp = null; this.guide = null;
      this._drawChanged(); if (this.o.onTool) this.o.onTool(null, null); this.draw();
    }
    /* Ekrandaki noktanın verideki karşılığı: zaman en yakın mumun yerine oturur, fiyat serbesttir (mıknatıs açıksa mumun fiyatına yapışır) */
    _ptAt(x, y, snap) {
      const L = this.L, fi = Math.round(this._fIdx(x));
      let p = L.pOf(y);
      if (snap && this.magnet) {
        const src = this.type === 'heikin' && this.ha && this.ha.length === this.data.length ? this.ha : this.data, k = src[fi];
        if (k) { let bd = this.lastTouch ? 24 : 14; for (const v of [k.o, k.h, k.l, k.c]) { const dd = Math.abs(L.yOf(v) - y); if (dd < bd) { bd = dd; p = v; } } }
      }
      return { t: Math.round(this._idxToT(fi)), p, x: L.xOf(fi), y: L.yOf(p) };
    }
    _scr(pt, tm) { const L = this.L; return { x: L.xOf(tm === false ? pt[0] : this._tToIdx(pt[0])), y: L.yOf(pt[1]) }; }
    /* Çizimin ekrandaki noktaları (yazıda ayrıca kutusu) */
    _geo(d) {
      if (!this.L || !d || !d.pts) return null;
      const S = d.pts.map(q => this._scr(q, !!d.tm));
      return d.type === 'txt' ? { S, box: this._txtBox(d, S[0]) } : { S };
    }
    /* Yazının kutusu: dokunulan nokta kutunun sol ortası; uzun yazı satırlara bölünür */
    _txtBox(d, p) {
      const ctx = this.ctx, fs = FS + (TSIZE[d.ts] != null ? TSIZE[d.ts] : TSIZE[2]), lh = fs + 6, padX = 9, padY = 6, font = '600 ' + fs + 'px Montserrat, system-ui, sans-serif';
      const maxW = Math.max(120, Math.min(280, (this.L ? this.L.pw : 320) * 0.72)), lines = [];
      ctx.save(); ctx.font = font;
      for (const para of String(d.s || T('ch.txt')).split('\n')) {
        let cur = '';
        for (const w of para.split(/\s+/).filter(Boolean)) {
          const t = cur ? cur + ' ' + w : w;
          if (cur && ctx.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
        }
        lines.push(cur);
        if (lines.length >= 8) break;
      }
      let w = 0; for (const ln of lines) w = Math.max(w, ctx.measureText(ln).width);
      ctx.restore();
      const bw = Math.ceil(Math.min(w, maxW + 40)) + padX * 2, bh = lines.length * lh + padY * 2;
      return { x: p.x, y: p.y - bh / 2, w: bw, h: bh, lines, fs, lh, padX, padY, font };
    }
    /* Çizimin üstündeki metin: kutu, elips, üçgen ve kanalda ortada; çizgide orta noktanın üstünde, çizgiyle aynı açıda; yatay çizgide solda;
       dikey çizgide üstte, yukarı doğru okunur. Döner: { cx, cy, ang, w, h, lines, … , plus: "+" düğmesinin yeri } */
    _lbl(d, g) {
      if (!LBL[d.type] || !g || !g.S || !this.L) return null;
      const L = this.L, S = g.S, a = S[0], b = S[1] || S[0], ty = d.type, ctx = this.ctx;
      const fs = FS + (TSIZE[d.ts] != null ? TSIZE[d.ts] : TSIZE[2]), lh = fs + 5, font = '600 ' + fs + 'px Montserrat, system-ui, sans-serif';
      const norm = v => (v > Math.PI / 2 ? v - Math.PI : v <= -Math.PI / 2 ? v + Math.PI : v);   // yazı hiç ters durmasın
      let x = a.x, y = a.y, ang = 0, mode = 'c', maxW = 260, plus = null;
      switch (ty) {
        case 'rect': case 'ell': x = (a.x + b.x) / 2; y = (a.y + b.y) / 2; maxW = Math.abs(b.x - a.x) - 14; break;
        case 'tri': { x = (S[0].x + S[1].x + S[2].x) / 3; y = (S[0].y + S[1].y + S[2].y) / 3; const xs = S.map(p => p.x); maxW = Math.max.apply(null, xs) - Math.min.apply(null, xs) - 24; break; }
        case 'chan': { const o = chanOff(S); x = (a.x + b.x) / 2; y = (a.y + b.y) / 2 + o / 2; ang = norm(Math.atan2(b.y - a.y, b.x - a.x)); maxW = Math.hypot(b.x - a.x, b.y - a.y) * 0.9; break; }
        case 't': case 'arrow': case 'ray': case 'ext': x = (a.x + b.x) / 2; y = (a.y + b.y) / 2; ang = norm(Math.atan2(b.y - a.y, b.x - a.x)); mode = 'a'; break;
        case 'h': x = 0; mode = 'l'; plus = { x: Math.min(40, L.pw * 0.2), y }; break;
        case 'hray': x = clampN(a.x, 0, L.pw); mode = 'l'; plus = { x: Math.min(L.pw - 14, x + 36), y }; break;
        case 'v': ang = -Math.PI / 2; mode = 'v'; plus = { x, y: L.top + L.priceH * 0.24 }; break;
      }
      maxW = clampN(maxW, 80, 300);
      let lines = [], w = 0;
      if (d.s) {
        ctx.save(); ctx.font = font;
        lines = wrapTxt(ctx, d.s, maxW, 6);
        for (const ln of lines) w = Math.max(w, ctx.measureText(ln).width);
        ctx.restore();
      }
      w = Math.ceil(w) + 4;
      const h = lines.length * lh;
      let cx = x, cy = y;
      if (mode === 'a') { cx = x + Math.sin(ang) * (h / 2 + 5); cy = y - Math.cos(ang) * (h / 2 + 5); }   // çizginin üst yanı
      else if (mode === 'l') { cx = x + 10 + w / 2; cy = y - h / 2 - 4; }
      else if (mode === 'v') { cx = x - h / 2 - 5; cy = L.top + 10 + w / 2; }
      return { cx, cy, ang, w, h, lines, fs, lh, font, plus: plus || { x, y } };
    }
    /* Ekrandaki nokta metnin (metin yoksa "+" düğmesinin) üstünde mi */
    _lblHit(d, g, x, y, touch) {
      const q = this._lbl(d, g); if (!q) return false;
      if (!d.s) return Math.hypot(x - q.plus.x, y - q.plus.y) <= (touch ? 20 : 12);
      const dx = x - q.cx, dy = y - q.cy, c = Math.cos(q.ang), s = Math.sin(q.ang), tol = touch ? 8 : 4;
      return Math.abs(dx * c + dy * s) <= q.w / 2 + tol && Math.abs(-dx * s + dy * c) <= q.h / 2 + tol;
    }
    /* Pozisyon kutusunun kırmızı (stop) alanı: seçiliyken dokununca risk / lot penceresi açılır */
    _inRisk(d, g, x, y) {
      const S = g.S, x0 = Math.min(S[0].x, S[1].x), x1 = Math.max(S[0].x, S[1].x), ye = S[0].y, ys = S[2].y;
      return x >= x0 && x <= x1 && y >= Math.min(ye, ys) && y <= Math.max(ye, ys);
    }
    /* Tutma noktaları: çoğu araçta her nokta; kutularda dört köşe; pozisyonda giriş, hedef, stop ve sağ kenar */
    _handles(d, g) {
      if (!g || !g.S || d.lk) return [];
      const S = g.S, ty = d.type;
      if (ty === 'h' || ty === 'v' || ty === 'txt' || ty === 'brush' || ty === 'mup' || ty === 'mdn') return [];
      if (ty === 'long' || ty === 'short') return [{ k: 0, x: S[0].x, y: S[0].y }, { k: 1, x: S[0].x, y: S[1].y }, { k: 2, x: S[0].x, y: S[2].y }, { k: 'w', x: S[1].x, y: S[0].y }];
      const hs = S.map((p, k) => ({ k, x: p.x, y: p.y }));
      if (BOXY[ty]) {
        const mx = (S[0].x + S[1].x) / 2, my = (S[0].y + S[1].y) / 2;
        hs.push({ k: 'ab', x: S[0].x, y: S[1].y }, { k: 'ba', x: S[1].x, y: S[0].y },
          // kenar ortaları: yalnızca o kenar oynar (üst / alt yukarı-aşağı, sol / sağ yana)
          { k: 'ya', x: mx, y: S[0].y, m: 1 }, { k: 'yb', x: mx, y: S[1].y, m: 1 }, { k: 'xa', x: S[0].x, y: my, m: 1 }, { k: 'xb', x: S[1].x, y: my, m: 1 });
      }
      return hs;
    }
    /* Ekrandaki nokta çizimin üstünde mi (çizgiye tol piksel, alanların içi de sayılır) */
    _onShape(d, g, x, y, tol) {
      const L = this.L, S = g.S, a = S[0], b = S[1] || S[0], ty = d.type, pw = L.pw;
      const nearPoly = (Q, close) => { for (let i = 0; i < Q.length - (close ? 0 : 1); i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; if (distSeg(x, y, p.x, p.y, q.x, q.y) <= tol) return true; } return false; };
      const inBox = (p, q) => x >= Math.min(p.x, q.x) - tol && x <= Math.max(p.x, q.x) + tol && y >= Math.min(p.y, q.y) - tol && y <= Math.max(p.y, q.y) + tol;
      switch (ty) {
        case 'h': return Math.abs(y - a.y) <= tol;
        case 'hray': return Math.abs(y - a.y) <= tol && x >= a.x - tol;
        case 'v': return Math.abs(x - a.x) <= tol && y >= L.top - tol && y <= L.top + L.priceH + tol;
        case 'cross': return Math.abs(y - a.y) <= tol || Math.abs(x - a.x) <= tol;
        case 't': case 'arrow': return distSeg(x, y, a.x, a.y, b.x, b.y) <= tol;
        case 'ray': { const e = rayEnd(a, b, pw, L.ph); return distSeg(x, y, a.x, a.y, e.x, e.y) <= tol; }
        case 'ext': { const e1 = rayEnd(a, b, pw, L.ph), e0 = rayEnd(b, a, pw, L.ph); return distSeg(x, y, e0.x, e0.y, e1.x, e1.y) <= tol; }
        case 'chan': { const o = chanOff(S), Q = [a, b, { x: b.x, y: b.y + o }, { x: a.x, y: a.y + o }]; return inPoly(x, y, Q) || nearPoly(Q, true); }
        case 'fib': {
          if (distSeg(x, y, a.x, a.y, b.x, b.y) <= tol) return true;
          const I = IND(); if (!I || x < Math.max(0, Math.min(a.x, b.x)) - tol) return false;
          return I.fibLevels(d.pts[0][1], d.pts[1][1]).some(l => Math.abs(L.yOf(l.p) - y) <= tol);
        }
        case 'fibx': {
          if (nearPoly(S)) return true;
          if (x < Math.max(0, S[2].x) - tol) return false;
          const dP = d.pts[1][1] - d.pts[0][1];
          return FIBX.some(r => Math.abs(L.yOf(d.pts[2][1] + dP * r) - y) <= tol);
        }
        case 'fibt': {
          if (distSeg(x, y, a.x, a.y, b.x, b.y) <= tol) return true;
          const u = b.x - a.x; if (Math.abs(u) < 1 || y < L.top - tol || y > L.top + L.priceH + tol) return false;
          return FIBT.some(k => Math.abs(a.x + u * k - x) <= tol);
        }
        case 'gfan': return fanRays(S, pw, L.ph).some(r => distSeg(x, y, a.x, a.y, r.e.x, r.e.y) <= tol);
        case 'rect': case 'gbox': case 'prng': case 'drng': case 'meas': return inBox(a, b);
        case 'ell': {
          const rx = Math.abs(b.x - a.x) / 2 + tol, ry = Math.abs(b.y - a.y) / 2 + tol, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
          return ((x - cx) / rx) * ((x - cx) / rx) + ((y - cy) / ry) * ((y - cy) / ry) <= 1;
        }
        case 'tri': return inPoly(x, y, S) || nearPoly(S, true);
        case 'xabcd': return nearPoly(S) || inPoly(x, y, [S[0], S[1], S[2]]) || inPoly(x, y, [S[2], S[3], S[4]]);
        case 'ew5': case 'ew3': case 'brush': return nearPoly(S);
        case 'txt': { const q = g.box; return x >= q.x - tol / 2 && x <= q.x + q.w + tol / 2 && y >= q.y - tol / 2 && y <= q.y + q.h + tol / 2; }
        case 'mup': return Math.abs(x - a.x) <= 10 + tol / 2 && y >= a.y - tol / 2 && y <= a.y + 26 + tol / 2;
        case 'mdn': return Math.abs(x - a.x) <= 10 + tol / 2 && y <= a.y + tol / 2 && y >= a.y - 26 - tol / 2;
        case 'long': case 'short': {
          const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(S[0].y, S[1].y, S[2].y), y1 = Math.max(S[0].y, S[1].y, S[2].y);
          return x >= x0 - tol && x <= x1 + tol && y >= y0 - tol && y <= y1 + tol;
        }
      }
      return false;
    }
    /* Seçili çizimin ekrandaki kutusu ("Sil" düğmesi bunun üstüne gelir) */
    _selBox(d, g, pw, top, priceH) {
      const S = g.S, ty = d.type;
      if (ty === 'h' || ty === 'hray') return { x0: ty === 'h' ? 0 : clampN(S[0].x, 0, pw), x1: pw, y0: S[0].y, y1: S[0].y };
      if (ty === 'v') { const y = top + priceH * 0.35; return { x0: S[0].x, x1: S[0].x, y0: y, y1: y }; }
      if (ty === 'txt') return { x0: g.box.x, x1: g.box.x + g.box.w, y0: g.box.y, y1: g.box.y + g.box.h };
      if (ty === 'mup') return { x0: S[0].x - 9, x1: S[0].x + 9, y0: S[0].y, y1: S[0].y + 25 };
      if (ty === 'mdn') return { x0: S[0].x - 9, x1: S[0].x + 9, y0: S[0].y - 25, y1: S[0].y };
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of S) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
      if (ty === 'fib' || ty === 'fibx') x1 = pw;
      if (ty === 'chan') { const o = chanOff(S); y0 = Math.min(y0, S[0].y + o, S[1].y + o); y1 = Math.max(y1, S[0].y + o, S[1].y + o); }
      return { x0: clampN(x0, 0, pw), x1: clampN(x1, 0, pw), y0, y1 };
    }
    /* Ekrandaki noktada hangi çizim var: önce seçili çizimin tutma noktaları, sonra en üstteki çizim.
       Parmakla dokunuşta pay büyüktür; seçili olmayan çizimin uçları yalnızca fareyle doğrudan tutulur. */
    _hitDraw(x, y, touch) {
      const L = this.L, n = this.drawings.length;
      if (!L || !n || this.hideDr || x > L.pw + 2 || y > L.top + L.priceH + (touch ? 12 : 4)) return null;
      const tol = touch ? 14 : 6, hr = touch ? 24 : 9;
      const order = this.sel >= 0 && this.sel < n ? [this.sel] : [];
      for (let i = n - 1; i >= 0; i--) if (i !== this.sel) order.push(i);
      for (const i of order) {
        const d = this.drawings[i], g = this._geo(d); if (!g) continue;
        if (i === this.sel || !touch) {
          let best = null, bd = hr;
          for (const h of this._handles(d, g)) { const q = Math.hypot(x - h.x, y - h.y); if (q <= bd) { bd = q; best = h; } }
          if (best) return { i, part: best.k };
        }
        if (i === this.sel) {
          if (LBL[d.type] && this._lblHit(d, g, x, y, touch)) return { i, part: 'lbl' };          // metin ya da "+" düğmesi
          if ((d.type === 'long' || d.type === 'short') && this._inRisk(d, g, x, y)) return { i, part: 'risk' };
        }
        if (this._onShape(d, g, x, y, tol) || (d.s && LBL[d.type] && this._lblHit(d, g, x, y, touch))) return { i, part: 'body' };
      }
      return null;
    }
    /* Sürükleme bir çizimi taşımaya döner (eski biçimli kayıt önce zamana çevrilir) */
    _grab(dg, hit) {
      const d = this.drawings[hit.i]; if (!d || d.lk) return false;
      this._toTime(d);
      dg.mode = 'move'; dg.hit = hit; dg.block = true; dg.scrub = false;
      dg.before = JSON.stringify(this.drawings); dg.orig = JSON.parse(JSON.stringify(d)); dg.g0 = this._geo(d); dg.hp = null;
      return true;
    }
    /* Taşıma: gövdeden tutunca bütün çizim kayar (zamanda tam mum adımıyla), uçtan tutunca yalnızca o nokta */
    _moveDr(dg, p) {
      const L = this.L, d = this.drawings[dg.hit.i], o = dg.orig, g = dg.g0; if (!L || !d || !o || !g) return;
      const dx = p.x - dg.x, dy = p.y - dg.y, part = dg.hit.part, ty = d.type;
      const cy = y => clampN(y, L.top, L.top + L.priceH);
      if (part === 'body' || part === 'lbl' || part === 'risk') {          // metinden ya da kırmızı alandan sürükleyince de bütün çizim kayar
        const di = Math.round(dx / this.space), flat = ty === 'h' || ty === 'hray';
        d.pts = o.pts.map((q, k) => [Math.round(this._idxToT(this._tToIdx(q[0]) + di)), L.pOf(flat ? cy(g.S[k].y + dy) : g.S[k].y + dy)]);
        this.guide = flat ? { x: null, y: cy(g.S[0].y + dy) } : ty === 'v' ? { x: L.xOf(this._tToIdx(d.pts[0][0])), y: null } : null;
        return;
      }
      const h = dg.hp || (dg.hp = this._handles(o, g).find(q => q.k === part)); if (!h) return;
      const q = this._ptAt(clampN(h.x + dx, 0, L.pw), cy(h.y + dy), true), Q = d.pts;
      if (ty === 'long' || ty === 'short') {
        if (part === 0) Q[0] = [q.t, q.p];
        else if (part === 1) Q[1] = [o.pts[1][0], q.p];
        else if (part === 2) Q[2] = [o.pts[2][0], q.p];
        else if (part === 'w') { Q[1] = [q.t, o.pts[1][1]]; Q[2] = [q.t, o.pts[2][1]]; }
      } else if (part === 'ab') { Q[0] = [q.t, o.pts[0][1]]; Q[1] = [o.pts[1][0], q.p]; }     // köşe: ilk noktanın zamanı, ikincinin fiyatı
      else if (part === 'ba') { Q[1] = [q.t, o.pts[1][1]]; Q[0] = [o.pts[0][0], q.p]; }     // köşe: ikincinin zamanı, ilkinin fiyatı
      else if (part === 'ya') Q[0] = [o.pts[0][0], q.p];                                     // kenar ortası: yalnızca o kenarın fiyatı
      else if (part === 'yb') Q[1] = [o.pts[1][0], q.p];
      else if (part === 'xa') Q[0] = [q.t, o.pts[0][1]];                                     // kenar ortası: yalnızca o kenarın zamanı
      else if (part === 'xb') Q[1] = [q.t, o.pts[1][1]];
      else if (typeof part === 'number' && Q[part]) Q[part] = [q.t, q.p];
      this.guide = part === 'ya' || part === 'yb' ? { x: null, y: q.y } : part === 'xa' || part === 'xb' ? { x: q.x, y: null } : { x: q.x, y: q.y };
    }
    /* Konan noktanın yardımcı çizgileri: yatay çizgide yalnızca fiyat, dikeyde yalnızca zaman */
    _guideFor(tl, q) { return tl === 'h' ? { x: null, y: q.y } : tl === 'v' ? { x: q.x, y: null } : tl === 'brush' ? null : { x: q.x, y: q.y }; }
    /* Tek dokunuşla konan araçlar; pozisyon kutusu görünen fiyat aralığına göre hazır gelir (hedef 2R, stop 1R) */
    _make1(tl, pt) {
      if (tl === 'long' || tl === 'short') {
        const L = this.L, span = (L.hi - L.lo) || Math.abs(pt[1]) * 0.02 || 1, risk = span * 0.08, s = tl === 'long' ? 1 : -1;
        const w = Math.max(8, Math.min(40, Math.round((L.end - L.start) / 5)));
        const t1 = Math.round(this._idxToT(this._tToIdx(pt[0]) + w));
        const dr = { type: tl, pts: [pt, [t1, pt[1] + s * risk * 2], [t1, pt[1] - s * risk]], tm: 1 };
        // son kullanılan risk / lot ayarıyla gelir: lot hemen hesaplanır
        const z = this.o.posDefaults ? posNorm(this.o.posDefaults()) : null; if (z) dr.z = z;
        return dr;
      }
      if (tl === 'txt') return { type: 'txt', pts: [pt], s: '', tm: 1 };
      return { type: tl, pts: [pt], tm: 1 };
    }
    /* Çizim aracı seçiliyken basılan / sürüklenen nokta: önizlemede son nokta parmağı (fareyi) izler */
    _drawAt(p, start) {
      const L = this.L, tl = this.tool; if (!L || !tl) return;
      const n = DTOOL[tl], x = clampN(p.x, 0, L.pw), y = clampN(p.y, L.top, L.top + L.priceH);
      if (!n) {                                                    // fırça: parmak gezdikçe iz bırakır (zaman mum arasına da düşebilir)
        const pt = [Math.round(this._idxToT(this._fIdx(x))), L.pOf(y)];
        this.guide = null;
        if (start || !this.dp) { this.dp = { type: tl, pts: [pt], tm: 1 }; return; }
        const Q = this.dp.pts, last = this._scr(Q[Q.length - 1], true);
        if (Q.length < BRUSH_MAX && Math.hypot(last.x - x, last.y - y) >= 3) Q.push(pt);
        return;
      }
      const q = this._ptAt(x, y, true), pt = [q.t, q.p];
      this.guide = this._guideFor(tl, q);
      if (n === 1) { this.dp = this._make1(tl, pt); return; }
      const placed = this.pend || [];
      if (start || !this.dp) this.dp = { type: tl, pts: placed.length ? placed.map(r => r.slice()).concat([pt]) : [pt, pt.slice()], tm: 1 };
      else this.dp.pts[this.dp.pts.length - 1] = pt;
    }
    /* Parmak / fare kalkınca: ilk basışta sürüklendiyse iki nokta birden konur, dokunulduysa bir nokta; nokta sayısı tamamlanınca çizim biter */
    _drawEnd(d) {
      const dp = this.dp; this.dp = null; this.guide = null;
      if (!this.L || !dp || !this.tool) { this.req(); return; }
      const tl = dp.type, n = DTOOL[tl];
      if (!n) { if (dp.pts.length >= 2) this._add(dp); else this.req(); return; }
      if (tl === 'txt') {                                          // metin: yeri belli, yazısı sorulur (vazgeçilirse araç seçili kalır)
        const at = dp.pts[0], put = txt => { txt = String(txt || '').trim(); if (txt && this.tool === 'txt') this._add({ type: 'txt', pts: [at], s: txt.slice(0, 400), tm: 1 }); };
        if (this.o.onAskText) this.o.onAskText(null, put); else put(window.prompt(T('ch.txtTitle'), ''));
        this.req(); return;
      }
      if (n === 1) { this._add(dp); return; }
      let pts;
      if (!this.pend) {
        const a = this._scr(dp.pts[0], true), b = this._scr(dp.pts[1], true);
        pts = d && d.moved && Math.hypot(a.x - b.x, a.y - b.y) >= 10 ? dp.pts : [dp.pts[0]];
      } else {
        const a = this._scr(this.pend[this.pend.length - 1], true), b = this._scr(dp.pts[dp.pts.length - 1], true);
        if (Math.hypot(a.x - b.x, a.y - b.y) < 10) { this.req(); return; }       // aynı yere ikinci dokunuş nokta sayılmaz
        pts = dp.pts;
      }
      if (pts.length >= n) { this._add({ type: tl, pts: pts.slice(0, n), tm: 1 }); return; }
      this.pend = pts.map(r => r.slice());
      if (this.o.onTool) this.o.onTool(tl, pts.length + 1);
      this.req();
    }

    /* ---------- alt pencerelerin yüksekliği ----------
       Ayırıcıdan sürükleyerek alt pencere büyür / küçülür; en alta çekince katlanır (yalnızca adı kalır), yukarı çekince açılır.
       Ayırıcıya çift dokununca o pencere varsayılan yüksekliğine döner. Yükseklikler grafik yüksekliğine oranla saklanır. */
    setPaneF(obj) {
      this.paneF = {};
      if (obj && typeof obj === 'object') for (const k of Object.keys(obj)) { const v = +obj[k]; if (fin(v) && v > 0 && v < 1) this.paneF[k] = v; }
      this.draw();
    }
    _mainMin(ph) { return Math.max(60, Math.round(ph * 0.18)); }
    _sepAt(x, y, touch) {
      const L = this.L; if (!L || !L.panes || !L.panes.length) return -1;
      let best = -1, bd = (touch ? 14 : 5) + 0.01;
      L.panes.forEach((pn, j) => { const d = Math.abs(y - (pn.y0 - L.gap / 2)); if (d < bd) { bd = d; best = j; } });
      return best;
    }
    _sepMove(dg, dy) {
      const L = this.L, P = L.panes, j = dg.sep, h0 = dg.h0, ph = L.ph, gap = L.gap;
      if (!P[j] || P.length !== h0.length) return;
      // sürükleme başlarken bütün pencerelerin o anki yüksekliği sabitlenir: biri değişince ötekiler yerinden oynamaz
      if (!dg.fixed) { dg.fixed = true; P.forEach((pn, k) => { this.paneF[pn.id] = h0[k] / ph; }); }
      let hj = h0[j] - dy;
      if (j === 0) {
        const others = h0.reduce((t, h, k) => t + (k ? h + gap : 0), 0);
        hj = clampN(hj, PANE_MIN, Math.max(PANE_MIN, ph - this._mainMin(ph) - gap - others));
      } else hj = clampN(hj, PANE_MIN, h0[j] + h0[j - 1] - PANE_MIN);
      if (hj < PANE_MIN + 10) hj = PANE_MIN;                        // en alta yakın bırakınca katlanır
      if (j > 0) { let ha = h0[j] + h0[j - 1] - hj; if (ha < PANE_MIN + 10) { ha = PANE_MIN; hj = h0[j] + h0[j - 1] - PANE_MIN; } this.paneF[P[j - 1].id] = ha / ph; }
      this.paneF[P[j].id] = hj / ph;
    }
    _sepReset(j) {
      const L = this.L, pn = L && L.panes[j]; if (!pn) return;
      delete this.paneF[pn.id];
      if (j > 0) delete this.paneF[L.panes[j - 1].id];
      this._panesChanged(); this.draw();
    }
    _panesChanged() {
      if (!this.o.onPanes) return;
      const ids = new Set(this.studies.map(s => s.id)), out = {};
      for (const k of Object.keys(this.paneF)) if (ids.has(k)) out[k] = Math.round(this.paneF[k] * 10000) / 10000;
      this.o.onPanes(out);
    }

    /* ---------- görünüm ---------- */
    count() { return this.visible == null ? this.data.length : Math.min(this.visible, this.data.length); }
    resetView() { this.stopMotion(); this.offset = 0; this.space = this.o.space; this.autoY = true; this.fixY = null; this.yZoom = 1; this.yShift = 0; this.draw(); }
    autoScale() { this.autoY = true; this.fixY = null; this.yZoom = 1; this.yShift = 0; this.draw(); }
    /* Tam ekranda bütün dokunuşlar grafiğindir; sayfanın içindeyken dikey kaydırma sayfayı kaydırır */
    setFull(on) { this.full = !!on; this._touchAction(); this.draw(); }
    _all() { return !!(this.o.touchAll || this.full); }
    _touchAction() { this.cv.style.touchAction = this._all() ? 'none' : 'pan-y'; }
    /* Elle ölçeğe geç: şu anki görünür aralık sabitlenir (ölçek türünün kendi biriminde) */
    _fixNow(dg) {
      const L = this.L; if (!L) return;
      this.fixY = { hi: L.th, lo: L.tl, m: L.ym }; this.autoY = false; this.yZoom = 1; this.yShift = 0; this._vt = true; this._hz = null;
      if (dg) { dg.yz = 1; dg.ys = 0; }
    }
    zoom(f) { this.zoomAt(f, null); }
    /* x noktasının altındaki mum yerinde kalacak şekilde yakınlaştır (x yoksa sağ kenar sabit) */
    zoomAt(f, x) {
      const L = this.L;
      const fi = L && x != null && x < L.pw ? this._fIdx(x) : null;
      this.space = clampN(this.space * f, this.o.minSpace, this.o.maxSpace);
      if (fi != null) this._anchor(fi, x);
      this.req();
    }
    /* fi. mum x noktasında dursun: xOf(fi) = pw - (rp + .5 + R - fi) * space = x  →  R = fi - rp - .5 + (pw - x) / space */
    _anchor(fi, x) {
      const L = this.L; if (!L) return;
      const R = fi - this.o.rightPad - 0.5 + (L.pw - x) / this.space;
      this.offset = this.count() - 1 - R;
    }
    /* Elle ölçekte yatay kaydırma başlıyor: mumların ekrandaki yeri saklanır. Mumlar tamamen ekrandaysa kaydırırken de
       ekranda kalır (gerekirse ölçek kayar, sığmazsa genişler); bilerek kenara itilmişse (boş alan) aynı yükseklikte kalır. */
    _follow() {
      const L = this.L; this._vt = false; this._hz = null;
      if (!L || !isFinite(L.bh) || !isFinite(L.bl) || !(L.th > L.tl)) return;
      // boş alanın sınırı: mumlar aşağıdaysa üst kenarları, yukarıdaysa alt kenarları ekranda aynı yükseklikte tutulur
      const vs = L.th - L.tl, low = (L.bh + L.bl) / 2 < (L.th + L.tl) / 2;
      this._hz = { full: L.bl >= L.tl - 1e-9 && L.bh <= L.th + 1e-9, top: low, f: ((low ? L.bh : L.bl) - L.tl) / vs };
    }
    /* iki parmaktan biri kalkınca kalan parmakla kaydırma sıçramadan sürer */
    _resume() {
      const q = [...this.ptr.values()][0]; if (!q) return;
      if (this._minOff != null) this.offset = clampN(this.offset, this._minOff, this._maxOff);
      this.drag = { x: q.x, y: q.y, off: this.offset, s: this.space, yz: this.yZoom, ys: this.yShift, moved: true, mode: 'pan', touch: true, all: this._all(),
        held: false, block: true, axis: null, scrub: false, hist: [{ t: now(), off: this.offset }] };
    }
    scrollToLatest() {
      this.stopMotion();
      const from = this.offset, t0 = now(), dur = 380;
      if (Math.abs(from) < 0.01) return;
      const step = t => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        this.offset = from * (1 - e); this.draw();
        this.anim = k < 1 ? raf(step) : 0;
      };
      this.anim = raf(step);
    }
    stopMotion() { if (this.kin) caf(this.kin); if (this.anim) caf(this.anim); this.kin = this.anim = 0; }
    req() { if (!this.rq) this.rq = raf(() => { this.rq = 0; this.draw(); }); }

    /* ---------- zaman ↔ sıra ---------- */
    _find(t) {                                   // t'den büyük olmayan son mumun sırası (yoksa -1)
      const d = this.data; let lo = 0, hi = d.length - 1, r = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (d[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; }
      return r;
    }
    _iv() {
      const d = this.data; if (d.length < 2) return 3.6e6;
      const a = []; for (let i = 1; i < Math.min(d.length, 15); i++) a.push(d[i].t - d[i - 1].t);
      a.sort((x, y) => x - y); return a[a.length >> 1] || 3.6e6;
    }
    _tToIdx(t) {
      const d = this.data, N = d.length; if (!N) return 0;
      const iv = this.ivc || this._iv();
      if (t <= d[0].t) return (t - d[0].t) / iv;
      if (t >= d[N - 1].t) return N - 1 + (t - d[N - 1].t) / iv;
      const i = this._find(t), span = d[i + 1].t - d[i].t;
      return i + (span > 0 ? (t - d[i].t) / span : 0);
    }
    _idxToT(fi) {
      const d = this.data, N = d.length; if (!N) return 0;
      const iv = this.ivc || this._iv();
      if (fi <= 0) return d[0].t + fi * iv;
      if (fi >= N - 1) return d[N - 1].t + (fi - (N - 1)) * iv;
      const i = Math.floor(fi);
      return d[i].t + (fi - i) * (d[i + 1].t - d[i].t);
    }
    _idxAt(x) {
      const L = this.L; if (!L) return -1;
      return Math.max(L.start, Math.min(L.end, Math.round(this._fIdx(x))));
    }
    _fIdx(x) { const L = this.L; return L.R - ((L.pw - x) / this.space - this.o.rightPad - 0.5); }

    /* ---------- dokunma, fare, tekerlek ---------- */
    _bind() {
      const cv = this.cv;
      this._touchAction();
      const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const cancelLp = () => { if (this.lp) { clearTimeout(this.lp); this.lp = 0; } };
      const cancelHold = () => { if (this.hold) { clearTimeout(this.hold); this.hold = 0; } };
      const endFx = () => { if (this._holdFx) { this._holdFx = null; this.req(); } };
      cv.addEventListener('contextmenu', e => e.preventDefault());
      cv.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });   // orta tuş: tarayıcının otomatik kaydırması açılmasın
      cv.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse' && e.button === 2) {
          // farenin sağ tuşu: seçili aracı bırak (yarım kalan çizim de gider); araç yoksa seçili çizimi bırak
          e.preventDefault();
          if (this.drag) return;
          if (this.tool) this.setTool(null); else if (this.sel >= 0) this.select(-1);
          return;
        }
        const p = local(e), touch = e.pointerType !== 'mouse', all = this._all();
        const nav = e.pointerType === 'mouse' && e.button === 1;             // orta tuşla sürükleme: yalnızca kaydırır / ölçekler
        if (nav) e.preventDefault();
        this.active = true; this.lastTouch = touch;
        this.stopMotion();
        // yeni bir dokunuşun ilk parmağı: önceki dokunuşlardan kalmış (kalkışı kaçmış) kayıtlar silinir; yoksa tek parmak "iki parmak" sanılıp grafik fırlar
        if (e.isPrimary) { this.ptr.clear(); this.pinch = null; this._scrolled = false; }
        this.ptr.set(e.pointerId, p);
        this.lpFired = false;
        cancelLp(); cancelHold();
        const L = this.L;
        let sj = this.ptr.size === 1 && L && !nav ? this._sepAt(p.x, p.y, touch) : -1;
        // mum penceresinin dibinde bir çizimin ucu / gövdesi varsa önce o tutulur (ayırıcı onun altında kalır)
        if (sj >= 0 && p.y <= L.mainH && !this.tool && this._hitDraw(p.x, p.y, touch)) sj = -1;
        if (sj >= 0 && !(this.tool && p.x <= L.pw && p.y <= L.mainH)) {
          // pencere ayırıcısı: yukarı-aşağı sürükleyince alt pencere büyür / küçülür
          this.hover = -1;
          this.drag = { x: p.x, y: p.y, moved: false, mode: 'sep', touch, all, held: false, block: true, axis: null, scrub: false, sep: sj, h0: L.panes.map(q => q.y1 - q.y0), hist: [] };
          this._sepOn = sj; this.req();
        } else if (this.ptr.size === 1) {
          const onAxis = !!(L && p.x > L.pw && p.y < L.mainH), onTime = !!(L && p.y > L.ph);
          if (!nav && this.tool && L && p.x <= L.pw && p.y <= L.mainH) {
            // çizim aracı: basılan yer ilk nokta; parmak (fare) kaldırılmadan sürüklenince ikinci nokta onu izler, bırakınca çizim biter
            this.hover = -1;
            this.drag = { x: p.x, y: p.y, moved: false, mode: 'draw', touch, all, held: false, block: true, axis: null, scrub: false, hist: [] };
            this._drawAt(p, true); this.req();
          } else {
            const hit = L && !nav && !this.tool && !this.cutPick ? this._hitDraw(p.x, p.y, touch) : null;
            let mode = 'pan';
            // fare, tam ekran ya da bütün dokunuşları grafiğe veren sayfa: eksenden sürükleyince hemen ölçekler.
            // Ana sayfadaki küçük grafikte parmakla önce basılı tutmak gerekir, yoksa sayfayı kaydırmak isteyen başparmak fiyat ölçeğini bozar.
            if (L && (nav || !this.tool) && (!touch || all)) { if (onAxis) mode = 'yaxis'; else if (onTime) mode = 'xaxis'; }
            const mine = !!(hit && (!touch || hit.i === this.sel));            // seçili çizim (fareyle her çizim) hemen tutulur
            // demo işlemin stop / hedef çizgisi gibi sürüklenebilen yatay çizgi: fareyle hemen, parmakla basılı tutunca tutulur
            const ovl = !hit && !nav && L && mode === 'pan' && !this.tool && !this.cutPick && p.x <= L.pw && p.y <= L.mainH ? this._ovHit(p.x, p.y, touch) : null;
            const scrub = mode === 'pan' && touch && this.hover >= 0 && !this.tool && !onAxis && !mine;
            this.drag = { x: p.x, y: p.y, off: this.offset, s: this.space, yz: this.yZoom, ys: this.yShift, moved: false, mode, touch, all, nav,
              held: false, block: scrub || mode === 'yaxis', axis: onAxis ? 'y' : onTime ? 'x' : null, scrub, hit, hist: [{ t: now(), off: this.offset }] };
            if (mine) {
              this.drag.wasSel = hit.i === this.sel;
              if (hit.i !== this.sel) this.select(hit.i);
              this._grab(this.drag, hit); this.hover = -1; this.req();
            } else if (ovl && !touch) {
              this._ovGrab(this.drag, ovl);
            } else if (ovl && touch && !scrub) {
              this.lp = setTimeout(() => {
                this.lp = 0;
                const d = this.drag; if (!d || d.moved || this.ptr.size !== 1 || d.mode !== 'pan') return;
                this._ovGrab(d, ovl); this._holdFx = null;
                if (this.o.onLineHold) this.o.onLineHold(ovl.id);
              }, 300);
            } else if (hit && touch && !scrub) {
              // seçili olmayan çizime basılı tutunca: seçilir ve parmak kalkmadan sürüklenebilir
              this.lp = setTimeout(() => {
                this.lp = 0;
                const d = this.drag; if (!d || d.moved || this.ptr.size !== 1 || d.mode === 'move') return;
                this.select(hit.i);
                this._grab(d, this._hitDraw(d.x, d.y, true) || hit);
                this.hover = -1; this._holdFx = null; this.req();
              }, 300);
            } else {
              if (touch && !all && !this.tool && !scrub && L) {
                this.hold = setTimeout(() => {
                  this.hold = 0;
                  const d = this.drag; if (!d || d.moved || this.ptr.size !== 1) return;
                  d.held = true; d.block = true;                              // artık sayfa kaymaz, parmak grafiği yönetir
                  if (d.axis === 'y') d.mode = 'yaxis'; else if (d.axis === 'x') d.mode = 'xaxis';
                  this._holdFx = d.mode; this.req();
                  if (this.o.onHold && d.axis) this.o.onHold(d.mode);         // eksende: ne sürükleneceğini kısaca söyle
                }, HOLD_MS);
              }
              // basılı tutunca: altında gösterge çizgisi varsa ayarlarını aç
              if (touch && !this.tool && this.o.onStudyPick && mode === 'pan' && !onAxis && !onTime) {
                this.lp = setTimeout(() => {
                  this.lp = 0;
                  const d = this.drag; if (!d || d.moved || this.ptr.size !== 1) return;
                  const id = this.pick(p.x, p.y);
                  if (id) { this.lpFired = true; this.hover = -1; this._holdFx = null; this.draw(); this.o.onStudyPick(id); }
                }, 520);
              }
            }
          }
        }
        if (this.ptr.size === 2) {
          cancelLp(); cancelHold(); endFx();
          const dg = this.drag;
          if (dg && dg.mode === 'draw') { this.dp = null; this.guide = null; }      // yarım kalan çizim bırakılır (iki parmak yakınlaştırır)
          if (dg && dg.mode === 'move') { this.guide = null; if (dg.moved) this._drawChanged(); }   // taşınan çizim olduğu yerde kalır
          if (dg && dg.mode === 'ovl') this._ovDrag = null;                         // sürüklenen işlem çizgisi eski yerine döner
          // tarayıcı sayfayı gerçekten kaydırmaya başladıysa (dokunuş artık iptal edilemiyor) karışma; başlamadıysa iki parmak grafiğindir
          if (!(dg && dg.mode === 'none' && this._scrolled)) {
            const a = [...this.ptr.values()], mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
            const onY = !!(L && mx > L.pw && my < L.mainH);           // iki parmak fiyat ölçeğinin üstünde: fiyat ölçeği yakınlaşır
            if (onY && this.autoY) this._fixNow(null);
            // en son mum ekrandaysa (canlı uç) sağ kenar sabit kalır: küçültünce sağda boşluk açılmaz, büyütünce son mum kaybolmaz
            const pin = !onY && this.offset <= 0.5 && this.offset >= -0.5;
            this.pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), dy: Math.abs(a[0].y - a[1].y), mx0: mx, s: this.space, yz: this.yZoom, off: this.offset,
              mode: onY ? 'y' : 'x', pin, fi: L ? this._fIdx(Math.min(mx, L.pw)) : null, live: false };
            this.drag = null; this.hover = -1;
          }
        }
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* yok */ }
      });
      cv.addEventListener('pointermove', e => {
        const p = local(e);
        if (this.ptr.has(e.pointerId)) this.ptr.set(e.pointerId, p);
        if (this.pinch && this.ptr.size === 2) {
          const P = this.pinch, a = [...this.ptr.values()];
          const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx = (a[0].x + a[1].x) / 2;
          if (!P.live) { if (Math.abs(d - P.d) < 3 && Math.abs(mx - P.mx0) < 3) return; P.live = true; }   // parmak titremesi yakınlaştırmasın
          if (P.mode === 'y') {
            this._vt = true;
            this.yZoom = clampN(P.yz * Math.max(24, P.dy) / Math.max(24, Math.abs(a[0].y - a[1].y)), YZ_MIN, YZ_MAX);
          } else if (P.d > 10) {
            this.space = clampN(P.s * d / P.d, this.o.minSpace, this.o.maxSpace);
            if (P.pin) this.offset = Math.max(P.off, P.off + (mx - P.mx0) / this.space);   // sağ kenar sabit; iki parmakla sağa çekince geçmişe kayar
            else if (P.fi != null && this.L) this._anchor(P.fi, Math.min(mx, this.L.pw));   // parmakların ortasındaki mum parmakların altında kalır
          }
          this.req();
          return;
        }
        const dg = this.drag;
        if (dg && this.ptr.size === 1 && dg.mode === 'ovl') {
          if (!this.ptr.has(e.pointerId)) return;
          if (!dg.moved && Math.abs(p.y - dg.y) > (dg.touch ? 3 : 1)) { dg.moved = true; cancelLp(); cancelHold(); }
          const L = this.L;
          if (dg.moved && L) { this._ovDrag = { id: dg.ln, price: L.pOf(clampN(p.y, L.top, L.top + L.priceH)) }; this.req(); }
          return;
        }
        if (dg && this.ptr.size === 1 && dg.mode === 'sep') {
          if (!this.ptr.has(e.pointerId)) return;
          if (!dg.moved && Math.abs(p.y - dg.y) > (dg.touch ? 3 : 1)) { dg.moved = true; cancelLp(); cancelHold(); }
          if (dg.moved) { this._sepMove(dg, p.y - dg.y); this.req(); }
          return;
        }
        if (dg && this.ptr.size === 1 && (dg.mode === 'draw' || dg.mode === 'move')) {
          if (!this.ptr.has(e.pointerId)) return;
          if (!dg.moved && Math.hypot(p.x - dg.x, p.y - dg.y) > (dg.touch ? 4 : 2)) {
            dg.moved = true; cancelLp(); cancelHold();
            if (dg.before) { this._push(dg.before); dg.before = null; }                // taşımadan önceki hâl geri alınabilsin
          }
          if (dg.mode === 'draw') this._drawAt(p, false);
          else if (dg.moved) this._moveDr(dg, p);
          this.req();
          return;
        }
        if (dg && this.ptr.size === 1) {
          const dx = p.x - dg.x, dy = p.y - dg.y;
          if (!dg.moved && Math.hypot(dx, dy) > 6) {
            dg.moved = true; cancelLp(); cancelHold();
            // ana sayfadaki küçük grafikte ilk hareket dikeyse bu bir sayfa kaydırmasıdır: tarayıcıya bırak (grafik hiç değişmez)
            if (dg.touch && !dg.all && !dg.held && !dg.scrub && !this.tool && Math.abs(dy) > Math.abs(dx)) { dg.mode = 'none'; return; }
            if (dg.mode === 'yaxis' && this.autoY && this.L) this._fixNow(dg);
          }
          if (this.lpFired || dg.mode === 'none') return;
          if (dg.scrub) { this.hover = this._idxAt(p.x); this.hy = p.y; this.req(); return; }
          if (!dg.moved) return;
          if (dg.mode === 'yaxis') { this._vt = true; this.yZoom = clampN(dg.yz * Math.exp(dy * 0.006), YZ_MIN, YZ_MAX); this.req(); return; }
          if (dg.mode === 'xaxis') { this.space = clampN(dg.s * Math.exp(dx * 0.006), this.o.minSpace, this.o.maxSpace); this.req(); return; }
          this.offset = dg.off + dx / this.space;
          // tek parmakla (ya da fareyle) her yöne serbest kaydırma: belirgin dikey hareket otomatik ölçeği bırakır, grafik yukarı-aşağı da kayar
          // (yatay kaydırırken parmağın biraz kayması ölçeği bozmasın diye dikey hareket yeterince büyük ve belirgin olmalı)
          if (this.L && (!dg.touch || dg.all || dg.held)) {
            if (!this.autoY) {
              // elle ölçekte parmağın yönüne önce karar verilir: yatay kaydırırken elin hafif yukarı-aşağı oynaması fiyatı oynatmaz,
              // bilerek dikey ya da çapraz sürükleyince grafik o yöne de serbestçe kayar (fare her zaman serbest)
              if (!dg.touch) this._vt = true;
              else if (!dg.vax && Math.max(Math.abs(dx), Math.abs(dy)) > 18) {
                const r = Math.abs(dy) / Math.max(1, Math.abs(dx));
                dg.vax = r < 0.4 ? 'h' : r > 2.5 ? 'v' : 'f';
                if (dg.vax === 'h') this._follow();
                else { dg.y = p.y; dg.ys = this.yShift; this._vt = true; this._hz = null; }
              }
              if (!dg.touch || (dg.vax && dg.vax !== 'h')) this.yShift = dg.ys + (p.y - dg.y) / this.L.priceH * (this.L.th - this.L.tl);
            } else if (dg.held ? Math.abs(dy) > 14 : Math.abs(dy) > 22 && Math.abs(dy) > Math.abs(dx) * 0.6) { this._fixNow(dg); dg.y = p.y; dg.vax = 'f'; }
          }
          if (e.pointerType === 'mouse') this.hover = -1;
          dg.hist.push({ t: now(), off: this.offset }); if (dg.hist.length > 8) dg.hist.shift();
          this.req();
          return;
        }
        if (e.pointerType === 'mouse' && !dg) {
          this.hx = p.x; this.hy = p.y;
          const L = this.L, inPlot = !!(L && p.x <= L.pw && p.y <= L.mainH);
          let sh = L ? this._sepAt(p.x, p.y, false) : -1;
          if (sh >= 0 && inPlot && !this.tool && this._hitDraw(p.x, p.y, false)) sh = -1;
          if (sh !== this._sepHover) { this._sepHover = sh; this.req(); }
          if (sh >= 0 && !(this.tool && inPlot)) { this.hover = -1; this.pp = null; this.guide = null; cv.style.cursor = 'row-resize'; this.req(); return; }
          if (this.tool) {
            // araç seçili: imleç noktanın düşeceği yeri yardımcı çizgilerle gösterir
            this.hover = -1; this.pp = inPlot ? p : null;
            if (inPlot) { const y = clampN(p.y, L.top, L.top + L.priceH), q = this._ptAt(p.x, y, this.tool !== 'brush'); this.guide = this._guideFor(this.tool, q); } else this.guide = null;
            cv.style.cursor = inPlot ? 'crosshair' : '';
          } else {
            this.pp = null; this.guide = null;
            this.hover = this._idxAt(p.x);
            if (this.cutPick) cv.style.cursor = inPlot ? 'crosshair' : '';
            else {
              const h = inPlot ? this._hitDraw(p.x, p.y, false) : null, hl = h && this.drawings[h.i] && this.drawings[h.i].lk;
              const ol = !h && inPlot ? this._ovHit(p.x, p.y, false) : null;
              cv.style.cursor = h ? (hl || h.part === 'lbl' || h.part === 'risk' ? 'pointer' : h.part === 'body' ? 'move' : 'grab') : ol ? 'ns-resize' : '';
            }
          }
          this.req();
        }
      });
      const end = e => {
        const p = local(e), d = this.drag;
        if (d && d.mode === 'sep' && this.ptr.has(e.pointerId)) {
          this.ptr.delete(e.pointerId); this.drag = null; this._sepOn = -1;
          if (d.moved) this._panesChanged();
          else {                                                    // ayırıcıya çift dokunuş: varsayılan yükseklik
            const t = now(), q = this._sepTap;
            if (q && q.j === d.sep && t - q.t < 380) { this._sepTap = null; this._sepReset(d.sep); return; }
            this._sepTap = { j: d.sep, t };
          }
          this.req(); return;
        }
        if (d && d.mode === 'ovl' && this.ptr.has(e.pointerId)) {
          cancelLp(); cancelHold();
          this.ptr.delete(e.pointerId); this.drag = null;
          const od = this._ovDrag; this._ovDrag = null;
          if (d.moved && od && this.o.onLineDrag) this.o.onLineDrag(od.id, od.price);       // bırakılan yer: yeni stop / hedef / emir fiyatı
          else if (!d.moved && this.o.onLineTap) this.o.onLineTap(d.ln);
          this.req(); return;
        }
        if (d && (d.mode === 'draw' || d.mode === 'move') && this.ptr.size === 1 && this.ptr.has(e.pointerId)) {
          cancelLp(); cancelHold();
          this.ptr.delete(e.pointerId); this.drag = null;
          if (d.mode === 'draw') this._drawEnd(d);
          else { this.guide = null; if (d.moved) { this._drawChanged(); this.req(); } else this._tap(p, e.pointerType, d.hit, d.wasSel); }
          return;
        }
        const wasTap = d && !d.nav && !d.moved && !(d.held && d.axis) && this.ptr.size === 1 && !this.lpFired;
        cancelLp(); cancelHold();
        const hadPinch = !!this.pinch;
        this.ptr.delete(e.pointerId);
        if (this.ptr.size < 2) this.pinch = null;
        if (hadPinch && this.ptr.size === 1) this._resume();
        if (this.ptr.size === 0) {
          if (wasTap) this._tap(p, e.pointerType, d.hit, d.wasSel);
          else if (d && d.moved && d.mode === 'pan' && !d.scrub && !this.lpFired) this._fling(d.hist);
          this.drag = null; endFx();
        }
      };
      cv.addEventListener('pointerup', end);
      const cancel = e => {
        if (!this.ptr.has(e.pointerId)) return;
        cancelLp(); cancelHold();
        const d = this.drag;
        if (d && d.mode === 'draw') { this.dp = null; this.guide = null; this.req(); }
        if (d && d.mode === 'move') { this.guide = null; if (d.moved) this._drawChanged(); this.req(); }
        if (d && d.mode === 'sep') { this._sepOn = -1; if (d.moved) this._panesChanged(); this.req(); }
        if (d && d.mode === 'ovl') { this._ovDrag = null; this.req(); }
        const hadPinch = !!this.pinch;
        this.ptr.delete(e.pointerId); if (this.ptr.size < 2) this.pinch = null;
        if (hadPinch && this.ptr.size === 1) this._resume();
        if (!this.ptr.size) { this.drag = null; endFx(); }
      };
      cv.addEventListener('pointercancel', cancel);
      cv.addEventListener('lostpointercapture', e => { if (e.pointerType !== 'mouse') cancel(e); });
      // basılı tutup sürüklerken, çizerken, çizim taşırken, imleçle gezerken ya da iki parmakla yakınlaştırırken sayfa kaymasın, sayfa büyümesin
      cv.addEventListener('touchmove', e => {
        if (!e.cancelable) { this._scrolled = true; return; }        // tarayıcı kaydırmaya başlamış
        const d = this.drag; if ((d && (d.block || d.all)) || this.pinch || e.touches.length > 1) e.preventDefault();
      }, { passive: false });
      // dokunuş grafiğe aitse (çizim, çizim taşıma, fiyat ölçeği, imleç) tarayıcı sayfayı hiç kaydırmaya başlamasın
      cv.addEventListener('touchstart', e => { if (e.cancelable && (e.touches.length > 1 || (this.drag && this.drag.block))) e.preventDefault(); }, { passive: false });
      // iPhone Safari'nin kendi sayfa büyütme hareketi (gesture*) grafiğin ve üstündeki yazıların üstünde çalışmasın
      const host = cv.parentElement || cv;
      ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => host.addEventListener(t, e => { if (e.cancelable) e.preventDefault(); }, { passive: false }));
      if (host !== cv) host.addEventListener('touchstart', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
      cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !this.drag) { this.hover = -1; this.pp = null; this.guide = null; this._sepHover = -1; cv.style.cursor = ''; this.active = this.o.wheelZoom === true; this.req(); } });
      cv.addEventListener('contextmenu', e => { if (this.lpFired || this.lp) e.preventDefault(); });
      cv.addEventListener('wheel', e => {
        if (!(this.o.wheelZoom === true || this.active || e.ctrlKey || e.metaKey)) { if (this.o.onWheelHint) this.o.onWheelHint(); return; }
        e.preventDefault();
        this.stopMotion();
        const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        const dx = e.deltaX * k, dy = e.deltaY * k;
        const L0 = this.L, p0 = local(e);
        if (L0 && p0.x > L0.pw && p0.y < L0.mainH && !e.shiftKey) {
          // fiyat ölçeğinin üstünde: fiyat ölçeği uzar / kısalır (sürüklemekle aynı; aşağı tekerlek uzaklaştırır)
          const v = Math.abs(dy) >= Math.abs(dx) ? dy : 0; if (!v) return;
          if (this.autoY) this._fixNow(null);
          this._vt = true; this.yZoom = clampN(this.yZoom * Math.exp(v * (e.ctrlKey ? 0.012 : 0.0016)), YZ_MIN, YZ_MAX); this.req(); return;
        }
        if (e.shiftKey) { this.offset += (dy || dx) / this.space; this.req(); return; }                 // Shift + tekerlek: kaydır
        if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy)) { this.offset -= dx / this.space; this.req(); return; }   // dokunmatik yüzeyde yana kaydırma
        const p = local(e);
        this.zoomAt(Math.exp(-dy * (e.ctrlKey ? 0.012 : 0.0016)), p.x);
      }, { passive: false });
      cv.addEventListener('dblclick', e => {
        e.preventDefault();
        if (this.tool) return;
        const p = local(e), L = this.L;
        const id = this.o.onStudyPick ? this.pick(p.x, p.y) : null;
        if (id) { this.o.onStudyPick(id); return; }                                  // göstergenin çizgisine çift tık: ayarlar
        const dh = L && p.x <= L.pw ? this._hitDraw(p.x, p.y, false) : null;
        if (dh) {                                                                     // çizimin üstünde: görünüm sıfırlanmasın
          const d = this.drawings[dh.i];
          if (d && (d.type === 'txt' || LBL[d.type]) && this.o.onEditText) { this.select(dh.i); this.o.onEditText(dh.i); }        // yazı / metin
          else if (d && (d.type === 'long' || d.type === 'short') && this.o.onPosEdit) { this.select(dh.i); this.o.onPosEdit(dh.i); }   // pozisyon hesabı
          return;
        }
        if (L && p.x > L.pw) this.autoScale(); else this.resetView();
      });
    }
    _fling(hist) {
      const t1 = now(), recent = hist.filter(s => t1 - s.t < 120);
      if (recent.length < 2) return;
      const a = recent[0], b = recent[recent.length - 1], dt = b.t - a.t;
      if (dt <= 0) return;
      let v = (b.off - a.off) / dt;                     // mum / ms
      if (Math.abs(v * this.space) < 0.25) return;      // yavaş bırakışta süzülme yok
      let last = now();
      const step = t => {
        const d = Math.min(48, t - last); last = t;
        this.offset += v * d;
        v *= Math.pow(0.93, d / 16);
        this.draw();
        const atEdge = this.offset <= this._minOff || this.offset >= this._maxOff;
        this.kin = Math.abs(v * this.space) > 0.02 && !atEdge ? raf(step) : 0;
      };
      this.kin = raf(step);
    }
    _tap(p, type, hit, wasSel) {
      const A = this._autoR;                                       // "Oto" düğmesi: elle ölçekten otomatiğe dön
      if (A && !this.autoY && p.x >= A.x - 6 && p.x <= A.x + A.w + 6 && p.y >= A.y - 6 && p.y <= A.y + A.h + 6) { this.autoScale(); this.lastTap = null; return; }
      if (this.cutPick) {                                          // zamanı geri alma: dokunulan mum başlangıç olur
        const L0 = this.L;
        if (L0 && this.o.onCut && p.x <= L0.pw && p.y <= L0.ph) { const i = this._idxAt(p.x); if (i >= 0 && i < this.data.length) { this.hover = -1; this.lastTap = null; this.o.onCut(i); } }
        return;
      }
      if (this.tool) return;                                       // araçla dokunuşu çizim kısmı karşılar
      // çizime dokunuş: seçilir (tutma noktaları çıkar). Seçiliyken boş yere dokunuş seçimi bırakır.
      if (hit) {
        this.lastTap = null; this.hover = -1;
        const d = this.drawings[hit.i];
        if (wasSel && d && d.type === 'txt' && this.o.onEditText) { this.o.onEditText(hit.i); return; }   // seçili yazıya dokunuş: düzenle
        if (wasSel && d && hit.part === 'lbl' && this.o.onEditText) { this.o.onEditText(hit.i); return; }  // "+" ya da metin: metin penceresi
        if (wasSel && d && hit.part === 'risk' && this.o.onPosEdit) { this.o.onPosEdit(hit.i); return; }  // kırmızı alan: risk / lot penceresi
        this.select(hit.i); return;
      }
      if (this.sel >= 0) { this.lastTap = null; this.select(-1); return; }
      const L = this.L;
      const t = Date.now(), lt = this.lastTap;
      this.lastTap = { t, x: p.x, y: p.y };
      if (type !== 'mouse' && lt && t - lt.t < 320 && Math.hypot(p.x - lt.x, p.y - lt.y) < 30) {     // çift dokunuş: çizgideyse ayarlar, değilse sıfırla
        this.hover = -1; this.lastTap = null;
        const id = this.o.onStudyPick ? this.pick(p.x, p.y) : null;
        if (id) { this.draw(); this.o.onStudyPick(id); return; }
        if (L && p.x > L.pw) this.autoScale(); else this.resetView();
        return;
      }
      if (type === 'mouse' || (L && p.x > L.pw)) return;
      if (this.hover >= 0) { this.hover = -1; this.req(); return; }                                    // açık imleç: kapat
      this.hover = this._idxAt(p.x); this.hy = p.y; this.req();
    }

    /* Ekrandaki bir noktanın altındaki göstergeyi bul (çizgiye en fazla 9 piksel) */
    pick(x, y) {
      const L = this.L; if (!L) return null;
      const fi = this._fIdx(x);
      let best = null, bd = 10;
      const test = (s, arr, yf, sh) => {
        if (!arr) return;
        const i = Math.round(fi - sh); if (i < 0 || i >= arr.length) return;
        const v = arr[i]; if (!fin(v)) return;
        const d = Math.abs(yf(v) - y); if (d < bd) { bd = d; best = s.id; }
      };
      if (L.sess && y >= L.sess.y0 - 3 && y <= L.sess.y1 + 3 && x <= L.pw) return L.sess.id;
      if (y >= L.top && y <= L.top + L.priceH && x <= L.pw) {
        for (const s of this.studies) {
          const m = META(s.type); if (!m || s.hide || m.pane !== 'price') continue;
          const out = this.res[s.id] && this.res[s.id].out; if (!out) continue;
          if (m.kind === 'vp' && L.vp && L.vp.id === s.id && x >= L.vp.x0) { const b = L.vp.bins.find(q => y >= q.y0 && y <= q.y1 && x >= L.pw - q.w); if (b) return s.id; continue; }
          if (m.kind === 'piv') { for (const g of out.segs || []) if (fi >= g.i0 - 0.5 && fi <= g.i1 + 0.5) ['P', 'R1', 'R2', 'R3', 'S1', 'S2', 'S3'].forEach(k => { const d = Math.abs(L.yOf(g[k]) - y); if (d < bd) { bd = d; best = s.id; } }); continue; }
          if (m.kind === 'zz' || m.kind === 'sess') continue;
          const q = IND().params(s.type, s.p);
          for (const pl of m.plots) if (plotStyle(s, pl).on && pl.t !== 'hist') test(s, out[pl.k], L.yOf, shiftOf(pl, q));
        }
        if (best) return best;
      }
      if (L.volArea && L.volArea.id && L.volArea.h && y >= L.volArea.y0 - 4 && y <= L.volArea.y1 && x <= L.pw) {
        const i = Math.round(fi);                                   // hacim mumların arkasında: yalnızca çubuğun kendisine dokununca
        if (i >= 0 && i < this.data.length && y >= L.volArea.y1 - L.volArea.h(i) - 4) return L.volArea.id;
      }
      for (const pn of L.panes) {
        if (y < pn.y0 || y > pn.y1 || !pn.yf) continue;
        const s = this.studies.find(q => q.id === pn.id); if (!s || s.hide) return null;
        const m = META(s.type), out = this.res[s.id] && this.res[s.id].out; if (!out) return null;
        for (const pl of m.plots) {
          if (!plotStyle(s, pl).on) continue;
          if (pl.t === 'hist') { const i = Math.round(fi), v = out[pl.k] && out[pl.k][i]; if (fin(v)) { const z = pn.yf(0), yv = pn.yf(v); if (y >= Math.min(z, yv) - 4 && y <= Math.max(z, yv) + 4) return s.id; } }
          else test(s, out[pl.k], pn.yf, 0);
        }
        return best;
      }
      return null;
    }

    /* ---------- çizim ---------- */
    draw() {
      const cv = this.cv, ctx = this.ctx;
      const W = cv.clientWidth, H = cv.clientHeight;
      if (!W || !H) return;
      const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.font = FONT;
      const n = this.count();
      const aw = this._axisW(ctx, n), th = this.o.timeH;
      const pw = W - aw, ph = H - th;
      if (!n) {
        ctx.fillStyle = C.axis; ctx.textAlign = 'center';
        ctx.fillText(T('c.waiting'), pw / 2, ph / 2);
        this.L = null; if (this.o.onFrame) this.o.onFrame(null); return;
      }
      if (this.ivVer !== this.ver) { this.ivc = this._iv(); this.ivVer = this.ver; }
      const iv = this.ivc;
      const sp = this.space, rp = this.o.rightPad;
      const slots = pw / sp;
      this._minOff = -Math.max(0, Math.floor(slots * 0.88 - rp));     // sağda boş alan: son mum ekranın sol kenarına yakın yere kadar itilebilir
      this._maxOff = Math.max(0, n - 5);
      this.offset = clampN(this.offset, this._minOff, this._maxOff);
      const R = n - 1 - this.offset;
      const xOf = i => pw - (rp + 0.5 + (R - i)) * sp;
      const start = Math.max(0, Math.floor(R + rp + 0.5 - slots));
      const end = Math.min(n - 1, Math.floor(R + rp + 0.5));
      if (this.o.onNeedMore && start <= 20 && this.needAt !== this.data.length) { this.needAt = this.data.length; setTimeout(this.o.onNeedMore, 0); }

      // göstergeleri hesapla ve pencerelere ayır
      const I = IND();
      const all = I ? this.studies.filter(s => META(s.type)).map(s => ({ s, m: META(s.type), q: I.params(s.type, s.p), out: this._out(s, n) })) : [];
      const priceSt = all.filter(a => a.m.pane === 'price' && !a.s.hide);
      const volSt = all.find(a => a.m.pane === 'vol' && !a.s.hide);
      const subSt = all.filter(a => a.m.pane === 'sub');
      // piyasa seansları (yalnızca gün içi mumlarda): takvim bilgisi, görünen aralık için bir kez hesaplanıp saklanır
      let sess = null;
      const sessSt = iv < DAY && AD.sessions ? priceSt.find(a => a.m.kind === 'sess') : null;
      if (sessSt) {
        const rows = sessSt.m.plots.map(pl => ({ id: pl.k, c: plotStyle(sessSt.s, pl).c, on: plotStyle(sessSt.s, pl).on })).filter(r => r.on);
        if (rows.length) {
          const tA = this.data[start].t, tB = this.data[end].t + iv, c = this._sx;
          if (!c || c.a > tA || c.b < tB) { const span = Math.max(tB - tA, 2 * DAY); this._sx = { a: tA - span, b: tB + span, list: AD.sessions.instances(tA - span, tB + span) }; }
          sess = { id: sessSt.s.id, rows, bg: sessSt.q.style === 'bg', list: this._sx.list, t0: this.data[0].t, t1: this.data[n - 1].t + iv };
        }
      }
      const RH = pw > 700 ? 4 : 3, SH = sess && !sess.bg ? sess.rows.length * (RH + 1) + 4 : 0;   // şerit yüksekliği: fiyat alanının altında ayrılır
      const gap = 8, cnt = subSt.length;
      let subH = cnt ? clampN(Math.round(ph * (cnt === 1 ? 0.23 : cnt === 2 ? 0.19 : 0.16)), 40, 170) : 0;
      const minMain = ph < 320 ? ph * 0.6 : Math.max(150, ph * 0.4);   // kısa grafikte (yatay telefon) fiyat penceresi ezilmesin
      if (cnt && ph - cnt * (subH + gap) < minMain) subH = Math.max(30, Math.floor((ph - minMain) / cnt) - gap);
      // kullanıcı ayırıcıyı sürükleyerek bir pencerenin yüksekliğini değiştirdiyse o kullanılır (katlanmış pencere yalnızca adını gösterir)
      const minMainU = this._mainMin(ph);
      let hs = subSt.map(a => { const f = this.paneF[a.s.id]; return fin(f) ? Math.max(PANE_MIN, Math.round(f * ph)) : subH; });
      let over = minMainU - (ph - hs.reduce((t, h) => t + h + gap, 0));
      if (over > 0) {                                               // sığmıyorsa katlanmamış pencereler orantılı küçülür
        const flex = hs.map(h => Math.max(0, h - PANE_MIN)), fs = flex.reduce((t, v) => t + v, 0);
        if (fs > 0) hs = hs.map((h, j) => Math.max(PANE_MIN, Math.round(h - Math.min(over, fs) * flex[j] / fs)));
      }
      const mainH = ph - hs.reduce((t, h) => t + h + gap, 0);

      // Heikin Ashi değerleri (yalnızca o tür seçiliyse)
      let hk = null;
      if (this.type === 'heikin' && I) {
        const key = this.ver + '|' + this.data.length;
        if (this.haKey !== key) { this.ha = I.heikin(this.data); this.haKey = key; }
        hk = this.ha;
      }
      const lineT = this.type === 'line' || this.type === 'area';
      // görünen aralıkta en yüksek / en düşük (göstergeler ve fiyat çizgileri dahil)
      let hi = -Infinity, lo = Infinity;
      for (let i = start; i <= end; i++) {
        const k = this.data[i];
        const a = hk ? hk.h[i] : lineT ? k.c : k.h, b = hk ? hk.l[i] : lineT ? k.c : k.l;
        if (a > hi) hi = a; if (b < lo) lo = b;
      }
      const dHi = hi, dLo = lo;                                     // yalnızca mumlar: elle ölçekte bunlar ekranda kalmalı
      const spanK = (hi - lo) || hi * 0.01 || 1;
      for (const a of priceSt) {
        if (a.m.kind) continue;                                     // profil, pivot, ZigZag ölçeği değiştirmez
        for (const pl of a.m.plots) {
          if (!plotStyle(a.s, pl).on) continue;
          const arr = a.out[pl.k]; if (!arr) continue;
          const sh = shiftOf(pl, a.q);
          for (let i = start; i <= end; i++) {
            const v = arr[i - sh]; if (!fin(v)) continue;
            if (v > hi + spanK * 2 || v < lo - spanK * 2) continue;
            if (v > hi) hi = v; if (v < lo) lo = v;
          }
        }
      }
      const span0 = (hi - lo) || hi * 0.01 || 1;
      for (const ln of this.ov.lines) {
        if (ln.price == null || !isFinite(ln.price)) continue;
        if (ln.price < lo - span0 * 1.5 || ln.price > hi + span0 * 1.5) continue;
        if (ln.price > hi) hi = ln.price; if (ln.price < lo) lo = ln.price;
      }
      // ölçek türü: normal (doğrusal), logaritmik (eşit yüzde = eşit mesafe), yüzde (ilk görünen muma göre değişim)
      const ym = PREF.ymode === 'log' && lo > 0 ? 'log' : PREF.ymode === 'pct' ? 'pct' : 'lin';
      const LOG = ym === 'log';
      const tf = LOG ? v => Math.log(Math.max(v, 1e-12)) : v => v, itf = LOG ? Math.exp : v => v;
      let tHi = tf(hi), tLo = tf(lo);
      const tsp = (tHi - tLo) || Math.abs(tHi) * 0.01 || 1;
      tHi += tsp * 0.07; tLo -= tsp * 0.07;
      if (!this.autoY && this.fixY && this.fixY.m !== ym) { this.autoY = true; this.fixY = null; this.yZoom = 1; this.yShift = 0; }
      if (!this.autoY && this.fixY) {                                   // fiyat ekseni elle ölçeklendi
        const mid = (this.fixY.hi + this.fixY.lo) / 2 + this.yShift, half = (this.fixY.hi - this.fixY.lo) / 2 * this.yZoom;
        tHi = mid + half; tLo = mid - half;
        const dh = tf(dHi), dl = tf(dLo), ds = dh - dl;
        if (isFinite(dh) && isFinite(dl) && !this._vt) {
          const hz = this._hz, vs0 = tHi - tLo;
          if (!hz || hz.full) {
            // yana kaydırırken: görünen mumların TAMAMI ekranda kalır; ölçek gerekirse kayar, sığmıyorsa genişler
            const full = ds * 1.1 || vs0;
            if (full > vs0) { const m = (dh + dl) / 2; tHi = m + full / 2; tLo = m - full / 2; this.yShift += m - mid; this.yZoom *= full / vs0; }
            else { const g = ds * 0.05, d = dh + g > tHi ? dh + g - tHi : dl - g < tLo ? dl - g - tLo : 0; tHi += d; tLo += d; this.yShift += d; }
          } else {
            // mumlar bilerek kenara itilmişse (boş alan açılmış): yana kaydırırken boş alanın sınırı ekranda aynı yerde kalır
            const d = (hz.top ? dh : dl) - (tLo + hz.f * vs0); tHi += d; tLo += d; this.yShift += d;
          }
        }
        // mumlar yukarı-aşağı serbestçe itilip boş alan açılabilir (not yazmak, anlatmak için); ama tamamen kaybolmaz:
        // görünen mumların en az onda biri ekranda kalır (ya da ekranın en az onda biri mumla dolu olur). Sınırda taşıma duvara dayanmış gibi durur.
        const vs = tHi - tLo;
        if (isFinite(dh) && isFinite(dl) && !(dl <= tLo && dh >= tHi)) {
          const need = Math.min(ds, vs) * 0.1, ov = Math.min(tHi, dh) - Math.max(tLo, dl);
          if (ov < need) {
            const d = (dh + dl) / 2 > (tHi + tLo) / 2 ? dl + need - tHi : dh - need - tLo;   // mumlar üstteyse yukarı, alttaysa aşağı
            tHi += d; tLo += d; this.yShift += d;
          }
        }
      }
      hi = itf(tHi); lo = itf(tLo);
      const top = 8, priceH = mainH - top - SH;
      // hacim mumların penceresinin dibinde, mumların arkasında durur: yer ayırmaz, kendi ölçeği vardır (fiyatı kaydırınca yerinde kalır)
      const volH = volSt ? Math.round(priceH * clampN((fin(+volSt.q.hPct) ? +volSt.q.hPct : 20) / 100, 0.05, 0.6)) : 0, vb = top + priceH;
      const yOf = p => top + (tHi - tf(p)) / (tHi - tLo) * priceH;
      const pOf = y => itf(tHi - (y - top) / priceH * (tHi - tLo));
      const base = ym === 'pct' ? (this.data[start] && this.data[start].c) || this.data[n - 1].c : null;   // yüzde ölçeğinin sıfırı
      let yAcc = mainH;
      const panes = subSt.map((a, j) => { const y0 = yAcc + gap, y1 = y0 + hs[j]; yAcc = y1; return { id: a.s.id, a, y0, y1, mini: hs[j] < PANE_SHOW }; });
      const L = this.L = { start, end, R, pw, ph, top, priceH, mainH, gap, hi, lo, th: tHi, tl: tLo, bh: tf(dHi), bl: tf(dLo), ym, base, xOf, yOf, pOf, panes, volArea: volSt ? { id: volSt.s.id, y0: vb - volH, y1: vb, h: null } : null, vp: null,
        sess: SH ? { id: sess.id, y0: top + priceH + 2, y1: top + priceH + SH } : null };

      // ızgara + fiyat ekseni
      const step = niceStep(hi - lo, Math.max(2, priceH / 48));
      const dec = this.o.dec != null ? this.o.dec : decFor(step);
      const pd = Math.max(dec, 2);
      const pctTxt = PCT;
      const axTxt = v => (ym === 'pct' ? pctTxt(v / base - 1, 2) : NF(pd).format(v));          // eksendeki etiketler (son fiyat, çizgiler, imleç)
      const lx = pw + (FS <= 11 ? 6 : 8), tagH = FS + 6;
      // elle ölçekteyken sağ üstte "Oto" düğmesi (dokununca otomatik ölçeğe döner)
      this._autoR = null;
      if (!this.autoY) {
        ctx.font = FONT_B;
        const tx = T('ch.auto'), w = Math.ceil(ctx.measureText(tx).width) + 12, h = FS + 7;     // uzun dillerde grafiğe biraz taşabilir
        this._autoR = { x: W - w - 2, y: 3, w, h };
        ctx.font = FONT;
      }
      const ticks = [];
      if (LOG) {
        const lt = logTicks(lo, hi, Math.max(2, Math.round(priceH / 48)));
        const ld = this.o.dec != null ? this.o.dec : lt.reduce((m, q) => Math.max(m, decFor(q.s)), 0);
        for (const q of lt) ticks.push({ v: q.v, txt: NF(ld).format(q.v) });
      } else if (ym === 'pct') {
        const p0 = (lo / base - 1) * 100, p1 = (hi / base - 1) * 100;
        const ps = niceStep(p1 - p0, Math.max(2, priceH / 48)), dp = Math.min(3, decFor(ps));
        for (let i = Math.ceil(p0 / ps); i * ps <= p1 + 1e-9; i++) { const q = i * ps; ticks.push({ v: base * (1 + q / 100), txt: pctTxt(q / 100, dp), zero: i === 0 }); }
      } else {
        for (let i = Math.ceil(lo / step); i * step <= hi + 1e-12; i++) ticks.push({ v: i * step, txt: NF(dec).format(i * step) });
      }
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.fillStyle = C.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      let lblW = 0;
      const A = this._autoR;
      for (const tk of ticks) {
        const y = Math.round(yOf(tk.v)) + 0.5;
        if (y > top + priceH + 2 || y < 2) continue;
        if (PREF.grid || tk.zero) { ctx.save(); if (tk.zero) ctx.strokeStyle = 'rgba(234,182,84,0.28)'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore(); }
        if (A && y > A.y - 6 && y < A.y + A.h + 6) continue;          // "Oto" düğmesinin altında kalmasın
        lblW = Math.max(lblW, ctx.measureText(tk.txt).width);
        ctx.fillText(tk.txt, lx, y);
      }
      if (LOG) { ctx.save(); ctx.font = FONT_S; ctx.fillStyle = C.axis; ctx.globalAlpha = 0.7; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('log', W - 4, top + priceH); ctx.restore(); }
      // basılı tutunca hangi eksen yönetiliyor: hafif altın renkli zemin
      if (this._holdFx === 'yaxis') { ctx.fillStyle = 'rgba(234,182,84,0.14)'; ctx.fillRect(pw, 0, aw, mainH); }
      else if (this._holdFx === 'xaxis') { ctx.fillStyle = 'rgba(234,182,84,0.14)'; ctx.fillRect(0, ph, pw, th); }
      else if (this._holdFx === 'pan') { ctx.strokeStyle = 'rgba(234,182,84,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, pw - 2, mainH - 2); ctx.lineWidth = 1; }
      // zaman ekseni: gün değişince tarih yazılır; dikey ızgara bütün pencerelerden geçer
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const every = Math.max(1, Math.ceil(92 / sp));
      const tz = this.o.utc ? 'UTC' : undefined;
      const dLabel = t => AD.fixDate(new Date(t).toLocaleDateString(LOC(), { day: 'numeric', month: 'short', timeZone: tz }));
      const tLabel = t => (iv >= DAY ? dLabel(t) : new Date(t).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: tz }));
      const dayKey = t => (tz ? Math.floor(t / DAY) : new Date(t).toDateString());
      let prevDay = null;
      for (let i = start; i <= end; i++) {
        if ((i % every) !== 0) continue;
        const x = xOf(i); if (x < 24 || x > pw - 24) continue;
        const t = this.data[i].t, dk = dayKey(t);
        if (PREF.grid) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, top); ctx.lineTo(Math.round(x) + 0.5, ph); ctx.stroke(); }
        const newDay = iv < DAY && prevDay !== null && dk !== prevDay;
        ctx.fillStyle = newDay ? C.text : C.axis;
        ctx.fillText(newDay ? dLabel(t) : tLabel(t), x, H - 6);
        prevDay = dk;
      }
      // dikey ayırıcılar
      for (const vl of this.ov.vlines) {
        if (vl.index < start || vl.index > end + 1) continue;
        const x = Math.round(xOf(vl.index) - sp / 2) + 0.5;
        ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = vl.color || C.gold; ctx.globalAlpha = 0.7;
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, mainH); ctx.stroke(); ctx.restore();
        if (vl.label) { ctx.fillStyle = vl.color || C.gold; ctx.textAlign = 'left'; ctx.fillText(vl.label, x + 5, vb - volH - 8); }
      }
      const bw = Math.max(1, sp * 0.68);
      const path = (arr, yf, sh) => {
        ctx.beginPath(); let on = false;
        for (let i = start - 1; i <= end + 1; i++) {
          const v = arr[i - sh]; if (!fin(v)) { on = false; continue; }
          const x = xOf(i), y = yf(v);
          if (!on) { ctx.moveTo(x, y); on = true; } else ctx.lineTo(x, y);
        }
      };
      const line = (arr, color, width, dash, yf, sh) => {
        if (!arr) return;
        ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width || 1.4; ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash);
        path(arr, yf || yOf, sh || 0); ctx.stroke(); ctx.restore();
      };
      const histColor = (pal, v, prev, base) => {
        if (pal === 'macd') return v >= 0 ? (prev != null && v < prev ? 'rgba(64,222,154,0.45)' : 'rgba(64,222,154,0.85)') : (prev != null && v > prev ? 'rgba(255,111,111,0.45)' : 'rgba(255,111,111,0.85)');
        if (pal === 'ao') return prev != null && v < prev ? 'rgba(255,111,111,0.8)' : 'rgba(64,222,154,0.8)';
        if (pal === 'rvol') return v >= 2 ? 'rgba(234,182,84,0.9)' : v >= 1 ? 'rgba(64,222,154,0.75)' : 'rgba(173,154,122,0.45)';
        return base;
      };
      // seanslar: zaman → x (mumun açılış anı, mum diliminin sol kenarı); mumların olmadığı geleceğe çizilmez
      if (sess) {
        const sx = t => xOf(this._tToIdx(Math.max(sess.t0, Math.min(t, sess.t1)))) - sp / 2;
        ctx.save();
        if (sess.bg) {
          ctx.beginPath(); ctx.rect(0, 0, pw, mainH); ctx.clip(); ctx.globalAlpha = 0.09;
          for (const x of sess.list) {
            const r = sess.rows.find(q => q.id === x.id); if (!r) continue;
            const a = sx(x.so), b = sx(x.eo); if (b < 0 || a > pw || b - a < 0.5) continue;
            ctx.fillStyle = r.c; ctx.fillRect(a, 0, b - a, mainH);
          }
        } else {
          const y0 = L.sess.y0 + 1;
          ctx.beginPath(); ctx.rect(0, y0 - 1, pw, SH); ctx.clip();
          sess.rows.forEach((r, j) => {
            const y = y0 + j * (RH + 1);
            ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fillRect(0, y, pw, RH);
            ctx.globalAlpha = 0.92; ctx.fillStyle = r.c;
            for (const x of sess.list) {
              if (x.id !== r.id) continue;
              const a = sx(x.so), b = sx(x.eo); if (b < 0 || a > pw || b - a < 0.5) continue;
              ctx.fillRect(Math.round(a), y, Math.max(1, Math.round(b) - Math.round(a)), RH);
            }
          });
        }
        ctx.restore();
      }
      // hacim (+ ortalaması)
      if (volSt && volH) {
        const out = volSt.out, va = out.v || [], ma = out.ma || [];
        const stV = plotStyle(volSt.s, volSt.m.plots[0]), stM = plotStyle(volSt.s, volSt.m.plots[1]);
        let vmax = 0;
        for (let i = start; i <= end; i++) { if (va[i] > vmax) vmax = va[i]; if (stM.on && fin(ma[i]) && ma[i] > vmax) vmax = ma[i]; }
        if (vmax > 0) {
          const y0 = vb - volH, vy = v => vb - v / vmax * (volH - 2);
          L.volArea.h = i => (va[i] || 0) / vmax * (volH - 2);       // dokunulan hacim çubuğu (ayarlarını açmak için)
          ctx.save(); ctx.beginPath(); ctx.rect(0, y0, pw, volH); ctx.clip();
          if (stV.on) for (let i = start; i <= end; i++) {
            const k = this.data[i], h = Math.max(1, (va[i] || 0) / vmax * (volH - 2));
            ctx.fillStyle = k.c >= k.o ? C.volUp : C.volDown;
            ctx.fillRect(Math.round(xOf(i) - bw / 2), vb - h, Math.max(1, Math.round(bw)), h);
          }
          if (stM.on && volSt.q.showMa) line(ma, stM.c, stM.w, null, vy, 0);
          ctx.restore();
        }
      }
      // fiyat penceresine kırp
      ctx.save(); ctx.beginPath(); ctx.rect(0, top - 1, pw, priceH + 2); ctx.clip();
      // dolgular (bantlar, bulut) mumların arkasında
      for (const a of priceSt) for (const f of a.m.fills) {
        const pa = a.m.plots.find(p => p.k === f.a), pb = a.m.plots.find(p => p.k === f.b);
        if (!pa || !pb || !plotStyle(a.s, pa).on || !plotStyle(a.s, pb).on) continue;
        const A = a.out[f.a], B = a.out[f.b]; if (!A || !B) continue;
        const sh = shiftOf(pa, a.q);
        if (f.up) {                                                 // bulut: hangisi üstteyse o renk
          for (let i = start - 1; i < end + 1; i++) {
            const j = i - sh, a0 = A[j], b0 = B[j], a1 = A[j + 1], b1 = B[j + 1];
            if (!fin(a0) || !fin(b0) || !fin(a1) || !fin(b1)) continue;
            ctx.fillStyle = a0 >= b0 ? f.up : f.dn;
            ctx.beginPath(); ctx.moveTo(xOf(i), yOf(a0)); ctx.lineTo(xOf(i + 1), yOf(a1)); ctx.lineTo(xOf(i + 1), yOf(b1)); ctx.lineTo(xOf(i), yOf(b0)); ctx.closePath(); ctx.fill();
          }
        } else {
          ctx.beginPath(); let first = -1, last = -1;
          for (let i = start - 1; i <= end + 1; i++) { const v = A[i - sh]; if (!fin(v)) continue; if (first < 0) { first = i; ctx.moveTo(xOf(i), yOf(v)); } else ctx.lineTo(xOf(i), yOf(v)); last = i; }
          if (first >= 0) {
            for (let i = last; i >= first; i--) { const v = B[i - sh]; if (fin(v)) ctx.lineTo(xOf(i), yOf(v)); }
            ctx.closePath(); ctx.fillStyle = f.c; ctx.fill();
          }
        }
      }
      // hacim profili (görünen aralık): sağ kenardan sola yatay çubuklar
      for (const a of priceSt) {
        if (a.m.kind !== 'vp') continue;
        const rows = a.q.rows, bins = new Array(rows).fill(0).map(() => ({ u: 0, d: 0 }));
        let plo = Infinity, phi = -Infinity;
        for (let i = start; i <= end; i++) { const k = this.data[i]; if (k.l < plo) plo = k.l; if (k.h > phi) phi = k.h; }
        const rg = phi - plo; if (!(rg > 0)) continue;
        const bh = rg / rows;
        for (let i = start; i <= end; i++) {
          const k = this.data[i], v = k.v || 0, upc = k.c >= k.o;
          if (k.h <= k.l) { const b = clampN(Math.floor((k.c - plo) / bh), 0, rows - 1); bins[b][upc ? 'u' : 'd'] += v; continue; }
          const b0 = clampN(Math.floor((k.l - plo) / bh), 0, rows - 1), b1 = clampN(Math.floor((k.h - plo) / bh), 0, rows - 1);
          for (let b = b0; b <= b1; b++) {
            const lo2 = Math.max(k.l, plo + b * bh), hi2 = Math.min(k.h, plo + (b + 1) * bh);
            if (hi2 > lo2) bins[b][upc ? 'u' : 'd'] += v * (hi2 - lo2) / (k.h - k.l);
          }
        }
        const tot = bins.reduce((s, b) => s + b.u + b.d, 0); if (!tot) continue;
        let poc = 0; bins.forEach((b, i) => { if (b.u + b.d > bins[poc].u + bins[poc].d) poc = i; });
        // değer alanı: POC'tan iki yana, toplam hacmin va%'si dolana kadar
        let inVA = new Set([poc]), acc = bins[poc].u + bins[poc].d, lo2 = poc, hi2 = poc;
        while (acc < tot * a.q.va / 100 && (lo2 > 0 || hi2 < rows - 1)) {
          const dn = lo2 > 0 ? bins[lo2 - 1].u + bins[lo2 - 1].d : -1, up = hi2 < rows - 1 ? bins[hi2 + 1].u + bins[hi2 + 1].d : -1;
          if (up >= dn) { hi2++; inVA.add(hi2); acc += up; } else { lo2--; inVA.add(lo2); acc += dn; }
        }
        const vmax = Math.max.apply(null, bins.map(b => b.u + b.d)), maxW = pw * 0.28;
        const sU = plotStyle(a.s, a.m.plots[0]), sD = plotStyle(a.s, a.m.plots[1]), sP = plotStyle(a.s, a.m.plots[2]);
        const out = [];
        bins.forEach((b, i) => {
          const y1 = yOf(plo + i * bh), y0 = yOf(plo + (i + 1) * bh), h = Math.max(1, y1 - y0 - 1);
          const wU = b.u / vmax * maxW, wD = b.d / vmax * maxW;
          ctx.globalAlpha = inVA.has(i) ? 1 : 0.45;
          if (sU.on) { ctx.fillStyle = sU.c; ctx.fillRect(pw - wU - wD, y0, wU, h); }
          if (sD.on) { ctx.fillStyle = sD.c; ctx.fillRect(pw - wD, y0, wD, h); }
          ctx.globalAlpha = 1;
          out.push({ y0, y1: y0 + h, w: wU + wD });
        });
        if (sP.on) { const y = Math.round(yOf(plo + (poc + 0.5) * bh)) + 0.5; ctx.save(); ctx.strokeStyle = sP.c; ctx.lineWidth = sP.w; ctx.beginPath(); ctx.moveTo(Math.max(0, xOf(start)), y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore(); }
        L.vp = { id: a.s.id, x0: pw - maxW, bins: out };
      }
      // fiyat serisi
      if (lineT) {
        const trace = () => { ctx.beginPath(); for (let i = start; i <= end; i++) { const x = xOf(i), y = yOf(this.data[i].c); if (i === start) ctx.moveTo(x, y); else ctx.lineTo(x, y); } };
        if (this.type === 'area') {
          trace(); ctx.lineTo(xOf(end), top + priceH + 2); ctx.lineTo(xOf(start), top + priceH + 2); ctx.closePath();
          const g = ctx.createLinearGradient(0, top, 0, top + priceH);
          g.addColorStop(0, 'rgba(234,182,84,0.34)'); g.addColorStop(1, 'rgba(234,182,84,0.02)');
          ctx.fillStyle = g; ctx.fill();
        }
        trace(); ctx.strokeStyle = C.line; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.stroke();
      } else {
        const bars = this.type === 'bars', tick = Math.max(2, Math.round(bw / 2));
        for (let i = start; i <= end; i++) {
          const k = this.data[i];
          const o = hk ? hk.o[i] : k.o, c = hk ? hk.c[i] : k.c, h = hk ? hk.h[i] : k.h, l = hk ? hk.l[i] : k.l;
          const x = Math.round(xOf(i)), col = c >= o ? C.up : C.down;
          ctx.strokeStyle = col; ctx.fillStyle = col;
          if (bars) {
            const yo = Math.round(yOf(o)) + 0.5, yc = Math.round(yOf(c)) + 0.5;
            ctx.lineWidth = sp > 7 ? 1.6 : 1;
            ctx.beginPath(); ctx.moveTo(x + 0.5, yOf(h)); ctx.lineTo(x + 0.5, yOf(l));
            ctx.moveTo(x + 0.5 - tick, yo); ctx.lineTo(x + 0.5, yo); ctx.moveTo(x + 0.5, yc); ctx.lineTo(x + 0.5 + tick, yc); ctx.stroke();
          } else {
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(x + 0.5, yOf(h)); ctx.lineTo(x + 0.5, yOf(l)); ctx.stroke();
            const y1 = yOf(Math.max(o, c)), y2 = yOf(Math.min(o, c));
            ctx.fillRect(Math.round(x - bw / 2 + 0.5), Math.round(y1), Math.max(1, Math.round(bw)), Math.max(1, Math.round(y2 - y1)));
          }
        }
      }
      // fiyat üstü göstergeler: çizgiler, noktalar, pivotlar, ZigZag
      for (const a of priceSt) {
        const m = a.m;
        if (m.kind === 'vp' || m.kind === 'sess') continue;
        if (m.kind === 'piv') {
          const st = plotStyle(a.s, m.plots[0]); if (!st.on) continue;
          ctx.save(); ctx.font = FONT_S; ctx.textBaseline = 'bottom'; ctx.textAlign = 'left';
          for (const g of a.out.segs || []) {
            if (g.i1 < start - 1 || g.i0 > end + 1) continue;
            const x0 = Math.max(0, xOf(g.i0) - sp / 2), x1 = Math.min(pw, xOf(g.i1) + sp / 2);
            [['P', st.c], ['R1', '#ff8f8f'], ['R2', '#ff8f8f'], ['R3', '#ff8f8f'], ['S1', '#7fe3b5'], ['S2', '#7fe3b5'], ['S3', '#7fe3b5']].forEach(([k, col]) => {
              const v = g[k]; if (!(v >= lo && v <= hi)) return;
              const y = Math.round(yOf(v)) + 0.5;
              ctx.strokeStyle = col; ctx.lineWidth = st.w; ctx.globalAlpha = k === 'P' ? 0.95 : 0.7;
              ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
              if (x1 - x0 > 26) { ctx.fillStyle = col; ctx.fillText(k, x0 + 3, y - 1); }
            });
          }
          ctx.restore();
          continue;
        }
        if (m.kind === 'zz') {
          const st = plotStyle(a.s, m.plots[0]); if (!st.on) continue;
          const pts = (a.out.pts || []).filter((p, i, arr) => (arr[i + 1] ? arr[i + 1][0] >= start - 1 : true) && (i ? arr[i - 1][0] <= end + 1 : true));
          if (pts.length < 2) continue;
          ctx.save(); ctx.strokeStyle = st.c; ctx.lineWidth = st.w; ctx.lineJoin = 'round'; ctx.beginPath();
          pts.forEach((p, i) => { const x = xOf(p[0]), y = yOf(p[1]); if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
          ctx.stroke(); ctx.restore();
          continue;
        }
        for (const pl of m.plots) {
          const st = plotStyle(a.s, pl); if (!st.on) continue;
          const arr = a.out[pl.k]; if (!arr) continue;
          const sh = shiftOf(pl, a.q);
          if (pl.t === 'dots') {
            ctx.fillStyle = st.c; const r = Math.max(1.4, Math.min(3, sp * 0.22));
            for (let i = start; i <= end; i++) { const v = arr[i - sh]; if (!fin(v)) continue; ctx.beginPath(); ctx.arc(xOf(i), yOf(v), r, 0, Math.PI * 2); ctx.fill(); }
          } else line(arr, st.c, st.w, pl.dash, yOf, sh);
        }
      }
      // çizimler: seçili olanın tutma noktaları ve eksende fiyatları (dikey çizgide zamanı); yapılmakta olanın önizlemesi
      const drawTags = [], timeTags = [];
      const P = (pt, tm) => ({ x: xOf(tm ? this._tToIdx(pt[0]) : pt[0]), y: yOf(pt[1]) });
      const dot = (x, y, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); };
      const seg = (x1, y1, x2, y2, col, w, dash) => { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w || 1.6; if (dash) ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); };
      const poly = (Q, col, w, dash, close) => {
        if (Q.length < 2) return;
        ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w || 1.6; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; if (dash) ctx.setLineDash(dash);
        ctx.beginPath(); Q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); if (close) ctx.closePath(); ctx.stroke(); ctx.restore();
      };
      const fillP = (Q, f) => { ctx.fillStyle = f; ctx.beginPath(); Q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill(); };
      const rrect = (x, y, w, h, r) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); };
      const pill = (txt, cx, cy, fg) => {                                // küçük etiket: koyu zemin üstünde yazı
        ctx.font = FONT_S;
        const w = Math.ceil(ctx.measureText(txt).width) + 10, h = FS + 5, x = clampN(cx - w / 2, 2, Math.max(2, pw - w - 2));
        ctx.fillStyle = 'rgba(9,12,20,0.86)'; rrect(x, cy - h / 2, w, h, 5); ctx.fill();
        ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + 5, cy + 0.5);
        ctx.textBaseline = 'alphabetic'; ctx.font = FONT;
      };
      const lab = (txt, x, y, col, al, bl) => { ctx.font = FONT_S; ctx.fillStyle = col; ctx.textAlign = al || 'left'; ctx.textBaseline = bl || 'bottom'; ctx.fillText(txt, x, y); ctx.textBaseline = 'alphabetic'; ctx.font = FONT; };
      const rTxt = r => (r === 0 || r === 1 || r === 2 ? NF(0).format(r) : r === 0.5 ? NF(1).format(r) : NF(3).format(r));
      const tagP = (v, col) => { if (v >= lo && v <= hi) drawTags.push({ y: Math.round(yOf(v)) + 0.5, color: col, txt: axTxt(v) }); };
      // dalga ve desen noktalarının adı: tepedeyse üstte, dipteyse altta
      const ptName = (S, k, txt, col) => {
        const p = S[k], a = S[k - 1], b = S[k + 1];
        const up = (!a || p.y <= a.y) && (!b || p.y <= b.y) ? true : (!a || p.y >= a.y) && (!b || p.y >= b.y) ? false : a ? p.y < a.y : true;
        pill(txt, p.x, up ? p.y - 13 : p.y + 13, col);
      };
      const knobs = [];                                                  // tutma noktaları kırpmadan sonra çizilir (kenarda yarım kalmasın)
      const shape = (d, preview, on, draft) => {
        // görünüş: çizimin kendi ayarı; çizilmekte olanda aracın varsayılanı (kullanıcının son seçtiği)
        const df = draft ? ((this.dstyle || {})[d.type] || {}) : {};
        const sc = d.c || df.c, sop = d.op != null ? d.op : df.op != null ? df.op : 1, sw = d.w || df.w || 0, sls = d.ls || df.ls || '';
        const ty = d.type, S = d.pts.map(q => P(q, d.tm)), need = NEED(ty), col = sc || dcol(ty), wv = on ? 0.9 : 0;
        const W = base => (sw || base) + wv;                               // ana çizgilerin kalınlığı
        const DS = sls === 'd' ? [7, 5] : sls === 'p' ? [1.2, 4] : null;   // ana çizgilerin türü
        const lw = W(1.6);
        if (!S.length) return;
        ctx.save(); ctx.globalAlpha = (preview ? 0.6 : 1) * sop; if (sls === 'p') ctx.lineCap = 'round';
        const L1 = (x1, y1, x2, y2, c, w) => { ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = w; if (DS) ctx.setLineDash(DS); if (sls === 'p') ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); };
        const PL = (Q, c, w, close) => {
          if (Q.length < 2) return;
          ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; if (DS) ctx.setLineDash(DS);
          ctx.beginPath(); Q.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); if (close) ctx.closePath(); ctx.stroke(); ctx.restore();
        };
        const box = (x, y, w, h, c, lw2) => { ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = lw2; if (DS) ctx.setLineDash(DS); ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h)); ctx.restore(); };
        const a = S[0], b = S[1] || S[0];
        if (need > 2 && S.length < need) {                                 // yarım çizim: konan noktalar kesik çizgiyle birleşir
          poly(S, col, 1.4, [5, 4]); S.forEach(p => dot(p.x, p.y, col)); ctx.restore(); return;
        }
        switch (ty) {
          case 'h': {
            const v = d.pts[0][1];
            if (v >= lo && v <= hi) { const y = Math.round(a.y) + 0.5; L1(0, y, pw, y, col, W(1.3)); drawTags.push({ y, color: col, txt: axTxt(v) }); if (on && !d.lk) knobs.push({ x: pw / 2, y, c: col }); }
            break;
          }
          case 'hray': {
            const v = d.pts[0][1];
            if (v >= lo && v <= hi) { const y = Math.round(a.y) + 0.5; L1(Math.max(0, a.x), y, pw, y, col, W(1.3)); if (!on) dot(a.x, y, col); drawTags.push({ y, color: col, txt: axTxt(v) }); }
            break;
          }
          case 'v': {
            const x = Math.round(a.x) + 0.5; L1(x, top, x, top + priceH, col, W(1.3));
            if (on) { if (!d.lk) knobs.push({ x, y: top + priceH * 0.5, c: col }); timeTags.push({ x, t: d.pts[0][0], c: col }); }
            break;
          }
          case 'cross': {
            const x = Math.round(a.x) + 0.5, y = Math.round(a.y) + 0.5;
            L1(x, top, x, top + priceH, col, W(1.2)); L1(0, y, pw, y, col, W(1.2));
            if (on) timeTags.push({ x, t: d.pts[0][0], c: col });
            break;
          }
          case 't': L1(a.x, a.y, b.x, b.y, col, lw); if (!on) { dot(a.x, a.y, col); dot(b.x, b.y, col); } break;
          case 'ray': { const e = rayEnd(a, b, pw, ph); L1(a.x, a.y, e.x, e.y, col, lw); if (!on) { dot(a.x, a.y, col); dot(b.x, b.y, col); } break; }
          case 'ext': { const e1 = rayEnd(a, b, pw, ph), e0 = rayEnd(b, a, pw, ph); L1(e0.x, e0.y, e1.x, e1.y, col, lw); if (!on) { dot(a.x, a.y, col); dot(b.x, b.y, col); } break; }
          case 'arrow': {
            const ang = Math.atan2(b.y - a.y, b.x - a.x), aw2 = W(2.2), hl = 11 + aw2 * 1.5;
            L1(a.x, a.y, b.x - Math.cos(ang) * hl * 0.7, b.y - Math.sin(ang) * hl * 0.7, col, aw2);
            ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x - hl * Math.cos(ang - 0.42), b.y - hl * Math.sin(ang - 0.42));
            ctx.lineTo(b.x - hl * Math.cos(ang + 0.42), b.y - hl * Math.sin(ang + 0.42));
            ctx.closePath(); ctx.fill();
            if (!on) dot(a.x, a.y, col);
            break;
          }
          case 'chan': {
            const o = chanOff(S), a2 = { x: a.x, y: a.y + o }, b2 = { x: b.x, y: b.y + o };
            fillP([a, b, b2, a2], hexA(col, on ? 0.16 : 0.1));
            L1(a.x, a.y, b.x, b.y, col, lw); L1(a2.x, a2.y, b2.x, b2.y, col, lw);
            seg(a.x, a.y + o / 2, b.x, b.y + o / 2, hexA(col, 0.7), 1, [5, 4]);
            break;
          }
          case 'fib': {
            if (!I) break;
            const x0 = Math.max(0, Math.min(a.x, b.x)), lv = I.fibLevels(d.pts[0][1], d.pts[1][1]);
            const y382 = yOf(lv[2].p), y618 = yOf(lv[4].p);
            ctx.fillStyle = hexA(col, 0.08); ctx.fillRect(x0, Math.min(y382, y618), pw - x0, Math.abs(y618 - y382));
            seg(a.x, a.y, b.x, b.y, hexA(col, on ? 0.85 : 0.55), on ? 1.4 : 1, [4, 4]);
            for (const L2 of lv) {
              const y = Math.round(yOf(L2.p)) + 0.5, strong = L2.r === 0 || L2.r === 1 || L2.r === 0.5 || L2.r === 0.618;
              L1(x0, y, pw, y, strong ? col : hexA(col, 0.6), (sw || (strong ? 1.3 : 1)) + wv * 0.6);
              lab(rTxt(L2.r) + '  ' + NF(pd).format(L2.p), x0 + 4, y - 2, col);
            }
            break;
          }
          case 'fibx': {
            const x0 = Math.max(0, S[2].x), dP = d.pts[1][1] - d.pts[0][1];
            poly(S, hexA(col, 0.6), 1, [4, 4]);
            const y1 = yOf(d.pts[2][1] + dP), y16 = yOf(d.pts[2][1] + dP * 1.618);
            ctx.fillStyle = hexA(col, 0.08); ctx.fillRect(x0, Math.min(y1, y16), pw - x0, Math.abs(y16 - y1));
            for (const r of FIBX) {
              const v = d.pts[2][1] + dP * r, y = Math.round(yOf(v)) + 0.5, strong = r === 0 || r === 1 || r === 1.618;
              L1(x0, y, pw, y, strong ? col : hexA(col, 0.6), (sw || (strong ? 1.3 : 1)) + wv * 0.6);
              lab(rTxt(r) + '  ' + NF(pd).format(v), x0 + 4, y - 2, col);
            }
            break;
          }
          case 'fibt': {
            const u = b.x - a.x; seg(a.x, a.y, b.x, b.y, hexA(col, 0.55), 1, [4, 4]);
            if (Math.abs(u) >= 1) for (const k of FIBT) {
              const x = Math.round(a.x + u * k) + 0.5; if (x < -2 || x > pw + 2) continue;
              L1(x, top, x, top + priceH, k ? hexA(col, 0.7) : col, (sw || (k ? 1 : 1.3)) + wv * 0.6);
              lab(String(k), x + 3, top + 2, col, 'left', 'top');
            }
            break;
          }
          case 'gfan': {
            for (const r of fanRays(S, pw, ph)) {
              const one = r.r === '1x1';
              L1(a.x, a.y, r.e.x, r.e.y, one ? col : hexA(col, 0.6), (sw || (one ? 1.5 : 1)) + wv * 0.6);
              const ly = clampN(r.e.y, top + 12, top + priceH - 4), lx = Math.abs(r.e.y - a.y) < 0.5 ? r.e.x : a.x + (ly - a.y) * (r.e.x - a.x) / (r.e.y - a.y);
              lab(r.r, clampN(lx + (r.e.x >= a.x ? -4 : 4), 4, pw - 4), ly, col, r.e.x >= a.x ? 'right' : 'left', 'bottom');
            }
            if (!on) { dot(a.x, a.y, col); dot(b.x, b.y, col); }
            break;
          }
          case 'gbox': {
            const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
            ctx.fillStyle = hexA(col, on ? 0.12 : 0.08); ctx.fillRect(x0, y0, w, h);
            for (const r of GBOX) {
              if (r === 0 || r === 1) continue;
              const x = Math.round(a.x + (b.x - a.x) * r) + 0.5, y = Math.round(a.y + (b.y - a.y) * r) + 0.5;
              seg(x, y0, x, y0 + h, hexA(col, 0.45), 1, [3, 3]); seg(x0, y, x0 + w, y, hexA(col, 0.45), 1, [3, 3]);
              if (w > 150) lab(rTxt(r), x, y0 - 2, col, 'center', 'bottom');
            }
            seg(a.x, a.y, b.x, b.y, hexA(col, 0.75), 1); seg(a.x, b.y, b.x, a.y, hexA(col, 0.75), 1);
            box(x0, y0, w, h, col, W(1.3));
            break;
          }
          case 'ew5': case 'ew3': {
            PL(S, col, lw);
            const names = ty === 'ew5' ? ['1', '2', '3', '4', '5'] : ['A', 'B', 'C'];
            for (let k = 1; k < S.length; k++) ptName(S, k, '(' + names[k - 1] + ')', col);
            if (!on) S.forEach(p => dot(p.x, p.y, col));
            break;
          }
          case 'xabcd': {
            fillP([S[0], S[1], S[2]], hexA(col, 0.14)); fillP([S[2], S[3], S[4]], hexA(col, 0.14));
            PL(S, col, lw);
            const pr = d.pts.map(q => q[1]), ad = (i, j) => Math.abs(pr[j] - pr[i]);
            const rat = (i, j, v, w2) => { const p = S[i], q = S[j]; seg(p.x, p.y, q.x, q.y, hexA(col, 0.7), 1, [4, 4]); if (w2 > 0) pill(NF(3).format(v / w2), (p.x + q.x) / 2, (p.y + q.y) / 2, col); };
            rat(0, 2, ad(1, 2), ad(0, 1)); rat(1, 3, ad(2, 3), ad(1, 2)); rat(2, 4, ad(3, 4), ad(2, 3)); rat(0, 4, ad(1, 4), ad(0, 1));
            ['X', 'A', 'B', 'C', 'D'].forEach((nm, k) => ptName(S, k, nm, col));
            break;
          }
          case 'rect': {
            const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
            ctx.fillStyle = hexA(col, on ? 0.18 : 0.12); ctx.fillRect(x, y, w, h);
            box(x, y, w, h, col, W(1.3));
            break;
          }
          case 'ell': {
            const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, rx = Math.max(0.5, Math.abs(b.x - a.x) / 2), ry = Math.max(0.5, Math.abs(b.y - a.y) / 2);
            ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
            ctx.fillStyle = hexA(col, on ? 0.16 : 0.1); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = W(1.4); if (DS) ctx.setLineDash(DS); ctx.stroke(); ctx.setLineDash([]);
            break;
          }
          case 'tri': fillP(S, hexA(col, on ? 0.16 : 0.1)); PL(S, col, lw, true); break;
          case 'brush': PL(S, col, W(2.2)); break;
          case 'txt': {
            const q = this._txtBox(d, a);
            ctx.fillStyle = 'rgba(9,12,20,0.86)'; ctx.strokeStyle = on ? (sc || C.gold) : hexA(sc || '#eab654', 0.42); ctx.lineWidth = on ? 1.6 : 1;
            rrect(q.x + 0.5, q.y + 0.5, q.w, q.h, 8);
            ctx.fill(); ctx.stroke();
            ctx.fillStyle = sc || TXT_C; ctx.font = q.font; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            if (!d.s) ctx.globalAlpha *= 0.6;
            q.lines.forEach((ln, j) => ctx.fillText(ln, q.x + q.padX, q.y + q.padY + q.lh * (j + 0.5)));
            ctx.font = FONT; ctx.textBaseline = 'alphabetic';
            break;
          }
          case 'mup': case 'mdn': {
            const s = ty === 'mup' ? 1 : -1, x = a.x, y = a.y;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 9, y + s * 11); ctx.lineTo(x + 3.5, y + s * 11); ctx.lineTo(x + 3.5, y + s * 25);
            ctx.lineTo(x - 3.5, y + s * 25); ctx.lineTo(x - 3.5, y + s * 11); ctx.lineTo(x - 9, y + s * 11); ctx.closePath();
            ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = on ? '#ffffff' : 'rgba(9,12,20,0.75)'; ctx.lineWidth = on ? 1.6 : 1; ctx.stroke();
            break;
          }
          case 'prng': case 'drng': case 'meas': {
            const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
            const p0 = d.pts[0][1], p1 = d.pts[1][1], dP = p1 - p0, c2 = !sc && ty !== 'drng' && dP < 0 ? C.down : col;
            const bars = Math.round(this._tToIdx(d.pts[1][0]) - this._tToIdx(d.pts[0][0]));
            ctx.fillStyle = hexA(c2, on ? 0.18 : 0.12); ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
            const head = (x, y, ang) => { ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 8 * Math.cos(ang - 0.45), y - 8 * Math.sin(ang - 0.45)); ctx.lineTo(x - 8 * Math.cos(ang + 0.45), y - 8 * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill(); };
            if (ty !== 'drng') { const mx = (x0 + x1) / 2; L1(mx, a.y, mx, b.y, c2, W(1.3)); if (Math.abs(b.y - a.y) > 10) head(mx, b.y, b.y > a.y ? Math.PI / 2 : -Math.PI / 2); }
            if (ty !== 'prng') { const my = (y0 + y1) / 2; L1(a.x, my, b.x, my, c2, W(1.3)); if (Math.abs(b.x - a.x) > 10) head(b.x, my, b.x > a.x ? 0 : Math.PI); }
            const dTxt = (dP >= 0 ? '+' : '−') + NF(pd).format(Math.abs(dP)) + ' (' + PCT(p0 ? dP / p0 : 0, 2) + ')';
            const bTxt = T('lab.pBars', { n: Math.abs(bars) });
            pill(ty === 'prng' ? dTxt : ty === 'drng' ? bTxt : dTxt + ' · ' + bTxt, (x0 + x1) / 2, y1 + 14 <= top + priceH - 2 ? y1 + 12 : y0 - 12, c2);
            break;
          }
          case 'long': case 'short': {
            const s = ty === 'long' ? 1 : -1, e = d.pts[0][1], tp = d.pts[1][1], sl = d.pts[2][1];
            const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), w = Math.max(1, x1 - x0), ye = a.y, yt = S[1].y, ys = S[2].y;
            ctx.fillStyle = hexA(C.up, on ? 0.24 : 0.17); ctx.fillRect(x0, Math.min(ye, yt), w, Math.abs(yt - ye));
            ctx.fillStyle = hexA(C.down, on ? 0.24 : 0.17); ctx.fillRect(x0, Math.min(ye, ys), w, Math.abs(ys - ye));
            seg(x0, ye, x1, ye, '#c7d0e0', 1.2 + wv);
            // hedef / stop / risk-ödül yazıları yalnızca seçiliyken (ya da konurken): ekran kalabalık olmasın.
            // Risk ya da lot girildiyse: lot, stopta kayıp ve hedefte kazanç ($) da yazar; stop / hedef sürüklendikçe yeniden hesaplanır.
            if (on || preview) {
              const pc = posCalc(s, e, tp, sl, d.z), ok = isFinite(pc.units), cx = (x0 + x1) / 2;
              pill(T('dt.tp') + ' ' + NF(pd).format(tp) + ' (' + PCT(e ? tp / e - 1 : 0, 2) + ')' + (ok ? ' · ' + MONEY(pc.gain, true) : ''), cx, yt + (yt <= ye ? -10 : 10), C.up);
              pill(T('dt.sl') + ' ' + NF(pd).format(sl) + ' (' + PCT(e ? sl / e - 1 : 0, 2) + ')' + (ok ? ' · ' + MONEY(-pc.risk, true) : ''), cx, ys + (ys >= ye ? 10 : -10), C.down);
              pill(T('dt.rr') + ' ' + (isFinite(pc.rr) ? NF(2).format(pc.rr) : '—') + (ok ? ' · ' + T('pos.lot') + ' ' + LOT(pc.lots) : ''), cx, ye, TXT_C);
              // kırmızı alanın ortasında düğme: risk / lot penceresini açar (alana dokunmak da açar)
              if (on && !draft && !preview && Math.abs(ys - ye) >= 40) {
                const bt = ok && d.z && d.z.m !== 'q' ? T('pos.btnRisk', { v: MONEY(pc.risk) }) : ok ? T('pos.btnLot', { v: LOT(pc.lots) }) : T('pos.btnSet');
                ctx.save(); ctx.font = FONT_B;
                const bw = Math.ceil(ctx.measureText(bt).width) + 30, bh = FS + 12, bx = clampN(cx - bw / 2, 2, Math.max(2, pw - bw - 2)), by = (ye + ys) / 2 - bh / 2;
                ctx.fillStyle = 'rgba(28,8,10,0.9)'; ctx.strokeStyle = hexA(C.down, 0.95); ctx.lineWidth = 1.3;
                rrect(bx + 0.5, by + 0.5, bw, bh, bh / 2); ctx.fill(); ctx.stroke();
                ctx.strokeStyle = '#ffd0d0'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
                const ix = bx + 13, iy = by + bh / 2;
                ctx.beginPath(); ctx.moveTo(ix - 4, iy); ctx.lineTo(ix + 4, iy); ctx.moveTo(ix, iy - 4); ctx.lineTo(ix, iy + 4); ctx.stroke();
                ctx.fillStyle = '#ffd6d6'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(bt, bx + 22, iy + 0.5);
                ctx.restore();
              }
            }
            if (on) { tagP(e, '#c7d0e0'); tagP(tp, C.up); tagP(sl, C.down); }
            break;
          }
        }
        // çizimin üstündeki metin (çizimin renginde, koyu kenarlı: mumların üstünde de okunur)
        if (d.s && LBL[ty] && !draft) {
          const q = this._lbl(d, { S });
          if (q && q.lines.length) {
            ctx.save(); ctx.globalAlpha = Math.max(ctx.globalAlpha, preview ? 0.6 : 0.9);
            ctx.translate(q.cx, q.cy); if (q.ang) ctx.rotate(q.ang);
            ctx.font = q.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
            const y0 = -q.h / 2 + q.lh / 2;
            ctx.lineWidth = 3.4; ctx.strokeStyle = 'rgba(8,11,18,0.9)';
            q.lines.forEach((ln, j) => ctx.strokeText(ln, 0, y0 + j * q.lh));
            ctx.fillStyle = col; q.lines.forEach((ln, j) => ctx.fillText(ln, 0, y0 + j * q.lh));
            ctx.restore();
          }
        }
        if (on) {
          for (const h of this._handles(d, { S })) knobs.push({ x: h.x, y: h.y, c: col, m: h.m });
          if (LBL[ty] && !d.s && !draft && !preview) { const q = this._lbl(d, { S }); if (q) knobs.push({ x: q.plus.x, y: q.plus.y, c: col, plus: 1 }); }   // metin ekle
          if (ty !== 'h' && ty !== 'hray' && ty !== 'v' && ty !== 'brush' && ty !== 'long' && ty !== 'short') {
            const seen = [];
            for (const q of d.pts) { const v = q[1]; if (seen.some(w => Math.abs(yOf(w) - yOf(v)) < 1)) continue; seen.push(v); tagP(v, col); }
          }
        }
        ctx.restore();
      };
      if (!this.hideDr) this.drawings.forEach((d, i) => shape(d, false, i === this.sel && !this.dp));
      if (this.dp) shape(this.dp, false, true, true);                      // parmak / fare basılıyken: çizim onu izler
      else if (this.pend && this.pp && this.tool && this.pp.x <= pw) {     // fareyle sıradaki nokta beklenirken önizleme
        const q = this._ptAt(this.pp.x, clampN(this.pp.y, top, top + priceH), true);
        shape({ type: this.tool, pts: this.pend.concat([[q.t, q.p]]), tm: 1 }, true, false, true);
      }
      if (this.pend) for (const pt of this.pend) {
        const q = P(pt, true);
        ctx.save(); ctx.fillStyle = dcol(this.tool); ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(q.x, q.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      ctx.restore();   // fiyat kırpması bitti
      const HR = this.lastTouch ? 6.5 : 5;
      for (const k of knobs) {
        if (k.x < -HR || k.x > pw + HR || k.y < top - HR || k.y > top + priceH + HR) continue;
        if (k.plus) {                                                     // "+" düğmesi: çizimin renginde dolu daire
          const r = this.lastTouch ? 11 : 9;
          ctx.save(); ctx.fillStyle = k.c; ctx.strokeStyle = 'rgba(8,11,18,0.92)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#0b0f18'; ctx.lineWidth = 2.3; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(k.x - r * 0.48, k.y); ctx.lineTo(k.x + r * 0.48, k.y); ctx.moveTo(k.x, k.y - r * 0.48); ctx.lineTo(k.x, k.y + r * 0.48); ctx.stroke();
          ctx.restore(); continue;
        }
        const r = k.m ? HR - 1.2 : HR;
        ctx.save(); ctx.fillStyle = '#0a0e16'; ctx.strokeStyle = k.c; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      // seçili çizimin ekrandaki kutusu: üstündeki "Sil" düğmesi onu izler
      {
        let sb = null;
        const sd = this.sel >= 0 && !this.dp && !this.hideDr ? this.drawings[this.sel] : null, g = sd ? this._geo(sd) : null;
        if (g) sb = this._selBox(sd, g, pw, top, priceH);
        const sk = sb ? [this.sel, sb.x0, sb.y0, sb.x1, sb.y1, pw, top + priceH].map(v => Math.round(v)).join() + (sd.lk ? 'L' : '') + (sd.s ? 'S' : '') + sd.type : '';
        if (sk !== this._sbKey) { this._sbKey = sk; if (this.o.onSel) this.o.onSel(sb ? { i: this.sel, type: sd.type, box: sb, pw, top, bot: top + priceH, lk: !!sd.lk, lbl: LBL[sd.type] ? (sd.s ? 2 : 1) : 0 } : null); }
      }
      // yatay çizgiler (giriş / stop / hedef, alarm, demo işlem): ad solda, fiyat eksende. Sürüklenebilenlerde (drag) tutamak işareti;
      // sürüklenirken yeni yerinde ve kalın çizilir, yazısı yeni fiyata göre (live) hesaplanır.
      const axisTags = [], od = this._ovDrag;
      for (const ln of this.ov.lines) {
        const dragNow = !!(od && ln.id && od.id === ln.id), pr = dragNow ? od.price : ln.price;
        if (pr == null || pr < lo || pr > hi) continue;
        const y = Math.round(yOf(pr)) + 0.5, lc = ln.color || C.gold;
        ctx.save(); ctx.strokeStyle = lc; ctx.lineWidth = dragNow ? 2.2 : ln.w || 1.2;
        if (ln.dash) ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore();
        const label = dragNow && typeof ln.live === 'function' ? ln.live(pr) : ln.label;
        if (label) {
          ctx.font = FONT_B;
          const grip = ln.drag ? 14 : 0, tw = ctx.measureText(label).width + 10 + grip;
          ctx.fillStyle = dragNow ? 'rgba(7,10,17,0.94)' : 'rgba(7,10,17,0.78)'; ctx.fillRect(4, y - 19, tw, 16);
          if (ln.bg) { ctx.strokeStyle = lc; ctx.lineWidth = 1; ctx.strokeRect(4.5, y - 18.5, tw - 1, 15); }
          ctx.fillStyle = lc; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(label, 9, y - 10.5);
          if (grip) { ctx.fillStyle = hexA(lc, 0.85); for (const gy of [-14, -11, -8]) ctx.fillRect(4 + tw - grip + 2, y + gy, 8, 1.5); }   // tutamak: üç kısa çizgi
          ctx.font = FONT; ctx.textBaseline = 'alphabetic';
        }
        axisTags.push({ y, color: lc, txt: axTxt(pr) });
      }
      // işaretler (index: mum sırası ya da t: zaman)
      for (const m of this.ov.markers) {
        const mi = m.index != null ? m.index : m.t != null ? Math.round(this._tToIdx(m.t)) : -1;
        if (mi < start || mi > end || mi < 0 || mi >= n) continue;
        if (m.price != null && (m.price < lo || m.price > hi)) continue;
        const x = xOf(mi), k = this.data[mi];
        ctx.fillStyle = m.color || C.gold;
        ctx.beginPath();
        if (m.type === 'long') { const y = yOf(k.l) + 10; ctx.moveTo(x, y - 6); ctx.lineTo(x - 6, y + 4); ctx.lineTo(x + 6, y + 4); }
        else if (m.type === 'short') { const y = yOf(k.h) - 10; ctx.moveTo(x, y + 6); ctx.lineTo(x - 6, y - 4); ctx.lineTo(x + 6, y - 4); }
        else if (m.type === 'buy' || m.type === 'sell') { const y = yOf(m.price), s = m.type === 'buy' ? 1 : -1; ctx.moveTo(x, y); ctx.lineTo(x - 6, y + s * 10); ctx.lineTo(x + 6, y + s * 10); }
        else { ctx.arc(x, yOf(m.price != null ? m.price : k.c), 4.5, 0, Math.PI * 2); }
        ctx.closePath(); ctx.fill();
        if (m.type === 'exit') { ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 1.5; ctx.stroke(); }
      }
      // son fiyat etiketi (+ mumun kapanmasına kalan süre)
      const lastK = this.data[n - 1];
      {
        const yr = yOf(lastK.c), y = Math.round(yr) + 0.5, inView = yr >= top && yr <= top + priceH;
        if (inView && PREF.lastTag) {
          ctx.save(); ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(245,226,162,0.35)';
          ctx.beginPath(); ctx.moveTo(Math.max(0, Math.min(pw, xOf(n - 1))), y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore();
          let cd = '';
          if (this.o.countdown && PREF.countdown && iv < 7 * DAY) {
            const left = lastK.t + iv - Date.now();
            if (left > 0 && left <= iv) { const s = Math.floor(left / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60); cd = (hh ? hh + ':' + pad2(mm) : pad2(mm)) + ':' + pad2(s % 60); }
          }
          const bh = cd ? tagH + FS + 1 : tagH, by = clampN(y - tagH / 2, 0, H - bh);
          ctx.fillStyle = lastK.c >= lastK.o ? C.up : C.down;
          ctx.fillRect(pw + 1, by, aw - 2, bh);
          ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          const lt = axTxt(lastK.c); lblW = Math.max(lblW, ctx.measureText(lt).width);
          ctx.fillText(lt, lx - 2, by + tagH / 2 + 0.5);
          if (cd) { ctx.font = FONT_S; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillText(cd, lx - 2, by + tagH + FS / 2 - 1); ctx.font = FONT; }
          ctx.textBaseline = 'alphabetic';
        }
      }
      for (const tg of timeTags) {
        if (tg.x < 0 || tg.x > pw) continue;
        const tt = iv >= DAY ? tLabel(tg.t) : AD.fixDate(new Date(tg.t).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz }));
        const tw = ctx.measureText(tt).width + 12, tx = Math.max(2, Math.min(pw - tw - 2, tg.x - tw / 2));
        ctx.fillStyle = tg.c; ctx.fillRect(tx, ph + 2, tw, th - 4);
        ctx.fillStyle = '#0a0a0c'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(tt, tx + 6, ph + th / 2); ctx.textBaseline = 'alphabetic';
      }
      for (const tg of drawTags.concat(axisTags)) {
        ctx.fillStyle = tg.color; ctx.fillRect(pw + 1, tg.y - tagH / 2, aw - 2, tagH);
        ctx.fillStyle = '#0a0a0c'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = FONT_B;
        ctx.fillText(tg.txt, lx - 2, tg.y + 0.5);
        ctx.font = FONT; ctx.textBaseline = 'alphabetic';
      }

      // alt pencereler
      let subW = 0;
      const hv = this.hover >= start && this.hover <= end ? this.hover : -1;
      const at = hv >= 0 ? hv : n - 1;
      panes.forEach((pn, j) => {
        // ayırıcı: tutup yukarı-aşağı sürükleyince pencere büyür / küçülür (en alta çekince katlanır, yalnızca adı kalır)
        const sy = Math.round(pn.y0 - gap / 2) + 0.5, on = this._sepOn === j || this._sepHover === j;
        ctx.strokeStyle = on ? 'rgba(234,182,84,0.75)' : C.sep; ctx.lineWidth = on ? 1.5 : 1;
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(W, sy); ctx.stroke(); ctx.lineWidth = 1;
        if (on || this.coarse || this.lastTouch) {
          ctx.save(); ctx.fillStyle = on ? C.gold : 'rgba(234,182,84,0.42)';
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(pw / 2 - 17, sy - 2, 34, 4, 2); else ctx.rect(pw / 2 - 17, sy - 2, 34, 4); ctx.fill(); ctx.restore();
        }
      });
      for (const pn of panes) {
        const a = pn.a, { y0, y1 } = pn, h = y1 - y0;
        if (pn.mini) { pn.yf = null; pn.inv = null; pn.fmt = v => NF(2).format(v); continue; }   // katlanmış: çizgiler çizilmez, adı görünür
        const lvls = (a.s.lv || a.m.levels || []).filter(fin);
        let mn, mx;
        if (a.m.range) { mn = a.m.range[0]; mx = a.m.range[1]; }
        else {
          mn = Infinity; mx = -Infinity;
          if (!a.s.hide) for (const pl of a.m.plots) {
            if (!plotStyle(a.s, pl).on) continue;
            const arr = a.out[pl.k]; if (!arr) continue;
            for (let i = start; i <= end; i++) { const v = arr[i]; if (!fin(v)) continue; if (v < mn) mn = v; if (v > mx) mx = v; }
            if (pl.t === 'hist') { if (0 < mn) mn = 0; if (0 > mx) mx = 0; }
          }
          for (const v of lvls) { if (v < mn) mn = v; if (v > mx) mx = v; }
          if (!isFinite(mn) || !isFinite(mx)) { mn = 0; mx = 1; }
          if (mx === mn) { mx += 1; mn -= 1; }
          const pad = (mx - mn) * 0.1; mx += pad; mn -= pad;
        }
        const yf = v => y0 + 4 + (mx - v) / (mx - mn) * (h - 8);
        pn.yf = yf; pn.inv = y => mx - (y - y0 - 4) / (h - 8) * (mx - mn); pn.mn = mn; pn.mx = mx;
        ctx.save(); ctx.beginPath(); ctx.rect(0, y0, pw, h); ctx.clip();
        if (a.m.zone && lvls.length >= 2) { ctx.fillStyle = 'rgba(195,139,255,0.06)'; const ya = yf(Math.max(lvls[0], lvls[1])), yb = yf(Math.min(lvls[0], lvls[1])); ctx.fillRect(0, ya, pw, yb - ya); }
        ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(170,190,235,0.24)';
        lvls.forEach(v => { const y = Math.round(yf(v)) + 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); });
        ctx.restore();
        if (!a.s.hide) {
          for (const pl of a.m.plots) {                              // önce histogramlar, sonra çizgiler
            if (pl.t !== 'hist') continue;
            const st = plotStyle(a.s, pl); if (!st.on) continue;
            const arr = a.out[pl.k]; if (!arr) continue;
            const z = yf(clampN(0, mn, mx)), hb = Math.max(1, sp * 0.6);
            for (let i = start; i <= end; i++) {
              const v = arr[i]; if (!fin(v)) continue;
              const y = yf(v);
              ctx.fillStyle = histColor(pl.pal, v, arr[i - 1], st.c);
              ctx.fillRect(Math.round(xOf(i) - hb / 2), Math.min(y, z), Math.max(1, Math.round(hb)), Math.max(1, Math.abs(y - z)));
            }
          }
          for (const pl of a.m.plots) {
            if (pl.t === 'hist') continue;
            const st = plotStyle(a.s, pl); if (!st.on) continue;
            line(a.out[pl.k], st.c, st.w, pl.dash, yf, 0);
          }
        }
        ctx.restore();
        // pencere ekseni
        ctx.fillStyle = C.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = FONT_S;
        const fmtS = v => (a.m.fmt === 'vol' ? compact(v) : NF(decAbs(Math.max(Math.abs(mx), Math.abs(mn)))).format(v));
        const marks = lvls.length ? lvls : [mx - (mx - mn) * 0.1, mn + (mx - mn) * 0.1];
        marks.forEach(v => { const y = yf(v); if (y > y0 + 6 && y < y1 - 6) { const tx = fmtS(v); subW = Math.max(subW, ctx.measureText(tx).width); ctx.fillText(tx, lx, y); } });
        ctx.font = FONT; ctx.textBaseline = 'alphabetic';
        pn.fmt = fmtS;
      }

      // zamanı geri alma: başlangıç seçilirken imlecin sağı (gizlenecek mumlar) karartılır
      if (this.cutPick && hv >= 0) {
        const x = Math.round(xOf(hv) + this.space / 2) + 0.5;
        ctx.save(); ctx.fillStyle = 'rgba(6,9,15,0.62)'; ctx.fillRect(x, top, Math.max(0, pw - x), ph - top);
        ctx.strokeStyle = C.goldHi; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, ph); ctx.stroke(); ctx.restore();
      }
      // artı imleç
      if (hv >= 0) {
        const x = Math.round(xOf(hv)) + 0.5;
        ctx.save(); ctx.strokeStyle = C.cross; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, ph); ctx.stroke(); ctx.restore();
        const hy = this.hy;
        let txt = null;
        if (hy != null && hy > top && hy < top + priceH) txt = axTxt(pOf(hy));
        else if (hy != null) for (const pn of panes) if (hy > pn.y0 && hy < pn.y1 && pn.inv) txt = pn.fmt(pn.inv(hy));
        if (txt != null) {
          const y = Math.round(hy) + 0.5;
          ctx.save(); ctx.strokeStyle = C.cross; ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore();
          ctx.fillStyle = C.tag; ctx.fillRect(pw + 1, y - tagH / 2, aw - 2, tagH);
          ctx.fillStyle = C.goldHi; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(txt, lx - 2, y + 0.5); ctx.textBaseline = 'alphabetic';
        }
        const tt = iv >= DAY ? tLabel(this.data[hv].t)
          : AD.fixDate(new Date(this.data[hv].t).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz }));
        const tw = ctx.measureText(tt).width + 12;
        const tx = Math.max(2, Math.min(pw - tw - 2, x - tw / 2));
        ctx.fillStyle = C.tag; ctx.fillRect(tx, ph + 2, tw, th - 4);
        ctx.fillStyle = C.goldHi; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(tt, tx + 6, ph + th / 2); ctx.textBaseline = 'alphabetic';
      }

      // çoklu grafikte öbür grafiğin imleci: aynı ana kesik çizgi ve alttaki zaman; aynı sembolse fiyata da yatay çizgi
      const LK = this.link;
      if (hv < 0 && LK && n) {
        const li = this._find(LK.t);
        if (li >= start && li <= end) {
          const x = Math.round(xOf(li)) + 0.5;
          ctx.save(); ctx.strokeStyle = C.link; ctx.setLineDash([2, 4]);
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, ph); ctx.stroke();
          const ly = LK.p != null ? Math.round(yOf(LK.p)) + 0.5 : null;
          if (ly != null && ly > top && ly < top + priceH) { ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(pw, ly); ctx.stroke(); }
          ctx.restore();
          const lt = iv >= DAY ? tLabel(this.data[li].t)
            : AD.fixDate(new Date(this.data[li].t).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz }));
          const lw = ctx.measureText(lt).width + 12, lx2 = Math.max(2, Math.min(pw - lw - 2, x - lw / 2));
          ctx.fillStyle = C.tag; ctx.fillRect(lx2, ph + 2, lw, th - 4);
          ctx.fillStyle = C.link; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(lt, lx2 + 6, ph + th / 2); ctx.textBaseline = 'alphabetic';
        }
      }
      // imleç değişti: çoklu grafikteki öbür grafiklere bildir (zaman ve fiyat ölçeğindeyse fiyat)
      if (this.o.onHover) {
        const ht = hv >= 0 ? this.data[hv].t : null, hyy = this.hy;
        const hp = ht != null && hyy != null && hyy > top && hyy < top + priceH ? pOf(hyy) : null;
        if (ht !== this._hT || hp !== this._hP) { this._hT = ht; this._hP = hp; this.o.onHover(ht == null ? null : { t: ht, p: hp }); }
      }

      // çizilen ya da taşınan nokta: yardımcı çizgiler, eksenlerde fiyat ve zaman (parmak noktayı örtse de yeri görünsün)
      const G = this.guide;
      const gyOk = !!(G && G.y != null && G.y >= top - 1 && G.y <= top + priceH + 1);
      if (G && (gyOk || G.y == null)) {
        const y = gyOk ? Math.round(G.y) + 0.5 : null, gx = G.x != null && G.x >= 0 && G.x <= pw ? Math.round(G.x) + 0.5 : null;
        ctx.save(); ctx.strokeStyle = 'rgba(255,227,155,0.7)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
        if (y != null) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); }
        if (gx != null) { ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, ph); ctx.stroke(); }
        ctx.restore();
        if (y != null) {
          ctx.fillStyle = C.gold; ctx.fillRect(pw + 1, y - tagH / 2, aw - 2, tagH);
          ctx.fillStyle = '#1b1206'; ctx.font = FONT_B; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(axTxt(pOf(G.y)), lx - 2, y + 0.5); ctx.font = FONT; ctx.textBaseline = 'alphabetic';
        }
        if (gx != null) {
          const gt = this._idxToT(Math.round(R - ((pw - G.x) / sp - rp - 0.5)));
          const tt = iv >= DAY ? tLabel(gt) : AD.fixDate(new Date(gt).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz }));
          const tw = ctx.measureText(tt).width + 12, tx = Math.max(2, Math.min(pw - tw - 2, gx - tw / 2));
          ctx.fillStyle = C.gold; ctx.fillRect(tx, ph + 2, tw, th - 4);
          ctx.fillStyle = '#1b1206'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(tt, tx + 6, ph + th / 2); ctx.textBaseline = 'alphabetic';
        }
      }

      if (A) {                                                     // "Oto" düğmesi en üstte (son fiyat etiketi örtmesin)
        ctx.save();
        ctx.fillStyle = '#3b2b12'; ctx.strokeStyle = 'rgba(234,182,84,0.9)'; ctx.lineWidth = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(A.x + 0.5, A.y + 0.5, A.w - 1, A.h - 1, 6); else ctx.rect(A.x + 0.5, A.y + 0.5, A.w - 1, A.h - 1);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = C.goldHi; ctx.font = FONT_B; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(T('ch.auto'), A.x + A.w / 2, A.y + A.h / 2 + 0.5);
        ctx.restore(); ctx.font = FONT;
      }
      // açıklama satırları: değerler (HTML katmanı için) ya da tuvale çizim
      const k = this.data[at];
      const fP = v => NF(pd).format(v);
      const items = all.map(a => {
        const vals = [];
        if (a.m.kind === 'sess') {
          if (iv >= DAY) vals.push({ c: C.axis, s: T('ix.sessIntra') });
          else if (sess && sess.id === a.s.id) {
            const open = sess.rows.filter(r => sess.list.some(x => x.id === r.id && x.so <= k.t && k.t < x.eo));
            if (open.length) open.forEach(r => vals.push({ c: r.c, s: T('hx.' + r.id) })); else vals.push({ c: C.axis, s: T('hx.isClosed') });
          }
        }
        if (!a.m.kind) for (const pl of a.m.plots) {
          const st = plotStyle(a.s, pl); if (!st.on) continue;
          const arr = a.out[pl.k]; if (!arr) continue;
          const v = arr[at - shiftOf(pl, a.q)];
          if (pl.k === 'ma' && a.q.showMa === false) continue;
          if (!fin(v) && (a.s.type === 'vwap' || a.s.type === 'st' || a.s.type === 'ichi')) continue;
          const pn = panes.find(q => q.id === a.s.id);
          const s = !fin(v) ? '—' : a.m.fmt === 'vol' ? compact(v) : a.m.pane === 'price' ? fP(v) : pn ? pn.fmt(v) : NF(2).format(v);
          vals.push({ c: pl.pal === 'vol' ? (k.c >= k.o ? C.up : C.down) : pl.t === 'hist' && pl.pal ? histColor(pl.pal, v, arr[at - 1], st.c) : st.c, s });
        }
        return { id: a.s.id, type: a.s.type, pane: a.m.pane, hide: !!a.s.hide, label: I ? I.shortLabel(a.s.type, a.s.p) : a.s.type, vals };
      });
      const when = AD.fixDate(new Date(k.t).toLocaleString(LOC(), iv >= DAY ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz })) + (this.o.utc ? ' UTC' : '');
      const chg = k.o ? k.c / k.o - 1 : 0;
      this.frame = { at, k, chg, when, o: fP(k.o), h: fP(k.h), l: fP(k.l), c: fP(k.c), items, panes: [{ id: 'price', y0: 0, y1: mainH }].concat(panes.map(p => ({ id: p.id, y0: p.y0, y1: p.y1 }))) };
      if (this.o.onFrame) this.o.onFrame(this.frame);
      else if (this.o.legend) this._canvasLegend(this.frame, pw);
      // fiyat ölçeği genişliği bir sonraki kare için: en uzun etiket sığsın
      this._dec = pd; this._hl = [hi, lo]; this._subW = subW; this._lblW = lblW;
      if (this.o.axisW === 'auto' && aw < 130 && Math.ceil(Math.max(subW, lblW) + (FS <= 11 ? 12 : 16)) > aw) this.req();
      // görünüm değişti mi (araç çubuğundaki "son muma git" düğmesi için)
      const scrolled = this.offset > 1.5, manual = !this.autoY;
      // yakınlaştırma düğmelerinin yeri: en alttaki açık pencerenin dibi (katlanmış pencerelerin adını kapatmasın)
      let yb = ph;
      for (let j = panes.length - 1; j >= 0 && panes[j].mini; j--) yb = panes[j].y0 - gap;
      const bot = Math.round(H - yb);
      if (this.o.onView && (scrolled !== this.scrolled || manual !== this.manual || bot !== this._bot)) { this.scrolled = scrolled; this.manual = manual; this._bot = bot; this.o.onView({ scrolled, manual, bot }); }
    }
    /* Fiyat ölçeğinin genişliği: sabit sayı ya da 'auto' (en uzun fiyat etiketi + boşluk; küçük değişimlerde titremez) */
    _axisW(ctx, n) {
      if (this.o.axisW !== 'auto') return this.o.axisW;
      const k = this.data[n - 1];
      if (!k) return this._aw || 56;
      ctx.font = FONT;
      const d = this._dec != null ? this._dec : Math.max(2, decAbs(k.c));
      const ref = this._hl ? Math.max(Math.abs(this._hl[0]), Math.abs(this._hl[1]), Math.abs(k.c)) : Math.abs(k.c) * 1.05;
      let w = PREF.ymode === 'pct' ? Math.max(ctx.measureText(PCT(-0.1234, 2)).width, this._subW || 0, this._lblW || 0)
        : Math.max(ctx.measureText(NF(d).format(ref)).width, ctx.measureText(NF(d).format(-Math.abs(this._hl ? this._hl[1] : 0))).width * (this._hl && this._hl[1] < 0 ? 1 : 0), this._subW || 0, this._lblW || 0);
      let aw = clampN(Math.ceil(w + (FS <= 11 ? 12 : 16)), 40, 130);
      if (this._aw && aw <= this._aw && aw > this._aw - 10) aw = this._aw;
      this._aw = aw;
      return aw;
    }
    /* HTML katmanı olmayan grafikler (ana sayfa) için tuvale açıklama */
    _canvasLegend(f, pw) {
      const ctx = this.ctx;
      const line1 = f.when + '   ' + (AD.fmt ? AD.fmt.pct(f.chg) : (f.chg * 100).toFixed(2) + '%');
      const parts = [T('chart.o') + ' ' + f.o, T('chart.h') + ' ' + f.h, T('chart.l') + ' ' + f.l, T('chart.c') + ' ' + f.c];
      ctx.font = FONT; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      const room = pw - 20;
      let text = [line1 + '   ' + parts.join('  ')];
      if (ctx.measureText(text[0]).width > room) { text = [line1, parts.join('  ')]; if (ctx.measureText(text[1]).width > room) text = [line1, parts.slice(0, 2).join('  '), parts.slice(2).join('  ')]; }
      let maxw = 0; for (const tx of text) maxw = Math.max(maxw, ctx.measureText(tx).width);
      ctx.fillStyle = 'rgba(7,10,17,0.62)'; ctx.fillRect(4, 4, Math.min(pw - 8, maxw + 12), text.length * 16 + 6);
      text.forEach((tx, j) => { ctx.fillStyle = text.length > 1 && j === 0 ? (f.chg >= 0 ? '#7fe3b5' : '#ff9aa3') : C.text; ctx.fillText(tx, 10, 8 + j * 16); });
      ctx.textBaseline = 'alphabetic';
    }
    /* Paylaşmak için koyu zeminli PNG tuvali (altta etiket ve marka) */
    snapshot(label) {
      // görüntüde seçim noktaları ve yardımcı çizgiler olmasın
      const keep = [this.sel, this.guide];
      if (this.sel >= 0 || this.guide) { this.sel = -1; this.guide = null; this.draw(); }
      const w = this.cv.width, h = this.cv.height;
      if (!w || !h) { this.sel = keep[0]; this.guide = keep[1]; return null; }
      const s = w / Math.max(1, this.cv.clientWidth), foot = Math.round(34 * s);
      const c = document.createElement('canvas');
      c.width = w; c.height = h + foot;
      const x = c.getContext('2d');
      x.fillStyle = '#0a0e16'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(this.cv, 0, 0);
      x.fillStyle = 'rgba(170,190,235,0.1)'; x.fillRect(0, h, c.width, 1);
      x.font = '600 ' + Math.round(13 * s) + 'px Montserrat, system-ui, sans-serif'; x.textBaseline = 'middle';
      x.fillStyle = '#c7d0e0'; x.textAlign = 'left'; x.fillText(label || '', Math.round(10 * s), h + foot / 2);
      x.fillStyle = '#eab654'; x.textAlign = 'right'; x.fillText('Altın Düşünce', c.width - Math.round(10 * s), h + foot / 2);
      if (keep[0] >= 0 || keep[1]) { this.sel = keep[0]; this.guide = keep[1]; this.draw(); }
      return c;
    }
    destroy() { if (this.ro) this.ro.disconnect(); this.stopMotion(); ALL.delete(this); }
  }
  AD.Chart = Chart;

  /* Küçük çizgi grafik (SVG) — kartlardaki 24 saatlik görünüm */
  AD.spark = function (vals, opt) {
    opt = opt || {};
    if (!vals || vals.length < 2) return '';
    const w = 120, h = 36;
    let mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    if (mx === mn) { mx += 1; mn -= 1; }
    const pts = vals.map((v, i) => (i / (vals.length - 1) * w).toFixed(1) + ',' + (h - 3 - (v - mn) / (mx - mn) * (h - 6)).toFixed(1));
    const col = opt.color || (vals[vals.length - 1] >= vals[0] ? C.up : C.down);
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<polyline fill="none" stroke="' + col + '" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" points="' + pts.join(' ') + '"/></svg>';
  };

  /* Bakiye eğrisi (SVG, alanlı) */
  AD.equitySvg = function (vals, base) {
    if (!vals || vals.length < 2) return '';
    const w = 600, h = 140;
    let mn = Math.min(base, Math.min.apply(null, vals)), mx = Math.max(base, Math.max.apply(null, vals));
    if (mx === mn) { mx += 1; mn -= 1; }
    const pad = (mx - mn) * 0.1; mn -= pad; mx += pad;
    const y = v => (h - (v - mn) / (mx - mn) * h).toFixed(1);
    const pts = vals.map((v, i) => (i / (vals.length - 1) * w).toFixed(1) + ',' + y(v));
    const col = vals[vals.length - 1] >= base ? C.up : C.down;
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" style="width:100%;height:140px" aria-label="' + AD.esc(T('lab.eqTitle')) + '">' +
      '<line x1="0" x2="' + w + '" y1="' + y(base) + '" y2="' + y(base) + '" stroke="rgba(245,226,162,0.35)" stroke-dasharray="5 5" vector-effect="non-scaling-stroke"/>' +
      '<polygon fill="' + col + '" opacity="0.12" points="0,' + h + ' ' + pts.join(' ') + ' ' + w + ',' + h + '"/>' +
      '<polyline fill="none" stroke="' + col + '" stroke-width="2" vector-effect="non-scaling-stroke" points="' + pts.join(' ') + '"/></svg>';
  };
})();
