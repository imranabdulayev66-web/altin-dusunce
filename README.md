# Altın Düşünce

Kripto paralar, altın ve gümüş piyasalarını yeni başlayanlara sade dille anlatan, geçmiş veriyle işlem pratiği yaptıran eğitim platformu. Marka yönü: sıcak siyah zemin, parlak metalik altın, İmran Abdullayev · Altın Düşünce kanal logosu.

Site 15 dilde açılır: Türkçe, Azərbaycanca, English, Русский, Deutsch, Français, Español, Português, العربية (sağdan sola), हिन्दी, 中文, 日本語, 한국어, Tiếng Việt, Bahasa Indonesia.

Site tamamen statiktir (HTML + CSS + JavaScript). Derleme adımı, sunucu, veritabanı ya da ücretli hizmet gerektirmez.

## Sayfalar

| Sayfa | İçerik |
|---|---|
| `index.html` | Ana sayfa: logolu hareketli giriş, canlı BTC grafiği, piyasa özeti, Challenge Lab tanıtımı, kanal kartı |
| `piyasa.html` | Piyasa ekranı: fiyat, 24s değişim, hacim, oynaklık, aktivite, alıcı payı, korku endeksi, sıralamalar, haber akışı |
| `lab.html` | Trader Challenge Lab: gizli mumlarla geçmiş gün pratiği, rapor, prop-firm tarzı kural uyumu, yerel geçmiş |
| `ogren.html` | Öğrenme merkezi: 45 terimlik sade sözlük, arama, "ne ölçer / ne ölçmez" |
| `hakkinda.html` | Veri kaynakları, hesaplama yöntemi, simülasyon koşulları, kural kategorileri, risk uyarısı, gizlilik, yol haritası |

## Dosya yapısı

```
assets/css/site.css      Tasarım sistemi (renkler, yazı, kartlar, butonlar)
assets/js/config.js      Ayarlar: sosyal medya linkleri, video linkleri, yenileme süreleri
assets/js/i18n.js        Çok dilli sistem: dil seçimi, çeviri, sayı/tarih biçimi, sağdan sola
assets/i18n/*.js         Dil dosyaları (tools/i18n ile üretilir, elle düzenlenmez)
assets/js/core.js        Ortak araçlar, veri istemcisi (Binance + Alternative.me), demo veri, açıklama paneli
assets/js/chart.js       Bağımlılıksız mum grafiği
assets/js/sim.js         Challenge Lab simülasyon motoru (koşullar burada)
assets/js/rules.js       Kural kategorileri ve uyum değerlendirmesi
assets/js/glossary.js    Sözlük terimlerinin listesi (metinler dil dosyalarında)
assets/js/*.js           Sayfa kodları (home, market, lab, learn, about)
assets/fonts/            Montserrat yazı tipi (Latin, Kiril, Vietnam alt kümeleri; OFL lisansı: OFL-Montserrat.txt)
assets/img/              Logo (kalkan + yazı), uygulama simgeleri, kanal afişi, paylaşım görseli
data/news.json           Otomatik haber başlıkları (GitHub Actions yazar)
data/news-sources.json   Haber kaynakları listesi
scripts/fetch-news.mjs   Haber toplayıcı (Node 20+, bağımlılıksız)
tests/                   Motor, kural, haber ayrıştırıcı ve dil dosyası testleri
tools/                   Sayfa üretici (pages.py), dil kaynakları (tools/i18n), tarayıcı kontrolleri
```

## Ücretsiz yayın (GitHub Pages)

1. Depo **Public** olmalı (ücretsiz GitHub Pages için).
2. GitHub'da depoda **Settings → Pages** bölümüne gir.
3. **Source: Deploy from a branch**, **Branch: main**, klasör **/ (root)** seç ve **Save**'e bas.
4. Birkaç dakika sonra site şu adreste açılır: `https://imranabdulayev66-web.github.io/altin-dusunce/`

Daha sonra alan adı (domain) alınırsa aynı ekrandan **Custom domain** eklenir; `robots.txt` ve `sitemap.xml` içindeki adres güncellenir.

## Haber akışı

`.github/workflows/haberler.yml` iki saatte bir çalışır, `data/news-sources.json` içindeki RSS akışlarından yalnızca başlık, kaynak, saat ve bağlantıyı alır ve değişiklik varsa `data/news.json` dosyasını günceller. Elle çalıştırmak için: **Actions → Haber akışı → Run workflow**.

## Diller

