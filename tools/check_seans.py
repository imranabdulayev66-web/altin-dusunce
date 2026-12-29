#!/usr/bin/env python3
"""Grafikte gösterge satırlarını gizle/göster oku ve seans şeritleri göstergesi:
- ok: satırlar ve alt pencere adları gizlenir, "˅ N" görünür, seçim saklanır, klavyeyle de çalışır;
- seans şeritleri: panelden eklenir, Londra açıkken şeritte altın rengi var / kapalıyken yok, imleçte açık seanslar yazılır,
  arka plan görünümü, tek tek seans kapatma, göz düğmesi, günlük mumda çizilmez, yenileyince kalır; Lab ve piyasa sayfasında da yüklü.
Kullanım: python3 tools/check_seans.py <cikti-klasoru> [diller, ör. tr,ar,en]"""
import sys, json, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
LANGS = (sys.argv[2] if len(sys.argv) > 2 else 'tr,ar,en').split(',')
LOC = {'tr': 'tr-TR', 'ar': 'ar-SA', 'en': 'en-US', 'az': 'az-AZ', 'ru': 'ru-RU', 'de': 'de-DE', 'ja': 'ja-JP'}
PORT = 8795
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m); print('  !', m)
HOOK = """(() => { let ad;
  Object.defineProperty(window, 'AD', { configurable: true, get() { return ad; }, set(v) { ad = v; if (!v || v.__hooked) return; Object.defineProperty(v, '__hooked', { value: 1 }); let C;
    Object.defineProperty(v, 'Chart', { configurable: true, enumerable: true, get() { return C; },
      set(K) { const W = function (a, b) { const c = new K(a, b); window.__c = c; return c; }; W.prototype = K.prototype; C = W; } }); } }); })()"""
