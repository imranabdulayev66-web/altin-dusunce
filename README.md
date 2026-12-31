# Altın Düşünce

Kripto paralar, altın ve gümüş piyasalarını yeni başlayanlara sade dille anlatan, geçmiş veriyle işlem pratiği yaptıran eğitim platformu. Marka yönü: hafif mavi alt tonlu "gece siyahı" zemin, parlak metalik altın, İmran Abdullayev · Altın Düşünce kanal logosu.

**Renkler (Aralık 2026):** Zemin kahverengiye çalan siyah yerine hafif mavi alt tonlu gece siyahıdır (`--bg: #0a0e16`): logo ve marka siyah-altın kalır, ama göz daha az yorulur, altın daha parlak görünür. Mavi/lacivert güven, sakinlik ve odak; altın değer ve başarı hissi verir; turkuaz ve gök mavisi ferahlık ve çeşitlilik katar (ana sayfa bölüm simgeleri: Piyasa mavi, Öğrenme turkuaz, Lab altın). Altın yalnızca önemli düğme ve vurgularda kullanılır ki değerini korusun. Yazılar saf beyaz değil, yumuşak beyaz ve gri-mavidir (`--ink`, `--ink2`, `--ink3`). Bütün renkler `assets/css/site.css` başındaki değişkenlerden ve grafik için `assets/js/chart.js` içindeki `C` nesnesinden gelir.

Site 15 dilde açılır: Türkçe, Azərbaycanca, English, Русский, Deutsch, Français, Español, Português, العربية (sağdan sola), हिन्दी, 中文, 日本語, 한국어, Tiếng Việt, Bahasa Indonesia.

Site tamamen statiktir (HTML + CSS + JavaScript). Derleme adımı, sunucu, veritabanı ya da ücretli hizmet gerektirmez.

## Sayfalar

