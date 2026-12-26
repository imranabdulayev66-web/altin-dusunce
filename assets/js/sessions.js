/* Altın Düşünce — piyasa seansları: Sidney, Tokyo, Londra, New York
   Seans saatleri her merkezin yerel mesai saatidir (yaklaşık, yaygın kabul gören değerler); yaz saati uygulaması
   saat dilimi verisinden kendiliğinden hesaplanır. Forex haftası: Pazar 17:00 – Cuma 17:00 (New York saati).
   Seans saatleri herkese açık genel bilgidir; buradaki hesap ve görünüm bu siteye özgüdür. */
(function () {
  'use strict';
  const AD = window.AD = window.AD || {};
  const H = 3.6e6, D = 8.64e7;
  const DEFS = [
    { id: 'syd', tz: 'Australia/Sydney', o: 7, c: 16, col: '#5fc8e6' },
    { id: 'tok', tz: 'Asia/Tokyo', o: 9, c: 18, col: '#ff8fa8' },
    { id: 'lon', tz: 'Europe/London', o: 8, c: 17, col: '#eab654' },
    { id: 'ny', tz: 'America/New_York', o: 8, c: 17, col: '#a98bff' }
  ];
  const NY = 'America/New_York';
  const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const fmts = {};
  /* bir andaki duvar saati (yıl, ay, gün, saat, dakika, haftanın günü) — istenen saat diliminde */
  function parts(t, tz) {
    if (tz === 'UTC') { const d = new Date(t); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), wd: d.getUTCDay() }; }
    const f = fmts[tz] || (fmts[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' }));
    const o = {};
    for (const p of f.formatToParts(new Date(t))) o[p.type] = p.value;
    return { y: +o.year, m: +o.month, d: +o.day, h: (+o.hour) % 24, mi: +o.minute, s: +o.second, wd: WD[o.weekday] };
  }
  /* saat diliminin o andaki farkı (ms) */
  function offset(t, tz) {
    if (tz === 'UTC') return 0;
    const p = parts(t, tz);
    return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(t / 1000) * 1000;
  }
  /* o saat dilimindeki duvar saati → evrensel an (ay 1-12; gün taşabilir, takvim kendisi düzeltir) */
  const zc = new Map();                                           // grafikte kaydırırken aynı günler tekrar tekrar hesaplanmasın
  function zoned(y, m, d, h, mi, tz) {
    const g = Date.UTC(y, m - 1, d, h, mi || 0);
    if (tz === 'UTC') return g;
    const key = tz + g;
    let v = zc.get(key);
    if (v === undefined) {
      const t1 = g - offset(g, tz);
      v = g - offset(t1, tz);                                     // yaz saati geçişinde ikinci tur doğru farkı bulur
      if (zc.size > 40000) zc.clear();
      zc.set(key, v);
    }
    return v;
  }
  const wdOf = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  /* [from, to] aralığına değen forex haftaları: Pazar 17:00 → Cuma 17:00 (New York) */
  function fxWeeks(from, to) {
    const p = parts(from - 7 * D, NY), out = [], n = Math.ceil((to - from) / (7 * D)) + 3;   // aralık kaç hafta sürüyorsa
    for (let k = 0; k < n; k++) {
      const sun = p.d - p.wd + 7 * k;
      const o = zoned(p.y, p.m, sun, 17, 0, NY), c = zoned(p.y, p.m, sun + 5, 17, 0, NY);
      if (o > to) break;
      if (c > from) out.push([o, c]);
    }
    return out;
  }
  /* [from, to] aralığındaki seans dilimleri: { id, s, e (aralığa kırpılmış), so, eo (gerçek açılış/kapanış), def } */
  function instances(from, to) {
    const wins = fxWeeks(from, to), out = [];
    for (const S of DEFS) {
      const p = parts(from, S.tz), days = Math.ceil((to - from) / D) + 1;
      for (let k = -1; k <= days; k++) {
        const wd = wdOf(p.y, p.m, p.d + k);
        if (wd === 0 || wd === 6) continue;                       // yerel hafta sonu: merkez kapalı
        const o = zoned(p.y, p.m, p.d + k, S.o, 0, S.tz), c = zoned(p.y, p.m, p.d + k + (S.c <= S.o ? 1 : 0), S.c, 0, S.tz);
        for (const w of wins) {
          const so = Math.max(o, w[0]), eo = Math.min(c, w[1]);
          if (eo > so && eo > from && so < to) out.push({ id: S.id, s: Math.max(so, from), e: Math.min(eo, to), so, eo, def: S });
        }
      }
    }
    return out.sort((a, b) => a.so - b.so);
  }
  const openAt = t => instances(t - 1, t + 1).filter(x => x.so <= t && t < x.eo);
  const fxOpen = t => fxWeeks(t - 1, t + 1).some(w => w[0] <= t && t < w[1]);
  /* sıradaki açılış/kapanışlar */
  function events(t, horizon) {
    const ev = [];
    for (const x of instances(t - D, t + (horizon || 4 * D))) {
      if (x.so > t) ev.push({ t: x.so, id: x.id, kind: 'open' });
      if (x.eo > t) ev.push({ t: x.eo, id: x.id, kind: 'close' });
    }
    const seen = {};
    return ev.sort((a, b) => a.t - b.t || (a.kind === 'close' ? -1 : 1)).filter(e => { const k = e.id + e.kind + e.t; if (seen[k]) return false; seen[k] = 1; return true; });
  }
  /* iki seansın aynı anda açık olduğu dilimler (kesişim) */
  function overlaps(list) {
    const ord = id => DEFS.findIndex(d => d.id === id), out = [];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]; if (a.id === b.id) continue;
      const s = Math.max(a.s, b.s), e = Math.min(a.e, b.e);
      if (e > s) out.push({ s, e, ids: [a.id, b.id].sort((x, y) => ord(x) - ord(y)) });
    }
    return out.sort((a, b) => a.s - b.s);
  }
  const userTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } };
  /* gösterilen günün başı ve sonu (gece yarısından gece yarısına; yaz saati gününde 23 ya da 25 saat) */
  function dayWindow(t, tz) { const p = parts(t, tz); return { from: zoned(p.y, p.m, p.d, 0, 0, tz), to: zoned(p.y, p.m, p.d + 1, 0, 0, tz), p }; }
  const hmF = {};
  function hm(t, tz) {
    const k = tz;
    const f = hmF[k] || (hmF[k] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
    return f.format(new Date(t));
  }
  function offStr(t, tz) {
    const m = Math.round(offset(t, tz) / 6e4), a = Math.abs(m);
    return 'UTC' + (m < 0 ? '−' : '+') + Math.floor(a / 60) + (a % 60 ? ':' + String(a % 60).padStart(2, '0') : '');
  }
  AD.sessions = { DEFS, H, D, parts, offset, zoned, fxWeeks, fxOpen, instances, openAt, events, overlaps, userTz, dayWindow, hm, offStr, byId: id => DEFS.find(d => d.id === id) };
})();
