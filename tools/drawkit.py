"""Çizim denetimlerinin ortak parçaları: grafik nesnelerini yakalayan kanca, sayfa içi yardımcılar, gerçek dokunuş (CDP)."""

# AD.Chart ile kurulan her grafiği window.__cs listesine koyar
HOOK = """(() => { let ad; window.__cs = [];
  Object.defineProperty(window, 'AD', { configurable: true, get() { return ad; }, set(v) { ad = v; if (!v || v.__hooked) return; Object.defineProperty(v, '__hooked', { value: 1 }); let C;
    Object.defineProperty(v, 'Chart', { configurable: true, enumerable: true, get() { return C; },
      set(K) { const W = function (a, b) { const c = new K(a, b); window.__c = c; window.__cs.push(c); return c; }; W.prototype = K.prototype; C = W; } }); } }); })()"""

# sayfanın içinde yardımcılar: grafik durumu, çizim noktalarının ekrandaki yeri, ekrandaki noktanın veri karşılığı
HELP = """(() => {
  window.__pick = id => window.__cs.find(c => c.cv.id === id);
  window.__st = id => { const c = __pick(id); return { n: c.drawings.length, dr: JSON.parse(JSON.stringify(c.drawings)), sel: c.sel, tool: c.tool,
    pend: c.pend ? c.pend.length : 0, dp: !!c.dp, off: c.offset, sp: c.space, sy: scrollY, mag: !!c.magnet, hid: !!c.hideDr, uh: c.uh.length }; };
  window.__scrAll = id => { const c = __pick(id), r = c.cv.getBoundingClientRect(), d = c.drawings[c.drawings.length - 1];
    return d ? d.pts.map(q => { const s = c._scr(q, !!d.tm); return [s.x + r.left, s.y + r.top]; }) : []; };
  window.__hitAt = (id, x, y) => { const c = __pick(id), r = c.cv.getBoundingClientRect(); return c._hitDraw(x - r.left, y - r.top, true); };
  window.__box = id => { const r = __pick(id).cv.getBoundingClientRect(), L = __pick(id).L; return { x: r.left, y: r.top, w: r.width, h: r.height, pw: L.pw, top: L.top, ph: L.priceH }; };
  window.__still = () => window.__cs.forEach(c => { c.updateLast = () => {}; c.mergeTail = () => {}; });   // canlı veri ölçeği oynatmasın
})()"""


class Touch:
    """Gerçek dokunuş olayları (Chrome DevTools protokolü): basılı tutma, sürükleme, dokunma"""
    def __init__(self, ctx, page): self.cdp = ctx.new_cdp_session(page); self.p = page
    def ev(self, typ, pts): self.cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in pts]}); self.p.wait_for_timeout(16)
    def drag(self, a, b, steps=12, hold=0, end=True):
        self.ev('touchStart', [(0, a)])
        if hold: self.p.wait_for_timeout(hold)
        for k in range(1, steps + 1): self.ev('touchMove', [(0, (a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps))])
        if end: self.ev('touchEnd', []); self.p.wait_for_timeout(60)
    def path(self, pts):
        self.ev('touchStart', [(0, pts[0])])
        for q in pts[1:]: self.ev('touchMove', [(0, q)])
        self.ev('touchEnd', []); self.p.wait_for_timeout(60)
    def tap(self, x, y): self.ev('touchStart', [(0, (x, y))]); self.p.wait_for_timeout(40); self.ev('touchEnd', []); self.p.wait_for_timeout(80)


def pick_tool(page, bar, k):
    """Aracı seç: eski araç çubuğunda kendi düğmesinden, yenisinde soldan açılan "Çizim araçları" penceresinden (açık kalırsa kapatılır)."""
    if page.locator(f"{bar} [data-act='{k}']").count():
        page.click(f"{bar} [data-act='{k}']"); return
    page.click(f"{bar} [data-act='draw']"); page.wait_for_timeout(330)          # pencere kayarak açılırken tıklanırsa Playwright sayfayı kaydırır
    page.click(f".dt-panel.open [data-pick='{k}']"); page.wait_for_timeout(60)
    if page.locator(".dt-panel.open").count(): page.click(".dt-panel.open [data-dtp='x']")
    page.wait_for_timeout(260)
