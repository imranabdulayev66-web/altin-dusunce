#!/usr/bin/env python3
"""Altın Düşünce sayfa üretici (v2): yeni tasarım + çok dil.
Her görünen metin data-i18n anahtarı taşır; varsayılan metin Türkçe sözlükten gelir.
Kullanım: python3 pages.py <site_klasoru>"""
import sys, json, html, pathlib, re

ROOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent   # depo kökü
I18N = pathlib.Path(__file__).parent / "i18n"
TR = {}
for f in sorted(I18N.glob("tr-*.json")):
    TR.update(json.loads(f.read_text(encoding="utf-8")))
V = "24"
# Challenge Lab bayrakları tek yerde: assets/js/config.js → lab: { open, evaluation } (yalnızca true açık sayılır)
_CFG = (pathlib.Path(__file__).resolve().parent.parent / "assets" / "js" / "config.js").read_text(encoding="utf-8")
_LAB = re.search(r"\blab\s*:\s*\{([^}]*)\}", _CFG)


def _flag(name):
    m = _LAB and re.search(r"\b" + name + r"\s*:\s*(true|false)\b", _LAB.group(1))
    return bool(m) and m.group(1) == "true"


LAB_OPEN, EVAL_ON = _flag("open"), _flag("evaluation")
SITE_URL = "https://imranabdulayev66-web.github.io/altin-dusunce/"
LANGS = ['tr', 'az', 'en', 'ru', 'de', 'fr', 'es', 'pt', 'ar', 'hi', 'zh', 'ja', 'ko', 'vi', 'id']


def T(k):
    if k not in TR:
        raise SystemExit("Türkçe sözlükte yok: " + k)
    return html.escape(TR[k], quote=True)


def I(tag, k, attrs=""):
    a = (" " + attrs) if attrs else ""
    return f'<{tag} data-i18n="{k}"{a}>{T(k)}</{tag}>'


INLINE = ("(function(){var L=" + json.dumps(LANGS) + ",l=null,d=document.documentElement;try{l=localStorage.getItem('ad.lang')}catch(e){}"
          "if(L.indexOf(l)<0){l=null;var n=navigator.languages||[navigator.language||''];for(var i=0;i<n.length&&!l;i++){var c=String(n[i]).toLowerCase().slice(0,2);if(L.indexOf(c)>=0)l=c}}"
          "if(!l)l='tr';d.lang=l;d.dir=l==='ar'?'rtl':'ltr';d.className+=' js'+(l!=='tr'?' i18n-wait':'');window.AD_LANG=l;window.AD_V='" + V + "';"
          "setTimeout(function(){d.classList.remove('i18n-wait')},3000)})();")


def head(tk, dk, search):
    return f"""<!DOCTYPE html>
<html lang="tr" dir="ltr">
<head>
<meta charset="utf-8">
<title data-i18n="{tk}">{T(tk)}</title>
<meta name="claude:search" content="{html.escape(search, quote=True)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="{T(dk)}" data-i18n-attr="content:{dk}">
<meta name="theme-color" content="#0a0e16">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Altın Düşünce">
<meta property="og:title" content="{T(tk)}">
<meta property="og:description" content="{T(dk)}">
<meta property="og:image" content="{SITE_URL}assets/img/og.jpg">
<link rel="icon" href="assets/img/favicon-64.png" type="image/png">
<link rel="apple-touch-icon" href="assets/img/icon-180.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="preload" href="assets/fonts/montserrat-latin.woff" as="font" type="font/woff" crossorigin>
<script>{INLINE}</script>
<link rel="stylesheet" href="assets/css/site.css?v={V}">
</head>
"""


GLOBE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 2.6 15.3 0 18M12 3c-2.6 2.7-2.6 15.3 0 18"/></svg>'
NAV = [("piyasa", "piyasa.html", "nav.market"), ("grafik", "grafik.html", "nav.chart"), ("saatler", "saatler.html", "nav.hours"), ("lab", "lab.html", "nav.lab"), ("ogren", "ogren.html", "nav.learn"), ("hakkinda", "hakkinda.html", "nav.about")]


def header(active):
    links = "".join(f'<a href="{h}" data-i18n="{k}"' + (' aria-current="page"' if key == active else "") + f">{T(k)}</a>" for key, h, k in NAV)
    return f"""<body data-page="{active or 'home'}">
<a class="sr" href="#ana" data-i18n="c.skip">{T('c.skip')}</a>
<header class="hd">
  <div class="wrap hd-in">
    <a class="brand" href="index.html" aria-label="Altın Düşünce"><img class="brand-shield" src="assets/img/logo-shield.png" alt="" width="240" height="247"><img class="brand-word" src="assets/img/wordmark-main.png" alt="Altın Düşünce" width="589" height="70"></a>
    <nav class="nav" id="nav" data-i18n-attr="aria-label:c.menu" aria-label="{T('c.menu')}">{links}</nav>
    <button class="icon-btn" id="lang-btn" type="button" data-i18n-attr="aria-label:c.lang" aria-label="{T('c.lang')}">{GLOBE}<span id="lang-code">TR</span></button>
    <button class="icon-btn menu-btn" id="menu-btn" type="button" data-i18n-attr="aria-label:c.menu" aria-label="{T('c.menu')}" aria-expanded="false">☰</button>
  </div>
  <div class="ticker" aria-hidden="true"><div class="ticker-track" id="ticker-track"></div></div>
</header>
"""


FOOTER = f"""<footer class="ft">
  <div class="wrap ft-grid">
    <div class="ft-brand"><img class="s" src="assets/img/logo-shield.png" alt="" width="240" height="247"><img class="w" src="assets/img/wordmark.png" alt="İmran Abdullayev · Altın Düşünce" width="589" height="102">{I('p', 'foot.about')}<div class="social" id="foot-social"></div></div>
    <div>{I('h4', 'foot.pages')}<ul><li><a href="piyasa.html" data-i18n="nav.market">{T('nav.market')}</a></li><li><a href="grafik.html" data-i18n="nav.chart">{T('nav.chart')}</a></li><li><a href="saatler.html" data-i18n="nav.hours">{T('nav.hours')}</a></li><li><a href="lab.html" data-i18n="nav.lab">{T('nav.lab')}</a></li><li><a href="ogren.html" data-i18n="nav.learn">{T('nav.learn')}</a></li><li><a href="hakkinda.html" data-i18n="nav.about">{T('nav.about')}</a></li></ul></div>
    <div>{I('h4', 'foot.important')}{I('p', 'foot.risk')}<p><a href="hakkinda.html#risk" data-i18n="foot.riskLink">{T('foot.riskLink')}</a> · <a href="hakkinda.html#gizlilik" data-i18n="foot.privacy">{T('foot.privacy')}</a></p></div>
  </div>
  <div class="wrap ft-bottom"><span>© <span id="foot-year">2026</span> Altın Düşünce · İmran Abdullayev</span><span id="foot-owner" class="ft-owner"></span>{I('span', 'foot.data')}</div>
</footer>
"""


