#!/usr/bin/env python3
"""Grafik sayfasını tarayıcıda dener: veri, zaman dilimi, grafik türü, çizim, geri al, yakınlaştırma, kaydırma, eski veri, sembol arama, tam ekran.
Kullanım: python3 tools/check_term.py <cikti-klasoru> [dil,dil]"""
import sys, json, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
LANGS = sys.argv[2].split(',') if len(sys.argv) > 2 else ['tr', 'ar']
LOC = {'tr': 'tr-TR', 'ar': 'ar-SA', 'en': 'en-US', 'az': 'az-AZ', 'ru': 'ru-RU', 'de': 'de-DE', 'ja': 'ja-JP'}
PORT = 8798
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m)
st = lambda page: page.evaluate("(() => { const c = window.__c; return c ? { n: c.data.length, off: c.offset, sp: c.space, type: c.type, draw: c.drawings.length, auto: c.autoY, tool: c.tool } : null; })()")

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for lang in LANGS:
        for vp_name, vp in [("mobil", {"width": 390, "height": 844}), ("masaustu", {"width": 1280, "height": 860})]:
            ctx = br.new_context(viewport=vp, locale=LOC.get(lang, 'en-US'), timezone_id="Asia/Baku", has_touch=vp_name == 'mobil', accept_downloads=True)
            ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}")
            # grafik nesnesine testten ulaşmak için
            ctx.add_init_script("(() => { const iv = setInterval(() => { if (window.AD && window.AD.Chart && !window.AD.Chart.__p) { const C = window.AD.Chart; const W = function (a, b) { const c = new C(a, b); window.__c = c; return c; }; W.prototype = C.prototype; W.__p = 1; window.AD.Chart = W; clearInterval(iv); } }, 1); })()")
            ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
            page = ctx.new_page()
            page.on("console", lambda m, l=lang: m.type == "error" and 'WebSocket' not in m.text and '400' not in m.text and note(f"[{l}] console: {m.text[:200]}"))
            page.on("pageerror", lambda e, l=lang: note(f"[{l}] PAGEERROR: {e}"))
            page.goto(base + "grafik.html#ETHUSDT-15m"); page.wait_for_timeout(1500)
            s0 = st(page)
            if not s0 or s0['n'] < 500: note(f"[{lang}/{vp_name}] veri yüklenmedi: {s0}")
            if page.inner_text('#gr-sym') != 'ETH/USDT': note(f"[{lang}/{vp_name}] sembol başlığı yanlış: {page.inner_text('#gr-sym')}")
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}-1-acilis.png"))
            # zaman dilimi
            page.click("#gr-iv [data-iv='1h']"); page.wait_for_timeout(900)
            if 'ETHUSDT-1h' not in page.evaluate("location.hash"): note(f"[{lang}/{vp_name}] adres güncellenmedi")
            # grafik türü
            for tp in ['heikin', 'bars', 'line', 'area', 'candle']:
                page.select_option('#gr-type', tp); page.wait_for_timeout(120)
                if st(page)['type'] != tp: note(f"[{lang}/{vp_name}] tür değişmedi: {tp}")
                if tp == 'area': page.screenshot(path=str(OUT / f"{lang}-{vp_name}-2-alan.png"))
            # yakınlaştırma düğmeleri ve kaydırma
            box = page.locator('#gr-chart').bounding_box()
            sp0 = st(page)['sp']
            page.evaluate("document.querySelector('#gr-cv [data-z=\"zin\"]').click()"); page.wait_for_timeout(100)
            if not st(page)['sp'] > sp0: note(f"[{lang}/{vp_name}] + düğmesi yakınlaştırmadı")
            cx, cy = box['x'] + box['width'] * 0.5, box['y'] + box['height'] * 0.4
            page.mouse.move(cx, cy); page.mouse.down(); page.mouse.move(cx + 160, cy, steps=8); page.mouse.up(); page.wait_for_timeout(400)
            off = st(page)['off']
            if not off > 3: note(f"[{lang}/{vp_name}] sürükleyince kaydırmadı: {off}")
            if page.is_hidden("#gr-cv [data-z='latest']"): note(f"[{lang}/{vp_name}] son muma git düğmesi çıkmadı")
            if vp_name == 'masaustu':
                sp1 = st(page)['sp']; page.mouse.move(cx, cy); page.mouse.wheel(0, -300); page.wait_for_timeout(200)
                if not st(page)['sp'] > sp1: note(f"[{lang}/{vp_name}] tekerlek yakınlaştırmadı")
                # fiyat ekseninden dikey ölçek
                ax = box['x'] + box['width'] - 30; page.mouse.move(ax, cy); page.mouse.down(); page.mouse.move(ax, cy + 80, steps=6); page.mouse.up(); page.wait_for_timeout(150)
                if st(page)['auto']: note(f"[{lang}/{vp_name}] fiyat ekseni sürüklenince elle ölçeğe geçmedi")
            page.evaluate("document.querySelector('#gr-cv [data-z=\"reset\"]').click()"); page.wait_for_timeout(150)
            if st(page)['off'] != 0 or not st(page)['auto']: note(f"[{lang}/{vp_name}] sıfırla çalışmadı: {st(page)}")
            # eski veriyi yükleme: çok sola kaydır
            page.evaluate("(() => { const c = window.__c; c.space = 3; c.offset = c.data.length - 30; c.draw(); })()"); page.wait_for_timeout(1500)
            if not st(page)['n'] > 1000: note(f"[{lang}/{vp_name}] eski mumlar yüklenmedi: {st(page)['n']}")
            page.evaluate("document.querySelector('#gr-cv [data-z=\"reset\"]').click()"); page.wait_for_timeout(150)
            # çizim: trend çizgisi + Fibonacci + geri al
            def tapc(fx, fy):
                x, y = box['x'] + box['width'] * fx, box['y'] + box['height'] * fy
                if vp_name == 'mobil': page.touchscreen.tap(x, y)
                else: page.mouse.click(x, y)
                page.wait_for_timeout(120)
            page.click("#gr-tools [data-act='t']"); tapc(0.25, 0.30); tapc(0.6, 0.18)
            page.click("#gr-tools [data-act='fib']"); tapc(0.3, 0.45); tapc(0.65, 0.2)
            page.click("#gr-tools [data-act='rect']"); tapc(0.4, 0.3); tapc(0.55, 0.42)
            if st(page)['draw'] != 3: note(f"[{lang}/{vp_name}] çizim sayısı 3 değil: {st(page)['draw']}")
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}-3-cizim.png"))
            page.click("#gr-tools [data-act='undo']"); page.wait_for_timeout(100)
            if st(page)['draw'] != 2: note(f"[{lang}/{vp_name}] geri al çalışmadı")
            saved = page.evaluate("JSON.parse(localStorage.getItem('ad.term.draw.ETHUSDT') || '[]').length")
            if saved != 2: note(f"[{lang}/{vp_name}] çizimler kaydedilmedi: {saved}")
            # yenileyince çizimler ve ayarlar geri gelir
            page.reload(); page.wait_for_timeout(1500)
            if st(page)['draw'] != 2: note(f"[{lang}/{vp_name}] yenileyince çizimler gelmedi: {st(page)['draw']}")
            # gösterge paneli
            page.click("#gr-tools [data-act='ind']"); page.wait_for_timeout(250)
            if not page.is_visible('#ind-sheet'): note(f"[{lang}/{vp_name}] gösterge paneli açılmadı")
            page.locator("#ind-sheet [data-ind='macd']").check(force=True); page.wait_for_timeout(100)
            page.keyboard.press('Escape'); page.wait_for_timeout(150)
            # sembol seçimi ve arama
            page.click('#gr-sym-btn'); page.wait_for_timeout(500)
            if not page.is_visible('#gr-sym-sheet'): note(f"[{lang}/{vp_name}] sembol penceresi açılmadı")
            if vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-{vp_name}-4-semboller.png"))
            page.fill('#gr-q', 'sol'); page.wait_for_timeout(150)
            page.click("#gr-sym-list [data-s='SOLUSDT']"); page.wait_for_timeout(1300)
            if page.inner_text('#gr-sym') != 'SOL/USDT': note(f"[{lang}/{vp_name}] sembol değişmedi")
            page.click('#gr-sym-btn'); page.wait_for_timeout(300); page.fill('#gr-q', 'zzzq'); page.wait_for_timeout(150)
            page.click("#gr-sym-list .sym-try"); page.wait_for_timeout(1200)
            if not page.inner_text('#gr-err').strip(): note(f"[{lang}/{vp_name}] bulunamayan sembolde mesaj yok")
            page.click('#gr-sym-btn'); page.wait_for_timeout(300); page.fill('#gr-q', 'btc'); page.keyboard.press('Enter'); page.wait_for_timeout(1300)
            # tam ekran
            page.click("#gr-tools [data-act='full']"); page.wait_for_timeout(400)
            if not page.evaluate("document.getElementById('gr-card').classList.contains('is-full')"): note(f"[{lang}/{vp_name}] tam ekran açılmadı")
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}-5-tamekran.png"))
            page.click("#gr-tools [data-act='full']"); page.wait_for_timeout(200)
            # ekran görüntüsü (masaüstünde indirme)
            if vp_name == 'masaustu':
                with page.expect_download(timeout=5000) as dl:
                    page.click("#gr-tools [data-act='snap']")
                d = dl.value; p2 = OUT / f"{lang}-snapshot.png"; d.save_as(str(p2))
            # durum
            state = page.inner_text('#gr-state')
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}-6-son.png"), full_page=True)
            ctx.close()
            print(lang, vp_name, 'tamam | durum:', state.strip())
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for p in problems: print(" ", p)
