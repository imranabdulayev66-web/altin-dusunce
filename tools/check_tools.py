#!/usr/bin/env python3
"""Çizim araçları penceresi, yeni çizim araçları ve favori çubuğu — gerçek dokunuşla (telefon), yatay tam ekranda, fareyle ve 15 dilde:
- "Çizimler" düğmesi soldan açılan pencereyi açar / kapatır; pencerede bütün araçlar gruplar hâlinde adlarıyla; dışarı dokununca kapanır,
  "açık kalsın" seçilince araç seçildikten sonra da açık kalır; geniş ekranda kendiliğinden açık kalır, Esc kapatır;
- her araç parmakla çizilir (bas-sürükle, nokta nokta, fırça, tek dokunuş), doğru nokta sayısıyla kaydedilir, seçili kalır ve dokununca bulunur;
- çok noktalı araçta ipucu kaçıncı noktada olunduğunu söyler, "Geri al" son noktayı siler, ipucundaki × aracı bırakır;
- çok noktalı çizim gövdesinden taşınır; pozisyon kutusunun hedef ve genişlik noktaları sürüklenir;
- mıknatıs noktayı mumun fiyatına yapıştırır; "çizimleri gizle" çizimleri gizler ve seçilmez yapar;
- yıldız aracı favori çubuğuna ekler, çubuktan araç seçilir; çubuk tutamağından sürüklenip bırakılır, yeri saklanır
  (normal ve tam ekran ayrı), araç satırına geri bırakınca yerine oturur; çubuğu sürüklerken grafik kaymaz;
- eski biçimli kayıtlar (a / b / p) yeni biçime çevrilir; çizimler yenileyince geri gelir;
- 15 dilde pencerede adlar kesilmez, düğmeler taşmaz; Arapçada pencere sağdan (başlangıç tarafından) açılır.
Kullanım: python3 tools/check_tools.py [çıktı-klasörü]"""
import sys, json, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
from drawkit import HOOK, HELP, Touch
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].strip() else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
LANGS = ['tr', 'az', 'en', 'ru', 'de', 'fr', 'es', 'pt', 'ar', 'hi', 'zh', 'ja', 'ko', 'vi', 'id']
PORT = 8796
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m); print('  !', m)
def shot(page, name):
    if OUT: page.screenshot(path=str(OUT / name))
def new_ctx(br, vp, mobile=True, lang='tr'):
    ctx = br.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1, timezone_id='Asia/Baku')
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}"); ctx.add_init_script(HOOK)
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle); mock_api.lab_open(ctx)
    return ctx
def errs(page, tag):
    page.on("console", lambda m: m.type == "error" and 'WebSocket' not in m.text and '400' not in m.text and note(f"[{tag}] console: {m.text[:200]}"))
    page.on("pageerror", lambda e: note(f"[{tag}] PAGEERROR: {e}"))
def mid(page, sel):
    b = page.locator(sel).first.bounding_box()
    return (b['x'] + b['width'] / 2, b['y'] + b['height'] / 2) if b else None
near = lambda a, b, tol=1.6: abs(a[0] - b[0]) <= tol and abs(a[1] - b[1]) <= tol
CID, BAR, CARD = 'gr-chart', '#gr-tools', '#gr-card'

def load(page, url="grafik.html#BTCUSDT-1h"):
    page.goto(base + url); page.wait_for_timeout(1700); page.evaluate(HELP); page.evaluate("__still()")

