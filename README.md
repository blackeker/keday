# Keday

Masaüstünüzde yaşayan, fareyi takip eden, video izlerken ekranı kapatmadan kenarlardan dolaşan **3D VRM / Three.js + Native Win32 C++17** masaüstü arkadaşı uygulaması.

---

## ✨ Özellikler

- **Hibrit Native C++17 + Şeffaf WebView2 3D Sahne Motoru:**
  - Win32 C++17 çekirdeği, DWM şeffaf pencere yönetimi ve adaptif 60/30/0 FPS VSync Three.js / `@pixiv/three-vrm` 3D sahne motoru.
  - Pencere gizlendiğinde render otomatik duraklar, hareketsiz modda düşük GPU tüketimi için 30 FPS'e iner.
- **114 Dahili 3D Karakter + Özel `.vrm`/`.glb` İçe Aktarma:**
  - Popüler anime karakterleri, Neko kızlar, okul/günlük karakterler ve 3D evcil dostlar.
  - Kontrol Merkezi üzerinden kendi `.vrm` veya `.glb` 3D avatar dosyanızı tek tıkla sahneye aktarabilirsiniz.
- **Akıllı Video & Tam Ekran Takibi:**
  - YouTube, Twitch, Kick ve masaüstü medya oynatıcılarında `<video>` alanını otomatik algılar; tıklamaları videoya geçirir ve karakteri video çerçevesinin etrafında dolaştırır.
  - Tam ekran oyun veya videoda otomatik gizlenme desteği.
- **Zengin Etkileşim, Market & Mini Sistemler:**
  - ⚔️ **3D Dövüş Arenası:** 80 farklı K.O. bitirici, klavye kontrolü (`J/K/L/U`), talep anında (lazy-load) yüklenen mocap kütüphanesi.
  - 🍱 **Gurme Mutfak & Yaşam Animasyonları:** 24 farklı 3D yemek, 12 sevgi animasyonu ve 8 yatak/uyku pozu.
  - 🛒 **Market, Günlük Görevler & Başarımlar:** Altın biriktirme, 3D aura/taç/hale/kraliyet yatağı eşyaları ve günlük görev takibi.
  - 🎨 **Görünüm ve Kontroller:** Doğal Stüdyo, Sepia, Neon ve Hologram ışık temaları; hız, boyut, şeffaflık, ses seviyesi, hayalet mod (click-through), müzikle dans modu ve Windows başlangıç desteği.
- **Türkçe Kurulum Sihirbazı (NSIS):** `Keday.exe`, `WebView2Loader.dll` ve tüm `assets/` varlıklarını içeren tek dosya kurulum (`KedaySetup.exe`).

---

## 🛠️ Derleme ve Kurulum

### Gereksinimler
- Windows 10/11 + **Microsoft Edge WebView2 Runtime** (Windows 11'de dahili gelir)
- MinGW-w64 / w64devkit (`g++`, `windres`)
- *(Opsiyonel)* Kurulum paketi için **NSIS (`makensis`)**

### Derleme
1. **Projeyi indirin:**
   ```cmd
   git clone https://github.com/blackeker/Keday.git
   cd Keday
   ```
2. **Derleyin (`build.bat` veya `Makefile`):**
   ```cmd
   build.bat
   ```
   Derleme tamamlandığında dizinde `Keday.exe` (ve NSIS kuruluysa `KedaySetup.exe`) oluşturulur.
   > **Not:** `Keday.exe` çalıştırılırken `WebView2Loader.dll` ve `assets/` klasörü aynı dizinde bulunmalıdır. Hata ayıklama günlüğü için uygulamayı `Keday.exe --debug` parametresiyle başlatabilirsiniz (`%LOCALAPPDATA%\Keday\stage_debug.log`).

---

## 🚀 Kullanım

- Karakterin üzerine **sağ tıklayarak** hızlı etkileşim menüsüne, **çift tıklayarak** sevme/uyandırma aksiyonlarına ulaşabilirsiniz.
- Sistem tepsisindeki (Tray) Keday simgesine **sol tıklayarak** Kontrol Merkezi'ni, **sağ tıklayarak** tam menüyü açabilirsiniz.

---

## 🔗 Destek ve İletişim

- **Instagram:** [@blackekerr](https://instagram.com/me.yusufkaymaz)
- **GitHub:** [blackeker/Keday](https://github.com/blackeker/Keday)
