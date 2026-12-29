#!/usr/bin/env python3
"""Telefon dokunuşlarını ve yeni grafik özelliklerini tarayıcıda dener:
- ana sayfadaki küçük grafiğin üstünden sayfa kaydırılır, grafik ölçeği bozulmaz
- grafik sayfası ve piyasa penceresinde bütün dokunuşlar grafiğin: fiyat ölçeği tek parmakla hemen ölçeklenir, sayfa kaymaz
- basılı tutup sürüklemek de çalışır; "Oto" düğmesi ve çift dokunuş otomatiğe döndürür
- elle ölçekte mumlar itilip boş alan açılır ama ekrandan tamamen kaybolmaz
- tam ekranda eksen hemen ölçeklenir; çıkış düğmesi hep görünür
- telefon yan çevrilince grafik tam ekran olur ve ekranın çoğunu alır
- logaritmik ve yüzde ölçek, izleme listesi, gösterge şablonları
Kullanım: python3 tools/check_touch.py <cikti-klasoru> [dil]"""
import sys, json, time, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
LANG = sys.argv[2] if len(sys.argv) > 2 else 'tr'
LOC = {'tr': 'tr-TR', 'ar': 'ar-SA', 'en': 'en-US', 'az': 'az-AZ', 'ru': 'ru-RU', 'de': 'de-DE'}
PORT = 8799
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
ST = """id => { const c = window.__cs.find(c => c.cv.id === id); if (!c || !c.L) return null; const L = c.L, d = c.data;
  let hi = -Infinity, lo = Infinity; for (let i = L.start; i <= L.end; i++) { if (d[i].h > hi) hi = d[i].h; if (d[i].l < lo) lo = d[i].l; }
  return { auto: c.autoY, yz: c.yZoom, ys: c.yShift, off: c.offset, full: c.full, ta: c.cv.style.touchAction, hi: L.hi, lo: L.lo, dhi: hi, dlo: lo, ym: L.ym, auto_r: c._autoR,
    pw: L.pw, mainH: L.mainH, ph: L.ph, h: c.cv.clientHeight, w: c.cv.clientWidth, n: d.length }; }"""

def new_ctx(br, vp, mobile=True):
    ctx = br.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1, locale=LOC.get(LANG, 'en-US'), timezone_id="Asia/Baku")
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(LANG)})}}catch(e){{}}")
    ctx.add_init_script(HOOK)
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
    return ctx

class Touch:
    def __init__(self, ctx, page): self.cdp = ctx.new_cdp_session(page); self.page = page
    def start(self, x, y): self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
    def move(self, x, y): self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]})
    def end(self): self.cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    def swipe(self, x, y, dx, dy, steps=12, hold=0.0):
        self.start(x, y)
        if hold: time.sleep(hold)
        for i in range(1, steps + 1): self.move(x + dx * i / steps, y + dy * i / steps); time.sleep(0.016)
        self.end(); self.page.wait_for_timeout(350)
    def tap(self, x, y): self.start(x, y); time.sleep(0.05); self.end(); self.page.wait_for_timeout(60)

