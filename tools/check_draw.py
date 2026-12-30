#!/usr/bin/env python3
"""Çizimler ve tek parmak grafik kullanımı (telefon ve fare), gerçek dokunuş olaylarıyla (CDP):
- trend, ışın, dikdörtgen, Fibonacci: ilk noktaya basıp parmağı kaldırmadan sürükleyince ikinci nokta parmağı izler, bırakınca çizim biter;
- iki ayrı dokunuşla çizim de çalışır; yatay çizgi basıp sürükleyerek yerleştirilir;
- yeni çizim seçili kalır: gövdeden sürükleyince bütünü, uçtan sürükleyince o nokta taşınır; dikdörtgenin dört köşesi;
- boş yere dokunuş seçimi bırakır, çizime dokunuş seçer; seçili olmayan çizime basılı tutunca seçilip taşınır;
- "Sil" düğmesi seçili çizimi siler, geri al bütün değişiklikleri (taşıma, silme, hepsini silme) geri getirir;
- seçili olmayan çizimin üstünden hızlı kaydırma grafiği kaydırır (çizim yerinde kalır);
- fiyat ölçeği tek parmakla, beklemeden ölçeklenir; grafik tek parmakla her yöne kayar; mumlar itilip boş alan açılır ama kaybolmaz;
- grafik sayfasında sayfa, grafiğin dışından kaydırılır; ana sayfanın küçük grafiğinde dikey kaydırma yine sayfanındır;
- çizimler sayfa yenilenince geri gelir; piyasa penceresinde ve tam ekranda da aynı davranış;
- ok ve yazı: ok sürükleyerek çizilir; yazı dokunulan yere küçük pencereden yazılır, taşınır, ikinci dokunuşla ya da "Düzenle" ile değişir;
- fareyle: sürükleyerek çizme, tıklayıp tıklayıp çizme, seçili olmayanı doğrudan taşıma, Delete ve Ctrl+Z, yazıya çift tık.
Kullanım: python3 tools/check_draw.py [çıktı-klasörü] [dil]"""
import sys, json, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
from drawkit import pick_tool
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].strip() else None   # boş verilirse görüntü kaydedilmez
if OUT: OUT.mkdir(parents=True, exist_ok=True)
LANG = sys.argv[2] if len(sys.argv) > 2 else 'tr'
PORT = 8794
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m); print('  !', m)
HOOK = """(() => { let ad; window.__cs = [];
  Object.defineProperty(window, 'AD', { configurable: true, get() { return ad; }, set(v) { ad = v; if (!v || v.__hooked) return; Object.defineProperty(v, '__hooked', { value: 1 }); let C;
    Object.defineProperty(v, 'Chart', { configurable: true, enumerable: true, get() { return C; },
      set(K) { const W = function (a, b) { const c = new K(a, b); window.__c = c; window.__cs.push(c); return c; }; W.prototype = K.prototype; C = W; } }); } }); })()"""
# sayfanın içinde yardımcılar: grafik durumu, çizim noktasının ekrandaki yeri, ekrandaki noktanın veri karşılığı
HELP = """(() => {
  window.__pick = id => window.__cs.find(c => c.cv.id === id);
  // çizimler { pts: [[zaman, fiyat], …] } biçiminde; denetimler için ilk iki nokta a / b, yatay çizginin fiyatı p olarak da verilir
  const flat = d => { const o = JSON.parse(JSON.stringify(d)); if (o.pts) { o.a = o.pts[0]; if (o.pts.length > 1) o.b = o.pts[1]; if (o.type === 'h') o.p = o.pts[0][1]; } return o; };
  window.__st = id => { const c = __pick(id); return { n: c.drawings.length, dr: c.drawings.map(flat), sel: c.sel, tool: c.tool, pend: c.pend, dp: !!c.dp,
    off: c.offset, sp: c.space, yz: c.yZoom, ys: c.yShift, auto: c.autoY, sy: scrollY, uh: c.uh.length, ta: c.cv.style.touchAction, minOff: c._minOff, hover: c.hover }; };
  window.__scr = (id, pt) => { const c = __pick(id), r = c.cv.getBoundingClientRect(), q = c._scr(pt); return [q.x + r.left, q.y + r.top]; };
  window.__pt = (id, x, y) => { const c = __pick(id), r = c.cv.getBoundingClientRect(), q = c._ptAt(x - r.left, y - r.top); return [q.t, q.p, q.x + r.left]; };
  window.__box = id => { const r = __pick(id).cv.getBoundingClientRect(), L = __pick(id).L; return { x: r.left, y: r.top, w: r.width, h: r.height, pw: L.pw, top: L.top, ph: L.priceH, mainH: L.mainH }; };
  window.__vis = id => { const c = __pick(id), L = c.L, d = c.data; let hi = -Infinity, lo = Infinity;
    for (let i = L.start; i <= L.end; i++) { if (d[i].h > hi) hi = d[i].h; if (d[i].l < lo) lo = d[i].l; }
    return { hi: L.hi, lo: L.lo, dhi: hi, dlo: lo, lastX: L.xOf(c.count() - 1), pw: L.pw }; };
  window.__still = () => window.__cs.forEach(c => { c.updateLast = () => {}; c.mergeTail = () => {}; });   // canlı veri ölçeği oynatmasın
})()"""

