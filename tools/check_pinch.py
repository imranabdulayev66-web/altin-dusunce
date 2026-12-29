#!/usr/bin/env python3
"""İki parmakla yakınlaştırma / uzaklaştırma ve fare tekerleği: grafik "saçma yere" gitmesin.
Gerçek parmak hareketleri tarayıcıya dokunma olayı olarak gönderilir (CDP). Denetlenenler:
- geçmişteyken iki parmakla açınca parmakların ortasındaki mum yerinde kalır;
- en son mumdayken (canlı uç) sağ kenar sabit kalır, küçültünce sağda boşluk açılmaz;
- iki parmakla birlikte kaydırınca grafik parmakları birebir izler;
- ilk parmak birkaç piksel kaydıktan sonra ikinci parmak değince de yakınlaşır (sayfa kaymaz);
- iki parmaktan biri kalkınca sıçrama olmaz, kalan parmakla kaydırma sürer;
- fiyat ölçeğinin üstünde iki parmak: fiyat ölçeği yakınlaşır, zaman ölçeği değişmez;
- önceki dokunuştan kalmış (kalkışı kaçmış) bir kayıt tek parmak kaydırmayı bozmaz;
- sayfa gerçekten kaymaya başladıktan sonra değen ikinci parmak sayfayı bozmaz (ana sayfanın küçük grafiği);
- fare tekerleği imlecin altındaki mumu yerinde tutar.
Kullanım: python3 tools/check_pinch.py"""
import sys, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
PORT = 8792
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m); print('  !', m)
HOOK = """(() => { let ad;
  Object.defineProperty(window, 'AD', { configurable: true, get() { return ad; }, set(v) { ad = v; if (!v || v.__hooked) return; Object.defineProperty(v, '__hooked', { value: 1 }); let C;
    Object.defineProperty(v, 'Chart', { configurable: true, enumerable: true, get() { return C; },
      set(K) { const W = function (a, b) { const c = new K(a, b); window.__c = c; return c; }; W.prototype = K.prototype; C = W; } }); } }); })()"""
