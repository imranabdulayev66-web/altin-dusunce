#!/usr/bin/env python3
"""Altın Düşünce tarayıcı kontrolü: Binance biçiminde sahte yanıtlarla sayfaları açar,
konsol hatalarını toplar, Lab akışını oynar ve ekran görüntüsü alır.
Kullanım: python3 check.py <site_klasoru> <cikti_klasoru> [mode: live|blocked|preview]"""
import sys, json, math, random, threading, functools, pathlib, time, urllib.parse
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
import mock_api   # Lab'ı testte açık sunmak için

SITE = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(sys.argv[2]); MODE = sys.argv[3] if len(sys.argv) > 3 else "live"
OUT.mkdir(parents=True, exist_ok=True)
PORT = 8765 + {"live": 0, "blocked": 1, "preview": 2}[MODE]

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=str(SITE)))
threading.Thread(target=srv.serve_forever, daemon=True).start()

IMS = {"5m": 3e5, "15m": 9e5, "1h": 3.6e6, "4h": 1.44e7, "1d": 8.64e7}
BASE = {"BTCUSDT": 97000, "ETHUSDT": 3500, "BNBUSDT": 700, "SOLUSDT": 190, "XRPUSDT": 2.3, "DOGEUSDT": 0.33, "ADAUSDT": 0.9,
        "TRXUSDT": 0.27, "AVAXUSDT": 38, "LINKUSDT": 22, "LTCUSDT": 105, "DOTUSDT": 7, "PAXGUSDT": 2660}

def klines(sym, iv, limit, start=None, end=None):
    ms = int(IMS[iv]); now = int(time.time() * 1000)
    if start is not None:
        t0 = (start + ms - 1) // ms * ms
    else:
        e = end if end is not None else now
        t0 = (e // ms - limit + 1) * ms
    e = min(end if end is not None else t0 + limit * ms - 1, now)
    rnd = random.Random(hash((sym, iv, t0)) & 0xffffffff)
    p = BASE.get(sym, 50) * (1 + 0.1 * math.sin(t0 / 5e9)); out = []; t = t0
    sig = 0.03 * math.sqrt(ms / 8.64e7)
    while t <= e and len(out) < limit:
        r = rnd.gauss(0, sig); o = p; c = o * math.exp(r)
        h = max(o, c) * math.exp(abs(rnd.gauss(0, sig * .5))); l = min(o, c) * math.exp(-abs(rnd.gauss(0, sig * .5)))
        qv = BASE.get(sym, 50) * 2e4 * (ms / 3.6e6) * math.exp(rnd.gauss(0, .3)); v = qv / c; tb = rnd.uniform(.4, .6)
        out.append([t, f"{o:.8f}", f"{h:.8f}", f"{l:.8f}", f"{c:.8f}", f"{v:.8f}", t + ms - 1, f"{qv:.8f}", int(qv / 500), f"{v*tb:.8f}", f"{qv*tb:.8f}", "0"])
        p = c; t += ms
    return out

def ticker(sym):
    k = klines(sym, "1h", 24)
    o = float(k[0][1]); c = float(k[-1][4]); h = max(float(x[2]) for x in k); l = min(float(x[3]) for x in k)
    return {"symbol": sym, "priceChange": f"{c-o:.8f}", "priceChangePercent": f"{(c/o-1)*100:.3f}", "weightedAvgPrice": f"{c:.8f}",
            "openPrice": f"{o:.8f}", "highPrice": f"{h:.8f}", "lowPrice": f"{l:.8f}", "lastPrice": f"{c:.8f}",
            "volume": f"{sum(float(x[5]) for x in k):.8f}", "quoteVolume": f"{sum(float(x[7]) for x in k):.8f}",
            "openTime": k[0][0], "closeTime": k[-1][6], "count": sum(x[8] for x in k)}

stats = {"binance": 0, "fng": 0}
def handle(route):
    url = urllib.parse.urlparse(route.request.url); q = dict(urllib.parse.parse_qsl(url.query))
    if MODE != "live":
        return route.abort()
    if "alternative.me" in url.netloc:
        stats["fng"] += 1
        day = int(time.time()) // 86400 * 86400
        data = [{"value": str(30 + (i * 7) % 50), "value_classification": "Fear", "timestamp": str(day - i * 86400)} for i in range(int(q.get("limit", 1)))]
        return route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"name": "Fear and Greed Index", "data": data, "metadata": {"error": None}}))
    stats["binance"] += 1
    if url.path.endswith("/ticker/24hr"):
        if "symbols" in q:
            body = [ticker(s) for s in json.loads(q["symbols"])]
        else:
            body = ticker(q["symbol"])
    elif url.path.endswith("/klines"):
        body = klines(q["symbol"], q["interval"], int(q.get("limit", 500)), int(q["startTime"]) if "startTime" in q else None, int(q["endTime"]) if "endTime" in q else None)
    else:
        return route.fulfill(status=404, body="{}")
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))

