#!/usr/bin/env python3
"""Sahip modundaki fiyat alarmı ve çoklu grafiği tarayıcıda dener (grafik sayfası):
Alarm: zil düğmesi, pencere (sembol ve şimdiki fiyat hazır), yukarı / aşağı yön, kaydetme, grafikte kesik çizgi, düğmede sayı,
       fiyat gelince çalma (uyarı kutusu, "çalanlar" listesi, çizgi kalkar), silme, fiyat yazımı (106.000,5), yatay çizgiden alarm,
       yenileyince korunma, bildirim izni yazısı; sahip değilken düğme yok.
Çoklu grafik: menü (8 düzen), geniş ekranda yan yana ve 2x2, ekranı doldurma, küçük grafikte sembol ve zaman dilimi değişimi,
       aynı sembolde çizimlerin ortak olması, yenileyince düzenin korunması, tek grafiğe dönüş, telefonda alt alta, küçük grafikte tam ekran;
       sahip değilken kayıtlı düzen açılmaz.
Gerçek sahip kodu kullanılmaz. Kullanım: python3 tools/check_sahip.py <cikti-klasoru|"">"""
import sys, json, re, hashlib, secrets, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
from drawkit import HOOK, HELP
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
PORT = 8812
CODE = "Test_" + secrets.token_urlsafe(15)
HASH = hashlib.sha256(("ad-owner:" + CODE).encode()).hexdigest()
base_cfg = (ROOT / 'assets' / 'js' / 'config.js').read_text(encoding='utf-8')
cfg = re.sub(r'(owner\s*:\s*\{\s*hash\s*:\s*")[0-9a-f]*(")', lambda m: m.group(1) + HASH + m.group(2), base_cfg)
assert HASH in cfg

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{PORT}/grafik.html#BTCUSDT-1h"
problems = []
def note(m): problems.append(m)
def shot(page, name):
    if OUT: page.screenshot(path=str(OUT / name))