def scripts(names):
    return "".join(f'<script src="assets/js/{n}.js?v={V}"></script>\n' for n in names)


def page(fname, active, tk, dk, search, body, js):
    out = head(tk, dk, search) + header(active) + body + FOOTER + scripts(["config", "i18n", "core"] + js) + "</body>\n</html>\n"
    (ROOT / fname).write_text(out, encoding="utf-8")


def ph(h1, sub):
    return f'<div class="ph">{I("h1", h1)}{I("p", sub)}<div class="rule-s"><i></i><b></b></div></div>'


CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>'
# ------------------------------------------------------------------ Ana sayfa
ICON = {
    "market": '<svg viewBox="0 0 24 24"><path d="M3 17l5-5 4 3 7-8"/><path d="M14 7h5v5"/></svg>',
    "learn": '<svg viewBox="0 0 24 24"><path d="M4 5h7a3 3 0 0 1 3 3v11a2 2 0 0 0-2-2H4z"/><path d="M20 5h-5a3 3 0 0 0-3 3"/><path d="M20 5v12h-6"/></svg>',
    "lab": '<svg viewBox="0 0 24 24"><rect x="5" y="9" width="3" height="8" rx=".5"/><rect x="11" y="5" width="3" height="12" rx=".5"/><path d="M18 4v16" stroke-dasharray="2 3"/></svg>',
}
INDEX = f"""<main id="ana">
<section class="hero">
  <canvas class="hero-fx" id="hero-fx" aria-hidden="true"></canvas>
  <div class="wrap">
    <img class="hero-shield" src="assets/img/logo-shield.png" alt="" width="240" height="247">
    <img class="hero-word" src="assets/img/wordmark.png" alt="İmran Abdullayev · Altın Düşünce" width="589" height="102">
    <div class="hero-rule" aria-hidden="true"><i></i><b></b><i></i></div>
    {I('p', 'c.tagline', 'class="hero-tag"')}
    {I('p', 'home.lead', 'class="hero-lead"')}
    <div class="row center"><a class="btn" href="piyasa.html" data-i18n="home.ctaMarket">{T('home.ctaMarket')}</a><a class="btn btn-glass" href="lab.html" data-i18n="home.ctaLab">{T('home.ctaLab')}</a></div>
    {I('p', 'c.free', 'class="hero-free"')}
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <div class="sec-head">{I('h2', 'home.liveTitle')}<a class="more" href="piyasa.html" data-i18n="home.liveAll">{T('home.liveAll')}</a></div>
    <div class="live-grid">
      <div class="card card-gold chart-card">
        <div class="chart-top"><b data-i18n="home.btcTag">{T('home.btcTag')}</b><span id="home-src"></span></div>
        <canvas id="home-chart" aria-label="BTC/USDT"></canvas>
        <div class="stats3">
          <div>{I('span', 'home.statPrice', 'class="label"')}<b id="hs-price" class="skel">00000</b></div>
          <div>{I('span', 'home.stat24', 'class="label"')}<b id="hs-chg" class="skel">000</b></div>
          <div>{I('span', 'home.statVol', 'class="label"')}<b id="hs-vol" class="skel">000</b></div>
        </div>
      </div>
      <div class="mini-cards" id="home-cards"></div>
    </div>
  </div>
</section>

<section class="sec">
  <div class="wrap">
    {I('h2', 'home.featTitle', '')}
    <div class="feat-grid">
      <a class="card feat f-sky" href="piyasa.html"><div class="ico">{ICON['market']}</div>{I('h3', 'home.f1t')}{I('p', 'home.f1d')}</a>
      <a class="card feat f-teal" href="ogren.html"><div class="ico">{ICON['learn']}</div>{I('h3', 'home.f2t')}{I('p', 'home.f2d')}</a>
      <a class="card feat" href="lab.html"><div class="ico">{ICON['lab']}</div>{I('h3', 'home.f3t')}{I('p', 'home.f3d')}</a>
    </div>
  </div>
</section>

<section class="sec-tight">
  <div class="wrap">
    <div class="card card-gold lab-teaser">
      <div>
        <span class="chip chip-gold">Challenge Lab</span>
        {I('h2', 'home.labTitle', 'style="margin-top:12px"')}
        {I('p', 'home.labDesc', 'class="muted"')}
        <a class="btn" href="lab.html" data-i18n="home.labBtn">{T('home.labBtn')}</a>
      </div>
      <svg viewBox="0 0 520 240" role="img" dir="ltr" data-i18n-attr="aria-label:home.svgHidden" aria-label="{T('home.svgHidden')}">
        <defs><linearGradient id="gf" x1="0" x2="1"><stop offset="0" stop-color="#eab654" stop-opacity="0"/><stop offset="1" stop-color="#eab654" stop-opacity=".16"/></linearGradient></defs>
        <g stroke-width="2">
          <line x1="30" y1="120" x2="30" y2="170" stroke="#40de9a"/><rect x="24" y="130" width="12" height="30" fill="#40de9a" rx="2"/>
          <line x1="58" y1="95" x2="58" y2="150" stroke="#40de9a"/><rect x="52" y="105" width="12" height="32" fill="#40de9a" rx="2"/>
          <line x1="86" y1="90" x2="86" y2="140" stroke="#ff6f6f"/><rect x="80" y="100" width="12" height="24" fill="#ff6f6f" rx="2"/>
          <line x1="114" y1="100" x2="114" y2="160" stroke="#ff6f6f"/><rect x="108" y="115" width="12" height="30" fill="#ff6f6f" rx="2"/>
          <line x1="142" y1="110" x2="142" y2="150" stroke="#40de9a"/><rect x="136" y="118" width="12" height="22" fill="#40de9a" rx="2"/>
          <line x1="170" y1="80" x2="170" y2="130" stroke="#40de9a"/><rect x="164" y="88" width="12" height="32" fill="#40de9a" rx="2"/>
          <line x1="198" y1="70" x2="198" y2="112" stroke="#40de9a"/><rect x="192" y="76" width="12" height="26" fill="#40de9a" rx="2"/>
          <line x1="226" y1="66" x2="226" y2="104" stroke="#ff6f6f"/><rect x="220" y="72" width="12" height="20" fill="#ff6f6f" rx="2"/>
          <line x1="254" y1="74" x2="254" y2="120" stroke="#40de9a"/><rect x="248" y="82" width="12" height="18" fill="#40de9a" rx="2"/>
        </g>
        <line x1="20" y1="62" x2="500" y2="62" stroke="#40de9a" stroke-dasharray="6 5"/><text x="496" y="56" fill="#7ff0bd" font-size="12" text-anchor="end" font-family="Montserrat, sans-serif" data-i18n="home.svgTP">{T('home.svgTP')}</text>
        <line x1="20" y1="150" x2="500" y2="150" stroke="#ff6f6f" stroke-dasharray="6 5"/><text x="496" y="168" fill="#ffa3a3" font-size="12" text-anchor="end" font-family="Montserrat, sans-serif" data-i18n="home.svgSL">{T('home.svgSL')}</text>
        <rect x="276" y="20" width="230" height="200" rx="16" fill="url(#gf)" stroke="rgba(234,182,84,.5)" stroke-dasharray="5 5"/>
        <g fill="rgba(255,227,155,.2)"><rect x="300" y="90" width="12" height="40" rx="2"/><rect x="328" y="80" width="12" height="50" rx="2"/><rect x="356" y="100" width="12" height="36" rx="2"/><rect x="384" y="70" width="12" height="46" rx="2"/><rect x="412" y="96" width="12" height="40" rx="2"/><rect x="440" y="84" width="12" height="30" rx="2"/><rect x="468" y="76" width="12" height="44" rx="2"/></g>
        <text x="391" y="200" fill="#ffe39b" font-size="15" text-anchor="middle" font-family="Montserrat, sans-serif" font-weight="600" data-i18n="home.svgHidden">{T('home.svgHidden')}</text>
      </svg>
    </div>
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <div class="card channel">
      <img src="assets/img/banner.jpg" alt="İmran Abdullayev · Altın Düşünce" width="1600" height="900" loading="lazy">
      <div class="channel-txt">
        {I('h2', 'home.chTitle')}
        {I('p', 'home.chDesc', 'class="muted"')}
        <div class="social" id="home-social"></div>
      </div>
    </div>
  </div>
</section>

<section class="sec-tight"><div class="wrap">{I('p', 'home.risk', 'class="note"')}</div></section>
</main>
"""