def kit(page, tc):
    """Bir sayfa için kısayollar"""
    S = lambda: page.evaluate("id => __st(id)", CID)
    B = page.evaluate("id => __box(id)", CID)
    X = lambda f: B['x'] + B['pw'] * f
    Y = lambda f: B['y'] + B['top'] + B['ph'] * f
    is_open = lambda: page.locator('.dt-panel.open').count() > 0
    def open_panel():
        if not is_open(): tc.tap(*mid(page, f"{BAR} [data-act='draw']")); page.wait_for_timeout(330)
    def reveal(k):                                                 # pencerenin içinde aracı görünür yap (sayfayı kaydırmadan)
        page.evaluate("""k => { const el = document.querySelector('.dt-panel.open [data-pick="' + k + '"]'), b = el.closest('.dt-body');
          b.scrollTop += el.getBoundingClientRect().top - b.getBoundingClientRect().top - b.clientHeight / 2 + el.offsetHeight / 2; }""", k)
        page.wait_for_timeout(40)
    def pick(k, close=True):
        open_panel(); reveal(k)
        tc.tap(*mid(page, f".dt-panel.open [data-pick='{k}']")); page.wait_for_timeout(60)
        if close and is_open(): tc.tap(*mid(page, ".dt-panel.open [data-dtp='x']"))
        page.wait_for_timeout(300)
    last = lambda: page.evaluate("id => __scrAll(id)", CID)
    hit = lambda x, y: page.evaluate("([id, x, y]) => __hitAt(id, x, y)", [CID, x, y])
    clear = lambda: page.evaluate("id => { const c = __pick(id); c.clearDrawings(); c.uh = []; c.select(-1); }", CID)
    hint = lambda: page.evaluate("(() => { const h = document.querySelector('#gr-cv .ch-hint'); return h && !h.hidden ? h.querySelector('.ht').textContent : ''; })()")
    return S, X, Y, is_open, open_panel, pick, last, hit, clear, hint

def draw_tool(page, tc, k, n, X, Y):
    """Aracı parmakla çiz: fırça bir yol, tek noktalı araç dokunuş, iki nokta bas-sürükle, fazlası önce iki nokta sonra dokunuşlar"""
    P = [(X(0.12) + 34 * i, Y(0.62) - (46 if i % 2 else 0) - 6 * i) for i in range(6)]
    if n == 0: tc.path([(X(0.15) + 9 * i, Y(0.5) + (14 if i % 2 else -14)) for i in range(18)])
    elif n == 1: tc.tap(X(0.4), Y(0.5))
    else:
        tc.drag(P[0], P[1])
        for i in range(2, n): tc.tap(*P[i])
    page.wait_for_timeout(60)
    return P

