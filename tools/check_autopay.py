#!/usr/bin/env python3
"""Otomatik ödeme akışını tarayıcıda dener: USDT ile öde → ödeme sayfası yeni sekmede → sunucu "ödendi" der →
haklar kendiliğinden eklenir ve değerlendirme açılır. Sunucu (worker) burada taklit edilir; gerçek ayarlar değişmez.
Kullanım: python3 tools/check_autopay.py <cikti-klasoru> [dil,dil]"""
import sys, json, subprocess, tempfile, threading, functools, pathlib, shutil, time, os
from urllib.parse import urlparse, parse_qs
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
OUT = pathlib.Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
LANGS = sys.argv[2].split(',') if len(sys.argv) > 2 else ['tr', 'ar']
LOC = {'tr': 'tr-TR', 'ar': 'ar-SA', 'en': 'en-US', 'az': 'az-AZ', 'ru': 'ru-RU'}
PORT = int(os.environ.get('PORT', '8796'))
API = 'https://pay.test'

tmp = pathlib.Path(tempfile.mkdtemp(prefix='ad-apay-'))
try:
    out = subprocess.run(['node', str(HERE / 'codes.mjs'), 'keygen', str(tmp / 'k')], capture_output=True, text=True, check=True).stdout
    pub = out.strip().splitlines()[-1]
    codes = subprocess.run(['node', str(HERE / 'codes.mjs'), 'make', str(tmp / 'k' / 'private.pem'), '12', '3'], capture_output=True, text=True, check=True).stdout.split()
finally:
    shutil.rmtree(tmp, ignore_errors=True)

cfg = mock_api.lab_cfg((ROOT / 'assets' / 'js' / 'config.js').read_text(encoding='utf-8'))   # Lab ve değerlendirme testte açık
cfg = cfg.replace('enabled: false', 'enabled: true').replace('publicKey: ""', 'publicKey: ' + json.dumps(pub)).replace('api: ""', 'api: ' + json.dumps(API))
assert 'enabled: true' in cfg and pub in cfg and API in cfg

class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{PORT}/"
problems = []
def note(m): problems.append(m)

