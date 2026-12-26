#!/usr/bin/env python3
"""Piyasa saatleri sayfasını tarayıcıda dener (telefon + masaüstü):
saat, açık seanslar, zaman çizelgesi, tablo, en yoğun saatler çubukları, ısı haritası, UTC düğmesi, varlık/ölçü seçimi,
hafta sonu mesajı, taşma ve konsol hataları. Piyasa sayfasındaki seans şeridi de denetlenir.
Kullanım: python3 tools/check_hours.py <cikti-klasoru> [diller, ör. tr,ar,en]"""
import sys, json, re, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
LANGS = (sys.argv[2] if len(sys.argv) > 2 else 'tr,ar,en').split(',')
LOC = {'tr': 'tr-TR', 'ar': 'ar-SA', 'en': 'en-US', 'az': 'az-AZ', 'ru': 'ru-RU', 'de': 'de-DE', 'ja': 'ja-JP', 'hi': 'hi-IN'}
PORT = 8797
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m); print('  !', m)
WEEKDAY = "2026-12-23T14:30:00Z"     # Çarşamba: Londra + New York açık (Bakü 18:30)
WEEKEND = "2026-12-26T12:00:00Z"     # Cumartesi: forex kapalı

def ctx_for(br, lang, vp, mobile, tz='Asia/Baku'):
    c = br.new_context(viewport=vp, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1, locale=LOC.get(lang, 'en-US'), timezone_id=tz)
    c.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}")
    c.route("**/*binance*/**", mock_api.handle); c.route("**/api.alternative.me/**", mock_api.handle)
    return c

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for lang in LANGS:
        for vp_name, vp, mobile in [('mobil', {"width": 390, "height": 844}, True), ('masaustu', {"width": 1366, "height": 900}, False)]:
            tag = f"{lang}/{vp_name}"
            c = ctx_for(br, lang, vp, mobile); page = c.new_page()
            page.on("console", lambda m, tag=tag: m.type == "error" and 'WebSocket' not in m.text and note(f"[{tag}] console: {m.text[:200]}"))
            page.on("pageerror", lambda e, tag=tag: note(f"[{tag}] PAGEERROR: {e}"))
            page.clock.set_fixed_time(WEEKDAY)
            page.goto(base + "saatler.html"); page.wait_for_timeout(1600)
            tm = page.inner_text('#hx-time')
            if not re.fullmatch(r'\d\d:\d\d:\d\d', tm): note(f"[{tag}] saat yazısı bozuk: {tm!r}")
            if not tm.startswith('18:30'): note(f"[{tag}] Bakü saati yanlış: {tm} (18:30 bekleniyordu)")
            chips = page.locator('#hx-open .hx-chip').count()
            names = page.inner_text('#hx-open')
            if chips != 2: note(f"[{tag}] Çarşamba 14:30 UTC'de 2 açık seans bekleniyordu: {chips} · {names!r}")
            if page.locator('#hx-tl .hx-bar').count() < 5: note(f"[{tag}] zaman çizelgesinde seans çubukları eksik: {page.locator('#hx-tl .hx-bar').count()}")
            if page.locator('#hx-tl .hx-ov').count() < 2: note(f"[{tag}] kesişim çubukları eksik")
            if page.locator('#hx-tbl tbody tr').count() != 4: note(f"[{tag}] tabloda 4 seans yok")
            if page.locator('#hx-tbl .hx-st.on').count() != 2: note(f"[{tag}] tabloda 2 açık seans bekleniyordu")
            if page.locator('#hx-next li').count() != 3: note(f"[{tag}] sıradaki olay listesi eksik")
            if page.locator('.hx-bars .hx-b').count() != 24: note(f"[{tag}] 24 saat çubuğu yok: {page.locator('.hx-bars .hx-b').count()}")
            if page.locator('.hx-bars .hx-b.top').count() != 3: note(f"[{tag}] en yoğun 3 saat işaretli değil")
            if page.locator('.hx-heat i').count() != 168: note(f"[{tag}] ısı haritası 7×24 değil: {page.locator('.hx-heat i').count()}")
            if not page.inner_text('#hx-sum').strip(): note(f"[{tag}] özet yazısı boş")
            if not page.locator('#hx-act-body .hx-gauge').count(): note(f"[{tag}] yoğunluk kartı dolmadı")
            if 'Binance' not in page.inner_text('#hx-src') and page.locator('#hx-src .chip-warn').count() == 0: note(f"[{tag}] kaynak etiketi yok")
            # telefonda sayfa taşarsa tarayıcı innerWidth'i de büyütür; bu yüzden ayarlanan ekran genişliğiyle karşılaştır
            ov = page.evaluate(f"Math.max(document.documentElement.scrollWidth, innerWidth) - {vp['width']}")
            if ov > 1: note(f"[{tag}] sayfa yatay taşıyor: {ov}px")
            # çevrilmemiş anahtar
            body = page.inner_text('main')
            if re.search(r'(?<![\w/@.-])(hx|nav)\.[a-zA-Z]', body): note(f"[{tag}] çevrilmemiş anahtar görünüyor")
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}.png"), full_page=True)
            # UTC'ye geç
            page.click("#hx-tz label:nth-child(2)"); page.wait_for_timeout(250)
            if not page.inner_text('#hx-time').startswith('14:30'): note(f"[{tag}] UTC düğmesi saati değiştirmedi: {page.inner_text('#hx-time')}")
            if 'UTC' not in page.inner_text('#hx-tzn'): note(f"[{tag}] UTC adı görünmüyor")
            page.click("#hx-tz label:nth-child(1)"); page.wait_for_timeout(150)
            # varlık ve ölçü
            s0 = page.inner_text('#hx-sum')
            page.click("#hx-metric label:nth-child(2)"); page.wait_for_timeout(200)
            if page.inner_text('#hx-sum') == s0: note(f"[{tag}] ölçü değişince özet değişmedi")
            page.click("#hx-syms label:nth-child(3)"); page.wait_for_timeout(900)
            if page.locator('.hx-bars .hx-b').count() != 24: note(f"[{tag}] varlık değişince çubuklar gelmedi")
            if page.evaluate("localStorage.getItem('ad.hx.sym')") != '"PAXGUSDT"': note(f"[{tag}] varlık seçimi saklanmadı: {page.evaluate('localStorage.getItem(`ad.hx.sym`)')}")
            if vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-{vp_name}-altin.png"), full_page=False)
            c.close()
        # hafta sonu
        c = ctx_for(br, lang, {"width": 390, "height": 844}, True); page = c.new_page()
        page.on("pageerror", lambda e: note(f"[{lang}/hafta-sonu] PAGEERROR: {e}"))
        page.clock.set_fixed_time(WEEKEND)
        page.goto(base + "saatler.html"); page.wait_for_timeout(1300)
        if page.locator('#hx-open .hx-chip.off').count() != 1: note(f"[{lang}] hafta sonu 'forex kapalı' gösterilmedi")
        if page.locator('#hx-tbl .hx-st.on').count(): note(f"[{lang}] hafta sonu tabloda açık seans var")
        msg = page.inner_text('#hx-msg')
        if not re.search(r'\d\d:\d\d', msg): note(f"[{lang}] hafta sonu mesajında açılış saati yok: {msg!r}")
        page.screenshot(path=str(OUT / f"{lang}-hafta-sonu.png"))
        # piyasa sayfası şeridi (hafta içi)
        page.clock.set_fixed_time(WEEKDAY)
        page.goto(base + "piyasa.html"); page.wait_for_timeout(1300)
        if page.locator('#mk-sess-txt b').count() != 2: note(f"[{lang}] piyasa sayfasında seans şeridi 2 açık seans göstermiyor: {page.inner_text('#mk-sess')!r}")
        page.screenshot(path=str(OUT / f"{lang}-piyasa-serit.png"), clip={"x": 0, "y": 0, "width": 390, "height": 520})
        page.click('#mk-sess'); page.wait_for_timeout(800)
        if not page.url.endswith('saatler.html'): note(f"[{lang}] şerit saatler sayfasına götürmedi: {page.url}")
        c.close()
        print(lang, 'tamam')
    # başka saat dilimi: Hindistan (UTC+5:30) — yarım saatlik dilimde etiketler
    c = ctx_for(br, 'en', {"width": 1366, "height": 900}, False, tz='Asia/Kolkata'); page = c.new_page()
    page.on("pageerror", lambda e: note(f"[kolkata] PAGEERROR: {e}"))
    page.clock.set_fixed_time(WEEKDAY)
    page.goto(base + "saatler.html"); page.wait_for_timeout(1500)
    if not page.inner_text('#hx-time').startswith('20:00'): note(f"[kolkata] saat yanlış: {page.inner_text('#hx-time')}")
    if 'UTC+5:30' not in page.inner_text('#hx-tzn'): note(f"[kolkata] saat dilimi farkı yazılmadı: {page.inner_text('#hx-tzn')}")
    if ':30' not in page.inner_text('#hx-sum'): note(f"[kolkata] yarım saatlik dilimde saat aralıkları :30 ile yazılmadı: {page.inner_text('#hx-sum')!r}")
    c.close()
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for p in problems: print(" ", p)
