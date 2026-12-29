#!/usr/bin/env python3
"""Altın Düşünce dil kontrolü: her dilde sayfaları açar ve şunlara bakar:
- konsol hataları, yatay taşma (sayfa ekrandan geniş mi),
- ekranda çevrilmemiş anahtar (ör. "lab.kNet") kalmış mı,
- Türkçe metin (tr sözlüğünden) başka dilde görünüyor mu,
- Lab akışı (oturum, işlem, rapor) çalışıyor mu.
Kullanım: python3 check_langs.py <site> <cikti> [dil,dil,...]"""
import sys, json, re, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import mock_api

SITE = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
LANGS = sys.argv[3].split(',') if len(sys.argv) > 3 else ['tr', 'az', 'en', 'ru', 'de', 'fr', 'es', 'pt', 'ar', 'hi', 'zh', 'ja', 'ko', 'vi', 'id']
SHOTS = set(sys.argv[4].split(',')) if len(sys.argv) > 4 else set(LANGS)
PORT = int(__import__("os").environ.get("PORT", "8790"))

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=str(SITE)))
threading.Thread(target=srv.serve_forever, daemon=True).start()

def load_dict(code):
    s = (SITE / 'assets' / 'i18n' / f'{code}.js').read_text(encoding='utf-8')
    return json.loads(s[s.index('{'):s.rindex('}') + 1])
TR = load_dict('tr'); EN = load_dict('en')
KEY_RE = re.compile(r'(?<![\w/@.-])(?:nav|c|foot|demo|err|btn|chart|fng|asset|home|mk|lab|preset|rules|rd|cond|chk|dur|learn|ab|cat|g|ev|fit|tip|ch|pay|wl|tp|as|ix|gr|hx)\.[A-Za-z][\w-]*(?:\.[A-Za-z]\w*)?')
LOCALES = {'tr': 'tr-TR', 'az': 'az-AZ', 'en': 'en-US', 'ru': 'ru-RU', 'de': 'de-DE', 'fr': 'fr-FR', 'es': 'es-ES', 'pt': 'pt-BR',
           'ar': 'ar-SA', 'hi': 'hi-IN', 'zh': 'zh-CN', 'ja': 'ja-JP', 'ko': 'ko-KR', 'vi': 'vi-VN', 'id': 'id-ID'}

problems = []
def note(lang, msg): problems.append(f'[{lang}] {msg}')

