# OxeS SkinForge

**OxeSNetwork** için geliştirilen, açık kaynaklı Minecraft skin ve doku düzenleyici. Windows ve Linux'ta çalışır, internet gerekmez.

## İndir ve kur

En yeni sürüm: **[Releases sayfası](https://github.com/a1iosky/OxesSkinforge/releases/latest)**

**Windows:** `OxeS-SkinForge-win.exe` dosyasını indirip çalıştır. "Windows bilgisayarınızı korudu" derse **Ek bilgi → Yine de çalıştır**.

**Linux:** `OxeS-SkinForge-linux.AppImage` dosyasını indir, çalıştırma izni ver (`chmod +x *.AppImage`) ve çift tıkla.

Kurulu uygulama yeni sürümleri kendisi indirir.

## Neler var

- Fırça, silgi, doldurma, damlalık; yarı saydam boyama, Shift ile düz çizgi
- Üç seçim aracı: kutu (`M`), serbest (`Q`), renk (`W`). Ekle, çıkar, taşı, kopyala, kes, yapıştır, boyutlandır, çevir, döndür
- Canlı 3D önizleme, klasik / ince kol, iç / dış katman, yürüme ve koşma
- Doğrudan 3D modelin üstünde boyama
- Simetri: bir kolu boyarken diğeri de boyanır
- Renk, canlılık, karanlık ve saydamlık ayarı (`Ctrl+U`), istersen yalnız seçili yere
- Piksel ızgarası ve skin bölge çizgileri, fare altındaki parçanın adı
- Sekmeler, son açılanlar, sürükle bırak, kaydedilmeyen çizimleri kurtarma
- Türkçe / İngilizce, dört tema, değiştirilebilir kısayollar

## Kaynaktan çalıştırma

```bash
git clone https://github.com/a1iosky/OxesSkinforge.git
cd OxesSkinforge
npm install
npm start
```

| Dosya | İş |
| --- | --- |
| `index.js` | pencere, dosya pencereleri, güncelleme, Discord |
| `main.js` | sekmeler, dosyalar, renk paneli, kısayollar |
| `js/editor.js` | tuval, geri alma, seçim, araçlar |
| `js/uc.js` | 3D önizleme ve 3D boyama |
| `js/skin.js` | skin haritası (hangi piksel hangi parça) |
| `js/ayarlar.js`, `js/dil.js` | ayarlar, yazılar |

## Lisans

[MIT](LICENSE). 3D önizleme: [skinview3d](https://github.com/bs-community/skinview3d) (MIT).
