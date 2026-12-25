/* Altın Düşünce — bağımlılıksız mum grafiği (canvas)
   Kaydırma (sürükle), iki parmakla yakınlaştırma, Ctrl+tekerlek (tam ekranda düz tekerlek), çift dokunuşla sıfırlama,
   dokunarak gezilen artı imleç, göstergeler (EMA, SMA, Bollinger, VWAP, hacim; RSI ve MACD alt pencereleri),
   yatay / trend çizimi, giriş-stop-hedef çizgileri, işaretler ve dikey ayırıcılar.
   Göstergeler yalnızca grafikte görünen (açılmış) mumlarla hesaplanır. */
(function () {
  'use strict';
  const AD = window.AD = window.AD || {};
  const C = {
    up: '#40de9a', down: '#ff6f6f', grid: 'rgba(255,236,200,0.06)', axis: '#ad9a7a', text: '#e2d3b4',
    gold: '#eab654', goldHi: '#ffe39b', cross: 'rgba(245,226,162,0.55)', volUp: 'rgba(64,222,154,0.30)', volDown: 'rgba(255,111,111,0.30)',
    sep: 'rgba(255,236,200,0.12)', hline: '#8fd3ff', tline: '#ffd166', tag: '#2a2a31'
  };
  const FONT = '12px Montserrat, system-ui, sans-serif';
  const FONT_B = '600 11px Montserrat, system-ui, sans-serif';
  const nfc = {};
  const LOC = () => AD.fmtLocale || AD.locale || 'tr-TR';
  const T = (k, p) => (AD.t ? AD.t(k, p) : k);
  const NF = d => nfc[LOC() + d] || (nfc[LOC() + d] = new Intl.NumberFormat(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d }));
  const IND = () => window.ADInd;
  const DEF = k => (IND() && IND().DEFS[k]) || { color: C.gold };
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
      this.o = Object.assign({ volume: true, interactive: true, axisW: 70, timeH: 22, minSpace: 3, maxSpace: 32, space: 9, rightPad: 3, utc: false, legend: true, dec: null,
        wheelZoom: false, onDraw: null, onTool: null }, opt || {});
      this.data = [];
      this.ver = 0;
      this.visible = null;
      this.offset = 0;
      this.space = this.o.space;
      this.hover = -1;
      this.hy = null;
      this.ind = { vol: this.o.volume };
      this.calc = {}; this.calcKey = '';
      this.drawings = [];
      this.tool = null; this.pend = null;
      this.lastTap = null;
      this.ov = { lines: [], markers: [], vlines: [] };
      this.ptr = new Map();
      const host = canvas.parentElement || canvas;
      if (typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(host); }
      else window.addEventListener('resize', () => this.draw());
      if (this.o.interactive) this._bind();
    }
    setData(d) { this.data = d || []; this.ver++; this.hover = -1; this.draw(); }
    setVisible(n) { this.visible = n; this.draw(); }
    setOverlays(ov) { this.ov = Object.assign({ lines: [], markers: [], vlines: [] }, ov || {}); this.draw(); }
    setIndicators(cfg) { this.ind = Object.assign({}, cfg || {}); this.calcKey = ''; this.draw(); }
    setDrawings(list) { this.drawings = (list || []).filter(d => d && (d.type === 'h' || d.type === 't')).map(d => JSON.parse(JSON.stringify(d))); this.pend = null; this.draw(); }
    clearDrawings() { this.drawings = []; this.pend = null; this._drawChanged(); this.draw(); }
    setTool(tl) { this.tool = tl || null; this.pend = null; if (this.tool) this.hover = -1; if (this.o.onTool) this.o.onTool(this.tool, null); this.draw(); }
    subCount() { return (this.ind.rsi ? 1 : 0) + (this.ind.macd ? 1 : 0); }
    count() { return this.visible == null ? this.data.length : Math.min(this.visible, this.data.length); }
    resetView() { this.offset = 0; this.space = this.o.space; this.draw(); }
    zoom(f) { this.space = Math.max(this.o.minSpace, Math.min(this.o.maxSpace, this.space * f)); this.draw(); }
    _drawChanged() { if (this.o.onDraw) this.o.onDraw(this.drawings.map(d => JSON.parse(JSON.stringify(d)))); }

    _bind() {
      const cv = this.cv;
      cv.style.touchAction = 'pan-y';
      const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cv.addEventListener('pointerdown', e => {
        const p = local(e);
        this.ptr.set(e.pointerId, p);
        if (this.ptr.size === 1) {
          // dokunmatik ekranda artı imleç açıksa sürükleme imleci gezdirir, kapalıysa grafiği kaydırır
          this.drag = { x: p.x, off: this.offset, moved: false, scrub: e.pointerType !== 'mouse' && this.hover >= 0 && !this.tool };
        }
        if (this.ptr.size === 2) { const a = [...this.ptr.values()]; this.pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), s: this.space }; this.drag = null; }
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* yok */ }
      });
      cv.addEventListener('pointermove', e => {
        const p = local(e);
        if (this.ptr.has(e.pointerId)) this.ptr.set(e.pointerId, p);
        if (this.pinch && this.ptr.size === 2) {
          const a = [...this.ptr.values()];
          const d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
          if (this.pinch.d > 10) { this.space = Math.max(this.o.minSpace, Math.min(this.o.maxSpace, this.pinch.s * d / this.pinch.d)); this.draw(); }
          return;
        }
        if (this.drag && this.ptr.size === 1) {
          const dx = p.x - this.drag.x;
          if (Math.abs(dx) > 5) this.drag.moved = true;
          if (this.drag.scrub) { this.hover = this._idxAt(p.x); this.hy = p.y; this.draw(); return; }
          if (this.drag.moved) {
            const n = this.count();
            this.offset = Math.max(0, Math.min(Math.max(0, n - 8), this.drag.off + Math.round(dx / this.space)));
            if (e.pointerType === 'mouse') { this.hover = -1; }
            this.draw();
            return;
          }
        }
        if (e.pointerType === 'mouse' && !this.drag) { this.hover = this.tool ? -1 : this._idxAt(p.x); this.hy = p.y; this.hx = p.x; this.draw(); }
      });
      const end = e => {
        const p = local(e);
        const d = this.drag;
        const wasTap = d && !d.moved && this.ptr.size === 1;
        this.ptr.delete(e.pointerId);
        if (this.ptr.size < 2) this.pinch = null;
        if (this.ptr.size === 0) {
          if (wasTap) this._tap(p, e.pointerType);
          this.drag = null;
        }
      };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', e => { this.ptr.delete(e.pointerId); if (this.ptr.size < 2) this.pinch = null; if (!this.ptr.size) this.drag = null; });
      cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { this.hover = -1; this.draw(); } });
      cv.addEventListener('wheel', e => {
        if (!(this.o.wheelZoom || e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        this.zoom(e.deltaY < 0 ? 1.12 : 0.89);
      }, { passive: false });
      cv.addEventListener('dblclick', e => { e.preventDefault(); if (!this.tool) this.resetView(); });
    }
    _tap(p, type) {
      if (this.tool) { this._place(p); return; }
      const now = Date.now(), lt = this.lastTap;
      this.lastTap = { t: now, x: p.x, y: p.y };
      if (type !== 'mouse' && lt && now - lt.t < 320 && Math.hypot(p.x - lt.x, p.y - lt.y) < 30) {   // çift dokunuş: görünümü sıfırla
        this.hover = -1; this.lastTap = null; this.resetView(); return;
      }
      if (type === 'mouse') return;
      if (this.hover >= 0) { this.hover = -1; this.draw(); return; }                                   // açık imleç: kapat
      this.hover = this._idxAt(p.x); this.hy = p.y; this.draw();
    }
    _place(p) {
      const L = this.L; if (!L) return;
      if (p.x > L.pw || p.y < L.top || p.y > L.top + L.priceH) return;
      const idx = this._fIdx(p.x), price = L.hi - (p.y - L.top) / L.priceH * (L.hi - L.lo);
      if (this.tool === 'h') { this.drawings.push({ type: 'h', p: price }); this._toolDone(); return; }
      if (this.tool === 't') {
        if (!this.pend) { this.pend = { i: idx, p: price }; if (this.o.onTool) this.o.onTool('t', 2); this.draw(); return; }
        this.drawings.push({ type: 't', a: [this.pend.i, this.pend.p], b: [idx, price] }); this._toolDone();
      }
    }
    _toolDone() { this.tool = null; this.pend = null; this._drawChanged(); if (this.o.onTool) this.o.onTool(null, null); this.draw(); }
    _idxAt(x) {
      const L = this.L; if (!L) return -1;
      const i = L.end - Math.round((L.pw - x) / this.space - this.o.rightPad - 0.5);
      return Math.max(L.start, Math.min(L.end, i));
    }
    _fIdx(x) { const L = this.L; return L.end - ((L.pw - x) / this.space - this.o.rightPad - 0.5); }
    _calc(n) {
      const key = this.ver + '|' + n + '|' + JSON.stringify(this.ind);
      if (key === this.calcKey) return this.calc;
      const rows = this.data.slice(0, n);
      const iv = n > 1 ? rows[1].t - rows[0].t : 3.6e6;
      this.calc = IND() && n ? IND().compute(rows, this.ind, iv) : {};
      this.calcKey = key;
      return this.calc;
    }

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
      const ind = this.ind, calc = this._calc(n);
      const sp = this.space, rp = this.o.rightPad;
      const slots = Math.max(5, Math.floor(pw / sp));
      this.offset = Math.max(0, Math.min(Math.max(0, n - 8), this.offset));
      const end = n - 1 - this.offset;
      const start = Math.max(0, end - (slots - rp) + 1);
      const xOf = i => pw - (rp + 0.5 + (end - i)) * sp;

      // pencere düzeni: üstte fiyat (+hacim), altta RSI / MACD
      const subs = []; if (ind.rsi && calc.rsi) subs.push('rsi'); if (ind.macd && calc.macd) subs.push('macd');
      const gap = 8;
      let subH = subs.length ? Math.max(56, Math.min(170, Math.round(ph * (subs.length > 1 ? 0.19 : 0.23)))) : 0;
      if (subs.length && ph - subs.length * (subH + gap) < 150) subH = Math.max(38, Math.floor((ph - 150) / subs.length) - gap);
      const mainH = ph - subs.length * (subH + gap);

      // görünen aralıkta en yüksek / en düşük (fiyat çizgileri ve göstergeler dahil)
      let hi = -Infinity, lo = Infinity, vmax = 0;
      for (let i = start; i <= end; i++) {
        const k = this.data[i];
        if (k.h > hi) hi = k.h; if (k.l < lo) lo = k.l; if (k.v > vmax) vmax = k.v;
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
      const volH = ind.vol ? Math.round(mainH * 0.17) : 0;
      const top = 8, priceH = mainH - volH - top - (volH ? 6 : 0);
      const yOf = p => top + (hi - p) / (hi - lo) * priceH;
      const panes = subs.map((name, j) => { const y0 = mainH + gap + j * (subH + gap); return { name, y0, y1: y0 + subH }; });
      this.L = { start, end, pw, ph, top, priceH, mainH, hi, lo, xOf, yOf, panes };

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
      // zaman ekseni (dikey ızgara bütün pencerelerden geçer)
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const every = Math.max(1, Math.ceil(92 / sp));
      const dayMs = 8.64e7;
      const iv = n > 1 ? this.data[1].t - this.data[0].t : 3.6e6;
      const tz = this.o.utc ? 'UTC' : undefined;
      const tLabel = t => {
        const d = new Date(t);
        return iv >= dayMs
          ? AD.fixDate(d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short', timeZone: tz }))
          : d.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: tz });
      };
      for (let i = start; i <= end; i++) {
        if ((i % every) !== 0) continue;
        const x = xOf(i); if (x < 24 || x > pw - 24) continue;
        ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, top); ctx.lineTo(Math.round(x) + 0.5, ph); ctx.stroke();
        ctx.fillStyle = C.axis; ctx.fillText(tLabel(this.data[i].t), x, H - 6);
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
        for (let i = start; i <= end; i++) {
          const k = this.data[i];
          const h = Math.max(1, k.v / vmax * (volH - 2));
          ctx.fillStyle = k.c >= k.o ? C.volUp : C.volDown;
          ctx.fillRect(Math.round(xOf(i) - bw / 2), mainH - h, Math.max(1, Math.round(bw)), h);
        }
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
      // mumlar
      for (let i = start; i <= end; i++) {
        const k = this.data[i];
        const x = Math.round(xOf(i));
        const col = k.c >= k.o ? C.up : C.down;
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x + 0.5, yOf(k.h)); ctx.lineTo(x + 0.5, yOf(k.l)); ctx.stroke();
        const y1 = yOf(Math.max(k.o, k.c)), y2 = yOf(Math.min(k.o, k.c));
        ctx.fillRect(Math.round(x - bw / 2 + 0.5), Math.round(y1), Math.max(1, Math.round(bw)), Math.max(1, Math.round(y2 - y1)));
      }
      // ortalama çizgileri
      ['sma50', 'sma20', 'ema21', 'ema9', 'vwap'].forEach(k => { if (calc[k]) line(calc[k], DEF(k).color, k === 'vwap' ? 1.6 : 1.5, k === 'vwap' ? [6, 3] : null); });
      // çizimler (yatay ve trend çizgileri)
      const drawTags = [];
      for (const d of this.drawings) {
        if (d.type === 'h') {
          if (d.p < lo || d.p > hi) continue;
          const y = Math.round(yOf(d.p)) + 0.5;
          ctx.save(); ctx.strokeStyle = C.hline; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore();
          drawTags.push({ y, color: C.hline, txt: NF(pd).format(d.p) });
        } else if (d.type === 't') {
          const x1 = xOf(d.a[0]), y1 = yOf(d.a[1]), x2 = xOf(d.b[0]), y2 = yOf(d.b[1]);
          ctx.save(); ctx.strokeStyle = C.tline; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.fillStyle = C.tline; ctx.beginPath(); ctx.arc(x1, y1, 3, 0, Math.PI * 2); ctx.arc(x2, y2, 3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
      }
      if (this.pend) {
        ctx.save(); ctx.fillStyle = C.tline; ctx.strokeStyle = '#0a0a0c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(xOf(this.pend.i), yOf(this.pend.p), 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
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
      // son fiyat etiketi
      const lastK = this.data[n - 1];
      if (n - 1 >= start && n - 1 <= end) {
        const y = Math.round(yOf(lastK.c)) + 0.5;
        ctx.save(); ctx.setLineDash([2, 3]); ctx.strokeStyle = 'rgba(245,226,162,0.35)';
        ctx.beginPath(); ctx.moveTo(xOf(n - 1), y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore();
        ctx.fillStyle = lastK.c >= lastK.o ? C.up : C.down;
        ctx.fillRect(pw + 2, y - 9, aw - 4, 18);
        ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(NF(pd).format(lastK.c), pw + 6, y + 0.5);
        ctx.textBaseline = 'alphabetic';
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
        ctx.fillStyle = C.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '11px Montserrat, system-ui, sans-serif';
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
        const tt = iv >= dayMs ? tLabel(this.data[hv].t)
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
        const when = AD.fixDate(new Date(k.t).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz })) + (this.o.utc ? ' UTC' : '');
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
        ctx.font = '11px Montserrat, system-ui, sans-serif';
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
        ctx.font = '11px Montserrat, system-ui, sans-serif';
        for (const ln of segLines) maxw = Math.max(maxw, ln.reduce((a, s) => a + ctx.measureText(s.t).width + 10, 0) - 10);
        ctx.font = FONT;
        const boxH = text.length * 16 + segLines.length * 15 + 6;
        ctx.fillStyle = 'rgba(7,7,8,0.62)';
        ctx.fillRect(4, 4, Math.min(pw - 8, maxw + 12), boxH);
        text.forEach((tx, j) => {
          ctx.fillStyle = text.length > 1 && j === 0 ? (ch >= 0 ? '#7fe3b5' : '#ff9aa3') : C.text;
          ctx.fillText(tx, 10, 8 + j * 16);
        });
        ctx.font = '11px Montserrat, system-ui, sans-serif';
        segLines.forEach((ln, j) => {
          let x = 10;
          for (const s of ln) { ctx.fillStyle = s.c; ctx.fillText(s.t, x, 8 + text.length * 16 + j * 15); x += ctx.measureText(s.t).width + 10; }
        });
        ctx.font = FONT; ctx.textBaseline = 'alphabetic';
      }
    }
    destroy() { if (this.ro) this.ro.disconnect(); }
  }
  AD.Chart = Chart;

  /* ---------------- Grafik araç çubuğu: göstergeler, çizim, tam ekran ----------------
     AD.chartTools(chart, { bar, wrap, full, onFull, onDraw })
     bar: düğmelerin konacağı kutu, wrap: tuvali saran kutu (yükseklik), full: tam ekran olacak öğe */
  const ICON = {
    ind: '<path d="M3 17l5-6 4 3 6-8 3 3"/><path d="M3 21h18" opacity=".45"/>',
    h: '<path d="M3 12h18"/><circle cx="7" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
    t: '<path d="M4.5 18.5L19.5 5.5"/><circle cx="4.5" cy="18.5" r="2.2" fill="currentColor" stroke="none"/><circle cx="19.5" cy="5.5" r="2.2" fill="currentColor" stroke="none"/>',
    clear: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'
  };
  const svg = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + '</svg>';
  const KEY = 'ad.chart.ind';
  let sheetOwner = null;
  function loadCfg() {
    const I = IND(); const base = I ? Object.assign({}, I.DEFAULTS) : { vol: true };
    const saved = AD.store ? AD.store.get(KEY, null) : null;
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
    let cfg = loadCfg(), isFull = false;
    chart.setIndicators(cfg);
    const bar = o.bar;
    bar.classList.add('ch-tools'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', T('ch.tools'));
    bar.innerHTML =
      '<button type="button" class="tb" data-act="ind" aria-haspopup="dialog">' + svg('ind') + '<span>' + AD.esc(T('ch.ind')) + '</span><b class="cnt"></b></button>' +
      '<button type="button" class="tb" data-act="h" aria-pressed="false" title="' + AD.esc(T('ch.hline')) + '" aria-label="' + AD.esc(T('ch.hline')) + '">' + svg('h') + '<span class="tl">' + AD.esc(T('ch.hline')) + '</span></button>' +
      '<button type="button" class="tb" data-act="t" aria-pressed="false" title="' + AD.esc(T('ch.tline')) + '" aria-label="' + AD.esc(T('ch.tline')) + '">' + svg('t') + '<span class="tl">' + AD.esc(T('ch.tline')) + '</span></button>' +
      '<button type="button" class="tb" data-act="clear" title="' + AD.esc(T('ch.clear')) + '" aria-label="' + AD.esc(T('ch.clear')) + '">' + svg('clear') + '</button>' +
      '<span class="grow"></span>' +
      '<button type="button" class="tb" data-act="full" aria-pressed="false" title="' + AD.esc(T('ch.full')) + '" aria-label="' + AD.esc(T('ch.full')) + '">' + svg('full') + '<span class="tl fl">' + AD.esc(T('ch.full')) + '</span></button>';
    const hint = document.createElement('div');
    hint.className = 'ch-hint'; hint.setAttribute('role', 'status'); hint.setAttribute('aria-live', 'polite');
    bar.insertAdjacentElement('afterend', hint);
    const $b = a => bar.querySelector('[data-act="' + a + '"]');
    function sync() {
      const cnt = Object.keys(cfg).filter(k => cfg[k]).length;
      $b('ind').querySelector('.cnt').textContent = cnt ? String(cnt) : '';
      if (o.wrap) o.wrap.style.setProperty('--subs', String(chart.subCount()));
    }
    function setTool(tl, stage) {
      ['h', 't'].forEach(k => $b(k).setAttribute('aria-pressed', String(tl === k)));
      hint.textContent = !tl ? '' : tl === 'h' ? T('ch.hintH') : stage === 2 ? T('ch.hintT2') : T('ch.hintT1');
    }
    chart.o.onTool = setTool;
    if (o.onDraw) chart.o.onDraw = o.onDraw;
    function setFull(on) {
      on = !!on;
      if (on === isFull) return;
      isFull = on;
      if (o.full) o.full.classList.toggle('is-full', on);
      document.documentElement.classList.toggle('ch-full', on);
      chart.o.wheelZoom = on;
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
      if (e.key === 'Escape' && isFull && !document.querySelector('dialog[open]:not(#mk-dialog)')) setFull(false);
    });
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'ind') {
        const d = sheet(); sheetOwner = api;
        d.querySelectorAll('[data-ind]').forEach(x => { x.checked = !!cfg[x.dataset.ind]; });
        if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
      } else if (a === 'h' || a === 't') chart.setTool(chart.tool === a ? null : a);
      else if (a === 'clear') { chart.setTool(null); chart.clearDrawings(); }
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
