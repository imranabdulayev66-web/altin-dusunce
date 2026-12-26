/* Altın Düşünce — ücretli değerlendirme için erişim kodları (varsayılan: KAPALI).
   Kodlar satıcının bilgisayarında gizli anahtarla imzalanır (tools/codes.mjs); site yalnızca
   genel anahtarı bilir ve imzayı tarayıcıda doğrular (ECDSA P-256 + SHA-256). Sunucu yoktur:
   kullanılan haklar bu cihazda tutulur. Kod biçimi: AD1.<hak>.<son gün>.<kimlik>.<imza>
   <son gün>: 1970'ten beri UTC gün sayısı (0 = süresiz). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.ADPay = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const KEY = 'ad.pay';
  const RE = /^AD1\.(\d{1,3})\.(\d{1,6})\.([A-Za-z0-9_-]{6,24})\.([A-Za-z0-9_-]{80,90})$/;
  let keyPromise = null, keyFor = '';

  const cfg = () => ((root.AD_CONFIG || {}).pay) || {};
  const subtle = () => (root.crypto && root.crypto.subtle) || null;
  const b64u = s => {                         // base64url → Uint8Array
    const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    const out = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  };
  const today = () => Math.floor(Date.now() / 86400000);

  // Saklama: tarayıcıda localStorage; testlerde değiştirilebilir
  const mem = {};
  const store = {
    get() {
      try { const v = root.localStorage ? root.localStorage.getItem(KEY) : mem[KEY]; return v ? JSON.parse(v) : { codes: {}, unlocked: [] }; }
      catch (e) { return { codes: {}, unlocked: [] }; }
    },
    set(v) {
      try { const s = JSON.stringify(v); if (root.localStorage) root.localStorage.setItem(KEY, s); else mem[KEY] = s; return true; }
      catch (e) { return false; }
    }
  };

  function enabled() { const c = cfg(); return !!(c.enabled && c.publicKey); }

  /* Kodu parçalarına ayırır (boşluk, satır sonu ve tırnakları temizler) */
  function parse(code) {
    const s = String(code || '').replace(/[\s"'`]/g, '');
    const m = RE.exec(s);
    if (!m) return null;
    return { text: s, credits: +m[1], exp: +m[2], id: m[3], sig: m[4], data: s.slice(0, s.lastIndexOf('.')) };
  }

  function publicKey() {
    const pk = cfg().publicKey || '';
    if (!keyPromise || keyFor !== pk) {
      keyFor = pk;
      keyPromise = subtle().importKey('spki', b64u(pk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    }
    return keyPromise;
  }

  /* İmzayı ve süreyi doğrular: {ok, credits, exp, id} ya da {ok:false, reason: 'format'|'sig'|'expired'|'crypto'} */
  async function verify(code) {
    const p = parse(code);
    if (!p || p.credits < 1) return { ok: false, reason: 'format' };
    if (!subtle()) return { ok: false, reason: 'crypto' };
    let good = false;
    try {
      good = await subtle().verify({ name: 'ECDSA', hash: 'SHA-256' }, await publicKey(), b64u(p.sig), new TextEncoder().encode(p.data));
    } catch (e) { return { ok: false, reason: 'crypto' }; }
    if (!good) return { ok: false, reason: 'sig' };
    if (p.exp && p.exp < today()) return { ok: false, reason: 'expired' };
    return { ok: true, credits: p.credits, exp: p.exp, id: p.id };
  }

  function left() {
    const w = store.get(), d = today();
    return Object.values(w.codes).reduce((s, c) => s + (c.exp && c.exp < d ? 0 : Math.max(0, c.credits - c.used)), 0);
  }

  /* Kodu cüzdana ekler: {ok, left} ya da {ok:false, reason: ... | 'dupe'} */
  async function redeem(code) {
    const r = await verify(code);
    if (!r.ok) return r;
    const w = store.get();
    if (w.codes[r.id]) return { ok: false, reason: 'dupe', left: left() };
    w.codes[r.id] = { credits: r.credits, used: 0, exp: r.exp, at: Date.now() };
    store.set(w);
    return { ok: true, left: left() };
  }

  function isUnlocked(id) { return id != null && store.get().unlocked.indexOf(id) >= 0; }

  /* Bir değerlendirmeyi açar; gerekirse 1 hak harcar. Zaten açıksa hak harcamaz. */
  function unlock(id) {
    if (id == null) return false;
    const w = store.get();
    if (w.unlocked.indexOf(id) >= 0) return true;
    const d = today();
    const ids = Object.keys(w.codes).filter(k => { const c = w.codes[k]; return c.used < c.credits && !(c.exp && c.exp < d); })
      .sort((a, b) => (w.codes[a].exp || 1e9) - (w.codes[b].exp || 1e9));   // süresi önce dolacak olan önce
    if (!ids.length) return false;
    w.codes[ids[0]].used++;
    w.unlocked.push(id);
    if (w.unlocked.length > 200) w.unlocked = w.unlocked.slice(-200);
    return store.set(w);
  }

  /* ---------------- Otomatik ödeme (config.pay.api) ----------------
     Sipariş sunucuda açılır, ödeme sayfası yeni sekmede açılır; ödeme gelince sunucunun imzaladığı kod
     bu tarayıcıya verilir ve haklara eklenir. Bekleyen sipariş bu cihazda saklanır (sayfa kapansa da sürer). */
  const OKEY = 'ad.pay.order';
  const ostore = {
    get() { try { const v = root.localStorage ? root.localStorage.getItem(OKEY) : mem[OKEY]; return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set(v) { try { const s = JSON.stringify(v); if (root.localStorage) root.localStorage.setItem(OKEY, s); else mem[OKEY] = s; } catch (e) { /* dolu */ } },
    del() { try { if (root.localStorage) root.localStorage.removeItem(OKEY); else delete mem[OKEY]; } catch (e) { /* yok */ } }
  };
  function apiBase() { const u = String(cfg().api || '').trim(); return /^https:\/\/[^\s"'<>]+$/.test(u) ? u.replace(/\/+$/, '') : ''; }
  function autoOn() { return enabled() && !!apiBase(); }
  function cardUrl() { const u = String(cfg().cardUrl || '').trim(); return /^https:\/\/[^\s"'<>]+$/.test(u) ? u : ''; }
  function packs() {
    const c = cfg();
    const list = Array.isArray(c.packs) ? c.packs.filter(p => p && /^[a-z0-9_-]{1,20}$/i.test(p.id) && +p.credits > 0) : [];
    return list.length ? list : [{ id: 'p3', credits: c.credits || 3, price: c.price || '5 $' }];
  }
  function pending() {
    const o = ostore.get();
    if (!o || !o.id || !o.k) return null;
    if (Date.now() - (o.at || 0) > 3 * 86400000) { ostore.del(); return null; }   // çok eski sipariş unutulur
    return o;
  }
  /* Sipariş açar: {id, k, url, exp, credits} (hata: Error) */
  async function order(packId) {
    const base = apiBase();
    if (!base) throw new Error('not_configured');
    const r = await root.fetch(base + '/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pack: packId }) });
    let j = {};
    try { j = await r.json(); } catch (e) { /* boş */ }
    if (!r.ok || !j.id || !j.k || !/^https:\/\//.test(j.url || '')) throw new Error(j.error || 'order');
    const o = { id: j.id, k: j.k, url: j.url, exp: +j.exp || 0, credits: +j.credits || 0, at: Date.now() };
    ostore.set(o);
    return o;
  }
  /* Bekleyen siparişi sorar: {st:'none'|'unknown'|'new'|'waiting'|'paying'|'underpaid'|'expired'|'amount'|'paid'|'error', left?, added?} */
  async function check() {
    const o = pending(), base = apiBase();
    if (!o || !base) return { st: 'none' };
    let r, j = {};
    try {
      r = await root.fetch(base + '/order/' + encodeURIComponent(o.id) + '?k=' + encodeURIComponent(o.k), { cache: 'no-store' });
      try { j = await r.json(); } catch (e) { /* boş */ }
    } catch (e) { return { st: 'error' }; }
    if (r.status === 404 || r.status === 403) { ostore.del(); return { st: 'unknown' }; }
    if (!r.ok) return { st: 'error' };
    if (j.st === 'paid' && j.code) {
      const red = await redeem(j.code);
      if (red.ok || red.reason === 'dupe') { ostore.del(); return { st: 'paid', left: left(), added: verifyCredits(j.code) || o.credits }; }   // dupe: başka sekme ekledi
      return { st: 'error', reason: red.reason };
    }
    if (j.st === 'expired' || (o.exp && Date.now() > o.exp + 10 * 60000 && j.st !== 'paying')) { ostore.del(); return { st: 'expired' }; }
    return { st: j.st || 'new' };
  }
  function verifyCredits(code) { const p = parse(code); return p ? p.credits : 0; }
  function cancel() { ostore.del(); }

  return { enabled, parse, verify, redeem, left, unlock, isUnlocked, autoOn, cardUrl, packs, order, check, pending, cancel, _store: store, _ostore: ostore, _today: today };
});
