/* Altın Düşünce — otomatik ödeme sunucusu (Cloudflare Worker; ücretsiz plan yeter)

   Akış:
     1) Site → POST /order {pack}       : OxaPay'de USDT faturası açılır, ödeme sayfasının adresi döner.
     2) Ödeyen kişi OxaPay sayfasında öder (Binance'ten ya da herhangi bir cüzdandan).
        auto_withdrawal açık: OxaPay parayı senin kayıtlı adresine (ör. Binance USDT adresin) kendiliğinden gönderir.
     3) OxaPay → POST /oxapay           : HMAC-SHA512 imzalı bildirim. İmza doğruysa ve durum "Paid" ise
        sunucu erişim kodunu (AD1.<hak>.<son gün>.<kimlik>.<imza>) gizli anahtarla imzalayıp saklar.
     4) Site → GET /order/<id>?k=<gizli> : Kod hazırsa yalnızca siparişi açan tarayıcıya verilir; site hakları ekler.

   Ayarlar (Cloudflare → Workers → bu worker → Settings → Variables and Secrets):
     OXAPAY_KEY   gizli  OxaPay Merchant API Key
     SIGN_KEY     gizli  Erişim kodu gizli anahtarı: tools/codes.mjs keygen ile üretilen private.pem içeriği
     SITE_URL     düz    Sitenin adresi, ör. https://kullanici.github.io/altin-dusunce (sonunda / yok)
     PACKS        düz    İsteğe bağlı: [{"id":"p3","credits":3,"usd":5}]
     ORIGINS      düz    İsteğe bağlı: virgülle ayrılmış ek izinli adresler (deneme için)
     SANDBOX      düz    "1" = OxaPay deneme modu (gerçek para yok)
     UNDERPAID    düz    İsteğe bağlı: kabul edilen eksik ödeme yüzdesi (0–5, varsayılan 1)
     CODE_DAYS    düz    İsteğe bağlı: kodun geçerlilik günü (0 = süresiz, varsayılan)
   Bağlantı: ORDERS → Workers KV (siparişler 30 gün saklanır, sonra kendiliğinden silinir).

   Kart numarası ya da cüzdan anahtarı bu sunucudan hiç geçmez. */

const OXAPAY_INVOICE = 'https://api.oxapay.com/v1/payment/invoice';
const PACKS_DEF = [{ id: 'p3', credits: 3, usd: 5 }];
const TTL = 60 * 60 * 24 * 30;
const enc = new TextEncoder();

const b64u = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = n => crypto.getRandomValues(new Uint8Array(n));
const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
function sameText(a, b) {                                   // sabit süreli karşılaştırma
  a = String(a || ''); b = String(b || '');
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

function packs(env) {
  try {
    const list = JSON.parse(env.PACKS || 'null');
    if (Array.isArray(list) && list.length) {
      const ok = list.filter(p => p && /^[a-z0-9_-]{1,20}$/i.test(p.id) && Number.isInteger(p.credits) && p.credits > 0 && p.credits < 1000 && p.usd > 0 && p.usd < 10000);
      if (ok.length) return ok;
    }
  } catch (e) { /* varsayılan */ }
  return PACKS_DEF;
}

function origins(env) {
  const list = [];
  try { if (env.SITE_URL) list.push(new URL(env.SITE_URL).origin); } catch (e) { /* geçersiz adres */ }
  String(env.ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean).forEach(o => { try { list.push(new URL(o).origin); } catch (e) { /* yok say */ } });
  return list;
}
function cors(req, env) {
  const o = req.headers.get('Origin') || '';
  const h = { 'Vary': 'Origin' };
  if (o && origins(env).indexOf(o) >= 0) {
    h['Access-Control-Allow-Origin'] = o;
    h['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type';
    h['Access-Control-Max-Age'] = '86400';
  }
  return h;
}
const json = (data, status, extra) => new Response(JSON.stringify(data), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, extra || {}) });

