import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, normalize, merge, decode, tagsFor } from '../scripts/fetch-news.mjs';

const now = Date.parse('2026-12-21T12:00:00Z');
const RSS = `<?xml version="1.0"?><rss><channel><title>Örnek</title>
<item><title><![CDATA[Bitcoin &amp; Ether rise <b>fast</b>]]></title><link>https://example.com/a?utm=1</link><pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>Gold hits record</title><link>https://example.com/b</link><pubDate>Mon, 21 Dec 2026 11:00:00 +0000</pubDate></item>
<item><title>Old news</title><link>https://example.com/c</link><pubDate>Mon, 01 Dec 2026 11:00:00 GMT</pubDate></item>
<item><title>No link</title><pubDate>Mon, 21 Dec 2026 11:00:00 GMT</pubDate></item>
</channel></rss>`;
const ATOM = `<feed><entry><title type="html">Silver &#x26; XAG</title><link rel="alternate" href="https://example.org/x"/><updated>2026-12-21T09:30:00Z</updated></entry></feed>`;

test('RSS ve Atom çözümlenir, eski ve bağlantısız kayıtlar elenir', () => {
  const a = normalize(parseFeed(RSS), { name: 'A' }, now);
  assert.equal(a.length, 2);
  assert.equal(a[0].title, 'Bitcoin & Ether rise fast');
  assert.deepEqual(a[0].tags, ['BTC', 'ETH']);
  const b = normalize(parseFeed(ATOM), { name: 'B' }, now);
  assert.equal(b[0].link, 'https://example.org/x');
  assert.deepEqual(b[0].tags, ['Gümüş']);
});

test('kaynak filtresi ve birleştirme (yeni önce, tekrarsız)', () => {
  const fx = normalize(parseFeed(RSS), { name: 'FX', filter: '\\b(gold|silver)' }, now);
  assert.equal(fx.length, 1);
  const dup = normalize(parseFeed(RSS), { name: 'C' }, now);
  const m = merge([dup, fx, normalize(parseFeed(ATOM), { name: 'B' }, now)]);
  assert.equal(m[0].title, 'Gold hits record');
  assert.equal(m.filter(x => x.link === 'https://example.com/b').length, 1);
  assert.equal(m.length, 3);
});

test('metin temizleme ve etiketler', () => {
  assert.equal(decode('A &amp;amp; B'), 'A &amp; B');
  assert.equal(decode('<![CDATA[x <i>y</i>]]>'), 'x y');
  assert.deepEqual(tagsFor('Altın ve gümüş yükseldi'), ['Altın', 'Gümüş']);
  assert.deepEqual(tagsFor('Ethereal art show'), []);
});