# ------------------------------------------------------------------ Piyasa
PIYASA = f"""<main id="ana" class="wrap">
  <div class="spread">{ph('mk.h1', 'mk.sub')}<div id="mk-src" class="row"></div></div>
  <a class="mk-sess" id="mk-sess" href="saatler.html"><span class="mk-sess-ic" aria-hidden="true">{CLOCK}</span><span id="mk-sess-txt" class="mk-sess-txt"></span><span class="more" data-i18n="hx.mkLink">{T('hx.mkLink')}</span></a>
  <div class="seg tabs" id="mk-tabs" role="radiogroup" data-i18n-attr="aria-label:mk.tabs" aria-label="{T('mk.tabs')}">
    <label><input type="radio" name="mk-tab" id="tab-tumu" value="tumu" checked>{I('span', 'mk.tabAll')}</label>
    <label><input type="radio" name="mk-tab" id="tab-kripto" value="kripto">{I('span', 'mk.tabCrypto')}</label>
    <label><input type="radio" name="mk-tab" id="tab-altin" value="altin">{I('span', 'mk.tabGold')}</label>
    <label><input type="radio" name="mk-tab" id="tab-gumus" value="gumus">{I('span', 'mk.tabSilver')}</label>
  </div>
  <section class="mk-sum">
    <div class="card" id="mk-fng">{I('h3', 'mk.fng')}<p class="skel" style="height:150px;margin-top:12px"></p></div>
    <div class="card" id="rk-range">{I('h3', 'mk.rkRange')}<p class="skel" style="height:120px"></p></div>
    <div class="card" id="rk-act">{I('h3', 'mk.rkAct')}<p class="skel" style="height:120px"></p></div>
  </section>
  <section><div class="grid g3" id="mk-list" style="margin-bottom:18px"></div></section>
  <section class="grid g2" style="margin-bottom:18px">
    <div class="card">{I('h3', 'mk.goldT')}{I('p', 'mk.goldD', 'class="muted" style="margin:0"')}</div>
    <div class="card">{I('h3', 'mk.silverT')}{I('p', 'mk.silverD', 'class="muted" style="margin:0"')}</div>
  </section>
  <section style="margin-bottom:18px">
    <div class="sec-head">{I('h2', 'mk.news')}{I('span', 'mk.newsSub', 'class="small dim"')}</div>
    <div id="mk-news" class="news-list"><p class="skel" style="height:80px"></p></div>
  </section>
  {I('p', 'mk.note', 'class="note"')}
  <dialog class="sheet wide" id="mk-dialog" aria-labelledby="mk-dialog-title">
    <div class="sheet-in">
      <div class="sheet-head"><h3 id="mk-dialog-title" data-i18n="mk.chartTitle">{T('mk.chartTitle')}</h3><button type="button" class="sheet-close" data-close data-i18n-attr="aria-label:c.close" aria-label="{T('c.close')}">×</button></div>
      <div class="row" style="margin:8px 0 10px" id="mk-iv">
        <button type="button" class="btn btn-sm btn-dark" data-iv="15m" data-i18n="mk.iv15">{T('mk.iv15')}</button>
        <button type="button" class="btn btn-sm btn-dark" data-iv="1h" data-i18n="mk.iv1h">{T('mk.iv1h')}</button>
        <button type="button" class="btn btn-sm btn-dark" data-iv="4h" data-i18n="mk.iv4h">{T('mk.iv4h')}</button>
        <button type="button" class="btn btn-sm btn-dark" data-iv="1d" data-i18n="mk.iv1d">{T('mk.iv1d')}</button>
        <span id="mk-dialog-src"></span>
      </div>
      <div id="mk-tools"></div>
      <div class="cv-wrap" id="mk-cv"><canvas id="mk-chart"></canvas></div>
      {I('p', 'mk.dlgHint', 'class="small dim hint-p" style="margin:8px 0 0"')}
      <div class="row dlg-foot" style="margin-top:12px"><a class="btn btn-sm" id="mk-to-chart" href="grafik.html" data-i18n="gr.open">{T('gr.open')}</a><a class="btn btn-sm btn-glass" id="mk-to-lab" href="lab.html" data-i18n="mk.dlgLab">{T('mk.dlgLab')}</a></div>
    </div>
  </dialog>
</main>
"""

