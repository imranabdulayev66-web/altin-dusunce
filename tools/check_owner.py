#!/usr/bin/env python3
"""Sahip modunu tarayıcıda dener: bağlantıyla açma, adres çubuğundan silme, Lab ve değerlendirmenin açılması,
çıkış, geçersiz bağlantı ve değiştirilmiş kod. Gerçek sahip kodu kullanılmaz: yalnızca bu test için bir kod
üretilir ve config.js yalnızca test tarayıcısında değiştirilir (Lab ayarı sitedeki gibi kapalı kalır).
Kullanım: python3 tools/check_owner.py <cikti-klasoru|""> [dil,dil]   (varsayılan: tr,ar,en)"""
import sys, json, re, hashlib, secrets, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
LANGS = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] else ['tr', 'ar', 'en']
PORT = 8804
CODE = "Test_" + secrets.token_urlsafe(15)                 # yalnızca bu test için
HASH = hashlib.sha256(("ad-owner:" + CODE).encode()).hexdigest()
OTHER = "Eski_" + secrets.token_urlsafe(15)                # "değiştirilmiş kod" denemesi için

def words(lang):
    d = {}
    for f in sorted((HERE / 'i18n').glob(f'{lang}-*.json')):
        d.update(json.loads(f.read_text(encoding='utf-8')))
    return d

base_cfg = (ROOT / 'assets' / 'js' / 'config.js').read_text(encoding='utf-8')
assert 'open: false' in base_cfg and 'evaluation: false' in base_cfg, "config.js: Lab sitede kapalı olmalı"
cfg = re.sub(r'(owner\s*:\s*\{\s*hash\s*:\s*")[0-9a-f]*(")', lambda m: m.group(1) + HASH + m.group(2), base_cfg)
assert HASH in cfg, "config.js içinde owner.hash yok"

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m)

def new_ctx(br, lang):
    ctx = br.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}")
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
    ctx.route("**/assets/js/config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=cfg))
    return ctx

def soon_open(page):
    return page.evaluate("() => !!(document.getElementById('lab-soon') && document.getElementById('lab-soon').open)")

def session(page):
    page.select_option("#lab-preset", "intraday-15m"); page.fill("#lab-date", "2025-03-10")
    page.click("#lab-start"); page.wait_for_timeout(1400)
    if not page.is_visible("#lab-session"): return False
    page.click("#q-sl [data-slp='0.01']"); page.click("#q-tp [data-tpr='2']"); page.click("#btn-calc"); page.click("#btn-open"); page.wait_for_timeout(150)
    for i in range(8):
        if not page.is_visible("#pos-card"): break
        page.click("#btn-step5"); page.wait_for_timeout(60)
    if page.is_visible("#pos-card"): page.click("#btn-close")
    page.click("#btn-finish"); page.click("#btn-finish"); page.wait_for_timeout(500)
    return True

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for lang in LANGS:
        W = words(lang); tag = f"[{lang}]"
        ctx = new_ctx(br, lang); page = ctx.new_page()
        page.on("pageerror", lambda e, l=lang: note(f"[{l}] PAGEERROR {e}"))
        # 1) bağlantıyla açma
        page.goto(base + "index.html#sahip=" + CODE); page.wait_for_timeout(700)
        if CODE in page.url or "sahip=" in page.url: note(f"{tag} kod adres çubuğunda kaldı: {page.url}")
        if page.evaluate("() => localStorage.getItem('ad.owner')") != CODE: note(f"{tag} kod cihazda saklanmadı")
        if not page.evaluate("() => AD.owner === true"): note(f"{tag} sahip modu açılmadı")
        toast = page.locator("#ad-toast")
        if not toast.count() or toast.inner_text().strip() != W['own.on']: note(f"{tag} açılış mesajı yok ya da yanlış")
        else:
            bb = toast.bounding_box()
            if bb['x'] < 0 or bb['x'] + bb['width'] > 391: note(f"{tag} mesaj ekrandan taşıyor")
        if OUT: page.screenshot(path=str(OUT / f"sahip-mesaj-{lang}.png"))
        fo = page.locator("#foot-owner")
        if W['own.badge'] not in fo.inner_text() or not page.locator("#own-exit").count(): note(f"{tag} alt bilgide sahip modu yazısı/çık düğmesi yok")
        if page.evaluate("() => document.documentElement.scrollWidth - innerWidth") > 1: note(f"{tag} sayfa yana taşıyor")
        if OUT: fo.scroll_into_view_if_needed(); page.screenshot(path=str(OUT / f"sahip-altbilgi-{lang}.png"))
        # 2) Lab sahibe açık, değerlendirme görünür
        page.goto(base + "lab.html#ETHUSDT"); page.wait_for_timeout(700)
        if not session(page): note(f"{tag} sahip modunda oturum başlamadı")
        if soon_open(page): note(f"{tag} sahip modunda 'Yakında' çıktı")
        if page.is_visible("#lab-report"):
            if not page.locator("#lab-report .ev").count(): note(f"{tag} sahip modunda ayrıntılı değerlendirme görünmüyor")
            if not page.locator("#rep-share").count(): note(f"{tag} sahip modunda sonuç kartı düğmesi yok")
            if page.locator("#lab-history thead th").count() != 7: note(f"{tag} geçmiş tablosunda puan sütunu yok")
        else: note(f"{tag} rapor görünmedi")
        # 3) çıkış
        page.locator("#own-exit").scroll_into_view_if_needed(); page.click("#own-exit"); page.wait_for_load_state(); page.wait_for_timeout(700)
        if page.evaluate("() => AD.owner") or page.evaluate("() => localStorage.getItem('ad.owner')"): note(f"{tag} çıkış çalışmadı")
        page.click("#lab-start"); page.wait_for_timeout(300)
        if not soon_open(page): note(f"{tag} çıkıştan sonra 'Yakında' çıkmadı")
        # 4) geçersiz bağlantı
        page.goto(base + "index.html#sahip=YanlisKod_1234567890"); page.wait_for_timeout(700)
        if page.evaluate("() => AD.owner") or "sahip=" in page.url: note(f"{tag} geçersiz bağlantı açtı ya da adreste kaldı")
        if not toast.count() or page.inner_text("#ad-toast").strip() != W['own.bad']: note(f"{tag} geçersiz bağlantı mesajı yok")
        # 5) değiştirilmiş kod: cihazdaki eski kod artık geçmez ve silinir
        page.evaluate(f"() => localStorage.setItem('ad.owner', {json.dumps(OTHER)})")
        page.goto(base + "lab.html"); page.wait_for_timeout(600)
        if page.evaluate("() => AD.owner") or page.evaluate("() => localStorage.getItem('ad.owner')"): note(f"{tag} eski kod hâlâ geçiyor ya da silinmedi")
        ctx.close()
    br.close()
srv.shutdown()
print("\n".join(problems) if problems else "Sorun yok")
sys.exit(1 if problems else 0)
