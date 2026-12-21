#!/usr/bin/env node
// Altın Düşünce — haber başlıklarını RSS/Atom akışlarından toplar.
// Yalnızca başlık, kaynak adı, yayın zamanı ve orijinal habere bağlantı saklanır; haber metni kopyalanmaz.
// GitHub Actions'ta çalışır (Node 20+), bağımlılığı yoktur.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = path.join(ROOT, 'data', 'news-sources.json');
const OUT = path.join(ROOT, 'data', 'news.json');
const MAX_ITEMS = 40;
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

const TAGS = [
  ['BTC', /\b(bitcoin|btc)\b/i],
  ['ETH', /\b(ethereum|ether|eth)\b/i],
  ['SOL', /\bsolana\b/i],
  ['XRP', /\b(xrp|ripple)\b/i],
  ['BNB', /\bbnb\b/i],
  ['DOGE', /\b(dogecoin|doge)\b/i],
  ['Altın', /\b(gold|xau|xauusd)\b|altın/i],
  ['Gümüş', /\b(silver|xag|xagusd)\b|gümüş/i]
];

export function decode(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function pick(block, tag) {
  const m = block.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'));
  return m ? m[1] : '';
}

export function parseFeed(xml) {
  const out = [];
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  for (const b of items) {
    out.push({ title: decode(pick(b, 'title')), link: decode(pick(b, 'link')) || decode(pick(b, 'guid')), time: decode(pick(b, 'pubDate')) || decode(pick(b, 'dc:date')) });
  }
  const entries = xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of entries) {
    const links = [...b.matchAll(/<link\b([^>]*)\/?>/gi)].map(m => m[1]);
    const alt = links.find(a => /rel=["']alternate["']/i.test(a)) || links.find(a => !/rel=/i.test(a)) || links[0] || '';
    const href = (alt.match(/href=["']([^"']+)["']/i) || [])[1] || '';
    out.push({ title: decode(pick(b, 'title')), link: decode(href), time: decode(pick(b, 'published')) || decode(pick(b, 'updated')) });
  }
  return out;
}

export function tagsFor(title) {
  return TAGS.filter(([, re]) => re.test(title)).map(([t]) => t);
}

export function normalize(items, src, now) {
  const filter = src.filter ? new RegExp(src.filter, 'i') : null;
  return items
    .map(x => ({ ...x, t: Date.parse(x.time) }))
    .filter(x => x.title && /^https?:\/\//i.test(x.link) && isFinite(x.t))
    .filter(x => now - x.t <= MAX_AGE_MS && x.t - now <= 864e5)
    .filter(x => !filter || filter.test(x.title))
    .map(x => ({ title: x.title.slice(0, 220), link: x.link, source: src.name, time: new Date(x.t).toISOString(), tags: tagsFor(x.title) }));
}

export function merge(lists) {
  const seen = new Set();
  return lists.flat()
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time))
    .filter(x => { const k = x.link.replace(/[?#].*$/, '').replace(/\/$/, ''); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, MAX_ITEMS);
}

async function main() {
  const cfg = JSON.parse(await readFile(SOURCES, 'utf8'));
  const now = Date.now();
  const status = [], lists = [];
  for (const src of cfg.sources) {
    try {
      const r = await fetch(src.url, {
        headers: { 'user-agent': 'AltinDusunceNewsBot/1.0 (+https://github.com/imranabdulayev66-web/altin-dusunce)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
        signal: AbortSignal.timeout(20000)
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const items = normalize(parseFeed(await r.text()), src, now);
      lists.push(items);
      status.push({ name: src.name, ok: true, count: items.length });
    } catch (e) {
      status.push({ name: src.name, ok: false, error: String(e.message || e).slice(0, 120) });
    }
  }
  console.log(status.map(s => `${s.name}: ${s.ok ? s.count + ' başlık' : 'HATA ' + s.error}`).join('\n'));
  let old = { items: [] };
  try { old = JSON.parse(await readFile(OUT, 'utf8')); } catch { /* ilk çalıştırma */ }
  if (!status.some(s => s.ok)) { console.log('Hiçbir kaynak okunamadı; eski liste korunuyor.'); return; }
  const items = merge(lists);
  const key = list => (list || []).map(x => x.link + '|' + x.title).join('\n');
  if (key(items) === key(old.items)) { console.log('Değişiklik yok.'); return; }
  await writeFile(OUT, JSON.stringify({ updated: new Date().toISOString(), sources: status, items }, null, 1) + '\n');
  console.log(items.length + ' başlık yazıldı.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e => { console.error(e); process.exit(1); });
}
