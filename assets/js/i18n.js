/* Altın Düşünce — çok dilli sistem
   Dil seçimi tarayıcıda saklanır; ilk ziyarette cihaz dili desteklenirse o kullanılır.
   Eksik metin önce İngilizceye, sonra Türkçeye düşer. */
(function () {
  'use strict';
  const AD = window.AD = window.AD || {};
  const LANGS = [
    ['tr', 'Türkçe'], ['az', 'Azərbaycanca'], ['en', 'English'], ['ru', 'Русский'], ['de', 'Deutsch'],
    ['fr', 'Français'], ['es', 'Español'], ['pt', 'Português'], ['ar', 'العربية'], ['hi', 'हिन्दी'],
    ['zh', '中文'], ['ja', '日本語'], ['ko', '한국어'], ['vi', 'Tiếng Việt'], ['id', 'Bahasa Indonesia']
  ];
  const LOCALE = {
    tr: 'tr-TR', az: 'az-Latn-AZ', en: 'en-US', ru: 'ru-RU', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', pt: 'pt-BR',
    ar: 'ar-u-nu-latn', hi: 'hi-IN', zh: 'zh-CN', ja: 'ja-JP', ko: 'ko-KR', vi: 'vi-VN', id: 'id-ID'
  };
  const lang = LOCALE[window.AD_LANG] ? window.AD_LANG : 'tr';
  AD.langs = LANGS;
  AD.lang = lang;
  AD.locale = LOCALE[lang];
  AD.coreLangs = ['tr', 'az', 'en', 'ru'];
  AD.rtl = lang === 'ar';

  /* Bazı tarayıcılarda (ör. masaüstü Chrome) Azərbaycanca tarih/sayı verisi yok: "M12 26", "109,745.41" çıkıyor.
     O zaman sayı/tarih biçimi için Türkçe kurallar kullanılır (aynı ayırıcılar, aynı sıra) ve ay adları Azərbaycancaya çevrilir. */
  AD.fmtLocale = AD.locale;
  AD.fixDate = s => s;
  AD.relFallback = null;
  try {
    const m = new Intl.DateTimeFormat(AD.locale, { month: 'short', timeZone: 'UTC' }).format(Date.UTC(2026, 0, 15));
    if (/^M\d/.test(m)) {                                          // kök (veri yok) biçimi
      AD.fmtLocale = lang === 'az' ? 'tr-TR' : 'en-US';
      if (lang === 'az') {
        const TRM = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
        const AZM = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avq', 'sen', 'okt', 'noy', 'dek'];
        const TRL = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
        const AZL = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
        const re = new RegExp('(^|[\\s.,])(' + TRL.concat(TRM).join('|') + ')(?=$|[\\s.,])', 'g');
        AD.fixDate = s => String(s).replace(re, (x, a, b) => a + (TRL.indexOf(b) >= 0 ? AZL[TRL.indexOf(b)] : AZM[TRM.indexOf(b)]));
        AD.relFallback = (n, unit) => {                            // n < 0: geçmiş
          const a = Math.abs(Math.round(n));
          if (unit === 'second' || a === 0) return 'indicə';
          const u = { minute: 'dəq', hour: 'saat', day: 'gün' }[unit] || unit;
          return a + ' ' + u + (n < 0 ? ' əvvəl' : ' sonra');
        };
      }
    }
  } catch (e) { /* eski tarayıcı: olduğu gibi kalsın */ }
  const dicts = {};
  AD.i18nAdd = function (code, obj) { dicts[code] = Object.assign(dicts[code] || {}, obj); };
  function from(key) {                                             // metni veren dil (önce seçilen, sonra en, sonra tr)
    for (const c of [lang, 'en', 'tr']) if (dicts[c] && dicts[c][key] != null) return c;
    return null;
  }
  function raw(key) { const c = from(key); return c ? dicts[c][key] : null; }
  const plurals = {};
  function plural(c, key, n) {                                     // "anahtar#one", "anahtar#few"… biçimleri (varsa)
    if (typeof n !== 'number' || !isFinite(n)) return null;
    try {
      const pr = plurals[c] || (plurals[c] = new Intl.PluralRules(LOCALE[c] || c));
      const s = dicts[c][key + '#' + pr.select(n)];
      return s != null ? s : null;
    } catch (e) { return null; }
  }
  AD.t = function (key, p) {
    const c = from(key);
    if (!c) return key;
    let s = (p && plural(c, key, p.n)) || dicts[c][key];
    if (p) s = s.replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? String(p[k]) : m));
    return s;
  };
  AD.th = key => raw(key) || '';                                   // isteğe bağlı metin (yoksa boş)
  AD.own = key => !!(dicts[lang] && dicts[lang][key] != null);     // bu dilin kendi çevirisi var mı

  function applyDom(root) {
    root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = AD.t(el.getAttribute('data-i18n')); });
    root.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = AD.t(el.getAttribute('data-i18n-html')); });
    root.querySelectorAll('[data-i18n-attr]').forEach(el => {
      el.getAttribute('data-i18n-attr').split(';').forEach(pair => {
        const i = pair.indexOf(':');
        if (i > 0) el.setAttribute(pair.slice(0, i).trim(), AD.t(pair.slice(i + 1).trim()));
      });
    });
  }
  AD.applyI18n = applyDom;

  const files = lang === 'tr' ? ['tr'] : lang === 'en' ? ['en'] : ['en', lang];
  const ver = window.AD_V || '1';
  function load(code) {
    return new Promise(res => {
      const s = document.createElement('script');
      s.src = 'assets/i18n/' + code + '.js?v=' + ver;
      s.onload = s.onerror = () => res();
      document.head.appendChild(s);
    });
  }
  function domReady() {
    return new Promise(res => (document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', res) : res()));
  }
  AD.i18nReady = files.reduce((p, f) => p.then(() => load(f)), Promise.resolve())
    .then(domReady)
    .then(() => {
      if (lang !== 'tr') applyDom(document);
      const code = document.getElementById('lang-code');
      if (code) code.textContent = lang.toUpperCase();
      document.documentElement.classList.remove('i18n-wait');
    });

  AD.setLang = function (code) {
    try { localStorage.setItem('ad.lang', code); } catch (e) { /* yok say */ }
    location.reload();
  };

  /* Dil seçme penceresi */
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  AD.openLangs = function () {
    let d = document.getElementById('lang-sheet');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'lang-sheet';
      d.className = 'sheet';
      d.setAttribute('aria-labelledby', 'lang-title');
      d.innerHTML = '<div class="sheet-in"><div class="sheet-head"><h3 id="lang-title">' + esc(AD.t('c.chooseLang')) + '</h3>' +
        '<button type="button" class="sheet-close" aria-label="' + esc(AD.t('c.close')) + '">×</button></div><div class="lang-grid">' +
        LANGS.map(l => '<button type="button" lang="' + l[0] + '" data-lang="' + l[0] + '" aria-pressed="' + (l[0] === lang) + '"><b>' + esc(l[1]) + '</b><span>' + l[0].toUpperCase() + '</span></button>').join('') +
        '</div></div>';
      document.body.appendChild(d);
      d.querySelector('.sheet-close').addEventListener('click', () => d.close());
      d.addEventListener('click', e => {
        if (e.target === d) { d.close(); return; }
        const b = e.target.closest('[data-lang]');
        if (b) { if (b.dataset.lang === lang) d.close(); else AD.setLang(b.dataset.lang); }
      });
    }
    if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  };
})();
