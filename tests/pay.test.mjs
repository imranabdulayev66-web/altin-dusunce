// Erişim kodları: imza doğrulama, süre, cüzdan ve hak harcama
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { generateKeyPairSync, sign } from 'node:crypto';
import { makeCode } from '../tools/codes.mjs';

const require = createRequire(import.meta.url);
const Pay = require('../assets/js/pay.js');
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const pub = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const reset = () => Pay._store.set({ codes: {}, unlocked: [] });
globalThis.AD_CONFIG = { pay: { enabled: true, publicKey: pub } };

test('kapalıyken ya da anahtar yokken etkin değil', () => {
  globalThis.AD_CONFIG = { pay: { enabled: false, publicKey: pub } };
  assert.equal(Pay.enabled(), false);
  globalThis.AD_CONFIG = { pay: { enabled: true, publicKey: '' } };
  assert.equal(Pay.enabled(), false);
  globalThis.AD_CONFIG = { pay: { enabled: true, publicKey: pub } };
  assert.equal(Pay.enabled(), true);
});

test('geçerli kod doğrulanır, boşluk ve satır sonu temizlenir', async () => {
  const code = makeCode(privateKey, 3, 30);
  const r = await Pay.verify(code);
  assert.equal(r.ok, true);
  assert.equal(r.credits, 3);
  const messy = '  ' + code.slice(0, 40) + '\n' + code.slice(40) + ' ';
  assert.equal((await Pay.verify(messy)).ok, true);
});

test('değiştirilmiş, bozuk ve süresi dolmuş kodlar reddedilir', async () => {
  const code = makeCode(privateKey, 1, 0);
  const forged = code.replace(/^AD1\.1\./, 'AD1.9.');
  assert.equal((await Pay.verify(forged)).reason, 'sig');
  assert.equal((await Pay.verify('merhaba')).reason, 'format');
  assert.equal((await Pay.verify('')).reason, 'format');
  const other = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
  assert.equal((await Pay.verify(makeCode(other, 1, 0))).reason, 'sig');
  const data = `AD1.1.${Pay._today() - 1}.abcdefgh12`;
  const old = data + '.' + b64u(sign('sha256', Buffer.from(data), { key: privateKey, dsaEncoding: 'ieee-p1363' }));
  assert.equal((await Pay.verify(old)).reason, 'expired');
});

test('cüzdan: ekleme, tekrar ekleme, hak harcama', async () => {
  reset();
  const a = makeCode(privateKey, 2, 0), b = makeCode(privateKey, 1, 10);
  assert.deepEqual(await Pay.redeem(a), { ok: true, left: 2 });
  assert.equal((await Pay.redeem(a)).reason, 'dupe');
  assert.equal((await Pay.redeem(b)).left, 3);
  assert.equal(Pay.unlock(101), true);
  assert.equal(Pay.unlock(101), true, 'aynı değerlendirme ikinci kez hak harcamaz');
  assert.equal(Pay.left(), 2);
  assert.equal(Pay.isUnlocked(101), true);
  // süresi önce dolacak kod önce harcanır
  assert.equal(Pay._store.get().codes[Object.keys(Pay._store.get().codes).find(k => Pay._store.get().codes[k].exp)].used, 1);
  assert.equal(Pay.unlock(102), true);
  assert.equal(Pay.unlock(103), true);
  assert.equal(Pay.left(), 0);
  assert.equal(Pay.unlock(104), false);
  assert.equal(Pay.isUnlocked(104), false);
});
