#!/usr/bin/env python3
"""Önizleme (Claude artifact) kopyası: canlı veri engelliyse otomatik demo, form alanlarını yeniden yükleme sonrası geri koyma."""
import shutil, pathlib, re, sys
SRC = pathlib.Path(sys.argv[1]); DST = pathlib.Path(sys.argv[2])
if DST.exists(): shutil.rmtree(DST)
shutil.copytree(SRC, DST, ignore=shutil.ignore_patterns('.git', '.github', 'tests', 'scripts', 'tools', 'README.md', '.gitignore', '.nojekyll', 'robots.txt', 'sitemap.xml', 'news-sources.json', 'manifest.webmanifest', '404.html', 'worker'))
cfg = DST / 'assets/js/config.js'
t = cfg.read_text(); t2 = t.replace('demoAuto: false', 'demoAuto: true, demoOnly: true'); assert t2 != t; cfg.write_text(t2)
HOT = """<script type="module">const h=self.claude?.hot,$=i=>document.getElementById(i),v=e=>/checkbox|radio/.test(e.type)?e.checked:e.value,was={},t={},L=new Promise(r=>addEventListener('DOMContentLoaded',r)).then(()=>document.querySelectorAll('input,textarea,select').forEach(e=>{if(/^[cr]|-o/.test(e.type)||!/[^a-z](file|select-m.*|pass(wd|words?|code|phrase|port)?|pwd|[a-z]*(secret|token)|(api|private)[\\W_]*keys?|cc(n.*)?|(credit|debit)?card(n.*)?|cv[vc]|security[\\W_]*(code|num.*)|ssn|iban|pin(code)?|t?otp|(account|routing)[\\W_]*n(um(ber)?|o)|one-time)[^a-z]/i.test(['',e.type,e.id,e.name,e.autocomplete,e.ariaLabel,e.placeholder,e.labels?.[0]?.textContent,''].join().replace(/[A-Z]+/g,c=>' '+c)))was[e.id]=v(e)}));let n=0;for(const x of['keydown','pointerdown'])addEventListener(x,e=>e.isTrusted&&(n=0),true);addEventListener('input',e=>{t[e.target.id]=1;h?.snapshot(()=>({_:Object.keys(t).filter(i=>i in was&&$(i)).map(i=>[i,was[i],v($(i))]),n:n+1}))},true);h?.ready(async d=>{await L;if((n=d.n|0)<9)d._?.forEach(([i,a,b])=>{const e=$(i),c=e&&v(e);if(e&&was[i]===a&&c!==b)if(b===!!b)e.click();else if(e.value=b,e.value!==b)e.value=c;else for(const x of['input','change'])e.dispatchEvent(new Event(x,{bubbles:true}))})})</script>
"""
for f in DST.glob('*.html'):
    s0 = f.read_text(); f.write_text(s0.replace('<link rel="manifest" href="manifest.webmanifest">\n', ''))
for name in ['piyasa.html', 'ogren.html']:
    f = DST / name; s = f.read_text(); assert '</body>' in s
    f.write_text(s.replace('</body>', HOT + '</body>', 1))
files = sorted(str(p.relative_to(DST)) for p in DST.rglob('*') if p.is_file())
print(len(files), 'dosya:', ', '.join(files))