def phone(br):
    ctx = new_ctx(br, {"width": 390, "height": 844}); page = ctx.new_page(); errs(page, 'telefon')
    load(page); tc = Touch(ctx, page)
    S, X, Y, is_open, open_panel, pick, last, hit, clear, hint = kit(page, tc)
    tools = page.evaluate("AD.DRAW_TOOLS")
    # 1) pencere: kapalı başlar, düğmeyle açılır; bütün araçlar gruplar hâlinde
    if is_open(): note("telefon: pencere açık başladı")
    open_panel()
    if not is_open() or page.get_attribute(f"{BAR} [data-act='draw']", 'aria-expanded') != 'true': note("telefon: 'Çizimler' düğmesi pencereyi açmadı")
    picks = page.evaluate("[...document.querySelectorAll('.dt-panel [data-pick]')].map(b => b.dataset.pick)")
    if sorted(picks) != sorted(tools.keys()): note(f"telefon: pencerede araçlar eksik / fazla: {sorted(set(tools) ^ set(picks))}")
    if page.locator('.dt-panel .dt-grp').count() != 8: note("telefon: pencerede 8 grup yok")
    pb = page.locator('.dt-panel').bounding_box(); wb = page.locator('#gr-cv').bounding_box()
    if abs(pb['x'] - wb['x']) > 1.5 or pb['width'] > wb['width'] - 40: note(f"telefon: pencere grafiğin solunda değil / çok geniş: {pb} {wb}")
    shot(page, "tel-1-pencere.png")
    # dışarı dokununca kapanır (telefonda "açık kalsın" kendiliğinden kapalı)
    tc.tap(wb['x'] + wb['width'] - 16, Y(0.5))
    page.wait_for_timeout(300)
    if is_open(): note("telefon: pencere dışına dokununca kapanmadı")
    # 2) her araç parmakla
    for k, n in tools.items():
        if k == 'txt': continue                                    # yazı aracı check_draw'da denetleniyor
        clear(); pick(k)
        if S()['tool'] != k: note(f"telefon: {k} pencereden seçilmedi"); continue
        if not hint(): note(f"telefon: {k} seçilince ipucu çıkmadı")
        draw_tool(page, tc, k, n, X, Y)
        s = S(); want = 3 if k in ('long', 'short') else n
        if s['n'] != 1 or s['dr'][0]['type'] != k: note(f"telefon: {k} çizilmedi ({s['n']}, pend {s['pend']})"); continue
        pts = s['dr'][0]['pts']
        if (want and len(pts) != want) or (not want and len(pts) < 5): note(f"telefon: {k} nokta sayısı yanlış: {len(pts)} ({want or '≥5'})")
        if s['sel'] != 0 or s['tool'] is not None: note(f"telefon: {k} çizildikten sonra seçili değil ya da araç bırakılmadı")
        if hint() and k != 'h': pass
        q = last()[0]; h = hit(*q)
        if not h or h['i'] != 0: note(f"telefon: {k} ilk noktasına dokununca bulunmadı ({h})")
    shot(page, "tel-2-son-arac.png")
    # 3) çok noktalı: ipucu sırayı söyler, "Geri al" son noktayı siler
    clear(); pick('ew5'); P = [(X(0.1) + 36 * i, Y(0.62) - (50 if i % 2 else 0) - 5 * i) for i in range(6)]
    if '1.' not in hint(): note(f"telefon: Elliott ipucu ilk noktayı söylemiyor: {hint()!r}")
    tc.drag(P[0], P[1]); s = S()
    if s['pend'] != 2: note(f"telefon: Elliott ilk sürüklemede iki nokta konmadı ({s['pend']})")
    if '3.' not in hint() or '6' not in hint(): note(f"telefon: Elliott ipucu sıradaki noktayı söylemiyor: {hint()!r}")
    tc.tap(*P[2]); s = S()
    if s['pend'] != 3: note(f"telefon: Elliott üçüncü nokta konmadı ({s['pend']})")
    tc.tap(*mid(page, f"{BAR} [data-act='undo']")); page.wait_for_timeout(60); s = S()
    if s['pend'] != 2 or s['tool'] != 'ew5': note(f"telefon: 'Geri al' son noktayı silmedi ({s['pend']}, {s['tool']})")
    for i in range(2, 6): tc.tap(*P[i])
    s = S()
    if s['n'] != 1 or len(s['dr'][0]['pts']) != 6: note(f"telefon: Elliott geri aldıktan sonra tamamlanmadı ({s['n']})")
    # ipucundaki × aracı bırakır
    pick('chan')
    if page.locator('#gr-cv .ch-hint .hx').is_hidden(): note("telefon: ipucunda 'aracı bırak' düğmesi yok")
    else:
        tc.tap(*mid(page, '#gr-cv .ch-hint .hx')); page.wait_for_timeout(60)
        if S()['tool'] is not None or hint(): note("telefon: × aracı bırakmadı / ipucu kalmadı")
    # 4) çok noktalı çizim gövdesinden taşınır (XABCD), bütün noktalar birlikte kayar
    clear(); pick('xabcd'); draw_tool(page, tc, 'xabcd', 5, X, Y)
    p0 = last(); sp = S()['sp']; g = ((p0[0][0] * 0.5 + p0[1][0] * 0.5), (p0[0][1] * 0.5 + p0[1][1] * 0.5))
    tc.drag(g, (g[0] + 40, g[1] + 30)); p1 = last()
    dx = [b[0] - a[0] for a, b in zip(p0, p1)]; dy = [b[1] - a[1] for a, b in zip(p0, p1)]
    if any(abs(v - 30) > 1.6 for v in dy) or max(dx) - min(dx) > 0.6 or abs(dx[0] - 40) > sp / 2 + 1: note(f"telefon: XABCD gövdeden taşınmadı: dx {dx} dy {dy}")
    # 5) uzun pozisyon: hedef noktası yukarı, genişlik sağa
    clear(); pick('long'); tc.tap(X(0.3), Y(0.55)); s = S()
    if s['n'] != 1: note("telefon: uzun pozisyon konmadı")
    else:
        e, t_, sl = last()
        tc.drag((e[0], t_[1]), (e[0], t_[1] - 30)); e1, t1, s1 = last()
        if abs(t1[1] - (t_[1] - 30)) > 1.6 or not near(e1, e, 0.6) or not near(s1, sl, 0.6): note(f"telefon: pozisyonun hedefi sürüklenmedi: {t_}->{t1}")
        tc.drag((t1[0], e1[1]), (t1[0] + 40, e1[1])); e2, t2, s2 = last()
        if abs((t2[0] - t1[0]) - 40) > S()['sp'] / 2 + 1 or abs(t2[0] - s2[0]) > 0.6: note(f"telefon: pozisyonun genişliği değişmedi: {t1[0]}->{t2[0]}")
        shot(page, "tel-3-pozisyon.png")
    # 6) mıknatıs: noktalar mumun fiyatına yapışır
    open_panel(); tc.tap(*mid(page, ".dt-panel.open [data-dtp='mag']")); page.wait_for_timeout(80)
    if not S()['mag'] or page.evaluate("localStorage.getItem('ad.dt.mag')") != 'true': note("telefon: mıknatıs açılmadı / saklanmadı")
    tc.tap(*mid(page, ".dt-panel.open [data-dtp='x']")); page.wait_for_timeout(300)
    clear(); pick('h')
    tgt = page.evaluate("""id => { const c = __pick(id), L = c.L, r = c.cv.getBoundingClientRect(), i = L.end - 4, k = c.data[i];
      return [L.xOf(i) + r.left, L.yOf(k.h) + r.top - 7, k.h]; }""", CID)
    tc.tap(tgt[0], tgt[1]); s = S()
    if s['n'] != 1 or abs(s['dr'][0]['pts'][0][1] - tgt[2]) > 1e-9: note(f"telefon: mıknatıs yatay çizgiyi mumun en yükseğine yapıştırmadı ({s['dr'][0]['pts'][0][1] if s['n'] else '-'} ~ {tgt[2]})")
    open_panel(); tc.tap(*mid(page, ".dt-panel.open [data-dtp='mag']")); page.wait_for_timeout(60)
    if S()['mag']: note("telefon: mıknatıs kapanmadı")
    # 7) çizimleri gizle / göster
    tc.tap(*mid(page, ".dt-panel.open [data-dtp='hide']")); page.wait_for_timeout(80); s = S()
    q = last()[0]
    if not s['hid'] or hit(X(0.5), q[1]): note("telefon: çizimleri gizle çalışmadı (gizli çizim seçilebiliyor)")
    if 'gizlendi' not in page.locator('#gr-cv .ch-toast').text_content(): note("telefon: gizleyince bildirim çıkmadı")
    tc.tap(*mid(page, ".dt-panel.open [data-dtp='hide']")); page.wait_for_timeout(80)
    if S()['hid']: note("telefon: çizimler yeniden gösterilmedi")
    # 8) "açık kalsın": araç seçilince pencere açık kalır
    tc.tap(*mid(page, ".dt-panel.open [data-dtp='pin']")); page.wait_for_timeout(60)
    pick('t', close=False)
    if not is_open(): note("telefon: 'açık kalsın' seçiliyken pencere kapandı")
    tc.tap(*mid(page, ".dt-panel.open [data-dtp='pin']")); page.wait_for_timeout(60)
    tc.tap(*mid(page, ".dt-panel.open [data-dtp='x']")); page.wait_for_timeout(300)
    page.evaluate("id => __pick(id).setTool(null)", CID)
    if page.evaluate("localStorage.getItem('ad.dt.pin')") != 'false': note("telefon: 'açık kalsın' seçimi saklanmadı")
    # 9) favoriler: yıldız ekler, çubuktan seçilir
    open_panel(); page.evaluate("""() => { const el = document.querySelector('.dt-panel.open [data-star="ew5"]'), b = el.closest('.dt-body'); b.scrollTop += el.getBoundingClientRect().top - b.getBoundingClientRect().top - 80; }""")
    page.wait_for_timeout(40); tc.tap(*mid(page, ".dt-panel.open [data-star='ew5']")); page.wait_for_timeout(80)
    favs = json.loads(page.evaluate("localStorage.getItem('ad.dt.fav')") or '[]')
    if 'ew5' not in favs or not page.locator(".dt-fav [data-fav='ew5']").count(): note(f"telefon: yıldız aracı favori çubuğuna eklemedi ({favs})")
    if 'Elliott' not in (page.locator('#gr-cv .ch-toast').text_content() or ''): note("telefon: favoriye ekleyince bildirim çıkmadı")
    tc.tap(*mid(page, ".dt-panel.open [data-dtp='x']")); page.wait_for_timeout(300)
    page.evaluate(f"document.querySelector('{BAR}').scrollLeft = 1e4"); page.wait_for_timeout(60)
    tc.tap(*mid(page, ".dt-fav [data-fav='ew5']")); page.wait_for_timeout(60)
    if S()['tool'] != 'ew5': note("telefon: favori çubuğundan araç seçilmedi")
    if page.get_attribute(".dt-fav [data-fav='ew5']", 'aria-pressed') != 'true': note("telefon: favori çubuğunda seçili araç belli değil")
    page.evaluate("id => __pick(id).setTool(null)", CID)
    page.evaluate(f"document.querySelector('{BAR}').scrollLeft = 0"); page.wait_for_timeout(60)
    # 10) favori çubuğu sürüklenip grafiğin üstüne bırakılır, yeri saklanır; grafik kaymaz
    g0 = page.locator('.dt-fav .dt-grip').bounding_box(); b0 = page.locator('.dt-fav').bounding_box(); s0 = S()
    gp = (g0['x'] + g0['width'] / 2, g0['y'] + g0['height'] / 2); dest = (gp[0] + 20, gp[1] + 240)
    tc.drag(gp, dest, steps=14); page.wait_for_timeout(80)
    b1 = page.locator('.dt-fav').bounding_box(); s1 = S()
    if not page.evaluate("document.querySelector('.dt-fav').classList.contains('float')"): note("telefon: favori çubuğu sürükleyince yüzer hâle geçmedi")
    # (araç satırında yarısı görünen çubuk, yüzmeye başlayınca ekranın içine çekilir: yatayda kartın sağ kenarında kalabilir)
    cr = page.evaluate(f"(() => {{ const c = document.querySelector('{CARD}'), r = c.getBoundingClientRect(); return r.left + c.clientLeft + c.clientWidth; }})()")
    wx = min(b0['x'] + 20, cr - b1['width'] - 4)
    if abs((b1['y'] - b0['y']) - 240) > 2 or abs(b1['x'] - wx) > 2: note(f"telefon: favori çubuğu parmağı izlemedi: x {b1['x']:.0f} ({wx:.0f}), dy {b1['y'] - b0['y']:.0f} (240)")
    if abs(s1['off'] - s0['off']) > 1e-6 or s1['n'] != s0['n'] or s1['tool'] is not None: note("telefon: favori çubuğunu sürüklerken grafik kaydı ya da çizim yapıldı")
    pos = json.loads(page.evaluate("localStorage.getItem('ad.dt.pos.gr-tools')") or '{}')
    if 'n' not in pos: note(f"telefon: favori çubuğunun yeri saklanmadı ({pos})")
    shot(page, "tel-4-favori-cubugu.png")
    n0 = S()['n']; page.reload(); page.wait_for_timeout(1700); page.evaluate(HELP)
    b2 = page.locator('.dt-fav').bounding_box()
    if not b2 or abs(b2['x'] - b1['x']) > 2 or abs(b2['y'] - b1['y']) > 2: note(f"telefon: yenileyince favori çubuğu yerinde değil: {b1} -> {b2}")
    if S()['n'] != n0: note(f"telefon: çizimler yenileyince geri gelmedi ({S()['n']}/{n0})")
    if page.evaluate("id => { const d = __pick(id).drawings; return d.every(x => Array.isArray(x.pts) && x.tm === 1); }", CID) is not True: note("telefon: kaydedilen çizimler yeni biçimde değil")
    # araç satırına geri bırakınca yerine oturur
    g1 = page.locator('.dt-fav .dt-grip').bounding_box(); tb = page.locator(BAR).bounding_box()
    tc.drag((g1['x'] + g1['width'] / 2, g1['y'] + g1['height'] / 2), (tb['x'] + tb['width'] * 0.6, tb['y'] + tb['height'] / 2), steps=14); page.wait_for_timeout(80)
    if not page.evaluate(f"document.querySelector('.dt-fav').classList.contains('dock') && document.querySelector('.dt-fav').parentElement === document.querySelector('{BAR}')"): note("telefon: araç satırına bırakınca favori çubuğu yerine oturmadı")
    if 'n' in json.loads(page.evaluate("localStorage.getItem('ad.dt.pos.gr-tools')") or '{}'): note("telefon: yerine oturunca saklanan yer silinmedi")
    # 11) eski biçimli kayıtlar çevrilir
    old = page.evaluate("""id => { const c = __pick(id), n = c.data.length;
      c.setDrawings([{ type: 't', a: [n - 30, c.data[n - 30].c], b: [n - 10, c.data[n - 10].c] }, { type: 'h', p: c.data[n - 1].c }, { type: 'zz', a: [1, 2], b: [3, 4] }, { type: 'fib', a: [1, 2] }]);
      return c.drawings.map(d => [d.type, d.tm, d.pts.length, d.pts[0][0] > 1e12]); }""", CID)
    if old != [['t', 1, 2, True], ['h', 1, 1, True]]: note(f"telefon: eski kayıtlar doğru çevrilmedi: {old}")
    ctx.close()