INFO = "() => { const c = window.__c, L = c.L; return { sess: L.sess, priceH: L.priceH, pw: L.pw, n: c.data.length, iv: c.ivc }; }"
# görünen aralıkta bir seansın ortasına ve kapalı olduğu bir ana düşen x, ayrıca şeritteki satırın y'si
PICK = """([id, row]) => { const c = window.__c, L = c.L, iv = c.ivc, sp = c.space;
  const tA = c.data[L.start].t, tB = c.data[L.end].t + iv;
  const list = AD.sessions.instances(tA - 3 * 864e5, tB + 864e5);
  const xs = t => L.xOf(c._tToIdx(t)) - sp / 2;
  const mine = list.filter(x => x.id === id);
  const inV = t => t > tA + 2 * iv && t < tB - 2 * iv;
  const on = mine.find(x => inV((x.so + x.eo) / 2) && x.eo - x.so >= 4 * iv);
  let off = null;
  for (const x of mine) { const t = x.eo + 3 * 36e5; if (inV(t) && !mine.some(y => y.so <= t && t < y.eo)) { off = t; break; } }
  const RH = L.pw > 700 ? 4 : 3, y = L.sess ? L.sess.y0 + 1 + row * (RH + 1) + Math.floor(RH / 2) : null;
  return { on: on ? { x: xs((on.so + on.eo) / 2), t: (on.so + on.eo) / 2 } : null, off: off ? { x: xs(off), t: off } : null, y };
}"""
PIX = """([x, y]) => { const c = window.__c, cv = c.cv, r = cv.width / cv.clientWidth; const d = c.ctx.getImageData(Math.round(x * r), Math.round(y * r), 1, 1).data; return [d[0], d[1], d[2], d[3]]; }"""
# tuval saydam: [r, g, b, saydamlık]. Boyalı şerit neredeyse opak altın; kapalı saatte yalnızca çok soluk zemin (saydamlık < 40)
gold = lambda p: p[3] > 150 and p[0] > 150 and p[1] > 110 and p[2] < 140 and p[0] - p[2] > 70

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for lang in LANGS:
        for vp_name, vp in [('mobil', {"width": 390, "height": 844}), ('masaustu', {"width": 1366, "height": 900})]:
            tag = f"{lang}/{vp_name}"
            ctx = br.new_context(viewport=vp, locale=LOC.get(lang, 'en-US'), timezone_id="Asia/Baku", has_touch=vp_name == 'mobil')
            ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}")
            ctx.add_init_script(HOOK)
            ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle); mock_api.lab_open(ctx)
            page = ctx.new_page()
            page.on("console", lambda m, t=tag: m.type == "error" and 'WebSocket' not in m.text and '400' not in m.text and note(f"[{t}] console: {m.text[:200]}"))
            page.on("pageerror", lambda e, t=tag: note(f"[{t}] PAGEERROR: {e}"))
            page.goto(base + "grafik.html#BTCUSDT-1h"); page.wait_for_timeout(1600)
            t = lambda k, p=None: page.evaluate("([k, p]) => AD.t(k, p || undefined)", [k, p])
            sts = lambda: page.evaluate("window.__c.studies.map(s => ({ id: s.id, type: s.type, hide: !!s.hide, p: s.p, st: s.st || {} }))")
            tog = page.locator('.ch-legend .lg-tog')
            rows = lambda: page.locator('.ch-legend .lg-row').count()
            subs = lambda: page.locator('.ch-legend .lg-pane:not(.lg-main)').count()
            # ---------- 1) gösterge satırlarını gizle / göster ----------
            total = len(sts())
            if tog.count() != 1: note(f"[{tag}] gizle/göster oku yok")
            elif tog.get_attribute('aria-expanded') != 'true': note(f"[{tag}] satırlar açık başlamadı (az göstergeyle)")
            r0, s0 = rows(), subs()
            if r0 < 3 or s0 < 1: note(f"[{tag}] başlangıçta satır/alt pencere adı az: {r0}/{s0}")
            if tog.get_attribute('title') != t('ix.lgHide'): note(f"[{tag}] ok ipucu yanlış: {tog.get_attribute('title')!r}")
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}-1-acik.png"))
            tog.click(); page.wait_for_timeout(200)
            if tog.get_attribute('aria-expanded') != 'false': note(f"[{tag}] ok satırları gizlemedi")
            if rows(): note(f"[{tag}] gizliyken {rows()} satır görünüyor")
            if subs(): note(f"[{tag}] gizliyken alt pencere adı görünüyor (RSI vb.)")
            if tog.inner_text().strip() != str(total): note(f"[{tag}] gizli düğmede sayı yanlış: {tog.inner_text()!r} / {total}")
            if not page.is_visible('.ch-legend .lg-ohlc'): note(f"[{tag}] fiyat satırı da gizlendi")
            if page.evaluate("JSON.parse(localStorage.getItem('ad.lg.hide'))") is not True: note(f"[{tag}] gizleme seçimi saklanmadı")
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}-2-gizli.png"))
            page.reload(); page.wait_for_timeout(1500)
            if tog.get_attribute('aria-expanded') != 'false': note(f"[{tag}] yenileyince gizli kalmadı")
            # klavye: odakla + Enter; odak yeni düğmede kalsın
            tog.focus(); page.keyboard.press('Enter'); page.wait_for_timeout(200)
            if tog.get_attribute('aria-expanded') != 'true': note(f"[{tag}] klavyeyle açılmadı")
            if not page.evaluate("document.activeElement && document.activeElement.classList.contains('lg-tog')"): note(f"[{tag}] klavyeyle açınca odak kayboldu")
            if rows() != r0 or subs() != s0: note(f"[{tag}] açınca satırlar geri gelmedi: {rows()}/{subs()}")
            if page.evaluate("JSON.parse(localStorage.getItem('ad.lg.hide'))") is not False: note(f"[{tag}] açma seçimi saklanmadı")
            # ---------- 2) seans şeritleri ----------
            i0 = page.evaluate(INFO)
            if i0['sess']: note(f"[{tag}] eklemeden şerit var")
            page.click("#gr-tools [data-act='ind']"); page.wait_for_timeout(250)
            page.fill('#ind-q', t('hx.lon')); page.wait_for_timeout(150)
            if not page.locator("#ind-sheet .lib-list [data-add='sess']").count(): note(f"[{tag}] aramada '{t('hx.lon')}' seans göstergesini bulmadı")
            page.fill('#ind-q', t('ix.sessAbbr')); page.wait_for_timeout(150)
            row = page.locator("#ind-sheet .lib-list [data-add='sess']")
            if not row.count(): note(f"[{tag}] aramada '{t('ix.sessAbbr')}' bulunamadı"); ctx.close(); continue
            if t('ix.sessAbbr') not in row.inner_text(): note(f"[{tag}] listede kısa ad yanlış: {row.inner_text()!r}")
            row.click(); page.wait_for_timeout(200)
            page.keyboard.press('Escape'); page.wait_for_timeout(250)
            sid = next((s['id'] for s in sts() if s['type'] == 'sess'), None)
            if not sid: note(f"[{tag}] seans göstergesi eklenmedi"); ctx.close(); continue
            i1 = page.evaluate(INFO)
            if not i1['sess']: note(f"[{tag}] şerit çizilmedi"); ctx.close(); continue
            hgt = i1['sess']['y1'] - i1['sess']['y0']
            if not 12 <= hgt <= 24: note(f"[{tag}] şerit yüksekliği tuhaf: {hgt}")
            if not i0['priceH'] - i1['priceH'] >= hgt - 2: note(f"[{tag}] fiyat alanı şerit için kısalmadı: {i0['priceH']} → {i1['priceH']}")
            pk = page.evaluate(PICK, ['lon', 2])
            if not pk['on'] or not pk['off']: note(f"[{tag}] görünen aralıkta Londra açık/kapalı an bulunamadı: {pk}")
            else:
                pon, poff = page.evaluate(PIX, [pk['on']['x'], pk['y']]), page.evaluate(PIX, [pk['off']['x'], pk['y']])
                if not gold(pon): note(f"[{tag}] Londra açıkken şeritte altın rengi yok: {pon}")
                if gold(poff) or poff[3] > 40: note(f"[{tag}] Londra kapalıyken şerit boyalı: {poff}")
            lab = page.locator(f".ch-legend .lg-row[data-id='{sid}'] .lg-name")
            if not lab.count() or lab.inner_text() != t('ix.sessAbbr'): note(f"[{tag}] ekrandaki ad yanlış: {lab.inner_text() if lab.count() else None!r}")
            if vp_name == 'masaustu' and pk['on']:
                cb = page.locator('#gr-chart').bounding_box()
                page.mouse.move(cb['x'] + pk['on']['x'], cb['y'] + i1['priceH'] * 0.5); page.wait_for_timeout(200)
                vals = page.inner_text(f".ch-legend .lg-row[data-id='{sid}'] .lg-vals")
                if t('hx.lon') not in vals: note(f"[{tag}] imleç Londra saatindeyken açıklamada '{t('hx.lon')}' yok: {vals!r}")
                page.mouse.move(cb['x'] + 5, cb['y'] + cb['height'] + 40); page.wait_for_timeout(100)
            page.screenshot(path=str(OUT / f"{lang}-{vp_name}-3-serit.png"))
            # ayarlar: not, kalınlık yok, arka plan görünümü, tek seans kapatma
            lab.click(); page.wait_for_timeout(250)
            if not page.is_visible('#st-sheet'): note(f"[{tag}] seans ayarları açılmadı")
            else:
                if not page.locator('#st-sheet .st-note').count(): note(f"[{tag}] ayarlarda açıklama notu yok")
                if page.locator('#st-sheet .st-w').count(): note(f"[{tag}] seans ayarında gereksiz kalınlık düğmeleri var")
                if page.locator('#st-sheet [data-on]').count() != 4: note(f"[{tag}] 4 seans satırı yok")
                names = page.inner_text('#st-sheet')
                for k in ['hx.syd', 'hx.tok', 'hx.lon', 'hx.ny', 'ix.styStrip']:
                    if t(k) not in names: note(f"[{tag}] ayarlarda '{t(k)}' yok")
                if vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-{vp_name}-4-ayar.png"))
                page.select_option('#st-style', 'bg'); page.wait_for_timeout(200)
                i2 = page.evaluate(INFO)
                if i2['sess']: note(f"[{tag}] arka plan görünümünde şerit alanı kalmış")
                if abs(i2['priceH'] - i0['priceH']) > 1: note(f"[{tag}] arka planda fiyat alanı eski boyuna dönmedi: {i2['priceH']} / {i0['priceH']}")
                page.keyboard.press('Escape'); page.wait_for_timeout(200)
                page.screenshot(path=str(OUT / f"{lang}-{vp_name}-5-arkaplan.png"))
                lab.click(); page.wait_for_timeout(250)
                page.select_option('#st-style', 'strip'); page.wait_for_timeout(150)
                page.locator("#st-sheet input[data-on='lon']").uncheck(); page.wait_for_timeout(150)
                i3 = page.evaluate(INFO)
                if not i3['sess'] or (i3['sess']['y1'] - i3['sess']['y0']) >= hgt: note(f"[{tag}] Londra kapatılınca şerit incelmedi: {i3['sess']}")
                page.locator("#st-sheet input[data-on='lon']").check(); page.wait_for_timeout(100)
                page.keyboard.press('Escape'); page.wait_for_timeout(200)
                s = next(x for x in sts() if x['id'] == sid)
                if s['p'].get('style') != 'strip' or (s['st'].get('lon') or {}).get('on') is False: note(f"[{tag}] seans ayarı geri alınmadı: {s}")
            # göz düğmesi
            page.click(f".ch-legend .lg-row[data-id='{sid}'] [data-gact='eye']"); page.wait_for_timeout(150)
            if page.evaluate(INFO)['sess']: note(f"[{tag}] göz düğmesi şeridi gizlemedi")
            page.click(f".ch-legend .lg-row[data-id='{sid}'] [data-gact='eye']"); page.wait_for_timeout(150)
            if not page.evaluate(INFO)['sess']: note(f"[{tag}] göz düğmesi şeridi geri açmadı")
            # satırlar gizliyken şerit kalır
            tog.click(); page.wait_for_timeout(150)
            if not page.evaluate(INFO)['sess']: note(f"[{tag}] satırlar gizlenince şerit de kayboldu")
            tog.click(); page.wait_for_timeout(150)
            # günlük mumda çizilmez; açıklamada not
            page.click("#gr-iv [data-iv='1d']"); page.wait_for_timeout(900)
            if page.evaluate(INFO)['sess']: note(f"[{tag}] günlük mumda şerit çizildi")
            v = page.inner_text(f".ch-legend .lg-row[data-id='{sid}'] .lg-vals")
            if t('ix.sessIntra') not in v: note(f"[{tag}] günlük mumda açıklama notu yok: {v!r}")
            page.click("#gr-iv [data-iv='15m']"); page.wait_for_timeout(900)
            if not page.evaluate(INFO)['sess']: note(f"[{tag}] 15 dakikada şerit yok")
            # yenileyince kalır
            page.reload(); page.wait_for_timeout(1500)
            if not page.evaluate(INFO)['sess']: note(f"[{tag}] yenileyince seans göstergesi gitti")
            # uzun aralık: çok uzaklaştırınca da şerit dolu (6 haftadan eski günler)
            page.click("#gr-iv [data-iv='4h']"); page.wait_for_timeout(900)
            page.evaluate("(() => { const c = window.__c; c.space = 2; c.draw(); })()"); page.wait_for_timeout(300)
            far = page.evaluate("""() => { const c = window.__c, L = c.L, iv = c.ivc; const t0 = c.data[L.start].t, t1 = c.data[L.end].t + iv;
              return { days: Math.round((t1 - t0) / 864e5), n: AD.sessions.instances(t0, t1).length }; }""")
            if far['days'] > 60 and far['n'] < far['days'] * 2: note(f"[{tag}] uzun aralıkta seans eksik: {far}")
            if vp_name == 'masaustu': page.screenshot(path=str(OUT / f"{lang}-{vp_name}-6-uzak.png"))
            ctx.close()
        print(lang, 'tamam')
    # Lab ve piyasa sayfası da seans kodunu yükler
    c = br.new_context(viewport={"width": 1280, "height": 860})
    c.route("**/*binance*/**", mock_api.handle); c.route("**/api.alternative.me/**", mock_api.handle); mock_api.lab_open(c)
    p = c.new_page()
    for pg in ['lab.html', 'piyasa.html', 'grafik.html']:
        p.goto(base + pg); p.wait_for_timeout(900)
        if not p.evaluate("!!(window.AD && AD.sessions && AD.sessions.instances)"): note(f"{pg}: seans kodu yüklenmemiş")
    c.close()
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for x in problems: print(" ", x)
