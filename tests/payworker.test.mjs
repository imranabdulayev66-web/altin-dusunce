// Otomatik ödeme sunucusu: sipariş, imzalı bildirim, kodun yalnızca sahibine verilmesi, sitenin kodu kabul etmesi
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import worker from '../worker/pay-worker.js';

const require = createRequire(import.meta.url);
const Pay = require('../assets/js/pay.js');

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const PEM = privateKey.export({ type: 'pkcs8', format: 'pem' });
const PUB = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
globalThis.AD_CONFIG = { pay: { enabled: true, publicKey: PUB } };

class KV {
  constructor() { this.m = new Map(); this.ttl = new Map(); }
  async get(k) { return this.m.has(k) ? this.m.get(k) : null; }
  async put(k, v, o) { this.m.set(k, v); this.ttl.set(k, o && o.expirationTtl); }
}
const SITE = 'https://example.github.io/altin-dusunce';
const ORIGIN = 'https://example.github.io';
const BASE = 'https://pay.example.workers.dev';
const KEY = 'merchant-test-key';
const mkEnv = extra => Object.assign({ OXAPAY_KEY: KEY, SIGN_KEY: PEM, SITE_URL: SITE, ORDERS: new KV() }, extra || {});

let calls = [];
const realFetch = globalThis.fetch;
function mockGateway(reply) {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init, body: JSON.parse(init.body) });
    const r = reply || { data: { track_id: '184747701', payment_url: 'https://pay.oxapay.com/12345678/184747701', expired_at: Math.floor(Date.now() / 1000) + 3600, date: Math.floor(Date.now() / 1000) }, message: 'ok', error: null, status: 200, version: '1.0.0' };
    return new Response(JSON.stringify(r), { status: r.status === 200 ? 200 : 400, headers: { 'Content-Type': 'application/json' } });
  };
}
test.after(() => { globalThis.fetch = realFetch; });

const req = (method, path, body, headers) => new Request(BASE + path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}), body: body == null ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
const signed = (obj, key) => { const raw = JSON.stringify(obj); return { raw, hmac: createHmac('sha512', key || KEY).update(raw).digest('hex') }; };
async function hook(env, obj, key) {
  const s = signed(obj, key);
  return worker.fetch(req('POST', '/oxapay', s.raw, { HMAC: s.hmac }), env);
}
let ipN = 1;
async function newOrder(env, pack) {
  mockGateway();
  const r = await worker.fetch(req('POST', '/order', pack === undefined ? { pack: 'p3' } : pack, { Origin: ORIGIN, 'CF-Connecting-IP': '10.0.0.' + (ipN++) }), env);
  return { r, j: await r.json() };
}

