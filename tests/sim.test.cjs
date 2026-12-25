// Çalıştırma: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { LabSession, CONDITIONS, computeReport } = require('../assets/js/sim.js');

const T0 = Date.UTC(2025, 2, 10, 0, 0);
const K = (i, o, h, l, c, v = 10) => ({ t: T0 + i * 9e5, o, h, l, c, v });
const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('long: take-profit dolunca kâr, ücretler ve spread doğru hesaplanır', () => {
  const s = new LabSession([K(0, 100, 101, 99, 100), K(1, 100, 101, 99.5, 100.5), K(2, 100.5, 103, 100.2, 102.8)], 1);
  s.open({ side: 'long', notional: 1000, sl: 99, tp: 102 });
  const entry = 100 * (1 + CONDITIONS.spread / 2 + CONDITIONS.slippage);
  close(s.pos.entry, entry);
  const qty = 1000 / entry;
  assert.equal(s.step().closed, null);
  const r = s.step();
  assert.equal(r.closed.reason, 'TP');
  close(r.closed.exit, 102);
  const gross = (102 - entry) * qty, fees = 1000 * 0.001 + 102 * qty * 0.001;
  close(r.closed.net, gross - fees);
  close(s.balance, 10000 + gross - fees);
  assert.equal(s.pos, null);
});

test('aynı mumda hem SL hem TP görülürse kötü senaryo (SL) seçilir', () => {
  const s = new LabSession([K(0, 100, 100, 100, 100), K(1, 100, 104, 96, 101)], 1);
  s.open({ side: 'long', notional: 1000, sl: 98, tp: 103 });
  const r = s.step();
  assert.equal(r.closed.reason, 'SL');
  assert.equal(r.closed.ambiguous, true);
  close(r.closed.exit, 98 * (1 - CONDITIONS.spread / 2 - CONDITIONS.slippage));
});

test('fiyat stopun altından açılırsa (boşluk) açılış fiyatından kapanır', () => {
  const s = new LabSession([K(0, 100, 100, 100, 100), K(1, 95, 96, 94, 95.5)], 1);
  s.open({ side: 'long', notional: 1000, sl: 98 });
  const r = s.step();
  assert.equal(r.closed.reason, 'SL');
  close(r.closed.exit, 95 * (1 - CONDITIONS.spread / 2 - CONDITIONS.slippage));
  assert.ok(r.closed.net < -40);
});

test('short: stop-loss ve R hesabı', () => {
  const s = new LabSession([K(0, 100, 100, 100, 100), K(1, 100, 102.5, 99.8, 102)], 1);
  s.open({ side: 'short', notional: 2000, sl: 102, tp: 97 });
  const r = s.step();
  assert.equal(r.closed.reason, 'SL');
  const entry = 100 * (1 - CONDITIONS.spread / 2 - CONDITIONS.slippage);
  const exit = 102 * (1 + CONDITIONS.spread / 2 + CONDITIONS.slippage);
  close(r.closed.exit, exit);
  const qty = 2000 / entry;
  const net = (entry - exit) * qty - 2000 * 0.001 - exit * qty * 0.001;
  close(r.closed.net, net);
  close(r.closed.r, net / ((102 - entry) * qty));
  assert.ok(r.closed.r < -1 && r.closed.r > -1.2);
});

test('elle kapatma son kapanıştan yapılır; açık pozisyon bitişte kapanır', () => {
  const s = new LabSession([K(0, 100, 100, 100, 100), K(1, 100, 101, 99, 100.8), K(2, 100.8, 101, 100, 100.5)], 1);
  s.open({ side: 'long', notional: 1000 });
  s.step();
  const t = s.close();
  assert.equal(t.reason, 'Manuel');
  close(t.exit, 100.8 * (1 - CONDITIONS.spread / 2 - CONDITIONS.slippage));
  s.open({ side: 'short', notional: 500 });
  const rep = s.finish();
  assert.equal(rep.trades, 2);
  assert.equal(s.trades[1].reason, 'Oturum sonu');
  assert.equal(s.done, true);
  assert.throws(() => s.step(), e => e.code === 'done');
});

test('hatalı seviyeler ve kaldıraç sınırı reddedilir', () => {
  const s = new LabSession([K(0, 100, 100, 100, 100), K(1, 100, 101, 99, 100)], 1);
  assert.throws(() => s.open({ side: 'long', notional: 1000, sl: 101 }), e => e.code === 'slLong');
  assert.throws(() => s.open({ side: 'short', notional: 1000, tp: 101 }), e => e.code === 'tpShort');
  assert.throws(() => s.open({ side: 'long', notional: 40000 }), e => e.code === 'lev' && e.params.m === 30000 && e.params.x === 3);
  assert.throws(() => s.open({ side: 'long', notional: 0 }), e => e.code === 'size');
  s.open({ side: 'long', notional: 30000 });
  assert.throws(() => s.open({ side: 'long', notional: 100 }), e => e.code === 'posOpen');
});

test('kayıt defterinden yeniden oynatma aynı sonucu verir', () => {
  const ks = [K(0, 100, 100, 100, 100)];
  let p = 100;
  for (let i = 1; i < 40; i++) { const c = p * (1 + Math.sin(i) * 0.01); ks.push(K(i, p, Math.max(p, c) * 1.003, Math.min(p, c) * 0.997, c)); p = c; }
  const s = new LabSession(ks, 1);
  s.open({ side: 'long', notional: 3000, sl: 98.5, tp: 101.2 });
  for (let i = 0; i < 10; i++) s.step();
  if (s.pos) s.close();
  s.open({ side: 'short', notional: 2500, sl: s.last().c * 1.01 });
  for (let i = 0; i < 6; i++) s.step();
  s.finish();
  const r = LabSession.replay(ks, 1, null, s.log);
  close(r.balance, s.balance);
  assert.equal(r.trades.length, s.trades.length);
  assert.equal(r.points.length, s.points.length);
});

test('rapor: kazanma oranı, düşüş ve kayıp serisi', () => {
  const trades = [{ net: 100, bars: 2, fees: 2 }, { net: -50, bars: 1, fees: 2 }, { net: -30, bars: 3, fees: 2 }, { net: 80, bars: 4, fees: 2 }];
  const pts = [10100, 10050, 10020, 10100].map((v, i) => ({ worst: v - (i === 2 ? 40 : 0), close: v, bal: v }));
  const r = computeReport(trades, pts, 10000);
  assert.equal(r.winRate, 0.5);
  close(r.net, 100);
  assert.equal(r.maxLosingStreak, 2);
  close(r.maxDD, 80);
  close(r.worstDD, 120);
  close(r.avgWin, 90);
  close(r.avgLoss, -40);
  close(r.payoff, 2.25);
  close(r.profitFactor, 180 / 80);
  assert.equal(r.largestLoss, -50);
});
