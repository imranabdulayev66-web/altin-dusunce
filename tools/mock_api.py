"""Binance ve Alternative.me için sahte yanıtlar (tarayıcı testleri ortak kullanır)."""
import json, math, pathlib, random, re, time, urllib.parse
_CFG = (pathlib.Path(__file__).resolve().parent.parent / "assets" / "js" / "config.js").read_text(encoding="utf-8")


def lab_cfg(text=None, open_=True, evaluation=True):
    """config.js metninde Challenge Lab bayraklarını değiştirir. Yalnızca testler içindir; sitedeki dosya değişmez."""
    s = _CFG if text is None else text
    m = re.search(r"\blab\s*:\s*\{[^}]*\}", s)
    if not m:
        raise SystemExit("config.js içinde lab ayarı yok")
    b = re.sub(r"\bopen\s*:\s*(true|false)", "open: " + ("true" if open_ else "false"), m.group(0))
    b = re.sub(r"\bevaluation\s*:\s*(true|false)", "evaluation: " + ("true" if evaluation else "false"), b)
    return s[:m.start()] + b + s[m.end():]


def lab_open(ctx, evaluation=True):
    """Bu tarayıcı bağlamında Lab'ı açık sunar (sitede kapalı olsa da Lab akışı denensin)."""
    body = lab_cfg(evaluation=evaluation)
    ctx.route("**/assets/js/config.js*", lambda r: r.fulfill(status=200, content_type="application/javascript", body=body))
MODE = "live"
IMS = {"1m": 6e4, "5m": 3e5, "15m": 9e5, "1h": 3.6e6, "4h": 1.44e7, "1d": 8.64e7, "1w": 6.048e8}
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
    k = klines(sym, "1h", 1000)[-24:]                     # grafik sayfasının ilk isteğiyle aynı seri: anlık fiyat = son mumun kapanışı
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
    elif url.path.endswith("/klines") and q.get("symbol", "").startswith("ZZZ"):
        return route.fulfill(status=400, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"code": -1121, "msg": "Invalid symbol."}))
    elif url.path.endswith("/klines"):
        body = klines(q["symbol"], q["interval"], int(q.get("limit", 500)), int(q["startTime"]) if "startTime" in q else None, int(q["endTime"]) if "endTime" in q else None)
    else:
        return route.fulfill(status=404, body="{}")
    route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps(body))

