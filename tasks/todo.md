# SoraMate – Uygulama Durumu

## Parti A ✅
- [x] T1 Pomodoro duvar saati tabanlı geri sayım
- [x] T2 DPI koordinat normalizasyonu (C++ winW/winH + JS oran)
- [x] T3 HUD dövüş ipucu tekilleştirme
- [x] T4 Önizleme iframe teardown
- [x] T5 WebView2 kurtarma sayacı
- [x] T6 GetAppDataDir cache
- [x] MinGW build yeşil (g++ 16.2, w64devkit) + verify_release 0 hata
- [ ] Davranışsal kontrol (kullanıcı): Pomodoro menü açıkken doğru iner; DPI ölçeğinde imleç hizası doğru

## Faz 1 – Animasyon altyapısı (kısmi)
- [x] F1.1 `anim_math.js` + dt-normalize kemik blend'leri (`setVrmBoneLerp`, `solveArmIK`)
- [x] F1.2 `animation_director.js` katman/öncelik/iptal matrisi (idempotent istekler dahil)
- [x] F1.4 tek seferlik jest politikası (`LoopOnce` + `finished` → idle)
- [x] F1.6 çekirdek `expression_director.js` (öncelikli tek yazar)
- [x] F1.3/F1.5 kısmi: EMOTE / INTERACTION / COMBAT slotları director üzerinden arbitre ediliyor
- [x] Özgün `anime_style.js` (inverted-hull kontur) + `animeOutline` ayarı ve sahne entegrasyonu (build doğrulandı)
- [x] 25 birim testi (`tests/*.test.mjs`) geçiyor
- [ ] F1.3 tam lokomosyon migrasyonu (BASE katmanı)
- [ ] F1.7 GazeController, F1.8 SecondaryMotion, F1.9 debug HUD

## Faz 2 – NSFW kontrol katmanı (kısmi)
- [x] F2.1 `NsfwSettings` + `[Nsfw]` INI bölümü + sürüm 5 migrasyonu (fail-closed)
- [x] F2.2 `nsfw` state JSON alanı (C++ → sahne) ve `nsfw.*` ayar komutları (UI → C++)
- [x] F2.3 Stüdyo paneli: 18+ onayı, ana anahtar, gizleme/photo anahtarları, panik butonu
- [x] F2.4 Panik gizleme: `Ctrl+Alt+X`, tray öğesi, tek yönlü latch (`g_nsfwHidden`)
- [x] F2.4 Oturum kilidi gizlemesi (`WM_WTSSESSION_CHANGE`) + uyku öncesi kayıt (`WM_POWERBROADCAST`) (build doğrulandı)
- [ ] F2.4 Odak kaybı gizlemesi
- [ ] F2.6 `assets/stage/nsfw/nsfw_mode.js` iskeleti (içerik yok, yalnızca kapı/yaşam döngüsü)
- [ ] F2.7 Linux eşitliği

## Faz 3 – Katalog
- [ ] F3.1 `registry/characters.json` şeması + `scripts/validate_registry.mjs`
- [ ] F3.2 Codegen (C++ .inc + JS generated)
- [ ] F3.5 Rig/ifade doğrulama, F3.6 model cache

## Faz 4 – Sertleştirme
- [ ] F4.1 WebView2 origin/navigation doğrulaması + CSP + DENY_CORS
- [ ] F4.2 Linux loopback HTTP sertleştirme
- [ ] F4.6 CI (Windows + Linux + Node testleri)
