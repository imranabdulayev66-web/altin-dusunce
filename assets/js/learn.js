/* Altın Düşünce — öğrenme merkezi (sözlük) */
(function () {
  'use strict';
  const AD = window.AD, $ = AD.$, t = AD.t;
  let cat = 'tumu', q = '';
  const norm = s => String(s).toLocaleLowerCase(AD.locale || 'tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const g = (id, f) => AD.th('g.' + id + '.' + f);

  function card(x) {
    const vid = (AD.config.videos || {})[x.id];
    const l = g(x.id, 'l'), e = g(x.id, 'e'), m = g(x.id, 'm'), n = g(x.id, 'n');
    // Bu dilde terim açıklaması yoksa metin İngilizce gelir: kartı soldan sağa ve lang="en" yap, kendi dilimizdeki etiketleri ayrı işaretle
    const fb = !AD.own('g.' + x.id + '.t');
    const loc = s => (fb ? '<span lang="' + AD.lang + '" dir="auto">' + s + '</span>' : s);
    return '<article class="card term" id="' + AD.esc(x.id) + '"' + (fb ? ' lang="en" dir="ltr"' : '') + '><span class="chip">' + loc(AD.esc(t('cat.' + x.cat))) + '</span>' +
      '<h3 style="margin-top:10px">' + AD.esc(g(x.id, 't')) + '</h3><p style="margin-bottom:8px">' + AD.esc(g(x.id, 's')) + '</p>' +
      (l ? '<p class="muted" style="margin:0">' + AD.esc(l) + '</p>' : '') +
      (e ? '<div class="ex"><b>' + loc(AD.esc(t('c.example'))) + ':</b> ' + AD.esc(e) + '</div>' : '') +
      (m || n ? '<dl>' + (m ? '<dt>' + loc(AD.esc(t('c.measures'))) + '</dt><dd>' + AD.esc(m) + '</dd>' : '') + (n ? '<dt>' + loc(AD.esc(t('c.notMeasures'))) + '</dt><dd>' + AD.esc(n) + '</dd>' : '') + '</dl>' : '') +
      (vid ? '<p style="margin:12px 0 0"><a class="btn btn-sm btn-glass" href="' + AD.esc(vid) + '" target="_blank" rel="noopener">' + loc(AD.esc(t('learn.video'))) + '</a></p>' : '') +
      '</article>';
  }
  function render() {
    const nq = norm(q);
    const list = AD.glossary.filter(x => (cat === 'tumu' || x.cat === cat) &&
      (!nq || norm(g(x.id, 't') + ' ' + g(x.id, 's') + ' ' + g(x.id, 'l') + ' ' + x.id).indexOf(nq) >= 0));
    $('#g-count').textContent = t(q ? 'learn.found' : 'learn.count', { n: list.length });
    $('#g-list').innerHTML = list.length ? list.map(card).join('') : '<p class="muted">' + AD.esc(t('learn.empty')) + '</p>';
  }
  function renderCats() {
    const cats = [['tumu', t('learn.all')]].concat(AD.glossaryCats.map(k => [k, t('cat.' + k)]));
    $('#g-cats').innerHTML = cats.map(c => '<button type="button" data-cat="' + c[0] + '" aria-pressed="' + (c[0] === cat) + '">' + AD.esc(c[1]) + '</button>').join('');
  }
  function fromHash() {
    const id = decodeURIComponent(location.hash.replace('#', ''));
    if (!id || !AD.glossary.some(x => x.id === id)) return;
    cat = 'tumu'; q = ''; $('#g-search').value = '';
    renderCats(); render();
    const el = document.getElementById(id);
    if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 2600); }
  }
  AD.ready(() => {
    if (!AD.own('g.piyasa.t') && AD.lang !== 'tr') {
      const fb = $('#g-fallback'); if (fb) { fb.textContent = t('learn.fallback'); fb.classList.remove('hide'); }
    }
    renderCats(); render();
    $('#g-cats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; cat = b.dataset.cat; renderCats(); render(); });
    $('#g-search').addEventListener('input', e => { q = e.target.value.trim(); render(); });
    window.addEventListener('hashchange', fromHash);
    fromHash();
  });
})();
