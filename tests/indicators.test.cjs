/* Gösterge testleri: bilinen değerler ve "gelecek mumu görmeme" özelliği */
const test = require('node:test');
const assert = require('node:assert');
const I = require('../assets/js/indicators.js');

const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, (msg || '') + ' beklenen ' + b + ', bulunan ' + a);
// Wilder RSI örnek serisi (bağımsız bir hesapla karşılaştırıldı)
const C = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00, 46.03,
  46.41, 46.22, 45.64, 46.21, 46.25, 45.71, 46.45, 45.78, 45.35, 44.03, 44.18, 44.22, 44.57, 43.42, 42.66, 43.13];

test('SMA ve EMA bilinen değerler', () => {
  assert.deepStrictEqual(I.sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
  const e = I.ema([1, 2, 3, 4, 5, 6], 3);
  assert.deepStrictEqual(e.slice(0, 2), [null, null]);
  near(e[2], 2, 1e-12); near(e[3], 3, 1e-12); near(e[5], 5, 1e-12);
  const e2 = I.ema([10, 10, 10, 20], 3);           // k = 0,5 → 10 + 0,5 × 10
  near(e2[3], 15, 1e-12);
});

test('RSI (Wilder) bilinen değerler', () => {
  const r = I.rsi(C, 14);
  assert.strictEqual(r[13], null);
  const exp = [70.46, 66.25, 66.48, 69.35, 66.29, 57.92, 62.88, 63.21, 56.01, 62.34, 54.67, 50.39, 40.02, 41.49, 41.90, 45.50, 37.32, 33.09, 37.79];
  exp.forEach((v, j) => near(r[14 + j], v, 0.006, 'RSI[' + (14 + j) + ']'));
  assert.ok(I.rsi([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 14).slice(14).every(v => v === 100), 'hep yükselen seri 100');
  assert.ok(I.rsi(new Array(20).fill(5), 14).slice(14).every(v => v === 50), 'düz seri 50');
});

test('Bollinger: düz seride bant genişliği sıfır, bilinen sapma', () => {
  const b = I.bollinger(new Array(25).fill(7), 20, 2);
  near(b.up[24], 7, 1e-12); near(b.lo[24], 7, 1e-12); near(b.mid[24], 7, 1e-12);
  const b2 = I.bollinger([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);   // ortalama 5, nüfus sapması 2
  near(b2.mid[7], 5, 1e-12); near(b2.up[7], 9, 1e-12); near(b2.lo[7], 1, 1e-12);
});

test('MACD: düz seride sıfır, sinyal 9 MACD değerinden sonra başlar', () => {
  const m = I.macd(new Array(60).fill(100), 12, 26, 9);
  assert.strictEqual(m.line[24], null);
  near(m.line[25], 0, 1e-12);
  assert.strictEqual(m.signal[32], null);
  near(m.signal[33], 0, 1e-12); near(m.hist[59], 0, 1e-12);
});

test('VWAP: her UTC gününde sıfırlanır, hacimle ağırlıklıdır', () => {
  const d = 8.64e7, h = 3.6e6;
  const rows = [
    { t: 0, h: 12, l: 8, c: 10, v: 1 }, { t: h, h: 22, l: 18, c: 20, v: 3 },   // 1. gün: (10×1 + 20×3) / 4 = 17,5
    { t: d, h: 31, l: 29, c: 30, v: 2 }                                        // 2. gün: baştan 30
  ];
  const v = I.vwap(rows, h);
  near(v[0], 10, 1e-12); near(v[1], 17.5, 1e-12); near(v[2], 30, 1e-12);
});

test('göstergeler gelecek mumu görmez (kısa seriyle uzun serinin ortak kısmı aynı)', () => {
  const rows = [];
  let p = 100;
  for (let i = 0; i < 160; i++) {
    const o = p; p = p * (1 + Math.sin(i * 1.7) * 0.01 + Math.cos(i * 0.31) * 0.004);
    rows.push({ t: i * 9e5, o, h: Math.max(o, p) * 1.002, l: Math.min(o, p) * 0.998, c: p, v: 50 + (i * 37) % 91 });
  }
  const cfg = { ema9: true, ema21: true, sma20: true, sma50: true, bb: true, vwap: true, rsi: true, macd: true };
  const full = I.compute(rows, cfg, 9e5);
  for (const cut of [30, 61, 100]) {
    const part = I.compute(rows.slice(0, cut), cfg, 9e5);
    const same = (a, b, name) => { for (let i = 0; i < cut; i++) assert.ok(a[i] === b[i] || Math.abs(a[i] - b[i]) < 1e-9, name + ' farklı: ' + i); };
    ['ema9', 'ema21', 'sma20', 'sma50', 'vwap', 'rsi'].forEach(k => same(part[k], full[k], k));
    ['mid', 'up', 'lo'].forEach(k => same(part.bb[k], full.bb[k], 'bb.' + k));
    ['line', 'signal', 'hist'].forEach(k => same(part.macd[k], full.macd[k], 'macd.' + k));
  }
});

test('Heikin Ashi: elle hesaplanan değerler ve geleceği görmeme', () => {
  const rows = [{ o: 10, h: 12, l: 9, c: 11 }, { o: 11, h: 13, l: 10, c: 12 }, { o: 12, h: 12.5, l: 10, c: 10.5 }];
  const h = I.heikin(rows);
  assert.equal(h.c[0], (10 + 12 + 9 + 11) / 4);
  assert.equal(h.o[0], (10 + 11) / 2);
  assert.equal(h.o[1], (h.o[0] + h.c[0]) / 2);
  assert.equal(h.h[1], Math.max(13, h.o[1], h.c[1]));
  assert.equal(h.l[2], Math.min(10, h.o[2], h.c[2]));
  const part = I.heikin(rows.slice(0, 2));
  assert.deepEqual([part.o[1], part.c[1]], [h.o[1], h.c[1]]);
});

test('Fibonacci seviyeleri: 0 bitişte, 1 başlangıçta', () => {
  const lv = I.fibLevels(100, 200);
  assert.deepEqual(lv.map(x => x.r), [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]);
  assert.equal(lv[0].p, 200);
  assert.equal(lv[6].p, 100);
  assert.ok(Math.abs(lv[4].p - 138.2) < 1e-9);
});
