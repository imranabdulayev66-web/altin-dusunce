/* Altın Düşünce — grafik araçları
   Araç çubuğu (göstergeler, çizimler, geri al, ekran görüntüsü, tam ekran), soldan açılan çizim araçları penceresi ve
   sürüklenebilir favori araç çubuğu, grafik üstü yakınlaştırma düğmeleri,
   ekran üstü gösterge satırları (değer, göster/gizle, ayar, kaldır), yazarak aranan gösterge paneli,
   gösterge ayar penceresi (girdiler, renk, kalınlık, seviyeler). Seçimler cihazda saklanır. */
(function () {
  'use strict';
  const AD = window.AD;
  const T = (k, p) => (AD.t ? AD.t(k, p) : k);
  const IND = () => window.ADInd;
  const esc = s => AD.esc(String(s == null ? '' : s));
  const ICON = {
    ind: '<path d="M3 17l5-6 4 3 6-8 3 3"/><path d="M3 21h18" opacity=".45"/>',
    h: '<path d="M3 12h18"/><circle cx="7" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
    t: '<path d="M4.5 18.5L19.5 5.5"/><circle cx="4.5" cy="18.5" r="2.2" fill="currentColor" stroke="none"/><circle cx="19.5" cy="5.5" r="2.2" fill="currentColor" stroke="none"/>',
    ray: '<path d="M4.5 18.5L21 4"/><circle cx="4.5" cy="18.5" r="2.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
    rect: '<rect x="4" y="6" width="16" height="12" rx="1.5"/>',
    fib: '<path d="M3 5h18M3 9.5h18M3 13h18M3 19h18" /><path d="M5 19L19 5" stroke-dasharray="2 2.5" opacity=".6"/>',
    arrow: '<path d="M5 19L18 6"/><path d="M10 5.5h8.5V14" />',
    txt: '<path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-4"/>',
    clear: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    snap: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    exit: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    zin: '<path d="M12 5v14M5 12h14"/>',
    zout: '<path d="M5 12h14"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
    latest: '<path d="M6 6l6 6-6 6M13 6l6 6-6 6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10.5 10.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.4-1"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevU: '<path d="M6 15l6-6 6 6"/>',
    chevD: '<path d="M6 9l6 6 6-6"/>',
    draw: '<path d="M14.5 4.5l5 5L9 20H4v-5z"/><path d="M12.5 6.5l5 5"/><path d="M15 20h5" opacity=".55"/>',
    ext: '<path d="M2 20.5L22 3.5"/><circle cx="8.5" cy="15" r="2.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="9" r="2.2" fill="currentColor" stroke="none"/>',
    hray: '<path d="M7 12h15"/><circle cx="6" cy="12" r="2.4" fill="currentColor" stroke="none"/>',
    v: '<path d="M12 3v18"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
    cross: '<path d="M12 3v18M3 12h18"/>',
    chan: '<path d="M3 14.5L15 3.5M9 20.5L21 9.5"/><path d="M6 17.5L18 6.5" stroke-dasharray="2 2.6" opacity=".6"/>',
    fibx: '<path d="M3 19.5l4.5-11 4.5 6.5" opacity=".75"/><path d="M13 4.5h8M13 9h8M13 13.5h8M13 19.5h8"/>',
    fibt: '<path d="M4 4v16M6.5 4v16M9 4v16M12.5 4v16M17.5 4v16" stroke-width="1.6"/><path d="M3 20h18" opacity=".45"/>',
    gfan: '<path d="M4 20L20 4"/><path d="M4 20L21 11.5M4 20L12.5 3" opacity=".7"/><path d="M4 20l17-3.5M4 20L7.5 3" opacity=".45"/>',
    gbox: '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/><path d="M3.5 20.5l17-17M3.5 3.5l17 17" opacity=".6"/><path d="M12 3.5v17M3.5 12h17" opacity=".35"/>',
    ew5: '<path d="M2 19.5l4-7 3.5 3L14 4l3 5.5 5-6"/>',
    ew3: '<path d="M3 5l6.5 11 4-5.5L21 20"/>',
    xabcd: '<path d="M3 19L8 5l4 9 4-7.5 5 12.5"/><path d="M3 19l9-5 9 5" opacity=".45"/>',
    ell: '<ellipse cx="12" cy="12" rx="9" ry="6.2"/>',
    tri: '<path d="M12 4.5l8.5 15h-17z"/>',
    brush: '<path d="M3 16.5c2.3-4.3 4.4-4.5 6.2-.6s4.1 3.4 6-1.2 3.9-5.1 5.8-3"/>',
    mup: '<path d="M12 3.5l6.5 7.5h-4v9.5h-5V11h-4z"/>',
    mdn: '<path d="M12 20.5l6.5-7.5h-4V3.5h-5V13h-4z"/>',
    prng: '<path d="M5 3.5h14M5 20.5h14"/><path d="M12 6.5v11M9 9.5l3-3 3 3M9 14.5l3 3 3-3"/>',
    drng: '<path d="M3.5 5v14M20.5 5v14"/><path d="M6.5 12h11M9.5 9l-3 3 3 3M14.5 9l3 3-3 3"/>',
    meas: '<rect x="2.5" y="7" width="19" height="10" rx="1.5"/><path d="M6.5 7v3.5M10 7v2.5M13.5 7v3.5M17 7v2.5"/>',
    long: '<rect x="4" y="3.5" width="16" height="8.5" rx="1.5" fill="rgba(64,222,154,.3)" stroke="none"/><rect x="4" y="12" width="16" height="8.5" rx="1.5" fill="rgba(255,111,111,.24)" stroke="none"/><path d="M4 12h16"/><path d="M9 8.5l3-3 3 3"/>',
    short: '<rect x="4" y="3.5" width="16" height="8.5" rx="1.5" fill="rgba(255,111,111,.24)" stroke="none"/><rect x="4" y="12" width="16" height="8.5" rx="1.5" fill="rgba(64,222,154,.3)" stroke="none"/><path d="M4 12h16"/><path d="M9 15.5l3 3 3-3"/>',
    star: '<path d="M12 3.6l2.55 5.2 5.75.83-4.15 4.05.98 5.72L12 16.7l-5.13 2.7.98-5.72L3.7 9.63l5.75-.83z"/>',
    grip: '<circle cx="9" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.5" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.5" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.5" fill="currentColor" stroke="none"/>',
    magnet: '<path d="M5 4h4.5v7a2.5 2.5 0 0 0 5 0V4H19v7a7 7 0 0 1-14 0z"/><path d="M5 8h4.5M14.5 8H19"/>',
    pin: '<path d="M9 3.5h6l-1 5.5 3.5 3.5h-11L10 9z"/><path d="M12 12.5V21"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.3" fill="currentColor" stroke="none"/>',
    unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.6"/>',
    // sahip modu: zamanı geri alma, fiyat alarmı, çoklu grafik
    history: '<path d="M3.6 12a8.4 8.4 0 1 0 2.5-6"/><path d="M3.2 3.8v4.6h4.6"/><path d="M12 7.6V12l3 2"/>',
    bell: '<path d="M6.2 16.2V11a5.8 5.8 0 0 1 11.6 0v5.2l1.6 2.1H4.6z"/><path d="M10 20.4a2.1 2.1 0 0 0 4 0"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.3"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.3"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.3"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.3"/>',
    play: '<path d="M8 5.6v12.8l10.2-6.4z" fill="currentColor"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13" stroke-width="3"/>',
    stepf: '<path d="M5.5 5.8v12.4l8.6-6.2z" fill="currentColor"/><path d="M18.2 5.6v12.8" stroke-width="2.4"/>',
    stepb: '<path d="M18.5 5.8v12.4l-8.6-6.2z" fill="currentColor"/><path d="M5.8 5.6v12.8" stroke-width="2.4"/>',
    cut: '<circle cx="6.2" cy="6.8" r="2.6"/><circle cx="6.2" cy="17.2" r="2.6"/><path d="M8.4 8.3L20 17.6M8.4 15.7L20 6.4"/>',
    live: '<path d="M4.5 12h11.5"/><path d="M11.5 6.5L17 12l-5.5 5.5"/><path d="M20 5v14"/>',
    // pozisyon hesabı ve demo hesap
    calc: '<rect x="5" y="2.8" width="14" height="18.4" rx="2.2"/><path d="M8.2 6.6h7.6"/><path d="M8.6 11h.01M12 11h.01M15.4 11h.01M8.6 14.4h.01M12 14.4h.01M8.6 17.8h.01M12 17.8h.01" stroke-width="2.6"/><path d="M15.4 14.2v3.8"/>',
    wallet: '<path d="M4.5 7.6V6.8A2.3 2.3 0 0 1 6.8 4.5h9.7v3"/><rect x="3.5" y="7.6" width="17" height="11.9" rx="2.4"/><path d="M15.8 12.4h4.7v3h-4.7a1.5 1.5 0 0 1 0-3z"/>'
  };
  ICON.set = ICON.gear;
  const svg = k => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + '</svg>';
  AD.chartIcon = svg;
  const TOOL_KEY = { h: 'ch.hline', t: 'ch.tline', ray: 'ch.ray', rect: 'ch.rect', fib: 'ch.fib', arrow: 'ch.arrow', txt: 'ch.txt' };
  /* Çizim araçları penceresi: gruplar ve sıra. Adlar: eski araçlarda eski anahtarlar, yenilerde dt.<araç> */
  const DT_GROUPS = [['dt.gLine', ['t', 'ray', 'ext', 'h', 'hray', 'v', 'cross', 'chan']], ['dt.gFib', ['fib', 'fibx', 'fibt']], ['dt.gGann', ['gfan', 'gbox']],
    ['dt.gPat', ['ew5', 'ew3', 'xabcd']], ['dt.gShape', ['rect', 'ell', 'tri', 'brush']], ['dt.gNote', ['txt', 'arrow', 'mup', 'mdn']],
    ['dt.gMeas', ['prng', 'drng', 'meas']], ['dt.gPos', ['long', 'short']]];
  const DT_NAME = { h: 'ch.hline', t: 'ch.tline', ray: 'ch.ray', rect: 'ch.rect', arrow: 'ch.arrow', txt: 'ch.txt' };
  const dtName = k => T(DT_NAME[k] || 'dt.' + k);
  const FAV_KEY = 'ad.dt.fav', FAV_DEF = ['t', 'h', 'fib'];
  const sget = (k, d) => { const v = AD.store ? AD.store.get(k, d) : d; return v == null ? d : v; };
  const sset = (k, v) => { if (AD.store) AD.store.set(k, v); };
  const fine = () => !!(window.matchMedia && matchMedia('(pointer:fine)').matches);
  const PALETTE = ['#eab654', '#ffd166', '#ff9f5a', '#ff6f6f', '#ff7ac0', '#c38bff', '#8fb8ff', '#5ab8ff', '#7fe3b5', '#40de9a', '#c7d0e0', '#ffffff'];
  const MAX_SUB = 6;
  const norm = s => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const tr = (key, fb) => { const v = T(key); return v === key ? fb : v; };
  const fullName = id => tr('ixn.' + id, IND().CAT[id].abbr);
  const plotLabel = pl => (pl.lab && /^(pl|in|hx)\./.test(pl.lab) ? T(pl.lab) : pl.lab || pl.k);
  const optLabel = (inp, v) => (inp.lab === 'src' ? T('src.' + v) : inp.lab === 'anc' ? T('anc.' + v) : inp.lab === 'sty' ? T(v === 'bg' ? 'ix.styBg' : 'ix.styStrip') : v);
  const abbrOf = m => (m.labKey ? T(m.labKey) : m.abbr);
  const plotStyle = (st, pl) => { const s = (st.st && st.st[pl.k]) || {}; return { c: s.c || pl.c, w: s.w || pl.w || 1.5, on: s.on !== false }; };
  const clone = o => JSON.parse(JSON.stringify(o));
  /* Yazılan sayı: "106000", "106.000", "106,000.5", "106.000,5" (dilin ondalık işaretine göre) */
  AD.parseNum = AD.parseNum || function (v) {
    let s = String(v == null ? '' : v).trim().replace(/[\s\u00a0\u202f'$%]/g, '').replace(/[\u2212\u2012\u2013]/g, '-');
    if (!s) return NaN;
    const neg = s[0] === '-'; if (neg) s = s.slice(1);
    const loc = AD.fmtLocale || AD.locale || 'en';
    let dec = '.'; try { dec = new Intl.NumberFormat(loc).format(1.5).replace(/\d/g, '')[0] || '.'; } catch (e) { /* nokta */ }
    if (dec !== '.' && dec !== ',') dec = '.';                      // ör. Arapça ondalık işareti: yazarken nokta ya da virgül kullanılır
    const other = dec === ',' ? '.' : ',';
    const hasD = s.indexOf(dec) >= 0, hasO = s.indexOf(other) >= 0;
    if (hasD && hasO) s = s.lastIndexOf(dec) > s.lastIndexOf(other) ? s.split(other).join('').replace(dec, '.') : s.split(dec).join('').replace(other, '.');
    else if (hasD) s = s.split(dec).length === 2 ? s.replace(dec, '.') : s.split(dec).join('');
    else if (hasO) {                                                 // öbür işaret: binlik ayırıcı mı ondalık mı? ("1.550" binlik, "1550.81" ondalık)
      const parts = s.split(other);
      s = parts.length === 2 && (parts[1].length !== 3 || parts[0].length > 3 || /^0*$/.test(parts[0])) ? parts.join('.') : parts.join('');
    }
    if (!/^\d*\.?\d+$/.test(s)) return NaN;
    return neg ? -s : +s;
  };
  let seq = 0;
  const newId = () => 's' + Date.now().toString(36) + (seq++).toString(36);
  const isSub = s => IND().CAT[s.type] && IND().CAT[s.type].pane === 'sub';

  /* ---------------- gösterge paneli (tek, paylaşılan) ---------------- */
  let lib = null, owner = null, libCat = 'all', toastT = 0;
  function toast(msg) {
    const el = lib && lib.querySelector('.lib-toast'); if (!el) return;
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1600);
  }
  function libSheet() {
    if (lib) return lib;
    const d = document.createElement('dialog');
    d.className = 'sheet side ind-lib'; d.id = 'ind-sheet'; d.setAttribute('aria-labelledby', 'ind-title');
    d.innerHTML = '<div class="sheet-in">' +
      '<div class="sheet-head"><h3 id="ind-title">' + esc(T('ch.ind')) + '</h3><button type="button" class="sheet-close" aria-label="' + esc(T('c.close')) + '">×</button></div>' +
      '<label class="sr" for="ind-q">' + esc(T('ix.search')) + '</label><input id="ind-q" class="lib-q" type="search" autocomplete="off" spellcheck="false" placeholder="' + esc(T('ix.searchPh')) + '">' +
      '<div class="lib-cats" role="group" aria-label="' + esc(T('ix.cats')) + '"></div>' +
      '<div class="lib-active"></div>' +
      '<details class="lib-tpl"><summary><span class="tpl-h">' + esc(T('tp.title')) + '</span><span class="small dim tpl-n"></span></summary><div class="tpl-body"></div></details>' +
      '<h4 class="ind-group lib-all-h"></h4><div class="lib-list"></div>' +
      '<p class="small dim lib-note">' + esc(T('ix.tip')) + ' ' + esc(T('ch.indNote')) + '</p>' +
      '<div class="lib-toast" role="status" aria-live="polite"></div></div>';
    document.body.appendChild(d);
    d.querySelector('.sheet-close').addEventListener('click', () => d.close());
    d.addEventListener('click', e => {
      if (e.target === d) { d.close(); return; }
      const c = e.target.closest('[data-cat]'); if (c) { libCat = c.dataset.cat; renderLib(); return; }
      const add = e.target.closest('[data-add]'); if (add && owner) { owner.add(add.dataset.add); return; }
      const tp = e.target.closest('[data-tact]'); if (tp && owner) { tplAction(tp); return; }
      const act = e.target.closest('[data-lact]'); if (act && owner) {
        const id = act.closest('[data-id]') && act.closest('[data-id]').dataset.id, a = act.dataset.lact;
        if (a === 'eye') owner.toggle(id); else if (a === 'set') owner.openSettings(id); else if (a === 'del') owner.remove(id); else if (a === 'reset') owner.reset();
      }
    });
    d.querySelector('#ind-q').addEventListener('input', () => renderLib());
    d.addEventListener('submit', e => {                              // şablon kaydet
      const f = e.target.closest('.tpl-save'); if (!f || !owner) return;
      e.preventDefault();
      const inp = f.querySelector('input'), list = tplGet();
      if (list.length >= TPL_MAX) { toast(T('tp.full')); return; }
      const cur = owner.list();
      if (!cur.length) { toast(T('ix.none')); return; }
      const name = (inp.value || '').trim().slice(0, 40) || T('tp.def', { n: list.length + 1 });
      list.push({ id: newId(), name, list: cur.map(tplStrip) });
      tplPut(list); inp.value = ''; tplUndo = null;
      renderTpl(); toast(T('tp.saved', { name }));
    });
    lib = d;
    return d;
  }
  /* ---------------- gösterge şablonları: göstergeleri ve ayarlarını bir adla kaydet, tek dokunuşla geri yükle ----------------
     Bütün grafiklerde ortak; bu cihazda saklanır (ad.ind.tpl). Hazır şablonlar da var. */
  const TPL_KEY = 'ad.ind.tpl', TPL_MAX = 20;
  const READY = {
    trend: [{ type: 'vol', p: {} }, { type: 'ema', p: { len: 20 } }, { type: 'ema', p: { len: 50 } }, { type: 'ema', p: { len: 200 } }],
    mom: [{ type: 'vol', p: {} }, { type: 'ema', p: { len: 21 } }, { type: 'rsi', p: {} }, { type: 'macd', p: {} }],
    volat: [{ type: 'vol', p: {} }, { type: 'bb', p: {} }, { type: 'atr', p: {} }],
    clean: [{ type: 'vol', p: {} }]
  };
  let tplUndo = null, tplSure = null, tplSureT = 0;
  const tplStrip = x => { const o = { type: x.type, p: clone(x.p || {}) }; if (x.st && Object.keys(x.st).length) o.st = clone(x.st); if (Array.isArray(x.lv)) o.lv = x.lv.slice(); if (x.hide) o.hide = true; return o; };
  function tplGet() {
    const v = AD.store ? AD.store.get(TPL_KEY, []) : [];
    return (Array.isArray(v) ? v : []).filter(t => t && typeof t.name === 'string' && Array.isArray(t.list)).slice(0, TPL_MAX);
  }
  const tplPut = list => { if (AD.store) AD.store.set(TPL_KEY, list.slice(0, TPL_MAX)); };
  function renderTpl() {
    if (!lib) return;
    const mine = tplGet(), I = IND();
    lib.querySelector('.tpl-n').textContent = mine.length ? ' (' + mine.length + ')' : '';
    const names = l => l.filter(x => I.CAT[x.type]).map(x => I.shortLabel(x.type, I.params(x.type, x.p || {}))).join(' · ');
    const old = lib.querySelector('#tpl-name'), typed = old ? old.value : '';
    lib.querySelector('.tpl-body').innerHTML =
      (tplUndo ? '<div class="tpl-undo" role="status"><span>' + esc(T('tp.applied', { name: tplUndo.name })) + '</span><button type="button" class="link-btn" data-tact="undo">' + esc(T('ch.undo')) + '</button></div>' : '') +
      '<div class="tpl-ready"><span class="small dim">' + esc(T('tp.ready')) + '</span>' +
      Object.keys(READY).map(k => '<button type="button" class="tpl-chip" data-tact="apply" data-tid="b:' + k + '" title="' + esc(names(READY[k])) + '">' + esc(T('tp.' + k)) + '</button>').join('') + '</div>' +
      '<div class="tpl-mine">' + (mine.length ? mine.map(t => '<div class="tpl-row" data-tid="' + esc(t.id) + '"><button type="button" class="tpl-name" data-tact="apply" data-tid="' + esc(t.id) + '"><b>' + esc(t.name) + '</b><span class="small dim">' + esc(names(t.list)) + '</span></button>' +
        '<button type="button" class="ib tpl-del' + (tplSure === t.id ? ' sure' : '') + '" data-tact="del" data-tid="' + esc(t.id) + '" aria-label="' + esc(T('tp.del') + ': ' + t.name) + '">' + (tplSure === t.id ? '<span>' + esc(T('tp.delSure')) + '</span>' : svg('x')) + '</button></div>').join('')
        : '<p class="small muted" style="margin:2px 0 0">' + esc(T('tp.none')) + '</p>') + '</div>' +
      '<form class="tpl-save"><label class="sr" for="tpl-name">' + esc(T('tp.name')) + '</label><input id="tpl-name" type="text" maxlength="40" autocomplete="off" placeholder="' + esc(T('tp.namePh')) + '"><button type="submit" class="btn btn-sm">' + esc(T('tp.save')) + '</button></form>';
    if (typed) lib.querySelector('#tpl-name').value = typed;
  }
  function tplAction(b) {
    const a = b.dataset.tact, id = b.dataset.tid;
    if (a === 'undo') { if (tplUndo) { owner.setList(tplUndo.list); tplUndo = null; renderTpl(); } return; }
    if (a === 'apply') {
      const t = id && id.indexOf('b:') === 0 ? { name: T('tp.' + id.slice(2)), list: READY[id.slice(2)] } : tplGet().find(x => x.id === id);
      if (!t) return;
      tplUndo = { name: t.name, list: owner.list().map(clone) };
      owner.setList(t.list);
      renderTpl();                                                 // "uygulandı · geri al" satırı şablon bölümünde görünür
      return;
    }
    if (a === 'del') {
      clearTimeout(tplSureT);
      if (tplSure !== id) { tplSure = id; renderTpl(); tplSureT = setTimeout(() => { tplSure = null; renderTpl(); }, 3000); return; }   // ikinci dokunuşta siler
      tplSure = null; tplPut(tplGet().filter(x => x.id !== id)); renderTpl();
    }
  }
  function renderLib() {
    if (!lib || !owner) return;
    if (!lib.querySelector('.tpl-save input:focus')) renderTpl();
    const I = IND(), list = owner.list();
    const cats = ['all'].concat(I.CATS);
    lib.querySelector('.lib-cats').innerHTML = cats.map(c => '<button type="button" data-cat="' + c + '" aria-pressed="' + (c === libCat) + '">' + esc(c === 'all' ? T('ix.all') : T('ixc.' + c)) + '</button>').join('');
    lib.querySelector('.lib-active').innerHTML = '<div class="lib-ah"><h4 class="ind-group">' + esc(T('ix.active')) + ' (' + list.length + ')</h4><button type="button" class="link-btn" data-lact="reset">' + esc(T('ix.reset')) + '</button></div>' +
      (list.length ? '<div class="lib-on">' + list.map(s => {
        const m = I.CAT[s.type], c = plotStyle(s, m.plots[0]).c;
        return '<div class="lib-on-row' + (s.hide ? ' off' : '') + '" data-id="' + s.id + '"><span class="sw" style="background:' + c + '"></span><button type="button" class="lib-on-name" data-lact="set"><b>' + esc(I.shortLabel(s.type, s.p)) + '</b><span class="small dim">' + esc(fullName(s.type)) + '</span></button>' +
          '<button type="button" class="ib" data-lact="eye" aria-pressed="' + !s.hide + '" aria-label="' + esc(T(s.hide ? 'ix.show' : 'ix.hide')) + '">' + svg(s.hide ? 'eyeOff' : 'eye') + '</button>' +
          '<button type="button" class="ib" data-lact="set" aria-label="' + esc(T('ix.settings')) + '">' + svg('gear') + '</button>' +
          '<button type="button" class="ib" data-lact="del" aria-label="' + esc(T('ix.remove')) + '">' + svg('x') + '</button></div>';
      }).join('') + '</div>' : '<p class="small muted" style="margin:4px 0 0">' + esc(T('ix.none')) + '</p>');
    const q = norm(lib.querySelector('#ind-q').value.trim());
    const counts = {}; list.forEach(s => { counts[s.type] = (counts[s.type] || 0) + 1; });
    const ids = Object.keys(I.CAT).filter(id => {
      const m = I.CAT[id];
      if (libCat !== 'all' && m.cat !== libCat) return false;
      if (!q) return true;
      const hay = norm(m.abbr + ' ' + abbrOf(m) + ' ' + fullName(id) + ' ' + tr('ixn.' + id, '') + ' ' + T('ixc.' + m.cat) + ' ' + id);
      return q.split(/\s+/).every(w => hay.indexOf(w) >= 0);
    });
    lib.querySelector('.lib-all-h').textContent = T('ix.list') + ' (' + ids.length + ')';
    lib.querySelector('.lib-list').innerHTML = ids.length ? ids.map(id => {
      const m = I.CAT[id];
      return '<button type="button" class="lib-row" data-add="' + id + '"><span class="lib-abbr">' + esc(abbrOf(m)) + '</span><span class="lib-name">' + esc(fullName(id)) +
        (m.by ? '<span class="small dim"> · ' + esc(m.by) + '</span>' : '') + '</span>' + (counts[id] ? '<span class="lib-cnt">×' + counts[id] + '</span>' : '') + '<span class="lib-plus">' + svg('plus') + '</span></button>';
    }).join('') : '<p class="muted small" style="padding:10px 4px">' + esc(T('ix.empty')) + '</p>';
  }

  /* ---------------- ayar penceresi (tek, paylaşılan) ---------------- */
  let setD = null, setCtx = null;
  function setSheet() {
    if (setD) return setD;
    const d = document.createElement('dialog');
    d.className = 'sheet st-sheet'; d.id = 'st-sheet'; d.setAttribute('aria-labelledby', 'st-title');
    document.body.appendChild(d);
    d.addEventListener('click', e => {
      if (e.target === d) { d.close(); return; }
      if (!setCtx) return;
      const { ow, id } = setCtx;
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('sheet-close') || b.dataset.sact === 'done') { d.close(); return; }
      if (b.dataset.sact === 'reset') { ow.resetOne(id); fillSettings(); return; }
      if (b.dataset.sact === 'del') { ow.remove(id); d.close(); return; }
      if (b.dataset.step) {
        const inp = d.querySelector('input[data-k="' + b.dataset.k + '"]'); if (!inp) return;
        const step = +inp.step || 1, v = (+inp.value || 0) + step * +b.dataset.step;
        inp.value = String(Math.round(v * 1000) / 1000); inp.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      if (b.dataset.sw) { ow.style(id, b.dataset.pk, { c: b.dataset.sw }); fillSettings(); return; }
      if (b.dataset.wd) { ow.style(id, b.dataset.pk, { w: +b.dataset.wd }); fillSettings(); return; }
      if (b.dataset.pal) { const box = d.querySelector('.st-pal[data-pk="' + b.dataset.pal + '"]'); if (box) box.hidden = !box.hidden; return; }
    });
    const onChange = e => {
      if (!setCtx) return;
      const { ow, id } = setCtx, el = e.target;
      if (el.dataset.k) {
        const s = ow.get(id); if (!s) return;
        const m = IND().CAT[s.type], inp = m.inputs.find(x => x.k === el.dataset.k); if (!inp) return;
        const v = inp.t === 'bool' ? el.checked : inp.t === 'sel' ? el.value : +el.value;
        const p = Object.assign({}, s.p, { [inp.k]: v });
        ow.update(id, { p: IND().params(s.type, p) });
        if (e.type === 'change' && (inp.t === 'int' || inp.t === 'num')) el.value = String(ow.get(id).p[inp.k]);
        syncTitle();
      } else if (el.dataset.on) ow.style(id, el.dataset.on, { on: el.checked });
      else if (el.dataset.lv != null) {
        const s = ow.get(id), lv = (s.lv || IND().CAT[s.type].levels).slice(), v = +el.value;
        if (isFinite(v)) { lv[+el.dataset.lv] = v; ow.update(id, { lv }); }
      } else if (el.dataset.cc) ow.style(id, el.dataset.cc, { c: el.value });
    };
    d.addEventListener('input', onChange);
    d.addEventListener('change', onChange);
    d.addEventListener('close', () => { if (setCtx) setCtx.ow.save(); setCtx = null; });
    setD = d;
    return d;
  }
  function syncTitle() {
    if (!setD || !setCtx) return;
    const s = setCtx.ow.get(setCtx.id); if (!s) return;
    const el = setD.querySelector('.st-sub'); if (el) el.textContent = IND().shortLabel(s.type, s.p);
  }
  function fillSettings() {
    const d = setD, { ow, id } = setCtx, s = ow.get(id);
    if (!s) { d.close(); return; }
    const I = IND(), m = I.CAT[s.type], q = I.params(s.type, s.p);
    const rows = m.inputs.map(inp => {
      const lid = 'st-' + inp.k, lab = '<label for="' + lid + '">' + esc(T('in.' + inp.k)) + '</label>';
      if (inp.t === 'bool') return '<div class="st-row">' + lab + '<input type="checkbox" class="tg" id="' + lid + '" data-k="' + inp.k + '"' + (q[inp.k] ? ' checked' : '') + '></div>';
      if (inp.t === 'sel') return '<div class="st-row">' + lab + '<select id="' + lid + '" data-k="' + inp.k + '">' + inp.opts.map(v => '<option value="' + esc(v) + '"' + (v === q[inp.k] ? ' selected' : '') + '>' + esc(optLabel(inp, v)) + '</option>').join('') + '</select></div>';
      const step = inp.t === 'int' ? 1 : inp.step || 0.1;
      return '<div class="st-row">' + lab + '<div class="stepper"><button type="button" data-step="-1" data-k="' + inp.k + '" aria-label="−">−</button>' +
        '<input type="number" id="' + lid + '" data-k="' + inp.k + '" inputmode="decimal" min="' + inp.min + '" max="' + inp.max + '" step="' + step + '" value="' + q[inp.k] + '">' +
        '<button type="button" data-step="1" data-k="' + inp.k + '" aria-label="+">+</button></div></div>';
    }).join('');
    const styles = m.plots.map(pl => {
      const st = plotStyle(s, pl);
      return '<div class="st-row st-plot"><label class="st-on"><input type="checkbox" class="tg" data-on="' + pl.k + '"' + (st.on ? ' checked' : '') + '><span>' + esc(plotLabel(pl)) + '</span></label>' +
        '<span class="st-ctl"><button type="button" class="st-color" data-pal="' + pl.k + '" style="background:' + st.c + '" aria-label="' + esc(T('ix.color')) + '"></button>' +
        (pl.t === 'hist' || pl.t === 'sess' ? '' : '<span class="st-w" role="group" aria-label="' + esc(T('ix.width')) + '">' + [1, 1.5, 2, 3].map(w => '<button type="button" data-wd="' + w + '" data-pk="' + pl.k + '" aria-pressed="' + (Math.abs(st.w - w) < 0.01) + '"><i style="height:' + Math.max(1, w) + 'px"></i></button>').join('') + '</span>') +
        '</span></div><div class="st-pal" data-pk="' + pl.k + '" hidden>' + PALETTE.map(c => '<button type="button" data-sw="' + c + '" data-pk="' + pl.k + '" style="background:' + c + '" aria-label="' + c + '"></button>').join('') +
        '<label class="st-custom"><input type="color" data-cc="' + pl.k + '" value="' + (/^#[0-9a-f]{6}$/i.test(st.c) ? st.c : '#eab654') + '"><span>' + esc(T('ix.color')) + '</span></label></div>';
    }).join('');
    const lv = s.lv || m.levels;
    const levels = lv.length ? '<h4 class="ind-group">' + esc(T('ix.levels')) + '</h4><div class="st-lv">' + lv.map((v, i) => '<input type="number" inputmode="decimal" step="any" data-lv="' + i + '" value="' + v + '" aria-label="' + esc(T('ix.levels')) + ' ' + (i + 1) + '">').join('') + '</div>' : '';
    d.innerHTML = '<div class="sheet-in"><div class="sheet-head"><div><h3 id="st-title">' + esc(fullName(s.type)) + (m.help ? ' <button type="button" class="qb" data-x="' + m.help + '" aria-label="' + esc(fullName(s.type)) + ' ?"></button>' : '') + '</h3>' +
      '<div class="st-sub small dim">' + esc(I.shortLabel(s.type, s.p)) + '</div>' + (m.by ? '<div class="small dim">' + esc(T('ix.by', { name: m.by })) + '</div>' : '') + '</div>' +
      '<button type="button" class="sheet-close" aria-label="' + esc(T('c.close')) + '">×</button></div>' +
      (m.kind === 'sess' ? '<p class="small dim st-note">' + esc(T('ix.sessNote')) + '</p>' : '') +
      (rows ? '<h4 class="ind-group">' + esc(T('ix.inputs')) + '</h4><div class="st-list">' + rows + '</div>' : '') +
      '<h4 class="ind-group">' + esc(T('ix.style')) + '</h4><div class="st-list">' + styles + '</div>' + levels +
      '<div class="st-foot"><button type="button" class="btn btn-glass btn-sm" data-sact="reset">' + esc(T('ix.defaults')) + '</button><button type="button" class="btn btn-glass btn-sm st-del" data-sact="del">' + esc(T('ix.remove')) + '</button><span class="grow"></span><button type="button" class="btn btn-sm" data-sact="done">' + esc(T('ix.done')) + '</button></div></div>';
  }
  function openSettings(ow, id) {
    if (!ow.get(id)) return;
    const d = setSheet();
    setCtx = { ow, id };
    fillSettings();
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
  }

  /* ---------------- ekran üstü gösterge satırları ---------------- */
  function legendLayer(chart, ow, wrap) {
    const box = document.createElement('div');
    box.className = 'ch-legend'; box.setAttribute('dir', 'ltr');
    wrap.appendChild(box);
    // çok gösterge varsa satırlar daraltılabilir; telefonda (dar ekranda) kendiliğinden daralmış başlar
    // gösterge satırları bir okla gizlenir (yaygın grafik uygulamalarındaki gibi): kapalıyken yalnızca fiyat satırı ve "˅ 3" düğmesi kalır,
    // alt pencerelerdeki adlar (RSI, MACD…) da gizlenir. Seçim cihazda saklanır (ad.lg.hide); seçilmemişse kalabalıkta kendiliğinden kapanır.
    let sig = '', colPref = AD.store ? AD.store.get('ad.lg.hide', null) : null, room = 1e9, refocus = false;
    // kısa grafikte (yatay telefon) satırlar fiyatların üstünü kapatmasın: sığmıyorsa kendiliğinden daralır
    const ROW = 24;
    const tight = n => room < (n + 2) * ROW, cramped = n => room < (n + 1) * ROW + 10;
    let openNow = false;                                            // bu oturumda elle açıldıysa sıkışık grafikte de açık kalsın
    // kısa grafikte (yatay telefon) satırlar fiyat alanının %42'sinden fazlasını kaplayacaksa gizli başlar
    const heavy = n => wrap.clientHeight < 460 && (n + 2) * ROW > room * 0.42;
    const autoCol = n => n != null && ((n > 3 && wrap.clientWidth < 600) || tight(n) || heavy(n));
    const isCol = n => (n != null && cramped(n) && !openNow) || (colPref == null ? autoCol(n) : !!colPref);
    const row = it => '<div class="lg-row' + (it.hide ? ' off' : '') + '" data-id="' + it.id + '"><button type="button" class="lg-name" data-gact="set" aria-label="' + esc(it.label + ' · ' + T('ix.settings')) + '">' + esc(it.label) + '</button>' +
      '<span class="lg-vals"></span><span class="lg-acts">' +
      '<button type="button" data-gact="eye" aria-label="' + esc(T(it.hide ? 'ix.show' : 'ix.hide')) + '">' + svg(it.hide ? 'eyeOff' : 'eye') + '</button>' +
      '<button type="button" class="hv" data-gact="set" aria-label="' + esc(T('ix.settings')) + '">' + svg('gear') + '</button>' +
      '<button type="button" class="hv" data-gact="del" aria-label="' + esc(T('ix.remove')) + '">' + svg('x') + '</button></span></div>';
    function build(f) {
      const main = f.items.filter(it => it.pane !== 'sub'), total = f.items.length;
      room = f.panes[0] ? f.panes[0].y1 : 1e9;
      const collapsed = total > 0 && isCol(main.length);
      const tog = !total ? '' : collapsed
        ? '<button type="button" class="lg-tog" data-gact="col" aria-expanded="false" aria-label="' + esc(T('ix.lgShow', { n: total })) + '" title="' + esc(T('ix.lgShow', { n: total })) + '">' + svg('chevD') + '<span>' + total + '</span></button>'
        : '<button type="button" class="lg-tog" data-gact="col" aria-expanded="true" aria-label="' + esc(T('ix.lgHide')) + '" title="' + esc(T('ix.lgHide')) + '">' + svg('chevU') + '</button>';
      let html = '<div class="lg-pane lg-main" style="top:4px"><div class="lg-ohlc"><span class="lg-when"></span> <span class="lg-chg"></span> <span class="lg-o"></span></div>' +
        (collapsed ? '' : main.map(row).join('')) + tog + '</div>';
      if (!collapsed) for (const pn of f.panes.slice(1)) {
        const it = f.items.find(x => x.id === pn.id); if (!it || pn.y1 - pn.y0 < 22) continue;
        html += '<div class="lg-pane" style="top:' + (pn.y0 + 2) + 'px">' + row(it) + '</div>';
      }
      box.innerHTML = html;
      if (refocus) { refocus = false; const b = box.querySelector('.lg-tog'); if (b) b.focus(); }
      wrap.dispatchEvent(new Event('ad-legend'));                  // favori çubuğu (yeri saklanmamışsa) gösterge düğmesinin yanına yerleşsin
    }
    chart.o.onFrame = f => {
      if (!f) { box.innerHTML = ''; sig = ''; return; }
      room = f.panes[0] ? f.panes[0].y1 : 1e9;
      const nMain = f.items.filter(it => it.pane !== 'sub').length;
      const s = f.items.map(it => it.id + ':' + it.label + ':' + it.hide + ':' + it.vals.length).join('|') + '#' + f.panes.map(p => Math.round(p.y0) + '-' + Math.round(p.y1)).join(',') + '#' + isCol(nMain) + tight(nMain) + '#' + AD.lang;
      if (s !== sig) { sig = s; build(f); }
      const set = (sel, txt) => { const el = box.querySelector(sel); if (el && el.textContent !== txt) el.textContent = txt; };
      set('.lg-when', f.when);
      const chg = box.querySelector('.lg-chg');
      if (chg) { const t = AD.fmt ? AD.fmt.pct(f.chg) : (f.chg * 100).toFixed(2) + '%'; if (chg.textContent !== t) chg.textContent = t; chg.className = 'lg-chg ' + (f.chg >= 0 ? 'up' : 'down'); }
      set('.lg-o', T('chart.o') + ' ' + f.o + '  ' + T('chart.h') + ' ' + f.h + '  ' + T('chart.l') + ' ' + f.l + '  ' + T('chart.c') + ' ' + f.c);
      for (const it of f.items) {
        const el = box.querySelector('.lg-row[data-id="' + it.id + '"] .lg-vals'); if (!el) continue;
        const html = it.hide ? '' : it.vals.map(v => '<span style="color:' + v.c + '">' + esc(v.s) + '</span>').join(' ');
        if (el._h !== html) { el._h = html; el.innerHTML = html; }
      }
    };
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-gact]'); if (!b) return;
      e.stopPropagation();
      const a = b.dataset.gact;
      if (a === 'col') {
        const f = chart.frame, n = f ? f.items.filter(it => it.pane !== 'sub').length : null;
        colPref = !isCol(n); openNow = !colPref; if (AD.store) AD.store.set('ad.lg.hide', colPref);
        refocus = document.activeElement === b; sig = ''; chart.draw(); return;
      }
      const id = b.closest('[data-id]') && b.closest('[data-id]').dataset.id; if (!id) return;
      if (a === 'set') ow.openSettings(id); else if (a === 'eye') ow.toggle(id); else if (a === 'del') ow.remove(id);
    });
    return { refresh() { sig = ''; chart.draw(); } };
  }

  /* ---------------- Uygulama ayarları: fiyat ölçeği, ızgara, renkler, saat, kayan şerit ----------------
     Bu cihazda saklanır (ad.app.set); grafik görünümüyle ilgili olanlar bütün grafiklere uygulanır. */
  const AS_KEY = 'ad.app.set';
  const AS_DEF = { scale: 's', ymode: 'lin', lastTag: true, countdown: true, grid: true, space: 'm', utc: false, up: '#40de9a', down: '#ff6f6f', ticker: false };
  const UP_SW = ['#40de9a', '#26a69a', '#4da3ff', '#eab654', '#f2f2f2'];
  const DN_SW = ['#ff6f6f', '#ef5350', '#ff9f43', '#c084fc', '#8d8d96'];
  const AS_HEX = /^#[0-9a-fA-F]{6}$/;
  function asGet() {
    const v = Object.assign({}, AS_DEF, (AD.store && AD.store.get(AS_KEY, {})) || {});
    if (['s', 'm', 'l'].indexOf(v.scale) < 0) v.scale = AS_DEF.scale;
    if (['s', 'm', 'l'].indexOf(v.space) < 0) v.space = AS_DEF.space;
    if (['lin', 'log', 'pct'].indexOf(v.ymode) < 0) v.ymode = AS_DEF.ymode;
    if (!AS_HEX.test(v.up)) v.up = AS_DEF.up;
    if (!AS_HEX.test(v.down)) v.down = AS_DEF.down;
    ['lastTag', 'countdown', 'grid', 'utc', 'ticker'].forEach(k => { v[k] = !!v[k]; });
    return v;
  }
  function asApply(v) {
    if (AD.chartPrefs) AD.chartPrefs(v);
    if (document.body) document.body.classList.toggle('show-tick', !!v.ticker);
    try { document.dispatchEvent(new CustomEvent('ad:prefs', { detail: v })); } catch (e) { /* eski tarayıcı */ }
  }
  let asDlg = null;
  const seg = (k, opts, label) => '<div class="seg" role="group" aria-label="' + esc(label) + '">' + opts.map(([v, key]) => '<button type="button" data-k="' + k + '" data-v="' + v + '">' + esc(T(key)) + '</button>').join('') + '</div>';
  const tgl = (k, key) => '<label class="st-row"><span>' + esc(T(key)) + '</span><input type="checkbox" class="tg" data-k="' + k + '"></label>';
  const sws = (k, list, label) => '<div class="sws" role="group" aria-label="' + esc(label) + '">' + list.map(c => '<button type="button" data-k="' + k + '" data-v="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>').join('') + '</div>';
  function asSheet() {
    if (asDlg) return asDlg;
    asDlg = document.createElement('dialog');
    asDlg.className = 'sheet side app-set'; asDlg.id = 'app-sheet'; asDlg.setAttribute('aria-labelledby', 'as-title');
    asDlg.innerHTML = '<div class="sheet-in">' +
      '<div class="sheet-head"><h3 id="as-title">' + esc(T('as.title')) + '</h3><button type="button" class="sheet-close" aria-label="' + esc(T('c.close')) + '">×</button></div>' +
      '<h4 class="as-h">' + esc(T('as.scale')) + '</h4>' +
      '<div class="st-row"><span>' + esc(T('as.size')) + '</span>' + seg('scale', [['s', 'as.s'], ['m', 'as.m'], ['l', 'as.l']], T('as.size')) + '</div>' +
      '<div class="st-row"><span>' + esc(T('as.ymode')) + '</span>' + seg('ymode', [['lin', 'as.lin'], ['log', 'as.log'], ['pct', 'as.pct']], T('as.ymode')) + '</div>' +
      '<p class="small dim as-tip">' + esc(T('as.ymodeTip')) + '</p>' +
      tgl('lastTag', 'as.lastTag') + tgl('countdown', 'as.cd') +
      '<h4 class="as-h">' + esc(T('as.chart')) + '</h4>' +
      tgl('grid', 'as.grid') +
      '<div class="st-row"><span>' + esc(T('as.space')) + '</span>' + seg('space', [['s', 'as.sp1'], ['m', 'as.sp2'], ['l', 'as.sp3']], T('as.space')) + '</div>' +
      '<div class="st-row"><span>' + esc(T('as.time')) + '</span>' + seg('utc', [['0', 'as.local'], ['1', 'as.utc']], T('as.time')) + '</div>' +
      '<div class="st-row"><span>' + esc(T('as.up')) + '</span>' + sws('up', UP_SW, T('as.up')) + '</div>' +
      '<div class="st-row"><span>' + esc(T('as.down')) + '</span>' + sws('down', DN_SW, T('as.down')) + '</div>' +
      '<h4 class="as-h">' + esc(T('as.app')) + '</h4>' +
      tgl('ticker', 'as.ticker') +
      '<p class="small dim as-note">' + esc(T('as.note')) + '</p>' +
      '<div class="st-foot"><button type="button" class="btn btn-glass btn-sm" data-as="reset">' + esc(T('ix.defaults')) + '</button><span class="grow"></span><button type="button" class="btn btn-sm" data-as="done">' + esc(T('ix.done')) + '</button></div>' +
      '</div>';
    document.body.appendChild(asDlg);
    const close = () => asDlg.close();
    asDlg.querySelector('.sheet-close').addEventListener('click', close);
    asDlg.addEventListener('click', e => {
      if (e.target === asDlg) { close(); return; }
      const b = e.target.closest('button[data-k]');
      if (b) { const k = b.dataset.k, v = b.dataset.v; AD.appSettings.set({ [k]: k === 'utc' ? v === '1' : v }); return; }
      const a = e.target.closest('[data-as]');
      if (a && a.dataset.as === 'reset') AD.appSettings.reset();
      else if (a && a.dataset.as === 'done') close();
    });
    asDlg.addEventListener('change', e => { const i = e.target.closest('input[data-k]'); if (i) AD.appSettings.set({ [i.dataset.k]: i.checked }); });
    return asDlg;
  }
  function asRender() {
    if (!asDlg) return;
    const v = asGet();
    asDlg.querySelectorAll('button[data-k]').forEach(b => {
      const k = b.dataset.k, cur = k === 'utc' ? (v.utc ? '1' : '0') : String(v[k]);
      b.setAttribute('aria-pressed', String(cur.toLowerCase() === String(b.dataset.v).toLowerCase()));
    });
    asDlg.querySelectorAll('input[data-k]').forEach(i => { i.checked = !!v[i.dataset.k]; });
  }
  AD.appSettings = {
    get: asGet,
    set(patch) { const v = Object.assign(asGet(), patch || {}); if (AD.store) AD.store.set(AS_KEY, v); const n = asGet(); asApply(n); asRender(); return n; },
    reset() { if (AD.store) AD.store.del(AS_KEY); const n = asGet(); asApply(n); asRender(); return n; },
    open() { const d = asSheet(); asRender(); if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); } }
  };
  if (document.body) document.body.classList.toggle('show-tick', !!asGet().ticker);

  /* ---------------- grafiğe yazı: küçük pencere (ekle / düzenle) ---------------- */
  let txDlg = null, txDone = null;
  function txSheet() {
    if (txDlg) return txDlg;
    txDlg = document.createElement('dialog');
    txDlg.className = 'sheet tx-sheet'; txDlg.id = 'tx-sheet'; txDlg.setAttribute('aria-labelledby', 'tx-title');
    txDlg.innerHTML = '<form class="sheet-in" method="dialog">' +
      '<div class="sheet-head"><h3 id="tx-title"></h3><button type="button" class="sheet-close" aria-label="' + esc(T('c.close')) + '">×</button></div>' +
      '<label class="sr" for="tx-in">' + esc(T('ch.txtPh')) + '</label>' +
      '<textarea id="tx-in" class="tx-in" rows="3" maxlength="160" autocomplete="off" placeholder="' + esc(T('ch.txtPh')) + '"></textarea>' +
      '<div class="st-foot"><button type="button" class="btn btn-glass btn-sm" data-tx="no">' + esc(T('pay.cancel')) + '</button>' +
      '<button type="button" class="btn btn-dark btn-sm tx-rm" data-tx="rm" hidden></button><span class="grow"></span>' +
      '<button type="submit" class="btn btn-sm" data-tx="ok"></button></div></form>';
    document.body.appendChild(txDlg);
    const inp = txDlg.querySelector('#tx-in');
    const fin = ok => { const cb = txDone; txDone = null; if (txDlg.open) txDlg.close(); if (cb) cb(ok === 'rm' ? '' : ok ? inp.value : null); };
    txDlg.querySelector('form').addEventListener('submit', e => { e.preventDefault(); fin(true); });
    txDlg.querySelector('.sheet-close').addEventListener('click', () => fin(false));
    txDlg.querySelector('[data-tx="no"]').addEventListener('click', () => fin(false));
    txDlg.querySelector('[data-tx="rm"]').addEventListener('click', () => fin('rm'));    // metni kaldır (yazı aracında: yazıyı sil)
    txDlg.addEventListener('click', e => { if (e.target === txDlg) fin(false); });
    txDlg.addEventListener('cancel', e => { e.preventDefault(); fin(false); });          // Esc
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); fin(true); } });   // Enter ekler, Shift+Enter yeni satır
    return txDlg;
  }
  /* cur: düzenlenecek yazı (yoksa yeni yazı); done(metin | null). opt.label: çizimin üstündeki metin (boş = metin kalkar) */
  AD.askChartText = function (cur, done, opt) {
    const d = txSheet(), inp = d.querySelector('#tx-in'), lbl = !!(opt && opt.label), has = !!(cur && String(cur).trim());
    if (txDone) { const cb = txDone; txDone = null; cb(null); }
    d.querySelector('#tx-title').textContent = T(lbl ? (has ? 'ch.lblEdit' : 'ch.lblAdd') : cur != null ? 'ch.txtEdit' : 'ch.txtTitle');
    d.querySelector('[data-tx="ok"]').textContent = T(has || (!lbl && cur != null) ? 'tp.save' : 'ch.txtAdd');
    const rm = d.querySelector('[data-tx="rm"]');
    rm.hidden = !has; rm.textContent = T(lbl ? 'ch.lblDel' : 'ch.del');
    inp.value = cur || ''; txDone = done;
    if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
    setTimeout(() => { try { inp.focus(); inp.select(); } catch (e) { /* yok */ } }, 40);
  };

  /* ---------------- pozisyon hesabı: risk / lot penceresi ----------------
     Giriş / stop / hedef (grafikten gelir, elle de yazılır), kasa, risk ($ ya da kasanın %'si) ya da lot, bir lotun kaç birim olduğu.
     Sonuç yazdıkça hesaplanır: lot, pozisyon değeri, stopta kayıp, hedefte kazanç, risk/ödül. Kaydedince çizim güncellenir ve
     ayar sonraki pozisyonların varsayılanı olur. Sahip modunda aynı pencereden demo hesapta işlem açılır. */
  const POS_KEY = 'ad.pos', CS_KEY = 'ad.pos.cs';
  let posDlg = null, posCur = null;
  const LOCF = () => AD.fmtLocale || AD.locale || 'tr-TR';
  const nfx = {};
  const nf = (v, max, min) => { const k = LOCF() + max + '-' + (min || 0); return (nfx[k] || (nfx[k] = new Intl.NumberFormat(LOCF(), { minimumFractionDigits: min || 0, maximumFractionDigits: max }))).format(v); };
  const PX = v => (AD.fmt && AD.fmt.price ? AD.fmt.price(v) : String(v));
  const USD = (v, sign) => { const d = Math.abs(v) >= 1000 ? 0 : 2; return AD.fmt ? (sign ? AD.fmt.usdSigned(v, d) : AD.fmt.usd(v, d)) : (sign && v > 0 ? '+' : '') + '$' + v.toFixed(d); };
  const PCTF = (v, d) => (AD.fmt ? AD.fmt.pct(v, d == null ? 2 : d) : (v * 100).toFixed(2) + '%');
  const LOTF = v => (AD.lotTxt ? AD.lotTxt(v) : nf(v, 4));
  function posSheet() {
    if (posDlg) return posDlg;
    posDlg = document.createElement('dialog');
    posDlg.className = 'sheet pos-sheet'; posDlg.id = 'pos-sheet'; posDlg.setAttribute('aria-labelledby', 'pos-title');
    const fld = (k, key, extra) => '<label class="pos-l"><span>' + esc(T(key)) + '</span><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-p="' + k + '"' + (extra || '') + '></label>';
    posDlg.innerHTML = '<form class="sheet-in" novalidate>' +
      '<div class="sheet-head"><h3 id="pos-title">' + esc(T('pos.title')) + '</h3><button type="button" class="sheet-close" aria-label="' + esc(T('c.close')) + '">×</button></div>' +
      '<p class="pos-side"></p>' +
      '<div class="pos-px">' + fld('e', 'pos.entry') + fld('sl', 'dt.sl') + fld('tp', 'dt.tp') + '</div>' +
      fld('a', 'pos.acc') +
      '<div class="seg pos-mode" role="group" aria-label="' + esc(T('pos.mode')) + '"><button type="button" data-m="r">' + esc(T('pos.mR')) + '</button><button type="button" data-m="q">' + esc(T('pos.mQ')) + '</button></div>' +
      '<div class="pos-row" data-show="r">' + fld('r', 'pos.risk') + '<div class="seg pos-unit" role="group" aria-label="' + esc(T('pos.unit')) + '"><button type="button" data-u="$">$</button><button type="button" data-u="%">%</button></div></div>' +
      '<div class="pos-row" data-show="q">' + fld('q', 'pos.lot') + '</div>' +
      '<label class="pos-l pos-cs"><span class="pos-csl"></span><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-p="cs"></label>' +
      '<div class="pos-out" aria-live="polite"></div>' +
      '<p class="pos-err small" role="alert"></p>' +
      '<p class="small dim pos-note">' + esc(T('pos.note')) + '</p>' +
      '<div class="pos-demo" hidden><b class="pos-dt">' + esc(T('pt.title')) + '</b>' +
        '<div class="seg pos-ex" role="group" aria-label="' + esc(T('pt.exec')) + '"><button type="button" data-x="m">' + esc(T('pt.exM')) + '</button><button type="button" data-x="p">' + esc(T('pt.exP')) + '</button></div>' +
        '<p class="small dim pos-exn"></p>' +
        '<button type="button" class="btn btn-sm pos-go" data-pos="trade"></button></div>' +
      '<div class="st-foot"><button type="button" class="btn btn-glass btn-sm" data-pos="no">' + esc(T('pay.cancel')) + '</button><span class="grow"></span>' +
      '<button type="submit" class="btn btn-sm" data-pos="ok">' + esc(T('tp.save')) + '</button></div></form>';
    document.body.appendChild(posDlg);
    const close = () => { posCur = null; if (posDlg.open) posDlg.close(); };
    posDlg.querySelector('.sheet-close').addEventListener('click', close);
    posDlg.querySelector('[data-pos="no"]').addEventListener('click', close);
    posDlg.addEventListener('click', e => {
      if (e.target === posDlg) { close(); return; }
      const m = e.target.closest('[data-m]'); if (m && posCur) { posCur.m = m.dataset.m; posRender(true); return; }
      const u = e.target.closest('[data-u]'); if (u && posCur) { posCur.u = u.dataset.u; posRender(true); return; }
      const x = e.target.closest('[data-x]'); if (x && posCur) { posCur.ex = x.dataset.x; posRender(false); return; }
      if (e.target.closest('[data-pos="trade"]')) posTrade();
    });
    posDlg.addEventListener('input', () => posRender(false));
    posDlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
    posDlg.querySelector('form').addEventListener('submit', e => { e.preventDefault(); if (posSave()) close(); });
    return posDlg;
  }
  const pIn = k => posDlg.querySelector('[data-p="' + k + '"]');
  // fiyat kutusu açıldığındaki gibi duruyorsa çizimdeki tam fiyat kullanılır (yazıdaki yuvarlama fiyatı değiştirmesin)
  const pNum = k => { const el = pIn(k), o = posCur && posCur.orig && posCur.orig[k]; if (o && el.value === o.t) return o.v; const v = AD.parseNum(el.value); return isFinite(v) ? v : NaN; };
  /* Penceredeki değerler: fiyatlar, hesap ayarı, sonuç ve (varsa) hata */
  function posRead() {
    const c = posCur, e = pNum('e'), sl = pNum('sl'), tp = pNum('tp'), a = pNum('a'), r = pNum('r'), q = pNum('q'), cs = pNum('cs');
    const z = { m: c.m, u: c.u, a: a > 0 ? a : 0, r: r > 0 ? r : 0, q: q > 0 ? q : 0, cs: cs > 0 ? cs : 1 };
    let err = '';
    if (!(e > 0 && sl > 0 && tp > 0)) err = T('pos.errNum');
    else if (!((tp - e) * (e - sl) > 0)) err = T('pos.errSide');
    else if (c.m === 'r' && c.u === '%' && !(z.a > 0)) err = T('pos.errAcc');
    else if (c.m === 'r' && c.u === '%' && z.r > 100) err = T('pos.errPct');
    const s = tp > e ? 1 : -1, pc = err ? null : AD.posCalc(s, e, tp, sl, z);
    return { e, sl, tp, s, z, pc, err };
  }
  function posRender(focus) {
    const c = posCur; if (!c || !posDlg) return;
    posDlg.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === c.m)));
    posDlg.querySelectorAll('[data-u]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.u === c.u)));
    posDlg.querySelectorAll('[data-x]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.x === c.ex)));
    posDlg.querySelectorAll('[data-show]').forEach(el => { el.hidden = el.dataset.show !== c.m; });
    pIn('r').placeholder = c.u === '%' ? '1' : '100';
    const v = posRead(), out = posDlg.querySelector('.pos-out'), errEl = posDlg.querySelector('.pos-err');
    posDlg.querySelector('.pos-side').innerHTML = '<span class="' + (v.s > 0 ? 'up' : 'down') + '">' + (v.s > 0 ? '▲ ' : '▼ ') + esc(T(v.s > 0 ? 'dt.long' : 'dt.short')) + '</span>' + (c.pair ? ' · <b>' + esc(c.pair) + '</b>' : '');
    errEl.textContent = v.err; errEl.hidden = !v.err;
    const pc = v.pc, ok = !!(pc && isFinite(pc.units)), u = c.unit || T('pos.units');
    const row = (k, val, cls) => '<div class="pos-r"><span>' + esc(T(k)) + '</span><b class="num ' + (cls || '') + '">' + val + '</b></div>';
    if (!ok) out.innerHTML = v.err ? '' : '<p class="small dim">' + esc(T('pos.hint')) + '</p>';
    else {
      const acc = v.z.a > 0;
      out.innerHTML = row('pos.lot', esc(LOTF(pc.lots)) + ' <small class="dim">(' + esc(LOTF(pc.units)) + ' ' + esc(u) + ')</small>', 'gold-t') +
        row('pos.value', esc(USD(pc.notional)) + (acc ? ' <small class="dim">· ' + esc(T('pos.lev', { x: nf(pc.lev, 2, 2) })) + '</small>' : '')) +
        row('pos.loss', esc(USD(-pc.risk, true)) + (acc ? ' <small class="dim">(' + esc(PCTF(-pc.rpct)) + ')</small>' : ''), 'down') +
        row('pos.gain', esc(USD(pc.gain, true)) + (acc ? ' <small class="dim">(' + esc(PCTF(pc.gpct)) + ')</small>' : ''), 'up') +
        row('dt.rr', isFinite(pc.rr) ? esc(nf(pc.rr, 2, 2)) : '—');
    }
    // demo hesap (sahip modu): şimdi piyasa fiyatından ya da fiyat girişe gelince
    const dm = posDlg.querySelector('.pos-demo');
    dm.hidden = !c.onTrade;
    if (c.onTrade) {
      const px = c.px(), go = posDlg.querySelector('.pos-go');
      go.className = 'btn btn-sm pos-go ' + (v.s > 0 ? 'btn-up' : 'btn-down');
      go.textContent = T(v.s > 0 ? 'pt.buyN' : 'pt.sellN', { n: ok ? LOTF(pc.lots) : '—' });
      go.disabled = !ok;
      let note = '', bad = false;
      if (isFinite(px) && px > 0) {
        if (c.ex === 'm') {
          // piyasa fiyatından: şimdiki fiyat stop ile hedefin arasında olmalı (yoksa işlem hemen kapanırdı)
          bad = !v.err && !(v.s > 0 ? v.sl < px && px < v.tp : v.sl > px && px > v.tp);
          note = T(bad ? 'pt.errMkt' : 'pt.exMn', { p: PX(px) });
        } else { const lim = v.s > 0 ? v.e < px : v.e > px; note = T(lim ? 'pt.exLim' : 'pt.exStp', { p: isFinite(v.e) ? PX(v.e) : '—' }); }
      }
      const ne = posDlg.querySelector('.pos-exn');
      ne.textContent = note; ne.classList.toggle('pos-bad', bad);
      if (bad) go.disabled = true;
    }
    if (focus) { const f = pIn(c.m === 'q' ? 'q' : 'r'); setTimeout(() => { try { f.focus(); f.select(); } catch (e) { /* yok */ } }, 30); }
  }
  // grafikteki çizime yaz; ayar sonraki pozisyonların varsayılanı olur
  function posSave() {
    const c = posCur; if (!c) return false;
    const v = posRead();
    if (v.err) { const el = posDlg.querySelector('.pos-err'); el.textContent = v.err; el.hidden = false; return false; }
    const j = c.chart.drawings.indexOf(c.d); if (j < 0) return true;      // çizim bu arada silindi
    if (!c.chart.setPos(j, { e: v.e, tp: v.tp, sl: v.sl }, v.z)) { c.chart.draw(); }
    const def = { m: v.z.m, u: v.z.u }; ['a', 'r', 'q'].forEach(k => { if (v.z[k] > 0) def[k] = v.z[k]; });
    sset(POS_KEY, def);
    if (c.unit) { const m = sget(CS_KEY, {}) || {}; if (v.z.cs === 1) delete m[c.unit]; else m[c.unit] = v.z.cs; sset(CS_KEY, m); }
    return true;
  }
  function posTrade() {
    const c = posCur; if (!c || !c.onTrade) return;
    const v = posRead();
    if (v.err || !v.pc || !isFinite(v.pc.units)) return;
    if (!posSave()) return;
    const res = c.onTrade({ side: v.s, e: v.e, sl: v.sl, tp: v.tp, z: v.z, exec: c.ex });
    if (res && res.ok) {
      const j = c.chart.drawings.indexOf(c.d);
      if (j >= 0) { c.chart.select(j); c.chart.deleteSel(); }             // işlem açıldı: grafikte artık işlemin kendi çizgileri var
      posCur = null; posDlg.close();
    } else if (res && res.err) { const el = posDlg.querySelector('.pos-err'); el.textContent = res.err; el.hidden = false; }
  }
  /* chart: grafik, i: pozisyon çiziminin sırası; o: { unit(), onPosTrade(info), livePx() } */
  function posOpen(chart, i, o) {
    const d = chart.drawings[i]; if (!d || (d.type !== 'long' && d.type !== 'short')) return;
    const dlg = posSheet();
    const unit = o.unit ? o.unit() : '', csMap = sget(CS_KEY, {}) || {};
    const z = AD.posNorm(d.z) || AD.posNorm(sget(POS_KEY, null)) || { m: 'r', u: '$' };
    const px = () => { const v = o.livePx ? o.livePx() : null; return isFinite(v) && v > 0 ? v : chart.data.length ? chart.data[chart.data.length - 1].c : NaN; };
    const e = d.pts[0][1], p0 = px();
    posCur = { chart, d, unit, pair: unit ? unit + '/USDT' : '', m: z.m || 'r', u: z.u || '$', onTrade: o.onPosTrade || null, px,
      ex: isFinite(p0) && Math.abs(e - p0) / p0 < 0.001 ? 'm' : 'p' };
    posCur.orig = { e: { v: e, t: PX(e) }, sl: { v: d.pts[2][1], t: PX(d.pts[2][1]) }, tp: { v: d.pts[1][1], t: PX(d.pts[1][1]) } };
    pIn('e').value = posCur.orig.e.t; pIn('sl').value = posCur.orig.sl.t; pIn('tp').value = posCur.orig.tp.t;
    pIn('a').value = z.a ? nf(z.a, 2) : ''; pIn('a').placeholder = '10000';
    pIn('r').value = z.r ? nf(z.r, 2) : '';
    pIn('q').value = z.q ? nf(z.q, 6) : ''; pIn('q').placeholder = '1';
    const cs = d.z && d.z.cs ? d.z.cs : unit && csMap[unit] > 0 ? csMap[unit] : 1;
    pIn('cs').value = nf(cs, 6);
    dlg.querySelector('.pos-csl').textContent = T('pos.cs', { u: unit || T('pos.units') });
    if (!dlg.open) { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); }
    posRender(fine());
  }

  /* ---------------- araç çubuğu + hepsini bağlayan nesne ----------------
     AD.chartTools(chart, { bar, wrap, full, onFull, onDraw, tools, undo, onSnap, storeKey }) */
  AD.chartTools = function (chart, o) {
    o = o || {};
    const KEY = o.storeKey || 'ad.chart.ind';
    const tools = (o.tools || ['h', 't']).filter(k => TOOL_KEY[k]);
    const I = IND();
    let isFull = false;
    const wheel0 = chart.o.wheelZoom;
    // kayıtlı göstergeler (eski açık/kapalı biçimi de taşınır)
    const norm1 = s => ({ id: s.id || newId(), type: s.type, p: I.params(s.type, s.p || {}), st: s.st || {}, lv: Array.isArray(s.lv) ? s.lv.filter(v => isFinite(v)) : undefined, hide: !!s.hide });
    function load() {
      const saved = AD.store ? AD.store.get(KEY, null) : null;
      let list;
      if (saved && saved.v === 2 && Array.isArray(saved.list)) list = saved.list;
      else if (saved && typeof saved === 'object' && !Array.isArray(saved)) list = I.migrate(saved);
      else list = I.DEFAULT_LIST.map(clone);
      return list.filter(s => s && I.CAT[s.type]).map(norm1);
    }
    let studies = load();
    // alt pencerelerin elle ayarlanan yüksekliği (ayırıcıdan sürükleyerek) cihazda saklanır
    chart.o.onPanes = f => { if (AD.store) { AD.store.set(KEY + '.pf', f); save(); } };
    chart.setPaneF(AD.store ? AD.store.get(KEY + '.pf', {}) : {});
    let saveT = 0;
    const save = () => { clearTimeout(saveT); saveT = 0; if (AD.store) AD.store.set(KEY, { v: 2, list: studies }); };
    const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 400); };
    const apply = () => { chart.setStudies(studies); sync(); if (lib && lib.open && owner === api) renderLib(); };

    const bar = o.bar;
    const panelMode = !!(o.panel && o.wrap && AD.DRAW_TOOLS);
    const tb = (act, key, label, extra) => '<button type="button" class="tb" data-act="' + act + '"' + (extra || '') + ' title="' + esc(T(key)) + '" aria-label="' + esc(T(key)) + '">' + svg(act) + (label ? '<span class="tl">' + esc(T(key)) + '</span>' : '') + '</button>';
    bar.classList.add('ch-tools'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', T('ch.tools'));
    bar.innerHTML =
      '<button type="button" class="tb" data-act="ind" aria-haspopup="dialog">' + svg('ind') + '<span>' + esc(T('ch.ind')) + '</span><b class="cnt"></b></button>' +
      (panelMode
        ? '<button type="button" class="tb dt-btn" data-act="draw" aria-expanded="false" title="' + esc(T('dt.title')) + '"><i class="dt-bi">' + svg('draw') + '</i><span class="dt-bl">' + esc(T('dt.btn')) + '</span></button>'
        : tools.map(k => tb(k, TOOL_KEY[k], k === 'h' || k === 't', ' aria-pressed="false"')).join('')) +
      (o.undo ? tb('undo', 'ch.undo') : '') +
      tb('clear', 'ch.clear') +
      (o.extra || []).map(x => '<button type="button" class="tb tb-x" data-act="x-' + esc(x.act) + '" aria-pressed="false" title="' + esc(x.title) + '" aria-label="' + esc(x.title) + '">' + svg(x.icon) + '</button>').join('') +
      '<span class="grow"></span>' +
      (o.onSnap ? tb('snap', 'ch.snap') : '') +
      (o.onSettings ? tb('set', 'as.btn', false, ' aria-haspopup="dialog"') : '') +
      '<button type="button" class="tb" data-act="full" aria-pressed="false" title="' + esc(T('ch.full')) + '" aria-label="' + esc(T('ch.full')) + '">' + svg('full') + '<span class="tl fl">' + esc(T('ch.full')) + '</span></button>';
    // araç seçiliyken açıklama yazısı çıkmaz. Dokunmatik ekranda sağ tuş olmadığı için yalnızca küçük bir düğme:
    // aracın simgesi ve ×, basınca araç bırakılır (fareyle sağ tuş ya da Esc aynı işi yapar). Düğme yakınlaştırma
    // düğmelerinin yanında durur: grafiğin ortasında çizilecek yeri kapatmaz.
    const COARSE = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
    const hint = document.createElement('div');
    hint.className = 'ch-hint ch-chip'; hint.hidden = true;
    hint.innerHTML = '<span class="hi" aria-hidden="true"></span>' +
      '<button type="button" class="hx" title="' + esc(T('dt.cancel')) + '" aria-label="' + esc(T('dt.cancel')) + '">' + svg('x') + '</button>';
    if (o.wrap) o.wrap.appendChild(hint); else bar.insertAdjacentElement('afterend', hint);
    const hIc = hint.querySelector('.hi'), hX = hint.querySelector('.hx');
    const setChip = tl => {
      const on = !!tl && (COARSE || !!chart.lastTouch);
      hint.hidden = !on; if (!on) return;
      hIc.innerHTML = ICON[tl] ? svg(tl) : '';
      hX.setAttribute('aria-label', T('dt.cancel') + ': ' + dtName(tl));
    };
    hX.addEventListener('click', () => chart.setTool(null));
    const $b = a => bar.querySelector('[data-act="' + a + '"]');
    // tuvalin üstünde yakınlaştırma düğmeleri ve kısa bildirim
    let zoomBox = null, toastEl = null, toastT2 = 0, toastAt = 0, drBar = null, selI = -1, drSet = null, setFor = -1, setUndo = false, barXY = null, selBox = null;
    if (o.wrap) {
      zoomBox = document.createElement('div');
      zoomBox.className = 'ch-zoom'; zoomBox.setAttribute('role', 'group'); zoomBox.setAttribute('aria-label', T('ch.zoomGroup'));
      zoomBox.innerHTML = [['zout', 'ch.zout'], ['zin', 'ch.zin'], ['reset', 'ch.reset'], ['latest', 'ch.latest']]
        .map(([k, key]) => '<button type="button" data-z="' + k + '" title="' + esc(T(key)) + '" aria-label="' + esc(T(key)) + '"' + (k === 'latest' ? ' hidden' : '') + '>' + svg(k) + '</button>').join('');
      o.wrap.appendChild(zoomBox);
      zoomBox.appendChild(hint);
      zoomBox.addEventListener('click', e => {
        const b = e.target.closest('[data-z]'); if (!b) return;
        const z = b.dataset.z;
        if (z === 'zin') chart.zoom(1.25); else if (z === 'zout') chart.zoom(0.8);
        else if (z === 'reset') chart.resetView(); else if (z === 'latest') chart.scrollToLatest();
      });
      toastEl = document.createElement('div'); toastEl.className = 'ch-toast'; toastEl.setAttribute('aria-hidden', 'true');
      o.wrap.appendChild(toastEl);
      // seçili çizimin üstünde küçük çubuk: ayarlar, kilit, (yazıda) düzenle, sil
      drBar = document.createElement('div');
      drBar.className = 'dr-bar'; drBar.hidden = true; drBar.setAttribute('role', 'toolbar'); drBar.setAttribute('aria-label', T('ch.selBar'));
      const ib = (k, ic, key, extra) => '<button type="button" data-dr="' + k + '" class="dr-ic' + (k === 'edit' ? ' dr-edit' : '') + '"' + (extra || '') + ' title="' + esc(T(key)) + '" aria-label="' + esc(T(key)) + '">' + svg(ic) + '</button>';
      drBar.innerHTML = (o.onLineAlarm ? ib('alarm', 'bell', 'al.fromLine', ' hidden') : '') +
        ib('calc', 'calc', 'pos.title', ' hidden aria-haspopup="dialog"') +
        ib('set', 'gear', 'dt.set', ' aria-expanded="false" aria-haspopup="true"') + ib('lock', 'unlock', 'dt.lock', ' aria-pressed="false"') + ib('edit', 'edit', 'ch.txtEdit', ' hidden') +
        '<button type="button" data-dr="del" class="dr-del" title="' + esc(T('ch.delSel')) + '" aria-label="' + esc(T('ch.delSel')) + '">' + svg('clear') + '<span>' + esc(T('ch.del')) + '</span></button>';
      o.wrap.appendChild(drBar);
      drBar.addEventListener('click', e => {
        const b = e.target.closest('[data-dr]'); if (!b || chart.sel < 0) return;
        const k = b.dataset.dr, i = chart.sel, d = chart.drawings[i];
        if (k === 'del') { closeSet(); chart.deleteSel(); }
        else if (k === 'edit') { closeSet(); chart.o.onEditText(i); }
        else if (k === 'calc') { closeSet(); openPos(i); }
        else if (k === 'lock' && d) { const on = !d.lk; chart.setLock(i, on); say(T(on ? 'dt.locked' : 'dt.unlocked')); }
        else if (k === 'set') { if (setFor === i) closeSet(); else openSet(i); }
        else if (k === 'alarm' && d && o.onLineAlarm) { closeSet(); o.onLineAlarm(d.pts[0][1]); }   // yatay çizginin fiyatına alarm (sahip modu)
      });
      // çizim ayarları penceresi
      drSet = document.createElement('div');
      drSet.className = 'dr-set'; drSet.hidden = true; drSet.setAttribute('role', 'dialog'); drSet.setAttribute('aria-label', T('dt.set'));
      o.wrap.appendChild(drSet);
      drSet.addEventListener('click', e => {
        const b = e.target.closest('[data-st]'); if (!b || setFor < 0) return;
        const k = b.dataset.st, v = b.dataset.v;
        if (k === 'c') setSty({ c: v || null }, true);
        else if (k === 'w') setSty({ w: +v });
        else if (k === 'ls') setSty({ ls: v === 's' ? null : v });
        else if (k === 'ts') setSty({ ts: +v === 2 ? null : +v });
      });
      drSet.addEventListener('input', e => {
        const t = e.target; if (setFor < 0) return;
        if (t.matches('[data-st="op"]')) { setSty({ op: 1 - (+t.value) / 100 }); const n = drSet.querySelector('.ds-op b'); if (n) n.textContent = t.value + '%'; }
        else if (t.matches('[data-st="cc"]')) setSty({ c: t.value }, true);
      });
      document.addEventListener('pointerdown', e => { if (setFor >= 0 && !drSet.contains(e.target) && !drBar.contains(e.target)) closeSet(); }, true);
    }
    /* ---- çizim ayarları: renk, ton (koyu–açık), saydamlık, kalınlık, çizgi türü. Son seçilen görünüş o aracın varsayılanı olur. ---- */
    const STY_KEY = 'ad.dt.sty';
    const SW = ['#eab654', '#ffd166', '#f4f6fb', '#8fd3ff', '#5b8cff', '#c9a7ff', '#40de9a', '#ff6f6f', '#ff9f5a', '#8d99af'];
    const LINE_T = { txt: 0, mup: 0, mdn: 0, brush: 1 };              // 0: yalnızca renk; 1: renk + kalınlık; yoksa hepsi
    const defSty = (() => { try { const v = JSON.parse(localStorage.getItem(STY_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
    if (chart.setDefStyle) chart.setDefStyle(defSty);
    const hx2 = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    const toHex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
    const toHsl = c => {
      const [r, g, b] = hx2(c).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn;
      if (!dd) return [0, 0, l];
      const sat = dd / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4;
      return [(h * 60 + 360) % 360, sat, l];
    };
    const fromHsl = (h, sat, l) => {
      const c = (1 - Math.abs(2 * l - 1)) * sat, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
      const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
      return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
    };
    const shades = c => { const [h, sat] = toHsl(c); return [0.3, 0.42, 0.56, 0.7, 0.84].map(l => fromHsl(h, Math.max(sat, 0.04), l)); };
    const curCol = d => d.c || (AD.drawColor ? AD.drawColor(d.type) : '#eab654');
    function setSty(patch, rebuild) {
      const i = setFor, d = chart.drawings[i]; if (!d) return;
      chart.setStyle(i, patch, !setUndo); setUndo = true;
      const st = {}; ['c', 'op', 'w', 'ls', 'ts'].forEach(k => { if (d[k] != null) st[k] = d[k]; });
      if (Object.keys(st).length) defSty[d.type] = st; else delete defSty[d.type];
      try { localStorage.setItem(STY_KEY, JSON.stringify(defSty)); } catch (e) { /* yok */ }
      if (chart.setDefStyle) chart.setDefStyle(defSty);
      if (rebuild) fillSet(); else markSet();
    }
    function fillSet() {
      const d = chart.drawings[setFor]; if (!d || !drSet) return;
      const mode = LINE_T[d.type] != null ? LINE_T[d.type] : 2, col = curCol(d), def = AD.drawColor ? AD.drawColor(d.type) : '#eab654';
      const sw = (c, key, cls) => '<button type="button" class="ds-sw' + (cls || '') + '" data-st="c" data-v="' + (key === 'dt.defColor' ? '' : c) + '" style="--c:' + c + '" title="' + esc(key ? T(key) : c) + '" aria-label="' + esc(key ? T(key) : c) + '"></button>';
      const op = Math.round((1 - (d.op != null ? d.op : 1)) * 100);
      let h = '<div class="ds-row"><span class="ds-l">' + esc(T('dt.color')) + '</span><div class="ds-sws">' + sw(def, 'dt.defColor', ' ds-def') + SW.map(c => sw(c)).join('') +
        '<label class="ds-cc" title="' + esc(T('dt.custom')) + '"><input type="color" data-st="cc" value="' + col + '" aria-label="' + esc(T('dt.custom')) + '"><span>+</span></label></div></div>';
      h += '<div class="ds-row"><span class="ds-l">' + esc(T('dt.shade')) + '</span><div class="ds-sws ds-tone">' + shades(col).map(c => sw(c)).join('') + '</div></div>';
      h += '<div class="ds-row ds-op"><span class="ds-l">' + esc(T('dt.alpha')) + ' <b>' + op + '%</b></span><input type="range" min="0" max="90" step="5" value="' + op + '" data-st="op" aria-label="' + esc(T('dt.alpha')) + '"></div>';
      if (mode >= 1) h += '<div class="ds-row"><span class="ds-l">' + esc(T('dt.width')) + '</span><div class="ds-seg">' + [1, 2, 3, 4].map(n => '<button type="button" data-st="w" data-v="' + n + '" aria-label="' + esc(T('dt.width') + ' ' + n) + '"><i style="height:' + n + 'px"></i></button>').join('') + '</div></div>';
      if (mode >= 2) h += '<div class="ds-row"><span class="ds-l">' + esc(T('dt.style')) + '</span><div class="ds-seg">' + [['s', 'dt.solid'], ['d', 'dt.dashed'], ['p', 'dt.dotted']].map(([v, k]) => '<button type="button" data-st="ls" data-v="' + v + '" title="' + esc(T(k)) + '" aria-label="' + esc(T(k)) + '"><i class="ls-' + v + '"></i></button>').join('') + '</div></div>';
      // yazı boyutu: yazı aracında ve metni olan çizimlerde
      if (d.type === 'txt' || (d.s && AD.DRAW_LABEL && AD.DRAW_LABEL[d.type])) h += '<div class="ds-row"><span class="ds-l">' + esc(T('dt.tsize')) + '</span><div class="ds-seg ds-ts">' +
        [[1, 'dt.tsS'], [2, 'dt.tsM'], [3, 'dt.tsL']].map(([v, k]) => '<button type="button" data-st="ts" data-v="' + v + '" title="' + esc(T(k)) + '" aria-label="' + esc(T(k)) + '"><i class="ts-' + v + '">A</i></button>').join('') + '</div></div>';
      drSet.innerHTML = h; markSet();
    }
    function markSet() {
      const d = chart.drawings[setFor]; if (!d || !drSet) return;
      const col = curCol(d).toLowerCase();
      drSet.querySelectorAll('[data-st="c"]').forEach(b => { const v = b.dataset.v; b.setAttribute('aria-pressed', String(v ? v.toLowerCase() === col && !!d.c : !d.c)); });
      drSet.querySelectorAll('[data-st="w"]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === d.w)));
      drSet.querySelectorAll('[data-st="ls"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === (d.ls || 's'))));
      drSet.querySelectorAll('[data-st="ts"]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.v === (d.ts || 2))));
      const cc = drSet.querySelector('[data-st="cc"]'); if (cc && document.activeElement !== cc) cc.value = col;
    }
    // ayar penceresinin yeri: renk değişirken çizim görünsün diye önce çizimi örtmeyen bir yer (sağı, solu, altı, üstü); yer yoksa çubuğun altı
    function placeSet() {
      if (!drSet || drSet.hidden || !barXY || !o.wrap) return;
      drSet.style.maxHeight = '';
      const W = o.wrap.clientWidth, H = o.wrap.clientHeight, pw = drSet.offsetWidth || 260, ph = drSet.offsetHeight || 200, g = 12;
      const cx = barXY.x + barXY.w / 2, b = selBox;
      const cy = y => Math.max(2, Math.min(H - ph - 2, y)), cxx = x => Math.max(4, Math.min(W - pw - 4, x));
      const hitsBar = (x, y) => x < barXY.x + barXY.w && x + pw > barXY.x && y < barXY.y + barXY.h && y + ph > barXY.y;
      const C = [];
      if (b) {
        C.push([b.x1 + g, cy(Math.min(b.y0, barXY.y))], [b.x0 - g - pw, cy(Math.min(b.y0, barXY.y))]);
        C.push([cxx(cx - pw / 2), Math.max(b.y1, barXY.y + barXY.h) + g], [cxx(cx - pw / 2), Math.min(b.y0, barXY.y) - g - ph]);
      }
      let at = C.find(([x, y]) => x >= 4 && x + pw <= W - 4 && y >= 2 && y + ph <= H - 2 && !hitsBar(x, y));
      if (!at) {
        // çubuğun altı ya da üstü; ikisine de sığmıyorsa geniş olan yanda kendi içinde kayar (çubuğu örtmez)
        const top0 = barXY.y + barXY.h + 6, below = H - top0 - 2, above = barXY.y - 8;
        let y = top0, mh = 0;
        if (below >= ph) y = top0;
        else if (above >= ph) y = barXY.y - 6 - ph;
        else if (below >= above) mh = Math.max(150, below);
        else { mh = Math.max(150, above); y = Math.max(2, barXY.y - 6 - mh); }
        if (mh) drSet.style.maxHeight = mh + 'px';
        at = [cxx(cx - pw / 2), y];
      }
      drSet.style.transform = 'translate(' + Math.round(at[0]) + 'px,' + Math.round(at[1]) + 'px)';
    }
    function openSet(i) {
      if (!drSet) return;
      setFor = i; setUndo = false; drSet.hidden = false; fillSet(); placeSet();
      drBar.querySelector('[data-dr="set"]').setAttribute('aria-expanded', 'true');
    }
    // pozisyon hesabı: bir lotun birimi sembole göre saklanır (ör. 1 lot = 100 PAXG)
    function csFor() { const u = o.unit ? o.unit() : '', m = sget(CS_KEY, {}) || {}; return u && m[u] > 0 ? m[u] : 1; }
    function openPos(i) { posOpen(chart, i, o); }
    function closeSet() {
      if (!drSet || setFor < 0) return;
      setFor = -1; drSet.hidden = true; drSet.innerHTML = '';
      drBar.querySelector('[data-dr="set"]').setAttribute('aria-expanded', 'false');
    }
    const say = msg => {
      if (!toastEl) return;
      toastEl.textContent = msg; toastEl.classList.add('show');
      clearTimeout(toastT2); toastT2 = setTimeout(() => toastEl.classList.remove('show'), 1700);
    };
    /* ---- Çizim araçları penceresi: grafiğin solundan açılır; bütün araçlar adlarıyla, gruplar hâlinde.
       Yıldızlanan araçlar küçük bir favori çubuğunda toplanır: çubuk araç satırında durur, tutamağından sürüklenip kartın
       istediğin yerine bırakılır (yeri normal ve tam ekran için ayrı saklanır; araç satırının üstüne bırakınca ya da
       tutamağa çift dokununca yeniden satıra oturur). ---- */
    let dt = null;
    if (panelMode) dt = (function () {
      const ALL = DT_GROUPS.reduce((a, g) => a.concat(g[1]), []).filter(k => AD.DRAW_TOOLS[k] != null);
      const card = o.full || o.wrap, btn = $b('draw'), pid = 'dtp-' + (bar.id || 'x'), POS_KEY = 'ad.dt.pos.' + (bar.id || 'x');
      // seçince açık kalsın: kayıt yoksa geniş grafikte açık kalır, dar ekranda (telefon) araç seçilince kapanır
      let pinned = sget('ad.dt.pin', null);
      const isPinned = () => (pinned == null ? o.wrap.clientWidth >= 900 : !!pinned);
      let favs = (() => { const v = sget(FAV_KEY, null); return Array.isArray(v) ? ALL.filter(k => v.indexOf(k) >= 0) : FAV_DEF.slice(); })();
      let pos = (() => { const v = sget(POS_KEY, null); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; })();
      let open = false;
      btn.setAttribute('aria-controls', pid);
      const panel = document.createElement('div');
      panel.className = 'dt-panel'; panel.id = pid; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', T('dt.title'));
      panel.innerHTML =
        '<div class="dt-head"><b class="dt-title">' + esc(T('dt.title')) + '</b>' +
          '<button type="button" class="dt-ib" data-dtp="pin" aria-pressed="false" title="' + esc(T('dt.pin')) + '" aria-label="' + esc(T('dt.pin')) + '">' + svg('pin') + '</button>' +
          '<button type="button" class="dt-ib" data-dtp="x" title="' + esc(T('c.close')) + '" aria-label="' + esc(T('c.close')) + '">' + svg('x') + '</button></div>' +
        '<div class="dt-body">' + DT_GROUPS.map(([gk, ks]) => '<div class="dt-grp" role="group" aria-label="' + esc(T(gk)) + '"><h4 aria-hidden="true">' + esc(T(gk)) + '</h4>' +
          ks.filter(k => ALL.indexOf(k) >= 0).map(k => '<div class="dt-row"><button type="button" class="dt-pick" data-pick="' + k + '" aria-pressed="false"><i class="dt-i">' + svg(k) + '</i><span>' + esc(dtName(k)) + '</span></button>' +
            '<button type="button" class="dt-star" data-star="' + k + '">' + svg('star') + '</button></div>').join('') + '</div>').join('') +
          '<p class="dt-note">' + esc(T('dt.note')) + '</p></div>' +
        '<div class="dt-foot">' +
          '<button type="button" class="dt-tg" data-dtp="mag" aria-pressed="false" title="' + esc(T('dt.magnetD')) + '">' + svg('magnet') + '<span>' + esc(T('dt.magnet')) + '</span></button>' +
          '<button type="button" class="dt-tg" data-dtp="hide"></button></div>';
      o.wrap.appendChild(panel);
      const favBar = document.createElement('div');
      favBar.className = 'dt-fav'; favBar.setAttribute('role', 'toolbar'); favBar.setAttribute('aria-label', T('dt.favBar'));
      chart.setMagnet(!!sget('ad.dt.mag', false));

      function setOpen(on) {
        on = !!on; if (on === open) return;
        open = on;
        panel.classList.toggle('open', on);
        btn.setAttribute('aria-expanded', String(on));
        if (on) {
          sync();
          if (fine()) setTimeout(() => { const el = panel.querySelector('.dt-pick[aria-pressed="true"]') || panel.querySelector('.dt-pick'); try { el.focus({ preventScroll: true }); } catch (e) { /* yok */ } }, 40);
        } else if (panel.contains(document.activeElement)) { try { btn.focus({ preventScroll: true }); } catch (e) { /* yok */ } }
      }
      function pick(k) {
        const on = chart.tool !== k;
        chart.setTool(on ? k : null);
        if (on && !isPinned()) setOpen(false);
      }
      function star(k) {
        const had = favs.indexOf(k) >= 0, want = had ? favs.filter(x => x !== k) : favs.concat([k]);
        favs = ALL.filter(x => want.indexOf(x) >= 0);
        sset(FAV_KEY, favs);
        renderFav(); sync();
        say(T(had ? 'dt.favOff' : 'dt.favOn', { name: dtName(k) }));
      }
      function sync() {
        const tl = chart.tool, hid = !!chart.hideDr;
        panel.querySelectorAll('[data-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pick === tl)));
        panel.querySelectorAll('[data-star]').forEach(b => {
          const on = favs.indexOf(b.dataset.star) >= 0, t = T(on ? 'dt.unfav' : 'dt.fav');
          b.classList.toggle('on', on); b.title = t; b.setAttribute('aria-label', t + ' · ' + dtName(b.dataset.star));
        });
        favBar.querySelectorAll('[data-fav]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.fav === tl)));
        panel.querySelector('[data-dtp="pin"]').setAttribute('aria-pressed', String(isPinned()));
        panel.querySelector('[data-dtp="mag"]').setAttribute('aria-pressed', String(!!chart.magnet));
        const hd = panel.querySelector('[data-dtp="hide"]');
        hd.classList.toggle('on', hid);
        hd.innerHTML = svg(hid ? 'eye' : 'eyeOff') + '<span>' + esc(T(hid ? 'dt.show' : 'dt.hide')) + '</span>';
        btn.classList.toggle('on', !!tl); btn.classList.toggle('dr-off', hid);
        const bi = btn.querySelector('.dt-bi'), ik = tl && ICON[tl] ? tl : 'draw';
        if (bi.dataset.k !== ik) { bi.dataset.k = ik; bi.innerHTML = svg(ik); }
      }
      // favori çubuğu: araç satırında ya da kartın üstünde serbest
      const modeK = () => (isFull ? 'f' : 'n');
      function dock() {
        favBar.classList.remove('float', 'drag'); favBar.classList.add('dock');
        favBar.style.left = favBar.style.top = favBar.style.maxWidth = '';
        const g = bar.querySelector('.grow');
        if (favBar.parentNode !== bar || favBar.nextSibling !== g) bar.insertBefore(favBar, g);
      }
      function put(x, y) {                                         // kartın içinde kalacak biçimde yerleştir
        const cw = card.clientWidth, ch = card.clientHeight;
        favBar.style.maxWidth = Math.max(90, cw - 8) + 'px';
        const w = favBar.offsetWidth, h = favBar.offsetHeight;
        x = Math.max(4, Math.min(cw - w - 4, x)); y = Math.max(4, Math.min(ch - h - 4, y));
        favBar.style.left = Math.round(x) + 'px'; favBar.style.top = Math.round(y) + 'px';
        return { x: Math.round(x), y: Math.round(y) };
      }
      const float = () => { if (favBar.parentNode !== card) card.appendChild(favBar); favBar.classList.remove('dock'); favBar.classList.add('float'); };
      function place() {
        const p = pos[modeK()];
        if (p === 'dock') { dock(); return; }                      // kullanıcı araç satırına koydu: sığmasa da orada kalır (satır kayar)
        if (!p || !isFinite(p.x) || !isFinite(p.y)) {
          dock();
          // çubuk araç satırına sığmıyorsa (telefonda satır yana taşar, tam ekran düğmesi görünmez olur) ya da tutamak görünmüyorsa:
          // çubuk grafiğin sol üstünde, gösterge listesi düğmesinin yanında durur (yeri saklanmaz; sürükleyince saklanır)
          const g = favBar.querySelector('.dt-grip'), cr = card.getBoundingClientRect();
          const gr = g && !favBar.hidden ? g.getBoundingClientRect() : null;
          const spill = !favBar.hidden && bar.scrollWidth > bar.clientWidth + 1;
          if (gr && gr.width && (spill || gr.left < cr.left || gr.right > cr.right || gr.top < cr.top || gr.bottom > cr.bottom)) {
            float();
            const c = pad(card), w = o.wrap.getBoundingClientRect(), tg = o.wrap.querySelector('.lg-tog'), t = tg && tg.getBoundingClientRect();
            if (t && t.width) put(t.right - c.x + 8, t.top - c.y + (t.height - favBar.offsetHeight) / 2);
            else put(w.left - c.x + 8, w.top - c.y + 30);
          }
          return;
        }
        float();
        put(p.x, p.y);
      }
      function renderFav() {
        favBar.innerHTML = '<button type="button" class="dt-grip" title="' + esc(T('dt.grip')) + '" aria-label="' + esc(T('dt.grip')) + '">' + svg('grip') + '</button>' +
          favs.map(k => '<button type="button" class="dt-fb" data-fav="' + k + '" aria-pressed="' + (chart.tool === k) + '" title="' + esc(dtName(k)) + '" aria-label="' + esc(dtName(k)) + '">' + svg(k) + '</button>').join('');
        favBar.hidden = !favs.length;
        place();
      }
      const pad = el => { const r = el.getBoundingClientRect(); return { x: r.left + el.clientLeft, y: r.top + el.clientTop }; };
      let drag = null, moved = false;
      favBar.addEventListener('pointerdown', e => {
        const g = e.target.closest('.dt-grip'); if (!g || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.preventDefault();
        const br = favBar.getBoundingClientRect();
        drag = { id: e.pointerId, dx: e.clientX - br.left, dy: e.clientY - br.top, x0: e.clientX, y0: e.clientY, live: false, at: null };
        moved = false;
        try { g.setPointerCapture(e.pointerId); } catch (err) { /* yok */ }
      });
      favBar.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.live) {
          if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
          drag.live = true; moved = true;
          if (!favBar.classList.contains('float')) {                // araç satırından çıkar: ekrandaki yerinde yüzmeye başlar
            const br = favBar.getBoundingClientRect(), c0 = pad(card);
            float(); put(br.left - c0.x, br.top - c0.y);
          }
          favBar.classList.add('drag');
        }
        const c = pad(card);
        drag.at = put(e.clientX - c.x - drag.dx, e.clientY - c.y - drag.dy);
      });
      const overBar = (x, y) => { const r = bar.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top - 4 && y <= r.bottom + 4; };
      const endDrag = e => {
        if (!drag || e.pointerId !== drag.id) return;
        const d = drag; drag = null; favBar.classList.remove('drag');
        if (!d.live) return;
        if (e.type === 'pointerup' && overBar(e.clientX, e.clientY)) { pos[modeK()] = 'dock'; dock(); }   // araç satırına bırakıldı: yerine oturur
        else if (d.at) pos[modeK()] = d.at;
        sset(POS_KEY, pos);
        setTimeout(() => { moved = false; }, 0);
      };
      favBar.addEventListener('pointerup', endDrag);
      favBar.addEventListener('pointercancel', endDrag);
      favBar.addEventListener('click', e => {
        if (moved) return;
        const b = e.target.closest('[data-fav]'); if (b) pick(b.dataset.fav);
      });
      favBar.addEventListener('dblclick', e => { if (e.target.closest('.dt-grip')) { pos[modeK()] = 'dock'; sset(POS_KEY, pos); dock(); } });
      favBar.addEventListener('keydown', e => {                    // tutamak klavyeyle de taşınır: oklar (Shift ile daha hızlı), Home: araç satırına
        if (!e.target.closest('.dt-grip')) return;
        const st = e.shiftKey ? 40 : 10, dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
        if (e.key === 'Home') { e.preventDefault(); pos[modeK()] = 'dock'; sset(POS_KEY, pos); dock(); try { favBar.querySelector('.dt-grip').focus(); } catch (err) { /* yok */ } return; }
        if (!dx && !dy) return;
        e.preventDefault();
        const c = pad(card), br = favBar.getBoundingClientRect();
        float();
        pos[modeK()] = put(br.left - c.x + dx, br.top - c.y + dy); sset(POS_KEY, pos);
        try { favBar.querySelector('.dt-grip').focus(); } catch (err) { /* yok */ }
      });
      panel.addEventListener('click', e => {
        const pk = e.target.closest('[data-pick]'); if (pk) { pick(pk.dataset.pick); return; }
        const st = e.target.closest('[data-star]'); if (st) { star(st.dataset.star); return; }
        const b = e.target.closest('[data-dtp]'); if (!b) return;
        const a = b.dataset.dtp;
        if (a === 'x') setOpen(false);
        else if (a === 'pin') { pinned = !isPinned(); sset('ad.dt.pin', pinned); sync(); }
        else if (a === 'mag') { chart.setMagnet(!chart.magnet); sset('ad.dt.mag', !!chart.magnet); sync(); say(T(chart.magnet ? 'dt.magOn' : 'dt.magOff')); }
        else if (a === 'hide') chart.setHidden(!chart.hideDr);
      });
      // pencere açıkken başka bir yere dokununca kapanır ("açık kalsın" seçili değilse)
      document.addEventListener('pointerdown', e => {
        if (!open || isPinned()) return;
        const t = e.target;
        if (panel.contains(t) || btn.contains(t) || favBar.contains(t)) return;
        setOpen(false);
      }, true);
      chart.o.onHide = on => { sync(); say(T(on ? 'dt.hidden' : 'dt.shown')); };
      window.addEventListener('resize', () => { if (!drag) place(); });
      if (window.ResizeObserver) new ResizeObserver(() => { if (!drag) place(); }).observe(card);
      // yazı tipleri yüklenince üst satırdaki düğmeler genişler: araç satırındaki çubuğun görünüp görünmediği yeniden ölçülür
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!drag) place(); });
      window.addEventListener('load', () => { if (!drag) place(); });
      // varsayılan yerdeyken gösterge listesi değişince (satır eklenir, değerler uzar) çubuk da düğmenin yanında kalır
      const lgRO = window.ResizeObserver ? new ResizeObserver(() => { if (!drag && !pos[modeK()]) place(); }) : null;
      o.wrap.addEventListener('ad-legend', () => {
        if (lgRO) { lgRO.disconnect(); const m = o.wrap.querySelector('.lg-main'); if (m) lgRO.observe(m); }
        if (!drag && !pos[modeK()]) place();
      });
      renderFav(); sync();
      return { toggle: () => setOpen(!open), close: () => setOpen(false), isOpen: () => open, sync, place, pick, favs: () => favs.slice(), bar: favBar, panel };
    })();
    chart.o.onView = st => {
      if (!zoomBox) return;
      zoomBox.querySelector('[data-z="latest"]').hidden = !st.scrolled;
      zoomBox.querySelector('[data-z="reset"]').classList.toggle('on', st.manual);
      if (st.bot != null) zoomBox.style.bottom = (st.bot + 6) + 'px';  // katlanmış alt pencerelerin üstünde: adlarını kapatmaz
    };
    chart.o.onWheelHint = () => {
      if (!toastEl) return;
      const t = Date.now(); if (t - toastAt < 4000) return; toastAt = t;
      toastEl.textContent = T('ch.wheelHint'); toastEl.classList.add('show');
      clearTimeout(toastT2); toastT2 = setTimeout(() => toastEl.classList.remove('show'), 1800);
    };
    // basılı tutunca: şimdi ne sürükleneceğini kısaca söyle
    chart.o.onHold = mode => {
      if (!toastEl) return;
      toastEl.textContent = T(mode === 'yaxis' ? 'ch.holdY' : mode === 'xaxis' ? 'ch.holdX' : 'ch.holdPan'); toastEl.classList.add('show');
      clearTimeout(toastT2); toastT2 = setTimeout(() => toastEl.classList.remove('show'), 1500);
    };
    function sync() {
      $b('ind').querySelector('.cnt').textContent = studies.length ? String(studies.length) : '';
      if (o.wrap) o.wrap.style.setProperty('--subs', String(studies.filter(isSub).length));
    }
    function setTool(tl) {
      if (!panelMode) tools.forEach(k => $b(k).setAttribute('aria-pressed', String(tl === k)));
      if (tl) closeSet();
      setChip(tl);
      if (dt) dt.sync();
    }
    chart.o.onTool = setTool;
    // yazı aracı: metin küçük pencereden sorulur; seçili yazıya yeniden dokununca (ya da "Düzenle") değiştirilir
    chart.o.onAskText = (cur, done) => AD.askChartText(cur, done);
    // yazı aracında yazının kendisi; çizgi ve şekillerde üstündeki metin ("+" düğmesi, metne dokunuş, çift tık ya da çubuktaki T düğmesi)
    chart.o.onEditText = i => {
      const d = chart.drawings[i]; if (!d) return;
      const put = txt => { if (txt == null) return; const j = chart.drawings.indexOf(d); if (j >= 0) chart.setText(j, txt); };
      if (d.type === 'txt') AD.askChartText(d.s, put);
      else if (AD.DRAW_LABEL && AD.DRAW_LABEL[d.type]) AD.askChartText(d.s || '', put, { label: true });
    };
    chart.o.onPosEdit = i => openPos(i);
    // yeni pozisyon kutusu son kullanılan risk / lot ayarıyla gelir (bir lotun birimi sembole göre)
    chart.o.posDefaults = () => { const v = sget(POS_KEY, null); return v && typeof v === 'object' ? Object.assign({}, v, { cs: csFor() }) : null; };
    // çizim seçilince: küçük çubuk (ayarlar, kilit, sil) çizimin üstüne (yer yoksa altına) gelir
    chart.o.onSel = s => {
      if (!drBar) return;
      if (!s) { drBar.hidden = true; closeSet(); selI = -1; barXY = null; selBox = null; return; }
      if (s.i !== selI) { closeSet(); selI = s.i; }
      const pos = s.type === 'long' || s.type === 'short';               // pozisyon kutusunun görünüş ayarı yok; hesap düğmesi var
      drBar.hidden = false;
      const eb = drBar.querySelector('.dr-edit'), isT = s.type === 'txt';
      eb.hidden = !isT && !s.lbl;
      if (!eb.hidden) {
        const ek = isT ? 'ch.txtEdit' : s.lbl === 2 ? 'ch.lblEdit' : 'ch.lblAdd', ic = isT ? 'edit' : 'txt';
        if (eb.dataset.k !== ek) { eb.dataset.k = ek; eb.innerHTML = svg(ic); eb.title = T(ek); eb.setAttribute('aria-label', eb.title); }
      }
      drBar.querySelector('[data-dr="calc"]').hidden = !pos;
      drBar.querySelector('[data-dr="set"]').hidden = pos;
      const ab = drBar.querySelector('[data-dr="alarm"]'); if (ab) ab.hidden = !(s.type === 'h' || s.type === 'hray');
      const lb = drBar.querySelector('[data-dr="lock"]'), lk = !!s.lk;
      if (lb.getAttribute('aria-pressed') !== String(lk)) {
        lb.setAttribute('aria-pressed', String(lk)); lb.innerHTML = svg(lk ? 'lock' : 'unlock');
        lb.title = T(lk ? 'dt.unlock' : 'dt.lock'); lb.setAttribute('aria-label', lb.title);
      }
      const bw = drBar.offsetWidth || 80, bh = drBar.offsetHeight || 36, b = s.box;
      const cx = Math.max(bw / 2 + 4, Math.min(s.pw - bw / 2 - 4, (b.x0 + b.x1) / 2));
      const fy = y => Math.max(s.top + 2, Math.min(s.bot - bh - 2, y));
      let y = b.y0 - bh - 14;
      if (y < s.top + 2) y = b.y1 + 14;
      y = fy(y);
      // yüzen favori çubuğunun üstüne düşüyorsa çizimin öbür yanına geçer (çakışma sürerse çubuk favorilerin üstünde durur)
      const fv = dt && dt.bar && dt.bar.classList.contains('float') && !dt.bar.hidden ? dt.bar.getBoundingClientRect() : null;
      if (fv && fv.width) {
        const wr = o.wrap.getBoundingClientRect(), f = { x0: fv.left - wr.left, y0: fv.top - wr.top, x1: fv.right - wr.left, y1: fv.bottom - wr.top };
        const over = yy => cx - bw / 2 < f.x1 && cx + bw / 2 > f.x0 && yy < f.y1 && yy + bh > f.y0;
        // öbür yan ancak oraya sığıyorsa (yoksa çubuk çizimin üstüne biner, tutma noktalarını kapatır)
        const y2 = y < b.y0 ? b.y1 + 14 : b.y0 - bh - 14;
        if (over(y) && y2 >= s.top + 2 && y2 + bh <= s.bot - 2 && !over(y2)) y = y2;
      }
      barXY = { x: Math.round(cx - bw / 2), y: Math.round(y), w: bw, h: bh }; selBox = b;
      drBar.style.transform = 'translate(' + barXY.x + 'px,' + barXY.y + 'px)';
      placeSet();
    };
    if (o.onDraw) chart.o.onDraw = o.onDraw;
    function setFull(on) {
      on = !!on;
      if (on === isFull) return;
      isFull = on;
      if (o.full) o.full.classList.toggle('is-full', on);
      document.documentElement.classList.toggle('ch-full', on);
      chart.o.wheelZoom = on || wheel0;
      if (chart.setFull) chart.setFull(on);                        // tam ekranda bütün dokunuşlar grafiğin
      const fb = $b('full');
      fb.setAttribute('aria-pressed', String(on));
      fb.setAttribute('title', T(on ? 'ch.exitFull' : 'ch.full')); fb.setAttribute('aria-label', T(on ? 'ch.exitFull' : 'ch.full'));
      fb.innerHTML = svg(on ? 'exit' : 'full') + '<span class="tl fl">' + esc(T(on ? 'ch.exitFull' : 'ch.full')) + '</span>';
      try {
        if (on && o.full && o.full.requestFullscreen && !document.fullscreenElement) { const r = o.full.requestFullscreen({ navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); }
        else if (!on && document.fullscreenElement) { const r = document.exitFullscreen(); if (r && r.catch) r.catch(() => {}); }
      } catch (e) { /* tarayıcı desteklemiyor: CSS ile tam ekran yeterli */ }
      if (o.onFull) o.onFull(on);
      requestAnimationFrame(() => { chart.draw(); if (dt) dt.place(); });
      if (dt) setTimeout(() => dt.place(), 400);
    }
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && isFull) setFull(false); });
    document.addEventListener('keydown', e => {
      const typing = e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
      if ((e.key === 'Delete' || e.key === 'Backspace') && chart.sel >= 0 && !typing) { e.preventDefault(); chart.deleteSel(); return; }
      if (e.key === 'Escape' && setFor >= 0) { closeSet(); return; }
      if (e.key === 'Escape' && dt && dt.isOpen()) { dt.close(); return; }
      if (e.key === 'Escape' && chart.sel >= 0) { chart.select(-1); return; }
      if (e.key === 'Escape' && chart.tool) { chart.setTool(null); return; }
      if (e.key === 'Escape' && isFull && !document.querySelector('dialog[open]:not(#mk-dialog)')) setFull(false);
    });
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'ind') api.openLibrary();
      else if (a === 'draw' && dt) dt.toggle();
      else if (TOOL_KEY[a]) chart.setTool(chart.tool === a ? null : a);
      else if (a === 'undo') chart.undo();
      else if (a === 'clear') { chart.setTool(null); chart.clearDrawings(); }
      else if (a === 'snap') o.onSnap();
      else if (a.indexOf('x-') === 0 && o.onExtra) o.onExtra(a.slice(2), b);
      else if (a === 'set') o.onSettings();
      else if (a === 'full') setFull(!isFull);
    });

    const find = id => studies.find(s => s.id === id);
    const api = {
      list: () => studies,
      get: find,
      add(type) {
        const m = I.CAT[type]; if (!m) return;
        if (m.pane === 'sub' && studies.filter(isSub).length >= MAX_SUB) { toast(T('ix.maxSub')); return; }
        if (m.pane === 'vol' && studies.some(s => s.type === 'vol')) { toast(T('ix.added', { name: fullName(type) })); return; }
        studies.push(norm1({ type, p: {} }));
        apply(); save();
        toast(T('ix.added', { name: fullName(type) }));
      },
      update(id, patch) { const s = find(id); if (!s) return; Object.assign(s, patch); apply(); saveSoon(); },
      style(id, k, patch) { const s = find(id); if (!s) return; s.st = s.st || {}; s.st[k] = Object.assign({}, s.st[k] || {}, patch); apply(); saveSoon(); },
      toggle(id) { const s = find(id); if (!s) return; s.hide = !s.hide; apply(); save(); },
      remove(id) { const s = find(id); if (!s) return; studies = studies.filter(x => x.id !== id); apply(); save(); toast(T('ix.removed', { name: fullName(s.type) })); },
      resetOne(id) { const s = find(id); if (!s) return; s.p = I.params(s.type, {}); s.st = {}; delete s.lv; s.hide = false; apply(); save(); },
      reset() { studies = I.DEFAULT_LIST.map(clone).map(norm1); apply(); save(); },
      setList(list) {                                              // şablon uygula: göstergelerin hepsi değişir (alt pencere sınırı korunur)
        let subs = 0;
        studies = (list || []).filter(x => x && I.CAT[x.type]).filter(x => !isSub(x) || ++subs <= MAX_SUB).map(x => norm1(clone(Object.assign({}, x, { id: null }))));
        apply(); save();
      },
      save,
      openSettings(id) { openSettings(api, id); },
      openLibrary() {
        const d = libSheet(); owner = api; renderLib();
        if (!d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); }
        if (window.matchMedia && matchMedia('(pointer:fine)').matches) setTimeout(() => d.querySelector('#ind-q').focus(), 30);
      },
      setFull, isFull: () => isFull,
      drawUi: () => dt,
      cfg: () => clone(studies)
    };
    if (o.wrap) legendLayer(chart, api, o.wrap);
    chart.o.onStudyPick = id => api.openSettings(id);
    apply();
    return api;
  };
})();