def new_ctx(br, vp, owner=True, mobile=False, pre=None):
    ctx = br.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1)
    ctx.add_init_script("try{localStorage.setItem('ad.lang','tr')}catch(e){}")
    if owner: ctx.add_init_script(f"try{{localStorage.setItem('ad.owner', {json.dumps(CODE)})}}catch(e){{}}")
    if pre: ctx.add_init_script(pre)
    ctx.add_init_script(HOOK)
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
    ctx.route("**/assets/js/config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=cfg))
    return ctx

def errs(page, tag):
    page.on("pageerror", lambda e: note(f"[{tag}] sayfa hatası: {e}"))
    page.on("console", lambda m: m.type == "error" and 'ERR_' not in m.text and 'WebSocket connection' not in m.text and note(f"[{tag}] konsol: {m.text[:160]}"))

def load(page):
    page.goto(URL); page.wait_for_timeout(1600); page.evaluate(HELP)

LAST = "() => { const c = __pick('gr-chart'); return c.data[c.data.length - 1].c; }"
ALS = "JSON.parse(localStorage.getItem('ad.alerts') || '[]')"
LINES = "id => __pick(id).ov.lines.map(l => l.price)"

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

    # ---------------- sahip değil ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 800}, owner=False, pre="try{localStorage.setItem('ad.mc', JSON.stringify({n:4,c:[]}))}catch(e){}")
    page = ctx.new_page(); errs(page, 'ziyaretçi'); load(page)
    for a in ('x-al', 'x-mc'):
        if page.locator(f"#gr-tools [data-act='{a}']").count(): note(f"ziyaretçi: '{a}' düğmesi görünüyor")
    if page.locator(".mc-card:not([hidden])").count(): note("ziyaretçi: kayıtlı çoklu grafik düzeni açıldı")
    ctx.close()

    # ---------------- alarm (fare) ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 800}); ctx.grant_permissions(['notifications'], origin=f"http://127.0.0.1:{PORT}")
    page = ctx.new_page(); errs(page, 'alarm'); load(page)
    px = page.evaluate(LAST)
    page.click("#gr-tools [data-act='x-al']"); page.wait_for_timeout(200)
    if not page.evaluate("!!(document.getElementById('al-sheet') && document.getElementById('al-sheet').open)"): note("alarm: pencere açılmadı"); ctx.close(); br.close(); srv.shutdown(); print("\n".join(problems)); sys.exit(1)
    cur = page.text_content("#al-sheet .al-cur")
    if 'BTC/USDT' not in cur: note(f"alarm: pencerede sembol yok ({cur!r})")
    v0 = page.input_value("#al-sheet .al-p")
    if abs(page.evaluate("v => AD.alerts.parsePrice(v)", v0) - px) > px * 1e-6 + 0.01: note(f"alarm: hazır fiyat şimdiki fiyat değil ({v0} / {px})")
    if 'açık' not in (page.text_content("#al-sheet .al-perm") or ''): note("alarm: bildirim izni verilmişken 'açık' yazmıyor")
    # yukarı alarm
    up = round(px * 1.02, 2); dn = round(px * 0.97, 2)
    page.fill("#al-sheet .al-p", str(up)); page.wait_for_timeout(50)
    if 'üstüne' not in page.text_content("#al-sheet .al-dir"): note(f"alarm: yukarı yön yazısı yok ({page.text_content('#al-sheet .al-dir')!r})")
    page.fill("#al-sheet .al-n", "direnç"); page.click("#al-sheet .al-go"); page.wait_for_timeout(150)
    # aşağı alarm (Türkçe yazımla)
    tr = page.evaluate("v => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)", dn)
    page.fill("#al-sheet .al-p", tr); page.wait_for_timeout(50)
    if 'altına' not in page.text_content("#al-sheet .al-dir"): note(f"alarm: aşağı yön yazısı yok ({tr})")
    page.click("#al-sheet .al-go"); page.wait_for_timeout(150)
    A = page.evaluate(ALS)
    if len(A) != 2: note(f"alarm: 2 alarm kaydedilmedi ({A})")
    else:
        u = [a for a in A if a['dir'] == 'up']; d = [a for a in A if a['dir'] == 'dn']
        if not u or abs(u[0]['p'] - up) > 0.011 or u[0].get('note') != 'direnç': note(f"alarm: yukarı alarm yanlış {u}")
        if not d or abs(d[0]['p'] - dn) > 0.011: note(f"alarm: aşağı alarm yanlış (Türkçe yazım?) {d}")
    if page.locator("#al-sheet .al-rows .al-row").count() != 2: note("alarm: listede 2 alarm yok")
    shot(page, "al-1-pencere.png")
    # yanlış fiyat
    page.fill("#al-sheet .al-p", "abc"); page.click("#al-sheet .al-go"); page.wait_for_timeout(80)
    if len(page.evaluate(ALS)) != 2 or 'Geçerli' not in page.text_content("#al-sheet .al-dir"): note("alarm: yanlış fiyat kabul edildi ya da uyarı yok")
    page.click("#al-sheet .sheet-close"); page.wait_for_timeout(100)
    L = page.evaluate(LINES, 'gr-chart')
    if len(L) != 2: note(f"alarm: grafikte 2 alarm çizgisi yok ({L})")
    btn = page.locator("#gr-tools [data-act='x-al']")
    if 'has' not in (btn.get_attribute('class') or '') or btn.get_attribute('data-n') != '2': note("alarm: zil düğmesinde alarm sayısı yok")
    # fiyat yazımı
    for s_, want in (("106.000,5", 106000.5), ("106000", 106000), ("106.000", 106000), ("1,25", 1.25), ("0,000123", 0.000123)):
        got = page.evaluate("v => AD.alerts.parsePrice(v)", s_)
        if abs(got - want) > 1e-9: note(f"alarm: '{s_}' fiyatı {got} okundu ({want} olmalı)")
    # çalma
    page.evaluate("p => AD.alerts.tick('BTCUSDT', p)", up + 1); page.wait_for_timeout(150)
    A = page.evaluate(ALS); hit = [a for a in A if a.get('hit')]
    if len(hit) != 1 or hit[0]['dir'] != 'up': note(f"alarm: fiyat gelince yukarı alarm çalmadı {A}")
    pops = page.locator(".al-pops .al-pop")
    if pops.count() != 1 or 'üstüne çıktı' not in pops.first.text_content(): note("alarm: ekranda uyarı çıkmadı")
    if len(page.evaluate(LINES, 'gr-chart')) != 1: note("alarm: çalan alarmın çizgisi kalkmadı")
    shot(page, "al-2-caldi.png")
    page.click(".al-pops .al-px"); page.wait_for_timeout(60)
    if page.locator(".al-pops .al-pop").count(): note("alarm: uyarı kapatılamadı")
    # aynı fiyatta yeniden çalmaz
    page.evaluate("p => AD.alerts.tick('BTCUSDT', p)", up + 2); page.wait_for_timeout(60)
    if page.locator(".al-pops .al-pop").count(): note("alarm: çalmış alarm yeniden çaldı")
    # pencerede "çalanlar", silme
    page.click("#gr-tools [data-act='x-al']"); page.wait_for_timeout(150)
    if 'Çalan' not in page.text_content("#al-sheet .al-body"): note("alarm: 'Çalan alarmlar' listesi yok")
    page.click("#al-sheet [data-al-del]"); page.wait_for_timeout(100)
    if [a for a in page.evaluate(ALS) if not a.get('hit')]: note("alarm: × alarmı silmedi")
    page.click("#al-sheet [data-al-clear]"); page.wait_for_timeout(100)
    if page.evaluate(ALS): note("alarm: 'Temizle' çalanları silmedi")
    page.click("#al-sheet .sheet-close"); page.wait_for_timeout(100)
    # yatay çizgiden alarm
    page.evaluate("""() => { const c = __pick('gr-chart'), k = c.data[c.data.length - 5]; c.setDrawings([{ type: 'h', pts: [[k.t, k.h]], tm: 1 }]); c.select(0); }""")
    page.wait_for_timeout(150)
    ab = page.locator("#gr-cv .dr-bar [data-dr='alarm']")
    if ab.count() == 0 or ab.is_hidden(): note("alarm: yatay çizgi seçiliyken zil düğmesi yok")
    else:
        hp = page.evaluate("() => __pick('gr-chart').drawings[0].pts[0][1]")
        ab.click(); page.wait_for_timeout(150)
        v = page.evaluate("v => AD.alerts.parsePrice(v)", page.input_value("#al-sheet .al-p"))
        if abs(v - hp) > max(0.011, hp * 1e-6): note(f"alarm: yatay çizgiden açılan pencerede çizginin fiyatı yok ({v} / {hp})")
        page.click("#al-sheet .al-go"); page.wait_for_timeout(120); page.click("#al-sheet .sheet-close")
    page.evaluate("() => { const c = __pick('gr-chart'); c.select(0); }"); page.wait_for_timeout(80)
    page.evaluate("() => __pick('gr-chart').setDrawings([{ type: 'rect', pts: [[__pick('gr-chart').data[10].t, 1], [__pick('gr-chart').data[20].t, 2]], tm: 1 }])")
    page.evaluate("() => __pick('gr-chart').select(0)"); page.wait_for_timeout(100)
    if page.locator("#gr-cv .dr-bar [data-dr='alarm']").is_visible(): note("alarm: dikdörtgende zil düğmesi görünüyor")
    # yenileyince korunur (sahte veride seriler farklı olabildiği için fiyattan uzak bir alarmla)
    page.evaluate("() => AD.alerts.list().forEach(a => AD.alerts.remove(a.id))")
    page.evaluate("p => AD.alerts.add('BTCUSDT', p, p / 5)", round(px * 5, 2))
    page.reload(); page.wait_for_timeout(1600); page.evaluate(HELP)
    if len(page.evaluate(ALS)) != 1 or len(page.evaluate(LINES, 'gr-chart')) != 1: note("alarm: yenileyince alarm / çizgi korunmadı")
    ctx.close()

    # ---------------- çoklu grafik (geniş ekran) ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 800}); page = ctx.new_page(); errs(page, 'çoklu'); load(page)
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(120)
    if page.locator("#mc-menu [data-mcl]").count() != 8: note("çoklu: menüde 8 düzen yok")
    shot(page, "mc-0-menu.png")
    page.click("#mc-menu [data-mcl='2']"); page.wait_for_timeout(1500)
    cards = page.locator(".mc-card:not([hidden])")
    if cards.count() != 1: note(f"çoklu: 2 grafikte 1 küçük grafik yok ({cards.count()})")
    if not page.evaluate("document.querySelector('.term-row').classList.contains('mcl-2')"): note("çoklu: düzen sınıfı yok")
    n2 = page.evaluate("__pick('mc-chart-2') ? __pick('mc-chart-2').data.length : -1")
    if n2 <= 0: note("çoklu: küçük grafik veri yüklemedi")
    if page.input_value(".mc-card[data-mc='2'] .mc-iv") != '4h' or page.input_value(".mc-card[data-mc='2'] .mc-sym") != 'BTCUSDT': note("çoklu: küçük grafik varsayılanı (aynı sembol, 4 saat) değil")
    a = page.locator("#gr-card").bounding_box(); b = page.locator(".mc-card[data-mc='2']").bounding_box()
    if abs(a['y'] - b['y']) > 2 or b['x'] < a['x'] + a['width'] - 2: note(f"çoklu: iki grafik yan yana değil {a} {b}")
    if abs(a['height'] - b['height']) > 2: note(f"çoklu: iki grafiğin boyu eşit değil ({a['height']} / {b['height']})")
    if a['y'] + a['height'] > 800 + 1 or a['height'] < 400: note(f"çoklu: grafikler ekranı doldurmuyor ya da taşıyor ({a})")
    cvh = page.evaluate("document.getElementById('gr-cv').getBoundingClientRect().height")
    if cvh < 250: note(f"çoklu: ana grafiğin tuvali çok küçük ({cvh})")
    shot(page, "mc-1-iki.png")
    # 4 grafik: 2x2
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(100); page.click("#mc-menu [data-mcl='4']"); page.wait_for_timeout(1700)
    if page.locator(".mc-card:not([hidden])").count() != 3: note("çoklu: 4 grafikte 3 küçük grafik yok")
    bx = [page.locator(sel).bounding_box() for sel in ("#gr-card", ".mc-card[data-mc='2']", ".mc-card[data-mc='3']", ".mc-card[data-mc='4']")]
    if not (abs(bx[0]['y'] - bx[1]['y']) < 2 and abs(bx[2]['y'] - bx[3]['y']) < 2 and bx[2]['y'] > bx[0]['y'] + bx[0]['height'] - 2): note(f"çoklu: 4 grafik 2x2 değil {bx}")
    if bx[3]['y'] + bx[3]['height'] > 800 + 1: note("çoklu: 4 grafik ekrandan taşıyor")
    ivs = [page.input_value(f".mc-card[data-mc='{i}'] .mc-iv") for i in (2, 3, 4)]
    if ivs != ['4h', '15m', '1d']: note(f"çoklu: küçük grafiklerin zaman dilimleri {ivs}")
    shot(page, "mc-2-dort.png")
    # sembol ve zaman dilimi değişimi
    page.select_option(".mc-card[data-mc='3'] .mc-sym", "ETHUSDT"); page.wait_for_timeout(1200)
    page.select_option(".mc-card[data-mc='3'] .mc-iv", "1h"); page.wait_for_timeout(1200)
    if page.evaluate("__pick('mc-chart-3').data.length") <= 0: note("çoklu: sembol değişince veri gelmedi")
    cfg2 = page.evaluate("JSON.parse(localStorage.getItem('ad.mc'))")
    if cfg2.get('n') != 4 or (cfg2.get('c') or [None, {}])[1].get('s') != 'ETHUSDT' or cfg2['c'][1].get('iv') != '1h': note(f"çoklu: düzen saklanmadı {cfg2}")
    # aynı sembolde çizim ortak: ana grafik BTC, 2. grafik BTC 4h
    page.evaluate("""() => { const c = __pick('gr-chart'), k = c.data[c.data.length - 8]; c._add({ type: 'h', pts: [[k.t, k.c]], tm: 1 }); }""")
    page.wait_for_timeout(150)
    if page.evaluate("__pick('mc-chart-2').drawings.length") != 1: note("çoklu: aynı sembolün çizimi öbür grafikte görünmedi")
    if page.evaluate("__pick('mc-chart-3').drawings.length") != 0: note("çoklu: başka sembolün grafiğine çizim geçti")
    # alarm çizgisi küçük grafikte de
    page.evaluate("() => AD.alerts.add('ETHUSDT', 999999, 1000)"); page.wait_for_timeout(100)
    if 999999 not in page.evaluate(LINES, 'mc-chart-3'): note("çoklu: küçük grafikte kendi sembolünün alarm çizgisi yok")
    # küçük grafikte tam ekran
    page.click(".mc-card[data-mc='4'] .ch-tools [data-act='full']"); page.wait_for_timeout(300)
    fb = page.locator(".mc-card[data-mc='4']").bounding_box()
    if fb['width'] < 1300 or fb['height'] < 760: note(f"çoklu: küçük grafik tam ekran olmadı ({fb})")
    page.keyboard.press('Escape'); page.wait_for_timeout(300)
    if page.evaluate("document.querySelector('.mc-card[data-mc=\"4\"]').classList.contains('is-full')"): note("çoklu: Esc tam ekrandan çıkarmadı")
    # yenileyince düzen korunur
    page.reload(); page.wait_for_timeout(2200); page.evaluate(HELP)
    if page.locator(".mc-card:not([hidden])").count() != 3 or page.input_value(".mc-card[data-mc='3'] .mc-sym") != 'ETHUSDT': note("çoklu: yenileyince düzen geri gelmedi")
    # tek grafiğe dönüş
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(100); page.click("#mc-menu [data-mcl='1']"); page.wait_for_timeout(400)
    if page.locator(".mc-card:not([hidden])").count(): note("çoklu: tek grafiğe dönünce küçük grafikler kalktı değil")
    h1 = page.evaluate("document.getElementById('gr-cv').getBoundingClientRect().height")
    if h1 < 500: note(f"çoklu: tek grafiğe dönünce ana grafik ekranı doldurmuyor ({h1})")
    ctx.close()

    # ---------------- çoklu grafik (telefon) ----------------
    ctx = new_ctx(br, {"width": 390, "height": 844}, mobile=True, pre="try{localStorage.setItem('ad.mc', JSON.stringify({n:2,c:[]}))}catch(e){}")
    page = ctx.new_page(); errs(page, 'tel'); load(page); page.wait_for_timeout(600)
    if page.locator(".mc-card:not([hidden])").count() != 1: note("tel: 2 grafik düzeni açılmadı")
    else:
        a = page.locator("#gr-card").bounding_box(); b = page.locator(".mc-card[data-mc='2']").bounding_box()
        if b['y'] < a['y'] + a['height'] - 2 or b['width'] > 391 or a['width'] > 391: note(f"tel: grafikler alt alta değil ya da taşıyor {a} {b}")
        page.evaluate("document.querySelector('.mc-card[data-mc=\"2\"]').scrollIntoView()"); page.wait_for_timeout(200)
        shot(page, "mc-3-tel.png")
    ctx.close()
    br.close()
srv.shutdown()
print("\n".join(problems) if problems else "Sorun yok.")
sys.exit(1 if problems else 0)
