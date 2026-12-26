/* Seans saatleri: saat dilimi ve yaz saati hesapları doğru mu? */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
global.window = { AD: {} };
new Function(fs.readFileSync(path.join(__dirname, '../assets/js/sessions.js'), 'utf8'))();
const S = window.AD.sessions;
const U = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h, mi || 0);
const hhmm = t => new Date(t).toISOString().slice(11, 16);
const day = (y, m, d) => S.instances(U(y, m, d, 0), U(y, m, d + 1, 0));
const pick = (list, id) => list.filter(x => x.id === id).map(x => hhmm(x.so) + '-' + hhmm(x.eo));

test('kış (Aralık): UTC saatleri', () => {
  const L = day(2026, 12, 23);                                   // Çarşamba
  assert.deepStrictEqual(pick(L, 'tok'), ['00:00-09:00']);
  assert.deepStrictEqual(pick(L, 'lon'), ['08:00-17:00']);
  assert.deepStrictEqual(pick(L, 'ny'), ['13:00-22:00']);
  assert.ok(pick(L, 'syd').includes('20:00-05:00'));             // Sidney yaz saatinde (UTC+11): 07-16 yerel
});

test('yaz (Temmuz): Londra ve New York bir saat erken, Sidney bir saat geç', () => {
  const L = day(2026, 7, 15);
  assert.deepStrictEqual(pick(L, 'lon'), ['07:00-16:00']);
  assert.deepStrictEqual(pick(L, 'ny'), ['12:00-21:00']);
  assert.deepStrictEqual(pick(L, 'tok'), ['00:00-09:00']);
  assert.ok(pick(L, 'syd').includes('21:00-06:00'));
});

test('Mart: ABD yaz saatine geçti, İngiltere henüz geçmedi → kesişim 5 saat', () => {
  const L = day(2026, 3, 16);
  const ov = S.overlaps(L).filter(o => o.ids.join() === 'lon,ny');
  assert.strictEqual(ov.length, 1);
  assert.strictEqual(hhmm(ov[0].s) + '-' + hhmm(ov[0].e), '12:00-17:00');
});

test('hafta sonu forex kapalı; Pazar 17:00 New York saatinde açılır', () => {
  const sat = U(2026, 12, 26, 13);                               // Cumartesi
  assert.strictEqual(S.fxOpen(sat), false);
  assert.strictEqual(S.openAt(sat).length, 0);
  const ev = S.events(sat).filter(e => e.kind === 'open');
  assert.strictEqual(new Date(ev[0].t).toISOString().slice(0, 16), '2026-12-27T22:00');   // ilk açılış: haftanın açılışı (Sidney kırpılır)
  assert.strictEqual(ev[0].id, 'syd');
  assert.strictEqual(S.fxOpen(U(2026, 12, 28, 10)), true);
  assert.strictEqual(S.fxOpen(U(2026, 12, 25, 21, 59)), true);   // Cuma 16:59 New York
  assert.strictEqual(S.fxOpen(U(2026, 12, 25, 22, 1)), false);
});

test('şu an açık olanlar ve sıradaki olay', () => {
  const t = U(2026, 12, 23, 14);                                 // Londra + New York açık
  assert.deepStrictEqual(S.openAt(t).map(x => x.id).sort(), ['lon', 'ny']);
  const ev = S.events(t);
  assert.strictEqual(ev[0].id, 'lon'); assert.strictEqual(ev[0].kind, 'close'); assert.strictEqual(hhmm(ev[0].t), '17:00');
});

test('Bakü günü (UTC+4) ve saat gösterimi', () => {
  const w = S.dayWindow(U(2026, 12, 26, 13), 'Asia/Baku');
  assert.strictEqual(new Date(w.from).toISOString(), '2026-12-25T20:00:00.000Z');
  assert.strictEqual(w.to - w.from, 24 * 3.6e6);
  assert.strictEqual(S.hm(U(2026, 12, 23, 13), 'Asia/Baku'), '17:00');
  assert.strictEqual(S.offStr(U(2026, 12, 23, 13), 'Asia/Baku'), 'UTC+4');
  assert.strictEqual(S.offStr(U(2026, 12, 23, 13), 'Asia/Kolkata'), 'UTC+5:30');
  const ny = S.dayWindow(U(2026, 3, 8, 12), 'America/New_York');  // yaz saatine geçiş günü: 23 saat
  assert.strictEqual(ny.to - ny.from, 23 * 3.6e6);
});

test('uzun aralık: 6 haftadan sonra da seanslar sürer (grafikte aylarca geriye bakılabilir)', () => {
  const from = U(2026, 1, 5, 0), to = U(2026, 6, 5, 0);
  const list = S.instances(from, to);
  const last = Math.max.apply(null, list.map(x => x.so));
  assert.ok(to - last < 4 * 864e5, 'son seans aralığın sonuna yakın olmalı: ' + new Date(last).toISOString());
  // her hafta içi günü 4 seans (yaklaşık): 21 hafta × 5 gün × 4 ≈ 420
  assert.ok(list.length > 380 && list.length < 460, 'dilim sayısı: ' + list.length);
  // aynı aralık ikinci kez aynı sonucu verir (önbellek)
  assert.deepStrictEqual(S.instances(from, to).map(x => x.so), list.map(x => x.so));
});
