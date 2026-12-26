// Gösterge kataloğu: her gösterge çalışır, geleceği görmez, temel hesaplar doğrudur
const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../assets/js/indicators.js');

function rowsN(n, seed) {
  const rows = []; let p = 100;
  for (let i = 0; i < n; i++) {
    const o = p; p = p * (1 + Math.sin(i * 0.37 + (seed || 0)) * 0.012 + Math.cos(i * 0.11) * 0.006);
    rows.push({ t: Date.UTC(2025, 2, 3) + i * 36e5, o, h: Math.max(o, p) * 1.003, l: Math.min(o, p) * 0.997, c: p, v: 100 + (i * 37) % 91 });
  }
  return rows;
}
const R = rowsN(420);
const fin = v => v != null && isFinite(v);

test('46 göstergenin (45 teknik gösterge + seans şeritleri) hepsi çalışır ve çizgi dizileri mum sayısı kadardır', () => {
  assert.equal(Object.keys(I.CAT).length, 46);
  for (const id of Object.keys(I.CAT)) {
    const m = I.CAT[id], on = {};
    m.inputs.forEach(x => { if (x.t === 'bool') on[x.k] = true; });   // isteğe bağlı çizgiler (bantlar, ortalama) açık
    const out = I.run(id, R, on, 36e5);
    assert.ok(m.abbr && m.cat && m.pane && Array.isArray(m.inputs) && Array.isArray(m.plots), id + ' tanımı eksik');
    assert.ok(I.CATS.includes(m.cat), id + ' kategorisi');
    if (m.kind) continue;
    for (const pl of m.plots) {
      const a = out[pl.k];
      assert.ok(Array.isArray(a), id + '.' + pl.k + ' dizisi yok');
      assert.equal(a.length, R.length, id + '.' + pl.k + ' uzunluk');
      assert.ok(a.some(fin), id + '.' + pl.k + ' hiç değer yok');
    }
  }
});

test('geleceği görmeme: kısa veriyle hesap, uzun verinin aynı mumlarıyla aynı', () => {
  for (const id of Object.keys(I.CAT)) {
    if (['zz', 'vp'].includes(id)) continue;                 // ZigZag son bacağı ve profil görünen aralığa göre değişir
    const full = I.run(id, R, {}, 36e5);
    for (const cut of [90, 233]) {
      const part = I.run(id, R.slice(0, cut), {}, 36e5);
      if (id === 'piv') {
        const sf = full.segs.filter(g => g.i0 < cut), sp = part.segs;
        assert.equal(sp.length, sf.length, 'piv sayı');
        sp.forEach((g, j) => assert.ok(Math.abs(g.P - sf[j].P) < 1e-9, 'piv P'));
        continue;
      }
      for (const k of Object.keys(part)) {
        const a = part[k], b = full[k];
        for (let i = 0; i < cut; i++) {
          const x = a[i], y = b[i];
          if (x == null || y == null) { assert.equal(x == null, y == null, id + '.' + k + ' boşluk farklı: ' + i); continue; }
          assert.ok(Math.abs(x - y) <= 1e-7 * Math.max(1, Math.abs(y)), id + '.' + k + ' farklı @' + i + ': ' + x + ' / ' + y);
        }
      }
    }
  }
});

test('ağırlıklı ortalama ve ATR başlangıcı', () => {
  const w = I.wma([1, 2, 3, 4, 5], 3);
  assert.deepEqual(w.slice(0, 2), [null, null]);
  [14 / 6, 20 / 6, 26 / 6].forEach((v, i) => assert.ok(Math.abs(w[i + 2] - v) < 1e-12));
  const atr = I.run('atr', R, { len: 14 }).v;
  const tr = R.slice(0, 14).map((k, i) => (i ? Math.max(k.h - k.l, Math.abs(k.h - R[i - 1].c), Math.abs(k.l - R[i - 1].c)) : k.h - k.l));
  assert.ok(Math.abs(atr[13] - tr.reduce((a, b) => a + b, 0) / 14) < 1e-9);
  assert.equal(atr[12], null);
});

test('sınırlı osilatörler kendi aralığında kalır', () => {
  const inRange = (arr, a, b, name) => arr.forEach(v => { if (fin(v)) assert.ok(v >= a - 1e-9 && v <= b + 1e-9, name + ' aralık dışı: ' + v); });
  inRange(I.run('rsi', R, {}).v, 0, 100, 'RSI');
  inRange(I.run('stoch', R, {}).k, 0, 100, 'Stoch');
  inRange(I.run('srsi', R, {}).k, 0, 100, 'StochRSI');
  inRange(I.run('mfi', R, {}).v, 0, 100, 'MFI');
  inRange(I.run('uo', R, {}).v, 0, 100, 'UO');
  inRange(I.run('aroon', R, {}).up, 0, 100, 'Aroon');
  inRange(I.run('wpr', R, {}).v, -100, 0, '%R');
  inRange(I.run('adx', R, {}).adx, 0, 100, 'ADX');
});

test('OBV, Supertrend, pivot ve T3', () => {
  const small = [{ t: 0, o: 1, h: 1, l: 1, c: 1, v: 10 }, { t: 1, o: 1, h: 2, l: 1, c: 2, v: 5 }, { t: 2, o: 2, h: 2, l: 1, c: 1, v: 7 }, { t: 3, o: 1, h: 1, l: 1, c: 1, v: 3 }];
  assert.deepEqual(I.run('obv', small, {}).v, [0, 5, -2, -2]);
  const st = I.run('st', R, {});
  st.up.forEach((v, i) => assert.ok(!(fin(v) && fin(st.dn[i])), 'supertrend iki yönde birden'));
  // pivot: ikinci günün P değeri birinci günün (Y + D + K) / 3'ü
  const piv = I.run('piv', R, { period: 'D' }, 36e5).segs[0];
  const day1 = R.filter(k => Math.floor(k.t / 864e5) === Math.floor(R[0].t / 864e5));
  const H = Math.max(...day1.map(k => k.h)), L = Math.min(...day1.map(k => k.l)), C = day1[day1.length - 1].c;
  assert.ok(Math.abs(piv.P - (H + L + C) / 3) < 1e-9);
  assert.equal(piv.i0, day1.length);
  // T3 (hacim faktörü 0) = üç kat EMA
  const c = R.map(k => k.c), t3 = I.run('t3', R, { len: 5, vf: 0 }).v;
  const e1 = I.ema(c, 5), e2 = I.maBy('EMA', e1, 5), e3 = I.maBy('EMA', e2, 5);
  for (let i = 0; i < R.length; i++) if (fin(t3[i])) assert.ok(Math.abs(t3[i] - e3[i]) < 1e-9);
});

test('girdiler sınıra çekilir, kısa ad ve eski ayar taşıma', () => {
  assert.equal(I.params('ema', { len: 0 }).len, 1);
  assert.equal(I.params('ema', { len: 99999 }).len, 500);
  assert.equal(I.params('ema', { src: 'xyz' }).src, 'close');
  assert.equal(I.params('bb', { mult: 'abc' }).mult, 2);
  assert.equal(I.shortLabel('macd', {}), 'MACD 12 26 9');
  assert.equal(I.shortLabel('ema', { len: 50 }), 'EMA 50');
  assert.equal(I.shortLabel('rsi', {}), 'RSI 14');
  assert.deepEqual(I.migrate({ ema9: true, vol: true, macd: false, rsi: true }).map(s => s.type + (s.p.len || '')), ['ema9', 'vol', 'rsi']);
});
