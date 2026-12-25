#!/usr/bin/env node
/* Altın Düşünce — değerlendirme erişim kodları üretici (yalnızca satıcının kendi bilgisayarında çalıştırılır).

   1) Anahtar çifti oluştur (bir kez):
        node tools/codes.mjs keygen ~/altin-dusunce-anahtar
      Gizli anahtar o klasöre yazılır. Bu dosyayı KİMSEYLE paylaşma, GitHub'a YÜKLEME.
      Ekrana çıkan genel anahtarı assets/js/config.js içindeki pay.publicKey alanına yapıştır.

   2) Kod üret (her satış için):
        node tools/codes.mjs make ~/altin-dusunce-anahtar/private.pem 1        → 1 adet, 1 haklı, süresiz kod
        node tools/codes.mjs make ~/altin-dusunce-anahtar/private.pem 5 3 365  → 5 adet, 3'er haklı, 365 gün geçerli kod

   Kod biçimi: AD1.<hak>.<son gün>.<kimlik>.<imza>  (imza: ECDSA P-256 + SHA-256, ham r||s) */
import { generateKeyPairSync, createPrivateKey, sign, randomBytes } from 'node:crypto';
import { writeFileSync, readFileSync, mkdirSync, existsSync, realpathSync } from 'node:fs';
import { join, resolve, dirname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const b64u = buf => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const isMain = !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
const [cmd, ...args] = isMain ? process.argv.slice(2) : [];

function usage() {
  console.log('Kullanım:\n  node tools/codes.mjs keygen <klasör>\n  node tools/codes.mjs make <private.pem> [adet=1] [hak=1] [gün=0 (süresiz)]');
  process.exit(1);
}

export function makeCode(privateKey, credits = 1, days = 0, now = Date.now()) {
  const exp = days > 0 ? Math.floor(now / 86400000) + days : 0;
  const data = `AD1.${credits}.${exp}.${b64u(randomBytes(9))}`;
  const sig = sign('sha256', Buffer.from(data), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${data}.${b64u(sig)}`;
}

if (cmd === 'keygen') {
  if (!args[0]) usage();
  const dir = resolve(args[0].replace(/^~(?=$|\/)/, process.env.HOME || '~'));
  const rel = relative(realpathSync(REPO), dir);
  if (rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))) {
    console.error('Gizli anahtarı proje klasörünün içine koyma (yanlışlıkla GitHub\'a yüklenebilir). Başka bir klasör seç.');
    process.exit(1);
  }
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'private.pem');
  if (existsSync(file)) { console.error('Bu klasörde zaten bir anahtar var: ' + file + '\nEskisini silmek eski kodları geçersiz kılar.'); process.exit(1); }
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  writeFileSync(file, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  console.log('Gizli anahtar yazıldı: ' + file + '  (paylaşma, yedekle)');
  console.log('\nconfig.js → pay.publicKey için genel anahtar:\n' + publicKey.export({ type: 'spki', format: 'der' }).toString('base64'));
} else if (cmd === 'make') {
  if (!args[0]) usage();
  const key = createPrivateKey(readFileSync(resolve(args[0].replace(/^~(?=$|\/)/, process.env.HOME || '~'))));
  const n = Math.max(1, Math.min(500, parseInt(args[1] || '1', 10) || 1));
  const credits = Math.max(1, Math.min(999, parseInt(args[2] || '1', 10) || 1));
  const days = Math.max(0, parseInt(args[3] || '0', 10) || 0);
  for (let i = 0; i < n; i++) console.log(makeCode(key, credits, days));
} else if (isMain) usage();
