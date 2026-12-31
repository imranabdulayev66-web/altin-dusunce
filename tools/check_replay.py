#!/usr/bin/env python3
"""Sahip modundaki "zamanı geri alma"yı tarayıcıda dener (grafik sayfası):
- sahip değilken düğme yok, "ücretli sürümde yakında" notu görünür; sahipken düğme ve sahip notu var;
- düğme seçme kipini açar (durum "Geri sarma"), fareyle gezerken imlecin sağı kararır; tıklanan mumda grafik kesilir;
- 1 mum ileri / geri, oynat / duraklat, hız (saklanır), klavye (Shift+→ / Shift+←, Boşluk);
- zaman dilimi değişince aynı andan sürer (o ana kadar kapanmış son mum), geri dönünce aynı mum;
- yeniden seçim bütün mumları gösterir, Esc eski yere döner; "Canlıya dön" bütün mumları geri getirir; sembol değişince kapanır;
- telefonda dokunarak seçilir, çubuk ekrana sığar; yan çevrilmiş tam ekranda da görünür.
Gerçek sahip kodu kullanılmaz: yalnızca bu test için kod üretilir, config.js yalnızca test tarayıcısında değişir.
Kullanım: python3 tools/check_replay.py <cikti-klasoru|"">"""
import sys, json, re, hashlib, secrets, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
from drawkit import HOOK, HELP, Touch
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
PORT = 8811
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

