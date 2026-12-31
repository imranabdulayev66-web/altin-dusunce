#!/usr/bin/env python3
"""Çoklu grafiği (MetaTrader'daki pencereler gibi) ve fareyle fiyat ölçeğini tarayıcıda dener (grafik sayfası, sahip modu):
Düzenler (1, 2 yan yana, 2 üst üste, 3 solda büyük, 3 yan yana, 4, 6, 8): kart sayısı, yerleşim, ekranı doldurma, veri.
Aradaki çizgiler: sürükleyince boyut değişir, saklanır, yenileyince kalır, çift tık eşitler; satır çizgisi; Arapçada sağdan sola.
Büyüt: tek grafik bütün alanda, alttaki sekmeler, sekmeyle geçiş, yenileyince kalır, "Hepsini göster".
Sembolleri eşitle, imleci eşitle (aynı an çizgisi; aynı sembolde fiyat), etkin grafik ve klavye.
Fare: fiyat ölçeğinin üstünde tekerlek fiyat ölçeğini uzatır / kısaltır; orta tuşla sürükleme kaydırır, çizmez, çizim seçmez.
Telefonda alt alta ve büyütme; sahip değilken kayıtlı düzen açılmaz.
Gerçek sahip kodu kullanılmaz. Kullanım: python3 tools/check_mc.py <cikti-klasoru|"">"""
import sys, json, re, hashlib, secrets, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
from drawkit import HOOK, HELP, pick_tool
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
PORT = 8818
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