def visible_in_viewport(page, sel):
    b = page.locator(sel).bounding_box(); vp = page.viewport_size
    return b and b['x'] >= -1 and b['y'] >= -1 and b['x'] + b['width'] <= vp['width'] + 1 and b['y'] + b['height'] <= vp['height'] + 1

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    def errs(page, tag):
        page.on("console", lambda m: m.type == "error" and 'WebSocket' not in m.text and '400' not in m.text and note(f"[{tag}] console: {m.text[:200]}"))
        page.on("pageerror", lambda e: note(f"[{tag}] PAGEERROR: {e}"))

    # ---------- 1) ana sayfa: fiyat ölçeğinin üstünden sayfayı kaydırmak grafiği bozmaz ----------
    ctx = new_ctx(br, {"width": 390, "height": 844}); page = ctx.new_page(); errs(page, 'ana')
    page.goto(base + "index.html"); page.wait_for_timeout(1500); tc = Touch(ctx, page)
    page.evaluate("document.getElementById('home-chart').scrollIntoView({block:'center'})"); page.wait_for_timeout(250)
    b = page.locator('#home-chart').bounding_box()
    for k, (fx, fy, dy) in enumerate([(0.97, 0.5, -220), (0.97, 0.6, 180), (0.5, 0.5, -200)]):
        sy0 = page.evaluate("scrollY")
        tc.swipe(b['x'] + b['width'] * fx, b['y'] + b['height'] * fy, 0, dy)
        s = page.evaluate(ST, 'home-chart')
        if abs(page.evaluate("scrollY") - sy0) < 40: note(f"ana sayfa: kaydırma {k} sayfayı kaydırmadı")
        if not s['auto'] or abs(s['yz'] - 1) > 1e-9: note(f"ana sayfa: kaydırma {k} fiyat ölçeğini değiştirdi: {s}")
        page.evaluate("document.getElementById('home-chart').scrollIntoView({block:'center'})"); page.wait_for_timeout(200); b = page.locator('#home-chart').bounding_box()
    # yatay kaydırma grafiği kaydırır, sayfayı değil
    sy0 = page.evaluate("scrollY"); off0 = page.evaluate(ST, 'home-chart')['off']
    tc.swipe(b['x'] + b['width'] * 0.4, b['y'] + b['height'] * 0.45, 150, 6)
    s = page.evaluate(ST, 'home-chart')
    if not s['off'] > off0 + 3: note(f"ana sayfa: yatay kaydırma grafiği kaydırmadı ({off0} -> {s['off']})")
    if abs(page.evaluate("scrollY") - sy0) > 4: note("ana sayfa: yatay kaydırma sayfayı oynattı")
    page.screenshot(path=str(OUT / "1-ana.png")); ctx.close()

    # ---------- 2) piyasa penceresi: aynı kural pencerenin içinde ----------
    ctx = new_ctx(br, {"width": 390, "height": 844}); page = ctx.new_page(); errs(page, 'piyasa')
    page.goto(base + "piyasa.html"); page.wait_for_timeout(1600); tc = Touch(ctx, page)
    btn = page.locator("[data-chart='BTCUSDT'], [data-open='BTCUSDT'], .asset [data-act='chart']").first
    if not btn.count(): btn = page.get_by_role('button', name='Grafik').first
    btn.click(); page.wait_for_timeout(1200)
    b = page.locator('#mk-chart').bounding_box()
    if b:
        tc.swipe(b['x'] + b['width'] - 18, b['y'] + b['height'] * 0.4, 0, 120)
        s = page.evaluate(ST, 'mk-chart')
        if s and (s['auto'] or s['yz'] < 1.2): note(f"piyasa penceresi: fiyat ölçeği tek parmakla ölçeklenmedi: {s}")
        page.screenshot(path=str(OUT / "2-piyasa.png"))
    else: note("piyasa penceresi açılmadı")
    ctx.close()

    # ---------- 3) grafik sayfası (dik telefon) ----------
    ctx = new_ctx(br, {"width": 390, "height": 844}); page = ctx.new_page(); errs(page, 'grafik')
    page.goto(base + "grafik.html#BTCUSDT-1h"); page.wait_for_timeout(1600); tc = Touch(ctx, page)
    s = page.evaluate(ST, 'gr-chart')
    if s['ta'] != 'none': note(f"grafik: sayfadayken bütün dokunuşlar grafiğin değil: {s['ta']}")
    b = page.locator('#gr-chart').bounding_box(); ax = b['x'] + b['width'] - 16; cy = b['y'] + b['height'] * 0.35
    sy0 = page.evaluate("scrollY")
    tc.swipe(ax, cy, 0, -120)
    s = page.evaluate(ST, 'gr-chart')
    if s['auto']: note(f"grafik: fiyat ölçeği tek parmakla (beklemeden) ölçeklenmedi: {s}")
    if abs(page.evaluate("scrollY") - sy0) > 4: note(f"grafik: fiyat ölçeğini sürüklerken sayfa kaydı ({sy0} -> {page.evaluate('scrollY')})")
    page.evaluate("window.__c.autoScale()")
    page.evaluate("scrollTo(0,0)"); page.wait_for_timeout(250); b = page.locator('#gr-chart').bounding_box(); ax = b['x'] + b['width'] - 16; cy = b['y'] + b['height'] * 0.35
    # basılı tut + sürükle: fiyat ölçeği değişir, sayfa kaymaz
    sy0 = page.evaluate("scrollY")
    tc.swipe(ax, cy, 0, 90, hold=0.45)
    s = page.evaluate(ST, 'gr-chart')
    if s['auto'] or abs(s['yz'] - 1) < 0.05: note(f"grafik: basılı tutup sürükleyince fiyat ölçeği değişmedi: {s}")
    if abs(page.evaluate("scrollY") - sy0) > 4: note("grafik: basılı tutup sürüklerken sayfa kaydı")
    if not s['auto_r']: note("grafik: elle ölçekte 'Oto' düğmesi çizilmedi")
    page.screenshot(path=str(OUT / "3a-elle-olcek.png"))
    # "Oto" düğmesine dokun: otomatiğe döner
    if s['auto_r']:
        A = s['auto_r']; tc.tap(b['x'] + A['x'] + A['w'] / 2, b['y'] + A['y'] + A['h'] / 2); page.wait_for_timeout(120)
        if not page.evaluate(ST, 'gr-chart')['auto']: note("grafik: 'Oto' düğmesi otomatik ölçeğe döndürmedi")
    # tekrar elle ölçek, sonra eksene çift dokunuş
    tc.swipe(ax, cy, 0, -80, hold=0.45)
    if page.evaluate(ST, 'gr-chart')['auto']: note("grafik: ikinci kez elle ölçeğe geçmedi")
    page.wait_for_timeout(400); tc.tap(ax, cy + 30); page.wait_for_timeout(90); tc.tap(ax, cy + 30); page.wait_for_timeout(150)
    if not page.evaluate(ST, 'gr-chart')['auto']: note("grafik: eksene çift dokunuş otomatiğe döndürmedi")
    # mumlar kaybolmaz: aşırı yukarı kaydırılmış elle ölçek
    page.evaluate("""(() => { const c = window.__c; c.fixY = { hi: c.L.th, lo: c.L.tl, m: c.L.ym }; c.autoY = false; c.yZoom = 1; c.yShift = (c.L.th - c.L.tl) * -40; c.draw(); c.draw(); })()""")
    s = page.evaluate(ST, 'gr-chart')
    span = s['hi'] - s['lo']; overlap = min(s['hi'], s['dhi']) - max(s['lo'], s['dlo'])
    if overlap < min(span, s['dhi'] - s['dlo']) * 0.095: note(f"grafik: elle ölçekte mumlar ekrandan çıktı: görünüm {s['lo']:.0f}-{s['hi']:.0f}, mumlar {s['dlo']:.0f}-{s['dhi']:.0f}")
    page.evaluate("(() => { const c = window.__c; c.yShift = (c.L.th - c.L.tl) * 40; c.draw(); c.draw(); })()")
    s = page.evaluate(ST, 'gr-chart'); span = s['hi'] - s['lo']; overlap = min(s['hi'], s['dhi']) - max(s['lo'], s['dlo'])
    if overlap < min(span, s['dhi'] - s['dlo']) * 0.095: note(f"grafik: elle ölçekte mumlar ekrandan (aşağı) çıktı: görünüm {s['lo']:.0f}-{s['hi']:.0f}, mumlar {s['dlo']:.0f}-{s['dhi']:.0f}")
    page.screenshot(path=str(OUT / "3b-mumlar-kaybolmaz.png"))
    page.evaluate("window.__c.autoScale()")
    # aşırı büyütme sınırı: mumlar çizgiye dönmez
    tc.swipe(ax, cy, 0, 600, steps=20, hold=0.45)
    s = page.evaluate(ST, 'gr-chart')
    if s['yz'] > 12.01: note(f"grafik: dikey ölçek sınırı yok: {s['yz']}")
    page.evaluate("window.__c.autoScale()")
    # dik tam ekran: çıkış düğmesi ekranda, eksen hemen ölçeklenir
    page.click("#gr-tools [data-act='full']"); page.wait_for_timeout(400)
    s = page.evaluate(ST, 'gr-chart')
    if not s['full'] or s['ta'] != 'none': note(f"grafik: tam ekranda dokunma ayarı değişmedi: {s}")
    if not visible_in_viewport(page, "#gr-tools [data-act='full']"): note("grafik: dik tam ekranda çıkış düğmesi ekranın dışında")
    b = page.locator('#gr-chart').bounding_box()
    tc.swipe(b['x'] + b['width'] - 16, b['y'] + b['height'] * 0.35, 0, 70)
    if page.evaluate(ST, 'gr-chart')['auto']: note("grafik: tam ekranda eksenden sürükleyince ölçeklenmedi")
    page.screenshot(path=str(OUT / "3c-dik-tamekran.png"))
    page.click("#gr-tools [data-act='full']"); page.wait_for_timeout(300)
    if page.evaluate(ST, 'gr-chart')['ta'] != 'none': note("grafik: tam ekrandan çıkınca dokunuşlar grafikte kalmadı")
    page.evaluate("window.__c.autoScale()")
    # --- log ve yüzde ölçek ---
    for ym in ['log', 'pct', 'lin']:
        page.evaluate(f"AD.appSettings.set({{ ymode: '{ym}' }})"); page.wait_for_timeout(200)
        s = page.evaluate(ST, 'gr-chart')
        if s['ym'] != ym: note(f"ölçek türü uygulanmadı: {ym} -> {s['ym']}")
        rt = page.evaluate("(() => { const L = window.__c.L, p = (L.hi * 0.7 + L.lo * 0.3); return Math.abs(L.pOf(L.yOf(p)) - p) / p; })()")
        if rt > 1e-9: note(f"ölçek {ym}: fiyat ↔ konum dönüşümü tutarsız ({rt})")
        if ym != 'lin': page.screenshot(path=str(OUT / f"3d-olcek-{ym}.png"))
    # log ölçekte basılı tut + sürükle, sonra türü değiştir: elle ölçek sıfırlanır
    page.evaluate("AD.appSettings.set({ ymode: 'log' })"); page.wait_for_timeout(150)
    b = page.locator('#gr-chart').bounding_box(); tc.swipe(b['x'] + b['width'] - 16, b['y'] + b['height'] * 0.35, 0, 80, hold=0.45)
    if page.evaluate(ST, 'gr-chart')['auto']: note("log ölçekte elle ölçeğe geçmedi")
    page.evaluate("AD.appSettings.set({ ymode: 'lin' })"); page.wait_for_timeout(150)
    if not page.evaluate(ST, 'gr-chart')['auto']: note("ölçek türü değişince elle ölçek sıfırlanmadı")
    # ayar penceresinde ölçek türü düğmeleri
    page.click("#gr-tools [data-act='set']"); page.wait_for_timeout(250)
    page.click("#app-sheet button[data-k='ymode'][data-v='pct']"); page.wait_for_timeout(150)
    if page.evaluate(ST, 'gr-chart')['ym'] != 'pct': note("ayar penceresinden yüzde ölçek seçilemedi")
    page.screenshot(path=str(OUT / "3e-ayarlar.png"))
    page.click("#app-sheet button[data-k='ymode'][data-v='lin']"); page.keyboard.press('Escape'); page.wait_for_timeout(200)
    # --- izleme listesi (telefonda açılır pencere) ---
    page.click('#gr-wl-btn'); page.wait_for_timeout(500)
    if not page.evaluate("document.getElementById('gr-wl').open"): note("izleme listesi açılmadı")
    n = page.locator('#gr-wl-list .wl-row').count()
    if n != 6: note(f"izleme listesinde 6 sembol yok: {n}")
    if page.locator('#gr-wl-list .wl-p .num').count() < 5: note("izleme listesinde fiyatlar gelmedi")
    page.screenshot(path=str(OUT / "3f-izleme-listesi.png"))
    page.click("#gr-wl-list [data-s='ETHUSDT']"); page.wait_for_timeout(1300)
    if page.inner_text('#gr-sym') != 'ETH/USDT': note("izleme listesinden sembol değişmedi")
    if page.evaluate("document.getElementById('gr-wl').open"): note("telefonda sembol seçince liste kapanmadı")
    page.click('#gr-sym-btn'); page.wait_for_timeout(400)
    page.fill('#gr-q', 'doge'); page.wait_for_timeout(150)
    page.click("#gr-sym-list [data-star='DOGEUSDT']"); page.wait_for_timeout(150)
    saved = page.evaluate("JSON.parse(localStorage.getItem('ad.wl') || '[]')")
    if 'DOGEUSDT' not in saved: note(f"yıldız sembolü listeye eklemedi: {saved}")
    page.screenshot(path=str(OUT / "3g-yildiz.png"))
    page.keyboard.press('Escape'); page.wait_for_timeout(200)
    page.click('#gr-wl-btn'); page.wait_for_timeout(400)
    page.click("#gr-wl-list [data-wlx='XRPUSDT']"); page.wait_for_timeout(150)
    saved = page.evaluate("JSON.parse(localStorage.getItem('ad.wl') || '[]')")
    if 'XRPUSDT' in saved or len(saved) != 6: note(f"listeden çıkarma çalışmadı: {saved}")
    page.keyboard.press('Escape'); page.wait_for_timeout(200)
    # --- gösterge şablonları ---
    sts = lambda: page.evaluate("window.__c.studies.map(s => s.type)")
    before = sts()
    page.click("#gr-tools [data-act='ind']"); page.wait_for_timeout(300)
    page.click('#ind-sheet .lib-tpl > summary'); page.wait_for_timeout(150)
    page.click("#ind-sheet [data-tact='apply'][data-tid='b:mom']"); page.wait_for_timeout(200)
    if sorted(sts()) != sorted(['vol', 'ema', 'rsi', 'macd']): note(f"hazır şablon uygulanmadı: {sts()}")
    page.screenshot(path=str(OUT / "3h-sablon.png"))
    page.click("#ind-sheet [data-tact='undo']"); page.wait_for_timeout(200)
    if sts() != before: note(f"şablon geri alınamadı: {before} -> {sts()}")
    page.click("#ind-sheet [data-tact='apply'][data-tid='b:volat']"); page.wait_for_timeout(150)
    page.fill('#tpl-name', 'Benim düzenim'); page.click('#ind-sheet .tpl-save button'); page.wait_for_timeout(200)
    tpl = page.evaluate("JSON.parse(localStorage.getItem('ad.ind.tpl') || '[]')")
    if len(tpl) != 1 or tpl[0]['name'] != 'Benim düzenim' or sorted(x['type'] for x in tpl[0]['list']) != sorted(['vol', 'bb', 'atr']): note(f"şablon kaydedilmedi: {tpl}")
    page.click("#ind-sheet [data-tact='apply'][data-tid='b:trend']"); page.wait_for_timeout(150)
    if tpl: page.click(f"#ind-sheet .tpl-name[data-tid='{tpl[0]['id']}']"); page.wait_for_timeout(150)
    if sorted(sts()) != sorted(['vol', 'bb', 'atr']): note(f"kayıtlı şablon uygulanmadı: {sts()}")
    if tpl:
        page.click(f"#ind-sheet .tpl-del[data-tid='{tpl[0]['id']}']"); page.wait_for_timeout(100)
        if not page.evaluate("JSON.parse(localStorage.getItem('ad.ind.tpl') || '[]').length"): note("şablon tek dokunuşta silindi (onay yok)")
        page.click(f"#ind-sheet .tpl-del[data-tid='{tpl[0]['id']}']"); page.wait_for_timeout(100)
        if page.evaluate("JSON.parse(localStorage.getItem('ad.ind.tpl') || '[]').length"): note("şablon silinmedi")
    page.keyboard.press('Escape'); page.wait_for_timeout(150)
    ctx.close()

    # ---------- 4) yan çevrilmiş telefon: kendiliğinden tam ekran, grafik ekranın çoğunu alır ----------
    for vp in [{"width": 844, "height": 390}, {"width": 667, "height": 375}]:
        ctx = new_ctx(br, vp); page = ctx.new_page(); errs(page, f"yatay{vp['width']}")
        page.goto(base + "grafik.html#BTCUSDT-1h"); page.wait_for_timeout(1600)
        full = page.evaluate("document.getElementById('gr-card').classList.contains('is-full')")
        if not full: note(f"yatay {vp['width']}: grafik kendiliğinden tam ekran olmadı")
        s = page.evaluate(ST, 'gr-chart')
        if s['h'] < vp['height'] * 0.72: note(f"yatay {vp['width']}: grafik yüksekliği az: {s['h']} / {vp['height']}")
        if s['mainH'] < s['h'] * 0.5: note(f"yatay {vp['width']}: fiyat penceresi ezildi: {s['mainH']} / {s['h']}")
        if not visible_in_viewport(page, "#gr-tools [data-act='full']"): note(f"yatay {vp['width']}: çıkış düğmesi görünmüyor")
        top = page.locator('.term-top').bounding_box()
        if top['height'] > 48: note(f"yatay {vp['width']}: üst çubuk tek satır değil: {top['height']}")
        more = page.locator('.ch-legend .lg-tog')
        if more.count() and more.get_attribute('aria-expanded') != 'false': note(f"yatay {vp['width']}: gösterge satırları daralmadı")
        page.screenshot(path=str(OUT / f"4-yatay-{vp['width']}.png"))
        # elle çıkınca tam ekran zorlanmaz; dik tutunca normal sayfa
        page.click("#gr-tools [data-act='full']"); page.wait_for_timeout(300)
        if page.evaluate("document.getElementById('gr-card').classList.contains('is-full')"): note(f"yatay {vp['width']}: tam ekrandan çıkılamadı")
        s = page.evaluate(ST, 'gr-chart')
        if s['h'] > vp['height']: note(f"yatay {vp['width']}: tam ekran dışında grafik ekrandan uzun: {s['h']}")
        page.set_viewport_size({"width": vp['height'], "height": vp['width']}); page.wait_for_timeout(400)
        page.set_viewport_size(vp); page.wait_for_timeout(500)
        if not page.evaluate("document.getElementById('gr-card').classList.contains('is-full')"): note(f"yatay {vp['width']}: tekrar yan çevirince tam ekran olmadı")
        page.set_viewport_size({"width": vp['height'], "height": vp['width']}); page.wait_for_timeout(500)
        if page.evaluate("document.getElementById('gr-card').classList.contains('is-full')"): note(f"yatay {vp['width']}: dik tutunca tam ekrandan çıkmadı")
        page.screenshot(path=str(OUT / f"4-dik-geri-{vp['width']}.png"))
        ctx.close()

    # ---------- 5) masaüstü: izleme listesi grafiğin yanında açık kalır; fareyle eksen sürükleme hemen ölçekler ----------
    ctx = new_ctx(br, {"width": 1366, "height": 860}, mobile=False); page = ctx.new_page(); errs(page, 'masaustu')
    page.goto(base + "grafik.html#BTCUSDT-1h"); page.wait_for_timeout(1500)
    w0 = page.evaluate(ST, 'gr-chart')['w']
    page.click('#gr-wl-btn'); page.wait_for_timeout(500)
    inline = page.evaluate("(() => { const d = document.getElementById('gr-wl'); return d.open && d.classList.contains('inline'); })()")
    if not inline: note("masaüstü: izleme listesi yan sütun olarak açılmadı")
    w1 = page.evaluate(ST, 'gr-chart')['w']
    if not w1 < w0 - 200: note(f"masaüstü: grafik liste için daralmadı: {w0} -> {w1}")
    page.click("#gr-wl-list [data-s='SOLUSDT']"); page.wait_for_timeout(1300)
    if page.inner_text('#gr-sym') != 'SOL/USDT': note("masaüstü: listeden sembol değişmedi")
    if not page.evaluate("document.getElementById('gr-wl').open"): note("masaüstü: sembol seçince yan liste kapandı")
    page.screenshot(path=str(OUT / "5-masaustu-liste.png"))
    page.reload(); page.wait_for_timeout(1500)
    if not page.evaluate("document.getElementById('gr-wl').open"): note("masaüstü: yenileyince yan liste geri gelmedi")
    page.click("#gr-tools [data-act='full']"); page.wait_for_timeout(300)
    if page.evaluate("document.getElementById('gr-wl').open"): note("masaüstü: tam ekranda yan liste açık kaldı")
    page.keyboard.press('Escape'); page.wait_for_timeout(300)
    if page.evaluate("document.getElementById('gr-card').classList.contains('is-full')"): note("masaüstü: Esc ile tam ekrandan çıkılamadı")
    page.wait_for_timeout(200)
    if not page.evaluate("document.getElementById('gr-wl').open"): note("masaüstü: tam ekrandan çıkınca yan liste geri gelmedi")
    b = page.locator('#gr-chart').bounding_box()
    page.mouse.move(b['x'] + b['width'] - 20, b['y'] + b['height'] * 0.3); page.mouse.down(); page.mouse.move(b['x'] + b['width'] - 20, b['y'] + b['height'] * 0.3 + 90, steps=6); page.mouse.up(); page.wait_for_timeout(150)
    s = page.evaluate(ST, 'gr-chart')
    if s['auto']: note("masaüstü: fareyle eksen sürükleyince ölçeklenmedi")
    if s['auto_r']:
        A = s['auto_r']; page.mouse.click(b['x'] + A['x'] + A['w'] / 2, b['y'] + A['y'] + A['h'] / 2); page.wait_for_timeout(120)
        if not page.evaluate(ST, 'gr-chart')['auto']: note("masaüstü: 'Oto' düğmesine tıklayınca otomatiğe dönmedi")
    page.click('#gr-wl .sheet-close'); page.wait_for_timeout(300)
    if page.evaluate("document.getElementById('gr-wl').open"): note("masaüstü: yan liste kapanmadı")
    ctx.close()
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for p in problems: print(" ", p)
