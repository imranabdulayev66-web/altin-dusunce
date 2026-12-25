/* Değerlendirme testleri: ölçüler, puan ve program türü uyumu */
const test = require('node:test');
const assert = require('node:assert');
const E = require('../assets/js/evaluate.js');

const D = 8.64e7, H = 3.6e6;
const near = (a, b, eps) => assert.ok(Math.abs(a - b) <= (eps || 1e-9), 'beklenen ' + b + ', bulunan ' + a);
// hesap: 10.000 → 10.500 (1. gün) → gün içinde 9.950'ye iner (2. gün) → 10.100 kapanır
const points = [
  { day: 'a', worst: 10000, close: 10200 }, { day: 'a', worst: 10150, close: 10500 },
  { day: 'b', worst: 9950, close: 10050 }, { day: 'b', worst: 10000, close: 10100 }
];
const tradeOK = (net, risk, openT, closeT) => ({ net, maxRiskPct: risk, noSL: false, openT, closeT, r: net > 0 ? 1.5 : -1 });

test('ölçüler: sabit ve takip eden düşüş, en kötü gün, risk ve tutma', () => {
  const tr = [tradeOK(300, 0.01, 0, 2 * H), tradeOK(-100, 0.01, D + H, D + 3 * H), tradeOK(200, 0.008, D + 4 * H, 2 * D + H)];
  const m = E.metrics({ initial: 10000, points, trades: tr, target: 0.08 });
  near(m.staticDD, 0.005);                      // 10.000 − 9.950
  near(m.giveback, 0.055);                      // 10.500 − 9.950
  near(m.worstDay, 0.055);                      // 2. gün başı 10.500, en kötü 9.950
  assert.strictEqual(m.n, 3); near(m.slRate, 1); near(m.maxRisk, 0.01);
  near(m.bestShare, 0.6);                       // 300 / (300 + 200)
  near(m.overnight, 1 / 3, 1e-4);               // yalnızca son işlem gün değiştirdi
  near(m.net, 0.04); near(m.progress, 0.5);
});

test('puan: disiplinli oturum yüksek, stopsuz ve büyük riskli oturum düşük', () => {
  const good = E.score({ n: 12, slRate: 1, maxRisk: 0.01, breach: false, giveback: 0.02, worstDay: 0.01, progress: 1, avgR: 1, bestShare: 0.3, riskCV: 0.1 });
  assert.strictEqual(good.total, 100); assert.strictEqual(good.id, 'platin'); assert.strictEqual(good.next, null);
  const bad = E.score({ n: 3, slRate: 0, maxRisk: 0.05, breach: true, giveback: 0.12, worstDay: 0.07, progress: -0.4, avgR: -1, bestShare: 1, riskCV: 1.4 });
  assert.ok(bad.total < 15, 'düşük olmalı: ' + bad.total); assert.strictEqual(bad.id, 'bronz'); assert.strictEqual(bad.next, 'gumus');
  assert.strictEqual(bad.toNext, 40 - bad.total);
  assert.strictEqual(E.score({ n: 0 }), null);
  const lv = E.level(59); assert.strictEqual(lv.id, 'gumus'); assert.strictEqual(lv.toNext, 1);
});

test('program türü uyumu: en az 5 işlem, kural türleri, firma adı yok', () => {
  assert.strictEqual(E.fit(E.profile([{ n: 3, giveback: 0.01 }])).ok, false);
  const pr = E.profile([
    { n: 4, net: 0.03, staticDD: 0.005, giveback: 0.055, worstDay: 0.02, slRate: 1, maxRisk: 0.009, overnight: 0, holdMs: 2 * H, bestShare: 0.7, progress: 0.4 },
    { n: 3, net: 0.01, staticDD: 0.01, giveback: 0.03, worstDay: 0.015, slRate: 1, maxRisk: 0.01, overnight: 0, holdMs: H, bestShare: 0.6, progress: 0.1 }
  ]);
  assert.strictEqual(pr.sessions, 2); assert.strictEqual(pr.trades, 7);
  near(pr.giveback, 0.055); near(pr.worstDay, 0.02); near(pr.maxRisk, 0.01);
  const f = E.fit(pr);
  assert.ok(f.ok);
  const keys = f.items.map(x => x.k);
  assert.deepStrictEqual(keys, ['fit.ddStatic', 'fit.dayTight', 'fit.step2', 'fit.intraday', 'fit.slReq', 'fit.risk1', 'fit.noCons']);
  assert.ok(f.tips.some(x => x.k === 'tip.cons'));
  assert.ok(f.tips.length <= 3);
  // zarardaki, stopsuz, büyük riskli profil: süre sınırı olmayan programlar ve öneriler
  const f2 = E.fit({ sessions: 1, trades: 6, giveback: 0.08, staticDD: 0.07, worstDay: 0.06, slRate: 0.5, maxRisk: 0.04, overnight: 0.5, holdMs: D, bestShare: null, netAvg: -0.02, bestProgress: -0.2 });
  const k2 = f2.items.map(x => x.k);
  assert.ok(k2.includes('fit.dayWide') && k2.includes('fit.noTime') && k2.includes('fit.swing'));
  assert.ok(f2.tips.length === 3);
});
