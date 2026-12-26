/* Dil dosyaları testi: her dil eksiksiz mi, {yer tutucular} Türkçe kaynakla aynı mı,
   sayfalarda ve kodda kullanılan her anahtar sözlükte var mı? */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const LANGS = ['tr', 'az', 'en', 'ru', 'de', 'fr', 'es', 'pt', 'ar', 'hi', 'zh', 'ja', 'ko', 'vi', 'id'];
const CORE = ['tr', 'az', 'en', 'ru'];               // terim sözlüğü (g.*) bu dillerde tam olmalı
const PLURAL = ['zero', 'one', 'two', 'few', 'many', 'other'];

function load(code) {
  const src = fs.readFileSync(path.join(ROOT, 'assets', 'i18n', code + '.js'), 'utf8');
  let out = null;
  const AD = { i18nAdd: (c, obj) => { assert.strictEqual(c, code); out = obj; } };
  new Function('AD', src)(AD);
  assert.ok(out, code + '.js sözlük eklemedi');
  return out;
}
const ph = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
const dicts = Object.fromEntries(LANGS.map(c => [c, load(c)]));
const tr = dicts.tr;

for (const code of LANGS) {
  test('dil dosyası tam ve tutarlı: ' + code, () => {
    const d = dicts[code];
    const need = Object.keys(tr).filter(k => CORE.includes(code) || !/^(g|cat|ixn)\./.test(k));
    const missing = need.filter(k => !(k in d));
    assert.deepStrictEqual(missing, [], code + ': eksik anahtarlar');
    for (const [k, v] of Object.entries(d)) {
      assert.ok(String(v).trim(), code + ': boş metin ' + k);
      const [base, cat] = k.split('#');
      assert.ok(base in tr, code + ': Türkçede olmayan anahtar ' + k);
      if (cat) {
        assert.ok(PLURAL.includes(cat), code + ': bilinmeyen çoğul biçimi ' + k);
        const allowed = ph(tr[base]);
        ph(v).forEach(p => assert.ok(allowed.includes(p), code + ': ' + k + ' içinde fazla yer tutucu {' + p + '}'));
      } else {
        assert.deepStrictEqual(ph(v), ph(tr[k]), code + ': yer tutucu uyumsuz ' + k);
      }
    }
  });
}

test('İngilizce yedek dil her anahtarı içeriyor', () => {
  assert.deepStrictEqual(Object.keys(tr).filter(k => !(k in dicts.en)), []);
});

test('sayfalarda ve kodda kullanılan anahtarlar sözlükte var', () => {
  const used = new Set();
  for (const f of fs.readdirSync(ROOT).filter(f => f.endsWith('.html') && f !== '404.html')) {
    const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)) used.add(m[1]);
    for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) m[1].split(';').forEach(p => { const i = p.indexOf(':'); if (i > 0) used.add(p.slice(i + 1).trim()); });
  }
  const jsDir = path.join(ROOT, 'assets', 'js');
  for (const f of fs.readdirSync(jsDir).filter(f => f.endsWith('.js'))) {
    const js = fs.readFileSync(path.join(jsDir, f), 'utf8');
    for (const m of js.matchAll(/\b(?:t|T|AD\.t|AD\.th)\(\s*'([a-zA-Z]+\.[\w.]+)'/g)) used.add(m[1]);
  }
  assert.ok(used.size > 200, 'anahtar taraması çok az buldu: ' + used.size);
  // 'ev.lvl.' + id gibi birleştirilen anahtarlar: o önekle başlayan en az bir anahtar olmalı
  const keys = Object.keys(tr);
  const missing = [...used].filter(k => k.endsWith('.') ? !keys.some(x => x.startsWith(k)) : !(k in tr));
  assert.deepStrictEqual(missing, [], 'Türkçe sözlükte olmayan anahtarlar');
});