def new_ctx(br, vp, owner=True, mobile=True):
    ctx = br.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1)
    ctx.add_init_script("try{localStorage.setItem('ad.lang','tr')}catch(e){}")
    if owner: ctx.add_init_script(f"try{{localStorage.setItem('ad.owner', {json.dumps(CODE)})}}catch(e){{}}")
    ctx.add_init_script(HOOK)
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
    ctx.route("**/assets/js/config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=cfg))
    return ctx

def errs(page, tag):
    page.on("pageerror", lambda e: note(f"[{tag}] sayfa hatası: {e}"))
    page.on("console", lambda m: m.type == "error" and 'ERR_' not in m.text and 'WebSocket connection' not in m.text and note(f"[{tag}] konsol: {m.text[:160]}"))

def load(page):
    page.goto(URL); page.wait_for_timeout(1600); page.evaluate(HELP)

ST = """() => { const c = __pick('gr-chart'), b = document.getElementById('gr-rp'), d = c.data;
  return { n: d.length, t: d.length ? d[d.length - 1].t : 0, ct: d.length ? d[d.length - 1].ct : 0, pick: c.cutPick, cd: !!c.o.countdown, off: c.offset,
    bar: !!b && !b.hidden, picking: !!b && b.classList.contains('picking'), time: b ? (b.querySelector('.rp-t') || {}).textContent || '' : '',
    spd: b && b.querySelector('[data-rp="spd"]') ? b.querySelector('[data-rp="spd"]').textContent : '',
    state: document.getElementById('gr-state').className, pressed: (document.querySelector('#gr-tools [data-act="x-rp"]') || {}).getAttribute ? document.querySelector('#gr-tools [data-act="x-rp"]').getAttribute('aria-pressed') : null }; }"""

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

    # 1) sahip değil: düğme yok, "yakında" notu var
    ctx = new_ctx(br, {"width": 1366, "height": 800}, owner=False, mobile=False); page = ctx.new_page(); errs(page, 'ziyaretçi'); load(page)
    if page.locator("#gr-tools [data-act='x-rp']").count(): note("ziyaretçi: zamanı geri alma düğmesi görünüyor")
    if page.locator("#gr-soon").is_hidden() or not page.locator("#gr-own").is_hidden(): note("ziyaretçi: notlar yanlış (yakında notu görünmeli, sahip notu gizli)")
    ctx.close()

    # 2) sahip, fare
    ctx = new_ctx(br, {"width": 1366, "height": 800}, mobile=False); page = ctx.new_page(); errs(page, 'sahip'); load(page)
    S = lambda: page.evaluate(ST)
    if not page.locator("#gr-tools [data-act='x-rp']").count(): note("sahip: zamanı geri alma düğmesi yok"); ctx.close(); br.close(); srv.shutdown(); print("\n".join(problems)); sys.exit(1)
    if not page.locator("#gr-soon").is_hidden() or page.locator("#gr-own").is_hidden(): note("sahip: notlar yanlış (sahip notu görünmeli)")
    N0 = S()['n']
    page.click("#gr-tools [data-act='x-rp']"); page.wait_for_timeout(150); s = S()
    if not (s['bar'] and s['picking'] and s['pick']): note(f"sahip: düğme seçme kipini açmadı {s}")
    if 'is-replay' not in s['state']: note(f"sahip: durum 'Geri sarma' değil ({s['state']})")
    if s['pressed'] != 'true': note("sahip: araç satırındaki düğme basılı görünmüyor")
    B = page.evaluate("__box('gr-chart')"); X = lambda f: B['x'] + B['pw'] * f; Y = lambda f: B['y'] + B['top'] + B['ph'] * f
    page.mouse.move(X(0.55), Y(0.5)); page.wait_for_timeout(120)
    hv = page.evaluate("__pick('gr-chart').hover")
    shot(page, "rp-1-secim.png")
    page.mouse.click(X(0.55), Y(0.5)); page.wait_for_timeout(200); s = S()
    if s['pick'] or s['picking']: note("sahip: tıklayınca seçme kipi kapanmadı")
    if s['n'] != hv + 1: note(f"sahip: grafik tıklanan mumda kesilmedi (mum {hv}, görünen {s['n']})")
    if s['cd']: note("sahip: geri alırken mum geri sayımı açık kaldı")
    if not s['time'] or s['time'] == 'Bir mum seç': note(f"sahip: çubukta mumun zamanı yok ({s['time']!r})")
    cut_n, cut_t = s['n'], s['t']
    shot(page, "rp-2-kesik.png")
    # ileri / geri
    page.click("#gr-rp [data-rp='fwd']"); page.wait_for_timeout(60)
    if S()['n'] != cut_n + 1: note("sahip: 1 mum ileri çalışmadı")
    page.click("#gr-rp [data-rp='back']"); page.click("#gr-rp [data-rp='back']"); page.wait_for_timeout(60)
    if S()['n'] != cut_n - 1: note("sahip: 1 mum geri çalışmadı")
    # klavye
    page.mouse.move(X(0.3), Y(0.3)); page.keyboard.press('Shift+ArrowRight'); page.keyboard.press('Shift+ArrowRight'); page.wait_for_timeout(60)
    if S()['n'] != cut_n + 1: note(f"sahip: Shift+→ çalışmadı ({S()['n']} != {cut_n + 1})")
    page.keyboard.press('Shift+ArrowLeft'); page.wait_for_timeout(60)
    if S()['n'] != cut_n: note("sahip: Shift+← çalışmadı")
    # sola kaydırınca eski mumlar yüklenir; geri almanın yeri bozulmaz, 1 mum ileri doğru mumu getirir
    s = S(); t_b, n_b = s['t'], s['n']
    page.evaluate("__pick('gr-chart').o.onNeedMore()"); page.wait_for_timeout(1300); s = S()
    if s['n'] <= n_b or s['t'] != t_b: note(f"sahip: geri alırken eski mumlar yüklenmedi ya da yer kaydı ({n_b}->{s['n']}, {t_b}->{s['t']})")
    page.click("#gr-rp [data-rp='fwd']"); page.wait_for_timeout(60); s = S()
    if s['t'] <= t_b: note("sahip: eski mumlar yüklendikten sonra 1 mum ileri yanlış mum getirdi")
    page.click("#gr-rp [data-rp='back']"); page.wait_for_timeout(60)
    cut_n = S()['n']
    # hız: 1× -> 2× -> 4× -> 10× (saklanır)
    sp0 = S()['spd']
    for _ in range(3): page.click("#gr-rp [data-rp='spd']")
    s = S()
    if s['spd'] != '10×': note(f"sahip: hız 10× olmadı ({sp0} -> {s['spd']})")
    if page.evaluate("localStorage.getItem('ad.rp.spd')") != '10': note("sahip: hız saklanmadı")
    # oynat: 10 mum / sn
    n1 = S()['n']; page.click("#gr-rp [data-rp='play']"); page.wait_for_timeout(750)
    n2 = S()['n']; page.click("#gr-rp [data-rp='play']"); page.wait_for_timeout(300); n3 = S()['n']; page.wait_for_timeout(300); n4 = S()['n']
    if n2 - n1 < 4: note(f"sahip: oynat ilerlemedi ({n1} -> {n2})")
    if n4 != n3: note("sahip: duraklat durdurmadı")
    # Boşluk
    page.mouse.click(X(0.95), Y(0.95)); page.keyboard.press('Space'); page.wait_for_timeout(450); page.keyboard.press('Space'); page.wait_for_timeout(200)
    n5 = S()['n']
    if n5 - n4 < 2: note(f"sahip: Boşluk oynatmadı ({n4} -> {n5})")
    page.wait_for_timeout(250)
    if S()['n'] != n5: note("sahip: Boşluk durdurmadı")
    # zaman dilimi: 1h -> 4h -> 1h (aynı an)
    s = S(); now_ct, now_t = s['ct'], s['t']
    page.click("#gr-iv [data-iv='4h']"); page.wait_for_timeout(1400); s = S()
    if not s['bar'] or s['picking']: note(f"sahip: 4 saatliğe geçince geri alma sürmedi {s}")
    elif s['ct'] > now_ct: note(f"sahip: 4 saatlikte gelecekteki mum görünüyor ({s['ct']} > {now_ct})")
    elif now_ct - s['ct'] > 4 * 3600e3: note("sahip: 4 saatlikte son mum çok geride")
    page.click("#gr-iv [data-iv='1h']"); page.wait_for_timeout(1400); s = S()
    if s['t'] != now_t: note(f"sahip: 1 saatliğe dönünce aynı mum değil ({s['t']} != {now_t})")
    # yeniden seçim + Esc
    nb = S()['n']
    page.click("#gr-rp [data-rp='pick']"); page.wait_for_timeout(150); s = S()
    if not s['pick'] or s['n'] <= nb: note(f"sahip: yeniden seçimde bütün mumlar görünmedi ({nb} -> {s['n']})")
    page.keyboard.press('Escape'); page.wait_for_timeout(150); s = S()
    if s['pick'] or s['n'] != nb or s['t'] != now_t: note(f"sahip: Esc eski yere dönmedi ({s['n']} != {nb})")
    if page.evaluate("!!document.querySelector('#gr-card.is-full')"): note("sahip: Esc tam ekranı etkiledi")
    # canlıya dön
    page.click("#gr-rp [data-rp='exit']"); page.wait_for_timeout(200); s = S()
    if s['bar'] or s['pick'] or 'is-replay' in s['state']: note(f"sahip: canlıya dönünce geri alma kapanmadı {s}")
    if s['n'] < N0: note(f"sahip: canlıya dönünce mumlar geri gelmedi ({s['n']} < {N0})")
    if not s['cd']: note("sahip: canlıya dönünce mum geri sayımı geri gelmedi")
    if s['pressed'] != 'false': note("sahip: araç satırındaki düğme basılı kaldı")
    # sembol değişince kapanır
    page.click("#gr-tools [data-act='x-rp']"); page.wait_for_timeout(100); page.mouse.click(X(0.5), Y(0.5)); page.wait_for_timeout(150)
    page.click("#gr-sym-btn"); page.wait_for_timeout(250); page.click("#gr-sym-list [data-s='ETHUSDT']"); page.wait_for_timeout(1400); s = S()
    if s['bar'] or 'is-replay' in s['state']: note("sahip: sembol değişince geri alma kapanmadı")
    # tam ekranda çubuk görünür
    page.click("#gr-tools [data-act='x-rp']"); page.wait_for_timeout(100); page.mouse.click(X(0.5), Y(0.5)); page.wait_for_timeout(150)
    page.click("#gr-tools [data-act='full']"); page.wait_for_timeout(300)
    vb = page.locator('#gr-rp').bounding_box()
    if not vb or vb['y'] < 0 or vb['y'] + vb['height'] > 800: note(f"sahip: tam ekranda çubuk görünmüyor ({vb})")
    shot(page, "rp-3-tam-ekran.png")
    ctx.close()

    # 3) telefon: dokunarak seç
    ctx = new_ctx(br, {"width": 390, "height": 844}); page = ctx.new_page(); errs(page, 'tel'); load(page); tc = Touch(ctx, page)
    S = lambda: page.evaluate(ST)
    tc.tap(*(lambda b: (b['x'] + b['width'] / 2, b['y'] + b['height'] / 2))(page.locator("#gr-tools [data-act='x-rp']").bounding_box()))
    page.wait_for_timeout(200)
    if not S()['pick']: note("tel: düğmeye dokununca seçme kipi açılmadı")
    B = page.evaluate("__box('gr-chart')"); X = lambda f: B['x'] + B['pw'] * f; Y = lambda f: B['y'] + B['top'] + B['ph'] * f
    tc.tap(X(0.6), Y(0.5)); page.wait_for_timeout(200); s = S()
    if s['pick'] or not s['bar']: note(f"tel: dokununca grafik kesilmedi {s}")
    bb = page.locator('#gr-rp').bounding_box()
    if bb['x'] < 0 or bb['x'] + bb['width'] > 390.5: note(f"tel: çubuk ekrana sığmıyor ({bb})")
    small = page.evaluate("[...document.querySelectorAll('#gr-rp button')].filter(b => !b.hidden && b.getBoundingClientRect().height < 34).length")
    if small: note(f"tel: çubukta {small} düğme 34 pikselden küçük")
    n0 = s['n']; tc.tap(*(lambda b: (b['x'] + b['width'] / 2, b['y'] + b['height'] / 2))(page.locator("#gr-rp [data-rp='fwd']").bounding_box())); page.wait_for_timeout(100)
    if S()['n'] != n0 + 1: note("tel: 1 mum ileri dokunuşla çalışmadı")
    shot(page, "rp-4-tel.png")
    ctx.close()

    # 4) yan çevrilmiş telefon: tam ekranda çubuk
    ctx = new_ctx(br, {"width": 844, "height": 390}); page = ctx.new_page(); errs(page, 'yatay'); load(page); tc = Touch(ctx, page)
    S = lambda: page.evaluate(ST)
    page.evaluate("document.querySelector('#gr-tools [data-act=\"x-rp\"]').click()"); page.wait_for_timeout(200)
    B = page.evaluate("__box('gr-chart')"); X = lambda f: B['x'] + B['pw'] * f; Y = lambda f: B['y'] + B['top'] + B['ph'] * f
    tc.tap(X(0.5), Y(0.5)); page.wait_for_timeout(200)
    vb = page.locator('#gr-rp').bounding_box(); cvb = page.locator('#gr-cv').bounding_box()
    if not S()['bar'] or not vb or vb['y'] + vb['height'] > 390: note(f"yatay: çubuk görünmüyor ({vb})")
    elif cvb['height'] < 200: note(f"yatay: grafik çok küçüldü ({cvb['height']})")
    if page.evaluate("getComputedStyle(document.querySelector('#gr-cv .ch-hint')).display") != 'none': note("yatay: araç seçili değilken tam ekranda 'aracı bırak' düğmesi görünüyor")
    shot(page, "rp-5-yatay.png")
    ctx.close()
    br.close()
srv.shutdown()
print("\n".join(problems) if problems else "Sorun yok.")
sys.exit(1 if problems else 0)
