#!/usr/bin/env python3
"""Sahip modundaki demo hesap tarayıcıda denenir (grafik sayfası):
ziyaretçide düğme yok; geniş ekranda grafiğin yanında açık kalan pencere (grafik daralır); işlem sekmesinden piyasa alışı
(lot ile, riskten lot), stop / hedefte tam fiyattan kapanış, canlı kâr / zarar, grafikte işlem çizgileri ve işaretler,
çizgiyi sürükleyerek stop değiştirme (geçersizse eski yerine döner), pencereden stop / hedef düzenleme, elle kapatma, hepsini kapat,
limit ve stop emirleri (tetiklenince dolum fiyatı), emir iptali, pozisyon aracından demo işlem (piyasa ve bekleyen emir; şimdiki fiyat
stopun ötesindeyse uyarı), istatistik (kazanma oranı, net, kâr faktörü, ortalama R, en büyük düşüş, gün gün), günlük notu, CSV,
komisyon, varlık sıfıra inince kapanış, sıfırlama, yenileyince korunma, site kapalıyken geçen sürenin mumlarla denetlenmesi,
telefonda alttan açılan pencere, çoklu grafikte yüzen pencere, dillerde çevrilmemiş metin olmaması. Gerçek sahip kodu kullanılmaz.
Kullanım: python3 tools/check_pt.py <cikti-klasoru|"">"""
import sys, json, re, math, hashlib, secrets, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
from drawkit import HOOK, HELP, Touch, pick_tool
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
PORT = 8816
CODE = "Test_" + secrets.token_urlsafe(15)
HASH = hashlib.sha256(("ad-owner:" + CODE).encode()).hexdigest()
base_cfg = (ROOT / 'assets' / 'js' / 'config.js').read_text(encoding='utf-8')
cfg = re.sub(r'(owner\s*:\s*\{\s*hash\s*:\s*")[0-9a-f]*(")', lambda m: m.group(1) + HASH + m.group(2), base_cfg)
assert HASH in cfg

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{PORT}/grafik.html#ETHUSDT-1h"
problems = []
def note(m): problems.append(m)
import atexit
atexit.register(lambda: problems and print("--- bulunanlar ---\n" + "\n".join(problems)))
def shot(page, name):
    if OUT: page.screenshot(path=str(OUT / name))