def new_ctx(br, vp, owner=True, mobile=False, lang='tr', pre=None):
    ctx = br.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1)
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lang','{lang}')}}catch(e){{}}")
    if owner: ctx.add_init_script(f"try{{localStorage.setItem('ad.owner', {json.dumps(CODE)})}}catch(e){{}}")
    if pre: ctx.add_init_script(pre)
    ctx.add_init_script(HOOK)
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
    ctx.route("**/assets/js/config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=cfg))
    return ctx

def errs(page, tag):
    page.on("pageerror", lambda e: note(f"[{tag}] sayfa hatası: {e}"))
    page.on("console", lambda m: m.type == "error" and 'ERR_' not in m.text and 'WebSocket connection' not in m.text and note(f"[{tag}] konsol: {m.text[:160]}"))

def load(page, wait=1600):
    page.goto(URL); page.wait_for_timeout(wait); page.evaluate(HELP)

def reload(page, wait=1800):
    page.reload(); page.wait_for_timeout(wait); page.evaluate(HELP)

def layout(page, l, wait=1300):
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(120)
    page.click(f"#mc-menu [data-mcl='{l}']"); page.wait_for_timeout(wait)

CARDS = """() => [...document.querySelectorAll('.term-row > .chart-card')].filter(c => !c.hidden && getComputedStyle(c).display !== 'none')
  .map(c => { const r = c.getBoundingClientRect(), cv = c.querySelector('canvas'); return { id: c.id || c.dataset.mc, x: r.left, y: r.top, w: r.width, h: r.height, cvh: cv ? cv.getBoundingClientRect().height : 0 }; })"""
def cards(page): return page.evaluate(CARDS)
def near(a, b, tol=3): return abs(a - b) <= tol
def cfg_mc(page): return page.evaluate("JSON.parse(localStorage.getItem('ad.mc') || '{}')")
def box(page, cid): return page.evaluate("id => { const c = __pick(id), r = c.cv.getBoundingClientRect(); return { x: r.left, y: r.top, pw: c.L.pw, top: c.L.top, ph: c.L.priceH, mainH: c.L.mainH }; }", cid)
def chart_st(page, cid): return page.evaluate("id => { const c = __pick(id); return { autoY: c.autoY, yz: c.yZoom, sp: c.space, off: c.offset, n: c.drawings.length, sel: c.sel, tool: c.tool, link: c.link }; }", cid)

GRID = {'2': (2, 1), '2h': (1, 2), '3': (2, 2), '3v': (3, 1), '4': (2, 2), '6': (3, 2), '8': (4, 2)}
NUM = {'1': 1, '2': 2, '2h': 2, '3': 3, '3v': 3, '4': 4, '6': 6, '8': 8}

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

    # ---------------- düzenler (geniş ekran) ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 800}); page = ctx.new_page(); errs(page, 'düzen'); load(page)
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(120)
    if page.locator("#mc-menu [data-mcl]").count() != 8: note(f"menü: 8 düzen yok ({page.locator('#mc-menu [data-mcl]').count()})")
    if page.locator("#mc-menu [data-mco]").count() != 2: note("menü: iki seçenek (sembol, imleç) yok")
    shot(page, "mc-0-menu.png")
    page.keyboard.press("Escape"); page.wait_for_timeout(80)
    for l in ['2', '2h', '3', '3v', '4', '6', '8']:
        layout(page, l, 1500 if l in ('6', '8') else 1200)
        cs = cards(page); n = NUM[l]; c_, r_ = GRID[l]
        if len(cs) != n: note(f"{l}: {n} grafik yok ({len(cs)})"); continue
        if not page.evaluate(f"document.querySelector('.term-row').classList.contains('mcl-{l}')"): note(f"{l}: düzen sınıfı yok")
        bot = max(c['y'] + c['h'] for c in cs)
        if bot > 800 + 1 or bot < 800 - 60: note(f"{l}: ızgara ekranı doldurmuyor ya da taşıyor (alt {bot:.0f})")
        xs = sorted(set(round(c['x']) for c in cs)); ys = sorted(set(round(c['y']) for c in cs))
        if len(xs) != c_ or len(ys) != r_: note(f"{l}: {c_} sütun × {r_} satır değil ({xs} {ys})")
        if min(c['cvh'] for c in cs) < 100: note(f"{l}: bir grafiğin tuvali çok küçük ({[round(c['cvh']) for c in cs]})")
        if page.locator(".term-row > .mc-split.v").count() != c_ - 1 or page.locator(".term-row > .mc-split.h").count() != r_ - 1: note(f"{l}: aradaki çizgi sayısı yanlış")
        if l == '3':
            m0 = next(c for c in cs if c['id'] == 'gr-card'); others = [c for c in cs if c['id'] != 'gr-card']
            if not (m0['x'] < min(c['x'] for c in others) and near(m0['h'], others[0]['h'] + others[1]['h'] + 10, 4)): note(f"3: ana grafik solda iki satır boyu değil {cs}")
        if l in ('3', '6', '8'): shot(page, f"mc-1-{l}.png")
        empty = page.evaluate(f"[...Array({n - 1}).keys()].filter(i => !__pick('mc-chart-' + (i + 2)) || !__pick('mc-chart-' + (i + 2)).data.length).map(i => i + 2)")
        if empty: note(f"{l}: veri yüklemeyen grafik {empty}")
    ivs = [page.input_value(f".mc-card[data-mc='{i}'] .mc-iv") for i in range(2, 9)]
    if ivs[:3] != ['4h', '15m', '1d'] or len(set(ivs)) < 6: note(f"küçük grafiklerin zaman dilimleri {ivs}")

    # ---------------- aradaki çizgiyi sürükleme ----------------
    layout(page, '2')
    a0 = cards(page)
    sp = page.locator(".term-row > .mc-split.v").bounding_box()
    sx, sy = sp['x'] + sp['width'] / 2, sp['y'] + sp['height'] / 2
    if not near(sx, a0[0]['x'] + a0[0]['w'] + 5, 3): note(f"çizgi iki grafiğin arasında değil ({sx} / {a0[0]['x'] + a0[0]['w']})")
    page.mouse.move(sx, sy); page.mouse.down(); page.mouse.move(sx - 100, sy, steps=5); page.mouse.move(sx - 200, sy, steps=5); page.mouse.up(); page.wait_for_timeout(250)
    a1 = cards(page)
    if not (near(a1[0]['w'], a0[0]['w'] - 200, 6) and near(a1[1]['w'], a0[1]['w'] + 200, 6)): note(f"sürükleyince genişlikler değişmedi ({a0[0]['w']:.0f}->{a1[0]['w']:.0f}, {a0[1]['w']:.0f}->{a1[1]['w']:.0f})")
    z = (cfg_mc(page).get('z') or {}).get('2') or {}
    if not z.get('c') or not near(sum(z['c']), 1, 0.01): note(f"oranlar saklanmadı {z}")
    sp2 = page.locator(".term-row > .mc-split.v").bounding_box()
    if not near(sp2['x'] + sp2['width'] / 2, a1[0]['x'] + a1[0]['w'] + 5, 3): note("sürükledikten sonra çizgi yerinde değil")
    shot(page, "mc-2-surukle.png")
    reload(page)
    a2 = cards(page)
    if not near(a2[0]['w'], a1[0]['w'], 4): note(f"yenileyince boyut korunmadı ({a1[0]['w']:.0f} / {a2[0]['w']:.0f})")
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(120)
    if page.locator("#mc-menu [data-mco='eq']").count() != 1: note("menü: boyutlar değişince 'Boyutları eşitle' yok")
    page.keyboard.press("Escape")
    sp = page.locator(".term-row > .mc-split.v").bounding_box()
    page.mouse.dblclick(sp['x'] + sp['width'] / 2, sp['y'] + sp['height'] / 2); page.wait_for_timeout(250)
    a3 = cards(page)
    if not near(a3[0]['w'], a3[1]['w'], 3) or '2' in (cfg_mc(page).get('z') or {}): note(f"çift tık eşitlemedi ({a3[0]['w']:.0f} / {a3[1]['w']:.0f})")
    # en az genişlik: çok sola çekince bir grafik 220 px'in altına inmez
    sp = page.locator(".term-row > .mc-split.v").bounding_box(); sx, sy = sp['x'] + 7, sp['y'] + sp['height'] / 2
    page.mouse.move(sx, sy); page.mouse.down(); page.mouse.move(40, sy, steps=8); page.mouse.up(); page.wait_for_timeout(200)
    if min(c['w'] for c in cards(page)) < 219: note("bir grafik en az genişliğin altına indi")
    page.mouse.dblclick(page.locator(".term-row > .mc-split.v").bounding_box()['x'] + 7, sy); page.wait_for_timeout(200)
    # klavyeyle: çizgide sağ ok
    page.focus(".term-row > .mc-split.v"); w0 = cards(page)[0]['w']; page.keyboard.press("ArrowRight"); page.wait_for_timeout(150)
    if not near(cards(page)[0]['w'], w0 + 24, 4): note("klavyeyle (sağ ok) boyut değişmedi")
    page.keyboard.press("Home"); page.wait_for_timeout(150)
    # satır çizgisi (4 grafik)
    layout(page, '4')
    b0 = cards(page); hp = page.locator(".term-row > .mc-split.h").bounding_box()
    hx, hy = hp['x'] + hp['width'] / 2, hp['y'] + hp['height'] / 2
    page.mouse.move(hx, hy); page.mouse.down(); page.mouse.move(hx, hy - 120, steps=8); page.mouse.up(); page.wait_for_timeout(250)
    b1 = cards(page)
    if not (near(b1[0]['h'], b0[0]['h'] - 120, 6) and near(b1[2]['h'], b0[2]['h'] + 120, 6)): note(f"satır çizgisi boyları değiştirmedi ({b0[0]['h']:.0f}->{b1[0]['h']:.0f})")
    page.mouse.dblclick(hx, page.locator(".term-row > .mc-split.h").bounding_box()['y'] + 7); page.wait_for_timeout(200)

    # ---------------- büyüt ve sekmeler ----------------
    page.click(".mc-card[data-mc='3'] .mc-mx"); page.wait_for_timeout(400)
    cs = cards(page)
    if len(cs) != 1 or cs[0]['id'] != '3' or cs[0]['w'] < 1300 or cs[0]['h'] < 600: note(f"büyüt: tek grafik bütün alanı kaplamadı {cs}")
    if not page.is_visible("#mc-tabs.on") or page.locator("#mc-tabs [data-k]").count() != 4: note("büyüt: alttaki sekmeler yok")
    elif page.get_attribute("#mc-tabs [data-k='2']", "aria-selected") != 'true': note("büyüt: açık grafiğin sekmesi seçili değil")
    if page.get_attribute(".mc-card[data-mc='3'] .mc-mx", "aria-pressed") != 'true': note("büyüt: düğme basılı görünmüyor")
    tb = page.locator("#mc-tabs").bounding_box()
    if tb['y'] + tb['height'] > 800 + 1: note(f"büyüt: sekmeler ekranın dışında ({tb})")
    if page.evaluate("__pick('mc-chart-2').data.length") <= 0: note("büyüt: gizli grafiğin verisi gitti")
    shot(page, "mc-3-buyut.png")
    page.click("#mc-tabs [data-k='0']"); page.wait_for_timeout(350)
    cs = cards(page)
    if len(cs) != 1 or cs[0]['id'] != 'gr-card': note(f"sekme: ana grafiğe geçmedi {cs}")
    if cfg_mc(page).get('mx') != 0: note(f"büyüt saklanmadı {cfg_mc(page).get('mx')}")
    reload(page)
    cs = cards(page)
    if len(cs) != 1 or cs[0]['id'] != 'gr-card' or not page.is_visible("#mc-tabs.on"): note(f"yenileyince büyütme kalmadı {cs}")
    page.click("#mc-tabs [data-tile]"); page.wait_for_timeout(350)
    if len(cards(page)) != 4 or page.is_visible("#mc-tabs.on"): note("'Hepsini göster' döşemedi")
    page.click(".mc-card[data-mc='2'] .mc-mx"); page.wait_for_timeout(250); page.click(".mc-card[data-mc='2'] .mc-mx"); page.wait_for_timeout(250)
    if len(cards(page)) != 4: note("küçült düğmesi döşemedi")

    # ---------------- sembolleri eşitle ----------------
    page.select_option(".mc-card[data-mc='2'] .mc-sym", "SOLUSDT"); page.wait_for_timeout(900)
    if page.text_content("#gr-sym") != 'BTC/USDT': note("eşitleme kapalıyken ana grafik değişti")
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(120); page.click("#mc-menu [data-mco='ls']"); page.wait_for_timeout(1200)
    page.keyboard.press("Escape")
    syms = [page.input_value(f".mc-card[data-mc='{i}'] .mc-sym") for i in (2, 3, 4)]
    if syms != ['BTCUSDT'] * 3: note(f"eşitle: küçük grafikler ana sembole geçmedi {syms}")
    page.select_option(".mc-card[data-mc='3'] .mc-sym", "ETHUSDT"); page.wait_for_timeout(1500)
    syms = [page.input_value(f".mc-card[data-mc='{i}'] .mc-sym") for i in (2, 3, 4)]
    if page.text_content("#gr-sym") != 'ETH/USDT' or syms != ['ETHUSDT'] * 3: note(f"eşitle: bir grafikte değişen sembol hepsine geçmedi ({page.text_content('#gr-sym')} {syms})")
    if page.evaluate("__pick('mc-chart-4').data.length") <= 0: note("eşitle: yeni sembolün verisi gelmedi")
    if not cfg_mc(page).get('ls'): note("eşitleme seçimi saklanmadı")
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(120); page.click("#mc-menu [data-mco='ls']"); page.wait_for_timeout(150); page.keyboard.press("Escape")
    page.select_option(".mc-card[data-mc='2'] .mc-sym", "BNBUSDT"); page.wait_for_timeout(700)
    if page.text_content("#gr-sym") != 'ETH/USDT': note("eşitleme kapatılınca hâlâ eşitliyor")

    # ---------------- imleci eşitle ----------------
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(120); page.click("#mc-menu [data-mco='lx']"); page.wait_for_timeout(150); page.keyboard.press("Escape")
    bx = box(page, 'gr-chart')
    page.mouse.move(bx['x'] + bx['pw'] * 0.6, bx['y'] + bx['top'] + bx['ph'] * 0.5); page.wait_for_timeout(250)
    ht = page.evaluate("() => { const c = __pick('gr-chart'); return c.hover >= 0 ? c.data[c.hover].t : null; }")
    l3 = chart_st(page, 'mc-chart-3')['link']; l2 = chart_st(page, 'mc-chart-2')['link']
    if not l3 or l3.get('t') != ht or l3.get('p') is None: note(f"imleç: aynı sembolün grafiğinde çizgi yok ({l3}, {ht})")
    if not l2 or l2.get('t') != ht or l2.get('p') is not None: note(f"imleç: başka sembolde zaman çizgisi yok ya da fiyat var ({l2})")
    shot(page, "mc-4-imlec.png")
    page.mouse.move(5, 300); page.wait_for_timeout(250)
    if chart_st(page, 'mc-chart-3')['link'] is not None: note("imleç: grafikten çıkınca çizgi kalktı değil")
    # bir küçük grafikte gezinince ana grafikte de görünür
    b4 = box(page, 'mc-chart-4'); page.mouse.move(b4['x'] + b4['pw'] * 0.5, b4['y'] + b4['top'] + b4['ph'] * 0.4); page.wait_for_timeout(250)
    if chart_st(page, 'gr-chart')['link'] is None: note("imleç: küçük grafikten ana grafiğe geçmedi")
    page.mouse.move(5, 300); page.wait_for_timeout(150)

    # ---------------- etkin grafik ve klavye ----------------
    b2 = box(page, 'mc-chart-2'); s0 = chart_st(page, 'mc-chart-2')['sp']; m0 = chart_st(page, 'gr-chart')['sp']
    page.mouse.click(b2['x'] + b2['pw'] * 0.3, b2['y'] + b2['top'] + 20); page.wait_for_timeout(150)
    if not page.evaluate("document.querySelector('.mc-card[data-mc=\"2\"]').classList.contains('mc-act')"): note("etkin: dokunulan grafik belli olmadı")
    page.keyboard.press("+"); page.wait_for_timeout(150)
    if not (chart_st(page, 'mc-chart-2')['sp'] > s0 and near(chart_st(page, 'gr-chart')['sp'], m0, 0.01)): note("klavye: etkin grafik yakınlaşmadı (ya da ana grafik değişti)")
    ctx.close()

    # ---------------- fare: fiyat ölçeğinde tekerlek, orta tuş ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 800}); page = ctx.new_page(); errs(page, 'fare'); load(page)
    bx = box(page, 'gr-chart')
    ax, ay = bx['x'] + bx['pw'] + 12, bx['y'] + bx['top'] + bx['ph'] * 0.5
    s0 = chart_st(page, 'gr-chart')
    page.mouse.move(ax, ay); page.mouse.wheel(0, 300); page.wait_for_timeout(200)
    s1 = chart_st(page, 'gr-chart')
    if s1['autoY'] or not s1['yz'] > 1.3 or not near(s1['sp'], s0['sp'], 0.001): note(f"tekerlek (fiyat ölçeği): ölçek uzamadı ya da zaman değişti ({s0} -> {s1})")
    page.mouse.wheel(0, -600); page.wait_for_timeout(200)
    s2 = chart_st(page, 'gr-chart')
    if not s2['yz'] < s1['yz'] * 0.6: note(f"tekerlek yukarı: fiyat ölçeği kısalmadı ({s1['yz']} -> {s2['yz']})")
    if not page.evaluate("__pick('gr-chart').manual"): note("tekerlek: 'Oto' düğmesi çıkmadı")
    page.mouse.move(bx['x'] + bx['pw'] * 0.5, ay); page.mouse.wheel(0, 300); page.wait_for_timeout(200)
    if not chart_st(page, 'gr-chart')['sp'] < s2['sp']: note("tekerlek (grafik): zaman yakınlaştırması bozuldu")
    page.mouse.dblclick(ax, ay); page.wait_for_timeout(150)
    # orta tuş: araç seçiliyken bile çizmez, kaydırır
    pick_tool(page, '#gr-tools', 't')
    o0 = chart_st(page, 'gr-chart')
    x0, y0 = bx['x'] + bx['pw'] * 0.5, bx['y'] + bx['top'] + bx['ph'] * 0.5
    page.mouse.move(x0, y0); page.mouse.down(button='middle'); page.mouse.move(x0 + 80, y0 + 10, steps=6); page.mouse.move(x0 + 160, y0, steps=6); page.mouse.up(button='middle'); page.wait_for_timeout(250)
    o1 = chart_st(page, 'gr-chart')
    if o1['n'] != o0['n']: note("orta tuş: çizim yaptı")
    if o1['tool'] != 't': note(f"orta tuş: seçili araç bırakıldı ({o1['tool']})")
    if not o1['off'] > o0['off'] + 5: note(f"orta tuş: grafik kaydırılmadı ({o0['off']} -> {o1['off']})")
    page.keyboard.press("Escape"); page.wait_for_timeout(100)
    # orta tuş fiyat ölçeğinde: ölçekler
    yz0 = chart_st(page, 'gr-chart')['yz']
    page.mouse.move(ax, ay); page.mouse.down(button='middle'); page.mouse.move(ax, ay + 90, steps=6); page.mouse.up(button='middle'); page.wait_for_timeout(200)
    if not chart_st(page, 'gr-chart')['yz'] > yz0 * 1.3: note("orta tuş (fiyat ölçeği): ölçeklemedi")
    page.mouse.dblclick(ax, ay); page.wait_for_timeout(150)
    # orta tıklama çizimi seçmez
    page.evaluate("() => { const c = __pick('gr-chart'), p = c.data[c.data.length - 30].c; c.setDrawings([{ type: 'h', pts: [[c.data[c.data.length - 30].t, p]] }]); c.select(-1); }")
    yh = page.evaluate("() => { const c = __pick('gr-chart'); return c.cv.getBoundingClientRect().top + c.L.yOf(c.drawings[0].pts[0][1]); }")
    page.mouse.move(x0, yh); page.mouse.down(button='middle'); page.mouse.up(button='middle'); page.wait_for_timeout(150)
    if chart_st(page, 'gr-chart')['sel'] != -1: note("orta tıklama çizimi seçti")
    page.mouse.click(x0, yh); page.wait_for_timeout(150)
    if chart_st(page, 'gr-chart')['sel'] != 0: note("sol tıklama çizimi seçmedi (deneme düzeni bozuk)")
    if 'Orta tuş' not in (page.text_content(".term-notes") or ''): note("fare yardım yazısı yok")
    ctx.close()

    # ---------------- Arapça: sağdan sola ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 800}, lang='ar', pre="try{localStorage.setItem('ad.mc', JSON.stringify({l:'2',c:[]}))}catch(e){}")
    page = ctx.new_page(); errs(page, 'ar'); load(page, 2200)
    cs = cards(page)
    if len(cs) != 2: note(f"ar: 2 grafik yok ({len(cs)})")
    else:
        main = next(c for c in cs if c['id'] == 'gr-card'); mini = next(c for c in cs if c['id'] != 'gr-card')
        if not main['x'] > mini['x']: note("ar: ana grafik sağda değil")
        sp = page.locator(".term-row > .mc-split.v").bounding_box(); sx = sp['x'] + sp['width'] / 2
        if not near(sx, mini['x'] + mini['w'] + 5, 3): note(f"ar: çizgi iki grafiğin arasında değil ({sx} / {mini['x'] + mini['w']})")
        page.mouse.move(sx, sp['y'] + 200); page.mouse.down(); page.mouse.move(sx - 150, sp['y'] + 200, steps=8); page.mouse.up(); page.wait_for_timeout(250)
        cs2 = cards(page); main2 = next(c for c in cs2 if c['id'] == 'gr-card')
        if not near(main2['w'], main['w'] + 150, 6): note(f"ar: sola sürükleyince sağdaki ana grafik büyümedi ({main['w']:.0f} -> {main2['w']:.0f})")
        sp2 = page.locator(".term-row > .mc-split.v").bounding_box()
        if not near(sp2['x'] + sp2['width'] / 2, sx - 150, 4): note("ar: çizgi fareyle gitmedi")
    page.click("#gr-tools [data-act='x-mc']"); page.wait_for_timeout(150)
    t3 = page.text_content("#mc-menu [data-mcl='3']") or ''
    if 'اليمين' not in t3: note(f"ar: menü yazısı ({t3})")
    shot(page, "mc-5-ar.png")
    ctx.close()

    # ---------------- telefon ----------------
    ctx = new_ctx(br, {"width": 390, "height": 844}, mobile=True, pre="try{localStorage.setItem('ad.mc', JSON.stringify({l:'3',c:[]}))}catch(e){}")
    page = ctx.new_page(); errs(page, 'tel'); load(page, 2200)
    cs = cards(page)
    if len(cs) != 3 or len(set(round(c['x']) for c in cs)) != 1 or not (cs[0]['y'] < cs[1]['y'] < cs[2]['y']): note(f"tel: grafikler alt alta değil {cs}")
    if page.locator(".term-row > .mc-split:visible").count(): note("tel: aradaki çizgiler görünüyor")
    page.tap("#gr-card .mc-mx"); page.wait_for_timeout(350)
    cs = cards(page)
    if len(cs) != 1 or cs[0]['id'] != 'gr-card' or not page.is_visible("#mc-tabs.on"): note(f"tel: büyüt çalışmadı {cs}")
    shot(page, "mc-6-tel.png")
    page.tap("#mc-tabs [data-tile]"); page.wait_for_timeout(300)
    if len(cards(page)) != 3: note("tel: 'Hepsini göster' döşemedi")
    ctx.close()

    # ---------------- ziyaretçi ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 800}, owner=False, pre="try{localStorage.setItem('ad.mc', JSON.stringify({l:'4',n:4,c:[],mx:1}))}catch(e){}")
    page = ctx.new_page(); errs(page, 'ziyaretçi'); load(page, 1800)
    if len(cards(page)) != 1 or page.evaluate("document.body.classList.contains('mc-on')"): note("ziyaretçi: kayıtlı çoklu düzen açıldı")
    if page.locator("#gr-tools [data-act='x-mc'], .mc-mx:visible").count(): note("ziyaretçi: çoklu grafik düğmesi görünüyor")
    h = page.evaluate("document.getElementById('gr-cv').getBoundingClientRect().height")
    if h < 500: note(f"ziyaretçi: grafik ekranı doldurmuyor ({h})")
    ctx.close()
    br.close()

srv.shutdown()
print("\n".join(problems) if problems else "Sorun yok.")
