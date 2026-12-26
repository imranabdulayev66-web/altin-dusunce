/* Altın Düşünce — bağımlılıksız grafik motoru (canvas)
   Akıcı kaydırma (bırakınca süzülür), imleç ya da parmak merkezli yakınlaştırma (tekerlek, iki parmak, düğmeler),
   fiyat ekseninden dikey, zaman ekseninden yatay ölçekleme, çift dokunuşla sıfırlama, dokunarak gezilen artı imleç,
   grafik türleri (mum, Heikin Ashi, çubuk, çizgi, alan), göstergeler (EMA, SMA, Bollinger, VWAP, hacim; RSI ve MACD),
   çizimler (yatay, trend, ışın, dikdörtgen, Fibonacci; geri al), canlı mum güncelleme, sola kaydırınca eski veri isteme.
   Göstergeler yalnızca grafikte görünen (açılmış) mumlarla hesaplanır. */
(function () {
  'use strict';
  const AD = window.AD = window.AD || {};
  const C = {
    up: '#40de9a', down: '#ff6f6f', grid: 'rgba(255,236,200,0.06)', axis: '#ad9a7a', text: '#e2d3b4',
    gold: '#eab654', goldHi: '#ffe39b', cross: 'rgba(245,226,162,0.55)', volUp: 'rgba(64,222,154,0.30)', volDown: 'rgba(255,111,111,0.30)',
    sep: 'rgba(255,236,200,0.12)', hline: '#8fd3ff', tline: '#ffd166', ray: '#c9a7ff', rect: '#8fd3ff', fib: '#eab654', line: '#f3c766', tag: '#2a2a31'
  };
  const FONT = '12px Montserrat, system-ui, sans-serif';
  const FONT_B = '600 11px Montserrat, system-ui, sans-serif';
  const FONT_S = '11px Montserrat, system-ui, sans-serif';
  const TWO = { t: 1, ray: 1, rect: 1, fib: 1 };                  // iki noktayla çizilen araçlar
  const TYPES = ['candle', 'heikin', 'bars', 'line', 'area'];
  const DAY = 8.64e7;
  const nfc = {};
  const LOC = () => AD.fmtLocale || AD.locale || 'tr-TR';
  const T = (k, p) => (AD.t ? AD.t(k, p) : k);
  const NF = d => nfc[LOC() + d] || (nfc[LOC() + d] = new Intl.NumberFormat(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d }));
  const IND = () => window.ADInd;
  const DEF = k => (IND() && IND().DEFS[k]) || { color: C.gold };
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const now = () => (window.performance && performance.now ? performance.now() : Date.now());
  const raf = window.requestAnimationFrame ? f => window.requestAnimationFrame(f) : f => setTimeout(() => f(now()), 16);
  const caf = window.cancelAnimationFrame ? id => window.cancelAnimationFrame(id) : id => clearTimeout(id);
  const pad2 = v => (v < 10 ? '0' : '') + v;
  function niceStep(range, count) {
    const raw = range / Math.max(1, count);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  }
  function decFor(step) { return step >= 1 ? 0 : Math.min(8, Math.ceil(-Math.log10(step) - 1e-9)); }
  const decAbs = v => { const a = Math.abs(v); return a >= 100 ? 1 : a >= 1 ? 2 : a >= 0.01 ? 4 : 6; };

  class Chart {
    constructor(canvas, opt) {
      this.cv = canvas;
      canvas.setAttribute('dir', 'ltr');
      this.ctx = canvas.getContext('2d');
      this.o = Object.assign({ volume: true, interactive: true, axisW: 70, timeH: 22, minSpace: 2, maxSpace: 40, space: 9, rightPad: 3, utc: false, legend: true, dec: null,
        wheelZoom: false, touchAll: false, countdown: false, type: 'candle',
        onDraw: null, onTool: null, onView: null, onNeedMore: null, onWheelHint: null }, opt || {});
      this.type = TYPES.indexOf(this.o.type) >= 0 ? this.o.type : 'candle';
      this.data = []; this.ver = 0; this.visible = null;
      this.offset = 0;                     // sağ kenardan geriye kaç mum kaydırıldı (kesirli olabilir)
      this.space = this.o.space;           // mum başına piksel
      this.autoY = true; this.fixY = null; this.yZoom = 1; this.yShift = 0;
      this.hover = -1; this.hx = null; this.hy = null;
      this.ind = { vol: this.o.volume }; this.calc = {}; this.calcKey = '';
      this.ha = null; this.haKey = '';
      this.drawings = []; this.tool = null; this.pend = null; this.pp = null;
      this.lastTap = null;
      this.ov = { lines: [], markers: [], vlines: [] };
      this.ptr = new Map();
      this.kin = 0; this.anim = 0; this.rq = 0;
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
    setIndicators(cfg) { this.ind = Object.assign({}, cfg || {}); this.calcKey = ''; this.draw(); }
    setType(tp) { if (TYPES.indexOf(tp) >= 0 && tp !== this.type) { this.type = tp; this.draw(); } }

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
    subCount() { return (this.ind.rsi ? 1 : 0) + (this.ind.macd ? 1 : 0); }
    count() { return this.visible == null ? this.data.length : Math.min(this.visible, this.data.length); }
    resetView() { this.stopMotion(); this.offset = 0; this.space = this.o.space; this.autoY = true; this.fixY = null; this.yZoom = 1; this.yShift = 0; this.draw(); }
    autoScale() { this.autoY = true; this.fixY = null; this.yZoom = 1; this.yShift = 0; this.draw(); }
    zoom(f) { this.zoomAt(f, null); }
    /* x noktasının altındaki mum yerinde kalacak şekilde yakınlaştır (x yoksa sağ kenar sabit) */
    zoomAt(f, x) {
      const L = this.L;
      const fi = L && x != null && x < L.pw ? this._fIdx(x) : null;
      this.space = clampN(this.space * f, this.o.minSpace, this.o.maxSpace);
      if (fi != null) this._anchor(fi, x);
      this.req();
    }
    _anchor(fi, x) {
      const L = this.L; if (!L) return;
      const R = fi + this.o.rightPad + 0.5 - (L.pw - x) / this.space;   // x = pw - (rp + .5 + R - fi) * space
      this.offset = this.count() - 1 - R;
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
      cv.style.touchAction = this.o.touchAll ? 'none' : 'pan-y';
      const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cv.addEventListener('pointerdown', e => {
        const p = local(e);
        this.active = true;
        this.stopMotion();
        this.ptr.set(e.pointerId, p);
        const L = this.L;
        if (this.ptr.size === 1) {
          let mode = 'pan';
          if (L && !this.tool) { if (p.x > L.pw && p.y < L.mainH) mode = 'yaxis'; else if (p.y > L.ph) mode = 'xaxis'; }
          this.drag = { x: p.x, y: p.y, off: this.offset, s: this.space, yz: this.yZoom, ys: this.yShift, moved: false, mode,
            scrub: mode === 'pan' && e.pointerType !== 'mouse' && this.hover >= 0 && !this.tool, hist: [{ t: now(), off: this.offset }] };
        }
        if (this.ptr.size === 2) {
          const a = [...this.ptr.values()], mx = (a[0].x + a[1].x) / 2;
          this.pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), s: this.space, fi: L ? this._fIdx(Math.min(mx, L.pw)) : null };
          this.drag = null;
        }
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* yok */ }
      });
      cv.addEventListener('pointermove', e => {
        const p = local(e);
        if (this.ptr.has(e.pointerId)) this.ptr.set(e.pointerId, p);
        if (this.pinch && this.ptr.size === 2) {
          const a = [...this.ptr.values()];
          const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx = (a[0].x + a[1].x) / 2;
          if (this.pinch.d > 10) {
            this.space = clampN(this.pinch.s * d / this.pinch.d, this.o.minSpace, this.o.maxSpace);
            if (this.pinch.fi != null && this.L) this._anchor(this.pinch.fi, Math.min(mx, this.L.pw));   // iki parmağın ortası yerinde kalır, birlikte kaydırılabilir
            this.req();
          }
          return;
        }
        const dg = this.drag;
        if (dg && this.ptr.size === 1) {
          const dx = p.x - dg.x, dy = p.y - dg.y;
          if (!dg.moved && Math.hypot(dx, dy) > 5) {
            dg.moved = true;
            if (dg.mode === 'yaxis' && this.autoY && this.L) { this.fixY = { hi: this.L.hi, lo: this.L.lo }; this.autoY = false; this.yZoom = dg.yz = 1; this.yShift = dg.ys = 0; }
          }
          if (dg.scrub) { this.hover = this._idxAt(p.x); this.hy = p.y; this.req(); return; }
          if (!dg.moved) return;
          if (dg.mode === 'yaxis') { this.yZoom = clampN(dg.yz * Math.exp(dy * 0.006), 0.02, 50); this.req(); return; }
          if (dg.mode === 'xaxis') { this.space = clampN(dg.s * Math.exp(dx * 0.006), this.o.minSpace, this.o.maxSpace); this.req(); return; }
          this.offset = dg.off + dx / this.space;
          if (!this.autoY && this.L) this.yShift = dg.ys + dy / this.L.priceH * (this.L.hi - this.L.lo);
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
        const wasTap = d && !d.moved && this.ptr.size === 1;
        this.ptr.delete(e.pointerId);
        if (this.ptr.size < 2) this.pinch = null;
        if (this.ptr.size === 0) {
          if (wasTap) this._tap(p, e.pointerType);
          else if (d && d.moved && d.mode === 'pan' && !d.scrub) this._fling(d.hist);
          this.drag = null;
        }
      };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', e => { this.ptr.delete(e.pointerId); if (this.ptr.size < 2) this.pinch = null; if (!this.ptr.size) this.drag = null; });
      cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { this.hover = -1; this.pp = null; this.active = this.o.wheelZoom === true; this.req(); } });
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
      if (this.tool) { this._place(p); return; }
      const L = this.L;
      const t = Date.now(), lt = this.lastTap;
      this.lastTap = { t, x: p.x, y: p.y };
      if (type !== 'mouse' && lt && t - lt.t < 320 && Math.hypot(p.x - lt.x, p.y - lt.y) < 30) {     // çift dokunuş: sıfırla
        this.hover = -1; this.lastTap = null;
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
      const price = L.hi - (p.y - L.top) / L.priceH * (L.hi - L.lo);
      if (this.tool === 'h') { this.drawings.push({ type: 'h', p: price }); this._toolDone(); return; }
      if (!TWO[this.tool]) return;
      const pt = [Math.round(this._idxToT(this._fIdx(p.x))), price];
      if (!this.pend) { this.pend = pt; if (this.o.onTool) this.o.onTool(this.tool, 2); this.req(); return; }
      this.drawings.push({ type: this.tool, a: this.pend, b: pt, tm: 1 });
      this._toolDone();
    }
    _toolDone() { this.tool = null; this.pend = null; this.pp = null; this._drawChanged(); if (this.o.onTool) this.o.onTool(null, null); this.draw(); }
    _calc(n) {
      const key = this.ver + '|' + n + '|' + JSON.stringify(this.ind);
      if (key === this.calcKey) return this.calc;
      const rows = this.data.slice(0, n);
      this.calc = IND() && n ? IND().compute(rows, this.ind, this.ivc || this._iv()) : {};
      this.calcKey = key;
      return this.calc;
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
      const aw = this.o.axisW, th = this.o.timeH;
      const pw = W - aw, ph = H - th;
      if (!n) {
        ctx.fillStyle = C.axis; ctx.textAlign = 'center';
        ctx.fillText(T('c.waiting'), pw / 2, ph / 2);
        this.L = null; return;
      }
      if (this.ivVer !== this.ver) { this.ivc = this._iv(); this.ivVer = this.ver; }
      const iv = this.ivc;
      const ind = this.ind, calc = this._calc(n);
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

      // pencere düzeni: üstte fiyat (+hacim), altta RSI / MACD
      const subs = []; if (ind.rsi && calc.rsi) subs.push('rsi'); if (ind.macd && calc.macd) subs.push('macd');
      const gap = 8;
      let subH = subs.length ? Math.max(56, Math.min(170, Math.round(ph * (subs.length > 1 ? 0.19 : 0.23)))) : 0;
      if (subs.length && ph - subs.length * (subH + gap) < 150) subH = Math.max(38, Math.floor((ph - 150) / subs.length) - gap);
      const mainH = ph - subs.length * (subH + gap);

      // Heikin Ashi değerleri (yalnızca o tür seçiliyse)
      let hs = null;
      if (this.type === 'heikin' && IND()) {
        const key = this.ver + '|' + this.data.length;
        if (this.haKey !== key) { this.ha = IND().heikin(this.data); this.haKey = key; }
        hs = this.ha;
      }
      const lineT = this.type === 'line' || this.type === 'area';
      // görünen aralıkta en yüksek / en düşük (göstergeler ve fiyat çizgileri dahil)
      let hi = -Infinity, lo = Infinity, vmax = 0;
      for (let i = start; i <= end; i++) {
        const k = this.data[i];
        const a = hs ? hs.h[i] : lineT ? k.c : k.h, b = hs ? hs.l[i] : lineT ? k.c : k.l;
        if (a > hi) hi = a; if (b < lo) lo = b; if (k.v > vmax) vmax = k.v;
      }
      const series = [];
      ['ema9', 'ema21', 'sma20', 'sma50', 'vwap'].forEach(k => { if (calc[k]) series.push(calc[k]); });
      if (calc.bb) series.push(calc.bb.up, calc.bb.lo);
      const spanK = (hi - lo) || hi * 0.01 || 1;
      for (const s of series) for (let i = start; i <= end; i++) {
        const v = s[i]; if (v == null) continue;
        if (v > hi + spanK * 2 || v < lo - spanK * 2) continue;
        if (v > hi) hi = v; if (v < lo) lo = v;
      }
      const span0 = (hi - lo) || hi * 0.01 || 1;
      for (const ln of this.ov.lines) {
        if (ln.price == null || !isFinite(ln.price)) continue;
        if (ln.price < lo - span0 * 1.5 || ln.price > hi + span0 * 1.5) continue;
        if (ln.price > hi) hi = ln.price; if (ln.price < lo) lo = ln.price;
      }
      const span = (hi - lo) || hi * 0.01 || 1;
      hi += span * 0.07; lo -= span * 0.07;
      if (!this.autoY && this.fixY) {                                   // fiyat ekseni elle ölçeklendi
        const mid = (this.fixY.hi + this.fixY.lo) / 2 + this.yShift, half = (this.fixY.hi - this.fixY.lo) / 2 * this.yZoom;
        hi = mid + half; lo = mid - half;
      }
      const volH = ind.vol ? Math.round(mainH * 0.17) : 0;
      const top = 8, priceH = mainH - volH - top - (volH ? 6 : 0);
      const yOf = p => top + (hi - p) / (hi - lo) * priceH;
      const panes = subs.map((name, j) => { const y0 = mainH + gap + j * (subH + gap); return { name, y0, y1: y0 + subH }; });
      this.L = { start, end, R, pw, ph, top, priceH, mainH, hi, lo, xOf, yOf, panes };

      // ızgara + fiyat ekseni
      const step = niceStep(hi - lo, Math.max(2, priceH / 48));
      const dec = this.o.dec != null ? this.o.dec : decFor(step);
      const pd = Math.max(dec, 2);
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.fillStyle = C.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
        const y = Math.round(yOf(v)) + 0.5;
        if (y > top + priceH + 2) continue;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke();
        ctx.fillText(NF(dec).format(v), pw + 8, y);
      }
      if (!this.autoY) { ctx.fillStyle = C.gold; ctx.font = FONT_B; ctx.textAlign = 'right'; ctx.fillText('M', W - 4, 10); ctx.font = FONT; ctx.textAlign = 'left'; }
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
        ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, top); ctx.lineTo(Math.round(x) + 0.5, ph); ctx.stroke();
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
        // etiket üstteki OHLC kutusunun altında kalmasın: fiyat alanının altına (hacmin hemen üstüne) yaz
        if (vl.label) { ctx.fillStyle = vl.color || C.gold; ctx.textAlign = 'left'; ctx.fillText(vl.label, x + 5, mainH - volH - 8); }
      }
      // hacim
      const bw = Math.max(1, sp * 0.68);
      if (volH && vmax > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, mainH - volH, pw, volH); ctx.clip();
        for (let i = start; i <= end; i++) {
          const k = this.data[i];
          const h = Math.max(1, k.v / vmax * (volH - 2));
          ctx.fillStyle = k.c >= k.o ? C.volUp : C.volDown;
          ctx.fillRect(Math.round(xOf(i) - bw / 2), mainH - h, Math.max(1, Math.round(bw)), h);
        }
        ctx.restore();
      }
      // fiyat penceresine kırp
      ctx.save(); ctx.beginPath(); ctx.rect(0, top - 1, pw, priceH + 2); ctx.clip();
      const path = (arr, yf) => {
        ctx.beginPath(); let on = false;
        for (let i = start; i <= end; i++) {
          const v = arr[i]; if (v == null) { on = false; continue; }
          const x = xOf(i), y = yf(v);
          if (!on) { ctx.moveTo(x, y); on = true; } else ctx.lineTo(x, y);
        }
      };
      const line = (arr, color, width, dash, yf) => {
        ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width || 1.4; ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash);
        path(arr, yf || yOf); ctx.stroke(); ctx.restore();
      };
      // Bollinger: dolgu + bantlar (mumların arkasında)
      if (calc.bb) {
        const b = calc.bb, col = DEF('bb').color;
        ctx.save(); ctx.beginPath(); let first = -1, last = -1;
        for (let i = start; i <= end; i++) { if (b.up[i] == null) continue; if (first < 0) { first = i; ctx.moveTo(xOf(i), yOf(b.up[i])); } else ctx.lineTo(xOf(i), yOf(b.up[i])); last = i; }
        if (first >= 0) {
          for (let i = last; i >= first; i--) if (b.lo[i] != null) ctx.lineTo(xOf(i), yOf(b.lo[i]));
          ctx.closePath(); ctx.fillStyle = 'rgba(143,184,255,0.07)'; ctx.fill();
        }
        ctx.restore();
        line(b.up, col, 1); line(b.lo, col, 1); line(b.mid, 'rgba(143,184,255,0.55)', 1, [4, 4]);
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
      // ortalama çizgileri
      ['sma50', 'sma20', 'ema21', 'ema9', 'vwap'].forEach(k => { if (calc[k]) line(calc[k], DEF(k).color, k === 'vwap' ? 1.6 : 1.5, k === 'vwap' ? [6, 3] : null); });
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
            drawTags.push({ y, color: C.hline, txt: NF(pd).format(d.p) });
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
          } else if (d.type === 'fib' && IND()) {
            const x0 = Math.max(0, Math.min(a.x, b.x)), lv = IND().fibLevels(d.a[1], d.b[1]);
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
          shape({ type: this.tool, a: this.pend, b: [this._idxToT(fi), hi - (this.pp.y - top) / priceH * (hi - lo)], tm: 1 }, true);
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
          ctx.fillStyle = 'rgba(7,7,8,0.78)'; ctx.fillRect(4, y - 19, tw, 16);
          ctx.fillStyle = ln.color || C.gold; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(ln.label, 9, y - 10.5);
          ctx.font = FONT; ctx.textBaseline = 'alphabetic';
        }
        axisTags.push({ y, color: ln.color || C.gold, txt: NF(pd).format(ln.price) });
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
        if (inView) {
          ctx.save(); ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(245,226,162,0.35)';
          ctx.beginPath(); ctx.moveTo(Math.max(0, Math.min(pw, xOf(n - 1))), y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore();
          let cd = '';
          if (this.o.countdown && iv < 7 * DAY) {
            const left = lastK.t + iv - Date.now();
            if (left > 0 && left <= iv) { const s = Math.floor(left / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60); cd = (hh ? hh + ':' + pad2(mm) : pad2(mm)) + ':' + pad2(s % 60); }
          }
          const bh = cd ? 32 : 18, by = clampN(y - 9, 0, H - bh);
          ctx.fillStyle = lastK.c >= lastK.o ? C.up : C.down;
          ctx.fillRect(pw + 2, by, aw - 4, bh);
          ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(NF(pd).format(lastK.c), pw + 6, by + 9.5);
          if (cd) { ctx.font = FONT_S; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillText(cd, pw + 6, by + 24); ctx.font = FONT; }
          ctx.textBaseline = 'alphabetic';
        }
      }
      // çizgilerin fiyat etiketleri (son fiyatın üstünde, önemli oldukları için)
      for (const tg of drawTags.concat(axisTags)) {
        ctx.fillStyle = tg.color; ctx.fillRect(pw + 2, tg.y - 9, aw - 4, 18);
        ctx.fillStyle = '#0a0a0c'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = FONT_B;
        ctx.fillText(tg.txt, pw + 6, tg.y + 0.5);
        ctx.font = FONT; ctx.textBaseline = 'alphabetic';
      }

      // alt pencereler
      const hv = this.hover >= start && this.hover <= end ? this.hover : -1;
      const at = hv >= 0 ? hv : n - 1;
      for (const pn of panes) {
        const { y0, y1 } = pn, h = y1 - y0;
        ctx.strokeStyle = C.sep; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, y0 - gap / 2 + 0.5); ctx.lineTo(W, y0 - gap / 2 + 0.5); ctx.stroke();
        ctx.save(); ctx.beginPath(); ctx.rect(0, y0, pw, h); ctx.clip();
        let yf, label = [];
        if (pn.name === 'rsi') {
          const r = calc.rsi;
          yf = v => y0 + 4 + (100 - v) / 100 * (h - 8);
          pn.yf = yf; pn.inv = y => 100 - (y - y0 - 4) / (h - 8) * 100;
          ctx.fillStyle = 'rgba(195,139,255,0.06)'; ctx.fillRect(0, yf(70), pw, yf(30) - yf(70));
          ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,236,200,0.2)';
          [70, 30].forEach(v => { const y = Math.round(yf(v)) + 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); });
          ctx.restore();
          line(r, DEF('rsi').color, 1.5, null, yf);
          const v = r[at];
          label = [{ t: 'RSI 14', c: C.axis }, { t: v == null ? '—' : NF(1).format(v), c: DEF('rsi').color }];
        } else {
          const m = calc.macd;
          let mn = 0, mx = 0;
          for (let i = start; i <= end; i++) for (const s of [m.line, m.signal, m.hist]) { const v = s[i]; if (v == null) continue; if (v < mn) mn = v; if (v > mx) mx = v; }
          if (mx === mn) { mx += 1; mn -= 1; }
          const pad = (mx - mn) * 0.1; mx += pad; mn -= pad;
          yf = v => y0 + 4 + (mx - v) / (mx - mn) * (h - 8);
          pn.yf = yf; pn.inv = y => mx - (y - y0 - 4) / (h - 8) * (mx - mn);
          pn.mx = mx; pn.mn = mn;
          const z = Math.round(yf(0)) + 0.5;
          ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(255,236,200,0.2)'; ctx.beginPath(); ctx.moveTo(0, z); ctx.lineTo(pw, z); ctx.stroke(); ctx.restore();
          const hb = Math.max(1, sp * 0.6);
          for (let i = start; i <= end; i++) {
            const v = m.hist[i]; if (v == null) continue;
            const y = yf(v);
            ctx.fillStyle = v >= 0 ? 'rgba(64,222,154,0.55)' : 'rgba(255,111,111,0.55)';
            ctx.fillRect(Math.round(xOf(i) - hb / 2), Math.min(y, z), Math.max(1, Math.round(hb)), Math.max(1, Math.abs(y - z)));
          }
          line(m.line, DEF('macd').color, 1.5, null, yf);
          line(m.signal, '#ff9f5a', 1.3, null, yf);
          const d2 = decAbs(Math.max(Math.abs(mx), Math.abs(mn)));
          const f = v => (v == null ? '—' : NF(d2).format(v));
          label = [{ t: 'MACD 12 26 9', c: C.axis }, { t: f(m.line[at]), c: DEF('macd').color }, { t: f(m.signal[at]), c: '#ff9f5a' },
            { t: f(m.hist[at]), c: m.hist[at] == null || m.hist[at] >= 0 ? C.up : C.down }];
        }
        ctx.restore();
        // pencere ekseni
        ctx.fillStyle = C.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = FONT_S;
        if (pn.name === 'rsi') { [70, 30].forEach(v => ctx.fillText(String(v), pw + 8, yf(v))); }
        else { const d2 = decAbs(Math.max(Math.abs(pn.mx), Math.abs(pn.mn))); ctx.fillText(NF(d2).format(0), pw + 8, yf(0)); }
        // pencere başlığı (sol üst)
        ctx.textBaseline = 'top'; let x = 8;
        ctx.fillStyle = 'rgba(7,7,8,0.6)';
        const wsum = label.reduce((a, s) => a + ctx.measureText(s.t).width + 8, 0);
        ctx.fillRect(4, y0 + 2, Math.min(pw - 8, wsum + 6), 16);
        for (const s of label) { ctx.fillStyle = s.c; ctx.fillText(s.t, x, y0 + 4); x += ctx.measureText(s.t).width + 8; }
        ctx.font = FONT; ctx.textBaseline = 'alphabetic';
      }

      // artı imleç
      if (hv >= 0) {
        const x = Math.round(xOf(hv)) + 0.5;
        ctx.save(); ctx.strokeStyle = C.cross; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, ph); ctx.stroke(); ctx.restore();
        const hy = this.hy;
        let pane = null, val = null;
        if (hy != null && hy > top && hy < top + priceH) { val = hi - (hy - top) / priceH * (hi - lo); pane = 'price'; }
        else if (hy != null) for (const pn of panes) if (hy > pn.y0 && hy < pn.y1 && pn.inv) { val = pn.inv(hy); pane = pn; }
        if (pane) {
          const y = Math.round(hy) + 0.5;
          ctx.save(); ctx.strokeStyle = C.cross; ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore();
          const txt = pane === 'price' ? NF(pd).format(val) : pane.name === 'rsi' ? NF(1).format(val) : NF(decAbs(Math.max(Math.abs(pane.mx), Math.abs(pane.mn)))).format(val);
          ctx.fillStyle = C.tag; ctx.fillRect(pw + 2, y - 9, aw - 4, 18);
          ctx.fillStyle = C.goldHi; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(txt, pw + 6, y + 0.5); ctx.textBaseline = 'alphabetic';
        }
        // zaman etiketi
        const tt = iv >= DAY ? tLabel(this.data[hv].t)
          : AD.fixDate(new Date(this.data[hv].t).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz }));
        const tw = ctx.measureText(tt).width + 12;
        const tx = Math.max(2, Math.min(pw - tw - 2, x - tw / 2));
        ctx.fillStyle = C.tag; ctx.fillRect(tx, ph + 2, tw, th - 4);
        ctx.fillStyle = C.goldHi; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(tt, tx + 6, ph + th / 2); ctx.textBaseline = 'alphabetic';
      }
      // açıklama satırı (OHLC + göstergeler)
      if (this.o.legend) {
        const k = this.data[at];
        const f = v => NF(pd).format(v);
        const ch = k.o ? k.c / k.o - 1 : 0;
        const when = AD.fixDate(new Date(k.t).toLocaleString(LOC(), iv >= DAY ? { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz })) + (this.o.utc ? ' UTC' : '');
        const parts = [T('chart.o') + ' ' + f(k.o), T('chart.h') + ' ' + f(k.h), T('chart.l') + ' ' + f(k.l), T('chart.c') + ' ' + f(k.c)];
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        const line1 = when + '   ' + (AD.fmt ? AD.fmt.pct(ch) : (ch * 100).toFixed(2) + '%');
        const room = pw - 20;
        let text = [line1 + '   ' + parts.join('  ')];
        if (ctx.measureText(text[0]).width > room) {
          text = [line1, parts.join('  ')];
          if (ctx.measureText(text[1]).width > room) text = [line1, parts.slice(0, 2).join('  '), parts.slice(2).join('  ')];
        }
        // gösterge değerleri: renkli parçalar, sığmazsa alt satıra
        const segs = [];
        const iv2 = (key, name, v) => { if (v != null) segs.push({ t: name + ' ' + f(v), c: DEF(key).color }); };
        if (calc.ema9) iv2('ema9', 'EMA9', calc.ema9[at]);
        if (calc.ema21) iv2('ema21', 'EMA21', calc.ema21[at]);
        if (calc.sma20) iv2('sma20', 'SMA20', calc.sma20[at]);
        if (calc.sma50) iv2('sma50', 'SMA50', calc.sma50[at]);
        if (calc.bb && calc.bb.up[at] != null) segs.push({ t: 'BB ' + f(calc.bb.up[at]) + ' / ' + f(calc.bb.lo[at]), c: DEF('bb').color });
        if (calc.vwap) iv2('vwap', 'VWAP', calc.vwap[at]);
        ctx.font = FONT_S;
        const segLines = [];
        let cur = [], wcur = 0;
        for (const s of segs) {
          const w = ctx.measureText(s.t).width + 10;
          if (cur.length && wcur + w > room) { segLines.push(cur); cur = []; wcur = 0; }
          cur.push(s); wcur += w;
        }
        if (cur.length) segLines.push(cur);
        ctx.font = FONT;
        let maxw = 0; for (const tx of text) maxw = Math.max(maxw, ctx.measureText(tx).width);
        ctx.font = FONT_S;
        for (const ln of segLines) maxw = Math.max(maxw, ln.reduce((a, s) => a + ctx.measureText(s.t).width + 10, 0) - 10);
        ctx.font = FONT;
        const boxH = text.length * 16 + segLines.length * 15 + 6;
        ctx.fillStyle = 'rgba(7,7,8,0.62)';
        ctx.fillRect(4, 4, Math.min(pw - 8, maxw + 12), boxH);
        text.forEach((tx, j) => {
          ctx.fillStyle = text.length > 1 && j === 0 ? (ch >= 0 ? '#7fe3b5' : '#ff9aa3') : C.text;
          ctx.fillText(tx, 10, 8 + j * 16);
        });
        ctx.font = FONT_S;
        segLines.forEach((ln, j) => {
          let x = 10;
          for (const s of ln) { ctx.fillStyle = s.c; ctx.fillText(s.t, x, 8 + text.length * 16 + j * 15); x += ctx.measureText(s.t).width + 10; }
        });
        ctx.font = FONT; ctx.textBaseline = 'alphabetic';
      }
      // görünüm değişti mi (araç çubuğundaki "son muma git" düğmesi için)
      const scrolled = this.offset > 1.5, manual = !this.autoY;
      if (this.o.onView && (scrolled !== this.scrolled || manual !== this.manual)) { this.scrolled = scrolled; this.manual = manual; this.o.onView({ scrolled, manual }); }
    }
    /* Paylaşmak için koyu zeminli PNG tuvali (altta etiket ve marka) */
    snapshot(label) {
      const w = this.cv.width, h = this.cv.height;
      if (!w || !h) return null;
      const s = w / Math.max(1, this.cv.clientWidth), foot = Math.round(34 * s);
      const c = document.createElement('canvas');
      c.width = w; c.height = h + foot;
      const x = c.getContext('2d');
      x.fillStyle = '#0d0905'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(this.cv, 0, 0);
      x.fillStyle = 'rgba(255,236,200,0.08)'; x.fillRect(0, h, c.width, 1);
      x.font = '600 ' + Math.round(13 * s) + 'px Montserrat, system-ui, sans-serif'; x.textBaseline = 'middle';
      x.fillStyle = '#e2d3b4'; x.textAlign = 'left'; x.fillText(label || '', Math.round(10 * s), h + foot / 2);
      x.fillStyle = '#eab654'; x.textAlign = 'right'; x.fillText('Altın Düşünce', c.width - Math.round(10 * s), h + foot / 2);
      return c;
    }
    destroy() { if (this.ro) this.ro.disconnect(); this.stopMotion(); }
  }
  AD.Chart = Chart;

  /* ---------------- Grafik araç çubuğu: göstergeler, çizim, yakınlaştırma, tam ekran ----------------
     AD.chartTools(chart, { bar, wrap, full, onFull, onDraw, tools, undo, onSnap, storeKey })
     bar: düğmelerin kutusu, wrap: tuvali saran kutu, full: tam ekran olacak öğe,
     tools: çizim araçları (varsayılan yatay + trend), undo: geri al düğmesi, onSnap: ekran görüntüsü düğmesi */
  const ICON = {
    ind: '<path d="M3 17l5-6 4 3 6-8 3 3"/><path d="M3 21h18" opacity=".45"/>',
    h: '<path d="M3 12h18"/><circle cx="7" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
    t: '<path d="M4.5 18.5L19.5 5.5"/><circle cx="4.5" cy="18.5" r="2.2" fill="currentColor" stroke="none"/><circle cx="19.5" cy="5.5" r="2.2" fill="currentColor" stroke="none"/>',
    ray: '<path d="M4.5 18.5L21 4"/><circle cx="4.5" cy="18.5" r="2.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
    rect: '<rect x="4" y="6" width="16" height="12" rx="1.5"/>',
    fib: '<path d="M3 5h18M3 9.5h18M3 13h18M3 19h18" /><path d="M5 19L19 5" stroke-dasharray="2 2.5" opacity=".6"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-4"/>',
    clear: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    snap: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    zin: '<path d="M12 5v14M5 12h14"/>',
    zout: '<path d="M5 12h14"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
    latest: '<path d="M6 6l6 6-6 6M13 6l6 6-6 6"/>'
  };
  const svg = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + '</svg>';
  AD.chartIcon = svg;
  const TOOL_KEY = { h: 'ch.hline', t: 'ch.tline', ray: 'ch.ray', rect: 'ch.rect', fib: 'ch.fib' };
  let sheetOwner = null;
  function loadCfg(key) {
    const I = IND(); const base = I ? Object.assign({}, I.DEFAULTS) : { vol: true };
    const saved = AD.store ? AD.store.get(key, null) : null;
    if (saved && typeof saved === 'object') Object.keys(base).forEach(k => { if (typeof saved[k] === 'boolean') base[k] = saved[k]; });
    return base;
  }
  function sheet() {
    let d = document.getElementById('ind-sheet');
    if (d) return d;
    const I = IND();
    const row = k => {
      const df = I.DEFS[k];
      const name = df.label || T('mk.lblVol');
      return '<label class="ind-row"><span class="sw" style="background:' + df.color + '"></span><span class="nm">' + AD.esc(name) + '</span>' +
        '<button type="button" class="qb" data-x="' + df.help + '" aria-label="' + AD.esc(name) + ' ?"></button>' +
        '<input type="checkbox" class="tg" data-ind="' + k + '"></label>';
    };
    d = document.createElement('dialog');
    d.className = 'sheet'; d.id = 'ind-sheet'; d.setAttribute('aria-labelledby', 'ind-title');
    d.innerHTML = '<div class="sheet-in"><div class="sheet-head"><h3 id="ind-title">' + AD.esc(T('ch.ind')) + '</h3><button type="button" class="sheet-close" aria-label="' + AD.esc(T('c.close')) + '">×</button></div>' +
      '<p class="small dim" style="margin:4px 0 14px">' + AD.esc(T('ch.indNote')) + '</p>' +
      '<h4 class="ind-group">' + AD.esc(T('ch.onPrice')) + '</h4><div class="ind-list">' + ['ema9', 'ema21', 'sma20', 'sma50', 'bb', 'vwap', 'vol'].map(row).join('') + '</div>' +
      '<h4 class="ind-group">' + AD.esc(T('ch.below')) + '</h4><div class="ind-list">' + ['rsi', 'macd'].map(row).join('') + '</div></div>';
    document.body.appendChild(d);
    d.querySelector('.sheet-close').addEventListener('click', () => d.close());
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('change', e => {
      const k = e.target && e.target.dataset && e.target.dataset.ind;
      if (k && sheetOwner) sheetOwner.set(k, e.target.checked);
    });
    return d;
  }
  AD.chartTools = function (chart, o) {
    o = o || {};
    const KEY = o.storeKey || 'ad.chart.ind';
    const tools = (o.tools || ['h', 't']).filter(k => TOOL_KEY[k]);
    let cfg = loadCfg(KEY), isFull = false;
    const wheel0 = chart.o.wheelZoom;
    chart.setIndicators(cfg);
    const bar = o.bar;
    const tb = (act, key, label, extra) => '<button type="button" class="tb" data-act="' + act + '"' + (extra || '') + ' title="' + AD.esc(T(key)) + '" aria-label="' + AD.esc(T(key)) + '">' + svg(act) + (label ? '<span class="tl">' + AD.esc(T(key)) + '</span>' : '') + '</button>';
    bar.classList.add('ch-tools'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', T('ch.tools'));
    bar.innerHTML =
      '<button type="button" class="tb" data-act="ind" aria-haspopup="dialog">' + svg('ind') + '<span>' + AD.esc(T('ch.ind')) + '</span><b class="cnt"></b></button>' +
      tools.map(k => tb(k, TOOL_KEY[k], k === 'h' || k === 't', ' aria-pressed="false"')).join('') +
      (o.undo ? tb('undo', 'ch.undo') : '') +
      tb('clear', 'ch.clear') +
      '<span class="grow"></span>' +
      (o.onSnap ? tb('snap', 'ch.snap') : '') +
      '<button type="button" class="tb" data-act="full" aria-pressed="false" title="' + AD.esc(T('ch.full')) + '" aria-label="' + AD.esc(T('ch.full')) + '">' + svg('full') + '<span class="tl fl">' + AD.esc(T('ch.full')) + '</span></button>';
    const hint = document.createElement('div');
    hint.className = 'ch-hint'; hint.setAttribute('role', 'status'); hint.setAttribute('aria-live', 'polite');
    bar.insertAdjacentElement('afterend', hint);
    const $b = a => bar.querySelector('[data-act="' + a + '"]');
    // tuvalin üstünde yakınlaştırma düğmeleri ve kısa bildirim
    let zoomBox = null, toast = null, toastT = 0, toastAt = 0;
    if (o.wrap) {
      zoomBox = document.createElement('div');
      zoomBox.className = 'ch-zoom'; zoomBox.setAttribute('role', 'group'); zoomBox.setAttribute('aria-label', T('ch.zoomGroup'));
      zoomBox.innerHTML = [['zout', 'ch.zout'], ['zin', 'ch.zin'], ['reset', 'ch.reset'], ['latest', 'ch.latest']]
        .map(([k, key]) => '<button type="button" data-z="' + k + '" title="' + AD.esc(T(key)) + '" aria-label="' + AD.esc(T(key)) + '"' + (k === 'latest' ? ' hidden' : '') + '>' + svg(k) + '</button>').join('');
      o.wrap.appendChild(zoomBox);
      zoomBox.addEventListener('click', e => {
        const b = e.target.closest('[data-z]'); if (!b) return;
        const z = b.dataset.z;
        if (z === 'zin') chart.zoom(1.25); else if (z === 'zout') chart.zoom(0.8);
        else if (z === 'reset') chart.resetView(); else if (z === 'latest') chart.scrollToLatest();
      });
      toast = document.createElement('div'); toast.className = 'ch-toast'; toast.setAttribute('aria-hidden', 'true');
      o.wrap.appendChild(toast);
    }
    chart.o.onView = st => {
      if (!zoomBox) return;
      zoomBox.querySelector('[data-z="latest"]').hidden = !st.scrolled;
      zoomBox.querySelector('[data-z="reset"]').classList.toggle('on', st.manual);
    };
    chart.o.onWheelHint = () => {
      if (!toast) return;
      const t = Date.now(); if (t - toastAt < 4000) return; toastAt = t;
      toast.textContent = T('ch.wheelHint'); toast.classList.add('show');
      clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('show'), 1800);
    };
    function sync() {
      const cnt = Object.keys(cfg).filter(k => cfg[k]).length;
      $b('ind').querySelector('.cnt').textContent = cnt ? String(cnt) : '';
      if (o.wrap) o.wrap.style.setProperty('--subs', String(chart.subCount()));
    }
    function setTool(tl, stage) {
      tools.forEach(k => $b(k).setAttribute('aria-pressed', String(tl === k)));
      hint.textContent = !tl ? '' : tl === 'h' ? T('ch.hintH') : tl === 't' ? T(stage === 2 ? 'ch.hintT2' : 'ch.hintT1') : T(stage === 2 ? 'ch.hint2' : 'ch.hint1');
    }
    chart.o.onTool = setTool;
    if (o.onDraw) chart.o.onDraw = o.onDraw;
    function setFull(on) {
      on = !!on;
      if (on === isFull) return;
      isFull = on;
      if (o.full) o.full.classList.toggle('is-full', on);
      document.documentElement.classList.toggle('ch-full', on);
      chart.o.wheelZoom = on || wheel0;
      const fb = $b('full');
      fb.setAttribute('aria-pressed', String(on));
      fb.setAttribute('title', T(on ? 'ch.exitFull' : 'ch.full')); fb.setAttribute('aria-label', T(on ? 'ch.exitFull' : 'ch.full'));
      fb.innerHTML = svg(on ? 'exit' : 'full') + '<span class="tl fl">' + AD.esc(T(on ? 'ch.exitFull' : 'ch.full')) + '</span>';
      try {
        if (on && o.full && o.full.requestFullscreen && !document.fullscreenElement) { const r = o.full.requestFullscreen({ navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); }
        else if (!on && document.fullscreenElement) { const r = document.exitFullscreen(); if (r && r.catch) r.catch(() => {}); }
      } catch (e) { /* tarayıcı desteklemiyor: CSS ile tam ekran yeterli */ }
      if (o.onFull) o.onFull(on);
      requestAnimationFrame(() => chart.draw());
    }
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && isFull) setFull(false); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && chart.tool) { chart.setTool(null); return; }
      if (e.key === 'Escape' && isFull && !document.querySelector('dialog[open]:not(#mk-dialog)')) setFull(false);
    });
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'ind') {
        const d = sheet(); sheetOwner = api;
        d.querySelectorAll('[data-ind]').forEach(x => { x.checked = !!cfg[x.dataset.ind]; });
        if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
      } else if (TOOL_KEY[a]) chart.setTool(chart.tool === a ? null : a);
      else if (a === 'undo') chart.undo();
      else if (a === 'clear') { chart.setTool(null); chart.clearDrawings(); }
      else if (a === 'snap') o.onSnap();
      else if (a === 'full') setFull(!isFull);
    });
    const api = {
      set(k, v) { cfg[k] = !!v; if (AD.store) AD.store.set(KEY, cfg); chart.setIndicators(cfg); sync(); },
      cfg: () => Object.assign({}, cfg),
      setFull, isFull: () => isFull
    };
    sync();
    return api;
  };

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