problems = []
def watch(page, name):
    page.on("console", lambda m: m.type in ("error", "warning") and problems.append(f"[{name}] console.{m.type}: {m.text}"))
    page.on("pageerror", lambda e: problems.append(f"[{name}] PAGEERROR: {e}"))

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for vp_name, vp in [("mobil", {"width": 390, "height": 844}), ("masaustu", {"width": 1280, "height": 860})]:
        ctx = br.new_context(viewport=vp, device_scale_factor=1, locale="tr-TR", timezone_id="Asia/Baku")
        ctx.route("**/*binance*/**", handle); ctx.route("**/api.alternative.me/**", handle); mock_api.lab_open(ctx)
        page = ctx.new_page(); watch(page, vp_name)
        base = f"http://127.0.0.1:{PORT}/"
        for pg in ["index.html", "piyasa.html", "saatler.html", "ogren.html", "hakkinda.html"]:
            page.goto(base + pg); page.wait_for_timeout(1800 if pg != "piyasa.html" else 3200)
            if pg == "piyasa.html":
                print(vp_name, "piyasa: kart sayısı", page.locator(".mk-asset").count(), "| hata kutusu:", page.locator(".err").count(), "| demo şeridi:", page.locator(".demo-bar").count())
            page.screenshot(path=str(OUT / f"{MODE}-{vp_name}-{pg.replace('.html','')}.png"), full_page=True)
        # Lab akışı
        page.goto(base + "lab.html#ETHUSDT"); page.wait_for_timeout(600)
        page.select_option("#lab-preset", "intraday-15m"); page.fill("#lab-date", "2025-03-10")
        page.click("#lab-start"); page.wait_for_timeout(1500)
        if not page.is_visible("#lab-session") and page.is_visible("#lab-demo-btn"):
            print(vp_name, "Lab hata mesajı:", page.inner_text("#lab-start-msg")[:120])
            page.click("#lab-demo-btn"); page.wait_for_timeout(1500)
        if page.is_visible("#lab-session"):
            page.click("#q-sl [data-slp='0.01']"); page.click("#q-tp [data-tpr='2']"); page.click("#btn-calc")
            page.fill("#t-note", "Test: destekten tepki"); page.click("#btn-open"); page.wait_for_timeout(200)
            for i in range(8):
                if not page.is_visible("#pos-card"): break
                page.click("#btn-step5"); page.wait_for_timeout(80)
            if page.is_visible("#pos-card"): page.click("#btn-close")
            page.click("#side-short"); page.fill("#t-size", "1500"); page.click("#btn-open")
            for i in range(3): page.keyboard.press("ArrowRight")
            page.wait_for_timeout(200)
            page.screenshot(path=str(OUT / f"{MODE}-{vp_name}-lab-oturum.png"), full_page=True)
            page.click("#btn-finish"); page.click("#btn-finish"); page.wait_for_timeout(500)
            page.screenshot(path=str(OUT / f"{MODE}-{vp_name}-lab-rapor.png"), full_page=True)
            hist = page.evaluate("localStorage.getItem('ad.lab.history')")
            print(vp_name, "geçmiş kaydı:", "var" if hist else "YOK", "| rapor görünür:", page.is_visible("#lab-report"))
            print(vp_name, "rapor metni:", page.inner_text("#lab-report")[:400].replace("\n", " | "))
        else:
            print(vp_name, "Lab oturumu açılmadı:", page.inner_text("#lab-start-msg"))
            page.screenshot(path=str(OUT / f"{MODE}-{vp_name}-lab-kurulum.png"), full_page=True)
        ctx.close()
    br.close()
srv.shutdown()
print("istekler:", stats)
print("SORUNLAR:" if problems else "Konsol hatası yok.")
for p in problems[:40]: print(" ", p)