# ------------------------------------------------------------------ Grafik
CARET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
WL_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h12M3 11h8M3 16h6"/><path d="M17.5 10.5l1.6 3.2 3.4.5-2.5 2.4.6 3.4-3.1-1.6-3.1 1.6.6-3.4-2.5-2.4 3.5-.5z"/></svg>'
GRAFIK = f"""<main id="ana" class="wrap term">
  {I('h1', 'gr.h1', 'class="sr"')}
  <div class="term-row">
  <div class="card chart-card term-card" id="gr-card">
    <div class="term-top">
    <div class="term-head">
      <button type="button" class="sym-btn" id="gr-sym-btn" aria-haspopup="dialog" data-i18n-attr="aria-label:gr.sym" aria-label="{T('gr.sym')}"><span class="sym-t"><b id="gr-sym">BTC/USDT</b><span id="gr-name" class="small dim"></span></span>{CARET}</button>
      <div class="term-px"><b id="gr-price" class="num">—</b><span id="gr-chg" class="small"></span></div>
      <span id="gr-state" class="term-state" role="status"></span>
      <button type="button" class="wl-btn" id="gr-wl-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="gr-wl" data-i18n-attr="aria-label:wl.title;title:wl.title" aria-label="{T('wl.title')}" title="{T('wl.title')}">{WL_ICON}<span class="wl-bl" data-i18n="wl.btn">{T('wl.btn')}</span></button>
    </div>
    <div class="term-bar">
      <div class="iv-row" id="gr-iv" role="group" data-i18n-attr="aria-label:gr.iv" aria-label="{T('gr.iv')}"></div>
      <select id="gr-type" class="type-sel" data-i18n-attr="aria-label:ch.type" aria-label="{T('ch.type')}"></select>
    </div>
    <div id="gr-tools"></div>
    </div>
    <div class="rp-bar" id="gr-rp" hidden></div>
    <div id="gr-err"></div>
    <div class="cv-wrap term-cv" id="gr-cv"><canvas id="gr-chart" data-i18n-attr="aria-label:gr.h1" aria-label="{T('gr.h1')}"></canvas></div>
    <p class="small dim term-foot" id="gr-status" role="status"></p>
  </div>
  <dialog class="sheet side-r wl" id="gr-wl" aria-labelledby="gr-wl-title">
    <div class="sheet-in">
      <div class="sheet-head"><h3 id="gr-wl-title" data-i18n="wl.title">{T('wl.title')}</h3><button type="button" class="sheet-close" data-i18n-attr="aria-label:c.close" aria-label="{T('c.close')}">×</button></div>
      <div class="wl-cur" id="gr-wl-cur"></div>
      <div class="wl-list" id="gr-wl-list" role="list"></div>
      <button type="button" class="btn btn-glass btn-sm wl-add" id="gr-wl-add"><span aria-hidden="true">+</span> <span data-i18n="wl.add">{T('wl.add')}</span></button>
      {I('p', 'wl.note', 'class="small dim wl-note"')}
    </div>
  </dialog>
  </div>
  <div class="term-notes">
    {I('p', 'gr.hint', 'class="small dim"')}
    {I('p', 'gr.panes', 'class="small dim"')}
    {I('p', 'gr.keys', 'class="small dim keys-p"')}
    {I('p', 'gr.mouse', 'class="small dim keys-p"')}
    {I('p', 'gr.note', 'class="small dim"')}
    {I('p', 'gr.soon', 'class="small gold-t" id="gr-soon"')}
    {I('p', 'own.feat', 'class="small gold-t" id="gr-own" hidden')}
  </div>
  <div class="card install-card" id="gr-install" hidden>
    {I('h3', 'gr.install', 'style="margin:0 0 4px"')}{I('p', 'gr.installD', 'class="small muted" style="margin:0 0 10px"')}
    <button type="button" class="btn btn-sm" id="gr-install-btn" hidden data-i18n="gr.install">{T('gr.install')}</button>
    {I('p', 'gr.installIos', 'class="small" id="gr-install-ios" hidden style="margin:0"')}
  </div>
  <dialog class="sheet" id="gr-sym-sheet" aria-labelledby="gr-sym-title">
    <div class="sheet-in">
      <div class="sheet-head"><h3 id="gr-sym-title" data-i18n="gr.symTitle">{T('gr.symTitle')}</h3><button type="button" class="sheet-close" data-i18n-attr="aria-label:c.close" aria-label="{T('c.close')}">×</button></div>
      <label class="sr" for="gr-q" data-i18n="gr.search">{T('gr.search')}</label>
      <input id="gr-q" type="search" autocomplete="off" autocapitalize="characters" spellcheck="false" data-i18n-attr="placeholder:gr.searchPh" placeholder="{T('gr.searchPh')}">
      {I('p', 'wl.pickTip', 'class="small dim sym-tip"')}
      <div class="sym-list" id="gr-sym-list"></div>
    </div>
  </dialog>
</main>
"""