ST = "() => { const c = window.__c, L = c.L; return { sp: c.space, off: c.offset, yz: c.yZoom, auto: c.autoY, sy: scrollY, ptr: c.ptr.size }; }"
FI = "([x]) => window.__c._fIdx(x)"
# CDP: touchStart = basılan, touchMove = kımıldayan, touchEnd = kalkan noktalar (id ile eşleşir; boş liste hepsini kaldırır)
def send(cdp, page, typ, pts):
    cdp.send('Input.dispatchTouchEvent', {'type': typ, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in pts]}); page.wait_for_timeout(16)

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for full in [False, True]:
        tag = 'tam ekran' if full else 'sayfa içi'
        c = br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, device_scale_factor=2, timezone_id='Asia/Baku')
        c.add_init_script("try{localStorage.setItem('ad.lang','tr')}catch(e){}"); c.add_init_script(HOOK)
        c.route("**/*binance*/**", mock_api.handle); c.route("**/api.alternative.me/**", mock_api.handle)
        p = c.new_page(); p.on('pageerror', lambda e, t=tag: note(f"[{t}] PAGEERROR: {e}"))
        p.goto(base + "grafik.html#BTCUSDT-1h"); p.wait_for_timeout(1600)
        if full: p.click("#gr-tools [data-act='full']"); p.wait_for_timeout(500)
        cdp = c.new_cdp_session(p)
        r = p.evaluate("(() => { const q = window.__c.cv.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; })()")
        cx, cy = r['x'] + r['w'] * 0.42, r['y'] + min(r['h'] * 0.32, 200)
        lx = cx - r['x']
        def at(off=None):
            p.evaluate("(o) => { const c = window.__c; c.resetView(); if (o != null) { c.offset = o; c.draw(); } }", off); p.wait_for_timeout(80)
        st = lambda: p.evaluate(ST)
        # 1) geçmişteyken açma: ortadaki mum yerinde
        at(120); s0, f0 = st(), p.evaluate(FI, [lx])
        send(cdp, p, 'touchStart', [(0, (cx - 30, cy)), (1, (cx + 30, cy))])
        for k in range(1, 13): send(cdp, p, 'touchMove', [(0, (cx - 30 - 5 * k, cy)), (1, (cx + 30 + 5 * k, cy))])
        send(cdp, p, 'touchEnd', []); p.wait_for_timeout(120); s1, f1 = st(), p.evaluate(FI, [lx])
        if not s1['sp'] > s0['sp'] * 2.5: note(f"[{tag}] iki parmakla açınca yakınlaşmadı: {s0['sp']} → {s1['sp']}")
        if abs(f1 - f0) > 0.15: note(f"[{tag}] parmakların ortasındaki mum kaydı: {f0:.2f} → {f1:.2f}")
        # kapama: yine ortadaki mum yerinde
        s0, f0 = st(), p.evaluate(FI, [lx])
        send(cdp, p, 'touchStart', [(0, (cx - 90, cy)), (1, (cx + 90, cy))])
        for k in range(1, 13): send(cdp, p, 'touchMove', [(0, (cx - 90 + 6 * k, cy)), (1, (cx + 90 - 6 * k, cy))])
        send(cdp, p, 'touchEnd', []); p.wait_for_timeout(120); s1, f1 = st(), p.evaluate(FI, [lx])
        if not s1['sp'] < s0['sp'] * 0.4: note(f"[{tag}] iki parmakla kapatınca uzaklaşmadı: {s0['sp']} → {s1['sp']}")
        if abs(f1 - f0) > 0.15: note(f"[{tag}] kapatırken ortadaki mum kaydı: {f0:.2f} → {f1:.2f}")
        # 2) canlı uçta: sağ kenar sabit, küçültünce sağda boşluk yok
        at(); s0 = st()
        send(cdp, p, 'touchStart', [(0, (cx - 90, cy)), (1, (cx + 90, cy))])
        for k in range(1, 13): send(cdp, p, 'touchMove', [(0, (cx - 90 + 6 * k, cy)), (1, (cx + 90 - 6 * k, cy))])
        send(cdp, p, 'touchEnd', []); p.wait_for_timeout(120); s1 = st()
        if not s1['sp'] < s0['sp']: note(f"[{tag}] canlı uçta küçülmedi")
        if abs(s1['off'] - s0['off']) > 0.6: note(f"[{tag}] canlı uçta sağ kenar kaydı (sağda boşluk açıldı): {s0['off']:.2f} → {s1['off']:.2f}")
        # 3) iki parmakla birlikte kaydırma: parmakları birebir izler
        at(60); s0 = st()
        send(cdp, p, 'touchStart', [(0, (cx - 50, cy)), (1, (cx + 50, cy))])
        for k in range(1, 13): send(cdp, p, 'touchMove', [(0, (cx - 50 + 8 * k, cy)), (1, (cx + 50 + 8 * k, cy))])
        send(cdp, p, 'touchEnd', []); p.wait_for_timeout(120); s1 = st()
        want = 96 / s0['sp']
        if abs((s1['off'] - s0['off']) - want) > 0.3 or abs(s1['sp'] - s0['sp']) > 0.01: note(f"[{tag}] iki parmakla kaydırma parmakları izlemedi: {s1['off'] - s0['off']:.2f} mum (beklenen {want:.2f})")
        # 4) ilk parmak biraz kaydıktan sonra ikinci parmak
        at(60); s0 = st()
        send(cdp, p, 'touchStart', [(0, (cx - 40, cy))])
        for k in range(1, 4): send(cdp, p, 'touchMove', [(0, (cx - 40, cy + 3 * k))])
        send(cdp, p, 'touchStart', [(1, (cx + 40, cy - 6))])
        for k in range(1, 13): send(cdp, p, 'touchMove', [(0, (cx - 40 - 6 * k, cy + 9 + k)), (1, (cx + 40 + 6 * k, cy - 6 - k))])
        send(cdp, p, 'touchEnd', []); p.wait_for_timeout(120); s1 = st()
        if not s1['sp'] > s0['sp'] * 2: note(f"[{tag}] önce bir parmak kayınca iki parmakla yakınlaşmadı: {s0['sp']} → {s1['sp']}")
        if abs(s1['sy'] - s0['sy']) > 1: note(f"[{tag}] iki parmak sırasında sayfa kaydı: {s0['sy']} → {s1['sy']}")
        # 5) biri kalkınca: sıçrama yok, kalan parmakla kaydırma sürer
        at(60)
        send(cdp, p, 'touchStart', [(0, (cx - 50, cy)), (1, (cx + 50, cy))])
        for k in range(1, 7): send(cdp, p, 'touchMove', [(0, (cx - 50 - 5 * k, cy)), (1, (cx + 50 + 5 * k, cy))])
        m = st()
        send(cdp, p, 'touchEnd', [(1, (cx + 80, cy))])
        a = st()
        for k in range(1, 7): send(cdp, p, 'touchMove', [(0, (cx - 80 + 10 * k, cy))])
        b = st(); send(cdp, p, 'touchEnd', []); p.wait_for_timeout(80)
        if abs(a['off'] - m['off']) > 0.05: note(f"[{tag}] bir parmak kalkınca grafik sıçradı: {a['off'] - m['off']:.2f} mum")
        if abs((b['off'] - a['off']) - 60 / a['sp']) > 0.3: note(f"[{tag}] kalan parmakla kaydırma sürmedi: {b['off'] - a['off']:.2f} (beklenen {60 / a['sp']:.2f})")
        # 6) fiyat ölçeğinde iki parmak
        at(); s0 = st(); ax = r['x'] + r['w'] - 22
        send(cdp, p, 'touchStart', [(0, (ax, cy - 30)), (1, (ax, cy + 30))])
        for k in range(1, 11): send(cdp, p, 'touchMove', [(0, (ax, cy - 30 - 6 * k)), (1, (ax, cy + 30 + 6 * k))])
        send(cdp, p, 'touchEnd', []); p.wait_for_timeout(120); s1 = st()
        if not (s1['yz'] < 0.6 and not s1['auto']): note(f"[{tag}] fiyat ölçeğinde iki parmak fiyatı yakınlaştırmadı: yZoom {s1['yz']:.3f} oto {s1['auto']}")
        if abs(s1['sp'] - s0['sp']) > 0.01: note(f"[{tag}] fiyat ölçeğinde iki parmak zaman ölçeğini değiştirdi")
        # 7) kaybolmuş eski kayıt
        at(); p.evaluate("window.__c.ptr.set(999, { x: 5, y: 5 })"); s0 = st()
        send(cdp, p, 'touchStart', [(0, (cx, cy))])
        for k in range(1, 9): send(cdp, p, 'touchMove', [(0, (cx + 10 * k, cy))])
        s1 = st(); send(cdp, p, 'touchEnd', []); p.wait_for_timeout(80)
        if abs(s1['sp'] - s0['sp']) > 0.01: note(f"[{tag}] eski dokunuş kaydı tek parmağı iki parmak sandırdı: ölçek {s0['sp']} → {s1['sp']}")
        if not s1['off'] > s0['off'] + 5: note(f"[{tag}] eski kayıt varken tek parmak kaydırmadı")
        if p.evaluate("window.__c.ptr.size") != 0: note(f"[{tag}] dokunuş bitince kayıt kaldı")
        print(tag, 'tamam')
        c.close()
    # 8) sayfa kaymaya başladıktan sonra değen ikinci parmak (ana sayfanın küçük grafiği: orada dikey kaydırma sayfanındır)
    c = br.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, device_scale_factor=2, timezone_id='Asia/Baku')
    c.add_init_script("try{localStorage.setItem('ad.lang','tr')}catch(e){}"); c.add_init_script(HOOK)
    c.route("**/*binance*/**", mock_api.handle); c.route("**/api.alternative.me/**", mock_api.handle)
    p = c.new_page(); p.on('pageerror', lambda e: note(f"[ana] PAGEERROR: {e}"))
    p.goto(base + "index.html"); p.wait_for_timeout(1500)
    p.evaluate("document.getElementById('home-chart').scrollIntoView({block:'center'})"); p.wait_for_timeout(250)
    cdp = c.new_cdp_session(p)
    r = p.evaluate("(() => { const q = window.__c.cv.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; })()")
    cx, cy = r['x'] + r['w'] * 0.45, r['y'] + r['h'] * 0.55
    s0 = p.evaluate(ST)
    send(cdp, p, 'touchStart', [(0, (cx, cy + 60))])
    for k in range(1, 9): send(cdp, p, 'touchMove', [(0, (cx, cy + 60 - 12 * k))])
    send(cdp, p, 'touchStart', [(1, (cx + 60, cy - 30))])
    for k in range(1, 6): send(cdp, p, 'touchMove', [(0, (cx, cy - 36 - 6 * k)), (1, (cx + 60 + 8 * k, cy - 30 - 6 * k))])
    send(cdp, p, 'touchEnd', []); p.wait_for_timeout(250); s1 = p.evaluate(ST)
    if not s1['sy'] > s0['sy'] + 40: note(f"[ana] dikey kaydırma sayfayı kaydırmadı: {s0['sy']} → {s1['sy']}")
    if abs(s1['sp'] - s0['sp']) > 0.01: note("[ana] sayfa kayarken değen ikinci parmak grafiği yakınlaştırdı")
    print('ana sayfa tamam')
    c.close()
    # 9) fare tekerleği: imlecin altındaki mum yerinde
    c = br.new_context(viewport={"width": 1280, "height": 860}); c.add_init_script(HOOK)
    c.route("**/*binance*/**", mock_api.handle); c.route("**/api.alternative.me/**", mock_api.handle)
    p = c.new_page(); p.goto(base + "grafik.html#BTCUSDT-1h"); p.wait_for_timeout(1500)
    p.evaluate("(() => { const c = window.__c; c.offset = 150; c.draw(); })()")
    r = p.evaluate("(() => { const q = window.__c.cv.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; })()")
    mx, my = r['x'] + r['w'] * 0.35, r['y'] + r['h'] * 0.3
    f0, sp0 = p.evaluate(FI, [mx - r['x']]), p.evaluate("window.__c.space")
    p.mouse.move(mx, my); p.mouse.click(mx, my); p.wait_for_timeout(100)
    p.mouse.wheel(0, -400); p.wait_for_timeout(250)
    f1, sp1 = p.evaluate(FI, [mx - r['x']]), p.evaluate("window.__c.space")
    if not sp1 > sp0: note(f"tekerlek yakınlaştırmadı: {sp0} → {sp1}")
    if abs(f1 - f0) > 0.2: note(f"tekerlekte imlecin altındaki mum kaydı: {f0:.2f} → {f1:.2f}")
    print('fare tekerleği tamam')
    c.close()
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for x in problems: print(" ", x)
