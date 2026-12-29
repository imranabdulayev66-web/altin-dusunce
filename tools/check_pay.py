#!/usr/bin/env python3
"""Ücretli değerlendirme akışını tarayıcıda dener (config.pay geçici olarak açılır, gerçek ayarlar değişmez).
Kullanım: python3 tools/check_pay.py <cikti-klasoru> [dil,dil]
Geçici anahtar çifti proje dışındaki bir geçici klasörde üretilir ve sonunda silinir."""
import sys, json, re, subprocess, tempfile, threading, functools, pathlib, shutil
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
LANGS = sys.argv[2].split(',') if len(sys.argv) > 2 else ['tr', 'ar']
LOC = {'tr': 'tr-TR', 'ar': 'ar-SA', 'en': 'en-US', 'az': 'az-AZ', 'ru': 'ru-RU'}
PORT = 8797

tmp = pathlib.Path(tempfile.mkdtemp(prefix='ad-pay-'))
try:
    out = subprocess.run(['node', str(HERE / 'codes.mjs'), 'keygen', str(tmp / 'k')], capture_output=True, text=True, check=True).stdout
    pub = out.strip().splitlines()[-1]
    code2 = subprocess.run(['node', str(HERE / 'codes.mjs'), 'make', str(tmp / 'k' / 'private.pem'), '1', '2'], capture_output=True, text=True, check=True).stdout.strip()
finally:
    shutil.rmtree(tmp, ignore_errors=True)

cfg = mock_api.lab_cfg((ROOT / 'assets' / 'js' / 'config.js').read_text(encoding='utf-8'))   # Lab ve değerlendirme testte açık
cfg = cfg.replace('enabled: false', 'enabled: true').replace('publicKey: ""', 'publicKey: ' + json.dumps(pub)).replace('buyUrl: ""', 'buyUrl: "https://example.com/satin-al"')
assert 'enabled: true' in cfg and pub in cfg

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m)

def session(page):
    page.select_option("#lab-preset", "intraday-15m"); page.fill("#lab-date", "2025-03-10")
    page.click("#lab-start"); page.wait_for_timeout(1400)
    page.click("#q-sl [data-slp='0.01']"); page.click("#q-tp [data-tpr='2']"); page.click("#btn-calc"); page.click("#btn-open"); page.wait_for_timeout(150)
    for i in range(8):
        if not page.is_visible("#pos-card"): break
        page.click("#btn-step5"); page.wait_for_timeout(60)
    if page.is_visible("#pos-card"): page.click("#btn-close")
    page.click("#btn-finish"); page.click("#btn-finish"); page.wait_for_timeout(500)

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for lang in LANGS:
        ctx = br.new_context(viewport={"width": 390, "height": int(__import__("os").environ.get("VIEW_H", "844"))}, locale=LOC.get(lang, 'en-US'), timezone_id="Asia/Baku")
        ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}")
        ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
        ctx.route("**/assets/js/config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=cfg))
        page = ctx.new_page()
        page.on("pageerror", lambda e, l=lang: note(f"[{l}] PAGEERROR {e}"))
        page.on("console", lambda m, l=lang: m.type == "error" and note(f"[{l}] console {m.text[:160]}"))
        page.goto(base + "lab.html#ETHUSDT"); page.wait_for_timeout(700)
        session(page)
        if not page.is_visible("#lab-report .pay"): note(f"[{lang}] ödeme kartı görünmedi")
        if page.is_visible("#lab-report .ev-ring"): note(f"[{lang}] kilitliyken puan görünüyor")
        if not page.is_visible("#pay-buy"): note(f"[{lang}] satın alma düğmesi yok")
        if page.is_visible("#rep-share"): note(f"[{lang}] kilitliyken paylaş düğmesi görünüyor")
        page.locator("#lab-report .pay").screenshot(path=str(OUT / f"{lang}-odeme-karti.png"))
        page.fill("#pay-code", "yanlis-kod"); page.click("#pay-add"); page.wait_for_timeout(300)
        err = page.inner_text("#pay-msg")
        if not err.strip(): note(f"[{lang}] hatalı kodda mesaj yok")
        bad = code2[:-6] + ('AAAAAA' if not code2.endswith('AAAAAA') else 'BBBBBB')
        page.fill("#pay-code", bad); page.click("#pay-add"); page.wait_for_timeout(400)
        if page.is_visible("#lab-report .ev-ring"): note(f"[{lang}] imzası bozuk kod kabul edildi")
        page.fill("#pay-code", code2); page.click("#pay-add"); page.wait_for_timeout(600)
        if not page.is_visible("#lab-report .ev-ring"): note(f"[{lang}] geçerli kodla değerlendirme açılmadı: " + page.inner_text("#lab-report .pay")[:200] if page.is_visible("#lab-report .pay") else f"[{lang}] geçerli kod sonrası durum belirsiz")
        left1 = page.evaluate("ADPay.left()")
        if left1 != 1: note(f"[{lang}] kalan hak 1 olmalıydı: {left1}")
        page.locator("#lab-report .ev-top").screenshot(path=str(OUT / f"{lang}-acildi.png"))
        # ikinci oturum: kalan hakla aç
        page.click("#rep-again"); page.wait_for_timeout(300); session(page)
        if not page.is_visible("#pay-use"): note(f"[{lang}] kalan hak düğmesi görünmedi")
        else:
            page.click("#pay-use"); page.wait_for_timeout(400)
            if not page.is_visible("#lab-report .ev-ring"): note(f"[{lang}] hak kullanınca açılmadı")
        if page.evaluate("ADPay.left()") != 0: note(f"[{lang}] hak bitmeliydi")
        # üçüncü: hak yok → satın alma düğmesi
        page.click("#rep-again"); page.wait_for_timeout(300); session(page)
        if not page.is_visible("#pay-buy"): note(f"[{lang}] hak bitince satın alma düğmesi dönmedi")
        hist = page.inner_text("#lab-history")
        ctx.close()
        print(lang, 'tamam', '| hata mesajı:', err.strip()[:80])
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for p in problems: print(" ", p)