# ------------------------------------------------------------------ Lab
LAB = f"""<main id="ana" class="wrap">
  {ph('lab.h1', 'lab.intro')}
  <section id="lab-setup" class="card card-gold" style="margin-top:8px">
    <div id="lab-resume" class="note note-gold hide" style="margin-bottom:14px"></div>
    <div class="setup-grid">
      <div class="field"><label for="lab-symbol" data-i18n="lab.asset">{T('lab.asset')}</label><select id="lab-symbol"></select></div>
      <div class="field"><label for="lab-preset" data-i18n="lab.style">{T('lab.style')}</label><select id="lab-preset"></select></div>
      <div class="field"><label for="lab-date" data-i18n="lab.day">{T('lab.day')}</label><input type="date" id="lab-date"></div>
    </div>
    <div class="row" style="margin:-2px 0 12px">
      <button type="button" class="btn btn-sm btn-dark" id="lab-random" data-i18n="lab.random">{T('lab.random')}</button>
      <button type="button" class="btn btn-sm btn-dark" id="lab-volatile" data-i18n="lab.volatile">{T('lab.volatile')}</button>
    </div>
    <div id="lab-vol" class="hide"></div>
    <fieldset>
      {I('legend', 'lab.rules')}
      <div class="seg" id="lab-rules">
        <label><input type="radio" name="lab-rules" id="rules-kolay" value="kolay">{I('span', 'rules.kolay')}</label>
        <label><input type="radio" name="lab-rules" id="rules-orta" value="orta" checked>{I('span', 'rules.orta')}</label>
        <label><input type="radio" name="lab-rules" id="rules-zor" value="zor">{I('span', 'rules.zor')}</label>
      </div>
      <div class="hint" id="lab-rules-desc"></div>
    </fieldset>
    <details><summary data-i18n="lab.conds">{T('lab.conds')}</summary><ul class="small muted" id="lab-conds" style="margin-top:0"></ul></details>
    <div class="row" style="margin-top:8px"><button type="button" class="btn" id="lab-start" data-i18n="lab.start">{T('lab.start')}</button><span id="lab-start-msg" class="small muted" role="status"></span></div>
  </section>

  <section id="lab-session" class="hide">
    <div class="lab-top">
      <div class="card">{I('div', 'lab.stAsset', 'class="label"')}<b id="st-asset">—</b><div class="small dim" id="st-preset"></div></div>
      <div class="card">{I('div', 'lab.stCandles', 'class="label"')}<b id="st-progress">—</b><div class="bar-track" style="margin-top:8px"><div class="bar-fill" id="st-bar" style="width:0%"></div></div></div>
      <div class="card">{I('div', 'lab.stEquity', 'class="label"')}<b id="st-equity">—</b><div class="small" id="st-net"></div></div>
      <div class="card"><div class="label"><span data-i18n="lab.stRules">{T('lab.stRules')}</span> · <span id="st-set"></span></div><b id="st-rules">—</b><div class="small dim" id="st-rules-sub"></div></div>
    </div>
    <div class="card chart-card" id="lab-card">
      <div class="fs-bar" id="fs-bar">
        <div class="fs-info"><b id="fs-asset"></b><span id="fs-eq"></span><span id="fs-pos"></span></div>
        <button type="button" class="btn btn-sm btn-down hide" id="fs-close" data-i18n="lab.closePos">{T('lab.closePos')}</button>
        <button type="button" class="btn btn-sm btn-glass" id="fs-trade" data-i18n="lab.trTitle">{T('lab.trTitle')}</button>
      </div>
      <div id="lab-tools"></div>
      <div class="cv-wrap" id="lab-cv"><canvas id="lab-chart" aria-label="Challenge Lab"></canvas></div>
      <div class="ctrl">
        <button type="button" class="btn" id="btn-step" data-i18n="lab.step">{T('lab.step')}</button>
        <button type="button" class="btn btn-dark" id="btn-step5" data-i18n="lab.step5">{T('lab.step5')}</button>
        <button type="button" class="btn btn-dark btn-sm" id="btn-zin" data-i18n-attr="aria-label:lab.zin" aria-label="{T('lab.zin')}">+</button>
        <button type="button" class="btn btn-dark btn-sm" id="btn-zout" data-i18n-attr="aria-label:lab.zout" aria-label="{T('lab.zout')}">−</button>
        <button type="button" class="btn btn-dark btn-sm" id="btn-latest" data-i18n="lab.latest">{T('lab.latest')}</button>
        <span class="grow"></span>
        <button type="button" class="btn btn-glass" id="btn-finish" data-i18n="lab.finish">{T('lab.finish')}</button>
      </div>
      {I('p', 'lab.chartHint', 'class="small dim hint-p" style="margin:8px 4px 0"')}
    </div>
    <div class="lab-cols">
      <div class="card" id="trade-card">
        {I('h3', 'lab.trTitle')}
        <div class="seg long-short" style="margin-bottom:12px">
          <label><input type="radio" name="side" id="side-long" value="long" checked>{I('span', 'lab.long')}</label>
          <label><input type="radio" name="side" id="side-short" value="short">{I('span', 'lab.short')}</label>
        </div>
        <div class="grid g2" style="gap:0 12px">
          <div class="field"><label for="t-sl"><button type="button" class="qb" data-x="stop-loss" data-i18n="lab.sl">{T('lab.sl')}</button></label><input id="t-sl" inputmode="decimal" autocomplete="off" data-i18n-attr="placeholder:lab.pricePh" placeholder="{T('lab.pricePh')}"><div class="quick" id="q-sl"><button type="button" data-slp="0.005">0,5%</button><button type="button" data-slp="0.01">1%</button><button type="button" data-slp="0.02">2%</button><button type="button" data-slp="0" data-i18n="lab.none">{T('lab.none')}</button></div></div>
          <div class="field"><label for="t-tp"><button type="button" class="qb" data-x="take-profit" data-i18n="lab.tp">{T('lab.tp')}</button></label><input id="t-tp" inputmode="decimal" autocomplete="off" data-i18n-attr="placeholder:lab.pricePh" placeholder="{T('lab.pricePh')}"><div class="quick" id="q-tp"><button type="button" data-tpr="1">1R</button><button type="button" data-tpr="2">2R</button><button type="button" data-tpr="3">3R</button><button type="button" data-tpr="0" data-i18n="lab.none">{T('lab.none')}</button></div></div>
          <div class="field"><label for="t-risk"><button type="button" class="qb" data-x="pozisyon-buyuklugu" data-i18n="lab.risk">{T('lab.risk')}</button></label><input id="t-risk" inputmode="decimal" value="1" autocomplete="off"></div>
          <div class="field"><label for="t-size" data-i18n="lab.size">{T('lab.size')}</label><input id="t-size" inputmode="decimal" value="2000" autocomplete="off"><div class="quick"><button type="button" id="btn-calc" data-i18n="lab.calc">{T('lab.calc')}</button></div></div>
        </div>
        <div class="field"><label for="t-note" data-i18n="lab.note">{T('lab.note')}</label><textarea id="t-note" maxlength="300" data-i18n-attr="placeholder:lab.notePh" placeholder="{T('lab.notePh')}"></textarea></div>
        <div class="note note-gold" id="t-preview" aria-live="polite"></div>
        <div class="row" style="margin-top:12px"><button type="button" class="btn btn-up" id="btn-open" data-i18n="lab.openLong">{T('lab.openLong')}</button><span id="t-msg" class="small" role="status"></span></div>
      </div>
      <div class="card hide" id="pos-card">
        <div class="spread"><h3 style="margin:0" id="pos-title"></h3><span id="pos-chip"></span></div>
        <div class="pnl" id="pos-pnl">—</div><div class="small muted" id="pos-r"></div>
        <dl class="dl2" id="pos-info"></dl>
        <div class="grid g2" style="gap:0 12px">
          <div class="field"><label for="p-sl" data-i18n="lab.sl">{T('lab.sl')}</label><input id="p-sl" inputmode="decimal" autocomplete="off"></div>
          <div class="field"><label for="p-tp" data-i18n="lab.tp">{T('lab.tp')}</label><input id="p-tp" inputmode="decimal" autocomplete="off"></div>
        </div>
        <div class="row"><button type="button" class="btn btn-dark" id="btn-levels" data-i18n="lab.updLevels">{T('lab.updLevels')}</button><button type="button" class="btn btn-down" id="btn-close" data-i18n="lab.closePos">{T('lab.closePos')}</button></div>
        <p id="p-msg" class="small" role="status" style="margin:8px 0 0"></p>
      </div>
      <div class="card">
        <div class="spread">{I('h3', 'lab.log', 'style="margin:0"')}<span class="small dim" id="tr-count"></span></div>
        <div id="lab-trades" style="margin-top:8px"></div>
      </div>
    </div>
  </section>
  <section id="lab-report" class="hide" style="margin-top:18px"></section>
  <section id="lab-history" style="margin-top:22px"></section>
  {I('p', 'lab.disclaimer', 'class="note" style="margin-top:18px"')}
</main>
"""