def new_ctx(br, vp, owner=True, mobile=False, lang='tr', pre=None):
    ctx = br.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1, accept_downloads=True)
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lang','{lang}')}}catch(e){{}}")
    if owner: ctx.add_init_script(f"try{{localStorage.setItem('ad.owner', {json.dumps(CODE)})}}catch(e){{}}")
    if pre: ctx.add_init_script(pre)
    ctx.add_init_script("window.__ptNoFeed = 1")                     # demo hesabın kendi canlı akışı açılmaz: fiyatı test verir
    ctx.add_init_script(HOOK)
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
    ctx.route("**/assets/js/config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=cfg))
    return ctx
def errs(page, tag):
    page.on("pageerror", lambda e: note(f"[{tag}] sayfa hatası: {e}"))
    page.on("console", lambda m: m.type == "error" and 'ERR_' not in m.text and 'WebSocket connection' not in m.text and note(f"[{tag}] konsol: {m.text[:160]}"))
def load(page, url=URL):
    if page.url == url: page.reload()
    else: page.goto(url)
    page.wait_for_timeout(1600); page.evaluate(HELP); page.evaluate("__still()")
    page.evaluate("AD.paper.__tick = AD.paper.tick; AD.paper.tick = () => {}")   # grafiğin canlı fiyatı da demo hesaba gitmesin

S = "AD.paper.state()"
def st(page): return page.evaluate(S)
LAST = "() => { const c = __pick('gr-chart'); return c.data[c.data.length - 1].c; }"
def opened(page): return page.evaluate("!!(document.getElementById('pt-sheet') && document.getElementById('pt-sheet').open)")
def tick(page, p, s='ETHUSDT'): page.evaluate("([s, p]) => AD.paper.__tick(s, p)", [s, p]); page.wait_for_timeout(60)
def tab(page, k): page.click(f"#pt-sheet [data-tab='{k}']"); page.wait_for_timeout(120)
def lines(page): return page.evaluate("__pick('gr-chart').ov.lines.filter(l => /^pt:/.test(l.id || '')).map(l => ({ id: l.id, p: l.price, label: l.label, drag: !!l.drag }))")
def near(a, b, tol=1e-6): return abs(a - b) <= tol * max(1, abs(b))

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

    # ---------------- ziyaretçi ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 800}, owner=False); page = ctx.new_page(); errs(page, 'ziyaretçi'); page.goto(URL); page.wait_for_timeout(1500)
    if page.locator("#gr-tools [data-act='x-pt']").count(): note("ziyaretçi: demo hesap düğmesi görünüyor")
    if page.evaluate("localStorage.getItem('ad.pt')") is not None: note("ziyaretçi: demo hesap kaydı oluştu")
    if 'demo hesap' not in (page.text_content('#gr-soon') or ''): note("ziyaretçi: 'yakında' yazısında demo hesap yok")
    ctx.close()

    # ---------------- sahip: geniş ekran ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 820}); page = ctx.new_page(); errs(page, 'demo'); load(page)
    dlg_texts = []
    page.on("dialog", lambda d: (dlg_texts.append(d.message), d.accept()))
    if not page.locator("#gr-tools [data-act='x-pt']").count(): note("demo: düğme yok"); ctx.close(); br.close(); srv.shutdown(); print("\n".join(problems)); sys.exit(1)
    if 'demo hesap (cüzdan)' not in (page.text_content('#gr-own') or ''): note("demo: sahip notunda demo hesap yok")
    w0 = page.evaluate("document.getElementById('gr-card').getBoundingClientRect().width")
    page.click("#gr-tools [data-act='x-pt']"); page.wait_for_timeout(250)
    if not opened(page): note("demo: pencere açılmadı")
    if not page.evaluate("document.getElementById('pt-sheet').parentElement.classList.contains('term-row')"): note("demo: geniş ekranda pencere grafiğin yanında değil")
    w1 = page.evaluate("document.getElementById('gr-card').getBoundingClientRect().width")
    if not w1 < w0 - 300: note(f"demo: pencere açılınca grafik daralmadı ({w0} → {w1})")
    if page.evaluate("document.getElementById('pt-sheet').matches(':modal')"): note("demo: geniş ekranda pencere grafiği kilitliyor (modal)")
    summ = page.inner_text('#pt-sheet .pt-sum')
    if '$10.000' not in summ: note(f"demo: başlangıç bakiyesi $10.000 değil ({summ!r})")
    shot(page, 'pt-1-open.png')
    # piyasa alışı: 2 lot, stop ve hedefle
    px = page.evaluate(LAST)
    sl, tp = round(px * 0.98, 2), round(px * 1.04, 2)
    page.fill("#pt-sheet [data-tkv='sl']", str(sl).replace('.', ',')); page.fill("#pt-sheet [data-tkv='tp']", str(tp).replace('.', ','))
    page.fill("#pt-sheet [data-tkv='q']", '2'); page.wait_for_timeout(80)
    r_shown = page.input_value("#pt-sheet [data-tkv='r']")
    if abs(page.evaluate("v => AD.parseNum(v)", r_shown) - 2 * (px - sl)) > 0.02: note(f"demo: lot yazınca risk hesaplanmadı ({r_shown!r} / {2 * (px - sl):.2f})")
    calc = page.inner_text('#pt-sheet .pt-calc')
    if 'Stopta kayıp' not in calc or 'Hedefte kazanç' not in calc: note(f"demo: işlem penceresinde kayıp / kazanç yok ({calc!r})")
    if 'Al · 2' not in page.text_content('#pt-sheet .pt-go'): note(f"demo: al düğmesinde lot yok ({page.text_content('#pt-sheet .pt-go')!r})")
    page.click('#pt-sheet .pt-go'); page.wait_for_timeout(200)
    s = st(page)
    if len(s['pos']) != 1: note(f"demo: piyasa alışı açılmadı ({s['pos']})")
    else:
        q = s['pos'][0]
        if not (near(q['u'], 2) and near(q['e'], px) and near(q['sl'], sl) and near(q['tp'], tp) and q['side'] == 1): note(f"demo: işlem bilgileri yanlış ({q})")
    if page.evaluate("document.querySelector('#pt-sheet [data-tab=\"open\"]').getAttribute('aria-selected')") != 'true': note("demo: işlemden sonra 'Açık' sekmesine geçmedi")
    L = lines(page)
    ids = sorted(l['id'].split(':')[2] for l in L)
    if ids != ['e', 'sl', 'tp']: note(f"demo: grafikte giriş / stop / hedef çizgileri yok ({L})")
    if not all(l['drag'] for l in L if not l['id'].endswith(':e')): note("demo: stop / hedef çizgisi sürüklenebilir değil")
    mk = page.evaluate("__pick('gr-chart').ov.markers.length")
    if mk < 1: note("demo: grafikte giriş işareti yok")
    # canlı kâr / zarar
    tick(page, px * 1.01)
    page.wait_for_timeout(500)
    pl = page.inner_text("#pt-sheet .pt-it .pt-pl")
    if '+$' not in pl: note(f"demo: kârdayken açık K/Z artı değil ({pl!r})")
    lab = [l for l in lines(page) if l['id'].endswith(':e')][0]['label']
    if '+$' not in lab: note(f"demo: grafikteki giriş çizgisinde canlı kâr yok ({lab!r})")
    shot(page, 'pt-2-live.png')
    # stop çizgisini fareyle sürükle (yukarı, ama fiyatın altında kalsın)
    c = page.evaluate("() => { const c = __pick('gr-chart'), r = c.cv.getBoundingClientRect(), L = c.L, l = c.ov.lines.find(x => /:sl$/.test(x.id)); return { x: r.left + L.pw * 0.3, y: r.top + L.yOf(l.price), y2: r.top + L.yOf(l.price + (" + str(px) + " - l.price) * 0.5) }; }")
    page.mouse.move(c['x'], c['y']); page.mouse.down(); page.mouse.move(c['x'], c['y2'], steps=6); page.mouse.up(); page.wait_for_timeout(200)
    nsl = st(page)['pos'][0]['sl']
    if not (sl < nsl < px * 1.01): note(f"demo: stop çizgisi sürüklenince stop değişmedi ({sl} → {nsl})")
    # geçersiz sürükleme: stop şimdiki fiyatın üstüne → reddedilir
    c = page.evaluate("() => { const c = __pick('gr-chart'), r = c.cv.getBoundingClientRect(), L = c.L, l = c.ov.lines.find(x => /:sl$/.test(x.id)); return { x: r.left + L.pw * 0.3, y: r.top + L.yOf(l.price), y2: r.top + L.yOf(" + str(px) + " * 1.03) }; }")
    page.mouse.move(c['x'], c['y']); page.mouse.down(); page.mouse.move(c['x'], c['y2'], steps=6); page.mouse.up(); page.wait_for_timeout(200)
    if st(page)['pos'][0]['sl'] != nsl: note("demo: fiyatın üstüne sürüklenen stop kabul edildi")
    tt = page.evaluate("(document.getElementById('ad-toast') || {}).textContent || ''")
    if 'şimdiki fiyatın altında' not in tt: note(f"demo: geçersiz stop uyarısı yok ({tt!r})")
    # pencereden stop / hedef düzenle
    page.click("#pt-sheet [data-act='ed']"); page.wait_for_timeout(120)
    page.fill("#pt-sheet [data-ed='sl']", str(round(px * 0.99, 2))); page.fill("#pt-sheet [data-ed='tp']", str(round(px * 1.02, 2)))
    page.click("#pt-sheet [data-act='edOk']"); page.wait_for_timeout(150)
    q = st(page)['pos'][0]
    if not (near(q['sl'], round(px * 0.99, 2)) and near(q['tp'], round(px * 1.02, 2))): note(f"demo: pencereden stop / hedef değişmedi ({q['sl']}, {q['tp']})")
    page.click("#pt-sheet [data-act='ed']"); page.wait_for_timeout(120)
    page.fill("#pt-sheet [data-ed='tp']", str(round(px * 0.5, 2))); page.click("#pt-sheet [data-act='edOk']"); page.wait_for_timeout(150)
    if not page.is_visible("#pt-sheet .pt-ed .pt-err"): note("demo: geçersiz hedefte uyarı yok")
    if not near(st(page)['pos'][0]['tp'], round(px * 1.02, 2)): note("demo: geçersiz hedef kaydedildi")
    page.click("#pt-sheet [data-act='edNo']"); page.wait_for_timeout(80)
    # hedef: tam hedef fiyatından kapanır
    q = st(page)['pos'][0]
    tick(page, q['tp'] * 1.002); page.wait_for_timeout(150)
    s = st(page)
    if s['pos'] or not s['hist']: note("demo: hedefe gelince kapanmadı")
    else:
        h = s['hist'][-1]
        if h['why'] != 'tp' or not near(h['x'], q['tp']) or not near(h['pl'], 2 * (q['tp'] - q['e'])): note(f"demo: hedef kapanışı yanlış ({h})")
        if not near(s['bal'], 10000 + h['pl']): note(f"demo: bakiye kârı içermiyor ({s['bal']})")
    # riskten lot: 100 $ risk, stopla
    tab(page, 'trade')
    px = page.evaluate(LAST); tick(page, px)
    sl2 = round(px * 0.995, 2)
    page.click("#pt-sheet [data-tk='side'][data-v='-1']"); page.click("#pt-sheet [data-tk='side'][data-v='1']")
    page.fill("#pt-sheet [data-tkv='tp']", ''); page.fill("#pt-sheet [data-tkv='sl']", str(sl2)); page.fill("#pt-sheet [data-tkv='r']", '100'); page.wait_for_timeout(80)
    qv = page.evaluate("v => AD.parseNum(v)", page.input_value("#pt-sheet [data-tkv='q']"))
    if abs(qv - 100 / (px - sl2)) > 0.01: note(f"demo: riskten lot yanlış ({qv} / {100 / (px - sl2):.4f})")
    page.click('#pt-sheet .pt-go'); page.wait_for_timeout(200)
    q = st(page)['pos'][-1]
    if not near(q['u'] * (q['e'] - q['sl']), 100, 1e-6): note(f"demo: riskten lotla açılan işlemin riski 100 $ değil ({q['u'] * (q['e'] - q['sl'])})")
    # stop: tam stop fiyatından, kayıp tam 100 $
    tick(page, sl2 * 0.999); page.wait_for_timeout(150)
    h = st(page)['hist'][-1]
    if h['why'] != 'sl' or not near(h['pl'], -100, 1e-6): note(f"demo: stop kapanışında kayıp 100 $ değil ({h})")
    # limit emir: fiyat inince emir fiyatından (ya da daha iyisinden) dolar
    tab(page, 'trade')
    px = page.evaluate(LAST); tick(page, px)
    page.click("#pt-sheet [data-tk='typ'][data-v='lim']"); page.wait_for_timeout(60)
    lim = round(px * 0.99, 2)
    page.fill("#pt-sheet [data-tkv='p']", str(lim)); page.fill("#pt-sheet [data-tkv='sl']", str(round(px * 0.95, 2))); page.fill("#pt-sheet [data-tkv='r']", ''); page.fill("#pt-sheet [data-tkv='q']", '1'); page.wait_for_timeout(60)
    if 'Al emri ver' not in page.text_content('#pt-sheet .pt-go'): note(f"demo: limit emir düğmesi yazısı yanlış ({page.text_content('#pt-sheet .pt-go')!r})")
    page.click('#pt-sheet .pt-go'); page.wait_for_timeout(200)
    s = st(page)
    if len(s['ord']) != 1 or s['ord'][0]['typ'] != 'lim': note(f"demo: limit emir verilmedi ({s['ord']})")
    if not any(l['id'].endswith(':p') for l in lines(page)): note("demo: bekleyen emrin çizgisi yok")
    tick(page, px * 0.995)
    if st(page)['pos']: note("demo: limit emir fiyatı gelmeden doldu")
    tick(page, lim * 0.999)
    s = st(page)
    if s['ord'] or not s['pos'] or not near(s['pos'][0]['e'], lim * 0.999): note(f"demo: limit emir doğru fiyattan dolmadı ({s['pos'][:1]})")
    # stop emir (satış): fiyat düşünce tetik ya da daha kötüsünden
    tab(page, 'trade')
    page.click("#pt-sheet [data-tk='side'][data-v='-1']"); page.click("#pt-sheet [data-tk='typ'][data-v='stp']"); page.wait_for_timeout(60)
    cur = lim * 0.999; stp = round(cur * 0.99, 2)
    page.fill("#pt-sheet [data-tkv='p']", str(stp)); page.fill("#pt-sheet [data-tkv='sl']", ''); page.fill("#pt-sheet [data-tkv='q']", '1'); page.wait_for_timeout(60)
    page.click('#pt-sheet .pt-go'); page.wait_for_timeout(200)
    o = st(page)['ord']
    if len(o) != 1 or o[0]['typ'] != 'stp' or o[0]['side'] != -1: note(f"demo: satış stop emri verilmedi ({o})")
    tick(page, stp * 0.995)
    s = st(page)
    sh = [x for x in s['pos'] if x['side'] == -1]
    if s['ord'] or not sh or not near(sh[0]['e'], stp * 0.995): note(f"demo: stop emir tetiği geçen fiyattan dolmadı ({sh})")   # stop emir: tetik ya da daha kötüsü
    # emir iptali
    tab(page, 'trade'); page.click("#pt-sheet [data-tk='side'][data-v='1']"); page.click("#pt-sheet [data-tk='typ'][data-v='lim']")
    page.fill("#pt-sheet [data-tkv='p']", str(round(stp * 0.9, 2))); page.fill("#pt-sheet [data-tkv='q']", '1'); page.click('#pt-sheet .pt-go'); page.wait_for_timeout(200)
    page.click("#pt-sheet [data-act='cancel']"); page.wait_for_timeout(150)
    if st(page)['ord']: note("demo: emir iptal edilmedi")
    # elle kapat ve hepsini kapat
    n0 = len(st(page)['pos'])
    page.click("#pt-sheet [data-act='close']"); page.wait_for_timeout(150)
    if len(st(page)['pos']) != n0 - 1 or st(page)['hist'][-1]['why'] != 'man': note("demo: elle kapatma çalışmadı")
    tab(page, 'trade'); page.click("#pt-sheet [data-tk='typ'][data-v='mkt']"); page.fill("#pt-sheet [data-tkv='sl']", ''); page.fill("#pt-sheet [data-tkv='tp']", '')
    page.fill("#pt-sheet [data-tkv='q']", '0,5'); page.wait_for_timeout(60)
    if page.is_disabled('#pt-sheet .pt-go'): note(f"demo: ikinci işlemde düğme kapalı ({page.text_content('#pt-sheet .pt-err')!r}, {page.text_content('#pt-sheet .pt-go')!r})")
    page.click('#pt-sheet .pt-go', force=True); page.wait_for_timeout(200)
    if len(st(page)['pos']) < 2: note(f"demo: ikinci işlem açılmadı ({[(q['id'], q['side'], q['u']) for q in st(page)['pos']]}, son: {st(page)['hist'][-1:]})")
    if page.locator("#pt-sheet [data-act='closeAll']").count(): page.click("#pt-sheet [data-act='closeAll']"); page.wait_for_timeout(200)
    if st(page)['pos']: note("demo: 'Hepsini kapat' işlemleri kapatmadı")
    shot(page, 'pt-3-open-tab.png')
    # istatistik
    s = st(page); H = s['hist']
    tab(page, 'stats')
    txt = page.inner_text('#pt-sheet .pt-body')
    wins = sum(1 for h in H if h['pl'] > 0)
    if f"Kazanç {wins} · Kayıp {sum(1 for h in H if h['pl'] < 0)}" not in txt: note(f"demo: istatistikte kazanç / kayıp sayısı yanlış ({txt[:200]!r})")
    if 'Kazanma oranı' not in txt or 'Kâr faktörü' not in txt or 'En büyük düşüş' not in txt or 'Gün gün' not in txt: note("demo: istatistik kartları eksik")
    net = sum(h['pl'] for h in H)
    if not near(s['bal'], 10000 + net, 1e-9): note(f"demo: bakiye işlemlerin toplamıyla uyuşmuyor ({s['bal']} / {10000 + net})")
    if not page.locator('#pt-sheet .pt-curve').count(): note("demo: varlık eğrisi yok")
    if page.locator('#pt-sheet .pt-days tbody tr').count() < 1: note("demo: gün gün tablosu boş")
    shot(page, 'pt-4-stats.png')
    # günlük: not ekle
    tab(page, 'hist')
    page.click("#pt-sheet [data-act='note']"); page.wait_for_timeout(100)
    page.fill("#pt-sheet [data-note]", 'Trendle girdim, stop iyi yerdeydi'); page.click("#pt-sheet [data-act='noteOk']"); page.wait_for_timeout(120)
    hn = [h for h in st(page)['hist'] if h.get('note')]
    if not hn or hn[0]['note'] != 'Trendle girdim, stop iyi yerdeydi': note("demo: not kaydedilmedi")
    if 'Trendle girdim' not in page.inner_text('#pt-sheet .pt-body'): note("demo: not geçmişte görünmüyor")
    # CSV
    with page.expect_download() as dl:
        page.click("#pt-sheet [data-act='csv']")
    csvt = pathlib.Path(dl.value.path()).read_text(encoding='utf-8-sig')
    rows = csvt.strip().splitlines()
    if not rows[0].startswith('Sembol,Yön,Lot') or len(rows) != len(st(page)['hist']) + 1: note(f"demo: CSV yanlış ({rows[:2]}, {len(rows)})")
    if 'Trendle girdim' not in csvt: note("demo: CSV'de not yok")
    shot(page, 'pt-5-hist.png')
    # komisyon: %0,1 her yön
    tab(page, 'stats')
    page.fill("#pt-sheet [data-set='fee']", '0,1'); page.click("#pt-sheet [data-act='fee']"); page.wait_for_timeout(100)
    if st(page)['fee'] != 0.1: note(f"demo: komisyon kaydedilmedi ({st(page)['fee']})")
    px = page.evaluate(LAST); tick(page, px)
    r = page.evaluate("([s, p]) => AD.paper.fromPos(s, { side: 1, e: p, sl: p * 0.99, tp: p * 1.02, z: { m: 'q', q: 1, cs: 1 }, exec: 'm' }, p)", ['ETHUSDT', px])
    if not r.get('ok'): note(f"demo: komisyonlu işlem açılmadı ({r})")
    b0 = st(page)['bal']
    tick(page, px * 1.03)
    h = st(page)['hist'][-1]
    exp_fee = (px + px * 1.02) * 0.1 / 100
    if not near(h['fee'], exp_fee, 1e-6) or not near(h['pl'], px * 0.02 - exp_fee, 1e-6): note(f"demo: komisyon hesaba katılmadı ({h['fee']} / {exp_fee}, {h['pl']})")
    page.fill("#pt-sheet [data-set='fee']", '0'); page.click("#pt-sheet [data-act='fee']"); page.wait_for_timeout(80)
    # yenileyince korunur
    px = page.evaluate(LAST); tick(page, px)
    page.evaluate("([s, p]) => AD.paper.fromPos(s, { side: -1, e: p, sl: p * 1.01, tp: p * 0.97, z: { m: 'r', u: '$', r: 50, cs: 1 }, exec: 'm' }, p)", ['ETHUSDT', px])
    n_hist = len(st(page)['hist'])
    load(page)
    s = st(page)
    if len(s['pos']) != 1 or len(s['hist']) != n_hist: note(f"demo: yenileyince işlemler kayboldu ({len(s['pos'])}, {len(s['hist'])}/{n_hist})")
    if not any(l['id'].endswith(':sl') for l in lines(page)): note("demo: yenileyince grafikte işlem çizgileri yok")
    ctx.close()

    # ---------------- pozisyon aracından demo işlem ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 820}); page = ctx.new_page(); errs(page, 'pozisyondan'); load(page)
    px = page.evaluate(LAST); tick(page, px)
    xv, yv = page.evaluate("() => { const c = __pick('gr-chart'), r = c.cv.getBoundingClientRect(); return [r.left + c.L.pw * 0.5, r.top + c.L.top + c.L.priceH * 0.45]; }")
    SETPOS = "([e, sl, tp, z]) => { const c = __pick('gr-chart'); c.setPos(c.drawings.length - 1, { e, sl, tp }, z); c.select(c.drawings.length - 1); }"
    def place(e, sl, tp, z):
        pick_tool(page, '#gr-tools', 'long'); page.mouse.click(xv, yv); page.wait_for_timeout(200)
        page.evaluate(SETPOS, [e, sl, tp, z]); page.wait_for_timeout(100)
        page.click(".dr-bar [data-dr='calc']"); page.wait_for_timeout(200)
    # şimdiki fiyatın altında giriş: bekleyen limit emir
    place(px * 0.99, px * 0.98, px * 1.02, {'m': 'r', 'u': '$', 'r': 100, 'cs': 1})
    if page.is_hidden('#pos-sheet .pos-demo'): note("pozisyondan: sahipte demo bölümü yok")
    page.click('#pos-sheet [data-x="p"]'); page.wait_for_timeout(60)
    if 'Limit emir' not in page.text_content('#pos-sheet .pos-exn'): note(f"pozisyondan: limit emir açıklaması yok ({page.text_content('#pos-sheet .pos-exn')!r})")
    shot(page, 'pt-6-pos-demo.png')
    page.click('#pos-sheet [data-pos="trade"]'); page.wait_for_timeout(250)
    s = st(page)
    if len(s['ord']) != 1 or s['ord'][0]['typ'] != 'lim' or not near(s['ord'][0]['p'], px * 0.99): note(f"pozisyondan: bekleyen emir verilmedi ({s['ord']})")
    elif not near(s['ord'][0]['u'] * (px * 0.99 - px * 0.98), 100, 1e-6): note("pozisyondan: emrin riski 100 $ değil")
    if page.evaluate("__st('gr-chart').n") != 0: note("pozisyondan: işlem açılınca pozisyon çizimi kalktı değil (çift çizgi olur)")
    if page.evaluate("!!document.getElementById('pos-sheet').open"): note("pozisyondan: pencere kapanmadı")
    # piyasa: şimdiki fiyat stopun altındaysa uyarı ve düğme kapalı
    place(px * 1.05, px * 1.03, px * 1.10, {'m': 'r', 'u': '$', 'r': 100, 'cs': 1})
    page.click('#pos-sheet [data-x="m"]'); page.wait_for_timeout(60)
    if 'stop ile hedefin arasında değil' not in page.text_content('#pos-sheet .pos-exn'): note(f"pozisyondan: piyasa uyarısı yok ({page.text_content('#pos-sheet .pos-exn')!r})")
    if not page.is_disabled('#pos-sheet [data-pos="trade"]'): note("pozisyondan: imkânsız piyasa işleminde düğme açık")
    page.click('#pos-sheet [data-pos="no"]'); page.wait_for_timeout(80)
    page.evaluate("__pick('gr-chart').clearDrawings()")
    # piyasa: %1 risk, 20.000 kasa → 200 $ (lot gerçek fiyata göre)
    place(px, px * 0.99, px * 1.03, {'m': 'r', 'u': '%', 'r': 1, 'a': 20000, 'cs': 1})
    page.click('#pos-sheet [data-x="m"]'); page.wait_for_timeout(60)
    page.click('#pos-sheet [data-pos="trade"]'); page.wait_for_timeout(250)
    s = st(page)
    if len(s['pos']) != 1: note(f"pozisyondan: piyasa işlemi açılmadı ({s['pos']}, {page.text_content('#pos-sheet .pos-err')!r})")
    elif not near(s['pos'][0]['u'] * (s['pos'][0]['e'] - s['pos'][0]['sl']), 200, 1e-6): note("pozisyondan: %1 risk (20.000 kasa) 200 $ değil")
    ctx.close()

    # ---------------- site kapalıyken: mumlarla denetim ----------------
    ctx = new_ctx(br, {"width": 1280, "height": 800}); page = ctx.new_page(); errs(page, 'kapalıyken'); load(page)
    # uygulama 3 saatlik aradan sonra 1 dakikalık mumları "son denetim − 1 dk"dan ister: test de aynı mumları alır
    T = page.evaluate("Math.floor((Date.now() - 3 * 3600e3) / 60000) * 60000")
    kl = page.evaluate("async T => { const r = await AD.data.klines('ETHUSDT', '1m', { startTime: T - 60000, limit: 1000 }); return r.rows.filter(k => k.t + 60000 > T).map(k => [k.t, k.o, k.h, k.l, k.c]); }", T)
    lo = min(k[3] for k in kl); hi = max(k[2] for k in kl)
    tiny = (hi - lo) * 0.0001
    stt = {"v": 1, "start": 10000, "bal": 10000, "fee": 0, "seq": 5, "last": T, "hist": [], "ord": [],
           "pos": [{"id": "pa", "s": "ETHUSDT", "side": 1, "u": 1, "cs": 1, "e": kl[0][1], "t": T - 120000, "sl": lo + tiny, "sl0": lo + tiny, "tp": hi * 10, "tp0": hi * 10},
                   {"id": "pb", "s": "ETHUSDT", "side": -1, "u": 1, "cs": 1, "e": kl[0][1], "t": T - 120000, "sl": hi * 10, "tp": lo + tiny, "tp0": lo + tiny}]}
    page.evaluate("v => localStorage.setItem('ad.pt', JSON.stringify(v))", stt)
    load(page); page.wait_for_timeout(1500)
    s = st(page)
    why = sorted((h['id'], h['why']) for h in s['hist'])
    if why != [('pa', 'sl'), ('pb', 'tp')]: note(f"kapalıyken: mumlarla stop / hedef denetlenmedi ({why}, açık: {[q['id'] for q in s['pos']]})")
    tt = page.evaluate("(document.getElementById('ad-toast') || {}).textContent || ''")
    if 'kapanan işlem' not in tt: note(f"kapalıyken: bilgi yazısı çıkmadı ({tt!r})")
    ctx.close()

    # ---------------- varlık sıfır, sıfırlama ----------------
    ctx = new_ctx(br, {"width": 1280, "height": 800}); page = ctx.new_page(); errs(page, 'sıfır'); load(page)
    page.on("dialog", lambda d: d.accept())
    px = page.evaluate(LAST); tick(page, px)
    r = page.evaluate("([s, p]) => AD.paper.fromPos(s, { side: 1, e: p, sl: p * 0.5, tp: p * 2, z: { m: 'q', q: 100, cs: 1 }, exec: 'm' }, p)", ['ETHUSDT', px])
    if not r.get('ok'): note(f"sıfır: büyük işlem açılmadı ({r})")
    r2 = page.evaluate("([s, p]) => AD.paper.fromPos(s, { side: 1, e: p, sl: p * 0.5, tp: p * 2, z: { m: 'q', q: 100000, cs: 1 }, exec: 'm' }, p)", ['ETHUSDT', px])
    if r2.get('ok') or 'katını geçemez' not in (r2.get('err') or ''): note(f"sıfır: kaldıraç sınırı yok ({r2})")
    tick(page, px * 0.99)
    tick(page, px * 0.9)
    s = st(page)
    if s['pos'] or not s['hist'] or s['hist'][-1]['why'] != 'mc': note(f"sıfır: varlık sıfırın altına inince işlem kapanmadı ({s['hist'][-1:]})")
    page.click("#gr-tools [data-act='x-pt']"); page.wait_for_timeout(200); tab(page, 'stats')
    page.fill("#pt-sheet [data-set='start']", '100.000'); page.click("#pt-sheet [data-act='reset']"); page.wait_for_timeout(200)
    s = st(page)
    if s['start'] != 100000 or s['bal'] != 100000 or s['hist'] or s['pos']: note(f"sıfır: hesap sıfırlanmadı ({s['start']}, {s['bal']}, {len(s['hist'])})")
    ctx.close()

    # ---------------- telefon ----------------
    ctx = new_ctx(br, {"width": 390, "height": 844}, mobile=True); page = ctx.new_page(); errs(page, 'telefon'); load(page)
    page.click("#gr-tools [data-act='x-pt']"); page.wait_for_timeout(250)
    if not page.evaluate("document.getElementById('pt-sheet').matches(':modal')"): note("telefon: pencere alttan (modal) açılmadı")
    page.fill("#pt-sheet [data-tkv='q']", '0,3'); page.tap('#pt-sheet .pt-go'); page.wait_for_timeout(200)
    if len(st(page)['pos']) != 1: note("telefon: işlem açılmadı")
    shot(page, 'pt-7-phone.png')
    ctx.close()

    # ---------------- çoklu grafik: pencere yüzer ----------------
    ctx = new_ctx(br, {"width": 1366, "height": 820}, pre="try{localStorage.setItem('ad.mc', JSON.stringify({n:2,c:[]}))}catch(e){}"); page = ctx.new_page(); errs(page, 'çoklu'); load(page)
    page.click("#gr-tools [data-act='x-pt']"); page.wait_for_timeout(250)
    if page.evaluate("document.getElementById('pt-sheet').classList.contains('in-row')"): note("çoklu: pencere grafik ızgarasının içine girdi")
    if not opened(page): note("çoklu: pencere açılmadı")
    ctx.close()

    # ---------------- diller ----------------
    for lang in ['en', 'ru', 'ar', 'ja', 'az']:
        ctx = new_ctx(br, {"width": 1366, "height": 820}, lang=lang); page = ctx.new_page(); errs(page, 'dil ' + lang); load(page)
        page.evaluate("([s, p]) => { AD.paper.__tick(s, p); AD.paper.fromPos(s, { side: 1, e: p, sl: p * 0.99, tp: p * 1.02, z: { m: 'q', q: 1, cs: 1 }, exec: 'm' }, p); AD.paper.__tick(s, p * 1.03); }", ['ETHUSDT', page.evaluate(LAST)])
        page.click("#gr-tools [data-act='x-pt']"); page.wait_for_timeout(200)
        for k in ('trade', 'open', 'hist', 'stats'):
            tab(page, k); txt = page.inner_text('#pt-sheet')
            if re.search(r'\b(pt|pos)\.[a-zA-Z]', txt): note(f"[{lang}] demo hesapta çevrilmemiş anahtar ({k}): {txt[:100]!r}")
        if lang == 'ar': shot(page, 'pt-8-ar.png')
        ctx.close()
    br.close()
srv.shutdown()
print("\n".join(problems) if problems else "Sorun yok.")
sys.exit(1 if problems else 0)
