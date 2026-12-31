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
  /* Gizlilik: bu cihazdaki site verilerini sil (yalnızca sitenin "ad." anahtarları; aynı adresteki başka sayfaların verisine dokunulmaz) */
  function clearSiteData() {
    if (!window.confirm(t('priv.confirm') + (AD.owner ? '\n\n' + t('priv.confirmOwn') : ''))) return;
    [window.localStorage, window.sessionStorage].forEach(st => {
      try { for (let i = st.length - 1; i >= 0; i--) { const k = st.key(i); if (k && k.indexOf('ad.') === 0) st.removeItem(k); } } catch (e) { /* izin yok */ }
    });
    try { if (window.caches && caches.keys) caches.keys().then(ks => ks.filter(k => k.indexOf('ad-') === 0).forEach(k => caches.delete(k))); } catch (e) { /* yok */ }
    AD.toast(t('priv.done'));
    setTimeout(() => location.reload(), 900);
  }
  AD.ready(() => {
    const pc = $('#priv-clear'); if (pc) pc.addEventListener('click', clearSiteData);
    const mail = ((window.AD_CONFIG && window.AD_CONFIG.contactEmail) || '').trim(), po = $('#priv-owner');
    if (po && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(mail)) po.insertAdjacentHTML('beforeend', ' ' + AD.esc(t('priv.mail')) + ': <a href="mailto:' + AD.esc(mail) + '">' + AD.esc(mail) + '</a>');
    if (window.ADSim) $('#ab-conds').innerHTML = window.ADSim.describe().map(x => '<li>' + AD.esc(condText(x)) + '</li>').join('');
    if (window.ADRules) {
      $('#ab-rules').innerHTML = window.ADRules.SETS.map(s => '<div class="card"><div class="spread"><h3 style="margin:0">' + AD.esc(t('rules.' + s.id)) + '</h3><span class="chip">' + AD.esc(t('rules.' + s.id + '.tag')) + '</span></div>' +
        '<ul class="small muted" style="margin:10px 0 0;padding-inline-start:18px">' + window.ADRules.describe(s).map(x => '<li>' + AD.esc(t(x[0], x[1] ? { v: pctS(x[1].v) } : null)) + '</li>').join('') + '</ul></div>').join('');
    }
  });
})();
