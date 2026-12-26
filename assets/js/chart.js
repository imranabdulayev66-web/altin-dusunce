/* Altın Düşünce — bağımlılıksız grafik motoru (canvas)
   Akıcı kaydırma (bırakınca süzülür), imleç ya da parmak merkezli yakınlaştırma (tekerlek, iki parmak, düğmeler),
   fiyat ekseninden dikey, zaman ekseninden yatay ölçekleme, çift dokunuşla sıfırlama, dokunarak gezilen artı imleç,
   grafik türleri (mum, Heikin Ashi, çubuk, çizgi, alan), gösterge kataloğundaki her gösterge (aynı göstergeden birden çok),
   alt pencereler, hacim profili, pivotlar, ZigZag; çizimler (yatay, trend, ışın, dikdörtgen, Fibonacci; geri al);
   göstergenin çizgisine çift tıklayınca ya da basılı tutunca ayar açma; canlı mum güncelleme, sola kaydırınca eski veri.
   Göstergeler yalnızca grafikte görünen (açılmış) mumlarla hesaplanır. */
(function () {
  'use strict';
  const AD = window.AD = window.AD || {};
  const C = {
    up: '#40de9a', down: '#ff6f6f', grid: 'rgba(170,190,235,0.065)', axis: '#8d99af', text: '#c7d0e0',
    gold: '#eab654', goldHi: '#ffe39b', cross: 'rgba(245,226,162,0.55)', volUp: 'rgba(64,222,154,0.30)', volDown: 'rgba(255,111,111,0.30)',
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
  const TWO = { t: 1, ray: 1, rect: 1, fib: 1 };                  // iki noktayla çizilen araçlar
  const TYPES = ['candle', 'heikin', 'bars', 'line', 'area'];
  const DAY = 8.64e7;
  const nfc = {};
  const LOC = () => AD.fmtLocale || AD.locale || 'tr-TR';
  const T = (k, p) => (AD.t ? AD.t(k, p) : k);
  const NF = d => nfc[LOC() + d] || (nfc[LOC() + d] = new Intl.NumberFormat(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d }));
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
  const YZ_MIN = 0.08, YZ_MAX = 12;                               // elle ölçekte sınır: mumlar ne çizgiye döner ne kaybolur
  const HOLD_MS = 280;                                            // sayfadaki grafikte "basılı tut, sonra sürükle"
  const decAbs = v => { const a = Math.abs(v); return a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? 2 : a >= 0.01 ? 4 : 6; };
  let uidN = 0;
  const newId = () => 's' + Date.now().toString(36) + (uidN++).toString(36);
  /* Gösterge örneğinin bir çizgisinin görünüşü: kullanıcı ayarı yoksa katalogdaki */
  const plotStyle = (st, pl) => { const s = (st.st && st.st[pl.k]) || {}; return { c: s.c || pl.c, w: s.w || pl.w || 1.5, on: s.on !== false }; };
  const shiftOf = (pl, p) => (typeof pl.shift === 'function' ? pl.shift(p) : pl.shift || 0);

  class Chart {
    constructor(canvas, opt) {
      this.cv = canvas;
      canvas.setAttribute('dir', 'ltr');
      this.ctx = canvas.getContext('2d');
      this.o = Object.assign({ volume: true, interactive: true, axisW: 'auto', timeH: 22, minSpace: 1, maxSpace: 40, space: 9, rightPad: 3, utc: false, legend: true, dec: null,
        wheelZoom: false, touchAll: false, countdown: false, type: 'candle',
        onDraw: null, onTool: null, onView: null, onNeedMore: null, onWheelHint: null, onFrame: null, onStudyPick: null }, opt || {});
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
      this.lastTap = null;
      this.ov = { lines: [], markers: [], vlines: [] };
      this.ptr = new Map();
      this.kin = 0; this.anim = 0; this.rq = 0; this.lp = 0; this.lpFired = false;
      this.full = false; this.hold = 0; this._holdFx = null; this._autoR = null;
      this._aw = 0; this._dec = null; this._hl = null; this._subW = 0; this._lblW = 0;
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
      for (const d of this.drawings) if (!d.tm && d.a) { d.a[0] += rows.length; d.b[0] += rows.length; }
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
    setVisible(n) { this.visible = n; this.draw(); }
    setOverlays(ov) { this.ov = Object.assign({ lines: [], markers: [], vlines: [] }, ov || {}); this.draw(); }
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

    /* ---------- çizimler ---------- */
    setDrawings(list) {
      const ok = d => d && (d.type === 'h' ? isFinite(d.p) : TWO[d.type] && Array.isArray(d.a) && Array.isArray(d.b) && d.a.length === 2 && d.b.length === 2);
      this.drawings = (list || []).filter(ok).map(d => JSON.parse(JSON.stringify(d)));
      this.pend = null; this.draw();
    }
    clearDrawings() { this.drawings = []; this.pend = null; this._drawChanged(); this.draw(); }
    undo() {
      if (this.pend) { this.pend = null; if (this.o.onTool) this.o.onTool(this.tool, 1); this.draw(); return true; }
      if (!this.drawings.length) return false;
      this.drawings.pop(); this._drawChanged(); this.draw(); return true;
    }
    setTool(tl) { this.tool = tl || null; this.pend = null; this.pp = null; if (this.tool) this.hover = -1; if (this.o.onTool) this.o.onTool(this.tool, null); this.draw(); }
    _drawChanged() { if (this.o.onDraw) this.o.onDraw(this.drawings.map(d => JSON.parse(JSON.stringify(d)))); }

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
      this.fixY = { hi: L.th, lo: L.tl, m: L.ym }; this.autoY = false; this.yZoom = 1; this.yShift = 0;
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
      cv.addEventListener('pointerdown', e => {
        const p = local(e), touch = e.pointerType !== 'mouse', all = this._all();
        this.active = true;
        this.stopMotion();
        // yeni bir dokunuşun ilk parmağı: önceki dokunuşlardan kalmış (kalkışı kaçmış) kayıtlar silinir; yoksa tek parmak "iki parmak" sanılıp grafik fırlar
        if (e.isPrimary) { this.ptr.clear(); this.pinch = null; this._scrolled = false; }
        this.ptr.set(e.pointerId, p);
        this.lpFired = false;
        cancelLp(); cancelHold();
        const L = this.L;
        if (this.ptr.size === 1) {
          const onAxis = !!(L && p.x > L.pw && p.y < L.mainH), onTime = !!(L && p.y > L.ph);
          let mode = 'pan';
          // fare ya da tam ekran: eksenden sürükleyince hemen ölçekler. Sayfanın içindeki grafikte parmakla önce basılı tutmak gerekir,
          // yoksa sayfayı kaydırmak isteyen başparmak fiyat ölçeğini bozar.
          if (L && !this.tool && (!touch || all)) { if (onAxis) mode = 'yaxis'; else if (onTime) mode = 'xaxis'; }
          const scrub = mode === 'pan' && touch && this.hover >= 0 && !this.tool && !onAxis;
          this.drag = { x: p.x, y: p.y, off: this.offset, s: this.space, yz: this.yZoom, ys: this.yShift, moved: false, mode, touch, all,
            held: false, block: scrub, axis: onAxis ? 'y' : onTime ? 'x' : null, scrub, hist: [{ t: now(), off: this.offset }] };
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
        if (this.ptr.size === 2) {
          cancelLp(); cancelHold(); endFx();
          // tarayıcı sayfayı gerçekten kaydırmaya başladıysa (dokunuş artık iptal edilemiyor) karışma; başlamadıysa iki parmak grafiğindir
          if (!(this.drag && this.drag.mode === 'none' && this._scrolled)) {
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
        if (dg && this.ptr.size === 1) {
          const dx = p.x - dg.x, dy = p.y - dg.y;
          if (!dg.moved && Math.hypot(dx, dy) > 6) {
            dg.moved = true; cancelLp(); cancelHold();
            // sayfadaki grafikte ilk hareket dikeyse bu bir sayfa kaydırmasıdır: tarayıcıya bırak (grafik hiç değişmez)
            if (dg.touch && !dg.all && !dg.held && !dg.scrub && !this.tool && Math.abs(dy) > Math.abs(dx)) { dg.mode = 'none'; return; }
            if (dg.mode === 'yaxis' && this.autoY && this.L) this._fixNow(dg);
          }
          if (this.lpFired || dg.mode === 'none') return;
          if (dg.scrub) { this.hover = this._idxAt(p.x); this.hy = p.y; this.req(); return; }
          if (!dg.moved) return;
          if (dg.mode === 'yaxis') { this.yZoom = clampN(dg.yz * Math.exp(dy * 0.006), YZ_MIN, YZ_MAX); this.req(); return; }
          if (dg.mode === 'xaxis') { this.space = clampN(dg.s * Math.exp(dx * 0.006), this.o.minSpace, this.o.maxSpace); this.req(); return; }
          this.offset = dg.off + dx / this.space;
          // dikey taşıma: fare, tam ekran ya da basılı tutup sürükleme (sayfadaki grafikte parmağın dikey hareketi sayfanındır)
          if (this.L && (!dg.touch || dg.all || dg.held)) {
            if (!this.autoY) this.yShift = dg.ys + dy / this.L.priceH * (this.L.th - this.L.tl);
            else if (dg.held && Math.abs(dy) > 14) { this._fixNow(dg); dg.y = p.y; }       // basılı tutup yukarı-aşağı: elle ölçeğe geçer
          }
          if (e.pointerType === 'mouse') this.hover = -1;
          dg.hist.push({ t: now(), off: this.offset }); if (dg.hist.length > 8) dg.hist.shift();
          this.req();
          return;
        }
        if (e.pointerType === 'mouse' && !dg) {
          this.hx = p.x; this.hy = p.y;
          this.hover = this.tool ? -1 : this._idxAt(p.x);
          this.pp = this.tool ? p : null;
          this.req();
        }
      });
      const end = e => {
        const p = local(e), d = this.drag;
        const wasTap = d && !d.moved && !(d.held && d.axis) && this.ptr.size === 1 && !this.lpFired;
        cancelLp(); cancelHold();
        const hadPinch = !!this.pinch;
        this.ptr.delete(e.pointerId);
        if (this.ptr.size < 2) this.pinch = null;
        if (hadPinch && this.ptr.size === 1) this._resume();
        if (this.ptr.size === 0) {
          if (wasTap) this._tap(p, e.pointerType);
          else if (d && d.moved && d.mode === 'pan' && !d.scrub && !this.lpFired) this._fling(d.hist);
          this.drag = null; endFx();
        }
      };
      cv.addEventListener('pointerup', end);
      const cancel = e => {
        if (!this.ptr.has(e.pointerId)) return;
        cancelLp(); cancelHold();
        const hadPinch = !!this.pinch;
        this.ptr.delete(e.pointerId); if (this.ptr.size < 2) this.pinch = null;
        if (hadPinch && this.ptr.size === 1) this._resume();
        if (!this.ptr.size) { this.drag = null; endFx(); }
      };
      cv.addEventListener('pointercancel', cancel);
      cv.addEventListener('lostpointercapture', e => { if (e.pointerType !== 'mouse') cancel(e); });
      // basılı tutup sürüklerken, imleçle gezerken ya da iki parmakla yakınlaştırırken sayfa kaymasın, sayfa büyümesin
      cv.addEventListener('touchmove', e => {
        if (!e.cancelable) { this._scrolled = true; return; }        // tarayıcı kaydırmaya başlamış
        const d = this.drag; if ((d && (d.block || d.all)) || this.pinch || e.touches.length > 1) e.preventDefault();
      }, { passive: false });
      cv.addEventListener('touchstart', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
      // iPhone Safari'nin kendi sayfa büyütme hareketi (gesture*) grafiğin ve üstündeki yazıların üstünde çalışmasın
      const host = cv.parentElement || cv;
      ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => host.addEventListener(t, e => { if (e.cancelable) e.preventDefault(); }, { passive: false }));
      if (host !== cv) host.addEventListener('touchstart', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
      cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { this.hover = -1; this.pp = null; this.active = this.o.wheelZoom === true; this.req(); } });
      cv.addEventListener('contextmenu', e => { if (this.lpFired || this.lp) e.preventDefault(); });
      cv.addEventListener('wheel', e => {
        if (!(this.o.wheelZoom === true || this.active || e.ctrlKey || e.metaKey)) { if (this.o.onWheelHint) this.o.onWheelHint(); return; }
        e.preventDefault();
        this.stopMotion();
        const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        const dx = e.deltaX * k, dy = e.deltaY * k;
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
    _tap(p, type) {
      const A = this._autoR;                                       // "Oto" düğmesi: elle ölçekten otomatiğe dön
      if (A && !this.autoY && p.x >= A.x - 6 && p.x <= A.x + A.w + 6 && p.y >= A.y - 6 && p.y <= A.y + A.h + 6) { this.autoScale(); this.lastTap = null; return; }
      if (this.tool) { this._place(p); return; }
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
    _place(p) {
      const L = this.L; if (!L) return;
      if (p.x > L.pw || p.y < L.top || p.y > L.top + L.priceH) return;
      const price = L.pOf(p.y);
      if (this.tool === 'h') { this.drawings.push({ type: 'h', p: price }); this._toolDone(); return; }
      if (!TWO[this.tool]) return;
      const pt = [Math.round(this._idxToT(this._fIdx(p.x))), price];
      if (!this.pend) { this.pend = pt; if (this.o.onTool) this.o.onTool(this.tool, 2); this.req(); return; }
      this.drawings.push({ type: this.tool, a: this.pend, b: pt, tm: 1 });
      this._toolDone();
    }
    _toolDone() { this.tool = null; this.pend = null; this.pp = null; this._drawChanged(); if (this.o.onTool) this.o.onTool(null, null); this.draw(); }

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
      if (L.volArea && y >= L.volArea.y0 && y <= L.volArea.y1 && L.volArea.id) return L.volArea.id;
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
      this._minOff = -Math.max(0, Math.floor(slots * 0.6 - rp));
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
      const mainH = ph - cnt * (subH + gap);

      // Heikin Ashi değerleri (yalnızca o tür seçiliyse)
      let hs = null;
      if (this.type === 'heikin' && I) {
        const key = this.ver + '|' + this.data.length;
        if (this.haKey !== key) { this.ha = I.heikin(this.data); this.haKey = key; }
        hs = this.ha;
      }
      const lineT = this.type === 'line' || this.type === 'area';
      // görünen aralıkta en yüksek / en düşük (göstergeler ve fiyat çizgileri dahil)
      let hi = -Infinity, lo = Infinity;
      for (let i = start; i <= end; i++) {
        const k = this.data[i];
        const a = hs ? hs.h[i] : lineT ? k.c : k.h, b = hs ? hs.l[i] : lineT ? k.c : k.l;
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
        // mumlar ekrandan çıkamaz: görünen mumların en az yarısı ekranda kalır (ya da ekranın en az yarısı mumla dolu olur);
        // yoksa kullanıcı grafiği "kayboldu" sanıyor. Bu sınıra gelince yukarı-aşağı taşıma duvara dayanmış gibi durur.
        const dh = tf(dHi), dl = tf(dLo), vs = tHi - tLo, ds = dh - dl;
        if (isFinite(dh) && isFinite(dl) && !(dl <= tLo && dh >= tHi)) {
          const need = Math.min(ds * 0.5, vs * 0.5), ov = Math.min(tHi, dh) - Math.max(tLo, dl);
          if (ov < need) {
            const d = (dh + dl) / 2 > (tHi + tLo) / 2 ? dl + need - tHi : dh - need - tLo;   // mumlar üstteyse yukarı, alttaysa aşağı
            tHi += d; tLo += d; this.yShift += d;
          }
        }
      }
      hi = itf(tHi); lo = itf(tLo);
      const volH = volSt ? Math.round(mainH * 0.17) : 0;
      const top = 8, priceH = mainH - volH - top - (volH ? 6 : 0) - SH;
      const yOf = p => top + (tHi - tf(p)) / (tHi - tLo) * priceH;
      const pOf = y => itf(tHi - (y - top) / priceH * (tHi - tLo));
      const base = ym === 'pct' ? (this.data[start] && this.data[start].c) || this.data[n - 1].c : null;   // yüzde ölçeğinin sıfırı
      const panes = subSt.map((a, j) => { const y0 = mainH + gap + j * (subH + gap); return { id: a.s.id, a, y0, y1: y0 + subH }; });
      const L = this.L = { start, end, R, pw, ph, top, priceH, mainH, hi, lo, th: tHi, tl: tLo, ym, base, xOf, yOf, pOf, panes, volArea: volSt ? { id: volSt.s.id, y0: mainH - volH, y1: mainH } : null, vp: null,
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
        if (vl.label) { ctx.fillStyle = vl.color || C.gold; ctx.textAlign = 'left'; ctx.fillText(vl.label, x + 5, mainH - volH - 8); }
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
          const y0 = mainH - volH, vy = v => mainH - v / vmax * (volH - 2);
          ctx.save(); ctx.beginPath(); ctx.rect(0, y0, pw, volH); ctx.clip();
          if (stV.on) for (let i = start; i <= end; i++) {
            const k = this.data[i], h = Math.max(1, (va[i] || 0) / vmax * (volH - 2));
            ctx.fillStyle = k.c >= k.o ? C.volUp : C.volDown;
            ctx.fillRect(Math.round(xOf(i) - bw / 2), mainH - h, Math.max(1, Math.round(bw)), h);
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
          const o = hs ? hs.o[i] : k.o, c = hs ? hs.c[i] : k.c, h = hs ? hs.h[i] : k.h, l = hs ? hs.l[i] : k.l;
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
      // çizimler
      const drawTags = [];
      const P = (pt, tm) => ({ x: xOf(tm ? this._tToIdx(pt[0]) : pt[0]), y: yOf(pt[1]) });
      const dot = (x, y, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); };
      const seg = (x1, y1, x2, y2, col, w, dash) => { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w || 1.6; if (dash) ctx.setLineDash(dash); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); };
      const shape = (d, preview) => {
        ctx.save(); if (preview) ctx.globalAlpha = 0.6;
        if (d.type === 'h') {
          if (d.p >= lo && d.p <= hi) {
            const y = Math.round(yOf(d.p)) + 0.5;
            seg(0, y, pw, y, C.hline, 1.3);
            drawTags.push({ y, color: C.hline, txt: axTxt(d.p) });
          }
        } else {
          const a = P(d.a, d.tm), b = P(d.b, d.tm);
          if (d.type === 't') { seg(a.x, a.y, b.x, b.y, C.tline, 1.6); dot(a.x, a.y, C.tline); dot(b.x, b.y, C.tline); }
          else if (d.type === 'ray') {
            let ex, ey;
            if (Math.abs(b.x - a.x) < 0.5) { ex = a.x; ey = b.y < a.y ? 0 : ph; }
            else { ex = b.x > a.x ? pw : 0; ey = a.y + (b.y - a.y) / (b.x - a.x) * (ex - a.x); }
            seg(a.x, a.y, ex, ey, C.ray, 1.6); dot(a.x, a.y, C.ray); dot(b.x, b.y, C.ray);
          } else if (d.type === 'rect') {
            const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
            ctx.fillStyle = 'rgba(143,211,255,0.12)'; ctx.fillRect(x, y, w, h);
            ctx.strokeStyle = C.rect; ctx.lineWidth = 1.3; ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h));
          } else if (d.type === 'fib' && I) {
            const x0 = Math.max(0, Math.min(a.x, b.x)), lv = I.fibLevels(d.a[1], d.b[1]);
            const y382 = yOf(lv[2].p), y618 = yOf(lv[4].p);
            ctx.fillStyle = 'rgba(234,182,84,0.08)'; ctx.fillRect(x0, Math.min(y382, y618), pw - x0, Math.abs(y618 - y382));
            seg(a.x, a.y, b.x, b.y, 'rgba(234,182,84,0.55)', 1, [4, 4]);
            ctx.font = FONT_S; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
            for (const L2 of lv) {
              const y = Math.round(yOf(L2.p)) + 0.5;
              const strong = L2.r === 0 || L2.r === 1 || L2.r === 0.5 || L2.r === 0.618;
              seg(x0, y, pw, y, strong ? C.fib : 'rgba(234,182,84,0.6)', strong ? 1.3 : 1);
              const rs = L2.r === 0 || L2.r === 1 ? NF(0).format(L2.r) : L2.r === 0.5 ? NF(1).format(L2.r) : NF(3).format(L2.r);
              ctx.fillStyle = C.fib; ctx.fillText(rs + '  ' + NF(pd).format(L2.p), x0 + 4, y - 2);
            }
            ctx.font = FONT; ctx.textBaseline = 'alphabetic';
          }
        }
        ctx.restore();
      };
      for (const d of this.drawings) shape(d, false);
      if (this.pend) {
        if (this.pp && TWO[this.tool] && this.pp.x <= pw) {
          const fi = R - ((pw - this.pp.x) / sp - rp - 0.5);
          shape({ type: this.tool, a: this.pend, b: [this._idxToT(fi), pOf(this.pp.y)], tm: 1 }, true);
        }
        const q = P(this.pend, true);
        ctx.save(); ctx.fillStyle = C.tline; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(q.x, q.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      ctx.restore();   // fiyat kırpması bitti
      // yatay çizgiler (giriş / stop / hedef): ad solda, fiyat eksende
      const axisTags = [];
      for (const ln of this.ov.lines) {
        if (ln.price == null || ln.price < lo || ln.price > hi) continue;
        const y = Math.round(yOf(ln.price)) + 0.5;
        ctx.save(); ctx.strokeStyle = ln.color || C.gold; ctx.lineWidth = 1.2;
        if (ln.dash) ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore();
        if (ln.label) {
          ctx.font = FONT_B;
          const tw = ctx.measureText(ln.label).width + 10;
          ctx.fillStyle = 'rgba(7,10,17,0.78)'; ctx.fillRect(4, y - 19, tw, 16);
          ctx.fillStyle = ln.color || C.gold; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(ln.label, 9, y - 10.5);
          ctx.font = FONT; ctx.textBaseline = 'alphabetic';
        }
        axisTags.push({ y, color: ln.color || C.gold, txt: axTxt(ln.price) });
      }
      // işaretler
      for (const m of this.ov.markers) {
        if (m.index < start || m.index > end) continue;
        const x = xOf(m.index), k = this.data[m.index];
        ctx.fillStyle = m.color || C.gold;
        ctx.beginPath();
        if (m.type === 'long') { const y = yOf(k.l) + 10; ctx.moveTo(x, y - 6); ctx.lineTo(x - 6, y + 4); ctx.lineTo(x + 6, y + 4); }
        else if (m.type === 'short') { const y = yOf(k.h) - 10; ctx.moveTo(x, y + 6); ctx.lineTo(x - 6, y - 4); ctx.lineTo(x + 6, y - 4); }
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
      for (const pn of panes) {
        const a = pn.a, { y0, y1 } = pn, h = y1 - y0;
        ctx.strokeStyle = C.sep; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, y0 - gap / 2 + 0.5); ctx.lineTo(W, y0 - gap / 2 + 0.5); ctx.stroke();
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
      if (this.o.onView && (scrolled !== this.scrolled || manual !== this.manual)) { this.scrolled = scrolled; this.manual = manual; this.o.onView({ scrolled, manual }); }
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
      const w = this.cv.width, h = this.cv.height;
      if (!w || !h) return null;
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