test('sipariş: OxaPay faturası doğru alanlarla açılır, gizli anahtar ve adres döner', async () => {
  const env = mkEnv();
  const { r, j } = await newOrder(env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.match(j.id, /^[A-Za-z0-9_-]{16}$/);
  assert.match(j.k, /^[A-Za-z0-9_-]{24}$/);
  assert.equal(j.url, 'https://pay.oxapay.com/12345678/184747701');
  assert.equal(j.credits, 3);
  assert.equal(calls.length, 1);
  const c = calls[0];
  assert.equal(c.url, 'https://api.oxapay.com/v1/payment/invoice');
  assert.equal(c.init.headers.merchant_api_key, KEY);
  assert.equal(c.body.amount, 5);
  assert.equal(c.body.currency, 'USD');
  assert.equal(c.body.order_id, j.id);
  assert.equal(c.body.callback_url, BASE + '/oxapay');
  assert.equal(c.body.return_url, SITE + '/lab.html#paid=' + j.id);
  assert.equal(c.body.auto_withdrawal, 1);
  assert.equal(c.body.to_currency, 'USDT');
  assert.equal(c.body.fee_paid_by_payer, 0);
  assert.equal(c.body.sandbox, false);
  const saved = JSON.parse(await env.ORDERS.get('o:' + j.id));
  assert.equal(saved.st, 'new'); assert.equal(saved.track, '184747701'); assert.equal(saved.usd, 5);
  assert.equal(env.ORDERS.ttl.get('o:' + j.id), 60 * 60 * 24 * 30);
});

test('kod yalnızca doğru gizli anahtarla ve ödeme gelince verilir; site kodu kabul eder', async () => {
  const env = mkEnv();
  const { j } = await newOrder(env);
  let r = await worker.fetch(req('GET', '/order/' + j.id + '?k=yanlis', null, { Origin: ORIGIN }), env);
  assert.equal(r.status, 403);
  r = await worker.fetch(req('GET', '/order/' + j.id + '?k=' + j.k, null, { Origin: ORIGIN }), env);
  let o = await r.json();
  assert.equal(o.st, 'new'); assert.equal(o.code, undefined);

  // imzası yanlış bildirim reddedilir
  r = await hook(env, { track_id: '184747701', status: 'Paid', type: 'invoice', amount: 5, currency: 'USD', order_id: j.id }, 'baska-anahtar');
  assert.equal(r.status, 400);
  o = JSON.parse(await env.ORDERS.get('o:' + j.id));
  assert.equal(o.st, 'new');

  // önce "ödeniyor", sonra "ödendi"
  r = await hook(env, { track_id: '184747701', status: 'Paying', type: 'invoice', amount: 5, currency: 'USD', order_id: j.id });
  assert.equal(r.status, 200); assert.equal(await r.text(), 'ok');
  assert.equal(JSON.parse(await env.ORDERS.get('o:' + j.id)).st, 'paying');
  r = await hook(env, { track_id: '184747701', status: 'Paid', type: 'invoice', amount: 5, currency: 'USD', order_id: j.id, txs: [{ status: 'confirmed', network: 'BSC' }] });
  assert.equal(await r.text(), 'ok');
  r = await worker.fetch(req('GET', '/order/' + j.id + '?k=' + j.k, null, { Origin: ORIGIN }), env);
  o = await r.json();
  assert.equal(o.st, 'paid');
  assert.match(o.code, /^AD1\.3\.0\.[A-Za-z0-9_-]{12}\.[A-Za-z0-9_-]{86}$/);

  const v = await Pay.verify(o.code);
  assert.equal(v.ok, true); assert.equal(v.credits, 3);
  const red = await Pay.redeem(o.code);
  assert.equal(red.ok, true); assert.equal(Pay.left(), 3);

  // aynı bildirim tekrar gelirse kod değişmez
  await hook(env, { track_id: '184747701', status: 'Paid', type: 'invoice', amount: 5, currency: 'USD', order_id: j.id });
  const again = await (await worker.fetch(req('GET', '/order/' + j.id + '?k=' + j.k), env)).json();
  assert.equal(again.code, o.code);
});

test('eksik tutar, başka siparişin takip numarası ve ödeme dışı bildirimler kod üretmez', async () => {
  const env = mkEnv();
  const a = (await newOrder(env)).j;
  await hook(env, { track_id: '184747701', status: 'Paid', type: 'invoice', amount: 2, currency: 'USD', order_id: a.id });
  let o = JSON.parse(await env.ORDERS.get('o:' + a.id));
  assert.equal(o.st, 'amount'); assert.equal(o.code, undefined);

  const b = (await newOrder(env)).j;
  await hook(env, { track_id: '999', status: 'Paid', type: 'invoice', amount: 5, currency: 'USD', order_id: b.id });
  o = JSON.parse(await env.ORDERS.get('o:' + b.id));
  assert.equal(o.st, 'new');

  let r = await hook(env, { track_id: '184747701', status: 'Confirmed', type: 'payout', amount: 5, currency: 'USDT', order_id: b.id });
  assert.equal(await r.text(), 'ok');
  assert.equal(JSON.parse(await env.ORDERS.get('o:' + b.id)).st, 'new');

  await hook(env, { track_id: '184747701', status: 'Expired', type: 'invoice', amount: 5, currency: 'USD', order_id: b.id });
  assert.equal(JSON.parse(await env.ORDERS.get('o:' + b.id)).st, 'expired');

  r = await hook(env, { track_id: '1', status: 'Paid', type: 'invoice', amount: 5, currency: 'USD', order_id: 'yokboylebirsiparis' });
  assert.equal(await r.text(), 'ok');
});

test('paket, ayar eksikliği, izinli adresler ve ağ hatası', async () => {
  let env = mkEnv();
  let { r } = await newOrder(env, { pack: 'yok' });
  assert.equal(r.status, 400);

  env = mkEnv({ PACKS: '[{"id":"p3","credits":3,"usd":5},{"id":"p10","credits":10,"usd":12}]' });
  ({ r } = await newOrder(env, { pack: 'p10' }));
  assert.equal(r.status, 200);
  assert.equal(calls[0].body.amount, 12);
  assert.equal(calls[0].body.description, 'Challenge Lab · 10');

  env = mkEnv({ OXAPAY_KEY: '' });
  ({ r } = await newOrder(env));
  assert.equal(r.status, 503);

  env = mkEnv();
  r = await worker.fetch(new Request(BASE + '/order', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env);
  assert.equal(r.status, 204); assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  r = await worker.fetch(new Request(BASE + '/order', { method: 'OPTIONS', headers: { Origin: 'https://kotu.example' } }), env);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), null);

  mockGateway({ data: {}, message: 'Invalid merchant API key', error: { type: 'auth' }, status: 401 });
  r = await worker.fetch(req('POST', '/order', { pack: 'p3' }, { Origin: ORIGIN }), env);
  assert.equal(r.status, 502);
  assert.equal(env.ORDERS.m.size, 0);

  globalThis.fetch = async () => { throw new Error('ağ yok'); };
  r = await worker.fetch(req('POST', '/order', { pack: 'p3' }, { Origin: ORIGIN }), env);
  assert.equal(r.status, 502);

  r = await worker.fetch(req('GET', '/order/kisa', null), env);
  assert.equal(r.status, 404);
  r = await worker.fetch(req('GET', '/bilinmeyen', null), env);
  assert.equal(r.status, 404);
});

test('deneme modu ve kodun geçerlilik süresi ayarı', async () => {
  const env = mkEnv({ SANDBOX: '1', CODE_DAYS: '30' });
  const { j } = await newOrder(env);
  assert.equal(calls[0].body.sandbox, true);
  await hook(env, { track_id: '184747701', status: 'Paid', type: 'invoice', amount: 5, currency: 'USD', order_id: j.id });
  const o = await (await worker.fetch(req('GET', '/order/' + j.id + '?k=' + j.k), env)).json();
  const exp = +o.code.split('.')[2];
  assert.equal(exp, Math.floor(Date.now() / 86400000) + 30);
  assert.equal((await Pay.verify(o.code)).ok, true);
});

test('aynı adresten dakikada çok fazla sipariş yavaşlatılır', async () => {
  const env = mkEnv(); mockGateway();
  let last;
  for (let i = 0; i < 9; i++) last = await worker.fetch(req('POST', '/order', { pack: 'p3' }, { Origin: ORIGIN, 'CF-Connecting-IP': '192.0.2.77' }), env);
  assert.equal(last.status, 429);
});
