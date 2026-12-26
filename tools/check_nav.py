#!/usr/bin/env python3
"""Üst menü her dilde ve orta genişlikteki ekranlarda (tablet / küçük dizüstü) tek satıra sığıyor mu?
Menü düğmesine geçiş 860 pikselde; 861 pikselden yukarısında bütün menü öğeleri görünür olmalı.
Kullanım: python3 tools/check_nav.py [diller, ör. tr,fr,ru]"""
import sys, json, threading, functools, pathlib
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
sys.path.insert(0, str(HERE)); import mock_api
LANGS = (sys.argv[1] if len(sys.argv) > 1 else 'tr,az,en,ru,de,fr,es,pt,ar,hi,zh,ja,ko,vi,id').split(',')
WIDTHS = [861, 900, 960, 1024, 1061, 1100, 1280]
PORT = 8796
class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Q, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
problems = []
JS = """() => { const nav = document.querySelector('.nav'), bar = nav.parentElement, br = bar.getBoundingClientRect();
  const links = [...nav.querySelectorAll('a')];
  return { rows: new Set(links.map(a => Math.round(a.getBoundingClientRect().top))).size,
           wrapped: links.filter(a => a.getBoundingClientRect().height > 48).map(a => a.textContent.trim()),
           out: [...bar.children].some(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > br.right + 1 || r.left < br.left - 1); }) || bar.scrollWidth > bar.clientWidth + 1,
           page: document.documentElement.scrollWidth - innerWidth }; }"""
with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for lang in LANGS:
        c = br.new_context(viewport={"width": 1280, "height": 700})
        c.add_init_script(f"try{{localStorage.setItem('ad.lang', {json.dumps(lang)})}}catch(e){{}}")
        c.route("**/*binance*/**", mock_api.handle); c.route("**/api.alternative.me/**", mock_api.handle)
        p = c.new_page(); p.goto(f"http://127.0.0.1:{PORT}/hakkinda.html"); p.wait_for_timeout(700)
        for w in WIDTHS:
            p.set_viewport_size({"width": w, "height": 700}); p.wait_for_timeout(80)
            r = p.evaluate(JS)
            if r['rows'] != 1: problems.append(f"[{lang}] {w}px: menü {r['rows']} satıra bölündü")
            if r['wrapped']: problems.append(f"[{lang}] {w}px: iki satıra kırılan menü yazısı: {r['wrapped']}")
            if r['out']: problems.append(f"[{lang}] {w}px: üst çubuk taşıyor")
            if r['page'] > 1: problems.append(f"[{lang}] {w}px: sayfa yatay taşıyor ({r['page']}px)")
        c.close()
    br.close()
srv.shutdown()
print("SORUNLAR:" if problems else f"Sorun yok ({len(LANGS)} dil × {len(WIDTHS)} genişlik).")
for x in problems: print(" ", x)
