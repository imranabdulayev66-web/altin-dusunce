/* Altın Düşünce — site ayarları.
   Bu dosyadaki boş linkler doldurulunca sitede otomatik görünür. */
window.AD_CONFIG = {
  siteName: "Altın Düşünce",

  // Sosyal medya kanalları (boş olanlar gösterilmez)
  social: {
    youtube: "",
    instagram: "",
    facebook: "",
    tiktok: "",
    x: ""
  },

  // Sözlükteki terimlere video bağlamak için: "terim-kimligi": "video linki"
  // Örnek: "risk-odul": "https://youtube.com/shorts/..."
  videos: {},

  // Canlı veri alınamazsa demo veriye kendiliğinden geçilsin mi?
  // false: kullanıcıya hata + "Demo verilerle göster" düğmesi gösterilir.
  demoAuto: false,

  // Ücretli değerlendirme (Challenge Lab raporundaki puan, seviye, program türü ve öneriler).
  // KAPALI. Açmak için: README → "Ücretli değerlendirme". Gizli anahtar asla buraya ve GitHub'a konmaz.
  pay: {
    enabled: false,
    price: "5 $",        // düğmede görünen fiyat
    credits: 3,          // bir satın almada verilen değerlendirme hakkı (kodu da bu sayıda hakla üret)
    buyUrl: "",          // ödeme sayfası ya da satın alma yolunu anlatan sayfa (https:// ile başlamalı)
    publicKey: ""        // node tools/codes.mjs keygen … komutunun verdiği genel anahtar
  },

  // Piyasa ekranı yenileme süreleri (saniye)
  refreshTickers: 30,
  refreshDetails: 300
};