class Touch:
    def __init__(self, ctx, page): self.cdp = ctx.new_cdp_session(page); self.p = page
    def ev(self, typ, pts): self.cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in pts]}); self.p.wait_for_timeout(16)
    def drag(self, a, b, steps=12, hold=0, end=True):
        self.ev('touchStart', [(0, a)])
        if hold: self.p.wait_for_timeout(hold)
        for k in range(1, steps + 1): self.ev('touchMove', [(0, (a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps))])
        if end: self.ev('touchEnd', []); self.p.wait_for_timeout(60)
    def tap(self, x, y): self.ev('touchStart', [(0, (x, y))]); self.p.wait_for_timeout(40); self.ev('touchEnd', []); self.p.wait_for_timeout(80)

def new_ctx(br, vp, mobile=True):
    ctx = br.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1, timezone_id='Asia/Baku')
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(LANG)})}}catch(e){{}}"); ctx.add_init_script(HOOK)
    # favori çubuğu araç satırında dursun: grafiğin üstünde yüzerken dokunuşların bir kısmını kendisi alır (o davranışı check_tools denetler)
    ctx.add_init_script("try{['gr-tools','lab-tools','mk-tools'].forEach(b => { if (!localStorage.getItem('ad.dt.pos.' + b)) localStorage.setItem('ad.dt.pos.' + b, JSON.stringify({ n: 'dock', f: 'dock' })); })}catch(e){}")
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle); mock_api.lab_open(ctx)
    return ctx
def errs(page, tag):
    page.on("console", lambda m: m.type == "error" and 'WebSocket' not in m.text and '400' not in m.text and note(f"[{tag}] console: {m.text[:200]}"))
    page.on("pageerror", lambda e: note(f"[{tag}] PAGEERROR: {e}"))
def shot(page, name):
    if OUT: page.screenshot(path=str(OUT / name))
near = lambda a, b, tol=1.6: abs(a[0] - b[0]) <= tol and abs(a[1] - b[1]) <= tol
def has_tool(page, bar, k):
    if page.locator(f"{bar} [data-act='{k}']").count(): return True
    return page.locator(f"{bar} [data-act='draw']").count() > 0 and page.locator(f".dt-panel [data-pick='{k}']").count() > 0