# ------------------------------------------------------------------ Öğren
OGREN = f"""<main id="ana" class="wrap">
  {ph('learn.h1', 'learn.intro')}
  <div style="display:grid;gap:12px;margin:16px 0 18px">
    <div><label for="g-search" data-i18n="learn.search">{T('learn.search')}</label><input id="g-search" type="search" autocomplete="off" data-i18n-attr="placeholder:learn.searchPh" placeholder="{T('learn.searchPh')}"></div>
    <div class="cat-row" id="g-cats" data-i18n-attr="aria-label:learn.cats" aria-label="{T('learn.cats')}"></div>
  </div>
  <p class="note note-gold hide" id="g-fallback"></p>
  <p class="small dim" id="g-count" role="status"></p>
  <div class="terms" id="g-list"></div>
  <section class="sec-tight">
    <div class="card card-gold">{I('h3', 'learn.ctaT')}{I('p', 'learn.ctaD', 'class="muted"')}<a class="btn" href="lab.html" data-i18n="learn.ctaB">{T('learn.ctaB')}</a></div>
  </section>
</main>
"""

# ------------------------------------------------------------------ Hakkında
def li(keys):
    return "".join(I("li", k) for k in keys)


ROAD = [("V0", "ab.v0", "ab.ready", "chip-up"), ("V1", "ab.v1", "ab.ready", "chip-up"), ("V1.1", "ab.v11", "ab.partial", "chip-warn"),
        ("V1.2", "ab.v12", "ab.ready", "chip-up"), ("V2", "ab.v2", "ab.ready", "chip-up"), ("V3", "ab.v3", *(("ab.ready", "chip-up") if LAB_OPEN else ("c.soon", "chip-gold"))),
        ("V4", "ab.v4", *(("ab.ready", "chip-up") if LAB_OPEN else ("c.soon", "chip-gold"))), ("i18n", "ab.vL", "ab.ready", "chip-up"), ("V4.1", "ab.vC", "ab.ready", "chip-up"), ("V4.2", "ab.vG", "ab.ready", "chip-up"), ("V5", "ab.v5", "ab.next", ""), ("V6", "ab.vP", "ab.next", "")]
EVAL_TOC = (f'<a class="chip" href="#degerlendirme" data-i18n="ab.tEval">{T("ab.tEval")}</a>') if EVAL_ON else ""   # değerlendirme kapalıyken hiç yazılmaz
EVAL_SEC = f"""  <section id="degerlendirme">{I('h2', 'ab.tEval')}<ul class="muted">{li(['ab.e1', 'ab.e2', 'ab.e3'])}</ul><div class="note">{I('p', 'ev.nRetake')}{I('p', 'ev.nNoFirm')}{I('p', 'ev.nNoAdvice')}{I('p', 'ev.nLocal', 'style="margin:0"')}</div></section>
""" if EVAL_ON else ""
HAKKINDA = f"""<main id="ana" class="wrap ab">
  {ph('ab.h1', 'ab.intro')}
  <nav class="toc"><a class="chip" href="#kaynaklar" data-i18n="ab.tSrc">{T('ab.tSrc')}</a><a class="chip" href="#yontem" data-i18n="ab.tMethod">{T('ab.tMethod')}</a><a class="chip" href="#simulasyon" data-i18n="ab.tSim">{T('ab.tSim')}</a><a class="chip" href="#kurallar" data-i18n="ab.tRules">{T('ab.tRules')}</a>{EVAL_TOC}<a class="chip" href="#risk" data-i18n="ab.tRisk">{T('ab.tRisk')}</a><a class="chip" href="#gizlilik" data-i18n="ab.tPriv">{T('ab.tPriv')}</a><a class="chip" href="#yol" data-i18n="ab.tRoad">{T('ab.tRoad')}</a></nav>
  <section id="kaynaklar">{I('h2', 'ab.tSrc')}
    <div class="grid g2">
      <div class="card">{I('h3', 'ab.s1t')}{I('p', 'ab.s1d', 'class="muted small" style="margin:0"')}</div>
      <div class="card">{I('h3', 'ab.s2t')}<p class="muted small" style="margin:0"><span data-i18n="ab.s2d">{T('ab.s2d')}</span> <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener">alternative.me</a></p></div>
      <div class="card">{I('h3', 'ab.s3t')}{I('p', 'ab.s3d', 'class="muted small" style="margin:0"')}</div>
      <div class="card">{I('h3', 'ab.s4t')}{I('p', 'ab.s4d', 'class="muted small" style="margin:0"')}</div>
    </div>
  </section>
  <section id="yontem">{I('h2', 'ab.tMethod')}<ul class="muted">{li(['ab.m1', 'ab.m2', 'ab.m3', 'ab.m4', 'ab.m5', 'ab.m6'])}</ul></section>
  <section id="simulasyon">{I('h2', 'ab.tSim')}{I('p', 'ab.simD', 'class="muted"')}<ul class="muted" id="ab-conds"></ul></section>
  <section id="kurallar">{I('h2', 'ab.tRules')}{I('p', 'ab.rulesD', 'class="muted"')}<div class="grid g3" id="ab-rules"></div></section>
{EVAL_SEC}  <section id="risk">{I('h2', 'ab.tRisk')}<div class="note">{I('p', 'ab.r1')}{I('p', 'ab.r2')}{I('p', 'ab.r3')}{I('p', 'ab.r4', 'style="margin:0"')}</div></section>
  <section id="gizlilik">{I('h2', 'ab.tPriv')}<ul class="muted">{li(['ab.p1', 'ab.p2', 'ab.p3', 'ab.p4', 'ab.p5', 'ab.p6'])}<li id="priv-owner" data-i18n="ab.p7">{T('ab.p7')}</li></ul>
    <p class="priv-act"><button type="button" class="btn btn-sm btn-glass" id="priv-clear" data-i18n="priv.clear">{T('priv.clear')}</button></p></section>
  <section id="yol">{I('h2', 'ab.tRoad')}<div class="road">{''.join(f'<div><b>{v}</b>{I("span", d)}<span class="chip {c}" data-i18n="{s}">{T(s)}</span></div>' for v, d, s, c in ROAD)}</div></section>
</main>
"""

page("index.html", "", "home.title", "home.desc",
     "Altın Düşünce ana sayfası: kripto, altın ve gümüş piyasalarını sade dille anlatan, siyah ve parlak altın renkli bir trading eğitim sitesi. Hareketli altın dalgalı kapakta AD kalkan logosu, canlı Bitcoin grafiği, piyasa kartları, Challenge Lab tanıtımı ve kanal bölümü vardır; 15 dil desteklenir.",
     INDEX, ["indicators", "chart", "home"])
