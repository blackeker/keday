# SoraMate v4.0 — 3D Interactive Desktop Companion Studio

SoraMate is an ultra-lightweight native Windows C++17 + transparent WebView2 + Three.js (`@pixiv/three-vrm`) 3D desktop companion studio featuring **114 living 3D characters**, real-time desktop physics, a bilingual (TR/EN) Studio UI, and a fluent owner-drawn Windows context menu.

## Highlights (v4.0)

- **114 3D Characters & Live Style Atelier:** Switch between 114 VRM/GLB companions (or import your own `.vrm`/`.glb`), equip live 3D accessories, custom rim tints, and 4 camera framing presets.
- **4-Phase Hand-Anchored 3D Eating Engine & Gourmet Kitchen:** 24 sculpted 3D foods + 42 distinct eating choreographies + external `.glb`/`.fbx` food models and Mixamo/Unity/VRMA/BVH motion clips (`clipUrl`).
- **Living 3D Bed & Affection Scenes:** 12 affection choreographies, 8 mood-aware 3D bed poses, 1-click floating Wake Up pill, and Lv.1–20 Bond progression with special Lv.5+/Lv.10+ dialogues.
- **Interactive 3D Desktop Toys:** Live mouse-guided Laser Pointer, click-to-toss Yarn Ball, Wind-Up Plush Mouse, and Ceramic Water Bowl.
- **Pomodoro Focus Studio & Live Location Weather:** 3D study desk with Pomodoro timer (+40 Coins & +35 Bond XP), Open-Meteo location-based 3D weather (Rain, Snow, Sakura, Storm, Sunbeams, Starlight), and time-of-day studio lighting.
- **Music Beat Sync & 3D Photo Booth:** WASAPI real-time audio-reactive dance & aura pulse, plus 1-click transparent PNG 3D snapshots saved to `Desktop\SoraMate_Photos`.
- **Smart Desktop Power & Global Hotkeys:**
  - `Ctrl+Alt+H` — Hide / Show Companion (Boss Key)
  - `Ctrl+Alt+P` — Start / Pause Pomodoro Focus
  - `Ctrl+Alt+T` — Toggle Click-Through Mode
  - `Ctrl+Alt+X` — Panic Hide (instant; never restored automatically)
  - Automatic 30 FPS laptop battery saver, optional Auto Night Sleep (01:00–06:00), multi-monitor `WM_DISPLAYCHANGE` safety, and WebView2/WebGL auto-recovery.
- **100% Editable JSON & Multi-Language (TR/EN):** Customize foods, store items, animations, 114-character dialogues, or add new languages via `assets/data/*.json` and `assets/lang/*.json` (or right inside the built-in JSON Editor).
- **Lossless Keday → SoraMate Migration:** Existing `%APPDATA%\Keday` settings, coins, quests, and bond XP migrate automatically to `%APPDATA%\SoraMate` on first launch.

## Build & Verify

1. **Automated Release Validation:**
   ```powershell
   node scripts/verify_release.mjs
   ```
2. **Build `SoraMate.exe` & Bilingual `SoraMateSetup.exe` (MinGW/w64devkit + NSIS):**
   ```powershell
   .\build.bat
   ```
3. **Motion Viewer (browser preview of clips on your VRM characters):**
   ```powershell
   node tools/motion_viewer/server.mjs --anim-dir "C:\path\to\bvh\folder"
   ```
   Then open http://127.0.0.1:8770/ - see `tools/motion_viewer/README.md`.
