#!/usr/bin/env node
// Yeni sahip kodu üretir (eski kod geçersiz olur).
// Çıktı: assets/js/config.js → owner.hash alanına yazılacak özet ve yalnızca site sahibine verilecek bağlantı.
// Kodun kendisini hiçbir dosyaya, GitHub'a ya da videoya koyma; sitede yalnızca özeti durur.
// Kullanım: node tools/owner.mjs [site-adresi]
import { randomBytes, createHash } from 'node:crypto';

const site = process.argv[2] || 'https://imranabdulayev66-web.github.io/altin-dusunce/';
const code = randomBytes(18).toString('base64url');                       // 24 karakter, tahmin edilemez
const hash = createHash('sha256').update('ad-owner:' + code).digest('hex');
console.log('owner.hash: "' + hash + '"');
console.log('Sahip bağlantısı: ' + site + '#sahip=' + code);
