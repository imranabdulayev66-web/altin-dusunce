#!/usr/bin/env python3
"""Gizlilik bölümünü dener (hakkinda.html#gizlilik): 7 madde ve "Bu cihazdaki site verilerini sil" düğmesi 15 dilde;
düğme onay sorar, vazgeçince hiçbir şey silinmez; onaylayınca yalnızca sitenin "ad." anahtarları silinir (aynı adresteki başka veriler kalır);
sahip modundayken onay yazısı sahip modunun da kapanacağını söyler; config.js'te e-posta varsa görünür.
Kullanım: python3 tools/check_priv.py <cikti-klasoru|"">"""
import sys, json, re, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
PORT = 8814
LANGS = ['tr', 'az', 'en', 'ru', 'de', 'fr', 'es', 'pt', 'ar', 'hi', 'zh', 'ja', 'ko', 'vi', 'id']
base_cfg = (ROOT / 'assets' / 'js' / 'config.js').read_text(encoding='utf-8')
REAL = re.search(r'contactEmail:\s*"([^"]*)"', base_cfg).group(1)               # sitedeki gerçek adres (boş olabilir)
with_mail = lambda v: re.sub(r'(contactEmail:\s*")[^"]*(")', lambda m: m.group(1) + v + m.group(2), base_cfg)
cfg_mail = with_mail("test@example.com")

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{PORT}/hakkinda.html#gizlilik"
problems = []
def note(m): problems.append(m)

def words(lang):
    d = {}
    for f in sorted((HERE / 'i18n').glob(f'{lang}-*.json')): d.update(json.loads(f.read_text(encoding='utf-8')))
    return d

def new_ctx(br, lang, cfg=None, vp=None):
    ctx = br.new_context(viewport=vp or {"width": 390, "height": 844})
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}")
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
    if cfg: ctx.route("**/assets/js/config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=cfg))
    return ctx

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for lang in LANGS:
        W = words(lang)
        ctx = new_ctx(br, lang); page = ctx.new_page()
        page.on("pageerror", lambda e, l=lang: note(f"[{l}] sayfa hatası: {e}"))
        page.goto(URL); page.wait_for_timeout(700)
        items = page.locator("#gizlilik li").all_text_contents()
        if len(items) != 7: note(f"[{lang}] gizlilik bölümünde 7 madde yok ({len(items)})")
        if any(re.match(r'^(ab|priv)\.', x.strip()) for x in items): note(f"[{lang}] çevrilmemiş madde var")
        for k in ('ab.p3', 'ab.p5'):
            if W[k] not in items: note(f"[{lang}] '{k}' metni görünmüyor")
        b = page.locator("#priv-clear")
        if b.text_content().strip() != W['priv.clear']: note(f"[{lang}] silme düğmesinin yazısı yanlış")
        bb = b.bounding_box()
        if not bb or bb['x'] < 0 or bb['x'] + bb['width'] > 391: note(f"[{lang}] silme düğmesi ekrana sığmıyor ({bb})")
        if lang in ('tr', 'ar', 'de') and OUT: page.locator('#gizlilik').screenshot(path=str(OUT / f"gizlilik-{lang}.png"))
        ctx.close()

    # silme: vazgeçince hiçbir şey silinmez, onaylayınca yalnızca "ad." anahtarları
    ctx = new_ctx(br, 'tr'); page = ctx.new_page(); page.goto(URL); page.wait_for_timeout(600)
    page.evaluate("""() => { localStorage.setItem('ad.term', '{"sym":"ETHUSDT"}'); localStorage.setItem('ad.term.draw.BTCUSDT', '[]'); localStorage.setItem('ad.lab.history', '[]');
      localStorage.setItem('baska.sayfa', '1'); sessionStorage.setItem('ad.x', '1'); }""")
    msgs = []
    page.once("dialog", lambda d: (msgs.append(d.message), d.dismiss()))
    page.click("#priv-clear"); page.wait_for_timeout(300)
    if not msgs: note("silme: onay sorulmadı")
    if page.evaluate("localStorage.getItem('ad.term')") is None: note("silme: vazgeçildiği hâlde veri silindi")
    page.once("dialog", lambda d: (msgs.append(d.message), d.accept()))
    page.click("#priv-clear"); page.wait_for_timeout(1500)
    left = page.evaluate("Object.keys(localStorage)")
    if [k for k in left if k.startswith('ad.') and k != 'ad.lang']: note(f"silme: 'ad.' anahtarları kaldı: {left}")
    if 'baska.sayfa' not in left: note("silme: sitenin olmayan veri de silindi")
    if 'Sahip' in (msgs[-1] if msgs else ''): note("silme: sahip değilken onayda sahip modu yazıyor")
    ctx.close()
    # sahip modunda onay yazısı
    ctx = new_ctx(br, 'tr'); page = ctx.new_page(); page.goto(URL); page.wait_for_timeout(500)
    page.evaluate("() => { AD.owner = true; }")
    msgs = []
    page.once("dialog", lambda d: (msgs.append(d.message), d.dismiss()))
    page.click("#priv-clear"); page.wait_for_timeout(300)
    if not msgs or words('tr')['priv.confirmOwn'] not in msgs[0]: note("silme: sahip modunda onay yazısı sahip modunun kapanacağını söylemiyor")
    ctx.close()
    # e-posta
    ctx = new_ctx(br, 'tr', cfg_mail); page = ctx.new_page(); page.goto(URL); page.wait_for_timeout(600)
    if page.locator("#priv-owner a[href='mailto:test@example.com']").count() != 1: note("e-posta: config.js'teki e-posta görünmüyor")
    ctx.close()
    ctx = new_ctx(br, 'tr', with_mail("<b>x</b>")); page = ctx.new_page(); page.goto(URL); page.wait_for_timeout(600)
    if page.locator("#priv-owner a, #priv-owner b").count(): note("e-posta: geçersiz değer sayfaya yazıldı")
    ctx.close()
    # sitedeki gerçek adres: tam yazıldığı gibi (küçük harf, boşluksuz) görünür
    if REAL:
        ctx = new_ctx(br, 'tr'); page = ctx.new_page(); page.goto(URL); page.wait_for_timeout(600)
        a = page.locator("#priv-owner a")
        if a.count() != 1 or a.get_attribute('href') != 'mailto:' + REAL or a.text_content() != REAL: note(f"e-posta: sitedeki adres yanlış görünüyor ({a.count() and a.text_content()!r})")
        tt = page.evaluate("getComputedStyle(document.querySelector('#priv-owner a')).textTransform") if a.count() else ''
        if tt not in ('none', ''): note(f"e-posta: yazı biçimi adresi değiştiriyor ({tt})")
        if OUT: page.locator('#gizlilik').screenshot(path=str(OUT / "gizlilik-eposta.png"))
        ctx.close()
    br.close()
srv.shutdown()
print("\n".join(problems) if problems else "Sorun yok.")
sys.exit(1 if problems else 0)
