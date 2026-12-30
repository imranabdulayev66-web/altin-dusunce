#!/usr/bin/env python3
"""Grafik sayfasını tarayıcıda dener: veri, zaman dilimi, grafik türü, çizim, geri al, yakınlaştırma, kaydırma, eski veri, sembol arama, tam ekran.
Kullanım: python3 tools/check_term.py <cikti-klasoru> [dil,dil]"""
import sys, json, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
from drawkit import pick_tool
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
            ctx.add_init_script("""(() => { let ad;
              Object.defineProperty(window, 'AD', { configurable: true, get() { return ad; }, set(v) { ad = v; if (!v || v.__hooked) return; Object.defineProperty(v, '__hooked', { value: 1 }); let C;
                Object.defineProperty(v, 'Chart', { configurable: true, enumerable: true, get() { return C; },
                  set(K) { const W = function (a, b) { const c = new K(a, b); window.__c = c; return c; }; W.prototype = K.prototype; C = W; } }); } }); })()""")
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
            pick_tool(page, '#gr-tools', 't'); tapc(0.25, 0.30); tapc(0.6, 0.18)
            pick_tool(page, '#gr-tools', 'fib'); tapc(0.3, 0.45); tapc(0.65, 0.2)
            pick_tool(page, '#gr-tools', 'rect'); tapc(0.4, 0.3); tapc(0.55, 0.42)
            if st(page)['draw'] != 3: note(f"[{lang}/{vp_name}] çizim sayısı 3 değil: {st(page)['draw']}")
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}-3-cizim.png"))
            page.click("#gr-tools [data-act='undo']"); page.wait_for_timeout(100)
            if st(page)['draw'] != 2: note(f"[{lang}/{vp_name}] geri al çalışmadı")
            saved = page.evaluate("JSON.parse(localStorage.getItem('ad.term.draw.ETHUSDT') || '[]').length")
            if saved != 2: note(f"[{lang}/{vp_name}] çizimler kaydedilmedi: {saved}")
            # yenileyince çizimler ve ayarlar geri gelir
            page.reload(); page.wait_for_timeout(1500)
            if st(page)['draw'] != 2: note(f"[{lang}/{vp_name}] yenileyince çizimler gelmedi: {st(page)['draw']}")
            # gösterge paneli: yazarak ara, ekle
            sts = lambda: page.evaluate("window.__c.studies.map(s => ({ id: s.id, type: s.type, p: s.p, hide: !!s.hide, st: s.st || {} }))")
            n0 = len(sts())
            page.click("#gr-tools [data-act='ind']"); page.wait_for_timeout(250)
            if not page.is_visible('#ind-sheet'): note(f"[{lang}/{vp_name}] gösterge paneli açılmadı")
            total = page.locator('#ind-sheet .lib-list [data-add]').count()
            if total != 46: note(f"[{lang}/{vp_name}] listede 46 gösterge yok: {total}")
            for q, want in ([('hacim faktörü', 'rvol'), ('profil', 'vp'), ('ichimoku', 'ichi')] if lang == 'tr' else [('rvol', 'rvol'), ('VP', 'vp'), ('ichimoku', 'ichi')]):
                page.fill('#ind-q', q); page.wait_for_timeout(120)
                if not page.locator(f"#ind-sheet .lib-list [data-add='{want}']").count(): note(f"[{lang}/{vp_name}] arama '{q}' {want} bulmadı")
            page.fill('#ind-q', 'zzzzqq'); page.wait_for_timeout(100)
            if page.locator('#ind-sheet .lib-list [data-add]').count(): note(f"[{lang}/{vp_name}] olmayan arama sonuç verdi")
            page.fill('#ind-q', ''); page.wait_for_timeout(80)
            page.click("#ind-sheet .lib-cats [data-cat='vol']"); page.wait_for_timeout(100)
            vol_n = page.locator('#ind-sheet .lib-list [data-add]').count()
            if not 5 <= vol_n <= 9: note(f"[{lang}/{vp_name}] hacim kategorisi sayısı tuhaf: {vol_n}")
            page.click("#ind-sheet .lib-cats [data-cat='all']"); page.wait_for_timeout(80)
            for t in ['macd', 'vp', 'rvol', 'bb', 'piv', 'ichi', 'st']:
                page.click(f"#ind-sheet .lib-list [data-add='{t}']"); page.wait_for_timeout(90)
            if vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-{vp_name}-4a-gostergeler.png"))
            now = sts()
            if len(now) != n0 + 7: note(f"[{lang}/{vp_name}] eklenen gösterge sayısı yanlış: {len(now)} (önce {n0})")
            page.keyboard.press('Escape'); page.wait_for_timeout(200)
            if page.is_visible('#ind-sheet'): note(f"[{lang}/{vp_name}] gösterge paneli kapanmadı")
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}-4b-ekranda.png"))
            # telefonda çok satır kendiliğinden gizli başlar ("˅ N"); ok ile açılır. Gizliyken alt pencere adları da görünmez
            more = page.locator('.ch-legend .lg-tog')
            subs = lambda: page.locator('.ch-legend .lg-pane:not(.lg-main)').count()
            if vp_name == 'mobil':
                if more.get_attribute('aria-expanded') != 'false': note(f"[{lang}/{vp_name}] telefonda satırlar gizli başlamadı")
                if subs(): note(f"[{lang}/{vp_name}] satırlar gizliyken alt pencere adları görünüyor")
                more.click(); page.wait_for_timeout(150)
                if more.get_attribute('aria-expanded') != 'true': note(f"[{lang}/{vp_name}] gizli satırlar açılmadı")
                if not subs(): note(f"[{lang}/{vp_name}] satırlar açılınca alt pencere adları gelmedi")
                page.screenshot(path=str(OUT / f"{lang}-{vp_name}-4d-acik.png"))
            elif more.get_attribute('aria-expanded') != 'true': note(f"[{lang}/{vp_name}] masaüstünde satırlar gizli başladı")
            rows = page.locator('.ch-legend .lg-row').count()
            if rows < 3: note(f"[{lang}/{vp_name}] ekranda gösterge satırı az: {rows}")
            # ekrandaki adına dokununca ayarlar açılır, uzunluk değişir
            macd = next(s for s in sts() if s['type'] == 'macd')
            page.click(f".ch-legend .lg-row[data-id='{macd['id']}'] .lg-name"); page.wait_for_timeout(250)
            if not page.is_visible('#st-sheet'): note(f"[{lang}/{vp_name}] ayar penceresi açılmadı")
            page.click("#st-sheet [data-step='1'][data-k='fast']"); page.wait_for_timeout(80)
            page.fill('#st-slow', '30'); page.locator('#st-slow').dispatch_event('change'); page.wait_for_timeout(80)
            page.click("#st-sheet [data-pal='macd']"); page.click("#st-sheet [data-sw='#ff6f6f'][data-pk='macd']"); page.wait_for_timeout(60)
            page.click("#st-sheet [data-wd='3'][data-pk='macd']"); page.wait_for_timeout(60)
            if vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-{vp_name}-4c-ayar.png"))
            m2 = next(s for s in sts() if s['id'] == macd['id'])
            if m2['p'].get('fast') != 13 or m2['p'].get('slow') != 30: note(f"[{lang}/{vp_name}] MACD ayarı değişmedi: {m2['p']}")
            if (m2['st'].get('macd') or {}).get('c') != '#ff6f6f' or (m2['st'].get('macd') or {}).get('w') != 3: note(f"[{lang}/{vp_name}] renk/kalınlık değişmedi: {m2['st']}")
            lbl = page.inner_text(f".ch-legend .lg-row[data-id='{macd['id']}'] .lg-name")
            if '13' not in lbl or '30' not in lbl: note(f"[{lang}/{vp_name}] ekrandaki ad güncellenmedi: {lbl}")
            page.click("#st-sheet [data-sact='done']"); page.wait_for_timeout(200)
            if page.is_visible('#st-sheet'): note(f"[{lang}/{vp_name}] ayar penceresi kapanmadı")
            saved = page.evaluate("JSON.parse(localStorage.getItem('ad.term.ind') || 'null')")
            sm = saved and next((s for s in saved.get('list', []) if s.get('id') == macd['id']), None)
            if not sm or sm['p'].get('fast') != 13: note(f"[{lang}/{vp_name}] gösterge ayarı kaydedilmedi")
            # göz düğmesi: gizle / göster
            bb = next(s for s in sts() if s['type'] == 'bb')
            page.click(f".ch-legend .lg-row[data-id='{bb['id']}'] [data-gact='eye']"); page.wait_for_timeout(120)
            if not next(s for s in sts() if s['id'] == bb['id'])['hide']: note(f"[{lang}/{vp_name}] göz düğmesi gizlemedi")
            page.click(f".ch-legend .lg-row[data-id='{bb['id']}'] [data-gact='eye']"); page.wait_for_timeout(120)
            if next(s for s in sts() if s['id'] == bb['id'])['hide']: note(f"[{lang}/{vp_name}] göz düğmesi geri açmadı")
            # çizginin üstüne basılı tut (telefon) / çift tıkla (bilgisayar): o göstergenin ayarları açılır
            rsi = next((s for s in sts() if s['type'] == 'rsi'), None)
            if rsi:
                pt = page.evaluate("""id => { const c = window.__c, L = c.L, pn = L.panes.find(p => p.id === id); const arr = c.res[id].out.v;
                  for (let i = L.end - 2; i > L.start; i--) if (arr[i] != null) return { x: L.xOf(i), y: pn.yf(arr[i]) }; return null; }""", rsi['id'])
                cb = page.locator('#gr-chart').bounding_box()
                X, Y = cb['x'] + pt['x'], cb['y'] + pt['y']
                if vp_name == 'mobil':
                    cdp = ctx.new_cdp_session(page)
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': X, 'y': Y}]})
                    page.wait_for_timeout(750)
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                else:
                    page.mouse.dblclick(X, Y)
                page.wait_for_timeout(300)
                if not page.is_visible('#st-sheet'): note(f"[{lang}/{vp_name}] çizgiye basılı tutunca/çift tıklayınca ayar açılmadı")
                elif 'RSI' not in page.inner_text('#st-sheet .st-sub'): note(f"[{lang}/{vp_name}] yanlış göstergenin ayarı açıldı: {page.inner_text('#st-sheet .st-sub')}")
                page.keyboard.press('Escape'); page.wait_for_timeout(150)
                if vp_name == 'mobil':      # çift dokunuş da açar
                    page.wait_for_timeout(400); page.touchscreen.tap(X, Y); page.wait_for_timeout(90); page.touchscreen.tap(X, Y); page.wait_for_timeout(300)
                    if not page.is_visible('#st-sheet'): note(f"[{lang}/{vp_name}] çizgiye çift dokununca ayar açılmadı")
                    page.keyboard.press('Escape'); page.wait_for_timeout(150)
            else: note(f"[{lang}/{vp_name}] RSI yok")
            # kaldır: ayar penceresinden ve paneldeki listeden
            rv = next(s for s in sts() if s['type'] == 'rvol')
            page.click(f".ch-legend .lg-row[data-id='{rv['id']}'] .lg-name"); page.wait_for_timeout(200)
            page.click("#st-sheet [data-sact='del']"); page.wait_for_timeout(150)
            if any(s['id'] == rv['id'] for s in sts()): note(f"[{lang}/{vp_name}] ayar penceresinden kaldırılamadı")
            page.click("#gr-tools [data-act='ind']"); page.wait_for_timeout(200)
            ic = next(s for s in sts() if s['type'] == 'ichi')
            page.click(f"#ind-sheet .lib-on-row[data-id='{ic['id']}'] [data-lact='del']"); page.wait_for_timeout(120)
            if any(s['id'] == ic['id'] for s in sts()): note(f"[{lang}/{vp_name}] panelden kaldırılamadı")
            page.keyboard.press('Escape'); page.wait_for_timeout(150)
            # yenileyince göstergeler ve ayarları geri gelir
            before = [(s['type'], s['p'].get('fast')) for s in sts()]
            page.reload(); page.wait_for_timeout(1500)
            after = [(s['type'], s['p'].get('fast')) for s in sts()]
            if before != after: note(f"[{lang}/{vp_name}] yenileyince göstergeler değişti: {before} -> {after}")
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