/* Gizli anahtar: PEM ya da düz base64 (PKCS8) */
let keyCache = null, keyFor = '';
async function signKey(env) {
  const raw = String(env.SIGN_KEY || '');
  if (keyCache && keyFor === raw) return keyCache;
  const b64 = raw.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  if (!b64) throw new Error('SIGN_KEY yok');
  const der = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  keyCache = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  keyFor = raw;
  return keyCache;
}
/* tools/codes.mjs ile aynı biçim; imza ham r||s (64 bayt) */
async function makeCode(env, credits, now) {
  const days = Math.max(0, Math.min(3650, parseInt(env.CODE_DAYS || '0', 10) || 0));
  const exp = days > 0 ? Math.floor((now || Date.now()) / 86400000) + days : 0;
  const data = `AD1.${credits}.${exp}.${b64u(rand(9))}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await signKey(env), enc.encode(data));
  return `${data}.${b64u(sig)}`;
}
async function hmacHex(secret, text) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}

/* Basit hız sınırı (her sunucu kopyası için ayrı; kötüye kullanımı yavaşlatır) */
const hits = new Map();
function tooMany(ip) {
  const t = Date.now(), w = hits.get(ip) || [];
  const recent = w.filter(x => t - x < 60000);
  recent.push(t); hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 8;
}

async function createOrder(req, env, url) {
  if (!env.OXAPAY_KEY || !env.SIGN_KEY || !env.ORDERS) return json({ error: 'not_configured' }, 503, cors(req, env));
  if (tooMany(req.headers.get('CF-Connecting-IP') || 'x')) return json({ error: 'slow_down' }, 429, cors(req, env));
  let body = {};
  try { body = await req.json(); } catch (e) { /* boş */ }
  const list = packs(env);
  const pack = list.find(p => p.id === body.pack) || (body.pack == null ? list[0] : null);
  if (!pack) return json({ error: 'pack' }, 400, cors(req, env));
  const id = b64u(rand(12)), k = b64u(rand(18));
  const site = String(env.SITE_URL || '').replace(/\/+$/, '');
  const under = Math.max(0, Math.min(5, Number(env.UNDERPAID != null ? env.UNDERPAID : 1) || 0));
  const inv = {
    amount: pack.usd, currency: 'USD', lifetime: 60,
    fee_paid_by_payer: 0, under_paid_coverage: under, mixed_payment: 1,
    to_currency: 'USDT', auto_withdrawal: 1,
    callback_url: url.origin + '/oxapay',
    order_id: id, description: `Challenge Lab · ${pack.credits}`,
    sandbox: env.SANDBOX === '1'
  };
  if (site) inv.return_url = site + '/lab.html#paid=' + id;
  let r, j;
  try {
    r = await fetch(OXAPAY_INVOICE, { method: 'POST', headers: { 'merchant_api_key': env.OXAPAY_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(inv) });
    j = await r.json();
  } catch (e) { return json({ error: 'gateway' }, 502, cors(req, env)); }
  const d = j && j.data;
  if (!r.ok || !d || !/^https:\/\//.test(d.payment_url || '')) return json({ error: 'gateway', message: (j && j.message) || '' }, 502, cors(req, env));
  const order = { pack: pack.id, credits: pack.credits, usd: pack.usd, k, st: 'new', track: String(d.track_id || ''), at: Date.now(), exp: (d.expired_at || 0) * 1000 };
  await env.ORDERS.put('o:' + id, JSON.stringify(order), { expirationTtl: TTL });
  return json({ id, k, url: d.payment_url, exp: order.exp, credits: pack.credits }, 200, cors(req, env));
}

async function webhook(req, env) {
  if (!env.OXAPAY_KEY || !env.ORDERS) return new Response('not configured', { status: 503 });
  const raw = await req.text();
  const sig = req.headers.get('HMAC') || req.headers.get('hmac') || '';
  if (!sig || !sameText(sig.toLowerCase(), await hmacHex(env.OXAPAY_KEY, raw))) return new Response('bad signature', { status: 400 });
  let j;
  try { j = JSON.parse(raw); } catch (e) { return new Response('bad json', { status: 400 }); }
  if (String(j.type || '').toLowerCase() === 'payout') return new Response('ok');
  const key = 'o:' + String(j.order_id || '');
  const txt = await env.ORDERS.get(key);
  if (!txt) return new Response('ok');                      // bilinmeyen sipariş: yeniden denemesin
  const order = JSON.parse(txt);
  if (order.track && j.track_id != null && String(j.track_id) !== order.track) return new Response('ok');
  const status = String(j.status || '').toLowerCase();
  if (order.st === 'paid') return new Response('ok');        // aynı bildirim tekrar gelebilir
  if (status === 'paid' || status === 'manual_accept') {
    if (j.amount != null && /^usd$/i.test(String(j.currency || 'USD')) && Number(j.amount) + 1e-9 < order.usd) { order.st = 'amount'; }
    else {
      order.code = await makeCode(env, order.credits);
      order.st = 'paid'; order.paidAt = Date.now();
    }
  } else if (['new', 'waiting', 'paying', 'underpaid', 'expired', 'refunding', 'refunded'].indexOf(status) >= 0) order.st = status;
  await env.ORDERS.put(key, JSON.stringify(order), { expirationTtl: TTL });
  return new Response('ok');
}

async function getOrder(req, env, id, url) {
  if (!env.ORDERS) return json({ error: 'not_configured' }, 503, cors(req, env));
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return json({ st: 'unknown' }, 404, cors(req, env));
  const txt = await env.ORDERS.get('o:' + id);
  if (!txt) return json({ st: 'unknown' }, 404, cors(req, env));
  const order = JSON.parse(txt);
  if (!sameText(url.searchParams.get('k') || '', order.k)) return json({ error: 'forbidden' }, 403, cors(req, env));
  const out = { st: order.st, credits: order.credits, exp: order.exp };
  if (order.st === 'paid') out.code = order.code;
  return json(out, 200, cors(req, env));
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req, env) });
      if (path === '/order' && req.method === 'POST') return await createOrder(req, env, url);
      if (path === '/oxapay' && req.method === 'POST') return await webhook(req, env);
      const m = /^\/order\/([^/]+)$/.exec(path);
      if (m && req.method === 'GET') return await getOrder(req, env, decodeURIComponent(m[1]), url);
      if (path === '/' && req.method === 'GET') return json({ ok: true, service: 'altin-dusunce-pay' }, 200, cors(req, env));
      return json({ error: 'not_found' }, 404, cors(req, env));
    } catch (e) {
      return json({ error: 'server' }, 500, cors(req, env));
    }
  }
};
