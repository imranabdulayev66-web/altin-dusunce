/* Altın Düşünce — öğrenme merkezi (sözlük) */
(function () {
  'use strict';
  const AD = window.AD, $ = AD.$;
  let cat = 'tumu', q = '';
  const norm = s => String(s).toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  function card(g) {
    const vid = (AD.config.videos || {})[g.id];
    return '<article class="card term" id="' + AD.esc(g.id) + '"><span class="chip">' + AD.esc(AD.glossaryCats[g.cat] || '') + '</span>' +
      '<h3 style="margin-top:10px">' + AD.esc(g.term) + '</h3><p style="margin-bottom:8px">' + AD.esc(g.short) + '</p>' +
      (g.long ? '<p class="muted" style="margin:0">' + AD.esc(g.long) + '</p>' : '') +
      (g.example ? '<div class="ex"><b>Örnek:</b> ' + AD.esc(g.example) + '</div>' : '') +
      (g.measures || g.notMeasures ? '<dl>' + (g.measures ? '<dt>Ne ölçer?</dt><dd>' + AD.esc(g.measures) + '</dd>' : '') +
        (g.notMeasures ? '<dt>Ne ölçmez?</dt><dd>' + AD.esc(g.notMeasures) + '</dd>' : '') + '</dl>' : '') +
      (vid ? '<p style="margin:12px 0 0"><a class="btn btn-sm btn-ghost" href="' + AD.esc(vid) + '" target="_blank" rel="noopener">Bu konunun videosunu izle</a></p>' : '') +
      '</article>';
  }
  function render() {
    const nq = norm(q);
    const list = AD.glossary.filter(g => (cat === 'tumu' || g.cat === cat) &&
      (!nq || norm(g.term + ' ' + g.short + ' ' + (g.long || '') + ' ' + g.id).indexOf(nq) >= 0));
    $('#g-count').textContent = list.length + ' terim' + (q ? ' bulundu' : '');
    $('#g-list').innerHTML = list.length ? list.map(card).join('') : '<p class="muted">Bu aramayla eşleşen terim yok. Başka bir kelime dene.</p>';
  }
  function renderCats() {
    const cats = [['tumu', 'Tümü']].concat(Object.keys(AD.glossaryCats).map(k => [k, AD.glossaryCats[k]]));
    $('#g-cats').innerHTML = cats.map(c => '<button type="button" data-cat="' + c[0] + '" aria-pressed="' + (c[0] === cat) + '">' + AD.esc(c[1]) + '</button>').join('');
  }
  function fromHash() {
    const id = decodeURIComponent(location.hash.replace('#', ''));
    if (!id || !AD.glossary.some(g => g.id === id)) return;
    cat = 'tumu'; q = ''; $('#g-search').value = '';
    renderCats(); render();
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ block: 'start' });
      el.classList.add('hl');
      setTimeout(() => el.classList.remove('hl'), 2600);
    }
  }
  AD.ready(() => {
    renderCats(); render();
    $('#g-cats').addEventListener('click', e => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      cat = b.dataset.cat; renderCats(); render();
    });
    $('#g-search').addEventListener('input', e => { q = e.target.value.trim(); render(); });
    window.addEventListener('hashchange', fromHash);
    fromHash();
  });
})();
