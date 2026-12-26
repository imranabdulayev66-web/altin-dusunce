#!/usr/bin/env python3
"""Dil dosyalarını derler: tools/i18n/<dil>-*.json → assets/i18n/<dil>.js
Her dil için eksik anahtarları ve {yer tutucu} uyumsuzluklarını raporlar.
Kullanım: python3 tools/i18n/build.py   (isteğe bağlı: site klasörü)"""
import json, re, sys, pathlib
HERE = pathlib.Path(__file__).parent
SITE = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2]   # depo kökü
LANGS = ['tr', 'az', 'en', 'ru', 'de', 'fr', 'es', 'pt', 'ar', 'hi', 'zh', 'ja', 'ko', 'vi', 'id']
CORE = {'tr', 'az', 'en', 'ru'}          # sözlük (g.*) bu dillerde tam olmalı
PH = re.compile(r'\{(\w+)\}')
def load(lang):
    d = {}
    for f in sorted(HERE.glob(f'{lang}-*.json')):
        part = json.loads(f.read_text(encoding='utf-8'))
        dup = set(d) & set(part)
        if dup: print(f'  ! {f.name}: tekrar eden anahtar {sorted(dup)[:5]}')
        d.update(part)
    return d
base = load('tr')
out_dir = SITE / 'assets' / 'i18n'; out_dir.mkdir(parents=True, exist_ok=True)
ok = True
for lang in LANGS:
    d = load(lang)
    if not d:
        print(f'{lang}: dosya yok'); continue
    need = [k for k in base if (lang in CORE or not k.startswith(('g.', 'cat.', 'ixn.')))]
    missing = [k for k in need if k not in d]
    PL = ('zero', 'one', 'two', 'few', 'many', 'other')
    def is_plural(k):                      # "anahtar#one" gibi çoğul biçimi: kökü tr'de olmalı
        b, _, cat = k.partition('#'); return cat in PL and b in base
    extra = [k for k in d if k not in base and not is_plural(k)]
    bad_ph = [k for k in d if k in base and set(PH.findall(d[k])) != set(PH.findall(base[k]))]
    # çoğul biçimi kökün yer tutucularından fazlasını kullanamaz ({n} olmadan da yazılabilir)
    bad_ph += [k for k in d if is_plural(k) and not set(PH.findall(d[k])) <= set(PH.findall(base[k.partition('#')[0]]))]
    empty = [k for k, v in d.items() if not str(v).strip()]
    status = 'tam' if not (missing or bad_ph or empty) else 'EKSİK'
    if lang == 'en' and any(k not in d for k in base): status = 'EKSİK (İngilizce yedek dil tam olmalı)'
    print(f'{lang}: {len(d)} anahtar · {status}' + (f' · eksik {len(missing)}: {missing[:6]}' if missing else '') +
          (f' · fazla {extra[:4]}' if extra else '') + (f' · yer tutucu hatası {bad_ph[:4]}' if bad_ph else '') + (f' · boş {empty[:4]}' if empty else ''))
    if missing or bad_ph or empty: ok = False
    (out_dir / f'{lang}.js').write_text('/* Altın Düşünce — ' + lang + ' dil dosyası (tools/i18n ile üretilir) */\nAD.i18nAdd(' + json.dumps(lang) + ', ' +
                                        json.dumps(d, ensure_ascii=False, indent=0, sort_keys=True) + ');\n', encoding='utf-8')
print('SONUÇ:', 'hepsi tamam' if ok else 'eksikler var')
