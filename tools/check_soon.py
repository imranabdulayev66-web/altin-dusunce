#!/usr/bin/env python3
"""Challenge Lab kapalıyken ("Yakında") ve ayrıntılı değerlendirme gizliyken siteyi tarayıcıda dener.
Sitenin kendi ayarıyla (config.js: lab.open = false, lab.evaluation = false) çalışır; ikinci bölümde yalnızca
bu test için Lab açılır, değerlendirme kapalı kalır.
Kullanım: python3 tools/check_soon.py <cikti-klasoru|""> [dil,dil]   (varsayılan: 15 dil; boş klasör: görüntü yok)"""
import sys, json, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None
if OUT: OUT.mkdir(parents=True, exist_ok=True)
ALL = "tr az en ru de fr es pt ar hi zh ja ko vi id".split()
LANGS = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] else ALL
LOC = {'tr': 'tr-TR', 'az': 'az-AZ', 'ru': 'ru-RU', 'de': 'de-DE', 'fr': 'fr-FR', 'es': 'es-ES', 'pt': 'pt-BR', 'ar': 'ar-SA',
       'hi': 'hi-IN', 'zh': 'zh-CN', 'ja': 'ja-JP', 'ko': 'ko-KR', 'vi': 'vi-VN', 'id': 'id-ID'}
PORT = 8803
SHOTS = {'tr', 'ar', 'de', 'hi'}

def words(lang):
    d = {}
    for f in sorted((HERE / 'i18n').glob(f'{lang}-*.json')):
        d.update(json.loads(f.read_text(encoding='utf-8')))
    return d

cfg = (ROOT / 'assets' / 'js' / 'config.js').read_text(encoding='utf-8')
assert 'open: false' in cfg and 'evaluation: false' in cfg, "config.js: lab.open ve lab.evaluation false olmalı (bu test sitenin kendi ayarını dener)"

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m)

SAVED = json.dumps({"v": 1, "p": {"symbol": "ETHUSDT", "preset": "intraday-15m", "date": "2025-03-10", "rules": "orta"}, "log": [["s", 1]], "at": 1, "draw": []})

def new_ctx(br, lang, w=390, h=844):
    ctx = br.new_context(viewport={"width": w, "height": h}, locale=LOC.get(lang, 'en-US'), timezone_id="Asia/Baku")
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}")
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
    return ctx

def watch(page, lang):
    page.on("pageerror", lambda e, l=lang: note(f"[{l}] PAGEERROR {e}"))
    # grafik sayfasının canlı akışı (wss) bu test ortamında dışarı çıkamaz; o satır sayfanın hatası değil
    page.on("console", lambda m, l=lang: m.type == "error" and "data-stream.binance.vision" not in m.text and note(f"[{l}] console {m.text[:160]}"))

def dlg_open(page):
    return page.evaluate("() => !!(document.getElementById('lab-soon') && document.getElementById('lab-soon').open)")

