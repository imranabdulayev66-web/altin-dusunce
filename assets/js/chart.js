/* Altın Düşünce — bağımlılıksız mum grafiği (canvas)
   Kaydırma (sürükle), iki parmakla yakınlaştırma, Ctrl+tekerlek, artı imleç,
   yatay çizgiler (giriş / stop / hedef), işaretler ve dikey ayırıcılar. */
(function () {
  'use strict';
  const AD = window.AD = window.AD || {};
  const C = {
    up: '#40de9a', down: '#ff6f6f', grid: 'rgba(255,236,200,0.06)', axis: '#ad9a7a', text: '#e2d3b4',
    gold: '#eab654', goldHi: '#ffe39b', cross: 'rgba(245,226,162,0.5)', volUp: 'rgba(64,222,154,0.30)', volDown: 'rgba(255,111,111,0.30)'
  };
  const FONT = '12px Montserrat, system-ui, sans-serif';
  const nfc = {};
  const LOC = () => AD.fmtLocale || AD.locale || 'tr-TR';
  const T = k => (AD.t ? AD.t(k) : k);
  const NF = d => nfc[LOC() + d] || (nfc[LOC() + d] = new Intl.NumberFormat(LOC(), { minimumFractionDigits: d, maximumFractionDigits: d }));
  function niceStep(range, count) {
    const raw = range / Math.max(1, count);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  }
  function decFor(step) { return step >= 1 ? 0 : Math.min(8, Math.ceil(-Math.log10(step) - 1e-9)); }

  class Chart {
    constructor(canvas, opt) {
      this.cv = canvas;
      canvas.setAttribute('dir', 'ltr');
      this.ctx = canvas.getContext('2d');
      this.o = Object.assign({ volume: true, interactive: true, axisW: 70, timeH: 22, minSpace: 3, maxSpace: 30, space: 9, rightPad: 3, utc: false, legend: true, dec: null }, opt || {});
      this.data = [];
      this.visible = null;
      this.offset = 0;
      this.space = this.o.space;
      this.hover = -1;
      this.hy = null;
      this.ov = { lines: [], markers: [], vlines: [] };
      this.ptr = new Map();
      const host = canvas.parentElement || canvas;
      if (typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(host); }
      else window.addEventListener('resize', () => this.draw());
      if (this.o.interactive) this._bind();
    }
    setData(d) { this.data = d || []; this.draw(); }
    setVisible(n) { this.visible = n; this.draw(); }
    setOverlays(ov) { this.ov = Object.assign({ lines: [], markers: [], vlines: [] }, ov || {}); this.draw(); }
    count() { return this.visible == null ? this.data.length : Math.min(this.visible, this.data.length); }
    resetView() { this.offset = 0; this.draw(); }
    zoom(f) { this.space = Math.max(this.o.minSpace, Math.min(this.o.maxSpace, this.space * f)); this.draw(); }

    _bind() {
      const cv = this.cv;
      cv.style.touchAction = 'pan-y';
      const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cv.addEventListener('pointerdown', e => {
        const p = local(e);
        this.ptr.set(e.pointerId, p);
        if (this.ptr.size === 1) { this.drag = { x: p.x, off: this.offset, moved: false }; }
        if (this.ptr.size === 2) { const a = [...this.ptr.values()]; this.pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), s: this.space }; }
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
          if (this.drag.moved) {
            const n = this.count();
            this.offset = Math.max(0, Math.min(Math.max(0, n - 8), this.drag.off + Math.round(dx / this.space)));
            this.hover = -1;
            this.draw();
            return;
          }
        }
        if (e.pointerType === 'mouse') { this.hover = this._idxAt(p.x); this.hy = p.y; this.draw(); }
      });
      const end = e => {
        const p = local(e);
        const wasTap = this.drag && !this.drag.moved && this.ptr.size === 1;
        this.ptr.delete(e.pointerId);
        if (this.ptr.size < 2) this.pinch = null;
        if (this.ptr.size === 0) {
          if (wasTap && e.pointerType !== 'mouse') {
            const i = this._idxAt(p.x);
            this.hover = this.hover === i ? -1 : i; this.hy = p.y; this.draw();
          }
          this.drag = null;
        }
      };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
      cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { this.hover = -1; this.draw(); } });
      cv.addEventListener('wheel', e => {
        if (!(e.ctrlKey || e.metaKey)) return;
        e.preventDefault();
        this.zoom(e.deltaY < 0 ? 1.12 : 0.89);
      }, { passive: false });
    }
    _idxAt(x) {
      const L = this.L; if (!L) return -1;
      const i = L.end - Math.round((L.pw - x) / this.space - this.o.rightPad - 0.5);
      return Math.max(L.start, Math.min(L.end, i));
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
      const sp = this.space, rp = this.o.rightPad;
      const slots = Math.max(5, Math.floor(pw / sp));
      this.offset = Math.max(0, Math.min(Math.max(0, n - 8), this.offset));
      const end = n - 1 - this.offset;
      const start = Math.max(0, end - (slots - rp) + 1);
      const xOf = i => pw - (rp + 0.5 + (end - i)) * sp;
      let hi = -Infinity, lo = Infinity, vmax = 0;
      for (let i = start; i <= end; i++) {
        const k = this.data[i];
        if (k.h > hi) hi = k.h; if (k.l < lo) lo = k.l; if (k.v > vmax) vmax = k.v;
      }
      const span0 = (hi - lo) || hi * 0.01 || 1;
      for (const ln of this.ov.lines) {
        if (ln.price == null || !isFinite(ln.price)) continue;
        if (ln.price < lo - span0 * 1.5 || ln.price > hi + span0 * 1.5) continue;
        if (ln.price > hi) hi = ln.price; if (ln.price < lo) lo = ln.price;
      }
      const span = (hi - lo) || hi * 0.01 || 1;
      hi += span * 0.07; lo -= span * 0.07;
      const volH = this.o.volume ? Math.round(ph * 0.17) : 0;
      const top = 8, priceH = ph - volH - top - (volH ? 6 : 0);
      const yOf = p => top + (hi - p) / (hi - lo) * priceH;
      this.L = { start, end, pw, ph, top, priceH, hi, lo, xOf, yOf };

      // ızgara + fiyat ekseni
      const step = niceStep(hi - lo, Math.max(2, priceH / 48));
      const dec = this.o.dec != null ? this.o.dec : decFor(step);
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1; ctx.fillStyle = C.axis; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
        const y = Math.round(yOf(v)) + 0.5;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke();
        ctx.fillText(NF(dec).format(v), pw + 8, y);
      }
      // zaman ekseni
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      const every = Math.max(1, Math.ceil(92 / sp));
      const dayMs = 8.64e7;
      const iv = n > 1 ? this.data[1].t - this.data[0].t : 3.6e6;
      const tz = this.o.utc ? 'UTC' : undefined;
      for (let i = start; i <= end; i++) {
        if ((i % every) !== 0) continue;
        const x = xOf(i); if (x < 24 || x > pw - 24) continue;
        const t = this.data[i].t;
        const d = new Date(t);
        const label = iv >= dayMs
          ? AD.fixDate(d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short', timeZone: tz }))
          : d.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', timeZone: tz });
        ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, top); ctx.lineTo(Math.round(x) + 0.5, ph); ctx.stroke();
        ctx.fillStyle = C.axis; ctx.fillText(label, x, H - 6);
      }
      // dikey ayırıcılar
      for (const vl of this.ov.vlines) {
        if (vl.index < start || vl.index > end + 1) continue;
        const x = Math.round(xOf(vl.index) - sp / 2) + 0.5;
        ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = vl.color || C.gold; ctx.globalAlpha = 0.7;
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, ph); ctx.stroke(); ctx.restore();
        // etiket üstteki OHLC kutusunun altında kalmasın: fiyat alanının altına (hacmin hemen üstüne) yaz
        if (vl.label) { ctx.fillStyle = vl.color || C.gold; ctx.textAlign = 'left'; ctx.fillText(vl.label, x + 5, (volH ? ph - volH : ph) - 8); }
      }
      // hacim
      if (volH && vmax > 0) {
        const base = ph;
        const bw = Math.max(1, sp * 0.68);
        for (let i = start; i <= end; i++) {
          const k = this.data[i];
          const h = Math.max(1, k.v / vmax * (volH - 2));
          ctx.fillStyle = k.c >= k.o ? C.volUp : C.volDown;
          ctx.fillRect(Math.round(xOf(i) - bw / 2), base - h, Math.max(1, Math.round(bw)), h);
        }
      }
      // mumlar
      const bw = Math.max(1, sp * 0.68);
      for (let i = start; i <= end; i++) {
        const k = this.data[i];
        const x = Math.round(xOf(i));
        const col = k.c >= k.o ? C.up : C.down;
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x + 0.5, yOf(k.h)); ctx.lineTo(x + 0.5, yOf(k.l)); ctx.stroke();
        const y1 = yOf(Math.max(k.o, k.c)), y2 = yOf(Math.min(k.o, k.c));
        ctx.fillRect(Math.round(x - bw / 2 + 0.5), Math.round(y1), Math.max(1, Math.round(bw)), Math.max(1, Math.round(y2 - y1)));
      }
      // yatay çizgiler (giriş / stop / hedef): ad solda, fiyat eksende
      const axisTags = [];
      for (const ln of this.ov.lines) {
        if (ln.price == null || ln.price < lo || ln.price > hi) continue;
        const y = Math.round(yOf(ln.price)) + 0.5;
        ctx.save(); ctx.strokeStyle = ln.color || C.gold; ctx.lineWidth = 1.2;
        if (ln.dash) ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke(); ctx.restore();
        if (ln.label) {
          ctx.font = '600 11px Montserrat, system-ui, sans-serif';
          const tw = ctx.measureText(ln.label).width + 10;
          ctx.fillStyle = 'rgba(7,7,8,0.78)'; ctx.fillRect(4, y - 19, tw, 16);
          ctx.fillStyle = ln.color || C.gold; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(ln.label, 9, y - 10.5);
          ctx.font = FONT; ctx.textBaseline = 'alphabetic';
        }
        axisTags.push({ y, color: ln.color || C.gold, txt: NF(Math.max(dec, 2)).format(ln.price) });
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
        ctx.fillText(NF(Math.max(dec, 2)).format(lastK.c), pw + 6, y + 0.5);
        ctx.textBaseline = 'alphabetic';
      }
      // çizgilerin fiyat etiketleri (son fiyatın üstünde, önemli oldukları için)
      for (const tg of axisTags) {
        ctx.fillStyle = tg.color; ctx.fillRect(pw + 2, tg.y - 9, aw - 4, 18);
        ctx.fillStyle = '#0a0a0c'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.font = '600 11px Montserrat, system-ui, sans-serif';
        ctx.fillText(tg.txt, pw + 6, tg.y + 0.5);
        ctx.font = FONT; ctx.textBaseline = 'alphabetic';
      }
      // artı imleç
      const hv = this.hover >= start && this.hover <= end ? this.hover : -1;
      if (hv >= 0) {
        const x = Math.round(xOf(hv)) + 0.5;
        ctx.save(); ctx.strokeStyle = C.cross; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, ph); ctx.stroke();
        if (this.hy != null && this.hy > top && this.hy < top + priceH) {
          const y = Math.round(this.hy) + 0.5;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke();
          ctx.restore();
          const pv = hi - (this.hy - top) / priceH * (hi - lo);
          ctx.fillStyle = '#2a2a31'; ctx.fillRect(pw + 2, y - 9, aw - 4, 18);
          ctx.fillStyle = C.goldHi; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.fillText(NF(Math.max(dec, 2)).format(pv), pw + 6, y + 0.5); ctx.textBaseline = 'alphabetic';
        } else ctx.restore();
      }
      // açıklama satırı (OHLC)
      if (this.o.legend) {
        const k = this.data[hv >= 0 ? hv : n - 1];
        const pd = Math.max(dec, 2);
        const f = v => NF(pd).format(v);
        const ch = k.o ? k.c / k.o - 1 : 0;
        const when = AD.fixDate(new Date(k.t).toLocaleString(LOC(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz })) + (this.o.utc ? ' UTC' : '');
        const parts = [T('chart.o') + ' ' + f(k.o), T('chart.h') + ' ' + f(k.h), T('chart.l') + ' ' + f(k.l), T('chart.c') + ' ' + f(k.c)];
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(7,7,8,0.72)';
        const line1 = when + '   ' + (AD.fmt ? AD.fmt.pct(ch) : (ch * 100).toFixed(2) + '%');
        const room = pw - 20;
        let text = [line1 + '   ' + parts.join('  ')];
        if (ctx.measureText(text[0]).width > room) {
          text = [line1, parts.join('  ')];
          if (ctx.measureText(text[1]).width > room) text = [line1, parts.slice(0, 2).join('  '), parts.slice(2).join('  ')];
        }
        let maxw = 0; for (const t of text) maxw = Math.max(maxw, ctx.measureText(t).width);
        ctx.fillRect(4, 4, Math.min(pw - 8, maxw + 12), text.length * 16 + 6);
        text.forEach((t, j) => {
          ctx.fillStyle = text.length > 1 && j === 0 ? (ch >= 0 ? '#7fe3b5' : '#ff9aa3') : C.text;
          ctx.fillText(t, 10, 8 + j * 16);
        });
        ctx.textBaseline = 'alphabetic';
      }
    }
    destroy() { if (this.ro) this.ro.disconnect(); }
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