def landscape(br):
    ctx = new_ctx(br, {"width": 844, "height": 390}); page = ctx.new_page(); errs(page, 'yatay')
    load(page); tc = Touch(ctx, page)
    S, X, Y, is_open, open_panel, pick, last, hit, clear, hint = kit(page, tc)
    if not page.evaluate(f"document.querySelector('{CARD}').classList.contains('is-full')"): note("yatay: tam ekran olmadı")
    open_panel()
    pb = page.locator('.dt-panel').bounding_box(); wb = page.locator('#gr-cv').bounding_box()
    if pb['y'] < wb['y'] - 1 or pb['y'] + pb['height'] > wb['y'] + wb['height'] + 1: note(f"yatay: pencere grafiğin dışına taştı: {pb} {wb}")
    if not page.evaluate("(() => { const b = document.querySelector('.dt-panel .dt-body'); return b.scrollHeight > b.clientHeight && getComputedStyle(b).overflowY === 'auto'; })()"): note("yatay: pencere listesi kaydırılamıyor")
    shot(page, "yatay-1-pencere.png")
    tc.tap(*mid(page, ".dt-panel.open [data-dtp='x']")); page.wait_for_timeout(300)
    clear(); pick('short'); tc.tap(X(0.45), Y(0.4)); s = S()
    if s['n'] != 1 or s['dr'][0]['type'] != 'short': note("yatay: kısa pozisyon konmadı")
    else:
        e, t_, sl = [q[1] for q in s['dr'][0]['pts']]
        if not (t_ < e < sl): note(f"yatay: kısa pozisyonda hedef altta, stop üstte değil: {t_} {e} {sl}")
    # tek satırlık kayan üst çubukta favori çubuğu görünmüyorsa grafiğin altında, yakınlaştırma düğmelerinin yanında başlar
    g = page.locator('.dt-fav .dt-grip').bounding_box()
    if not g or g['x'] < 0 or g['x'] + g['width'] > 844 or g['y'] + g['height'] > 390: note(f"yatay: favori çubuğunun tutamağı ekranda değil: {g}")
    zb = page.locator('#gr-cv .ch-zoom').bounding_box(); fb0 = page.locator('.dt-fav').bounding_box()
    if zb and (fb0['x'] < zb['x'] + zb['width'] or abs((fb0['y'] + fb0['height'] / 2) - (zb['y'] + zb['height'] / 2)) > 3): note(f"yatay: favori çubuğu yakınlaştırma düğmelerinin yanında değil: {fb0} {zb}")
    shot(page, "yatay-1b-cubuk.png")
    # favori çubuğunu "Mum" seçiminin yanına bırak: tam ekranın yeri ayrı saklanır
    ts = page.locator('#gr-type').bounding_box()
    tc.drag((g['x'] + g['width'] / 2, g['y'] + g['height'] / 2), (ts['x'] + ts['width'] + 22, ts['y'] + ts['height'] / 2 + 46), steps=14); page.wait_for_timeout(80)
    pos = json.loads(page.evaluate("localStorage.getItem('ad.dt.pos.gr-tools')") or '{}')
    if 'f' not in pos or 'n' in pos: note(f"yatay: tam ekranın yeri ayrı saklanmadı: {pos}")
    fb = page.locator('.dt-fav').bounding_box(); cb = page.locator(CARD).bounding_box()
    if fb['x'] < cb['x'] or fb['y'] < cb['y'] or fb['x'] + fb['width'] > cb['x'] + cb['width'] + 0.5 or fb['y'] + fb['height'] > cb['y'] + cb['height'] + 0.5: note("yatay: favori çubuğu ekranın dışına çıktı")
    shot(page, "yatay-2-cubuk.png")
    # çubuğu ekranın dışına sürüklemek: kenarda kalır
    g = page.locator('.dt-fav .dt-grip').bounding_box()
    tc.drag((g['x'] + g['width'] / 2, g['y'] + g['height'] / 2), (900, 420), steps=10); page.wait_for_timeout(80)
    fb = page.locator('.dt-fav').bounding_box()
    if fb['x'] + fb['width'] > 844 or fb['y'] + fb['height'] > 390: note(f"yatay: favori çubuğu ekranın dışına itilebildi: {fb}")
    ctx.close()

