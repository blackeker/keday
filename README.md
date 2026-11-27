# Keday

Masaüstünüzde fare imlecini takip eden sevimli, native C++ desktop pet uygulaması.

---

## 🐱 Açıklama

Keday, klasik masaüstü evcil hayvan kavramını modern seviyeye taşıyan, **20 farklı anime/neko/kedi karakterli, 12 kare yürüme & koşma döngülü, düşük RAM'li (yaklaşık ~15-25 MB)** native masaüstü arkadaşı uygulamasıdır. **Native C++17, GDI+ 32bpp PARGB ve önceden işlenmiş yüksek kaliteli 3D mocap sprite atlas** mimarisiyle tarayıcı/WebView alt süreci olmadan çalışır.

---

## ✨ Özellikler

- **Düşük RAM & Saf 60 FPS Native C++ Motoru:**
  - Tarayıcı / WebView2 alt süreçleri olmadan tek işlem (`Keday.exe`) üzerinde akıcı 60 FPS hareket.
  - **12 Kare Akıcı Hareket Döngüleri:** Rahat yürüyüş (Walk) ve hızlı koşu (Run) animasyonları hızınıza göre otomatik geçiş yapar; 8 yönde hareket, bekleme/göz kırpma, el sallama, dans, oturarak uyuma, tutunca sallanma, yemek yeme, kod yazma ve kutu animasyonları içerir.
- **Dahili 20 Karakter + Özel Shimeji Paketi Yükleme:**
  - 🎀 **Neko Kızlar:** Maid Neko, Gotik Neko, Cyber Kız, Cadı Neko, Vita Neko, Mio Neko, Kaguya.
  - 🌟 **Anime & Bilimkurgu:** Sakura İdol, Okul Kızı, Pop Vivi, Prenses B, Akademi Rin, Cyber Orion.
  - 🐱 **Tatlı Dostlar:** Keday, Tombul Tekir, Gümüş Kedi, Kozmik Kedi, Kara Kedi, Kitsune, Bilge Baykuş.
  - 📥 **+ Özel Shimeji Paketi Yükleyici:** Herhangi bir klasik Shimeji klasöründeki `shime1.png` dosyasını seçerek tek tıkla 12×9 atlasa dönüştürün!
  - 🎚️ **Şeffaflık:** %10 ile %100 arasında şeffaflık ayarı.
  - 🪟 **Gölge Efekti:** Kedinin altında gerçek zamanlı yarı şeffaf gölge.
  - ⚙️ **Çalışma Ayarları:** Her zaman üstte kalma, fareyi takip etme, tam ekranda gizlenme, sistem tepsisine küçülme ve başlangıçta otomatik açılma (Autostart).
- **Modern Kurulum Sihirbazı:** Eğlenceli ve samimi Türkçe metinlerle süslenmiş kolay kurulum ekranı.

---

## 🛠️ Derleme ve Kurulum

### Geliştiriciler İçin Derleme

Projeyi yerel makinenizde derlemek için bir C++ derleyicisine (örneğin MinGW-w64 g++) ihtiyacınız vardır.

1. **Projeyi indirin:**
   ```bash
   git clone https://github.com/blackeker/Keday.git
   cd Keday
   ```

2. **Uygulamayı derleyin:**
   `build.bat` dosyasını çalıştırarak kaynak kodları g++ ile otomatik olarak derleyebilirsiniz:
   ```cmd
   build.bat
   ```
   Derleme tamamlandığında dizinde `Keday.exe` dosyası oluşturulacaktır.

### Kurulum Paketini Hazırlama (NSIS)

Eğlenceli Türkçe arayüze sahip kurulum sihirbazını (`KedaySetup.exe`) paketlemek için:
1. Bilgisayarınızda **NSIS (Nullsoft Scriptable Install System)** kurulu olmalıdır.
2. Root dizindeki `setup.nsi` dosyasına sağ tıklayıp **Compile NSIS Script** seçeneğini seçin veya terminalden şu komutu verin:
   ```cmd
   makensis setup.nsi
   ```
3. Oluşan `KedaySetup.exe` dosyasını çalıştırarak kolayca kurulum yapabilirsiniz.

---

## 🚀 Kullanım

- Uygulama başladığında kedi fare imlecinizi kovalamaya başlar.
- Sistem tepsisindeki (Tray) kedi simgesine **sağ tıklayarak** Ayarlar panelini açabilir, kediyi gizleyebilir veya uygulamadan çıkış yapabilirsiniz.
- Sistem tepsisindeki kedi simgesine **çift tıklayarak** doğrudan Ayarlar ekranına ulaşabilirsiniz.

---

## 🔗 Destek ve İletişim

- **Instagram:** [@blackekerr](https://instagram.com/me.yusufkaymaz)
- **GitHub:** [blackeker/Keday](https://github.com/blackeker/Keday)
