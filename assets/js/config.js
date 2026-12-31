/* Altın Düşünce — site ayarları.
   Bu dosyadaki boş linkler doldurulunca sitede otomatik görünür. */
window.AD_CONFIG = {
  siteName: "Altın Düşünce",

  // Sosyal medya kanalları (boş olanlar gösterilmez)
  social: {
    youtube: "https://www.youtube.com/channel/UC2XxVPCL5BcQngQIy9uhqsQ",
    instagram: "https://www.instagram.com/_imranabdullayev.ad_0077",
    facebook: "https://www.facebook.com/profile.php?id=61597296901191",
    tiktok: "https://tiktok.com/@imranabdullayev007",
    x: "https://x.com/00Hitman77"
  },

  // Sözlükteki terimlere video bağlamak için: "terim-kimligi": "video linki"
  // Örnek: "risk-odul": "https://youtube.com/shorts/..."
  videos: {},

  // Gizlilik bölümünde görünecek iletişim e-postası (boşsa görünmez). KVKK başvuruları için bir iletişim yolu iyi olur.
  contactEmail: "merkezmedya000@gmail.com",

  // Canlı veri alınamazsa demo veriye kendiliğinden geçilsin mi?
  // false: kullanıcıya hata + "Demo verilerle göster" düğmesi gösterilir.
  demoAuto: false,

  // Sahip modu: yalnızca site sahibinin cihazında Challenge Lab, ayrıntılı değerlendirme ve ileride ücretli olacak her şey açık.
  // Burada yalnızca kodun SHA-256 özeti durur; kodun kendisi sahipte (bağlantı: …/#sahip=KOD). Yeni kod: node tools/owner.mjs
  owner: {
    hash: "bae8c67abe90bfd615c7fbb4b1df7d49d9574e55baf82f90fc8ea9d64dc9a48f"
  },

  // Challenge Lab (sınav bölümü).
  //   open: false iken "Oturumu başlat"a basınca oturum başlamaz, "Yakında" penceresi açılır (sınava giriş ücretli olacak).
  //   evaluation: ayrıntılı değerlendirme (puan, seviye, program türleri, öneriler, sonuç kartı). false iken hiçbir yerde görünmez;
  //   yenilik olarak sonra açılacak.
  // Değiştirince sayfaları yeniden üret: python3 tools/pages.py (Hakkında sayfası ve yol haritası buna göre yazılır).
  lab: {
    open: false,
    evaluation: false
  },

  // Ücretli değerlendirme (Challenge Lab raporundaki puan, seviye, program türü ve öneriler).
  // KAPALI. Açmak için: README → "Ücretli değerlendirme". Gizli anahtar asla buraya ve GitHub'a konmaz.
  pay: {
    enabled: false,
    price: "5 $",        // düğmede görünen fiyat
    credits: 3,          // bir satın almada verilen değerlendirme hakkı (kodu da bu sayıda hakla üret)
    buyUrl: "",          // (elle kod gönderiliyorsa) ödeme sayfası ya da satın alma yolunu anlatan sayfa (https://)
    publicKey: "",       // node tools/codes.mjs keygen … komutunun verdiği genel anahtar
    // Otomatik ödeme (USDT): worker/pay-worker.js kurulunca adresini yaz. Ödeme gelince haklar kendiliğinden eklenir.
    api: "",             // ör. https://altin-dusunce-pay.<kullanici>.workers.dev
    packs: [             // satılan paketler (sunucudaki PACKS ile aynı olmalı)
      { id: "p3", credits: 3, price: "5 $" }
    ],
    cardUrl: ""          // isteğe bağlı: kartla ödeme sayfası (https://); kod e-postayla gönderilir
  },

  // Piyasa ekranı yenileme süreleri (saniye)
  refreshTickers: 30,
  refreshDetails: 300
};