SAATLER = f"""<main id="ana" class="wrap hx">
  <div class="spread">{ph('hx.h1', 'hx.sub')}
    <div class="seg" id="hx-tz" role="radiogroup" data-i18n-attr="aria-label:hx.tzAria" aria-label="{T('hx.tzAria')}">
      <label><input type="radio" name="hx-tz" value="local" checked>{I('span', 'hx.local')}</label>
      <label><input type="radio" name="hx-tz" value="utc"><span>UTC</span></label>
    </div>
  </div>
  <section class="hx-top">
    <div class="card card-gold hx-now" id="hx-now">
      <div class="hx-clock"><b id="hx-time" class="num" aria-hidden="true">--:--:--</b><div><div id="hx-date" class="hx-date"></div><div id="hx-tzn" class="small dim"></div></div></div>
      {I('h3', 'hx.open', 'class="hx-h"')}
      <div class="hx-chips" id="hx-open" aria-live="polite"></div>
      <p class="hx-msg" id="hx-msg"></p>
      <ul class="hx-next" id="hx-next"></ul>
    </div>
    <div class="card hx-act" id="hx-act">
      {I('h3', 'hx.actT')}
      <div id="hx-act-body"><p class="skel" style="height:120px"></p></div>
    </div>
  </section>
  <section class="card hx-sess">
    <div class="sec-head">{I('h2', 'hx.sessT')}<span class="small dim" id="hx-day"></span></div>
    <div class="hx-tl" id="hx-tl" role="img" dir="ltr"></div>
    <div class="hx-tw"><table class="hx-tbl" id="hx-tbl"><thead><tr>{I('th', 'hx.colSess', 'scope="col"')}{I('th', 'hx.colHours', 'scope="col"')}{I('th', 'hx.colState', 'scope="col"')}</tr></thead><tbody></tbody></table></div>
    {I('p', 'hx.sessNote', 'class="small dim" style="margin:12px 0 0"')}
  </section>
  <section class="card hx-vol">
    <div class="sec-head">{I('h2', 'hx.volT')}<span id="hx-src"></span></div>
    <p class="small muted" id="hx-volsub" style="margin-top:0"></p>
    <div class="hx-ctl">
      <div class="seg hx-syms" id="hx-syms" role="radiogroup" data-i18n-attr="aria-label:hx.symAria" aria-label="{T('hx.symAria')}"></div>
      <div class="seg" id="hx-metric" role="radiogroup" data-i18n-attr="aria-label:hx.mAria" aria-label="{T('hx.mAria')}">
        <label><input type="radio" name="hx-m" value="vol" checked>{I('span', 'hx.mVol')}</label>
        <label><input type="radio" name="hx-m" value="mov">{I('span', 'hx.mMov')}</label>
      </div>
    </div>
    <div id="hx-bars-w"><p class="skel" style="height:220px"></p></div>
    <p class="hx-sum" id="hx-sum"></p>
    {I('h3', 'hx.heatT', 'class="hx-h3"')}
    {I('p', 'hx.heatSub', 'class="small dim" style="margin-top:0"')}
    <div id="hx-heat-w"></div>
    <p class="small dim" id="hx-srcnote" style="margin:14px 0 0"></p>
  </section>
  <section class="grid g3 hx-cards">
    <div class="card">{I('h3', 'hx.cardSessT')}{I('p', 'hx.cardSessD', 'class="muted" style="margin:0"')}</div>
    <div class="card">{I('h3', 'hx.cardCryptoT')}{I('p', 'hx.cardCryptoD', 'class="muted" style="margin:0"')}</div>
    <div class="card">{I('h3', 'hx.cardGoldT')}{I('p', 'hx.cardGoldD', 'class="muted" style="margin:0"')}</div>
  </section>
  {I('p', 'hx.note', 'class="note"')}
</main>
"""

page("piyasa.html", "piyasa", "mk.title", "mk.desc",
     "Canlı kripto piyasa ekranı: fiyat, 24 saatlik değişim, hacim, oynaklık, normale göre aktivite ve alıcı payı, her birinin yanında sade açıklama. Korku ve açgözlülük göstergesi, sıralama çubukları, altın göstergesi ve haber akışı vardır. Kripto takip paneli, market dashboard.",
     PIYASA, ["indicators", "chart", "chart-ui", "glossary", "sessions", "market"])
page("saatler.html", "saatler", "hx.title", "hx.desc",
     "Piyasa saatleri sayfası: Sidney, Tokyo, Londra ve New York seanslarının kullanıcının kendi saatine çevrilmiş açılış ve kapanışları, şu an açık olanlar, sıradaki açılış için geri sayım, renkli zaman çizelgesi ve kesişimler. Binance verisiyle kriptoda günün en yoğun ve en hareketli saatleri, gün ve saate göre ısı haritası, son saatin normale göre yoğunluğu. Forex market hours, en iyi işlem saatleri.",
     SAATLER, ["sessions", "hours"])
page("grafik.html", "grafik", "gr.title", "gr.desc",
     "Altın Düşünce grafik sayfası: canlı kripto ve altın göstergesi grafiği. Sembol arama, 1 dakikadan 1 haftaya zaman dilimleri, mum, Heikin Ashi, çubuk, çizgi ve alan grafik türleri; EMA, SMA, Bollinger, VWAP, RSI, MACD göstergeleri; yatay çizgi, trend çizgisi, ışın, dikdörtgen ve Fibonacci çizimleri; yakınlaştırma, tam ekran ve ekran görüntüsü. Uygulama olarak yüklenebilir. Online chart, canlı grafik.",
     GRAFIK, ["indicators", "chart", "chart-ui", "glossary", "sessions", "alerts", "paper", "terminal"])
page("lab.html", "lab", "lab.title", "lab.desc",
     "Trader Challenge Lab: seçilen geçmiş bir günde gelecek mumlar gizliyken mum mum ilerleyip long veya short işlem açma pratiği. Stop-loss, take-profit, pozisyon büyüklüğü ve gerekçe girilir; sonunda rapor ve prop-firm tarzı kural uyumu gösterilir. Bar replay, backtest simülatörü.",
     LAB, ["indicators", "chart", "chart-ui", "glossary", "sessions", "sim", "rules", "evaluate", "pay", "lab"])
page("ogren.html", "ogren", "learn.title", "learn.desc",
     "Öğrenme merkezi: hacim, volatilite, spread, likidite, drawdown, win rate, risk/ödül gibi trading terimlerinin sade açıklamalı sözlüğü. Arama kutusu ve kategori düğmeleri vardır; her göstergenin neyi ölçtüğü ve neyi ölçmediği anlatılır. Trading sözlüğü.",
     OGREN, ["glossary", "learn"])
page("hakkinda.html", "hakkinda", "ab.title", "ab.desc",
     "Altın Düşünce hakkında ve yöntem sayfası: veri kaynakları, metriklerin hesaplanışı, Challenge Lab simülasyon koşulları, kural kategorileri, risk uyarısı, gizlilik ve yol haritası.",
     HAKKINDA, ["sim", "rules", "about"])