# taklit sunucu: sipariş → birkaç sorguda "new", sonra "paying", sonra "paid" + kod
orders = {}
def make_api(lang):
    seq = {'n': 0}
    def handle(route):
        req = route.request
        u = urlparse(req.url)
        cors = {'Access-Control-Allow-Origin': f'http://127.0.0.1:{PORT}', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'}
        if req.method == 'OPTIONS':
            return route.fulfill(status=204, headers=cors, body='')
        if u.path == '/order' and req.method == 'POST':
            body = json.loads(req.post_data or '{}')
            if body.get('pack') != 'p3': return route.fulfill(status=400, headers=cors, content_type='application/json', body='{"error":"pack"}')
            seq['n'] += 1
            oid = f'ORD{lang}{seq["n"]:03d}abcdefghij'; k = 'K' * 24
            orders[oid] = {'k': k, 'polls': 0, 'code': codes.pop(0)}
            return route.fulfill(status=200, headers=cors, content_type='application/json',
                                 body=json.dumps({'id': oid, 'k': k, 'url': f'{API}/checkout/{oid}', 'exp': int(time.time() * 1000) + 3600000, 'credits': 3}))
        if u.path.startswith('/order/') and req.method == 'GET':
            oid = u.path.split('/')[-1]; o = orders.get(oid)
            if not o: return route.fulfill(status=404, headers=cors, content_type='application/json', body='{"st":"unknown"}')
            if parse_qs(u.query).get('k', [''])[0] != o['k']: return route.fulfill(status=403, headers=cors, content_type='application/json', body='{"error":"forbidden"}')
            o['polls'] += 1
            st = 'new' if o['polls'] < 2 else 'paying' if o['polls'] < 3 else 'paid'
            d = {'st': st, 'credits': 3}
            if st == 'paid': d['code'] = o['code']
            return route.fulfill(status=200, headers=cors, content_type='application/json', body=json.dumps(d))
        if u.path.startswith('/checkout/'):
            return route.fulfill(status=200, content_type='text/html', body='<!doctype html><title>Ödeme</title><h1>Taklit ödeme sayfası</h1>')
        return route.fulfill(status=404, headers=cors, body='')
    return handle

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
        ctx = br.new_context(viewport={"width": 390, "height": 844}, locale=LOC.get(lang, 'en-US'), timezone_id="Asia/Baku")
        ctx.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}")
        ctx.route("**/*binance*/**", mock_api.handle); ctx.route("**/api.alternative.me/**", mock_api.handle)
        ctx.route("**/assets/js/config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=cfg))
        ctx.route(API + "/**", make_api(lang))
        page = ctx.new_page()
        page.on("pageerror", lambda e, l=lang: note(f"[{l}] PAGEERROR {e}"))
        page.on("console", lambda m, l=lang: m.type == "error" and note(f"[{l}] console {m.text[:160]}"))
        page.goto(base + "lab.html#ETHUSDT"); page.wait_for_timeout(700)
        session(page)
        if not page.is_visible("#lab-report [data-pack='p3']"): note(f"[{lang}] USDT ile öde düğmesi yok")
        if page.is_visible("#pay-wait"): note(f"[{lang}] bekleme kutusu baştan görünüyor")
        if not page.is_visible("#lab-report .pay-how"): note(f"[{lang}] ücret açıklaması yok")
        page.locator("#lab-report .pay").screenshot(path=str(OUT / f"{lang}-usdt-karti.png"))
        with ctx.expect_page() as pop_info:
            page.click("#lab-report [data-pack='p3']")
        pop = pop_info.value
        try: pop.wait_for_url('**/checkout/**', timeout=4000)
        except Exception: pass
        if '/checkout/' not in pop.url: note(f"[{lang}] ödeme sayfası açılmadı: {pop.url}")
        pop.close()
        page.wait_for_timeout(300)
        if not page.is_visible("#pay-wait"): note(f"[{lang}] bekleme kutusu görünmedi")
        if not page.locator("#lab-report [data-pack='p3']").is_disabled(): note(f"[{lang}] beklerken satın al düğmesi kapanmadı")
        if not (page.get_attribute("#pay-reopen", "href") or '').startswith(API + '/checkout/'): note(f"[{lang}] yeniden aç bağlantısı yanlış")
        page.locator("#lab-report .pay").screenshot(path=str(OUT / f"{lang}-bekliyor.png"))
        for i in range(4):
            if page.is_visible("#lab-report .ev-ring"): break
            if page.is_visible("#pay-check"): page.click("#pay-check")
            page.wait_for_timeout(500)
        if not page.is_visible("#lab-report .ev-ring"): note(f"[{lang}] ödeme gelince değerlendirme açılmadı")
        if not page.is_visible("#pay-toast.show"): note(f"[{lang}] ödeme bildirimi görünmedi")
        else: page.screenshot(path=str(OUT / f"{lang}-odendi.png"))
        left = page.evaluate("ADPay.left()")
        if left != 2: note(f"[{lang}] kalan hak 2 olmalıydı: {left}")
        if page.evaluate("localStorage.getItem('ad.pay.order')"): note(f"[{lang}] ödenen sipariş silinmedi")
        # sayfa kapanıp ödeme sayfasından dönülünce de eklenmeli
        page.evaluate(f"""localStorage.setItem('ad.pay.order', JSON.stringify({{ id: 'ORD{lang}999abcdefghij', k: '{'K' * 24}', url: '{API}/checkout/x', exp: Date.now() + 3600000, credits: 3, at: Date.now() }}))""")
        orders[f'ORD{lang}999abcdefghij'] = {'k': 'K' * 24, 'polls': 2, 'code': codes.pop(0)}
        page.goto(base + "index.html"); page.wait_for_timeout(300)
        page.goto(base + f"lab.html#paid=ORD{lang}999abcdefghij"); page.wait_for_timeout(1500)
        if page.evaluate("ADPay.left()") != 5: note(f"[{lang}] dönüşte haklar eklenmedi: {page.evaluate('ADPay.left()')}")
        if '#paid=' in page.url: note(f"[{lang}] adres çubuğu temizlenmedi")
        # vazgeç: bekleyen sipariş silinir
        page.click("#lab-start") if page.is_visible("#lab-start") else None
        ctx.close()
        print(lang, 'tamam')
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else "Sorun yok.")
for p in problems: print(" ", p)
