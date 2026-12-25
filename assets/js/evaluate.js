/* Altın Düşünce — Challenge Lab değerlendirmesi
   Tarayıcıda window.ADEval, Node'da module.exports olarak çalışır.
   Her şey kullanıcının tarayıcısında hesaplanır; hiçbir sonuç sunucuya gönderilmez.
   - metrics(): bir oturumun davranış ölçüleri (zarar, risk, stop kullanımı, tutma süresi…)
   - score(): 0–100 puan (disiplin, risk kontrolü, sonuç, tutarlılık) ve seviye
   - fit(): birden çok oturuma göre fonlu hesap (prop firma) PROGRAM TÜRÜ uyumu — firma adı yok, sadece kural türleri
   Sonuçlar eğitim amaçlıdır; yatırım tavsiyesi değildir, gerçek bir değerlendirmeyi geçmeyi garanti etmez. */
(function (root) {
  'use strict';
  const DAY = 8.64e7;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lin = (v, bad, good) => clamp((v - bad) / (good - bad), 0, 1);       // bad → 0, good → 1 (iki yönde de çalışır)
  const r4 = v => (v == null || !isFinite(v) ? null : Math.round(v * 1e4) / 1e4);
  const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

  /* Bir oturumun ölçüleri. points: S.points, trades: S.trades, target: seçilen kuralın kâr hedefi (oran) */
  function metrics(o) {
    const initial = o.initial, pts = o.points || [], tr = o.trades || [];
    // başlangıcın altına en derin düşüş (sabit limit böyle ölçer)
    let minW = initial;
    for (const p of pts) if (p.worst < minW) minW = p.worst;
    const staticDD = Math.max(0, initial - minW) / initial;
    // en yüksek noktadan geri verilen en büyük tutar (takip eden limit böyle ölçer)
    let peak = initial, give = 0;
    for (const p of pts) { if (peak - p.worst > give) give = peak - p.worst; if (p.close > peak) peak = p.close; }
    const giveback = give / initial;
    // en kötü gün: gün başı hesap değerinden gün içindeki en kötü ana
    let day = null, st = initial, prevClose = initial, wdl = 0;
    for (const p of pts) {
      if (p.day !== day) { day = p.day; st = prevClose; }
      if (st - p.worst > wdl) wdl = st - p.worst;
      prevClose = p.close;
    }
    const worstDay = wdl / initial;
    const n = tr.length;
    const withSL = tr.filter(t => !t.noSL).length;
    const risks = tr.map(t => t.maxRiskPct).filter(v => v != null && isFinite(v) && v > 0);
    const maxRisk = risks.length ? Math.max.apply(null, risks) : null;
    const avgRisk = mean(risks);
    let riskCV = null;
    if (risks.length >= 2 && avgRisk > 0) {
      const sd = Math.sqrt(mean(risks.map(v => (v - avgRisk) * (v - avgRisk))));
      riskCV = sd / avgRisk;
    }
    const wins = tr.filter(t => t.net > 0).map(t => t.net);
    const grossWin = wins.reduce((s, x) => s + x, 0);
    const bestShare = grossWin > 0 ? Math.max.apply(null, wins) / grossWin : null;
    const overnight = n ? tr.filter(t => t.openT != null && t.closeT != null && Math.floor(t.openT / DAY) !== Math.floor(t.closeT / DAY)).length / n : 0;
    const holdMs = n ? mean(tr.map(t => (t.closeT != null && t.openT != null ? t.closeT - t.openT : 0))) : null;
    const rs = tr.filter(t => t.r != null).map(t => t.r);
    const net = tr.reduce((s, t) => s + t.net, 0);
    return {
      n, net: r4(net / initial), staticDD: r4(staticDD), giveback: r4(giveback), worstDay: r4(worstDay),
      slRate: n ? r4(withSL / n) : null, maxRisk: r4(maxRisk), avgRisk: r4(avgRisk), riskCV: r4(riskCV),
      bestShare: r4(bestShare), overnight: r4(overnight), holdMs: holdMs == null ? null : Math.round(holdMs),
      avgR: r4(mean(rs)), winRate: n ? r4(wins.length / n) : null,
      progress: o.target ? r4((net / initial) / o.target) : null,
      breach: !!o.breach
    };
  }

  /* 0–100 puan. Parçalar: disiplin 35, risk kontrolü 30, sonuç 20, tutarlılık 15 */
  const LEVELS = [['bronz', 0], ['gumus', 40], ['altin', 60], ['platin', 80]];
  function level(total) {
    let i = 0;
    for (let j = 0; j < LEVELS.length; j++) if (total >= LEVELS[j][1]) i = j;
    const next = LEVELS[i + 1];
    return { id: LEVELS[i][0], next: next ? next[0] : null, toNext: next ? next[1] - total : 0 };
  }
  function score(m) {
    if (!m || !m.n) return null;
    const disc = 15 * (m.slRate || 0) + 10 * (m.maxRisk == null ? 0 : lin(m.maxRisk, 0.03, 0.01)) + (m.breach ? 0 : 10);
    const risk = 15 * lin(m.giveback, 0.10, 0.02) + 15 * lin(m.worstDay, 0.05, 0.01);
    const res = 12 * clamp(m.progress == null ? 0 : m.progress, 0, 1) + 8 * (m.avgR == null ? 0 : lin(m.avgR, -0.5, 1));
    const cons = 5 * clamp(m.n / 10, 0, 1) + 5 * (m.bestShare == null ? 0.5 : lin(m.bestShare, 0.9, 0.4)) + 5 * (m.riskCV == null ? 0.5 : lin(m.riskCV, 1, 0.25));
    const parts = { disc: Math.round(disc), risk: Math.round(risk), res: Math.round(res), cons: Math.round(cons) };
    const total = Math.max(0, Math.min(100, parts.disc + parts.risk + parts.res + parts.cons));
    return Object.assign({ total, parts, max: { disc: 35, risk: 30, res: 20, cons: 15 } }, level(total));
  }

  /* Birden çok oturumun ölçülerini birleştir (sınır türü kararlarında en kötü değer, alışkanlıklarda ortalama) */
  function profile(list) {
    const ms = (list || []).filter(m => m && m.n > 0);
    const N = ms.reduce((s, m) => s + m.n, 0);
    if (!ms.length) return { sessions: 0, trades: 0 };
    const w = f => ms.reduce((s, m) => s + (m[f] == null ? 0 : m[f] * m.n), 0) / Math.max(1, ms.reduce((s, m) => s + (m[f] == null ? 0 : m.n), 0));
    const mx = f => { const v = ms.map(m => m[f]).filter(x => x != null); return v.length ? Math.max.apply(null, v) : null; };
    const has = f => ms.some(m => m[f] != null);
    return {
      sessions: ms.length, trades: N,
      giveback: mx('giveback'), staticDD: mx('staticDD'), worstDay: mx('worstDay'), maxRisk: mx('maxRisk'),
      slRate: w('slRate'), overnight: w('overnight'), holdMs: has('holdMs') ? w('holdMs') : null,
      bestShare: has('bestShare') ? w('bestShare') : null,
      netAvg: mean(ms.map(m => m.net || 0)), bestProgress: mx('progress')
    };
  }

  /* Program türü uyumu: [{k: çeviri anahtarı, p: parametreler}] + gelişim önerileri. Firma adı yok. */
  const MIN_FIT_TRADES = 5;
  function fit(pr) {
    const out = { ok: false, items: [], tips: [], sessions: pr.sessions || 0, trades: pr.trades || 0 };
    if (!pr.trades || pr.trades < MIN_FIT_TRADES) return out;
    out.ok = true;
    const I = (k, p) => out.items.push({ k, p: p || {} });
    const Tp = (k, p) => out.tips.push({ k, p: p || {} });
    // 1) toplam zarar limiti türü
    if (pr.giveback >= 0.04 && pr.giveback > pr.staticDD + 0.015) I('fit.ddStatic', { g: pr.giveback });
    else if (pr.giveback < 0.04) I('fit.ddTrail', { g: pr.giveback });
    else I('fit.ddStatic2', { g: pr.giveback });
    // 2) günlük zarar limiti
    if (pr.worstDay <= 0.03) I('fit.dayTight', { d: pr.worstDay });
    else if (pr.worstDay <= 0.05) I('fit.dayStd', { d: pr.worstDay });
    else { I('fit.dayWide', { d: pr.worstDay }); Tp('tip.day', { d: pr.worstDay }); }
    // 3) aşama sayısı ve süre
    if (pr.bestProgress != null && pr.bestProgress >= 1 && pr.staticDD < 0.05) I('fit.step1');
    else if (pr.netAvg > 0) I('fit.step2');
    else { I('fit.noTime'); Tp('tip.profit'); }
    // 4) pozisyon tutma tarzı
    if (pr.overnight >= 0.3) I('fit.swing', { o: pr.overnight });
    else I('fit.intraday', { h: pr.holdMs });
    // 5) stop-loss alışkanlığı
    if (pr.slRate >= 0.999) I('fit.slReq');
    else Tp('tip.sl', { s: 1 - pr.slRate });
    // 6) işlem başı risk
    if (pr.maxRisk != null) {
      if (pr.maxRisk <= 0.0105) I('fit.risk1', { r: pr.maxRisk });
      else if (pr.maxRisk <= 0.0205) I('fit.risk2', { r: pr.maxRisk });
      else Tp('tip.risk', { r: pr.maxRisk });
    }
    // 7) tutarlılık kuralı
    if (pr.bestShare != null) {
      if (pr.bestShare > 0.5) { I('fit.noCons', { s: pr.bestShare }); Tp('tip.cons', { s: pr.bestShare }); }
      else I('fit.cons', { s: pr.bestShare });
    }
    if (pr.giveback >= 0.06) Tp('tip.give', { g: pr.giveback });
    if (out.tips.length < 3 && pr.trades < 20) Tp('tip.more');
    out.tips = out.tips.slice(0, 3);
    return out;
  }

  const api = { metrics, score, level, profile, fit, LEVELS, MIN_FIT_TRADES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ADEval = api;
})(typeof window !== 'undefined' ? window : globalThis);
