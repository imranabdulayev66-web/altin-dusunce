# Otomatik ödeme sunucusu (ücretsiz)

**Ne yapar:** Ziyaretçi Lab raporunda "USDT ile öde"ye basınca OxaPay'de ödeme sayfası açılır. Ödeme gelince bu sunucu erişim kodunu üretir; site hakları kendiliğinden ekler. OxaPay parayı senin kayıtlı adresine (ör. Binance USDT yatırma adresin) kendiliğinden gönderir.

**Maliyet:** Cloudflare Workers ücretsiz planı (günde 100.000 istek) ve OxaPay'in işlem ücreti (%0,4). Ödeyen kişi yalnızca kendi cüzdanının gönderme ücretini öder.

**Güvenlik:** OxaPay anahtarı ve erişim kodu gizli anahtarı yalnızca Cloudflare'de "Secret" olarak durur; bu depoya ve GitHub'a asla konmaz. Kart numarası ya da cüzdan anahtarı bu sunucudan geçmez.

## Kurulum (bir kez)

1. **OxaPay:** hesap aç → Merchant API Key oluştur → *Address List* bölümüne Binance USDT yatırma adresini ekle (ağ seçimine dikkat: BEP20 ya da TRC20).
2. **Erişim kodu anahtarı** (kendi bilgisayarında, proje klasörünün dışında): `node tools/codes.mjs keygen ~/altin-dusunce-anahtar` → ekrana çıkan genel anahtarı `assets/js/config.js` → `pay.publicKey` alanına yaz.
3. **Cloudflare:** hesap aç → *Workers & Pages* → *Create* → boş bir worker oluştur → kodunu `worker/pay-worker.js` ile değiştir → *Deploy*.
4. Worker → *Settings → Variables and Secrets*:
   - `OXAPAY_KEY` (Secret): OxaPay Merchant API Key
   - `SIGN_KEY` (Secret): `private.pem` dosyasının içeriği
   - `SITE_URL`: sitenin adresi, ör. `https://imranabdulayev66-web.github.io/altin-dusunce`
   - `SANDBOX` = `1` (önce deneme; çalışınca sil)
5. *Storage & Databases → KV* → `altin-dusunce-orders` oluştur → worker → *Bindings* → KV namespace, değişken adı `ORDERS`.
6. `assets/js/config.js`: `pay.enabled = true`, `pay.api = "https://<worker-adı>.<hesap>.workers.dev"`.

İsteğe bağlı: `PACKS` (başka paketler, ör. `[{"id":"p3","credits":3,"usd":5},{"id":"p10","credits":10,"usd":12}]`; aynısını `config.js` → `pay.packs` içine de yaz), `UNDERPAID` (kabul edilen eksik ödeme yüzdesi, varsayılan 1), `CODE_DAYS` (kodun geçerlilik günü, varsayılan süresiz).

## Komut satırıyla (isteğe bağlı)

`wrangler.toml` hazırdır: `npx wrangler kv namespace create ORDERS` çıktısındaki kimliği dosyaya yaz, sonra `npx wrangler secret put OXAPAY_KEY`, `npx wrangler secret put SIGN_KEY` ve `npx wrangler deploy`.

## Deneme

`node --test tests/payworker.test.mjs` sunucunun mantığını (imzalı bildirim, kodun yalnızca sahibine verilmesi, eksik tutar, tekrar gelen bildirim) taklit ağ ile dener. `python3 tools/check_autopay.py /tmp/apay tr,ar` sitedeki akışı tarayıcıda dener.