def mouse(br):
    ctx = new_ctx(br, {"width": 1366, "height": 768}, mobile=False); page = ctx.new_page(); errs(page, 'fare')
    load(page); tc = Touch(ctx, page)
    S, X, Y, is_open, open_panel, pick, last, hit, clear, hint = kit(page, tc)
    page.click(f"{BAR} [data-act='draw']"); page.wait_for_timeout(330)
    if not is_open(): note("fare: pencere açılmadı")
    if not page.evaluate("!!(document.activeElement && document.activeElement.closest('.dt-panel'))"): note("fare: pencere açılınca klavye odağı pencereye geçmedi")
    page.keyboard.press('Escape'); page.wait_for_timeout(300)
    if is_open(): note("fare: Esc pencereyi kapatmadı")
    if not page.evaluate(f"document.activeElement === document.querySelector('{BAR} [data-act=draw]')"): note("fare: pencere kapanınca odak 'Çizimler' düğmesine dönmedi")
    page.click(f"{BAR} [data-act='draw']"); page.wait_for_timeout(330)
    clear(); page.click(".dt-panel.open [data-pick='chan']"); page.wait_for_timeout(80)
    if not is_open(): note("fare: geniş ekranda pencere araç seçilince kapandı (açık kalmalıydı)")
    P = [(X(0.45), Y(0.6)), (X(0.7), Y(0.35)), (X(0.6), Y(0.75))]
    page.mouse.click(*P[0]); page.mouse.move(*P[1], steps=4); s = S()
    if s['pend'] != 1: note(f"fare: kanalın ilk noktası tıklayınca konmadı ({s['pend']})")
    page.mouse.click(*P[1]); page.mouse.move(*P[2], steps=4); page.mouse.click(*P[2]); page.wait_for_timeout(60); s = S()
    if s['n'] != 1 or s['dr'][0]['type'] != 'chan' or len(s['dr'][0]['pts']) != 3: note(f"fare: kanal tıklayarak çizilmedi ({s['n']})")
    shot(page, "fare-1-kanal.png")
    page.keyboard.press('Escape'); page.wait_for_timeout(300)
    if is_open(): note("fare: Esc pencereyi kapatmadı (çizimden sonra)")
    # favori çubuğu fareyle sürüklenir, klavyeyle taşınır, çift tıkla yerine oturur
    g = page.locator('.dt-fav .dt-grip').bounding_box(); s0 = S()
    page.mouse.move(g['x'] + g['width'] / 2, g['y'] + g['height'] / 2); page.mouse.down()
    page.mouse.move(X(0.5), Y(0.5), steps=10); page.mouse.up(); page.wait_for_timeout(80); s1 = S()
    if not page.evaluate("document.querySelector('.dt-fav').classList.contains('float')"): note("fare: favori çubuğu sürüklenmedi")
    if abs(s1['off'] - s0['off']) > 1e-6: note("fare: favori çubuğunu sürüklerken grafik kaydı")
    b0 = page.locator('.dt-fav').bounding_box()
    page.focus('.dt-fav .dt-grip'); page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowDown'); page.wait_for_timeout(40)
    b1 = page.locator('.dt-fav').bounding_box()
    if abs((b1['x'] - b0['x']) - 10) > 1 or abs((b1['y'] - b0['y']) - 10) > 1: note("fare: favori çubuğu klavyeyle taşınmadı")
    page.dblclick('.dt-fav .dt-grip'); page.wait_for_timeout(80)
    if not page.evaluate(f"document.querySelector('.dt-fav').parentElement === document.querySelector('{BAR}')"): note("fare: çift tıklayınca favori çubuğu yerine oturmadı")
    ctx.close()

