/* Altın Düşünce — hakkında sayfası: koşullar ve kurallar koddan okunur, böylece metin ile hesap hep aynı kalır */
(function () {
  'use strict';
  const AD = window.AD, $ = AD.$, t = AD.t, F = AD.fmt;
  const pctS = v => F.pct(v, Math.abs(v * 100 - Math.round(v * 100)) < 1e-9 ? 0 : 1, false);
  function condText(x) {
    const k = x[0], p = x[1];
    if (!p) return t(k);
    if (k === 'cond.balance' || k === 'cond.leverage') return t(k, { v: F.int(p.v) });
    return t(k, { v: F.pct(p.v, 2, false) });
  }
  AD.ready(() => {
    if (window.ADSim) $('#ab-conds').innerHTML = window.ADSim.describe().map(x => '<li>' + AD.esc(condText(x)) + '</li>').join('');
    if (window.ADRules) {
      $('#ab-rules').innerHTML = window.ADRules.SETS.map(s => '<div class="card"><div class="spread"><h3 style="margin:0">' + AD.esc(t('rules.' + s.id)) + '</h3><span class="chip">' + AD.esc(t('rules.' + s.id + '.tag')) + '</span></div>' +
        '<ul class="small muted" style="margin:10px 0 0;padding-inline-start:18px">' + window.ADRules.describe(s).map(x => '<li>' + AD.esc(t(x[0], x[1] ? { v: pctS(x[1].v) } : null)) + '</li>').join('') + '</ul></div>').join('');
    }
  });
})();