def suite(page, tc, cid, tag, bar):
    """Bir grafikte bütün çizim hareketleri. bar: araç çubuğunun seçicisi."""
    S = lambda: page.evaluate("id => __st(id)", cid)
    scr = lambda pt: page.evaluate("([id, pt]) => __scr(id, pt)", [cid, pt])
    ptat = lambda x, y: page.evaluate("([id, x, y]) => __pt(id, x, y)", [cid, x, y])
    B = page.evaluate("id => __box(id)", cid)
    X = lambda f: B['x'] + B['pw'] * f
    Y = lambda f: B['y'] + B['top'] + B['ph'] * f
    tool = lambda k: pick_tool(page, bar, k)
    calm = lambda: page.evaluate("id => { const c = __pick(id); c.select(-1); c.hover = -1; c.draw(); }", cid)   # seçim ve artı imleç kapalı
    hint = lambda: page.evaluate("(sel) => { const h = document.querySelector(sel); return h ? h.textContent : ''; }", f"{bar} ~ * .ch-hint, .cv-wrap .ch-hint")
    page.evaluate("id => __pick(id).clearDrawings()", cid); page.evaluate("id => { __pick(id).uh = []; }", cid)
    # 1) trend: bas, sürükle, bırak
    tool('t'); page.wait_for_timeout(80)
    s0 = S(); A, Bp = (X(0.3), Y(0.7)), (X(0.62), Y(0.3))
    tc.drag(A, Bp, end=False)
    mid = S()
    if not mid['dp']: note(f"[{tag}] trend: sürüklerken önizleme yok")
    tc.ev('touchEnd', []); page.wait_for_timeout(80)
    s1 = S()
    if s1['n'] != 1 or s1['dr'][0]['type'] != 't': note(f"[{tag}] trend: bas-sürükle-bırak çizim yapmadı: {s1['n']} {s1['dr']}")
    else:
        d = s1['dr'][0]; pa, pb = ptat(*A), ptat(*Bp)
        if not near(scr(d['a']), (pa[2], A[1])): note(f"[{tag}] trend: ilk nokta parmağın bastığı yerde değil: {scr(d['a'])} ~ {(pa[2], A[1])}")
        if not near(scr(d['b']), (pb[2], Bp[1])): note(f"[{tag}] trend: ikinci nokta parmağın kalktığı yerde değil: {scr(d['b'])} ~ {(pb[2], Bp[1])}")
    if s1['sel'] != 0: note(f"[{tag}] trend: yeni çizim seçili kalmadı (sel {s1['sel']})")
    if s1['tool'] is not None: note(f"[{tag}] trend: araç bırakılmadı")
    if abs(s1['off'] - s0['off']) > 1e-6 or abs(s1['sy'] - s0['sy']) > 1: note(f"[{tag}] trend: çizerken grafik ya da sayfa kaydı ({s0['off']:.2f}->{s1['off']:.2f}, {s0['sy']}->{s1['sy']})")
    if not page.evaluate("document.querySelector('.dr-bar') && [...document.querySelectorAll('.dr-bar')].some(b => !b.hidden)"): note(f"[{tag}] seçili çizimde 'Sil' düğmesi görünmüyor")
    shot(page, f"{tag}-1-trend-secili.png")
    # 2) gövdeden taşı
    d0 = S()['dr'][0]; a0, b0 = scr(d0['a']), scr(d0['b'])
    m = ((a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2)
    tc.drag(m, (m[0] + 48, m[1] + 36))
    d1 = S()['dr'][0]; a1, b1 = scr(d1['a']), scr(d1['b'])
    sp = S()['sp']
    if abs((a1[1] - a0[1]) - 36) > 1.5 or abs((b1[1] - b0[1]) - 36) > 1.5: note(f"[{tag}] taşıma: dikeyde parmağı izlemedi: {a1[1] - a0[1]:.1f}, {b1[1] - b0[1]:.1f} (36)")
    if abs((a1[0] - a0[0]) - 48) > sp / 2 + 1 or abs((b1[0] - b0[0]) - (a1[0] - a0[0])) > 0.6: note(f"[{tag}] taşıma: yatayda parmağı izlemedi: {a1[0] - a0[0]:.1f} / {b1[0] - b0[0]:.1f} (48)")
    # 3) uçtan değiştir: yalnızca b
    tc.drag(b1, (b1[0] - 40, b1[1] + 28))
    d2 = S()['dr'][0]; a2, b2 = scr(d2['a']), scr(d2['b'])
    if not near(a2, a1, 0.6): note(f"[{tag}] uçtan değiştirme: öbür uç da kaydı {a1} -> {a2}")
    if abs(b2[1] - (b1[1] + 28)) > 1.5 or abs(b2[0] - (b1[0] - 40)) > sp / 2 + 1: note(f"[{tag}] uçtan değiştirme: uç parmağı izlemedi {b1} -> {b2}")
    # 4) boş yere dokun: seçim kalkar; çizgiye dokun: seçilir
    tc.tap(X(0.9), Y(0.08)); s = S()
    if s['sel'] != -1: note(f"[{tag}] boş yere dokununca seçim kalkmadı")
    if s['hover'] >= 0: note(f"[{tag}] seçimi bırakan dokunuş artı imleci de açtı")
    d2 = S()['dr'][0]; a2, b2 = scr(d2['a']), scr(d2['b'])
    on = (a2[0] * 0.6 + b2[0] * 0.4, a2[1] * 0.6 + b2[1] * 0.4)
    tc.tap(on[0] + 3, on[1] + 6); s = S()
    if s['sel'] != 0: note(f"[{tag}] çizgiye dokununca seçilmedi")
    # 5) sil düğmesi, geri al
    page.click(".dr-bar:not([hidden]) [data-dr='del']"); page.wait_for_timeout(60); s = S()
    if s['n'] != 0: note(f"[{tag}] 'Sil' düğmesi silmedi")
    if page.locator(f"{bar} [data-act='undo']").count():
        page.click(f"{bar} [data-act='undo']"); page.wait_for_timeout(60); s = S()
        if s['n'] != 1: note(f"[{tag}] geri al silineni getirmedi")
        page.click(f"{bar} [data-act='undo']"); page.wait_for_timeout(60); s = S()
        if s['n'] == 1 and not near(scr(s['dr'][0]['b']), b1, 0.8): note(f"[{tag}] geri al uç değişikliğini geri almadı")
        page.click(f"{bar} [data-act='undo']"); page.wait_for_timeout(60); s = S()
        if s['n'] == 1 and not near(scr(s['dr'][0]['a']), a0, 0.8): note(f"[{tag}] geri al taşımayı geri almadı")
    else:
        page.evaluate("id => __pick(id).undo()", cid); page.wait_for_timeout(40)
        if S()['n'] != 1: note(f"[{tag}] geri al silineni getirmedi")
    # 6) seçili olmayan çizimin üstünden hızlı kaydırma: grafik kayar, çizim yerinde kalır (parmakla)
    calm()
    d = S()['dr'][0]; a, b = scr(d['a']), scr(d['b']); on = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    s0 = S(); tc.drag(on, (on[0] + 90, on[1] + 4), steps=8); s1 = S()
    if s1['dr'][0] != s0['dr'][0]: note(f"[{tag}] seçili olmayan çizimin üstünden kaydırınca çizim taşındı")
    if not s1['off'] > s0['off'] + 3: note(f"[{tag}] seçili olmayan çizimin üstünden kaydırınca grafik kaymadı")
    # 7) basılı tutunca seçilir ve taşınır (önceki kaydırmanın süzülmesi bitsin)
    page.evaluate("id => __pick(id).stopMotion()", cid); page.wait_for_timeout(40)
    d = S()['dr'][0]; a, b = scr(d['a']), scr(d['b']); on = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    s0 = S(); tc.drag(on, (on[0], on[1] - 40), hold=420); s1 = S()
    if s1['sel'] != 0: note(f"[{tag}] basılı tutunca çizim seçilmedi")
    a1 = scr(s1['dr'][0]['a'])
    if abs((a1[1] - a[1]) + 40) > 1.6: note(f"[{tag}] basılı tutup sürükleyince çizim taşınmadı: {a1[1] - a[1]:.1f} (-40)")
    if abs(s1['off'] - s0['off']) > 1e-6: note(f"[{tag}] basılı tutup çizimi taşırken grafik kaydı")
    # 8) iki dokunuşla trend
    page.evaluate("id => __pick(id).clearDrawings()", cid)
    tool('t'); page.wait_for_timeout(60)
    A, Bp = (X(0.25), Y(0.4)), (X(0.55), Y(0.62))
    tc.tap(*A); s = S()
    if s['pend'] is None: note(f"[{tag}] iki dokunuş: ilk dokunuş noktayı koymadı")
    tc.tap(*Bp); s = S()
    if s['n'] != 1: note(f"[{tag}] iki dokunuş: çizim olmadı")
    else:
        d = s['dr'][0]
        if not near(scr(d['a']), (ptat(*A)[2], A[1])) or not near(scr(d['b']), (ptat(*Bp)[2], Bp[1])): note(f"[{tag}] iki dokunuş: noktalar yanlış yerde")
    # 9) Fibonacci, dikdörtgen, ışın, yatay çizgi (aracı olan grafiklerde)
    has = lambda k: has_tool(page, bar, k)
    if has('fib'):
        tool('fib'); page.wait_for_timeout(60)
        A, Bp = (X(0.2), Y(0.85)), (X(0.5), Y(0.15)); tc.drag(A, Bp); s = S()
        f = s['dr'][-1]
        if f['type'] != 'fib' or s['sel'] != s['n'] - 1: note(f"[{tag}] Fibonacci sürükleyerek çizilmedi / seçili kalmadı")
        else:
            a0, b0 = scr(f['a']), scr(f['b'])
            # Fibonacci'yi bir seviye çizgisinden tutup taşı
            lv = page.evaluate("([id, f]) => { const c = __pick(id), r = c.cv.getBoundingClientRect(); const L = ADInd.fibLevels(f.a[1], f.b[1]); return L.map(l => c.L.yOf(l.p) + r.top); }", [cid, f])
            g = (X(0.75), lv[3]); tc.drag(g, (g[0] - 30, g[1] + 25)); f1 = S()['dr'][-1]
            a1, b1 = scr(f1['a']), scr(f1['b'])
            if abs((a1[1] - a0[1]) - 25) > 1.6 or abs((b1[1] - b0[1]) - 25) > 1.6: note(f"[{tag}] Fibonacci seviyesinden tutunca taşınmadı: {a1[1] - a0[1]:.1f}")
            tc.drag(a1, (a1[0] + 20, a1[1] - 30)); f2 = S()['dr'][-1]; a2, b2 = scr(f2['a']), scr(f2['b'])
            if not near(b2, b1, 0.8) or abs(a2[1] - (a1[1] - 30)) > 1.6: note(f"[{tag}] Fibonacci ucu değişmedi ya da öbür uç kaydı")
        shot(page, f"{tag}-2-fib.png")
    if has('rect'):
        tool('rect'); page.wait_for_timeout(60)
        A, Bp = (X(0.55), Y(0.55)), (X(0.8), Y(0.8)); tc.drag(A, Bp); s = S(); r0 = s['dr'][-1]
        if r0['type'] != 'rect': note(f"[{tag}] dikdörtgen sürükleyerek çizilmedi")
        else:
            a0, b0 = scr(r0['a']), scr(r0['b'])
            corner = (a0[0], b0[1]); tc.drag(corner, (corner[0] - 30, corner[1] + 20)); r1 = S()['dr'][-1]; a1, b1 = scr(r1['a']), scr(r1['b'])
            if abs(a1[1] - a0[1]) > 0.8 or abs(b1[0] - b0[0]) > 0.8 or abs(b1[1] - (b0[1] + 20)) > 1.6 or abs(a1[0] - (a0[0] - 30)) > S()['sp'] / 2 + 1:
                note(f"[{tag}] dikdörtgenin köşesi doğru değişmedi: a {a0}->{a1}, b {b0}->{b1}")
            # içinden tutup taşı
            c = ((a1[0] + b1[0]) / 2, (a1[1] + b1[1]) / 2); tc.drag(c, (c[0], c[1] - 50)); r2 = S()['dr'][-1]
            if abs(scr(r2['a'])[1] - (a1[1] - 50)) > 1.6: note(f"[{tag}] dikdörtgen içinden tutunca taşınmadı")
    if has('ray'):
        tool('ray'); page.wait_for_timeout(60); n0 = S()['n']
        tc.drag((X(0.15), Y(0.5)), (X(0.3), Y(0.45))); s = S()
        if s['n'] != n0 + 1 or s['dr'][-1]['type'] != 'ray': note(f"[{tag}] ışın sürükleyerek çizilmedi")
    if has('h'):
        tool('h'); page.wait_for_timeout(60); n0 = S()['n']
        A = (X(0.4), Y(0.3)); Bp = (X(0.45), Y(0.52)); tc.drag(A, Bp); s = S(); h = s['dr'][-1]
        if s['n'] != n0 + 1 or h['type'] != 'h': note(f"[{tag}] yatay çizgi basıp sürükleyerek konmadı")
        else:
            want = ptat(*Bp)[1]
            if abs(h['p'] - want) > abs(want) * 2e-4: note(f"[{tag}] yatay çizgi parmağın kalktığı fiyatta değil: {h['p']} ~ {want}")
            y0 = page.evaluate("([id, p]) => { const c = __pick(id); return c.L.yOf(p) + c.cv.getBoundingClientRect().top; }", [cid, h['p']])
            tc.drag((X(0.2), y0), (X(0.25), y0 + 40)); h1 = S()['dr'][-1]
            y1 = page.evaluate("([id, p]) => { const c = __pick(id); return c.L.yOf(p) + c.cv.getBoundingClientRect().top; }", [cid, h1['p']])
            if abs(y1 - (y0 + 40)) > 1.6: note(f"[{tag}] yatay çizgi sürükleyince taşınmadı: {y1 - y0:.1f} (40)")
    if has('arrow'):
        tool('arrow'); page.wait_for_timeout(60); n0 = S()['n']
        A, Bp = (X(0.3), Y(0.6)), (X(0.5), Y(0.4)); tc.drag(A, Bp); s = S(); ar = s['dr'][-1]
        if s['n'] != n0 + 1 or ar['type'] != 'arrow' or s['sel'] != s['n'] - 1: note(f"[{tag}] ok sürükleyerek çizilmedi / seçili kalmadı")
        elif not near(scr(ar['b']), (ptat(*Bp)[2], Bp[1])): note(f"[{tag}] okun ucu parmağın kalktığı yerde değil")
    if has('txt'):
        dlg = lambda: page.evaluate("(() => { const d = document.getElementById('tx-sheet'); return !!(d && d.open); })()")
        # vazgeçilirse çizim olmaz, araç seçili kalır
        tool('txt'); page.wait_for_timeout(60); n0 = S()['n']
        tc.tap(X(0.35), Y(0.55)); page.wait_for_timeout(120)
        if not dlg(): note(f"[{tag}] yazı aracı: dokununca yazı penceresi açılmadı")
        page.click("#tx-sheet [data-tx='no']"); page.wait_for_timeout(80)
        if S()['n'] != n0 or S()['tool'] != 'txt': note(f"[{tag}] yazı: vazgeçince çizim oldu ya da araç bırakıldı")
        P0 = (X(0.4), Y(0.62)); tc.tap(*P0); page.wait_for_timeout(120)
        page.fill('#tx-sheet #tx-in', 'Destek bölgesi'); page.click("#tx-sheet [data-tx='ok']"); page.wait_for_timeout(100)
        s = S(); tx = s['dr'][-1]
        if s['n'] != n0 + 1 or tx['type'] != 'txt' or tx.get('s') != 'Destek bölgesi': note(f"[{tag}] yazı eklenmedi: {tx}")
        else:
            if not near(scr(tx['a']), (ptat(*P0)[2], P0[1])): note(f"[{tag}] yazı dokunulan yerde değil")
            if s['sel'] != s['n'] - 1: note(f"[{tag}] yeni yazı seçili kalmadı")
            if not page.evaluate("[...document.querySelectorAll('.dr-bar')].some(b => !b.hidden && !b.querySelector('.dr-edit').hidden)"): note(f"[{tag}] seçili yazıda 'Düzenle' düğmesi yok")
            shot(page, f"{tag}-2b-yazi.png")
            # yazıyı sürükleyerek taşı (kutunun ortasından)
            bx = page.evaluate("([id, i]) => { const c = __pick(id), r = c.cv.getBoundingClientRect(), g = c._geo(c.drawings[i]); return [g.box.x + g.box.w / 2 + r.left, g.box.y + g.box.h / 2 + r.top]; }", [cid, s['n'] - 1])
            a0 = scr(tx['a']); tc.drag(tuple(bx), (bx[0] + 30, bx[1] - 24)); t1 = S()['dr'][-1]; a1 = scr(t1['a'])
            if abs((a1[1] - a0[1]) + 24) > 1.6 or abs((a1[0] - a0[0]) - 30) > S()['sp'] / 2 + 1: note(f"[{tag}] yazı sürükleyince taşınmadı: {a1[0] - a0[0]:.1f},{a1[1] - a0[1]:.1f}")
            # seçili yazıya bir daha dokun: düzenleme penceresi, yeni metin
            bx = page.evaluate("([id, i]) => { const c = __pick(id), r = c.cv.getBoundingClientRect(), g = c._geo(c.drawings[i]); return [g.box.x + g.box.w / 2 + r.left, g.box.y + g.box.h / 2 + r.top]; }", [cid, s['n'] - 1])
            tc.tap(*bx); page.wait_for_timeout(120)
            if not dlg(): note(f"[{tag}] seçili yazıya dokununca düzenleme açılmadı")
            elif page.input_value('#tx-sheet #tx-in') != 'Destek bölgesi': note(f"[{tag}] düzenlemede eski yazı gelmedi")
            page.fill('#tx-sheet #tx-in', 'Direnç'); page.click("#tx-sheet [data-tx='ok']"); page.wait_for_timeout(80)
            if S()['dr'][-1].get('s') != 'Direnç': note(f"[{tag}] yazı değişmedi")
            # "Düzenle" düğmesi de açar; Enter kaydeder
            page.click(".dr-bar:not([hidden]) [data-dr='edit']"); page.wait_for_timeout(100)
            if not dlg(): note(f"[{tag}] 'Düzenle' düğmesi pencereyi açmadı")
            page.fill('#tx-sheet #tx-in', 'Direnç 2'); page.press('#tx-sheet #tx-in', 'Enter'); page.wait_for_timeout(80)
            if S()['dr'][-1].get('s') != 'Direnç 2' or dlg(): note(f"[{tag}] Enter yazıyı kaydetmedi")
    # 10) hepsini sil, geri al getirir
    n0 = S()['n']; page.click(f"{bar} [data-act='clear']"); page.wait_for_timeout(60)
    if S()['n'] != 0: note(f"[{tag}] 'çizimleri sil' silmedi")
    page.evaluate("id => __pick(id).undo()", cid); page.wait_for_timeout(40)
    if S()['n'] != n0: note(f"[{tag}] hepsini sildikten sonra geri al getirmedi ({S()['n']}/{n0})")
    calm()
    shot(page, f"{tag}-3-cizimler.png")

def gestures(page, tc, cid, tag):
    """Tek parmakla fiyat ölçeği ve her yöne serbest kaydırma."""
    S = lambda: page.evaluate("id => __st(id)", cid)
    B = page.evaluate("id => __box(id)", cid)
    page.evaluate("id => { const c = __pick(id); c.select(-1); c.hover = -1; c.resetView(); }", cid); page.wait_for_timeout(60)
    # fiyat ölçeği: tek parmak, beklemeden
    ax = B['x'] + B['w'] - 14; ay = B['y'] + B['top'] + B['ph'] * 0.4
    s0 = S(); tc.drag((ax, ay), (ax, ay + 90), steps=10); s1 = S()
    if s1['auto'] or s1['yz'] < 1.3: note(f"[{tag}] fiyat ölçeği tek parmakla ölçeklenmedi: yZoom {s1['yz']:.2f} oto {s1['auto']}")
    if abs(s1['sy'] - s0['sy']) > 1: note(f"[{tag}] fiyat ölçeğini sürüklerken sayfa kaydı")
    tc.drag((ax, ay + 40), (ax, ay - 60), steps=10); s2 = S()
    if not s2['yz'] < s1['yz'] * 0.7: note(f"[{tag}] fiyat ölçeği yukarı sürükleyince büyümedi: {s1['yz']:.2f} -> {s2['yz']:.2f}")
    # gövdede dikey kaydırma: grafik yukarı-aşağı kayar, sayfa kaymaz
    page.evaluate("id => __pick(id).resetView()", cid); page.wait_for_timeout(40)
    cx, cy = B['x'] + B['pw'] * 0.5, B['y'] + B['top'] + B['ph'] * 0.5
    s0 = S(); tc.drag((cx, cy), (cx + 10, cy + 120), steps=12); s1 = S()
    if s1['auto'] or abs(s1['ys']) < 1e-9: note(f"[{tag}] tek parmakla dikey kaydırma grafiği yukarı-aşağı taşımadı (oto {s1['auto']}, kayma {s1['ys']})")
    if abs(s1['sy'] - s0['sy']) > 1: note(f"[{tag}] grafiğin üstünde dikey kaydırma sayfayı kaydırdı")
    # yataya yakın kaydırma: otomatik ölçek bozulmaz
    page.evaluate("id => __pick(id).resetView()", cid); page.wait_for_timeout(40)
    s0 = S(); tc.drag((cx, cy), (cx + 150, cy + 14), steps=12); s1 = S()
    if not s1['auto']: note(f"[{tag}] yatay kaydırırken parmağın biraz kayması otomatik ölçeği bozdu")
    if not s1['off'] > s0['off'] + 5: note(f"[{tag}] yatay kaydırma grafiği kaydırmadı")
    # sağda boş alan: son mum ekranın sol tarafına kadar itilebilir
    page.evaluate("id => __pick(id).resetView()", cid); page.wait_for_timeout(40)
    for _ in range(4): tc.drag((B['x'] + B['pw'] * 0.85, cy), (B['x'] + B['pw'] * 0.1, cy + 2), steps=10); page.wait_for_timeout(500)
    v = page.evaluate("id => __vis(id)", cid)
    if not v['lastX'] < v['pw'] * 0.3: note(f"[{tag}] sağda yeterince boş alan açılamıyor: son mum x={v['lastX']:.0f} / {v['pw']:.0f}")
    # yukarı-aşağı boş alan: mumlar ekranın kenarına itilebilir ama kaybolmaz
    page.evaluate("id => __pick(id).resetView()", cid); page.wait_for_timeout(40)
    # (gösterge satırlarının düğmelerinden uzakta, grafiğin ortasından aşağı doğru üç kez)
    for _ in range(3): tc.drag((cx, B['y'] + B['top'] + B['ph'] * 0.5), (cx, B['y'] + B['top'] + B['ph'] * 0.98), steps=10)
    v = page.evaluate("id => __vis(id)", cid); span = v['hi'] - v['lo']; dspan = v['dhi'] - v['dlo']
    ov = min(v['hi'], v['dhi']) - max(v['lo'], v['dlo'])
    if ov / span > 0.45: note(f"[{tag}] mumlar aşağı itilip boş alan açılamadı (ekranın %{ov / span * 100:.0f}'ı mum)")
    if ov < min(span, dspan) * 0.095: note(f"[{tag}] mumlar ekrandan kayboldu (görünen pay {ov / min(span, dspan):.2f})")
    # açılan boş alan yana kaydırınca da korunur: mumlar ekranda aynı yükseklikte kalır
    band = lambda v: (v['dhi'] - v['lo']) / (v['hi'] - v['lo'])     # mumların üst kenarı ekranın neresinde (boş alanın sınırı)
    c0 = band(v); tc.drag((B['x'] + B['pw'] * 0.8, cy), (B['x'] + B['pw'] * 0.25, cy + 6), steps=10); page.wait_for_timeout(700)
    v2 = page.evaluate("id => __vis(id)", cid)
    if abs(band(v2) - c0) > 0.06: note(f"[{tag}] yana kaydırınca açılan boş alan kayboldu (mumların üst kenarı {c0:.2f} -> {band(v2):.2f})")
    # elle ölçekte yana kaydırırken el titremesi: mumlar ekranda kalır (fiyat ölçeği kaçmaz)
    page.evaluate("id => __pick(id).resetView()", cid); page.wait_for_timeout(40)
    ax = B['x'] + B['w'] - 14; ay = B['y'] + B['top'] + B['ph'] * 0.4
    tc.drag((ax, ay), (ax, ay + 30), steps=6)                       # elle ölçeğe geç (biraz uzaklaş)
    for k in range(3):
        tc.drag((B['x'] + B['pw'] * 0.2, cy), (B['x'] + B['pw'] * 0.85, cy - 14 + 9 * k), steps=10); page.wait_for_timeout(450)
    v3 = page.evaluate("id => __vis(id)", cid); s3 = S()
    if s3['auto']: note(f"[{tag}] elle ölçek yana kaydırınca kendiliğinden kapandı")
    if v3['dlo'] < v3['lo'] - (v3['hi'] - v3['lo']) * 0.01 or v3['dhi'] > v3['hi'] + (v3['hi'] - v3['lo']) * 0.01:
        note(f"[{tag}] elle ölçekte yana kaydırınca mumlar ekrandan taştı: görünüm {v3['lo']:.0f}-{v3['hi']:.0f}, mumlar {v3['dlo']:.0f}-{v3['dhi']:.0f}")
    page.evaluate("id => __pick(id).resetView()", cid)

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- 1) grafik sayfası, dik telefon ----------
    ctx = new_ctx(br, {"width": 390, "height": 844}); page = ctx.new_page(); errs(page, 'grafik')
    page.goto(base + "grafik.html#BTCUSDT-1h"); page.wait_for_timeout(1600); page.evaluate(HELP); page.evaluate("__still()")
    tc = Touch(ctx, page)
    if page.evaluate("__st('gr-chart').ta") != 'none': note("grafik: sayfadayken bütün dokunuşlar grafiğin değil (touch-action)")
    suite(page, tc, 'gr-chart', 'grafik', '#gr-tools')
    gestures(page, tc, 'gr-chart', 'grafik')
    # sayfa, grafiğin dışından kaydırılır
    top = page.locator('.term-top').bounding_box(); sy0 = page.evaluate("scrollY")
    tc.drag((top['x'] + 30, top['y'] + top['height'] - 6), (top['x'] + 30, top['y'] - 240), steps=12); page.wait_for_timeout(400)
    if not page.evaluate("scrollY") > sy0 + 30: note(f"grafik: grafiğin dışından sayfa kaymadı ({sy0} -> {page.evaluate('scrollY')})")
    page.evaluate("scrollTo(0, 0)")
    # çizimler kaydedilir: sayfa yenilenince geri gelir
    n = page.evaluate("__st('gr-chart').n")
    page.reload(); page.wait_for_timeout(1700); page.evaluate(HELP)
    if page.evaluate("__st('gr-chart').n") != n: note(f"grafik: çizimler yenileyince geri gelmedi ({page.evaluate('__st(`gr-chart`).n')}/{n})")
    shot(page, "grafik-4-yenilendi.png")
    ctx.close()
    # ---------- 2) tam ekran (yan çevrilmiş telefon) ----------
    ctx = new_ctx(br, {"width": 844, "height": 390}); page = ctx.new_page(); errs(page, 'yatay')
    page.goto(base + "grafik.html#BTCUSDT-1h"); page.wait_for_timeout(1700); page.evaluate(HELP); page.evaluate("__still()")
    if not page.evaluate("document.getElementById('gr-card').classList.contains('is-full')"): note("yatay: tam ekran olmadı")
    tc = Touch(ctx, page)
    suite(page, tc, 'gr-chart', 'yatay', '#gr-tools')
    gestures(page, tc, 'gr-chart', 'yatay')
    ctx.close()
    # ---------- 3) piyasa penceresi ----------
    ctx = new_ctx(br, {"width": 390, "height": 844}); page = ctx.new_page(); errs(page, 'piyasa')
    page.goto(base + "piyasa.html"); page.wait_for_timeout(1600)
    btn = page.locator("[data-chart='BTCUSDT'], [data-open='BTCUSDT'], .asset [data-act='chart']").first
    if not btn.count(): btn = page.get_by_role('button', name='Grafik').first
    btn.click(); page.wait_for_timeout(1300); page.evaluate(HELP); page.evaluate("__still()")
    tc = Touch(ctx, page)
    suite(page, tc, 'mk-chart', 'piyasa', '#mk-tools')
    gestures(page, tc, 'mk-chart', 'piyasa')
    ctx.close()
    # ---------- 3b) Challenge Lab: aynı araçlar ve davranış ----------
    ctx = new_ctx(br, {"width": 390, "height": 844}); page = ctx.new_page(); errs(page, 'lab')
    page.goto(base + "lab.html#ETHUSDT"); page.wait_for_timeout(800); page.click("#lab-start"); page.wait_for_timeout(1500)
    page.evaluate(HELP); page.evaluate("__still()")
    page.evaluate("document.getElementById('lab-chart').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(300)
    tc = Touch(ctx, page)
    if page.evaluate("__st('lab-chart').ta") != 'none': note("lab: grafikte bütün dokunuşlar grafiğin değil")
    suite(page, tc, 'lab-chart', 'lab', '#lab-tools')
    gestures(page, tc, 'lab-chart', 'lab')
    n = page.evaluate("__st('lab-chart').n")
    saved = page.evaluate("(() => { const s = JSON.parse(localStorage.getItem('ad.lab.current') || 'null'); return s && s.draw ? s.draw.length : -1; })()")
    if saved != n and saved != -1: note(f"lab: çizimler oturumla kaydedilmedi ({saved}/{n})")
    ctx.close()
    # ---------- 4) ana sayfanın küçük grafiği: dikey kaydırma yine sayfanın ----------
    ctx = new_ctx(br, {"width": 390, "height": 844}); page = ctx.new_page(); errs(page, 'ana')
    page.goto(base + "index.html"); page.wait_for_timeout(1500); page.evaluate(HELP); tc = Touch(ctx, page)
    page.evaluate("document.getElementById('home-chart').scrollIntoView({block:'center'})"); page.wait_for_timeout(250)
    b = page.locator('#home-chart').bounding_box(); sy0 = page.evaluate("scrollY")
    tc.drag((b['x'] + b['width'] * 0.5, b['y'] + b['height'] * 0.6), (b['x'] + b['width'] * 0.5, b['y'] + b['height'] * 0.6 - 200)); page.wait_for_timeout(400)
    if not page.evaluate("scrollY") > sy0 + 40: note("ana sayfa: küçük grafiğin üstünden sayfa kaymadı")
    if not page.evaluate("__st('home-chart').auto"): note("ana sayfa: sayfa kaydırması grafiğin ölçeğini değiştirdi")
    ctx.close()
    # ---------- 5) fare ----------
    ctx = new_ctx(br, {"width": 1280, "height": 860}, mobile=False); page = ctx.new_page(); errs(page, 'fare')
    page.goto(base + "grafik.html#BTCUSDT-1h"); page.wait_for_timeout(1600); page.evaluate(HELP); page.evaluate("__still()")
    cid = 'gr-chart'; S = lambda: page.evaluate("id => __st(id)", cid)
    scr = lambda pt: page.evaluate("([id, pt]) => __scr(id, pt)", [cid, pt]); ptat = lambda x, y: page.evaluate("([id, x, y]) => __pt(id, x, y)", [cid, x, y])
    B = page.evaluate("id => __box(id)", cid); X = lambda f: B['x'] + B['pw'] * f; Y = lambda f: B['y'] + B['top'] + B['ph'] * f
    page.evaluate("__pick('gr-chart').clearDrawings()")
    pick_tool(page, '#gr-tools', 't'); A, Bp = (X(0.3), Y(0.7)), (X(0.6), Y(0.3))
    page.mouse.move(*A); page.mouse.down(); page.mouse.move(*Bp, steps=10); page.mouse.up(); page.wait_for_timeout(60); s = S()
    if s['n'] != 1 or not near(scr(s['dr'][0]['b']), (ptat(*Bp)[2], Bp[1])): note(f"fare: sürükleyerek trend çizilmedi: {s['n']}")
    # tıklayıp tıklayıp
    pick_tool(page, '#gr-tools', 't'); A2, B2 = (X(0.2), Y(0.2)), (X(0.4), Y(0.5))
    page.mouse.click(*A2); page.mouse.move(*B2, steps=6); page.mouse.click(*B2); page.wait_for_timeout(60); s = S()
    if s['n'] != 2: note(f"fare: tıklayarak trend çizilmedi ({s['n']})")
    # seçili olmayanı doğrudan sürükle (önce seçimi bırak)
    page.mouse.click(X(0.9), Y(0.05)); page.wait_for_timeout(40)
    d = S()['dr'][0]; a, b = scr(d['a']), scr(d['b']); m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    page.mouse.move(*m); page.wait_for_timeout(30)
    cur = page.evaluate("__pick('gr-chart').cv.style.cursor")
    if cur != 'move': note(f"fare: çizimin üstünde imleç 'taşı' olmadı ({cur!r})")
    s0 = S(); page.mouse.down(); page.mouse.move(m[0] + 30, m[1] - 40, steps=8); page.mouse.up(); page.wait_for_timeout(40); s1 = S()
    a1 = scr(s1['dr'][0]['a'])
    if abs((a1[1] - a[1]) + 40) > 1.6 or abs(s1['off'] - s0['off']) > 1e-6: note(f"fare: çizim doğrudan sürüklenmedi ({a1[1] - a[1]:.1f})")
    if s1['sel'] != 0: note("fare: sürüklenen çizim seçili değil")
    page.keyboard.press('Delete'); page.wait_for_timeout(40)
    if S()['n'] != 1: note("fare: Delete seçili çizimi silmedi")
    page.keyboard.press('Control+z'); page.wait_for_timeout(40)
    if S()['n'] != 2: note("fare: Ctrl+Z silineni getirmedi")
    # fare: yazı ekle, çift tıkla düzenle
    pick_tool(page, '#gr-tools', 'txt'); page.mouse.click(X(0.5), Y(0.75)); page.wait_for_timeout(120)
    page.fill('#tx-sheet #tx-in', 'Not'); page.click("#tx-sheet [data-tx='ok']"); page.wait_for_timeout(80)
    page.mouse.click(X(0.9), Y(0.05)); page.wait_for_timeout(40)
    bx = page.evaluate("(() => { const c = __pick('gr-chart'), r = c.cv.getBoundingClientRect(), g = c._geo(c.drawings[c.drawings.length - 1]); return [g.box.x + g.box.w / 2 + r.left, g.box.y + g.box.h / 2 + r.top]; })()")
    page.mouse.dblclick(*bx); page.wait_for_timeout(150)
    if not page.evaluate("(() => { const d = document.getElementById('tx-sheet'); return !!(d && d.open); })()"): note("fare: yazıya çift tıklayınca düzenleme açılmadı")
    else: page.keyboard.press('Escape'); page.wait_for_timeout(80)
    if S()['dr'][-1].get('s') != 'Not': note("fare: vazgeçince yazı değişti")
    # fareyle gövdeden dikey sürükleme: grafik yukarı-aşağı kayar
    page.mouse.click(X(0.9), Y(0.05)); page.evaluate("__pick('gr-chart').resetView()")
    page.mouse.move(X(0.5), Y(0.5)); page.mouse.down(); page.mouse.move(X(0.52), Y(0.85), steps=10); page.mouse.up(); page.wait_for_timeout(40)
    if S()['auto']: note("fare: grafik dikey sürüklenince yukarı-aşağı kaymadı")
    shot(page, "fare-1.png")
    ctx.close()
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for x in problems: print(" ", x)