def page_checks(page, lang, name, own):
    info = page.evaluate("""() => ({
        lang: document.documentElement.lang, dir: document.documentElement.dir,
        sw: document.documentElement.scrollWidth, iw: window.innerWidth,
        wait: document.documentElement.classList.contains('i18n-wait'),
        bars: [...document.querySelectorAll('.ch-tools')].filter(e => e.offsetParent && e.getBoundingClientRect().height > 56).length,
        text: document.body.innerText,
        wide: [...document.querySelectorAll('main *, header *, footer *')].filter(e => {
            const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 2 || r.left < -2) &&
              !e.closest('.ticker, .ticker-track, .tabs, .seg, .scroll-x, .table-wrap, .lab-chart, canvas, .chart-card, .stack, .cat-row, .lang-grid, dialog');
        }).slice(0, 5).map(e => (e.tagName + '.' + [...e.classList].join('.') + ' ' + (e.innerText || '').slice(0, 40)).trim()),
        tight: [...document.querySelectorAll('.asset-m > div, .stats3 > *, .lab-top > *, .metrics > *, .mini-cards > *, .rule-cols > *, .btn, .chip, .seg button, .tabs button, .hd .icon-btn, .nav a, .toc a, .pnl, .quick button, .ch-tools .tb, .ind-row, .lvl, .fs-bar > *, .ev-parts .spread')]
          .filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1)
          .slice(0, 6).map(e => (e.tagName + '.' + [...e.classList].join('.') + ' "' + (e.innerText || '').replace(/[\\n\\t ]+/g, ' ').slice(0, 40) + '" ' + e.scrollWidth + '>' + e.clientWidth).trim())
    })""")
    if info['lang'] != lang: note(lang, f'{name}: html lang={info["lang"]}')
    if lang == 'ar' and info['dir'] != 'rtl': note(lang, f'{name}: dir={info["dir"]}')
    if info['bars']: note(lang, f'{name}: grafik araç çubuğu iki satıra kaydı')
    if info['wait']: note(lang, f'{name}: i18n-wait sınıfı kalktı değil (sayfa gizli kaldı)')
    if info['sw'] > info['iw'] + 1: note(lang, f'{name}: yatay taşma {info["sw"]} > {info["iw"]}')
    for w in info['wide']: note(lang, f'{name}: ekrandan taşan öğe: {w}')
    for w in info['tight']: note(lang, f'{name}: kutusuna sığmayan metin: {w}')
    text = info['text']
    for k in sorted(set(KEY_RE.findall(text)))[:8]:
        if k in TR or k.split('#')[0] in TR: note(lang, f'{name}: çevrilmemiş anahtar görünüyor: {k}')
    if lang not in ('tr', 'az'):
        hits = []
        for k, v in TR.items():
            if len(v) < 10 or k.startswith(('g.', 'cat.')) and lang not in ('en', 'ru'): continue
            if v == own.get(k) or v == EN.get(k): continue
            if v in text: hits.append(k)
        if hits: note(lang, f'{name}: Türkçe metin kalmış: {hits[:6]}')
    return text

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    base = f"http://127.0.0.1:{PORT}/"
    def lab_session(page):
        page.select_option("#lab-preset", "intraday-15m"); page.fill("#lab-date", "2025-03-10")
        page.click("#lab-start"); page.wait_for_timeout(1400)
        if not page.is_visible("#lab-session"): return False
        page.click("#q-sl [data-slp='0.01']"); page.click("#q-tp [data-tpr='2']"); page.click("#btn-calc")
        page.fill("#t-note", "test"); page.click("#btn-open"); page.wait_for_timeout(150)
        for i in range(8):
            if not page.is_visible("#pos-card"): break
            page.click("#btn-step5"); page.wait_for_timeout(60)
        if page.is_visible("#pos-card"): page.click("#btn-close")
        page.click("#side-short"); page.fill("#t-size", "1500"); page.click("#btn-open")
        for i in range(3): page.keyboard.press("ArrowRight")
        page.wait_for_timeout(150)
        return True
    # Isınma: iki oturum oynayıp geçmişi al; her dilde bu geçmişle başlanır, böylece program türü bölümü de açılır
    ctx = br.new_context(viewport={"width": 390, "height": 844}, locale="tr-TR", timezone_id="Asia/Baku")
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle); mock_api.lab_open(ctx)
    page = ctx.new_page(); page.goto(base + "lab.html#ETHUSDT"); page.wait_for_timeout(700)
    for i in range(2):
        if lab_session(page):
            page.click("#btn-finish"); page.click("#btn-finish"); page.wait_for_timeout(450)
            if i == 0: page.click("#rep-again"); page.wait_for_timeout(300)
    SEED = page.evaluate("localStorage.getItem('ad.lab.history')")
    ctx.close()
    print('tohum geçmiş:', 0 if not SEED else len(json.loads(SEED)), 'oturum')
    for lang in LANGS:
        own = load_dict(lang)
        for vp_name, vp in [("mobil", {"width": 390, "height": 844}), ("masaustu", {"width": 1280, "height": 860})]:
            if vp_name == 'masaustu' and lang not in SHOTS: continue
            ctx = br.new_context(viewport=vp, device_scale_factor=1, locale=LOCALES[lang], timezone_id="Asia/Baku")
            ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)});if(!localStorage.getItem('ad.lab.history'))localStorage.setItem('ad.lab.history', {json.dumps(SEED or '[]')})}}catch(e){{}}")
            ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle); mock_api.lab_open(ctx)
            page = ctx.new_page()
            page.on("console", lambda m, l=lang: m.type == "error" and 'WebSocket' not in m.text and note(l, f"console: {m.text[:200]}"))
            page.on("pageerror", lambda e, l=lang: note(l, f"PAGEERROR: {e}"))
            for pg in ["index.html", "piyasa.html", "grafik.html", "saatler.html", "ogren.html", "hakkinda.html"]:
                page.goto(base + pg); page.wait_for_timeout({"piyasa.html": 2600, "grafik.html": 2000}.get(pg, 1400))
                if pg == 'grafik.html':
                    # grafik sayfası: zaman dilimi, tür, sembol penceresi, gösterge paneli
                    page.click("#gr-iv [data-iv='4h']"); page.wait_for_timeout(700)
                    page.select_option('#gr-type', 'heikin'); page.wait_for_timeout(150)
                    page.click('#gr-sym-btn'); page.wait_for_timeout(600)
                    if not page.is_visible('#gr-sym-sheet'): note(lang, f'{vp_name}: sembol penceresi açılmadı')
                    else:
                        page_checks(page, lang, f'{vp_name}/grafik-semboller', own)
                        page.keyboard.press('Escape'); page.wait_for_timeout(200)
                    if 'canvas' not in page.inner_html('#gr-cv'): note(lang, f'{vp_name}: grafik tuvali yok')
                    # izleme listesi
                    page.click('#gr-wl-btn'); page.wait_for_timeout(500)
                    if not page.evaluate("document.getElementById('gr-wl').open"): note(lang, f'{vp_name}: izleme listesi açılmadı')
                    else:
                        page_checks(page, lang, f'{vp_name}/izleme-listesi', own)
                        if lang in SHOTS and vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-mobil-izleme.png"))
                        page.click('#gr-wl .sheet-close'); page.wait_for_timeout(250)
                    # gösterge şablonları ve grafik ayarları
                    page.click("#gr-tools [data-act='ind']"); page.wait_for_timeout(300)
                    page.click('#ind-sheet .lib-tpl > summary'); page.wait_for_timeout(150)
                    page_checks(page, lang, f'{vp_name}/sablonlar', own)
                    if lang in SHOTS and vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-mobil-sablonlar.png"))
                    page.keyboard.press('Escape'); page.wait_for_timeout(200)
                    page.click("#gr-tools [data-act='set']"); page.wait_for_timeout(300)
                    page_checks(page, lang, f'{vp_name}/ayarlar', own)
                    page.keyboard.press('Escape'); page.wait_for_timeout(200)
                if pg == 'piyasa.html':
                    # bir ? açıklamasını aç-kapat
                    q = page.locator('.qb').first
                    if q.count(): q.click(); page.wait_for_timeout(250)
                page_checks(page, lang, f'{vp_name}/{pg}', own)
                if lang in SHOTS:
                    page.screenshot(path=str(OUT / f"{lang}-{vp_name}-{pg.replace('.html','')}.png"), full_page=True)
                if pg == 'piyasa.html':
                    page.keyboard.press('Escape')
            # Lab akışı
            page.goto(base + "lab.html#ETHUSDT"); page.wait_for_timeout(700)
            if lab_session(page):
                page_checks(page, lang, f'{vp_name}/lab-oturum', own)
                if lang in SHOTS: page.screenshot(path=str(OUT / f"{lang}-{vp_name}-lab-oturum.png"), full_page=True)
                # gösterge paneli
                page.click("#lab-tools [data-act='ind']"); page.wait_for_timeout(300)
                if not page.is_visible("#ind-sheet"): note(lang, f'{vp_name}: gösterge paneli açılmadı')
                else:
                    page_checks(page, lang, f'{vp_name}/gosterge-paneli', own)
                    if lang in SHOTS and vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-mobil-gostergeler.png"))
                    page.keyboard.press('Escape'); page.wait_for_timeout(200)
                # tam ekran
                page.click("#lab-tools [data-act='full']"); page.wait_for_timeout(400)
                if not page.evaluate("document.getElementById('lab-card').classList.contains('is-full')"): note(lang, f'{vp_name}: tam ekran açılmadı')
                else:
                    page_checks(page, lang, f'{vp_name}/tam-ekran', own)
                    if lang in SHOTS and vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-mobil-tamekran.png"))
                    page.click("#lab-tools [data-act='full']"); page.wait_for_timeout(300)
                page.click("#btn-finish"); page.click("#btn-finish"); page.wait_for_timeout(450)
                if not page.is_visible("#lab-report"): note(lang, f'{vp_name}: Lab raporu görünmedi')
                if not page.is_visible("#lab-report .ev-ring"): note(lang, f'{vp_name}: puan halkası görünmedi')
                if page.locator("#lab-report .fit-list li").count() < 3: note(lang, f'{vp_name}: program türü listesi eksik')
                page_checks(page, lang, f'{vp_name}/lab-rapor', own)
                if lang in SHOTS: page.screenshot(path=str(OUT / f"{lang}-{vp_name}-lab-rapor.png"), full_page=True)
            else:
                note(lang, f'{vp_name}: Lab oturumu açılmadı: ' + page.inner_text("#lab-start-msg")[:120])
            # 404
            page.goto(base + "404.html"); page.wait_for_timeout(300)
            t404 = page.inner_text('body')
            if lang in SHOTS and vp_name == 'mobil': page.screenshot(path=str(OUT / f"{lang}-mobil-404.png"))
            ctx.close()
        print(lang, 'tamam')
    # Dil seçici: tr ile açıp menüden English seç
    ctx = br.new_context(viewport={"width": 390, "height": 844}, locale="tr-TR")
    ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle); mock_api.lab_open(ctx)
    page = ctx.new_page(); page.goto(base + "index.html"); page.wait_for_timeout(800)
    page.click("#lang-btn"); page.wait_for_timeout(300)
    page.screenshot(path=str(OUT / "lang-picker-mobil.png"))
    page.click("#lang-sheet [data-lang='en']"); page.wait_for_timeout(1200)
    print('dil seçici sonrası html lang:', page.evaluate("document.documentElement.lang"), '| kayıt:', page.evaluate("localStorage.getItem('ad.lang')"))
    ctx.close()
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for p in problems[:80]: print(" ", p)
print('toplam', len(problems))