| Sayfa | İçerik |
|---|---|
| `index.html` | Ana sayfa: logolu hareketli giriş, canlı BTC grafiği, piyasa özeti, Challenge Lab tanıtımı, kanal kartı |
| `piyasa.html` | Piyasa ekranı: fiyat, 24s değişim, hacim, oynaklık, aktivite, alıcı payı, korku endeksi, sıralamalar, haber akışı |
| `grafik.html` | Grafik: canlı veri (Binance akışı, olmazsa 5 sn'de bir yenileme), sembol arama, 1 dk–1 hafta, mum / Heikin Ashi / çubuk / çizgi / alan, 45 gösterge + seans şeritleri (aranır, ayarlanır, ekran üstünden açılıp kapanır; gösterge satırları bir okla gizlenir, alt pencere adları da), çizimler (soldan açılan "Çizim araçları" penceresinde 29 araç: çizgiler, kanal, Fibonacci, Gann, Elliott, XABCD, şekiller, fırça, yazı ve işaretler, ölçüm, uzun / kısa pozisyon; basıp sürükleyerek ya da nokta nokta çizilir, dokununca seçilir, taşınır, uçlarından değişir, silinir; geri al; mıknatıs, gizle / göster; yıldızlanan araçlar sürüklenebilir favori çubuğunda), sola kaydırınca eski mumlar, ekran görüntüsü, tam ekran; ayarlar ve çizimler cihazda saklanır |
| `saatler.html` | Piyasa saatleri: canlı saat (yerel / UTC), şu an açık seanslar (Sidney, Tokyo, Londra, New York) ve sıradaki açılış/kapanışlar, bugünün seans çizelgesi ve kesişimler (yaz saati kendiliğinden), kriptoda saat saat tipik hacim / hareket (son ~40 günün 1 saatlik Binance mumlarından, tarayıcıda hesaplanır), gün × saat yoğunluk haritası, "şu an ne kadar yoğun" göstergesi. Piyasa sayfasında da açık seansları gösteren bir şerit vardır |
| `lab.html` | Trader Challenge Lab: gizli mumlarla geçmiş gün pratiği; grafik sayfasındaki aynı 45 gösterge, seans şeritleri ve ayarları, aynı çizim araçları penceresi, tam ekran; puanlı değerlendirme (0–100, seviye), uygun fon programı türleri (firma adı yok), gelişim önerileri, paylaşılabilir sonuç kartı; prop-firm tarzı kural uyumu, yerel geçmiş |
| `ogren.html` | Öğrenme merkezi: 50 terimlik sade sözlük (göstergeler dahil), arama, "ne ölçer / ne ölçmez" |
| `hakkinda.html` | Veri kaynakları, hesaplama yöntemi, simülasyon koşulları, kural kategorileri, değerlendirme yöntemi, risk uyarısı, gizlilik, yol haritası |

## Dosya yapısı

```
assets/css/site.css      Tasarım sistemi (renkler, yazı, kartlar, butonlar)
assets/js/config.js      Ayarlar: sosyal medya linkleri, video linkleri, yenileme süreleri
assets/js/i18n.js        Çok dilli sistem: dil seçimi, çeviri, sayı/tarih biçimi, sağdan sola
assets/i18n/*.js         Dil dosyaları (tools/i18n ile üretilir, elle düzenlenmez)
assets/js/core.js        Ortak araçlar, veri istemcisi (Binance + Alternative.me), demo veri, açıklama paneli
assets/js/chart.js       Bağımlılıksız mum grafiği: gösterge pencereleri, hacim profili, pivotlar, bulut, artı imleç, çizimler
assets/js/chart-ui.js    Araç çubuğu, ekran üstü gösterge satırları, gösterge paneli (arama), ayar penceresi
assets/js/indicators.js  45 teknik gösterge + seans şeritleri: girdiler, çizgiler, hesaplar (geçmiş mumlarla; geleceği görmez)
assets/js/evaluate.js    Değerlendirme: puan, seviye, program türü uyumu, öneriler
assets/js/pay.js         Ücretli değerlendirme: erişim kodları, otomatik ödeme siparişi (varsayılan kapalı)
worker/pay-worker.js     Otomatik ödeme sunucusu (Cloudflare Worker + OxaPay; kurulum: worker/README.md)
assets/js/terminal.js    Grafik sayfası: veri, canlı akış, sembol seçimi, ayarlar
assets/js/paper.js       Sahip: demo hesap (sanal işlem, emirler, stop / hedef denetimi, günlük, istatistik)
assets/js/sessions.js    Seans saatleri: yerel mesai saatleri + IANA saat dilimleri (yaz saati Intl ile), forex haftası, kesişimler, sıradaki olaylar; grafikteki seans şeritleri de bunu kullanır
assets/js/hours.js       Piyasa saatleri sayfası: saat, çizelge, en yoğun saatler, ısı haritası, yoğunluk göstergesi
sw.js                    Servis çalışanı: sayfa kabuğu çevrimdışı açılır (pages.py üretir; piyasa verisi önbelleğe alınmaz)
manifest.webmanifest     Uygulama olarak yükleme: ad, simgeler, kısayollar (Grafik, Lab, Piyasa)
assets/js/sim.js         Challenge Lab simülasyon motoru (koşullar burada)
assets/js/rules.js       Kural kategorileri ve uyum değerlendirmesi
assets/js/glossary.js    Sözlük terimlerinin listesi (metinler dil dosyalarında)
assets/js/*.js           Sayfa kodları (home, market, lab, learn, about)
assets/fonts/            Montserrat yazı tipi (Latin, Kiril, Vietnam alt kümeleri; OFL lisansı: OFL-Montserrat.txt)
assets/img/              Logo (kalkan + yazı), uygulama simgeleri, kanal afişi, paylaşım görseli
data/news.json           Otomatik haber başlıkları (GitHub Actions yazar)
data/news-sources.json   Haber kaynakları listesi
scripts/fetch-news.mjs   Haber toplayıcı (Node 20+, bağımlılıksız)
tests/                   Motor, gösterge kataloğu, kural, haber ayrıştırıcı ve dil dosyası testleri
tools/                   Sayfa üretici (pages.py), dil kaynakları (tools/i18n), tarayıcı kontrolleri (check.py, check_langs.py, check_term.py, check_touch.py, check_hours.py, check_nav.py, check_pay.py, check_autopay.py), erişim kodu üretici (codes.mjs)
```

## Ücretsiz yayın (GitHub Pages)

1. Depo **Public** olmalı (ücretsiz GitHub Pages için).
2. GitHub'da depoda **Settings → Pages** bölümüne gir.
3. **Source: Deploy from a branch**, **Branch: main**, klasör **/ (root)** seç ve **Save**'e bas.
4. Birkaç dakika sonra site şu adreste açılır: `https://imranabdulayev66-web.github.io/altin-dusunce/`

Daha sonra alan adı (domain) alınırsa aynı ekrandan **Custom domain** eklenir; `robots.txt` ve `sitemap.xml` içindeki adres güncellenir.

## Haber akışı

`.github/workflows/haberler.yml` iki saatte bir çalışır, `data/news-sources.json` içindeki RSS akışlarından yalnızca başlık, kaynak, saat ve bağlantıyı alır ve değişiklik varsa `data/news.json` dosyasını günceller. Elle çalıştırmak için: **Actions → Haber akışı → Run workflow**.

Kaynak (30 Aralık 2026'dan beri): yalnızca **Cointelegraph**. Koşulları, kaynak açıkça gösterilerek alıntıya izin veriyor; ticari kullanım (reklam, ücretli bölüm) için önceden yazılı izin istiyor. CoinDesk (yalnızca kişisel ve ticari olmayan kullanım, izinsiz yeniden yayın yok) ve FXStreet (izinsiz çoğaltma yok, bağlantı için bile izin) çıkarıldı. Sitede reklam ya da ücretli bölüm açılmadan önce Cointelegraph'tan yazılı izin alınmalı ya da haber akışı kapatılmalı.

## Diller

- Ziyaretçi ilk kez geldiğinde cihazının dili destekleniyorsa o dil açılır; değilse Türkçe. Sağ üstteki dil düğmesinden değiştirilir, seçim tarayıcıda saklanır.
- Türkçe, Azərbaycanca, English ve Русский tamdır (50 terimlik sözlük dahil). Diğer 11 dilde bütün arayüz, göstergeler ve Lab çevrilidir; sözlükteki terim açıklamaları şimdilik İngilizce gösterilir (sayfada bunu söyleyen bir not çıkar).
- Metinlerin kaynağı `tools/i18n/<dil>-*.json` dosyalarıdır (`tr-ui.json` asıl kaynak). Bir metni değiştirince:

```
python3 tools/i18n/build.py      # dil dosyalarını üretir, eksik/uyumsuz anahtarları raporlar
python3 tools/pages.py           # HTML sayfalarını yeniden üretir (sayfa metni değiştiyse)
```

- `{v}`, `{n}` gibi yer tutucular her dilde aynı kalmalıdır; test bunu denetler. Sayıya göre değişen ifadeler için `anahtar#one`, `anahtar#few` biçimleri kullanılabilir (ör. Rusça, Arapça). Arapça metinlerde yüzde, aralık ve oranlar (ör. `3–4%`) yön karışmasın diye görünmez yön işaretleri (U+2066 … U+2069) arasına alınır.

## Ayarlar

- **Sosyal medya:** `assets/js/config.js` içindeki `social` alanına linkleri yaz; boş olanlar gösterilmez.
- **Videolar:** `videos` alanına `"terim-kimligi": "video linki"` ekle (ör. `"risk-odul"`), sözlükte "videoyu izle" düğmesi çıkar.
- **Logo:** Kanal afişinden çıkarıldı: `assets/img/logo-shield.png` (kalkan), `wordmark*.png` (yazı), `icon-*.png` ve `favicon-64.png` (simgeler), `banner.jpg` (afiş), `og.jpg` (paylaşım görseli).

## Grafik ve uygulama olarak kullanım

- Grafik motoru (`assets/js/chart.js`) sıfırdan yazılmıştır; başka bir şirketin kodu, adı, logosu ya da tasarımı kullanılmaz.
- Yakınlaştırma: iki parmak, fare tekerleği (Lab ve piyasa penceresinde önce grafiğe bir kez tıklanır ya da Ctrl + tekerlek; böylece sayfa kaydırması bozulmaz), grafiğin sol altındaki − + düğmeleri. Çift dokunuş ya da ↺ her şeyi sıfırlar.
- **Fare:** sağdaki fiyat ölçeğinin üstünde tekerlek fiyat ölçeğini uzatır / kısaltır (aşağı: uzaklaşır; sürüklemekle aynı, "Oto" geri getirir). Orta tuşa (tekerleğe) basılı tutup sürüklemek grafiği kaydırır, fiyat ölçeğinde ölçekler, zaman ölçeğinde zamanı yakınlaştırır; çizim aracı seçiliyken bile çizmez, çizim tutmaz, seçmez; tarayıcının orta tuş kaydırması grafikte açılmaz.
- **İki parmak:** parmakların ortasındaki mum parmakların altında kalır (yaygın grafik uygulamalarındaki gibi); en son mum ekrandayken sağ kenar sabit kalır (küçültünce sağda boşluk açılmaz). İki parmakla birlikte kaydırmak grafiği birebir kaydırır; parmaklardan biri kalkınca kalan parmakla kaydırma sıçramadan sürer. İki parmak fiyat ölçeğinin üstündeyse fiyat ölçeği yakınlaşır. Grafiğin ve üstündeki yazıların üstünde tarayıcının kendi sayfa büyütmesi (iPhone Safari dahil) çalışmaz. Fare tekerleği de imlecin altındaki mumu yerinde tutar. Telefonda en fazla yaklaşık 280 mum görünecek kadar uzaklaşılır.
- **Dokunmatik ekranda (grafik sayfası, piyasa penceresi, Lab):** grafiğin üstündeki bütün dokunuşlar grafiğindir. Tek parmak grafiği her yöne kaydırır (belirgin dikey hareket otomatik ölçeği bırakır; yatay kaydırırken parmağın biraz kayması ölçeği bozmaz). Fiyat ölçeği sağdaki fiyatlardan tek parmakla, beklemeden sürüklenir; zaman ölçeği alttaki saatlerden. Sayfa, grafiğin dışından (üstteki düğmeler, alttaki yazılar) kaydırılır. Ana sayfanın küçük grafiğinde dikey kaydırma yine sayfanındır; orada eksen için basılı tutup sürüklenir.
- **Boş alan:** mumlar sağa doğru ekranın sol kenarına yakın yere kadar, yukarı-aşağı ekranın kenarına kadar itilebilir (not yazmak, anlatmak için). Mumlar hiçbir zaman tamamen kaybolmaz: en az onda biri ekranda kalır.
- Elle ölçekte sağ üstte **Oto** düğmesi çıkar (ya da ölçeğe çift dokunulur): otomatik ölçeğe döner. Dikey ölçek aşırı büyüyüp küçülmez.
- **Çizimler (profesyonel grafik uygulamalarındaki gibi, kendi kodumuz):** aracı seç, ilk noktaya bas ve parmağını (fareyi) kaldırmadan sürükle; ikinci nokta parmağı izler, bırakınca çizim biter. İstersen iki ayrı dokunuşla da çizilir. Sürüklerken noktanın yerini kesik çizgiler ve eksenlerdeki fiyat-zaman etiketleri gösterir (parmak noktayı örtse de). Zaman en yakın mumun yerine oturur.
  - Yeni çizim seçili kalır: uçlarında tutma noktaları çıkar, fiyatları eksende yazar. Gövdeden tutup sürüklemek bütün çizimi, uçtan tutmak yalnızca o noktayı taşır (dikdörtgende dört köşe; kenar ortalarındaki küçük noktalar yalnızca o kenarı oynatır: üst / alt yukarı-aşağı, sol / sağ yana). Çizime dokununca seçilir, boş yere dokununca seçim kalkar; seçili olmayan çizime basılı tutunca da seçilip sürüklenir. Fareyle her çizim doğrudan sürüklenir.
  - Seçili çizimin üstünde küçük bir çubuk çıkar: **ayarlar** (dişli), **kilit**, (yazıda) **düzenle** ve **Sil** (ya da Delete). Çubuk yüzen favori çubuğunun altında kalacaksa çizimin öbür yanına geçer.
    - **Ayarlar:** renk (aracın kendi rengi, 10 hazır renk, istenen başka renk), ton (seçili rengin koyudan açığa 5 tonu), saydamlık (%0–90), kalınlık (1–4) ve çizgi türü (düz, kesik, noktalı). Yazıda ve ok işaretlerinde yalnızca renk, ton ve saydamlık; fırçada çizgi türü yok. Pencere renk değişirken çizim görünsün diye önce çizimin yanına açılır; yer yoksa çubuğun altına / üstüne (sığmazsa kendi içinde kayar). Dışarı dokununca ya da Esc ile kapanır. Bir pencerede yapılan bütün değişiklikler tek **Geri al** ile geri gelir. Son seçilen görünüş o aracın yeni çizimlerine de geçer (`ad.dt.sty`); "aracın kendi rengi" varsayılana döndürür.
    - **Kilit:** kilitli çizim seçilir (kilidi açmak, ayarlamak, silmek için) ama taşınmaz, uçlarından değişmez; üstünden sürükleyince grafik kayar. Kilit ve görünüş çizimle birlikte saklanır (`lk`, `c`, `op`, `w`, `ls`).
    - **Pozisyon kutusu** (uzun / kısa): hedef, stop ve risk/ödül yazıları yalnızca kutu seçiliyken (bir kez dokununca) görünür; seçili değilken yalnızca yeşil-kırmızı alanlar kalır. Kutunun renk ayarı yok (kilit, hesap ve sil var).
    - **Risk ve lot hesabı** (pozisyon kutusunda, herkese açık): seçili kutunun kırmızı alanındaki düğmeye ("+ Risk") dokunmak, çubuktaki hesap makinesi ya da kutuya çift tıklamak pencereyi açar. Giriş, stop ve hedef kutudan gelir; burada değişirse kutu da değişir (stop girişin bir yanında, hedef öbür yanında olmalı). Kasa ($) ve iki yol: **Riskten lot** (stopta kaybedilecek para $ ya da kasanın %'si yazılır, lot bulunur) ya da **Lottan risk** (lot yazılır, stopta kayıp ve hedefte kazanç bulunur). Sonuç: lot (ve birim), pozisyon değeri ve kasanın kaç katı olduğu, stopta kayıp, hedefte kazanç, risk/ödül. Kutu seçiliyken yazılar da bunu gösterir: hedefte "+$", stopta "−$", girişte "R:R · Lot". "1 lot = kaç birim" her birim için saklanır (`ad.pos.cs`; varsayılan 1; ör. aracı kurumda altında 1 lot 100 ons ise 100 yazılır). Komisyon ve kayma hesaba katılmaz. Son ayarlar yeni kutulara da geçer (`ad.pos`; kutuda `z`). Sayılar 1.550,81 / 1550.81 / 100.000 biçimlerinde okunur.
  - Araç seçilince açıklama yazısı çıkmaz. Fareyle **sağ tık** seçili aracı bırakır (yarım kalan çizim de gider, çizim yapmaz); araç yoksa seçili çizimi bırakır. Tarayıcının sağ tık menüsü grafikte açılmaz. Dokunmatik ekranda yakınlaştırma düğmelerinin yanında aracın simgesi ve × çıkar: × aracı bırakır. Esc de bırakır.
  - **Geri al** (Ctrl+Z) bütün değişiklikleri geri getirir: ekleme, taşıma, silme, hepsini silme, ayar ve kilit.
  - **Çizime yazı:** trend çizgisi, ışın, uzatılmış çizgi, ok, yatay / dikey çizgi, yatay ışın, dikdörtgen, elips, üçgen ve paralel kanala yazı eklenir: seçili çizimde çıkan **+** düğmesine (kutularda ortada, çizgilerde orta noktada; yatay çizgide solda, dikey çizgide üstte) dokunmak, çubuktaki **T** düğmesi ya da çizime çift tıklamak. Yazı kutularda ortada, eğik çizgilerde çizginin üstünde ve açısında (hiç ters dönmez), yatay çizgide solda, dikey çizgide dikine durur; çizimin rengini alır. Ayarlarda **Yazı boyutu** (küçük / orta / büyük). Seçili çizimin yazısına dokununca düzenlenir; boş bırakmak ya da **Yazıyı kaldır** yalnızca yazıyı siler. En çok 160 karakter; çizimle birlikte saklanır (`s`, `ts`).
  - **Ok** bir yeri göstermek, **Metin** grafiğe not yazmak için: yazının yerine dokunulur, küçük pencereden yazılır (Enter ekler, Shift+Enter yeni satır). Seçili yazıya bir kez daha dokunmak ya da **Düzenle** düğmesi değiştirir; boş bırakılırsa silinir. Grafik sayfasında ve Lab'da aynı araçlar var; piyasa penceresindeki küçük grafikte yalnızca yatay çizgi ve trend çizgisi.
  - **Çizim araçları penceresi:** araç çubuğundaki **Çizimler** düğmesi grafiğin solundan (Arapçada sağından) bir pencere açar; bütün araçlar gruplar hâlinde adlarıyla durur:
    - Çizgiler: trend çizgisi, ışın, uzatılmış çizgi, yatay çizgi, yatay ışın, dikey çizgi, artı çizgisi, paralel kanal (3 nokta)
    - Fibonacci: düzeltme, uzatma (3 nokta: 0, 0,618, 1, 1,272, 1,618, 2, 2,618), zaman dilimleri (0, 1, 2, 3, 5, 8, 13…)
    - Gann: yelpaze (1x8…8x1), kutu (0,25 / 0,382 / 0,5 / 0,618 / 0,75 bölümleri ve köşegenler)
    - Dalgalar ve desenler: Elliott itki dalgası (1-5, 6 nokta), Elliott düzeltme dalgası (A-B-C, 4 nokta), XABCD (5 nokta, AB/XA, BC/AB, CD/BC, AD/XA oranlarıyla)
    - Şekiller: dikdörtgen, elips, üçgen, fırça (serbest çizim); yazı ve işaretler: metin, ok, yukarı / aşağı ok işareti
    - Ölçüm: fiyat aralığı, tarih aralığı, fiyat ve tarih aralığı (fark, yüzde, mum sayısı); pozisyon: uzun ve kısa pozisyon kutusu (hedef, stop, risk/ödül; noktalarından sürüklenir)
    - Üç ve daha çok noktalı araçlarda **Geri al** son noktayı siler. **Mıknatıs** açıkken noktalar en yakın mumun açılış / en yüksek / en düşük / kapanış fiyatına yapışır. **Çizimleri gizle** hepsini geçici olarak gizler.
    - Telefonda araç seçilince pencere kapanır (grafik boşalsın), geniş ekranda açık kalır; raptiye düğmesi bunu değiştirir. Dışarı dokununca ya da Esc ile kapanır.
  - **Favori çubuğu:** pencerede araçların yanındaki yıldız aracı küçük bir favori çubuğuna ekler (başta trend, yatay çizgi, Fibonacci). Çubuk araç satırında durur; soldaki tutamağından tutup sürükleyerek kartın istediğin yerine bırakılır (örneğin tam ekranda "Mum" seçiminin yanına). Yeri normal ve tam ekran için ayrı saklanır; araç satırının üstüne bırakınca ya da tutamağa çift dokununca yerine oturur (bu seçim de saklanır). Klavyede tutamak oklarla taşınır, Home yerine koyar. Araç satırına sığmıyorsa (telefonda) ve kayıtlı yeri yoksa grafiğin sol üstünde, gösterge listesi düğmesinin yanında başlar.
  - **Telefonda araç satırı:** 430 px'e kadar "Göstergeler" yazısı yerine simge ve sayı görünür; satır tek satıra sığar, tam ekran düğmesi her zaman görünür (satır yine de taşarsa sağ kenarda sabit kalır).
  - **Piyasa sayfasındaki grafik penceresi** de aynı çizim araçları penceresini ve favori çubuğunu kullanır; orada çizilenler grafik sayfasıyla ortak saklanır (`ad.term.draw.<SEMBOL>`).
- **Hacim ve alt pencereler:**
  - Hacim mumların penceresinin dibinde, mumların arkasında durur; ayrı yer ayırmaz, kendi ölçeği vardır (fiyatı yukarı-aşağı kaydırınca yerinde kalır, mumlar üstünden geçer). Yüksekliği hacmin ayarlarında **Yükseklik (%)** ile değişir (varsayılan %20, 5–60).
  - Alt pencerelerin (RSI, MACD…) üstündeki ayırıcı çizgi tutulup yukarı-aşağı sürüklenir: pencere büyür / küçülür; en alta çekince katlanır (yalnızca adı kalır), yukarı çekince açılır; ayırıcıya çift dokununca varsayılan boyuna döner. Telefonda ayırıcının ortasında küçük bir tutamak görünür, fareyle üstüne gelince imleç değişir. Yükseklikler grafik yüksekliğine oranla cihazda saklanır (`<gösterge anahtarı>.pf`).
  - Yakınlaştırma düğmeleri mum penceresinin altında durur, alt pencereleri kapatmaz.
  - Çizimler `{ type, pts: [[zaman, fiyat], …] }` biçiminde saklanır; eski kayıtlar (a / b / p) açılırken bu biçime çevrilir.
  - Gösterge satırlarının yalnızca düğmeleri dokunuşu alır; değer yazılarının üstünden de grafik kaydırılır ve çizilir. Ekran görüntüsünde seçim noktaları görünmez.
- Telefon yan çevrilince grafik sayfası kendiliğinden tam ekran olur (üst çubuk tek satır, sağa kayar); dik tutunca geri döner. Tam ekrandan çıkış düğmesi her zaman görünür. Kısa grafikte gösterge satırları fiyat alanının %42'sinden fazlasını kaplayacaksa kendiliğinden gizli başlar.
- Uygulama olarak yükleme: Android/masaüstü Chrome'da grafik sayfasındaki "Uygulama olarak yükle" düğmesi; iPhone'da Safari → Paylaş → Ana Ekrana Ekle. `sw.js` yalnızca gerçek sitede (https) çalışır.
- **Göstergeler (45 + seans şeritleri):** ortalamalar (SMA, EMA, WMA, HMA, VWMA, SMMA, DEMA, TEMA, T3, OTT, MOST), bant ve kanallar (Bollinger, Keltner, Donchian, Zarf, VWAP), trend (Parabolic SAR, Supertrend, Ichimoku, Alligator, ZigZag, Pivot, Aroon, ADX/DMI), osilatörler (RSI, MACD, Stokastik, Stokastik RSI, CCI, MFI, Williams %R, Momentum, ROC, Awesome, Ultimate, Bollinger %B), hacim (hacim + hareketli ortalaması, hacim profili, OBV, CMF, A/D, hacim osilatörü, hacim faktörü), oynaklık (ATR, Bollinger bant genişliği).
  - **Göstergeler** düğmesi paneli açar: yazarak ara (ör. "hacim faktörü", "profil"), kategoriye göre süz, dokununca eklenir; aynı göstergeden birden fazla eklenebilir (ör. EMA 9, EMA 21, EMA 200). Alt pencere en fazla 6.
  - Grafiğin üstündeki satırlar her göstergenin değerini gösterir: göz düğmesi gizler/gösterir, adına dokununca ayarlar açılır (bilgisayarda dişli ve × de çıkar). Çizginin üstüne basılı tutmak, çift dokunmak ya da çift tıklamak da o göstergenin ayarlarını açar.
  - Satırların altındaki **^ oku** bütün gösterge satırlarını gizler: alt pencerelerdeki adlar (RSI, MACD…) da gizlenir, yalnızca fiyat satırı ve **˅ N** düğmesi (N = gösterge sayısı) kalır; dokununca geri açılır. Seçim cihazda saklanır (`ad.lg.hide`). Seçim yapılmamışsa telefonda 3'ten fazla fiyat göstergesi varken kendiliğinden gizli başlar.
  - **Seans şeritleri** (Göstergeler → "Seanslar" ya da "Londra" diye ara): Sidney, Tokyo, Londra ve New York seanslarının açık olduğu saatler fiyat alanının altında ince renkli şeritler olarak çizilir (fiyat alanı şerit kadar kısalır, mumların üstüne binmez); istenirse arka plan görünümü. Her seans ayrı açılıp kapanır, renkleri değişir; imleç hangi mumdaysa açıklama satırında o an açık seanslar yazar. Yalnızca gün içi zaman dilimlerinde (1 dk–4 sa) çizilir, mumların olmadığı geleceğe çizilmez. Göz düğmesiyle tek dokunuşta gizlenir.
  - Ayar penceresi: girdiler (uzunluk, kaynak, ortalama türü, çarpan…), her çizginin rengi, kalınlığı ve açık/kapalı oluşu, seviyeler (ör. RSI 70/30). Değişiklik grafikte hemen görünür ve cihazda saklanır. Grafik sayfası ile Lab/piyasa penceresi ayrı listeler tutar.
  - Hesaplar yalnızca o ana kadarki mumlarla yapılır (testler bunu denetler); ZigZag'in son bacağı ve hacim profili görünen alana göre değişir, Lab'da bile yalnızca açılmış mumları kullanır. Formüller kamuya açık genel formüllerdir; OTT ve MOST yöntemi Anıl Özekşi'ye aittir ve panelde bu yazılır.
- **Grafik ayarları** (araç çubuğundaki dişli): fiyat ölçeğinin boyutu (küçük / orta / büyük; genişlik fiyata göre kendiliğinden ayarlanır), ölçek türü (normal / logaritmik / yüzde — yüzde ölçekte sıfır, ekrandaki ilk mumdur), son fiyat etiketi, mum kapanış sayacı, ızgara, son mumdan sonraki boşluk, yerel saat / UTC, yükselen ve düşen mum rengi, üstteki kayan fiyat şeridi. Cihazda saklanır; ölçek, ızgara ve renkler sitedeki bütün grafiklere uygulanır.
- **İzleme listesi** (sembolün yanındaki liste düğmesi): favori semboller, canlı fiyat ve 24 saatlik değişim; dokununca o grafiğe geçilir. Sembol seçiminde yıldızla eklenir, × ile çıkarılır. Geniş ekranda grafiğin yanında açık sütun olarak kalır (yenileyince hatırlanır), telefonda açılır pencere olur. Cihazda saklanır (`ad.wl`).
- **Gösterge şablonları** (Göstergeler panelinde "Şablonlar"): şu anki göstergeler ve bütün ayarları bir adla kaydedilir, tek dokunuşla geri yüklenir (en fazla 20; silmek için iki dokunuş). Hazır şablonlar: Trend, Momentum, Oynaklık, Sade grafik. Uygulamadan sonra "Geri al" çıkar. Bütün grafiklerde ortaktır (`ad.ind.tpl`).
- Geniş ekranda sembol, zaman dilimi, tür ve araçlar tek satırdadır; grafik ekranın kalanını doldurur. Grafik sayfasında kayan fiyat şeridi varsayılan olarak gizlidir (ayarlardan açılır).
- Aracı kurum bağlantısı (emir gönderme) bu sürümde yoktur: emir iletimi izin gerektiren bir faaliyettir; ancak lisanslı bir kurumun resmi entegrasyonu ve hukuki inceleme ile eklenebilir.

## Gizlilik ve KVKK

Site kişisel veri toplamaz: sunucu, veritabanı, üyelik, form, analiz (ziyaretçi sayma), reklam ve çerez yok. Bu tasarım bilerek korunuyor.

- **Cihazda kalanlar:** dil, ayarlar, çizimler, göstergeler, izleme listesi, Lab geçmişi, pozisyon hesabı ayarları, (sahipte) alarmlar, demo hesap ve sahip kodu yalnızca tarayıcının `localStorage`'ında, hepsi `ad.` ile başlayan anahtarlarda; hiçbiri bize gönderilmez.
- **Ziyaretçinin IP adresinin gittiği yerler:** GitHub Pages (barındırma; GitHub güvenlik için ziyaretçi IP'lerini kaydeder), Binance ve Alternative.me (tarayıcı piyasa verisi için doğrudan bağlanır). Haber başlıkları GitHub Actions ile çekilip `data/news.json` olarak sitenin kendi dosyasından gelir (ziyaretçi Cointelegraph'a ancak habere tıklayınca gider). Yazı tipleri sitenin kendi dosyalarındadır.
- **Gizlilik bölümü** (`hakkinda.html#gizlilik`, 15 dil): yukarıdakiler, site sahibi ve iletişim yolu. `config.js` → `contactEmail` doldurulursa e-posta da görünür. **Bu cihazdaki site verilerini sil** düğmesi onay sorup yalnızca `ad.` anahtarlarını (ve `ad-` önbelleklerini) siler; aynı github.io adresindeki başka sayfaların verisine dokunmaz.
- **Yeni özellik eklemeden önce:** üyelik, iletişim formu, e-posta listesi, analiz aracı (Google Analytics vb.), yorum ya da ödeme (OxaPay / Cloudflare Worker, şu an kapalı) eklenirse KVKK yükümlülükleri doğar: gizlilik metnini (aydınlatma) güncelle; veri yurt dışındaki bir sunucuya gidiyorsa 2024 değişikliğinden sonra açık rıza kutusu yetmez, standart sözleşme (imzadan sonra 5 iş günü içinde Kurum'a bildirilir) ya da başka bir uygun güvence gerekir; veri güvenliği önlemleri; sızıntıda en geç 72 saat içinde Kurul'a bildirim. Mümkünse veri toplamayan çözümü seç.
- 2027 KVKK idari para cezası aralıkları (yeniden değerleme %27,83): aydınlatma yükümlülüğü 109.214 – 2.184.870 TL; veri güvenliği 327.701 – 21.849.012 TL; standart sözleşme bildirimi 115.440 – 2.308.836 TL.
- Deneme: `python3 tools/check_priv.py /tmp/priv`

## Sahip modu

Site sahibinin kendi cihazında her şey açık ve ücretsizdir: Challenge Lab (herkese "Yakında" olsa da), ayrıntılı değerlendirme ve ileride ücretli olacak bölümler (ödeme istenmez).

- `assets/js/config.js` → `owner.hash`: kodun SHA-256 özeti (`"ad-owner:" + kod`). Kodun kendisi depoda ve sitede yoktur; yalnızca sahipte durur.
- Açma: sitenin herhangi bir sayfasını bir kez `…/#sahip=KOD` ile açmak. Kod adres çubuğundan hemen silinir ve o cihazda (`ad.owner`) saklanır; her cihazda (telefon, bilgisayar) bir kez açılır.
- Sayfanın en altında "Sahip modu" yazısı ve **Çık** düğmesi görünür.
- Yeni kod (eskisi her cihazda geçersiz olur): `node tools/owner.mjs` → çıkan özeti `owner.hash` alanına yaz, sayfaları üret ve yükle; bağlantıyı yalnızca sahibe ver.
- Yeni ücretli bölümler `AD.owner` doğruysa kilitsiz açılmalı.
- **Grafik sayfasında sahibe açık olanlar** (herkese "ücretli sürümde yakında" notu görünür; sahipte bu not yerine sahip notu çıkar). Araç satırında üç düğme:
  - **Zamanı geri al** (saat): düğmeye basınca seçme kipi açılır (durum "Geri sarma"); fareyle gezerken imlecin sağı kararır, tıklanan / dokunulan mumda grafik kesilir (sonrası gizlenir). Grafiğin üstünde kendi satırı: mum seç (makas), 1 mum geri, oynat / duraklat, 1 mum ileri, hız (½×, 1×, 2×, 4×, 10× = saniyede mum; `ad.rp.spd`), mumun tarihi, **Canlıya dön**. Klavye: Boşluk oynat / duraklat, Shift+→ ileri, Shift+← geri, Esc mum seçimini bırakır. Göstergeler yalnızca görünen mumlarla hesaplanır; mum geri sayımı kapanır, 24 saatlik değişim gizlenir. Canlı veri arkada tam listeye yazılmaya devam eder. Zaman dilimi değişince aynı andan sürer (o ana kadar kapanmış son mum; geri dönünce aynı mum); sola kaydırınca eski mumlar yüklenir; sembol değişince geri alma kapanır. Yalnızca ana grafikte çalışır.
  - **Fiyat alarmı** (zil, `assets/js/alerts.js`): pencerede sembol ve şimdiki fiyat hazır gelir; fiyat yazılır (106.000,5 / 106000 / 106,000.5 okunur), yön kendiliğinden (üstüne çıkınca / altına inince), isteğe bağlı not. Alarmlar cihazda saklanır (`ad.alerts`, en çok 50); grafikte kesik altın çizgi ("Alarm"), düğmede kurulu alarm sayısı. Seçili yatay çizginin çubuğunda zil: o fiyata alarm. Denetim: alarmı olan semboller için Binance canlı akışı (`<sembol>@miniTicker`, sekme arka plandayken de sürer), olmazsa 10 saniyede bir fiyat; grafiğin canlı mumu da denetlenir (geri alırken de canlı fiyatla). Çalınca: üç kısa ses, titreşim, sağ üstte kapatılana kadar duran uyarı, izin verildiyse tarayıcı bildirimi (servis çalışanıyla); çalan alarm "Çalan alarmlar"a geçer (son 30). Örnek (demo) veride çalmaz. Sınır: yalnızca grafik sayfası açıkken çalışır; telefon kilitliyken ya da tarayıcı arka plandayken çalmayabilir (sunucu yok).
  - **Çoklu grafik** (dört kare; MetaTrader'daki pencereler gibi): menüde 8 düzen: tek grafik, 2 yan yana, 2 üst üste, 3 (solda büyük; Arapçada sağda), 3 yan yana, 4 (2×2), 6 (3×2), 8 (4×2). Küçük grafiklerin kendi sembolü (liste), zaman dilimi, göstergeleri (`ad.mc.ind.<n>`), çizim araçları, tam ekranı ve canlı akışı var; başta ana grafiğin sembolü 4 sa / 15 dk / 1 gün / 5 dk / 1 hafta / 1 dk / 1 sa. Aynı sembolü gösteren grafiklerde çizimler ortaktır; her grafikte kendi sembolünün alarm ve demo hesap çizgileri görünür.
    - Geniş ekranda (900 px ve üstü) ızgara ekranı doldurur; grafiklerin arasındaki çizgiler sürüklenerek sütun / satır boyutu değişir (en az 220 px genişlik, 150 px yükseklik), çift tık ya da çizgi seçiliyken Home / Enter eşitler, klavyede oklar 24 px oynatır. Oranlar düzen başına saklanır; menüde "Boyutları eşitle". Telefonda grafikler alt alta.
    - **Büyüt** (her grafiğin sağ üst köşesi): o grafik bütün alanı kaplar, öbürleri alttaki sekmelerde durur (canlı akışları sürer); sekmeye dokununca o grafik büyür, "Hepsini göster" döşer. Büyütülen grafik saklanır.
    - **Sembolleri eşitle:** bir grafikte sembol değişince hepsi o sembole geçer (zaman dilimleri kalır). **İmleci eşitle:** bir grafikte gezinince öbürlerinde aynı an mavi kesik çizgi ve zaman etiketiyle görünür; aynı sembolde fiyata da yatay çizgi.
    - Son dokunulan grafik etkindir (çerçevesi altın): klavyedeki oklar, + − ve Ctrl+Z onu yönetir. Dar hücrede ana grafiğin üst çubuğu iki satıra iner (zaman dilimi seçme kutusu), çok dar hücrede araçlar alt satıra akar, yüzen favori çubukları gizlenir.
    - İzleme listesi yan sütun yerine açılır pencere olur. Düzen saklanır (`ad.mc`: düzen, grafikler, oranlar, büyütülen, eşitleme seçimleri); eski kayıtlar (1 / 2 / 4) okunur; sahip değilken kayıtlı düzen açılmaz.
  - **Demo hesap** (cüzdan, `assets/js/paper.js`): sanal parayla antrenman ve işlem günlüğü (başlangıç 10.000 $, sıfırlarken değiştirilir). Geniş ekranda grafiğin yanında sütun (çoklu grafikte yüzen pencere), telefonda açılır pencere. Üstte bakiye, varlık, açık kâr/zarar, getiri.
    - **İşlem:** al / sat; piyasa, limit ya da stop emri; stop ve hedef (isteğe bağlı); lot ya da risk ($), biri yazılınca öbürü hesaplanır. Pozisyon kutusunun hesap penceresinden de açılır ("Şimdi (piyasa fiyatı)" ya da "Fiyat girişe gelince"); işlem açılınca kutu kalkar, yerine işlemin çizgileri gelir.
    - **Açık:** canlı kâr/zarar, stop / hedef değiştirme, kapat, hepsini kapat; bekleyen emirler (değiştir, iptal). Grafikte giriş, stop ve hedef çizgileri ve al / sat / çıkış işaretleri; stop, hedef ve emir çizgileri sürüklenerek değişir (fareyle doğrudan, telefonda basılı tutup).
    - **Geçmiş:** günlük: giriş, çıkış, süre, kâr/zarar, R, kapanma nedeni (hedef, stop, elle, teminat) ve kendi notun; CSV olarak indirilir.
    - **İstatistik:** işlem sayısı, kazanma oranı, net kâr/zarar, kâr faktörü, ortalama kazanç / kayıp, ortalama R, en iyi / en kötü işlem, en büyük düşüş, seri, varlık eğrisi, gün gün tablo; isteğe bağlı komisyon (%0–1, her yönde).
    - Fiyat: site açıkken Binance canlı akışı (olmazsa 10 saniyede bir). Stop ve hedef kendi fiyatından; sayfa açılınca fiyat çoktan geçmişse o anki fiyattan. Stop emri tetik ya da daha kötü, limit emri tetik ya da daha iyi fiyattan dolar. Site kapalıyken geçen süre açılınca mumlarla denetlenir (aynı mumda ikisi de varsa stop sayılır). Varlık sıfıra inerse hepsi kapanır (teminat); açık işlemlerin değeri en çok varlığın 100 katı. Örnek (demo) veride denetlenmez.
    - Yalnızca bu cihazda saklanır (`ad.pt`, `ad.pt.tk`): en çok 50 açık işlem, 50 emir, 1000 geçmiş kaydı. Gerçek emir gönderilmez.
- Sınır: site sunucusuz olduğu için kilitler tarayıcıda çalışır; teknik bilgisi olan biri kilidi tarayıcıda atlatabilir. Sahip kodu tahmin edilemez (24 karakter), ama paylaşılırsa başkası da açar: bağlantıyı videoda gösterme, kimseye verme.
- Deneme: `python3 tools/check_owner.py /tmp/own` (gerçek kod kullanılmaz; test kendi kodunu üretir).

## Challenge Lab: şimdilik "Yakında"

`assets/js/config.js` → `lab` (yalnızca `true` açık sayılır):

- `open: false`: "Oturumu başlat"a basınca oturum başlamaz, **Yakında** penceresi açılır ("Grafiğe git" / "Kapat"). Yarım kalmış bir oturum da açılmaz. Sınava giriş ücretli olacak.
- `evaluation: false`: ayrıntılı değerlendirme (puan, seviye, program türleri, öneriler, sonuç kartı) hiçbir yerde görünmez: Lab raporunda, geçmiş tablosundaki Puan sütununda ve Hakkında sayfasındaki Değerlendirme bölümünde. Rapor kural uyumunu, istatistikleri ve hesap eğrisini yine gösterir. Değerlendirme yenilik olarak sonra açılacak.
- Değiştirince `python3 tools/pages.py` çalıştır: Hakkında sayfası ve yol haritası bu bayraklara göre üretilir.
- Tarayıcı testleri Lab'ı yalnızca kendi tarayıcılarında açar (`mock_api.lab_open`); sitedeki ayar değişmez. Kapalı hâlin denemesi: `python3 tools/check_soon.py /tmp/soon` (15 dil).

## Ücretli bölüm (kapalı)

**Plan (29 Aralık 2026):** ödeme açılınca hak, değerlendirme yerine **sınava giriş** için kullanılacak; bu değişiklik henüz yapılmadı. Aşağıdaki kod ve otomatik ödeme altyapısı hazırdır ve kapalıdır.

Şu anki kodda: ödeme açıkken (ve `lab.evaluation` açıkken) Lab raporundaki ayrıntılı değerlendirme (puan, seviye, program türleri, öneriler, sonuç kartı) bir **değerlendirme hakkı** ile açılır. Fiyat: **3 hak · 5 $** (`pay.credits`, `pay.price`). Her hak bir değerlendirme açar; test tekrar alınabilir.

Sunucu yoktur: satıcı kodları kendi bilgisayarında **gizli anahtarla imzalar**, site yalnızca **genel anahtarı** bilir ve imzayı tarayıcıda doğrular. Bu yüzden ödeme herhangi bir yoldan alınabilir (ödeme sayfası, Binance Pay, banka kartı vb.); alıcıya kod gönderilir.

1. Anahtar çifti (bir kez, proje klasörünün **dışında**): `node tools/codes.mjs keygen ~/altin-dusunce-anahtar`
   - `private.pem` gizli anahtardır: kimseyle paylaşma, GitHub'a yükleme, yedekle. (`.gitignore` `*.pem` dosyalarını zaten dışarıda tutar.)
   - Ekrana çıkan genel anahtarı `assets/js/config.js` → `pay.publicKey` alanına yapıştır.
2. `pay.buyUrl` alanına satın alma sayfasının adresini (https://…) yaz, `pay.enabled` değerini `true` yap.
3. Her satışta (3 hak · 5 $) kod üret: `node tools/codes.mjs make ~/altin-dusunce-anahtar/private.pem 1 3` → 1 kod, 3 hak, süresiz. `… make <pem> 5 3 365` → 5 kod, 3'er hak, 365 gün geçerli.

**Otomatik ödeme (USDT):** `worker/pay-worker.js` ücretsiz bir Cloudflare Worker'dır. Ziyaretçi "USDT ile öde"ye basınca OxaPay'de ödeme sayfası açılır; ödeme gelince OxaPay imzalı bir bildirim gönderir, sunucu kodu imzalar ve site hakları kendiliğinden ekler (sayfa kapanmış olsa da, geri dönünce). OxaPay parayı kayıtlı adrese (ör. Binance USDT adresi) kendiliğinden aktarır. Kurulum: `worker/README.md`; sonra `config.js` → `pay.api` alanına worker adresini yaz. Kartla ödeme için `pay.cardUrl` alanına bir ödeme sayfası yazılabilir (kod şimdilik e-postayla gönderilir). Deneme: `python3 tools/check_autopay.py /tmp/apay tr,ar`.

Sınırlar: Haklar alıcının cihazında tutulur; bir kod başka bir cihazda da eklenebilir. Küçük tutarlı bir ürün için yeterli bir korumadır.

Açmadan önce: satış ve iade koşulları, iletişim adresi ve vergi kaydı (ülkedeki kurallara göre) hazır olmalı. **Kriptoyla ödeme:** Türkiye'de 30 Nisan 2021'den beri yasak (TCMB, Ödemelerde Kripto Varlıkların Kullanılmamasına Dair Yönetmelik). Azerbaycan'da "Kriptoaktivlər bazarı haqqında" yasa tasarısı (15 Aralık 2026'da birinci okumada kabul) kriptoyu ülkede ödeme aracı olarak kabul etmiyor; yasanın son hâline bakılmadan USDT ile ödeme açılmamalı, gerekirse kartla ödeme yolu seçilmeli. Deneme: `python3 tools/check_pay.py /tmp/pay tr,ar` (ayarları değiştirmeden geçici anahtarla akışı dener).

## Veri ve lisans notları

- **Binance açık API:** Fiyat, 24 saatlik istatistik ve mum verisi tarayıcıdan doğrudan alınır; yalnızca Binance spot piyasasını gösterir. Site önce `data-api.binance.vision` adresini, olmazsa `api.binance.com` adresini kullanır.
- **Binance Vision koşulları (Aralık 2026 notu):** 26 Ağustos 2026 tarihli *Binance Vision Dataset Terms* (v1.0), `data.binance.vision` veri setlerini ve "ilgili uç noktaları" CC BY-NC-SA 4.0 lisansına bağlıyor: kaynak gösterilerek **ticari olmayan** kullanım serbest; ticari kullanım için Binance ile kurumsal lisans gerekiyor (data.licensing@binance.com). `data-api.binance.vision` adresinin bu kapsama girip girmediği açık değil. Site ücretsizken ve kaynak her zaman yazılıyken sorun beklenmez; **ücretli bölümler (Lab değerlendirmesi, ücretli grafik) açılmadan önce Binance'e yazılıp sorulmalı.**
- **Alternative.me Korku ve Açgözlülük Endeksi:** Ticari kullanıma, verinin hemen yanında kaynak gösterilmesi şartıyla izin verilir; sitede kaynak her zaman verinin yanında yazılıdır.
- **Haberler:** Yalnızca başlık, kaynak adı, saat ve bağlantı; haber metni ve görsel kopyalanmaz. Kaynak yalnızca Cointelegraph (bkz. "Haber akışı"); reklam ya da ücretli bölümden önce yazılı izin gerekir.
- **Altın ve gümüş:** Spot altın (XAUUSD) ve gümüş için lisanslı kaynak seçilene kadar altın için PAXG, "altın göstergesi" etiketiyle kullanılır.
- **Piyasa saatleri:** Seans saatleri herkese açık bilgilerdir (her merkezin yerel mesai saati). Sayfanın kodu, tasarımı ve metinleri bu projeye özgüdür; başka sitelerden metin, veri, görsel ya da kod alınmamıştır ve başka bir sitenin adı ya da logosu kullanılmaz. Kriptodaki yoğunluk Binance mumlarından ziyaretçinin tarayıcısında hesaplanır; forex hacmi için dış kaynak rakamı kullanılmaz, yalnızca "kesişimler genelde en hareketli saatlerdir" gibi genel bilgi verilir.
- Bağlantı kurulamazsa sitede sahte rakam gösterilmez; kullanıcı isterse açıkça etiketli "Demo veri" moduna geçebilir.
- API anahtarı gerekmez. İleride gerekirse anahtarlar asla bu depoya yazılmaz; GitHub Secrets ya da sunucu tarafında tutulur.

## Testler

```
node --test tests/*.test.cjs tests/*.test.mjs
```

Her `main` güncellemesinde `.github/workflows/test.yml` testleri otomatik çalıştırır.

Tarayıcı denetimleri (Chrome + Playwright, Binance yanıtları taklit edilir):

```
python3 tools/check_term.py /tmp/term tr,ar,en      # grafik sayfası: veri, çizim, göstergeler, tam ekran
python3 tools/check_touch.py /tmp/touch tr          # telefon dokunuşları, yan çevirme, log/% ölçek, izleme listesi, şablonlar
python3 tools/check_hours.py /tmp/hours tr,ar,en    # piyasa saatleri: seanslar, hafta sonu, UTC, yarım saatlik dilim, piyasa şeridi
python3 tools/check_seans.py /tmp/seans tr,ar,en    # grafikte gösterge satırlarını gizleme oku ve seans şeritleri
python3 tools/check_pinch.py                        # iki parmakla yakınlaştırma / kaydırma ve fare tekerleği (gerçek dokunma olaylarıyla)
python3 tools/check_draw.py /tmp/draw tr            # çizimler: bas-sürükle-bırak, seçme, taşıma, uçlar, sil, geri al, ok, yazı; tek parmak ölçek ve serbest kaydırma
python3 tools/check_tools.py /tmp/tools             # çizim araçları penceresi, 29 aracın hepsi parmakla, geri al, mıknatıs, gizle, favori çubuğu (sürükle, sakla),
                                                    # hacim mumların penceresinde, alt pencere katla / büyüt / sakla, 375 px araç satırı, piyasa penceresi, 15 dil;
                                                    # sağ tık, kenar ortası noktaları, kilit, çizim ayarları, pozisyon yazıları yalnızca seçiliyken
python3 tools/check_nav.py                          # üst menü 15 dilde 861–1280 px genişlikte tek satıra sığıyor mu
python3 tools/check.py . /tmp/check preview         # bağlantısız (demo veri) sayfalar ve Lab akışı
python3 tools/check_langs.py . /tmp/langs           # 15 dilde sayfalar ve Lab akışı
python3 tools/check_owner.py /tmp/own               # sahip modu: bağlantıyla açma, Lab ve değerlendirme açık, çıkış, geçersiz/eski kod
python3 tools/check_replay.py /tmp/rp               # sahip: zamanı geri alma (seçme, kesme, ileri / geri, oynat, hız, klavye, zaman dilimi, canlıya dönüş, telefon)
python3 tools/check_sahip.py /tmp/sahip             # sahip: fiyat alarmı (kurma, yön, çizgi, çalma, silme, yatay çizgiden) ve çoklu grafik (1 / 2 / 4, yerleşim, ortak çizim)
python3 tools/check_lbl.py /tmp/lbl                 # çizime yazı (+ düğmesi, düzenle, boyut, fare ve telefon) ve pozisyon kutusunda risk / lot hesabı
python3 tools/check_mc.py /tmp/mc                   # sahip: çoklu grafik (8 düzen, sürüklenen çizgiler, büyüt / sekmeler, eşitleme, Arapça, telefon); fiyat ölçeğinde tekerlek, orta tuş
python3 tools/check_pt.py /tmp/pt                   # sahip: demo hesap (piyasa / limit / stop, stop-hedef, çizgi sürükleme, kapalıyken mumlarla denetim, teminat, telefon, diller)
python3 tools/check_soon.py /tmp/soon               # Lab kapalıyken "Yakında" penceresi, değerlendirmesiz rapor, Hakkında (15 dil)
python3 tools/check_pay.py /tmp/pay tr              # ödeme kodu ekranı
python3 tools/check_autopay.py /tmp/autopay tr,ar   # otomatik USDT ödemesi (taklit sunucuyla)
```

## Yol haritası

| Sürüm | İçerik | Durum |
|---|---|---|
| V0 | Siyah-altın tasarım, gerçek logo, mobil menü, ana sayfa | Hazır |
| V1 | Kripto piyasa ekranı, kaynak ve güncelleme zamanı | Hazır |
| V1.1 | Altın / gümüş | Altın için PAXG göstergesi; lisanslı spot veri bekleniyor |
| V1.2 | Açıklamalı metrikler ve öğrenme merkezi | Hazır |
| V2 | Haber akışı, aktivite ve volatilite sıralaması | Hazır (haberler yayından sonra dolar) |
| V3 | Geçmiş veri simülatörü, mum mum ilerleme | Hazır · sitede şimdilik kapalı (Yakında) |
| V4 | Performans raporu, kural kategorileri | Hazır · sitede şimdilik kapalı (Yakında) |
| V4.1 | Göstergeli grafik, çizim, tam ekran; puanlı değerlendirme ve uygun program türü | Hazır · değerlendirme gizli (yenilik olarak gelecek) |
| V4.2 | Grafik sayfası (ücretsiz), akıcı yakınlaştırma/kaydırma, uygulama olarak yükleme | Hazır |
| V4.3 | 45 gösterge: yazarak aranan panel, ekran üstünden aç/kapa, basılı tut / çift tıkla ile ayar, renk ve kalınlık | Hazır |
| Diller | 15 dil desteği, sağdan sola (Arapça) | Hazır |
| V4.4 | Grafik ayarları (fiyat ölçeği boyutu, renkler, ızgara, saat), tek satır üst çubuk, ekranı dolduran grafik | Hazır |
| V4.5 | Telefonda kaydırma düzeltmesi, Oto düğmesi, yan çevirince tam ekran; log / yüzde ölçek, izleme listesi, gösterge şablonları | Hazır |
| V4.6 | Piyasa saatleri: seanslar senin saatinle, kesişimler, kriptoda en yoğun saatler (gerçek veriden), yoğunluk haritası; piyasa sayfasında seans şeridi | Hazır |
| V4.7 | Gösterge satırlarını gizleme oku (alt pencere adlarıyla birlikte, seçim saklanır), yatay telefonda kendiliğinden gizli; grafikte seans şeritleri (ince şerit ya da arka plan, seans seans aç/kapa) | Hazır |
| V4.8 | İki parmakla yakınlaştırma düzeltmesi (yakınlaştırma noktası hatası, kaybolan dokunuş kayıtları, biri kalkınca devam, canlı uçta sağ kenar sabit, fiyat ölçeğinde iki parmak, iPhone sayfa büyütmesi engeli); yeni renkler: gece siyahı + altın, mavi ve turkuaz vurgular | Hazır |
| V4.9 | Çizimler profesyonel grafik uygulamalarındaki gibi: basıp sürükleyerek çizme, dokununca seçme, sürükleyerek taşıma, uçlardan değiştirme, Sil düğmesi, her şeyi geri alma; ok ve metin araçları; tek parmakla fiyat ölçeği ve her yöne serbest kaydırma, boş alan açma | Hazır |
| V4.10 | Challenge Lab "Yakında" penceresi (sınava giriş ücretli olacak); ayrıntılı değerlendirme her yerde gizli; Lab notu ve yol haritası buna göre | Hazır |
| V4.11 | Sahip modu (sahibe her şey açık, ödemesiz); sosyal medya bağlantıları; haber kaynağı yalnızca Cointelegraph | Hazır |
| V4.12 | Soldan açılan çizim araçları penceresi: 29 araç (kanal, Fibonacci uzatma / zaman, Gann, Elliott, XABCD, elips, üçgen, fırça, işaretler, ölçüm, uzun / kısa pozisyon); mıknatıs, gizle / göster; sürüklenebilir favori çubuğu | Hazır |
| V4.13 | Hacim mumların penceresine biner (yer ayırmaz, yüksekliği ayarlanır); alt pencereler ayırıcıdan sürüklenip büyür / küçülür / katlanır; telefonda araç satırı tek satır, tam ekran düğmesi hep görünür; piyasa penceresinde de çizim araçları | Hazır |
| V4.14 | Araç ipuçları kalktı, sağ tık aracı bırakır; seçili çizimde ayarlar (renk, ton, saydamlık, kalınlık, çizgi türü), kilit, kutularda kenar ortası noktaları; pozisyon kutusunun yazıları yalnızca seçiliyken | Hazır |
| V4.15 | Sahip modunda: zamanı geri alma (mum mum oynatma), fiyat alarmı (ses, uyarı, bildirim), çoklu grafik (2 / 4) | Hazır |
| V4.16 | Gizlilik bölümü yenilendi (GitHub barındırma, Binance / Alternative.me bağlantıları, cihazda kalan veriler, site sahibi); "Bu cihazdaki site verilerini sil" düğmesi | Hazır |
| V4.17 | Çizimlere yazı (+ düğmesi, yazı boyutu); pozisyon kutusunda risk / lot hesabı (herkese açık); sahip modunda demo hesap: piyasa / limit / stop, sürüklenen stop-hedef çizgileri, günlük, kazanma oranı ve istatistik | Hazır |
| V4.18 | Çoklu grafik MetaTrader'daki pencereler gibi: 8 düzen, sürüklenen ara çizgilerle boyut, büyüt ve alttaki sekmeler, sembol ve imleç eşitleme; fiyat ölçeğinde fare tekerleği, orta tuşla kaydırma | Hazır |
| V5 | Ücretli bölüm: hak sınava girişte kullanılacak (yapılacak); erişim kodları + otomatik USDT ödemesi (OxaPay + Cloudflare Worker) hazır, kapalı | Ödeme yolu, vergi kaydı ve Binance veri izni netleşince |
| V6 | Ücretli grafik sürümü: fiyat alarmı, geçmişi geri oynatma, çoklu grafik ekranı, demo hesap ve işlem günlüğü | Sırada |

Bu sitedeki hiçbir içerik yatırım tavsiyesi değildir.