# 404: her adreste açılabildiği için kendi içinde tam (çok dilli kısa metin)
NF = {
  'tr': ['Sayfa bulunamadı', 'Aradığın sayfa taşınmış ya da hiç var olmamış olabilir.', 'Ana sayfaya dön', 'Piyasaya bak'],
  'az': ['Səhifə tapılmadı', 'Axtardığınız səhifə köçürülmüş və ya heç mövcud olmamış ola bilər.', 'Ana səhifəyə qayıt', 'Bazara bax'],
  'en': ['Page not found', 'The page you are looking for may have moved or never existed.', 'Back to home', 'View the market'],
  'ru': ['Страница не найдена', 'Возможно, страница была перемещена или никогда не существовала.', 'На главную', 'Открыть рынок'],
  'de': ['Seite nicht gefunden', 'Die gesuchte Seite wurde verschoben oder existiert nicht.', 'Zur Startseite', 'Zum Markt'],
  'fr': ['Page introuvable', "La page que vous cherchez a peut-être été déplacée ou n'existe pas.", "Retour à l'accueil", 'Voir le marché'],
  'es': ['Página no encontrada', 'La página que buscas puede haberse movido o no existir.', 'Volver al inicio', 'Ver el mercado'],
  'pt': ['Página não encontrada', 'A página que você procura pode ter sido movida ou não existir.', 'Voltar ao início', 'Ver o mercado'],
  'ar': ['الصفحة غير موجودة', 'ربما نُقلت الصفحة التي تبحث عنها أو لم تكن موجودة أصلًا.', 'العودة إلى الرئيسية', 'عرض السوق'],
  'hi': ['पेज नहीं मिला', 'आप जो पेज खोज रहे हैं, वह हटाया गया है या कभी था ही नहीं।', 'होम पर लौटें', 'बाज़ार देखें'],
  'zh': ['找不到页面', '您要找的页面可能已被移动或不存在。', '返回首页', '查看市场'],
  'ja': ['ページが見つかりません', 'お探しのページは移動したか、存在しない可能性があります。', 'ホームに戻る', 'マーケットを見る'],
  'ko': ['페이지를 찾을 수 없습니다', '찾으시는 페이지가 이동되었거나 존재하지 않습니다.', '홈으로 돌아가기', '시장 보기'],
  'vi': ['Không tìm thấy trang', 'Trang bạn tìm có thể đã bị chuyển hoặc không tồn tại.', 'Về trang chủ', 'Xem thị trường'],
  'id': ['Halaman tidak ditemukan', 'Halaman yang Anda cari mungkin telah dipindahkan atau tidak ada.', 'Kembali ke beranda', 'Lihat pasar'],
}
(ROOT / "404.html").write_text(("""<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>404 · Altın Düşünce</title>
<meta name="claude:search" content="Altın Düşünce sitesinin bulunamayan sayfa ekranı; ana sayfaya ve piyasa ekranına dönüş bağlantıları vardır.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(900px 500px at 50% -10%,rgba(255,196,92,.16),transparent 60%),#0a0e16;color:#f1f4fa;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;text-align:center;padding:24px}
h1{font-size:clamp(28px,6vw,44px);margin:0 0 10px}
p{color:#c7d0e0;margin:0 0 22px}
a{display:inline-flex;align-items:center;min-height:46px;padding:10px 20px;margin:4px;border-radius:999px;font-weight:700;text-decoration:none}
.a1{background:linear-gradient(100deg,#b27b25,#eebf57 22%,#fff0c2 48%,#f1c25a 72%,#b27b25);color:#1d1405}
.a2{border:1px solid rgba(246,206,120,.3);color:#ffe39b}
</style>
</head>
<body>
<main><h1 id="h">Sayfa bulunamadı</h1><p id="p">Aradığın sayfa taşınmış ya da hiç var olmamış olabilir.</p><a class="a1" id="home" href="__SITE__">Ana sayfaya dön</a><a class="a2" id="mk" href="__SITE__piyasa.html">Piyasaya bak</a></main>
<script>
{const N=""" + json.dumps(NF, ensure_ascii=False) + """;let l='tr';try{l=localStorage.getItem('ad.lang')||l}catch(e){}if(!N[l]){const c=(navigator.language||'tr').slice(0,2).toLowerCase();l=N[c]?c:'tr'}const s=N[l];document.documentElement.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr';['h','p','home','mk'].forEach((id,i)=>document.getElementById(id).textContent=s[i]);const seg=location.pathname.split('/').filter(Boolean)[0];const base=/github\\.io$/.test(location.hostname)&&seg?'/'+seg+'/':'/';document.getElementById('home').href=base;document.getElementById('mk').href=base+'piyasa.html';}
</script>
</body>
</html>
""").replace("__SITE__", SITE_URL), encoding="utf-8")   # 404 her derinlikte açılır: bağlantılar tam adresle
SW = """/* Altın Düşünce — servis çalışanı: sayfa kabuğu çevrimdışı da açılsın.
   Piyasa verisi (Binance, alternative.me) hiçbir zaman önbelleğe alınmaz; sayfalar önce ağdan istenir. */
const V = 'ad-""" + V + """';
const SHELL = ['./', 'index.html', 'grafik.html', 'piyasa.html', 'saatler.html', 'lab.html', 'ogren.html', 'hakkinda.html', 'manifest.webmanifest',
  'assets/css/site.css?v=""" + V + """', 'assets/js/config.js?v=""" + V + """', 'assets/js/i18n.js?v=""" + V + """', 'assets/js/core.js?v=""" + V + """',
  'assets/js/indicators.js?v=""" + V + """', 'assets/js/chart.js?v=""" + V + """', 'assets/js/chart-ui.js?v=""" + V + """', 'assets/js/glossary.js?v=""" + V + """', 'assets/js/alerts.js?v=""" + V + """', 'assets/js/paper.js?v=""" + V + """', 'assets/js/terminal.js?v=""" + V + """',
  'assets/js/sessions.js?v=""" + V + """', 'assets/js/hours.js?v=""" + V + """',
  'assets/img/logo-shield.png', 'assets/img/wordmark-main.png', 'assets/img/favicon-64.png', 'assets/fonts/montserrat-latin.woff'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ad-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;                       // dış adresler (veri) doğrudan ağdan
  if (u.pathname.endsWith('/data/news.json')) return;              // haberler her zaman güncel
  const page = r.mode === 'navigate' || u.pathname.endsWith('.html') || u.pathname.endsWith('/');
  if (page) {
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
      .catch(() => caches.match(r).then(m => m || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })));
});
"""
(ROOT / "sw.js").write_text(SW, encoding="utf-8")

print("sayfalar yazıldı:", ", ".join(p.name for p in sorted(ROOT.glob("*.html"))))