def langs(br):
    for lang in LANGS:
        for name, vp, mob in [("tel", {"width": 390, "height": 844}, True), ("masa", {"width": 1366, "height": 768}, False)]:
            ctx = new_ctx(br, vp, mobile=mob, lang=lang); page = ctx.new_page(); errs(page, f'{lang}-{name}')
            page.goto(base + "grafik.html#BTCUSDT-1h"); page.wait_for_timeout(1300)
            page.click(f"{BAR} [data-act='draw']"); page.wait_for_timeout(330)
            r = page.evaluate("""() => {
              const P = document.querySelector('.dt-panel'), W = document.getElementById('gr-cv'), pr = P.getBoundingClientRect(), wr = W.getBoundingClientRect();
              const cut = [...P.querySelectorAll('.dt-pick span')].filter(s => s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1).map(s => s.textContent);
              const tg = [...P.querySelectorAll('.dt-tg span')].filter(s => s.scrollWidth > s.clientWidth + 1).map(s => s.textContent);
              const t = P.querySelector('.dt-title'), btn = document.querySelector('#gr-tools [data-act=draw]');
              const raw = [...P.querySelectorAll('.dt-pick span, .dt-grp h4, .dt-title, .dt-note')].map(e => e.textContent).filter(x => /^(dt|ch)\\./.test(x));
              return { cut, tg, title: t.scrollWidth > t.clientWidth + 1, raw, left: pr.left - wr.left, right: wr.right - pr.right, inside: pr.top >= wr.top - 1 && pr.bottom <= wr.bottom + 1,
                       rtl: document.documentElement.dir === 'rtl', btnW: btn.scrollWidth > btn.clientWidth + 1, hasLabel: getComputedStyle(btn.querySelector('.dt-bl')).display !== 'none' };
            }""")
            tag = f"{lang}-{name}"
            if r['cut']: note(f"[{tag}] pencerede kesilen araç adları: {r['cut'][:4]}")
            if r['tg']: note(f"[{tag}] pencerenin alt düğmeleri taşıyor: {r['tg']}")
            if r['title']: note(f"[{tag}] pencere başlığı sığmıyor")
            if r['raw']: note(f"[{tag}] çevrilmemiş metin: {r['raw'][:3]}")
            if not r['inside']: note(f"[{tag}] pencere grafiğin dışına taşıyor")
            if r['btnW']: note(f"[{tag}] 'Çizimler' düğmesinin yazısı taşıyor")
            if name == 'masa' and not r['hasLabel']: note(f"[{tag}] geniş ekranda 'Çizimler' yazısı görünmüyor")
            side = r['right'] if r['rtl'] else r['left']
            if abs(side) > 1.5: note(f"[{tag}] pencere başlangıç tarafında değil ({'sağ' if r['rtl'] else 'sol'} {side:.1f})")
            if lang in ('tr', 'ar', 'ru', 'de') and name == 'tel': shot(page, f"dil-{lang}.png")
            ctx.close()

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    phone(br)
    landscape(br)
    mouse(br)
    langs(br)
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for x in problems: print(" ", x)
