#!/usr/bin/env python3
"""Çizimlerin üstüne metin ve pozisyon hesabı (risk / lot) tarayıcıda denenir (grafik sayfası, ziyaretçi):
Metin: dikdörtgende seçiliyken ortada "+" düğmesi, basınca metin penceresi ("Metin ekle"), kayıt, metne basınca düzenleme
       ("Metni düzenle", "Metni kaldır"), çubuktaki T düğmesi, çift tık, yazı boyutu ayarı, geri al, yenileyince korunma,
       metin yokken çizimin dışında kalan yere basınca seçim, telefonda dokunarak ekleme; Fibonacci gibi araçlarda T yok.
Pozisyon: kırmızı alana basınca pencere (fiyatlar hazır), kasa + risk ($ / %) → lot, stopta kayıp, hedefte kazanç; kaydedince çizimde;
       stop sürüklenince riskten hesapta risk aynı kalır (lot değişir), lottan hesapta risk değişir; fiyatları elle yazma, ters fiyatla
       yön değişimi, hatalı fiyatta uyarı, yeni pozisyon son ayarla gelir, 1 lotun birimi sembole göre saklanır, ziyaretçide demo bölümü yok;
       sayı yazımı (1.550,81 / 1550.81 / 100.000).
Kullanım: python3 tools/check_lbl.py <cikti-klasoru|"">"""
import sys, json, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
from drawkit import HOOK, HELP, Touch, pick_tool
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
PORT = 8815

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{PORT}/grafik.html#ETHUSDT-1h"
problems = []
def note(m): problems.append(m)
def shot(page, name):
    if OUT: page.screenshot(path=str(OUT / name))

def new_ctx(br, vp, mobile=False, lang='tr'):
    ctx = br.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1)
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lang','{lang}')}}catch(e){{}}")
    ctx.add_init_script(HOOK)
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
    return ctx
def errs(page, tag):
    page.on("pageerror", lambda e: note(f"[{tag}] sayfa hatası: {e}"))
    page.on("console", lambda m: m.type == "error" and 'ERR_' not in m.text and 'WebSocket connection' not in m.text and note(f"[{tag}] konsol: {m.text[:160]}"))
def load(page, url=URL):
    if page.url == url: page.reload()                              # aynı adrese (#) gitmek sayfayı yenilemez
    else: page.goto(url)
    page.wait_for_timeout(1500); page.evaluate(HELP); page.evaluate("__still()")

ST = "() => __st('gr-chart')"
LAST = "() => __st('gr-chart').dr.slice(-1)[0]"
def plot_pt(page, fx, fy):
    b = page.evaluate("__box('gr-chart')"); return b['x'] + b['pw'] * fx, b['y'] + b['top'] + b['ph'] * fy
def scr(page, i, k):            # i. çizimin k. noktasının sayfadaki yeri
    return page.evaluate("([i, k]) => { const c = __pick('gr-chart'), r = c.cv.getBoundingClientRect(), d = c.drawings[i], s = c._scr(d.pts[k], !!d.tm); return [s.x + r.left, s.y + r.top]; }", [i, k])
def knob(page, i, k):           # pozisyonun tutma noktası (0 giriş, 1 hedef, 2 stop: girişin hizasında)
    return page.evaluate("([i, k]) => { const c = __pick('gr-chart'), r = c.cv.getBoundingClientRect(), d = c.drawings[i], h = c._handles(d, c._geo(d)).find(q => q.k === k); return [h.x + r.left, h.y + r.top]; }", [i, k])
def lblpt(page, i):              # metnin (yoksa "+" düğmesinin) sayfadaki yeri
    return page.evaluate("i => { const c = __pick('gr-chart'), r = c.cv.getBoundingClientRect(), d = c.drawings[i], q = c._lbl(d, c._geo(d)); return d.s ? [q.cx + r.left, q.cy + r.top] : [q.plus.x + r.left, q.plus.y + r.top]; }", i)
