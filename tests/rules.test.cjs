const test = require('node:test');
const assert = require('node:assert/strict');
const { SETS, evaluate, evaluateAll, combine } = require('../assets/js/rules.js');

const set = id => SETS.find(s => s.id === id);
const P = (day, worst, close, bal, open = false) => ({ day, worst, close, bal: bal == null ? close : bal, open });

test('günlük kayıp limiti gün başı değerine göre ölçülür ve gün başına bir kez sayılır', () => {
  const pts = [P('d1', 9990, 10200), P('d2', 9650, 9700), P('d2', 9600, 9650), P('d3', 9600, 9650)];
  const r = evaluate({ initial: 10000, points: pts, trades: [] }, set('kolay'));
  const daily = r.checks.find(c => c.id === 'daily');
  assert.equal(daily.count, 1);
  assert.equal(daily.ok, false);
  assert.equal(r.verdict, 'ihlal');
});

test('kayan toplam limit en yüksek değerle yükselir, sabit limit yükselmez', () => {
  const pts = [P('d1', 10000, 10500), P('d1', 9850, 9900)];
  const zor = evaluate({ initial: 10000, points: pts, trades: [] }, set('zor'));
  const orta = evaluate({ initial: 10000, points: pts, trades: [] }, set('orta'));
  assert.equal(zor.checks.find(c => c.id === 'total').ok, false);
  assert.equal(orta.checks.find(c => c.id === 'total').ok, true);
});

test('kayan limit başlangıç bakiyesinde sabitlenir', () => {
  const pts = [P('d1', 10000, 11000), P('d1', 10020, 10050)];
  const zor = evaluate({ initial: 10000, points: pts, trades: [] }, set('zor'));
  assert.equal(zor.checks.find(c => c.id === 'total').ok, true);
  const pts2 = [P('d1', 10000, 11000), P('d1', 9990, 10000)];
  assert.equal(evaluate({ initial: 10000, points: pts2, trades: [] }, set('zor')).checks.find(c => c.id === 'total').ok, false);
});

test('stop-loss zorunluluğu ve işlem başına risk sınırı sayılır', () => {
  const trades = [{ noSL: true, maxRiskPct: null }, { noSL: false, maxRiskPct: 0.015 }, { noSL: false, maxRiskPct: 0.005 }];
  const pts = [P('d1', 10000, 10000)];
  const orta = evaluate({ initial: 10000, points: pts, trades }, set('orta'));
  const zor = evaluate({ initial: 10000, points: pts, trades }, set('zor'));
  assert.equal(orta.checks.find(c => c.id === 'sl').count, 1);
  assert.equal(orta.checks.find(c => c.id === 'risk').count, 0);
  assert.equal(zor.checks.find(c => c.id === 'risk').count, 1);
  assert.equal(evaluate({ initial: 10000, points: pts, trades }, set('kolay')).violations, 0);
});

test('hedef kapanmış bakiyeyle ölçülür; örneklem 10 işlemden azsa yetersiz', () => {
  const pts = [P('d1', 10000, 10650, 10000, true), P('d1', 10600, 10620, 10620)];
  const r = evaluate({ initial: 10000, points: pts, trades: [{}, {}] }, set('kolay'));
  assert.equal(r.reached, true);
  assert.equal(r.verdict, 'hedef');
  assert.equal(r.sampleOk, false);
  const r2 = evaluate({ initial: 10000, points: [P('d1', 10000, 10650, 10000, true)], trades: [] }, set('kolay'));
  assert.equal(r2.reached, false);
  assert.equal(r2.verdict, 'uydu');
});

test('en sıkı uyumlu kategori ve oturum birleştirme', () => {
  const pts = [P('d1', 9700, 9800)];
  const all = evaluateAll({ initial: 10000, points: pts, trades: [{ noSL: false, maxRiskPct: 0.015 }] });
  assert.equal(all.strictestOk.id, 'orta');
  const sessions = [
    { net: 300, points: [['2025-01-01', -50, 300, 300, 0]], trades: [{ noSL: false }] },
    { net: -200, points: [['2025-01-01', -250, -200, -200, 0]], trades: [{ noSL: true }] }
  ];
  const c = combine(sessions, 10000);
  assert.equal(c.points.length, 2);
  assert.equal(c.points[1].worst, 10000 + 300 - 250);
  assert.notEqual(c.points[0].day, c.points[1].day);
  assert.equal(c.trades.length, 2);
});