def soon_part(br, lang, W, w, h):
    ctx = new_ctx(br, lang, w, h)
    ctx.add_init_script(f"try{{localStorage.setItem('ad.lab.current', {json.dumps(SAVED)})}}catch(e){{}}")   # yarım kalmış oturum
    page = ctx.new_page(); watch(page, lang)
    page.goto(base + "lab.html#ETHUSDT"); page.wait_for_timeout(700)
    tag = f"[{lang} {w}px]"
    if page.is_visible("#lab-resume"): note(f"{tag} kapalıyken 'devam et' kutusu görünüyor")
    if page.inner_text("p[data-i18n='lab.disclaimer']").strip() != W['lab.disclaimer']: note(f"{tag} Lab notu yeni metin değil")
    page.click("#lab-start"); page.wait_for_timeout(350)
    if not dlg_open(page): note(f"{tag} 'Yakında' penceresi açılmadı"); ctx.close(); return
    if page.is_visible("#lab-session"): note(f"{tag} oturum başladı (başlamamalıydı)")
    if page.inner_text("#soon-t").strip() != W['c.soon']: note(f"{tag} başlık yanlış: {page.inner_text('#soon-t')!r}")
    if page.inner_text("#lab-soon .soon-d").strip() != W['lab.soonD']: note(f"{tag} açıklama yanlış")
    if page.inner_text("#soon-go").strip() != W['lab.soonGo']: note(f"{tag} düğme yazısı yanlış")
    if not (page.get_attribute("#soon-go", "href") or "").endswith("grafik.html#ETHUSDT"): note(f"{tag} grafik bağlantısı yanlış")
    geo = page.evaluate("""() => { const d = document.getElementById('lab-soon'), r = d.getBoundingClientRect();
      const over = [...d.querySelectorAll('.btn, h2, p')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.id || e.className);
      return { l: r.left, r: r.right, t: r.top, b: r.bottom, vw: innerWidth, vh: innerHeight, over, docW: document.documentElement.scrollWidth }; }""")
    if geo['l'] < -1 or geo['r'] > geo['vw'] + 1 or geo['t'] < -1 or geo['b'] > geo['vh'] + 1: note(f"{tag} pencere ekrandan taşıyor: {geo}")
    if geo['over']: note(f"{tag} yazı sığmıyor: {geo['over']}")
    if geo['docW'] > geo['vw'] + 1: note(f"{tag} sayfa yana taşıyor ({geo['docW']} > {geo['vw']})")
    if OUT and lang in SHOTS: page.screenshot(path=str(OUT / f"soon-{lang}-{w}.png"))
    page.click("#lab-soon .sheet-close"); page.wait_for_timeout(150)
    if dlg_open(page): note(f"{tag} × ile kapanmadı")
    page.click("#lab-start"); page.wait_for_timeout(200)
    if not dlg_open(page): note(f"{tag} ikinci basışta açılmadı")
    page.keyboard.press("Escape"); page.wait_for_timeout(150)
    if dlg_open(page): note(f"{tag} Esc ile kapanmadı")
    page.click("#lab-start"); page.wait_for_timeout(200)
    page.click("#lab-soon .soon-row [data-soon-x]"); page.wait_for_timeout(150)
    if dlg_open(page): note(f"{tag} Kapat düğmesiyle kapanmadı")
    page.click("#lab-start"); page.wait_for_timeout(200)
    page.click("#soon-go"); page.wait_for_load_state(); page.wait_for_timeout(300)
    if "grafik.html#ETHUSDT" not in page.url: note(f"{tag} grafiğe gitmedi: {page.url}")   # grafik sayfası zaman dilimini ekler (#ETHUSDT-1h)
    if w == 390:   # Hakkında: değerlendirme bölümü ve bağlantısı yok, Lab satırları "Yakında"
        page.goto(base + "hakkinda.html"); page.wait_for_timeout(600)
        if page.locator("#degerlendirme").count() or page.locator("a[href='#degerlendirme']").count(): note(f"{tag} Hakkında'da değerlendirme bölümü var")
        rows = page.locator(".road > div")
        txt = {rows.nth(i).locator("b").inner_text(): rows.nth(i).inner_text() for i in range(rows.count())}
        for v in ("V3", "V4"):
            if W['c.soon'] not in txt.get(v, ""): note(f"{tag} yol haritası {v} 'Yakında' değil: {txt.get(v)!r}")
        if W['ab.vC'] not in txt.get("V4.1", ""): note(f"{tag} yol haritası V4.1 yeni metin değil")
    ctx.close()

def session(page):
    page.select_option("#lab-preset", "intraday-15m"); page.fill("#lab-date", "2025-03-10")
    page.click("#lab-start"); page.wait_for_timeout(1400)
    page.click("#q-sl [data-slp='0.01']"); page.click("#q-tp [data-tpr='2']"); page.click("#btn-calc"); page.click("#btn-open"); page.wait_for_timeout(150)
    for i in range(8):
        if not page.is_visible("#pos-card"): break
        page.click("#btn-step5"); page.wait_for_timeout(60)
    if page.is_visible("#pos-card"): page.click("#btn-close")
    page.click("#btn-finish"); page.click("#btn-finish"); page.wait_for_timeout(500)

def noeval_part(br, lang, W):
    ctx = new_ctx(br, lang); mock_api.lab_open(ctx, evaluation=False)
    page = ctx.new_page(); watch(page, lang)
    page.goto(base + "lab.html#ETHUSDT"); page.wait_for_timeout(700)
    tag = f"[{lang} değerlendirme kapalı]"
    session(page)
    if dlg_open(page): note(f"{tag} Lab açıkken 'Yakında' çıktı")
    if not page.is_visible("#lab-report"): note(f"{tag} rapor görünmedi"); ctx.close(); return
    for sel, what in (("#lab-report .ev", "puan/seviye"), ("#lab-report .pay", "ödeme kartı"), ("#rep-share", "sonuç kartı düğmesi"), ("#lab-report .ev-ring", "puan halkası")):
        if page.locator(sel).count(): note(f"{tag} {what} görünüyor")
    if page.locator("#lab-report .ev-legal p").count() != 1: note(f"{tag} değerlendirme notları gizlenmedi")
    rep = page.inner_text("#lab-report")
    if W['ev.statsTitle'] not in rep or W['lab.rcTitle'] not in rep: note(f"{tag} istatistik ya da kural uyumu eksik")
    if page.locator("#lab-history thead th").count() != 6: note(f"{tag} geçmiş tablosunda puan sütunu duruyor")
    if W['lab.hScore'] in page.inner_text("#lab-history thead"): note(f"{tag} geçmiş tablosu başlığında 'Puan' var")
    if OUT and lang in ('tr', 'ar'): page.screenshot(path=str(OUT / f"rapor-{lang}.png"), full_page=True)
    ctx.close()

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for lang in LANGS:
        W = words(lang)
        soon_part(br, lang, W, 390, 844)
        if lang in ('tr', 'ar', 'de'): soon_part(br, lang, W, 1280, 860)
        if lang in ('tr', 'ar', 'en'): noeval_part(br, lang, W)
    br.close()
srv.shutdown()
print("\n".join(problems) if problems else "Sorun yok")
sys.exit(1 if problems else 0)