def tx_open(page): return page.evaluate("!!(document.getElementById('tx-sheet') && document.getElementById('tx-sheet').open)")
def pos_open(page): return page.evaluate("!!(document.getElementById('pos-sheet') && document.getElementById('pos-sheet').open)")
CALC = "d => { const s = d.type === 'long' ? 1 : -1; return AD.posCalc(s, d.pts[0][1], d.pts[1][1], d.pts[2][1], d.z); }"

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

    # ================= metin (fare) =================
    ctx = new_ctx(br, {"width": 1366, "height": 820}); page = ctx.new_page(); errs(page, 'metin'); load(page)
    # sayı yazımı
    nums = page.evaluate("['1.550,81', '1550.81', '100.000', '0,123', '0.123', '1.234.567', '106.000,5', '-12,5'].map(v => AD.parseNum(v))")
    if nums != [1550.81, 1550.81, 100000, 0.123, 0.123, 1234567, 106000.5, -12.5]: note(f"sayı yazımı yanlış okunuyor: {nums}")
    pick_tool(page, '#gr-tools', 'rect')
    x0, y0 = plot_pt(page, 0.35, 0.3); x1, y1 = plot_pt(page, 0.52, 0.5)
    page.mouse.move(x0, y0); page.mouse.down(); page.mouse.move(x1, y1, steps=8); page.mouse.up(); page.wait_for_timeout(150)
    st = page.evaluate(ST)
    if st['n'] != 1 or st['sel'] != 0: note(f"metin: dikdörtgen çizilip seçilmedi ({st['n']}, {st['sel']})")
    px, py = lblpt(page, 0); (ax, ay), (bx, by) = scr(page, 0, 0), scr(page, 0, 1)
    if abs(px - (ax + bx) / 2) > 1 or abs(py - (ay + by) / 2) > 1: note(f"metin: '+' düğmesi dikdörtgenin ortasında değil ({px:.0f},{py:.0f})")
    hit = page.evaluate("([x, y]) => __hitAt('gr-chart', x, y)", [px, py])
    if not hit or hit.get('part') != 'lbl': note(f"metin: '+' düğmesine dokunuş metin parçası sayılmıyor ({hit})")
    if page.is_hidden(".dr-bar [data-dr='edit']"): note("metin: seçim çubuğunda T (metin) düğmesi yok")
    shot(page, 'lbl-1-plus.png')
    page.mouse.click(px, py); page.wait_for_timeout(200)
    if not tx_open(page): note("metin: '+' düğmesine basınca pencere açılmadı")
    else:
        if page.text_content('#tx-title') != 'Metin ekle': note(f"metin: pencere başlığı {page.text_content('#tx-title')!r}")
        if not page.is_hidden('#tx-sheet [data-tx="rm"]'): note("metin: yeni metinde 'Metni kaldır' görünüyor")
        page.fill('#tx-in', 'Destek bölgesi'); page.keyboard.press('Enter'); page.wait_for_timeout(150)
    d = page.evaluate(LAST)
    if d.get('s') != 'Destek bölgesi': note(f"metin: kaydedilmedi ({d.get('s')!r})")
    if page.evaluate(ST)['sel'] != 0: note("metin: kaydedince çizim seçili kalmadı")
    # yenileyince korunur
    load(page)
    if page.evaluate(LAST).get('s') != 'Destek bölgesi': note("metin: yenileyince kayboldu")
    # metne basınca: önce seçilir, sonra düzenlenir
    px, py = lblpt(page, 0)
    page.mouse.click(px, py); page.wait_for_timeout(120)
    if page.evaluate(ST)['sel'] != 0: note("metin: metne basınca çizim seçilmedi")
    if tx_open(page): note("metin: seçili değilken metne basınca hemen pencere açıldı")
    page.mouse.click(px, py); page.wait_for_timeout(200)
    if not tx_open(page): note("metin: seçili çizimin metnine basınca pencere açılmadı")
    else:
        if page.text_content('#tx-title') != 'Metni düzenle': note(f"metin: düzenleme başlığı {page.text_content('#tx-title')!r}")
        if page.input_value('#tx-in') != 'Destek bölgesi': note("metin: pencerede eski metin yok")
        if page.is_hidden('#tx-sheet [data-tx="rm"]'): note("metin: 'Metni kaldır' düğmesi yok")
        page.fill('#tx-in', 'Destek\nalım bölgesi'); page.click('#tx-sheet [data-tx="ok"]'); page.wait_for_timeout(150)
    if page.evaluate(LAST).get('s') != 'Destek\nalım bölgesi': note("metin: düzenleme kaydedilmedi")
    # yazı boyutu: ayarlarda (metni varken)
    page.click(".dr-bar [data-dr='set']"); page.wait_for_timeout(120)
    if not page.locator(".dr-set [data-st='ts']").count(): note("metin: ayarlarda yazı boyutu yok")
    else:
        page.click(".dr-set [data-st='ts'][data-v='3']"); page.wait_for_timeout(80)
        if page.evaluate(LAST).get('ts') != 3: note(f"metin: büyük yazı boyutu kaydedilmedi ({page.evaluate(LAST).get('ts')})")
        h3 = page.evaluate("() => { const c = __pick('gr-chart'), d = c.drawings[0]; return c._lbl(d, c._geo(d)).h; }")
        page.click(".dr-set [data-st='ts'][data-v='1']"); page.wait_for_timeout(80)
        h1 = page.evaluate("() => { const c = __pick('gr-chart'), d = c.drawings[0]; return c._lbl(d, c._geo(d)).h; }")
        if not h3 > h1: note(f"metin: yazı boyutu metni büyütmüyor ({h1} / {h3})")
    page.keyboard.press('Escape'); page.wait_for_timeout(60)
    shot(page, 'lbl-2-text.png')
    # kaldır: metin gider, çizim kalır; geri al metni geri getirir
    page.evaluate("__pick('gr-chart').select(0)"); page.wait_for_timeout(60)
    px, py = lblpt(page, 0); page.mouse.click(px, py); page.wait_for_timeout(200)
    page.click('#tx-sheet [data-tx="rm"]'); page.wait_for_timeout(120)
    st = page.evaluate(ST)
    if st['n'] != 1 or st['dr'][0].get('s'): note(f"metin: 'Metni kaldır' çizimi sildi ya da metin kaldı ({st['n']}, {st['dr'][0].get('s') if st['n'] else ''})")
    page.keyboard.press('Control+z'); page.wait_for_timeout(100)
    if page.evaluate(LAST).get('s') != 'Destek\nalım bölgesi': note("metin: geri al metni geri getirmedi")
    # trend çizgisi: çift tık metin penceresi açar; metin çizginin üstünde, çizgiyle aynı açıda
    page.evaluate("__pick('gr-chart').select(-1)")
    pick_tool(page, '#gr-tools', 't')
    a = plot_pt(page, 0.1, 0.8); b2 = plot_pt(page, 0.28, 0.6)
    page.mouse.move(*a); page.mouse.down(); page.mouse.move(*b2, steps=8); page.mouse.up(); page.wait_for_timeout(150)
    page.evaluate("document.activeElement && document.activeElement.blur && document.activeElement.blur()"); page.wait_for_timeout(50); page.evaluate("__pick('gr-chart').select(-1)")
    mx, my = (a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2
    page.mouse.dblclick(mx, my); page.wait_for_timeout(250)
    if not tx_open(page): note("metin: çizgiye çift tıklayınca pencere açılmadı")
    else: page.fill('#tx-in', 'Yükselen trend'); page.keyboard.press('Enter'); page.wait_for_timeout(150)
    q = page.evaluate("() => { const c = __pick('gr-chart'), d = c.drawings[c.drawings.length - 1]; const g = c._lbl(d, c._geo(d)); return { s: d.s, ang: g.ang, cy: g.cy }; }")
    if q['s'] != 'Yükselen trend': note(f"metin: çizginin metni kaydedilmedi ({q['s']!r})")
    import math
    exp = math.atan2(b2[1] - a[1], b2[0] - a[0])
    if abs(q['ang'] - exp) > 0.05: note(f"metin: çizginin metni çizgiyle aynı açıda değil ({q['ang']:.2f} / {exp:.2f})")
    if not q['cy'] - page.evaluate("__box('gr-chart')")['y'] < my - page.evaluate("__box('gr-chart')")['y']: note("metin: çizginin metni çizginin üstünde değil")
    # Fibonacci: metin düğmesi yok
    pick_tool(page, '#gr-tools', 'fib')
    a = plot_pt(page, 0.6, 0.3); b2 = plot_pt(page, 0.75, 0.6)
    page.mouse.move(*a); page.mouse.down(); page.mouse.move(*b2, steps=8); page.mouse.up(); page.wait_for_timeout(150)
    if not page.is_hidden(".dr-bar [data-dr='edit']"): note("metin: Fibonacci seçiliyken T düğmesi görünüyor")
    shot(page, 'lbl-3-line.png')
    ctx.close()

    # ================= metin (telefon) =================
    ctx = new_ctx(br, {"width": 390, "height": 844}, mobile=True); page = ctx.new_page(); errs(page, 'metin telefon'); load(page)
    tc = Touch(ctx, page)
    pick_tool(page, '#gr-tools', 'rect')
    a = plot_pt(page, 0.25, 0.45); b2 = plot_pt(page, 0.7, 0.68)          # üstteki favori çubuğunun altından başla
    tc.drag(a, b2, steps=10); page.wait_for_timeout(200)
    if page.evaluate(ST)['sel'] != 0: note("telefon: dikdörtgen çizilip seçilmedi"); ctx.close(); br.close(); srv.shutdown(); print("\n".join(problems)); sys.exit(1)
    px, py = lblpt(page, 0); tc.tap(px, py); page.wait_for_timeout(250)
    if not tx_open(page): note("telefon: '+' düğmesine dokununca pencere açılmadı")
    else: page.fill('#tx-in', 'Hedef bölge'); page.click('#tx-sheet [data-tx="ok"]'); page.wait_for_timeout(150)
    if page.evaluate(LAST).get('s') != 'Hedef bölge': note("telefon: metin kaydedilmedi")
    shot(page, 'lbl-4-phone.png')
    ctx.close()

    # ================= pozisyon hesabı =================
    ctx = new_ctx(br, {"width": 1366, "height": 820}); page = ctx.new_page(); errs(page, 'pozisyon'); load(page)
    pick_tool(page, '#gr-tools', 'long')
    cx, cy = plot_pt(page, 0.55, 0.45); page.mouse.click(cx, cy); page.wait_for_timeout(200)
    d = page.evaluate(LAST)
    if d['type'] != 'long' or 'z' in d: note(f"pozisyon: ilk pozisyon hazır ayarla geldi ya da konmadı ({d})")
    e, tp, sl = d['pts'][0][1], d['pts'][1][1], d['pts'][2][1]
    if page.is_hidden(".dr-bar [data-dr='calc']"): note("pozisyon: seçim çubuğunda hesap düğmesi yok")
    if not page.is_hidden(".dr-bar [data-dr='edit']"): note("pozisyon: pozisyonda T düğmesi görünüyor")
    # kırmızı alana basınca pencere
    ex, ey = scr(page, 0, 0); sx, sy = scr(page, 0, 2)
    hit = page.evaluate("([x, y]) => __hitAt('gr-chart', x, y)", [ex + 40, (ey + sy) / 2])
    if not hit or hit.get('part') != 'risk': note(f"pozisyon: kırmızı alan ayrı parça değil ({hit})")
    page.mouse.click(ex + 40, (ey + sy) / 2); page.wait_for_timeout(250)
    if not pos_open(page): note("pozisyon: kırmızı alana basınca pencere açılmadı"); ctx.close(); br.close(); srv.shutdown(); print("\n".join(problems)); sys.exit(1)
    vals = page.evaluate("['e', 'sl', 'tp'].map(k => AD.parseNum(document.querySelector('#pos-sheet [data-p=\"' + k + '\"]').value))")
    for v, w, nm in zip(vals, (e, sl, tp), ('giriş', 'stop', 'hedef')):
        if abs(v - w) > max(0.011, w * 1e-6): note(f"pozisyon: penceredeki {nm} fiyatı çizimdekiyle aynı değil ({v} / {w})")
    if not page.is_hidden('#pos-sheet .pos-demo'): note("pozisyon: ziyaretçide demo hesap bölümü görünüyor")
    if 'ETH' not in page.text_content('#pos-sheet .pos-csl'): note(f"pozisyon: birim yazısında ETH yok ({page.text_content('#pos-sheet .pos-csl')!r})")
    # kasa + %1 risk
    page.fill('#pos-sheet [data-p="a"]', '100.000'); page.click('#pos-sheet [data-u="%"]'); page.fill('#pos-sheet [data-p="r"]', '1'); page.wait_for_timeout(100)
    out = page.inner_text('#pos-sheet .pos-out')
    exp_units = 1000 / (e - sl)
    lot_txt = page.evaluate("v => AD.lotTxt(v)", exp_units)
    if lot_txt not in out: note(f"pozisyon: lot {lot_txt} yazmıyor ({out!r})")
    if '1.000' not in out: note(f"pozisyon: stopta kayıp $1.000 yazmıyor ({out!r})")
    shot(page, 'pos-1-dialog.png')
    page.click('#pos-sheet [data-pos="ok"]'); page.wait_for_timeout(150)
    if pos_open(page): note("pozisyon: Kaydet pencereyi kapatmadı")
    d = page.evaluate(LAST)
    if d.get('z') != {'m': 'r', 'u': '%', 'r': 1, 'a': 100000, 'cs': 1}: note(f"pozisyon: ayar çizime yazılmadı ({d.get('z')})")
    c1 = page.evaluate(CALC, d)
    if abs(c1['risk'] - 1000) > 1e-6 or abs(c1['units'] - exp_units) > 1e-9: note(f"pozisyon: hesap yanlış ({c1})")
    # stopu sürükle: riskten hesapta risk aynı, lot değişir
    page.evaluate("__pick('gr-chart').select(0)"); page.wait_for_timeout(60)
    sx, sy = knob(page, 0, 2)
    page.mouse.move(sx, sy); page.mouse.down(); page.mouse.move(sx, sy + 40, steps=6); page.mouse.up(); page.wait_for_timeout(120)
    d2 = page.evaluate(LAST); c2 = page.evaluate(CALC, d2)
    if not d2['pts'][2][1] < sl or abs(d2['pts'][0][1] - d['pts'][0][1]) > 1e-9: note("pozisyon: yalnızca stop sürüklenmedi")
    if abs(c2['risk'] - 1000) > 1e-6: note(f"pozisyon: riskten hesapta stop sürüklenince risk değişti ({c2['risk']})")
    if not c2['units'] < c1['units']: note(f"pozisyon: stop uzaklaşınca lot küçülmedi ({c1['units']} / {c2['units']})")
    shot(page, 'pos-2-drag.png')
    # lottan risk: 5 lot; stop sürüklenince risk değişir
    page.click(".dr-bar [data-dr='calc']"); page.wait_for_timeout(200)
    page.click('#pos-sheet [data-m="q"]'); page.fill('#pos-sheet [data-p="q"]', '5'); page.wait_for_timeout(80)
    page.click('#pos-sheet [data-pos="ok"]'); page.wait_for_timeout(120)
    d3 = page.evaluate(LAST); c3 = page.evaluate(CALC, d3)
    if abs(c3['units'] - 5) > 1e-9 or abs(c3['risk'] - 5 * (d3['pts'][0][1] - d3['pts'][2][1])) > 1e-6: note(f"pozisyon: lottan hesap yanlış ({c3})")
    sx, sy = knob(page, 0, 2)
    page.mouse.move(sx, sy); page.mouse.down(); page.mouse.move(sx, sy - 25, steps=6); page.mouse.up(); page.wait_for_timeout(120)
    d4 = page.evaluate(LAST); c4 = page.evaluate(CALC, d4)
    if abs(c4['units'] - 5) > 1e-9 or not c4['risk'] < c3['risk']: note(f"pozisyon: lottan hesapta stop yaklaşınca risk azalmadı ({c3['risk']} / {c4['risk']})")
    # fiyatları elle yaz: 1550,81 / 1542 / 1595,14
    page.click(".dr-bar [data-dr='calc']"); page.wait_for_timeout(200)
    page.fill('#pos-sheet [data-p="e"]', '1550,81'); page.fill('#pos-sheet [data-p="sl"]', '1542'); page.fill('#pos-sheet [data-p="tp"]', '1595.14')
    page.click('#pos-sheet [data-m="r"]'); page.click('#pos-sheet [data-u="$"]'); page.fill('#pos-sheet [data-p="r"]', '100'); page.wait_for_timeout(80)
    out = page.inner_text('#pos-sheet .pos-out')
    if page.evaluate("v => AD.lotTxt(v)", 100 / 8.81) not in out: note(f"pozisyon: elle fiyatta lot yanlış ({out!r})")
    page.click('#pos-sheet [data-pos="ok"]'); page.wait_for_timeout(120)
    d5 = page.evaluate(LAST)
    if [round(q[1], 2) for q in d5['pts']] != [1550.81, 1595.14, 1542.0]: note(f"pozisyon: elle yazılan fiyatlar çizime geçmedi ({d5['pts']})")
    # ters fiyat: kısa pozisyona döner
    page.click(".dr-bar [data-dr='calc']"); page.wait_for_timeout(200)
    page.fill('#pos-sheet [data-p="sl"]', '1560'); page.fill('#pos-sheet [data-p="tp"]', '1500'); page.wait_for_timeout(60)
    if 'Kısa' not in page.text_content('#pos-sheet .pos-side'): note("pozisyon: ters fiyatta yön 'Kısa' yazmıyor")
    page.click('#pos-sheet [data-pos="ok"]'); page.wait_for_timeout(120)
    if page.evaluate(LAST)['type'] != 'short': note("pozisyon: ters fiyatla kaydedince kısa pozisyon olmadı")
    # hatalı fiyat: uyarı, kaydetmez
    page.click(".dr-bar [data-dr='calc']"); page.wait_for_timeout(200)
    page.fill('#pos-sheet [data-p="tp"]', '1570'); page.wait_for_timeout(60)
    page.click('#pos-sheet [data-pos="ok"]'); page.wait_for_timeout(120)
    if not pos_open(page): note("pozisyon: hatalı fiyatla pencere kapandı")
    elif 'farklı yanlarında' not in page.text_content('#pos-sheet .pos-err'): note(f"pozisyon: hatalı fiyat uyarısı yok ({page.text_content('#pos-sheet .pos-err')!r})")
    page.click('#pos-sheet [data-pos="no"]'); page.wait_for_timeout(80)
    if page.evaluate(LAST)['pts'][1][1] != 1500: note("pozisyon: hatalı fiyat çizime yazıldı")
    # yeni pozisyon son ayarla gelir
    page.keyboard.press('Escape'); page.wait_for_timeout(40)
    pick_tool(page, '#gr-tools', 'long')
    cx, cy = plot_pt(page, 0.3, 0.5); page.mouse.click(cx, cy); page.wait_for_timeout(200)
    z = page.evaluate(LAST).get('z')
    if not z or z.get('m') != 'r' or z.get('r') != 100 or z.get('u') != '$': note(f"pozisyon: yeni pozisyon son ayarla gelmedi ({z})")
    # 1 lot = 100 PAXG: sembole göre saklanır
    load(page, f"http://127.0.0.1:{PORT}/grafik.html#PAXGUSDT-1h"); load(page, f"http://127.0.0.1:{PORT}/grafik.html#PAXGUSDT-1h")
    pick_tool(page, '#gr-tools', 'long')
    cx, cy = plot_pt(page, 0.5, 0.5); page.mouse.click(cx, cy); page.wait_for_timeout(200)
    page.click(".dr-bar [data-dr='calc']"); page.wait_for_timeout(200)
    if 'PAXG' not in page.text_content('#pos-sheet .pos-csl'): note("pozisyon: PAXG biriminde yazmıyor")
    page.fill('#pos-sheet [data-p="cs"]', '100'); page.wait_for_timeout(60)
    page.click('#pos-sheet [data-pos="ok"]'); page.wait_for_timeout(120)
    if page.evaluate("JSON.parse(localStorage.getItem('ad.pos.cs') || '{}')") != {'PAXG': 100}: note(f"pozisyon: 1 lotun birimi saklanmadı ({page.evaluate('localStorage.getItem(\"ad.pos.cs\")')})")
    pick_tool(page, '#gr-tools', 'short')
    cx, cy = plot_pt(page, 0.3, 0.5); page.mouse.click(cx, cy); page.wait_for_timeout(200)
    if (page.evaluate(LAST).get('z') or {}).get('cs') != 100: note("pozisyon: yeni PAXG pozisyonu 1 lot = 100 ile gelmedi")
    shot(page, 'pos-3-paxg.png')
    ctx.close()

    # ================= dillerde pencere =================
    for lang in ['en', 'ar', 'zh', 'az']:
        ctx = new_ctx(br, {"width": 1280, "height": 800}, lang=lang); page = ctx.new_page(); errs(page, 'dil ' + lang); load(page)
        pick_tool(page, '#gr-tools', 'long')
        cx, cy = plot_pt(page, 0.5, 0.45); page.mouse.click(cx, cy); page.wait_for_timeout(200)
        page.click(".dr-bar [data-dr='calc']"); page.wait_for_timeout(200)
        txt = page.inner_text('#pos-sheet')
        if 'pos.' in txt or 'pt.' in txt: note(f"[{lang}] pozisyon penceresinde çevrilmemiş anahtar: {txt[:120]!r}")
        page.fill('#pos-sheet [data-p="r"]', '50'); page.wait_for_timeout(60)
        if not page.inner_text('#pos-sheet .pos-out').strip(): note(f"[{lang}] sonuç boş")
        if lang == 'ar': shot(page, 'pos-4-ar.png')
        ctx.close()
    br.close()
srv.shutdown()
print("\n".join(problems) if problems else "Sorun yok.")
sys.exit(1 if problems else 0)
