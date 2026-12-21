/* Altın Düşünce — hakkında sayfası: koşullar ve kurallar koddan okunur, böylece metin ile hesap hep aynı kalır */
(function () {
  'use strict';
  const AD = window.AD, $ = AD.$;
  AD.ready(() => {
    if (window.ADSim) $('#ab-conds').innerHTML = window.ADSim.describe().map(x => '<li>' + AD.esc(x) + '</li>').join('');
    if (window.ADRules) {
      $('#ab-rules').innerHTML = window.ADRules.SETS.map(s => '<div class="card"><div class="spread"><h3 style="margin:0">' + AD.esc(s.name) + '</h3><span class="chip">' + AD.esc(s.tag) + '</span></div><ul class="small muted" style="margin:10px 0 0;padding-left:18px">' +
        window.ADRules.describe(s).map(x => '<li>' + AD.esc(x) + '</li>').join('') + '</ul></div>').join('');
    }
  });
})();
