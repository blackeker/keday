# Implementation Plan: SoraMate Faz 1 – Stabilizasyon

Source spec: Bu oturumdaki derin analiz raporu (sohbet). Yol haritasının ilk fazı.

## Overview
Windows kabuğu (`src/`), 3D sahne (`assets/stage/`) ve stüdyo arayüzü (`assets/ui/`) arasındaki
durum/köprü sözleşmesini güvenli ve tutarlı hale getirmek; kritik kronometre, DPI ve kaynak
yaşam döngüsü hatalarını düzeltmek. Her parti sonunda MinGW build + `verify_release.mjs` +
`node --check` ile doğrulanır.

## Architecture Decisions
- Köprüde tek koordinat uzayı: C++ fiziksel piksel gönderir, JS `winW / window.innerWidth`
  oranıyla CSS piksele normalize eder. Böylece Windows (WebView2 + DPI) ve Linux (GTK/WebKit)
  aynı sözleşmeyi kullanır; platform dalı gerekmez.
- Pomodoro, tick sayısından değil duvar saatinden (`GetTickCount64`) ilerler; menü/dialog/uyku
  sayacı kaydırmaz.
- Kaynak ömrü: önizleme iframe'i kapanınca `about:blank`'a alınır; WebView2 kurtarma sayacı
  başarılı sahne yüklemesinde sıfırlanır.
- HUD metni tek bir sahip tarafından yazılır: dövüş ipucu artık yalnızca `fight_engine.js`.

## Task List

### Parti A – Kritik düzeltmeler ✅
- [x] T1: Pomodoro duvar saati tabanlı geri sayım (`src/main.cpp`)
- [x] T2: DPI koordinat normalizasyonu (`src/render.cpp`, `assets/stage/stage.js`)
- [x] T3: HUD dövüş ipucunun her karede yeniden yazılmasını kaldır (`assets/stage/stage.js`)
- [x] T4: Önizleme iframe'ini kapatınca boşalt (`assets/ui/settings.html`)
- [x] T5: WebView2 kurtarma sayacını başarılı yüklemede sıfırla (`src/stage_host.cpp`)
- [x] T6: `GetAppDataDir` sonucunu cache'le (`src/settings.cpp`)

### Checkpoint: Parti A
- [x] MinGW build hatasız (`g++` + `windres`, w64devkit)
- [x] `node --input-type=module --check` stage.js için temiz (verify_release üzerinden)
- [x] `node scripts/verify_release.mjs` 0 hata
- [ ] Davranışsal kontrol: pomodoro menü açıkken doğru iner; imleç DPI farklı ölçekte de doğru hizalanır

### Parti B – Güvenlik ve veri bütünlüğü (sonraki oturum)
- [ ] T7: WebView2 origin/navigation doğrulaması + CSP + DENY_CORS
- [ ] T8: Linux loopback HTTP yol kontrolü ve kimlik doğrulama
- [ ] T9: Katalog indeks uyumluluğu (catalogInfo köprüsü)
- [ ] T10: Atomik INI yazımı + yedek kodlama koruması

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| C++ değişikliğini çalışma anında test edememe | Yüksek | Gerçek MinGW build + kod incelemesi; davranışsal kontrolü kullanıcı yapar |
| DPI varsayımı yanlış olabilir | Orta | Oran formülü `winW / innerWidth`; her iki platformda 1 veya gerçek ölçek verir |
| Pomodoro ifadesinin yan etkisi | Orta | Değişiklik tek bir blokta; tamamlanma dalı korunur |

## Open Questions
- WebView2 güvenlik sertleştirmesinde `NavigationStarting` iptali ilk partiye alınmalı mı? (Parti B'de)