- Ziyaretçi ilk kez geldiğinde cihazının dili destekleniyorsa o dil açılır; değilse Türkçe. Sağ üstteki dil düğmesinden değiştirilir, seçim tarayıcıda saklanır.
- Türkçe, Azərbaycanca, English ve Русский tamdır (45 terimlik sözlük dahil). Diğer 11 dilde bütün arayüz, göstergeler ve Lab çevrilidir; sözlükteki terim açıklamaları şimdilik İngilizce gösterilir (sayfada bunu söyleyen bir not çıkar).
- Metinlerin kaynağı `tools/i18n/<dil>-*.json` dosyalarıdır (`tr-ui.json` asıl kaynak). Bir metni değiştirince:

```
python3 tools/i18n/build.py      # dil dosyalarını üretir, eksik/uyumsuz anahtarları raporlar
python3 tools/pages.py           # HTML sayfalarını yeniden üretir (sayfa metni değiştiyse)
```

- `{v}`, `{n}` gibi yer tutucular her dilde aynı kalmalıdır; test bunu denetler. Sayıya göre değişen ifadeler için `anahtar#one`, `anahtar#few` biçimleri kullanılabilir (ör. Rusça).

## Ayarlar

- **Sosyal medya:** `assets/js/config.js` içindeki `social` alanına linkleri yaz; boş olanlar gösterilmez.
- **Videolar:** `videos` alanına `"terim-kimligi": "video linki"` ekle (ör. `"risk-odul"`), sözlükte "videoyu izle" düğmesi çıkar.
- **Logo:** Kanal afişinden çıkarıldı: `assets/img/logo-shield.png` (kalkan), `wordmark*.png` (yazı), `icon-*.png` ve `favicon-64.png` (simgeler), `banner.jpg` (afiş), `og.jpg` (paylaşım görseli).

## Veri ve lisans notları

- **Binance açık API:** Fiyat, 24 saatlik istatistik ve mum verisi tarayıcıdan doğrudan alınır; yalnızca Binance spot piyasasını gösterir. Ücretli bir ürüne (ör. veri/test paketleri) geçmeden önce Binance'in veri kullanım koşulları incelenmeli.
- **Alternative.me Korku ve Açgözlülük Endeksi:** Ticari kullanıma, verinin hemen yanında kaynak gösterilmesi şartıyla izin verilir; sitede kaynak her zaman verinin yanında yazılıdır.
- **Haberler:** Yalnızca başlık + bağlantı; haber metni kopyalanmaz. Kaynakların koşulları ücretli ürüne geçmeden önce kontrol edilmeli.
- **Altın ve gümüş:** Spot altın (XAUUSD) ve gümüş için lisanslı kaynak seçilene kadar altın için PAXG, "altın göstergesi" etiketiyle kullanılır.
- Bağlantı kurulamazsa sitede sahte rakam gösterilmez; kullanıcı isterse açıkça etiketli "Demo veri" moduna geçebilir.
- API anahtarı gerekmez. İleride gerekirse anahtarlar asla bu depoya yazılmaz; GitHub Secrets ya da sunucu tarafında tutulur.

## Testler

```
node --test tests/*.test.cjs tests/*.test.mjs
```

Her `main` güncellemesinde `.github/workflows/test.yml` testleri otomatik çalıştırır.

## Yol haritası

| Sürüm | İçerik | Durum |
|---|---|---|
| V0 | Siyah-altın tasarım, gerçek logo, mobil menü, ana sayfa | Hazır |
| V1 | Kripto piyasa ekranı, kaynak ve güncelleme zamanı | Hazır |
| V1.1 | Altın / gümüş | Altın için PAXG göstergesi; lisanslı spot veri bekleniyor |
| V1.2 | Açıklamalı metrikler ve öğrenme merkezi | Hazır |
| V2 | Haber akışı, aktivite ve volatilite sıralaması | Hazır (haberler yayından sonra dolar) |
| V3 | Geçmiş veri simülatörü, mum mum ilerleme | Hazır (ücretsiz sürümde mumlar tarayıcıya yüklenir) |
| V4 | Performans raporu, kural kategorileri | Hazır |
| Diller | 15 dil desteği, sağdan sola (Arapça) | Hazır |
| V5 | Hesap, paket satın alma, ödeme, sunucudan mum açma | Sırada |
| V6 | İleri grafik araçları, gelişmiş replay | Sırada |

Bu sitedeki hiçbir içerik yatırım tavsiyesi değildir.
