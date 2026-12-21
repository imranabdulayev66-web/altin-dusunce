/* Altın Düşünce — prop-firm tarzı genel kural kategorileri ve uyum değerlendirmesi
   Belirli bir firmanın kuralları değildir; sınav geçme garantisi vermez.
   Tarayıcıda window.ADRules, Node'da module.exports. */
(function (root) {
  'use strict';

  const SETS = Object.freeze([
    { id: 'kolay', name: 'Kolay', tag: 'Esnek kurallar', target: 0.06, dailyLoss: 0.05, totalLoss: 0.10, trailing: false, requireSL: false, maxRisk: null },
    { id: 'orta', name: 'Orta', tag: 'Standart kurallar', target: 0.08, dailyLoss: 0.05, totalLoss: 0.10, trailing: false, requireSL: true, maxRisk: 0.02 },
    { id: 'zor', name: 'Zor', tag: 'Sıkı kurallar', target: 0.10, dailyLoss: 0.04, totalLoss: 0.06, trailing: true, requireSL: true, maxRisk: 0.01 }
  ]);
  const MIN_TRADES = 10;
  const EPS = 1e-9;

  /* input: { initial, points: [{day, worst, close, bal, open}], trades: [{noSL, maxRiskPct}] } */
  function evaluate(input, set) {
    const initial = input.initial, points = input.points || [], trades = input.trades || [];
    const checks = [];

    // 1) Günlük kayıp: gün başındaki hesap değerinden, başlangıç bakiyesinin belli bir yüzdesinden fazla düşmemek
    const dailyLimit = set.dailyLoss * initial;
    let curDay = null, dayStart = initial, prevClose = initial, dayHit = false, hitDays = 0, worstDay = 0;
    for (const p of points) {
      if (p.day !== curDay) { curDay = p.day; dayStart = prevClose; dayHit = false; }
      const loss = dayStart - p.worst;
      if (loss > worstDay) worstDay = loss;
      if (!dayHit && loss > dailyLimit + EPS) { dayHit = true; hitDays++; }
      prevClose = p.close;
    }
    checks.push({ id: 'daily', label: 'Günlük kayıp limiti', limit: set.dailyLoss, limitUsd: dailyLimit, ok: hitDays === 0, count: hitDays, worst: worstDay, worstPct: worstDay / initial });

    // 2) Toplam kayıp: sabit (başlangıca göre) veya kayan (ulaşılan en yüksek değere göre, başlangıçta sabitlenir)
    let peak = initial, hit = false, minRoom = Infinity;
    for (const p of points) {
      const floor = set.trailing ? Math.min(initial, peak - set.totalLoss * initial) : initial * (1 - set.totalLoss);
      const room = p.worst - floor;
      if (room < minRoom) minRoom = room;
      if (room < -EPS) hit = true;
      if (p.close > peak) peak = p.close;
    }
    checks.push({ id: 'total', label: set.trailing ? 'Toplam kayıp limiti (kayan)' : 'Toplam kayıp limiti (sabit)', limit: set.totalLoss, limitUsd: set.totalLoss * initial, ok: !hit, count: hit ? 1 : 0, room: isFinite(minRoom) ? minRoom : set.totalLoss * initial });

    // 3) İşlem kısıtları
    if (set.requireSL) {
      const c = trades.filter(t => t.noSL).length;
      checks.push({ id: 'sl', label: 'Her işlemde stop-loss zorunlu', ok: c === 0, count: c });
    }
    if (set.maxRisk != null) {
      const c = trades.filter(t => t.maxRiskPct != null && t.maxRiskPct > set.maxRisk + EPS).length;
      checks.push({ id: 'risk', label: 'İşlem başına en fazla %' + String(set.maxRisk * 100).replace('.', ',') + ' risk', limit: set.maxRisk, ok: c === 0, count: c });
    }

    // Hedef: kapanmış bakiye hedefe ulaştı mı?
    const targetBal = initial * (1 + set.target);
    let reached = false, maxBal = initial, lastBal = initial;
    for (const p of points) {
      if (!p.open && p.bal >= targetBal - EPS) reached = true;
      if (p.bal > maxBal) maxBal = p.bal;
      lastBal = p.bal;
    }
    const violations = checks.reduce((s, c) => s + c.count, 0);
    const verdict = violations > 0 ? 'ihlal' : reached ? 'hedef' : 'uydu';
    return {
      set, checks, violations, reached, targetBal,
      progress: (lastBal - initial) / (targetBal - initial),
      verdict,
      sampleOk: trades.length >= MIN_TRADES,
      trades: trades.length
    };
  }

  function evaluateAll(input) {
    const res = SETS.map(s => evaluate(input, s));
    const okSets = res.filter(r => r.violations === 0);
    return { results: res, strictestOk: okSets.length ? okSets[okSets.length - 1].set : null, sampleOk: (input.trades || []).length >= MIN_TRADES };
  }

  /* Yerel geçmişteki oturumları art arda tek hesapmış gibi birleştirir (yaklaşık değerlendirme) */
  function combine(sessions, initial) {
    const points = [], trades = [];
    let offset = 0;
    sessions.forEach((s, si) => {
      for (const p of s.points || []) {
        points.push({ day: si + ':' + p[0], worst: initial + offset + p[1], close: initial + offset + p[2], bal: initial + offset + p[3], open: !!p[4] });
      }
      for (const t of s.trades || []) trades.push(t);
      offset += s.net || 0;
    });
    return { initial, points, trades };
  }

  /* Bir kural setinin sade dille özeti */
  function describe(s) {
    const p = v => '%' + String(+(v * 100).toFixed(2)).replace('.', ',');
    const out = ['Kâr hedefi ' + p(s.target), 'Günlük kayıp ' + p(s.dailyLoss), 'Toplam kayıp ' + p(s.totalLoss) + (s.trailing ? ' (kayan)' : ' (sabit)')];
    if (s.requireSL) out.push('Stop-loss zorunlu');
    if (s.maxRisk != null) out.push('İşlem başına en fazla ' + p(s.maxRisk) + ' risk');
    return out;
  }

  const api = { SETS, MIN_TRADES, evaluate, evaluateAll, combine, describe };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ADRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
