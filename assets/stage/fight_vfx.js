// ============================================================================
// SoraMate Anime Combat VFX, Blood & Injury Physics, Frame-Motion & 80 K.O. Engine
// - Zero expanding circular wave rings (100% crisp anime flares, lightning, smears)
// - 3D Directional Blood Droplets + Persistent Ground Blood Splatters + VRM Hit-Tint
// - Progressive Fighter Wounds / Lacerations & Dripping Blood at low HP
// - Limb Motion-Smear Ribbon Trails, Dash Afterimage Streaks & Manga Impact Frames
// - 80 Distinct Named K.O. Finisher Effects (10 Procedural Archetypes x 8 Variants)
// ============================================================================

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ── 80 Distinct K.O. Finisher Catalog ───────────────────────────────────────
// 10 distinct cinematic visual archetypes x 8 curated themes = 80 unique K.O. effects!
const KO_ARCHETYPES = [
  'shatter',       // 0: Dimension Glass Shatter (polygonal shards explode from KO point)
  'black_flash',   // 1: Jujutsu Black-Flash Lightning (crimson-black bolts + inverted flash)
  'blood_moon',    // 2: Crimson Eclipse Moon (giant blood moon silhouette + falling rain)
  'thousand_cuts', // 3: Thousand-Blade Anime Slashes (crisscrossing katana light-cuts)
  'petal_storm',   // 4: Deadly Petal / Feather Tempest (swirling storm of 70+ petals)
  'heaven_beam',   // 5: Orbital Pillar of Judgment (blinding vertical energy column)
  'abyss_chains',  // 6: Abyssal Shadow Spikes & Chains (dark spikes erupting from ground)
  'manga_cut',     // 7: Manga Halftone Letterbox Cut-In (diagonal comic bars + speedlines)
  'vortex_nova',   // 8: Elemental Inferno / Blizzard Spiral (spiraling embers/ice shards)
  'crimson_cross', // 9: Execution X-Slash (giant glowing cross-tear + arterial spray)
];

const KO_NAMES_80 = [
  ['Boyut Kırılması', '#f43f5e', '#fde047'],
  ['Siyah Şimşek İnfazı', '#dc2626', '#111827'],
  ['Kanlı Ay Tutulması', '#be123c', '#fda4af'],
  ['Bin Kılıç Fırtınası', '#38bdf8', '#e0f2fe'],
  ['Kızıl Sakura Ölümü', '#fb7185', '#ffe4e6'],
  ['Cennet Sütunu', '#fbbf24', '#fef3c7'],
  ['Cehennem Zincirleri', '#9333ea', '#f3e8ff'],
  ['Manga Son Kare', '#ffffff', '#ef4444'],
  ['Kızıl Süpernova', '#f97316', '#ffedd5'],
  ['Kanlı Haç Kesiği', '#9f1239', '#fecdd3'],

  ['Kristal Ayna Parçalanışı', '#60a5fa', '#dbeafe'],
  ['Yıldırım Tanrısı Gazabı', '#facc15', '#fef08a'],
  ['Geceyarısı Vampir Ayı', '#881337', '#fda4af'],
  ['Gölge Suikast Kesikleri', '#a855f7', '#e9d5ff'],
  ['Siyah Tüy Kasırgası', '#cbd5e1', '#1e293b'],
  ['Yörünge Lazer İnfazı', '#06b6d4', '#cffafe'],
  ['Karanlık Mühür Kazıkları', '#ec4899', '#fce7f3'],
  ['Ölümcül Kontrast', '#f43f5e', '#000000'],
  ['Mutlak Sıfır Tipisi', '#38bdf8', '#f0f9ff'],
  ['İblis Pençesi Yarığı', '#e11d48', '#ffe4e6'],

  ['Zaman Aynası Çöküşü', '#c084fc', '#f3e8ff'],
  ['Kızıl Yıldırım Darbesi', '#ef4444', '#fde047'],
  ['Kızıl Alacakaranlık', '#fb923c', '#ffedd5'],
  ['Gümüş Flaş Kesikleri', '#e2e8f0', '#94a3b8'],
  ['Zehirli Kelebek Fırtınası', '#d946ef', '#fae8ff'],
  ['Altın Serafim Hüzmesi', '#fcd34d', '#fffbeb'],
  ['Yeraltı Mızrakları', '#dc2626', '#450a0a'],
  ['Nakavt Damgası', '#fbbf24', '#0f172a'],
  ['Cehennem Alevi Girdabı', '#ea580c', '#fed7aa'],
  ['Çift Ejderha Yarığı', '#10b981', '#d1fae5'],

  ['Prizma Kırılması', '#f472b6', '#fbcfe8'],
  ['Mor Raikiri Çarpması', '#8b5cf6', '#ddd6fe'],
  ['Kızıl Güneş Batışı', '#f43f5e', '#fecdd3'],
  ['Hayalet Kılıç Yağmuru', '#2dd4bf', '#ccfbf1'],
  ['Altın Yaprak Tufanı', '#f59e0b', '#fef3c7'],
  ['Kozmik Yargı Işığı', '#818cf8', '#e0e7ff'],
  ['Gölge Kapanı', '#6366f1', '#1e1b4b'],
  ['Efsanevi Bitiriş Karesi', '#ef4444', '#ffffff'],
  ['Zümrüt Fırtına Girdabı', '#34d399', '#ecfdf5'],
  ['Kraliyet İnfaz Mührü', '#eab308', '#fef9c3'],

  ['Gerçeklik Çatlağı', '#fb7185', '#fff1f2'],
  ['Kaos Şimşeği', '#f43f5e', '#fde047'],
  ['Kanlı Dolunay Ayini', '#9f1239', '#ffe4e6'],
  ['Ses Hızı Kesikleri', '#38bdf8', '#f0f9ff'],
  ['Buz Çiçeği Savruluşu', '#7dd3fc', '#e0f2fe'],
  ['İlahi Mızrak Sütunu', '#fde047', '#fefce8'],
  ['Oni Kan Kazıkları', '#b91c1c', '#fee2e2'],
  ['Şampiyon Nakavt Karesi', '#f97316', '#09090b'],
  ['Mor Nebula Patlaması', '#a855f7', '#faf5ff'],
  ['Kızıl Makas Kesiği', '#dc2626', '#fecaca'],

  ['Elmas Tozu Kırılışı', '#bae6fd', '#f8fafc'],
  ['Siber Overdrive Şimşeği', '#22d3ee', '#cffafe'],
  ['Kızıl Kıyamet Küresi', '#e11d48', '#881337'],
  ['Samuray Son Darbe', '#f8fafc', '#ef4444'],
  ['Gül Yaprağı Ağıtı', '#e11d48', '#ffe4e6'],
  ['Valkür Işık Sütunu', '#60a5fa', '#eff6ff'],
  ['Lanetli Dikenler', '#7e22ce', '#f3e8ff'],
  ['Acımasız İnfaz Karesi', '#be123c', '#000000'],
  ['Anka Kuşu Külleri', '#fb923c', '#fef3c7'],
  ['Yıldız Kıran Haçı', '#facc15', '#fef08a'],

  ['Boşluk Parçalanması', '#818cf8', '#eef2ff'],
  ['Kanlı Yıldırım Deşarjı', '#dc2626', '#fca5a5'],
  ['Sukkubus Gece Ayı', '#db2777', '#fce7f3'],
  ['Çelik Fırtına Kesikleri', '#94a3b8', '#f1f5f9'],
  ['Kiraz Alevi Kasırgası', '#fb7185', '#fff1f2'],
  ['Astral Kıyamet Sütunu', '#34d399', '#d1fae5'],
  ['Karanlık Elf Mızrakları', '#a78bfa', '#ede9fe'],
  ['Sert Sokak Nakavtı', '#f59e0b', '#18181b'],
  ['Plazma Türbülansı', '#06b6d4', '#ecfeff'],
  ['Kızıl Yıkım Çarpısı', '#ef4444', '#fee2e2'],

  [' Sonsuzluk Kırılması', '#e879f9', '#fdf4ff'],
  ['Tanrı Katili Şimşeği', '#f43f5e', '#fef08a'],
  ['Kızıl İmparatoriçe Ayı', '#9f1239', '#fda4af'],
  ['Boyutlararası Kesiş', '#67e8f9', '#ecfeff'],
  ['Cennet Tüyleri Yağmuru', '#fde68a', '#fffbeb'],
  ['Omega Yıkım Hüzmesi', '#fb7185', '#ffe4e6'],
  ['Kan İblisi Mızrakları', '#dc2626', '#450a0a'],
  ['Mutlak Zafer Karesi', '#fde047', '#0f172a'],
  ['Galaksi Çöküş Girdabı', '#8b5cf6', '#ede9fe'],
  ['Son Nefes Kan Kesiği', '#be123c', '#ffe4e6'],
];

export const KO_FINISHERS = KO_NAMES_80.map(([title, col1, col2], idx) => ({
  id: idx + 1,
  title: `K.O. #${String(idx + 1).padStart(2, '0')} • ${title.trim()}`,
  archetype: KO_ARCHETYPES[idx % KO_ARCHETYPES.length],
  variant: Math.floor(idx / KO_ARCHETYPES.length),
  col1,
  col2,
}));

export function createAnimeFightVfx({ THREE, scene, camera }) {
  const fxCanvas = document.getElementById('animeFxCanvas');
  const ctx2d = fxCanvas ? fxCanvas.getContext('2d') : null;
  const koBannerEl = document.getElementById('koBanner');
  const koSubEl = document.getElementById('koSubTitle');

  let cssW = window.innerWidth || 1;
  let cssH = window.innerHeight || 1;
  let canvasDpr = 1;
  const _projVec = new THREE.Vector3();

  function syncCanvasSize() {
    if (!fxCanvas) return;
    const w = Math.max(1, window.innerWidth || 1);
    const h = Math.max(1, window.innerHeight || 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (fxCanvas.width !== pw || fxCanvas.height !== ph || canvasDpr !== dpr) {
      fxCanvas.width = pw;
      fxCanvas.height = ph;
      cssW = w;
      cssH = h;
      canvasDpr = dpr;
    }
    if (ctx2d) ctx2d.setTransform(canvasDpr, 0, 0, canvasDpr, 0, 0);
  }

  // ── 3D Blood Droplets & Persistent Ground Blood Puddles (NO wave rings!) ──
  const group3d = new THREE.Group();
  group3d.visible = false;
  scene.add(group3d);

  const dropGeo = new THREE.SphereGeometry(0.022, 6, 6);
  const bloodDrops3d = [];
  for (let i = 0; i < 64; i++) {
    const m = new THREE.Mesh(
      dropGeo,
      new THREE.MeshBasicMaterial({ color: 0xb91c1c, transparent: true, opacity: 0 })
    );
    m.visible = false;
    group3d.add(m);
    bloodDrops3d.push({ mesh: m, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.5, scale: 1 });
  }

  // Irregular blood puddle texture for floor decals
  const puddleCanvas = document.createElement('canvas');
  puddleCanvas.width = 64; puddleCanvas.height = 64;
  const pctx = puddleCanvas.getContext('2d');
  const pgrad = pctx.createRadialGradient(32, 32, 3, 32, 32, 28);
  pgrad.addColorStop(0, 'rgba(136, 19, 55, 0.88)');
  pgrad.addColorStop(0.65, 'rgba(159, 18, 57, 0.62)');
  pgrad.addColorStop(1, 'rgba(136, 19, 55, 0)');
  pctx.fillStyle = pgrad;
  pctx.beginPath();
  pctx.arc(32, 32, 28, 0, Math.PI * 2);
  pctx.fill();
  const puddleTex = new THREE.CanvasTexture(puddleCanvas);

  const puddles3d = [];
  const puddleGeo = new THREE.PlaneGeometry(0.24, 0.16);
  for (let i = 0; i < 28; i++) {
    const m = new THREE.Mesh(
      puddleGeo,
      new THREE.MeshBasicMaterial({ map: puddleTex, transparent: true, opacity: 0, depthWrite: false })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.006;
    m.visible = false;
    group3d.add(m);
    puddles3d.push({ mesh: m, active: false });
  }
  let puddleCursor = 0;

  // 3D Spark Shards (sharp diamond shards, NOT circular rings!)
  const shardGeo = new THREE.OctahedronGeometry(0.028, 0);
  const shards3d = [];
  for (let i = 0; i < 42; i++) {
    const m = new THREE.Mesh(
      shardGeo,
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0 })
    );
    m.visible = false;
    group3d.add(m);
    shards3d.push({ mesh: m, vx: 0, vy: 0, vz: 0, grav: 8, life: 0, maxLife: 0.3, scale: 1 });
  }

  function addFloorBloodPuddle(x, z, scale = 1.0) {
    const p = puddles3d[puddleCursor % puddles3d.length];
    puddleCursor++;
    p.active = true;
    p.mesh.position.set(x, 0.006 + (puddleCursor % 5) * 0.0004, clamp(z, -0.25, 0.25));
    p.mesh.rotation.z = Math.random() * Math.PI * 2;
    p.mesh.scale.set(scale * (0.7 + Math.random() * 0.8), scale * (0.7 + Math.random() * 0.6), 1);
    p.mesh.material.opacity = 0.78;
    p.mesh.visible = true;
  }

  // ── 2D Anime FX State ─────────────────────────────────────────────────────
  const drops2d = [];       // 2D crisp blood droplets & sparks
  const speedLines = [];    // Radial & directional anime speed-lines
  const smearHistory = [[], []]; // Per-fighter limb trail screen points
  const afterimages = [];   // Frame-motion dash ghost streaks
  const hitFlares = [];     // Sharp 4-point/8-point anime cross-star flares & lightning
  let impactFrameTimer = 0; // Stark black/white/crimson JJK-style impact frame!
  let impactFramePos = { x: 0.5, y: 0.5, color: '#ef4444' };
  let bloodVignette = 0;    // Red injured screen-edge flash
  let dripTimers = [0, 0];

  // Active K.O. Finisher State (from the 80 K.O. Finishers!)
  let activeKo = null;

  // VRM crimson hit-tint tracking
  const tintTimers = new WeakMap();

  function tintVrmCrimson(vrm, duration = 0.09) {
    if (!vrm?.scene) return;
    tintTimers.set(vrm, duration);
    vrm.scene.traverse((o) => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m.emissive) {
            if (!m.userData._origEmissive) m.userData._origEmissive = m.emissive.clone();
            m.emissive.setHex(0x991b1b);
          }
        }
      }
    });
  }

  function updateVrmTint(vrm, dt) {
    if (!vrm?.scene) return;
    const rem = tintTimers.get(vrm);
    if (rem === undefined || rem <= 0) return;
    const next = rem - dt;
    tintTimers.set(vrm, next);
    if (next <= 0) {
      vrm.scene.traverse((o) => {
        if (o.isMesh && o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m.emissive && m.userData._origEmissive) {
              m.emissive.copy(m.userData._origEmissive);
            }
          }
        }
      });
    }
  }

  function worldToScreen(wx, wy, wz = 0.1) {
    _projVec.set(wx, wy, wz).project(camera);
    return {
      x: (_projVec.x * 0.5 + 0.5) * cssW,
      y: (-_projVec.y * 0.5 + 0.5) * cssH,
    };
  }

  function spawnBlood(wx, wy, dir, intensity = 1.0, victimVrm = null) {
    if (victimVrm) tintVrmCrimson(victimVrm, 0.10);
    bloodVignette = Math.min(0.85, bloodVignette + 0.22 * intensity);

    // 1. 3D Blood Droplets (fall & create persistent puddles on floor!)
    const count3d = Math.round(8 * intensity);
    const bloodCols = [0x9f1239, 0xbe123c, 0x881337, 0xdc2626];
    let spawned = 0;
    for (const d of bloodDrops3d) {
      if (d.life > 0) continue;
      d.life = 0.45 + Math.random() * 0.35;
      d.maxLife = d.life;
      d.scale = 0.7 + Math.random() * 0.9 * intensity;
      d.mesh.position.set(wx, wy, 0.12 + (Math.random() - 0.5) * 0.12);
      d.vx = dir * (1.2 + Math.random() * 2.8) + (Math.random() - 0.5) * 1.0;
      d.vy = 0.6 + Math.random() * 2.2;
      d.vz = (Math.random() - 0.5) * 1.2;
      d.mesh.material.color.setHex(bloodCols[spawned % bloodCols.length]);
      d.mesh.visible = true;
      if (++spawned >= count3d) break;
    }

    // 2. 2D Crisp Arterial Blood Streaks & Mist
    const scr = worldToScreen(wx, wy, 0.15);
    const count2d = Math.round(14 * intensity);
    for (let i = 0; i < count2d; i++) {
      const ang = (dir > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.5;
      const spd = (140 + Math.random() * 320) * intensity;
      drops2d.push({
        x: scr.x,
        y: scr.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60 - Math.random() * 90,
        r: 2.0 + Math.random() * 3.8 * intensity,
        life: 0.28 + Math.random() * 0.25,
        maxLife: 0.45,
        color: i % 3 === 0 ? '#881337' : (i % 2 === 0 ? '#be123c' : '#e11d48'),
        isBlood: true,
      });
    }
  }

  function spawnAnimeImpact(wx, wy, colorHex, dir, tier = 'light') {
    const scr = worldToScreen(wx, wy, 0.18);
    const hexStr = '#' + colorHex.toString(16).padStart(6, '0');
    const isHeavy = tier === 'heavy' || tier === 'ultimate';

    // Sharp 4/8-point anime cross-flare + jagged lightning (NO circles!)
    hitFlares.push({
      x: scr.x,
      y: scr.y,
      color: hexStr,
      size: tier === 'ultimate' ? 92 : (isHeavy ? 64 : 38),
      rot: Math.random() * Math.PI,
      life: isHeavy ? 0.20 : 0.13,
      maxLife: isHeavy ? 0.20 : 0.13,
      bolts: isHeavy ? 5 : 2,
      seed: Math.random() * 100,
    });

    // Radial manga speed-lines converging on impact!
    const lineCount = tier === 'ultimate' ? 32 : (isHeavy ? 18 : 8);
    for (let i = 0; i < lineCount; i++) {
      const ang = (i / lineCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      speedLines.push({
        cx: scr.x,
        cy: scr.y,
        ang,
        innerR: 28 + Math.random() * 35,
        len: (isHeavy ? 140 : 75) + Math.random() * 120,
        width: isHeavy ? (1.8 + Math.random() * 2.2) : 1.3,
        color: i % 3 === 0 ? '#ffffff' : hexStr,
        life: 0.14 + Math.random() * 0.08,
        maxLife: 0.20,
      });
    }

    // 1-Frame Stark Jujutsu Kaisen / Guilty Gear Impact Frame on Heavy/Crit/Ult!
    if (tier === 'ultimate' || (tier === 'heavy' && Math.random() < 0.45)) {
      impactFrameTimer = tier === 'ultimate' ? 0.055 : 0.032;
      impactFramePos = { x: scr.x, y: scr.y, color: hexStr };
    }

    // 3D Diamond Hit Shards
    let sCount = 0;
    const maxS = tier === 'ultimate' ? 18 : (isHeavy ? 11 : 6);
    for (const sh of shards3d) {
      if (sh.life > 0) continue;
      sh.life = 0.22 + Math.random() * 0.16;
      sh.maxLife = sh.life;
      sh.scale = isHeavy ? 1.2 : 0.85;
      sh.grav = 7.5;
      sh.mesh.position.set(wx, wy, 0.18);
      const a = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 3.4;
      sh.vx = Math.cos(a) * spd + dir * 1.2;
      sh.vy = 0.8 + Math.random() * 2.5;
      sh.vz = (Math.random() - 0.5) * 1.6;
      sh.mesh.material.color.setHex(sCount % 2 === 0 ? 0xffffff : colorHex);
      sh.mesh.visible = true;
      if (++sCount >= maxS) break;
    }
  }

  function pushLimbTrail(fighterIdx, wx, wy, wz, colorHex, active) {
    const arr = smearHistory[fighterIdx];
    if (!active) {
      if (arr.length > 0) arr.shift();
      return;
    }
    const scr = worldToScreen(wx, wy, wz);
    arr.push({ x: scr.x, y: scr.y, color: '#' + colorHex.toString(16).padStart(6, '0') });
    if (arr.length > 7) arr.shift();
  }

  function spawnDashAfterimage(wx, wy, dir, colorHex) {
    const scr = worldToScreen(wx, wy + 0.72, 0);
    const hexStr = '#' + colorHex.toString(16).padStart(6, '0');
    for (let i = 0; i < 6; i++) {
      afterimages.push({
        x: scr.x - dir * (10 + i * 8),
        y: scr.y + (i - 2.5) * 18,
        len: 42 + Math.random() * 38,
        dir,
        color: i % 2 === 0 ? hexStr : '#ffffff',
        life: 0.18,
        maxLife: 0.18,
      });
    }
  }

  function spawnRageEmber(wx, wy) {
    for (const sh of shards3d) {
      if (sh.life > 0) continue;
      sh.life = 0.35 + Math.random() * 0.25;
      sh.maxLife = sh.life;
      sh.scale = 0.75;
      sh.grav = -3.2; // rises upward!
      sh.mesh.position.set(wx + (Math.random() - 0.5) * 0.38, wy + Math.random() * 0.9, (Math.random() - 0.5) * 0.2);
      sh.vx = (Math.random() - 0.5) * 0.4;
      sh.vy = 1.1 + Math.random() * 1.2;
      sh.vz = 0;
      sh.mesh.material.color.setHex(Math.random() < 0.5 ? 0xef4444 : 0xfbbf24);
      sh.mesh.visible = true;
      break;
    }
  }

  // ── Trigger one of the 80 Distinct K.O. Finishers! ────────────────────────
  function triggerKoFinisher(finisherIndex, wx, wy) {
    const fin = KO_FINISHERS[((finisherIndex % KO_FINISHERS.length) + KO_FINISHERS.length) % KO_FINISHERS.length];
    const scr = worldToScreen(wx, wy, 0.15);
    const particles = [];
    const count = 48 + (fin.variant % 4) * 10;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 90 + Math.random() * 340;
      particles.push({
        x: scr.x + (Math.random() - 0.5) * 40,
        y: scr.y + (Math.random() - 0.5) * 40,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        ang: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 8,
        size: 5 + Math.random() * 12,
        c: i % 2 === 0 ? fin.col1 : fin.col2,
      });
    }
    activeKo = {
      fin,
      cx: scr.x,
      cy: scr.y,
      t: 0,
      dur: 2.6,
      particles,
    };
    impactFrameTimer = 0.075;
    impactFramePos = { x: scr.x, y: scr.y, color: fin.col1 };
    if (koBannerEl && koSubEl) {
      koSubEl.textContent = fin.title;
      koBannerEl.classList.add('show');
    }
    return fin;
  }

  function start() {
    group3d.visible = true;
    activeKo = null;
    puddleCursor = 0;
    for (const p of puddles3d) { p.active = false; p.mesh.visible = false; }
    if (koBannerEl) koBannerEl.classList.remove('show');
  }

  function stop(vrms = []) {
    group3d.visible = false;
    activeKo = null;
    drops2d.length = 0;
    speedLines.length = 0;
    smearHistory[0].length = 0;
    smearHistory[1].length = 0;
    afterimages.length = 0;
    hitFlares.length = 0;
    bloodVignette = 0;
    impactFrameTimer = 0;
    for (const p of puddles3d) { p.active = false; p.mesh.visible = false; }
    for (const d of bloodDrops3d) { d.life = 0; d.mesh.visible = false; }
    for (const s of shards3d) { s.life = 0; s.mesh.visible = false; }
    for (const v of vrms) {
      if (v) { tintTimers.set(v, 0.001); updateVrmTint(v, 0.01); }
    }
    if (koBannerEl) koBannerEl.classList.remove('show');
    if (ctx2d && fxCanvas) ctx2d.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  }

  function renderKoArchetype(ctx, W, H, ko, dt) {
    const p = clamp(ko.t / ko.dur, 0, 1);
    const fade = clamp(1 - Math.max(0, (p - 0.65) / 0.35), 0, 1);
    const { fin, cx, cy, particles } = ko;
    ctx.save();

    if (fin.archetype === 'blood_moon') {
      // Giant Crimson / Neon Eclipse Moon behind fighters + falling blood rain!
      const r = 75 + fin.variant * 6;
      ctx.globalAlpha = fade * 0.55;
      ctx.fillStyle = fin.col1;
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.42, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090f';
      ctx.beginPath();
      ctx.arc(W * 0.5 + 18, H * 0.42 - 10, r * 0.84, 0, Math.PI * 2);
      ctx.fill();
    } else if (fin.archetype === 'heaven_beam') {
      // Blinding Orbital Judgment Pillar!
      const bw = (95 + fin.variant * 8) * fade;
      const g = ctx.createLinearGradient(cx - bw, 0, cx + bw, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, fin.col1);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = fade * 0.65;
      ctx.fillStyle = g;
      ctx.fillRect(cx - bw, 0, bw * 2, H);
    } else if (fin.archetype === 'thousand_cuts') {
      // Crisscrossing razor-thin anime katana light-slashes across the arena!
      ctx.globalAlpha = fade * 0.9;
      const nCuts = 14 + fin.variant * 2;
      for (let i = 0; i < nCuts; i++) {
        const a = (i * 1.93 + fin.id) % Math.PI;
        const ox = cx + Math.sin(i * 3.7) * 140;
        const oy = cy + Math.cos(i * 2.3) * 90;
        ctx.strokeStyle = i % 2 === 0 ? '#ffffff' : fin.col1;
        ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.2;
        ctx.beginPath();
        ctx.moveTo(ox - Math.cos(a) * 260, oy - Math.sin(a) * 260);
        ctx.lineTo(ox + Math.cos(a) * 260, oy + Math.sin(a) * 260);
        ctx.stroke();
      }
    } else if (fin.archetype === 'crimson_cross') {
      // Giant Glowing Execution X-Tear!
      ctx.globalAlpha = fade * 0.92;
      for (const sgn of [-1, 1]) {
        ctx.strokeStyle = fin.col1;
        ctx.lineWidth = 9 * fade;
        ctx.beginPath();
        ctx.moveTo(cx - 190, cy - sgn * 130);
        ctx.lineTo(cx + 190, cy + sgn * 130);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5 * fade;
        ctx.stroke();
      }
    } else if (fin.archetype === 'abyss_chains') {
      // Dark Rune Spikes erupting upward under defeated opponent!
      ctx.globalAlpha = fade * 0.85;
      const spikes = 9 + (fin.variant % 4);
      for (let i = 0; i < spikes; i++) {
        const sx = cx + (i - spikes / 2) * 22;
        const h = (95 + (i % 3) * 45) * Math.min(1, p * 4);
        ctx.fillStyle = i % 2 === 0 ? fin.col1 : '#0f172a';
        ctx.beginPath();
        ctx.moveTo(sx - 9, H);
        ctx.lineTo(sx + (i - spikes / 2) * 5, H - h);
        ctx.lineTo(sx + 9, H);
        ctx.closePath();
        ctx.fill();
      }
    } else if (fin.archetype === 'manga_cut') {
      // Manga Letterbox Bars + Bold Speed-Lines!
      ctx.globalAlpha = fade * 0.88;
      ctx.fillStyle = '#09090b';
      const barH = 34 * fade;
      ctx.fillRect(0, 0, W, barH);
      ctx.fillRect(0, H - barH, W, barH);
      ctx.strokeStyle = fin.col1;
      ctx.lineWidth = 2;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 65, cy + Math.sin(a) * 65);
        ctx.lineTo(cx + Math.cos(a) * 380, cy + Math.sin(a) * 380);
        ctx.stroke();
      }
    } else if (fin.archetype === 'black_flash') {
      // Jagged Black-Crimson Lightning Bolts!
      ctx.globalAlpha = fade * 0.95;
      for (let b = 0; b < 8; b++) {
        const baseA = (b / 8) * Math.PI * 2 + ko.t * 2;
        for (const pass of [0, 1]) {
          ctx.strokeStyle = pass === 0 ? '#09090b' : fin.col1;
          ctx.lineWidth = pass === 0 ? 6 : 2.4;
          ctx.beginPath();
          let px = cx, py = cy;
          ctx.moveTo(px, py);
          for (let seg = 1; seg <= 6; seg++) {
            const r = seg * 36;
            const jit = Math.sin(ko.t * 35 + b * 7 + seg * 3) * 18;
            px = cx + Math.cos(baseA) * r - Math.sin(baseA) * jit;
            py = cy + Math.sin(baseA) * r + Math.cos(baseA) * jit;
            ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
    }

    // Update & render archetype particles (Glass Shards, Petals, Vortex Embers, Blood Rain)
    ctx.globalAlpha = fade;
    for (const pt of particles) {
      if (fin.archetype === 'vortex_nova') {
        const dx = pt.x - cx, dy = pt.y - cy;
        const dist = Math.max(12, Math.hypot(dx, dy));
        const tangX = -dy / dist, tangY = dx / dist;
        pt.x += (tangX * 220 + (dx / dist) * 60) * dt;
        pt.y += (tangY * 220 + (dy / dist) * 60) * dt;
      } else if (fin.archetype === 'petal_storm') {
        pt.x += (pt.vx * 0.35 + Math.sin(ko.t * 5 + pt.size) * 90) * dt;
        pt.y += (Math.abs(pt.vy) * 0.35 + 55) * dt;
      } else {
        pt.vy += 260 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
      }
      pt.ang += pt.spin * dt;

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.ang);
      ctx.fillStyle = pt.c;
      if (fin.archetype === 'shatter') {
        ctx.beginPath();
        ctx.moveTo(0, -pt.size);
        ctx.lineTo(pt.size * 0.85, pt.size * 0.6);
        ctx.lineTo(-pt.size * 0.7, pt.size * 0.8);
        ctx.closePath();
        ctx.fill();
      } else if (fin.archetype === 'petal_storm') {
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.size * 0.7, pt.size * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-pt.size * 0.5, -1.6, pt.size, 3.2);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function update(dt, fightersInfo) {
    syncCanvasSize();

    // 1. Update 3D Blood Droplets -> Ground Blood Puddles
    for (const d of bloodDrops3d) {
      if (d.life <= 0) continue;
      d.life -= dt;
      d.vy -= 9.8 * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      const p = clamp(d.life / d.maxLife, 0, 1);
      d.mesh.scale.setScalar(d.scale * (0.4 + p * 0.6));
      d.mesh.material.opacity = Math.min(1, p * 1.4);
      if (d.mesh.position.y <= 0.018) {
        addFloorBloodPuddle(d.mesh.position.x, d.mesh.position.z, d.scale);
        d.life = 0;
        d.mesh.visible = false;
      } else if (d.life <= 0) {
        d.mesh.visible = false;
      }
    }

    // 2. Update 3D Shards / Rage Embers
    for (const sh of shards3d) {
      if (sh.life <= 0) continue;
      sh.life -= dt;
      sh.vy -= sh.grav * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y = Math.max(0.02, sh.mesh.position.y + sh.vy * dt);
      sh.mesh.position.z += sh.vz * dt;
      sh.mesh.rotation.x += dt * 14;
      sh.mesh.rotation.y += dt * 11;
      const p = clamp(sh.life / sh.maxLife, 0, 1);
      sh.mesh.scale.setScalar(p * sh.scale);
      sh.mesh.material.opacity = p;
      if (sh.life <= 0) sh.mesh.visible = false;
    }

    // 3. Progressive Injury Blood Drips & VRM Hit-Tint Recovery
    if (fightersInfo) {
      for (let i = 0; i < 2; i++) {
        const fi = fightersInfo[i];
        if (!fi?.vrm) continue;
        updateVrmTint(fi.vrm, dt);
        if (fi.hp > 0 && fi.hp < 48) {
          dripTimers[i] -= dt;
          if (dripTimers[i] <= 0) {
            dripTimers[i] = fi.hp < 25 ? 0.32 : 0.65;
            spawnBlood(fi.x + (Math.random() - 0.5) * 0.14, 0.85 + Math.random() * 0.25, i === 0 ? -0.3 : 0.3, 0.38, null);
          }
        }
        if (fi.rage && Math.random() < (1 - Math.pow(1 - 0.45, dt * 60))) {
          spawnRageEmber(fi.x, fi.y);
        }
      }
    }

    if (!ctx2d || !fxCanvas) return;
    const W = cssW, H = cssH;
    ctx2d.clearRect(0, 0, W, H);

    // 4. Stark 1-Frame Anime Impact Frame (Black/White/Crimson Speed Burst!)
    if (impactFrameTimer > 0) {
      impactFrameTimer -= dt;
      ctx2d.save();
      ctx2d.fillStyle = 'rgba(8, 8, 14, 0.42)';
      ctx2d.fillRect(0, 0, W, H);
      ctx2d.strokeStyle = '#ffffff';
      ctx2d.lineWidth = 2.4;
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        ctx2d.beginPath();
        ctx2d.moveTo(impactFramePos.x + Math.cos(a) * 42, impactFramePos.y + Math.sin(a) * 42);
        ctx2d.lineTo(impactFramePos.x + Math.cos(a) * 520, impactFramePos.y + Math.sin(a) * 520);
        ctx2d.stroke();
      }
      ctx2d.restore();
    }

    // 5. Blood / Injury Vignette on Heavy Hits
    if (bloodVignette > 0.01) {
      bloodVignette = Math.max(0, bloodVignette - dt * 1.6);
      const vg = ctx2d.createRadialGradient(W * 0.5, H * 0.5, W * 0.24, W * 0.5, H * 0.5, W * 0.58);
      vg.addColorStop(0, 'rgba(159, 18, 57, 0)');
      vg.addColorStop(1, `rgba(136, 19, 55, ${(bloodVignette * 0.48).toFixed(3)})`);
      ctx2d.fillStyle = vg;
      ctx2d.fillRect(0, 0, W, H);
    }

    // 6. Frame-Motion Limb Smear Ribbon Trails
    for (let f = 0; f < 2; f++) {
      const pts = smearHistory[f];
      if (pts.length >= 2) {
        ctx2d.save();
        ctx2d.lineCap = 'round';
        for (let i = 1; i < pts.length; i++) {
          const frac = i / pts.length;
          ctx2d.strokeStyle = pts[i].color;
          ctx2d.globalAlpha = frac * 0.72;
          ctx2d.lineWidth = frac * 11;
          ctx2d.beginPath();
          ctx2d.moveTo(pts[i - 1].x, pts[i - 1].y);
          ctx2d.lineTo(pts[i].x, pts[i].y);
          ctx2d.stroke();

          ctx2d.strokeStyle = '#ffffff';
          ctx2d.globalAlpha = frac * 0.85;
          ctx2d.lineWidth = frac * 3.5;
          ctx2d.stroke();
        }
        ctx2d.restore();
      }
    }

    // 7. Frame-Motion Dash Afterimage Streaks
    for (let i = afterimages.length - 1; i >= 0; i--) {
      const af = afterimages[i];
      af.life -= dt;
      if (af.life <= 0) { afterimages.splice(i, 1); continue; }
      const p = af.life / af.maxLife;
      ctx2d.save();
      ctx2d.globalAlpha = p * 0.75;
      ctx2d.strokeStyle = af.color;
      ctx2d.lineWidth = 2.5 * p;
      ctx2d.beginPath();
      ctx2d.moveTo(af.x, af.y);
      ctx2d.lineTo(af.x - af.dir * af.len, af.y);
      ctx2d.stroke();
      ctx2d.restore();
    }

    // 8. Progressive Wound / Battle-Damage Scratches on Injured Fighters
    if (fightersInfo) {
      for (let i = 0; i < 2; i++) {
        const fi = fightersInfo[i];
        if (!fi || fi.hp >= 65 || fi.hp <= 0) continue;
        const scr = worldToScreen(fi.x, fi.y + 0.96, 0.16);
        ctx2d.save();
        ctx2d.strokeStyle = '#9f1239';
        ctx2d.lineWidth = 2.0;
        ctx2d.globalAlpha = fi.hp < 35 ? 0.88 : 0.55;
        ctx2d.beginPath();
        ctx2d.moveTo(scr.x - 9, scr.y - 7);
        ctx2d.lineTo(scr.x + 8, scr.y + 8);
        if (fi.hp < 35) {
          ctx2d.moveTo(scr.x + 10, scr.y - 12);
          ctx2d.lineTo(scr.x - 6, scr.y + 5);
        }
        ctx2d.stroke();
        ctx2d.restore();
      }
    }

    // 9. Radial Manga Speed-Lines
    for (let i = speedLines.length - 1; i >= 0; i--) {
      const sl = speedLines[i];
      sl.life -= dt;
      if (sl.life <= 0) { speedLines.splice(i, 1); continue; }
      const p = sl.life / sl.maxLife;
      ctx2d.save();
      ctx2d.globalAlpha = p * 0.90;
      ctx2d.strokeStyle = sl.color;
      ctx2d.lineWidth = sl.width * p;
      ctx2d.beginPath();
      ctx2d.moveTo(sl.cx + Math.cos(sl.ang) * sl.innerR, sl.cy + Math.sin(sl.ang) * sl.innerR);
      ctx2d.lineTo(sl.cx + Math.cos(sl.ang) * (sl.innerR + sl.len), sl.cy + Math.sin(sl.ang) * (sl.innerR + sl.len));
      ctx2d.stroke();
      ctx2d.restore();
    }

    // 10. Sharp 4/8-Point Anime Hit Cross-Flares & Jagged Sparks (NO circular rings!)
    for (let i = hitFlares.length - 1; i >= 0; i--) {
      const hf = hitFlares[i];
      hf.life -= dt;
      if (hf.life <= 0) { hitFlares.splice(i, 1); continue; }
      const p = hf.life / hf.maxLife;
      const sz = hf.size * (0.6 + (1 - p) * 0.7);
      ctx2d.save();
      ctx2d.translate(hf.x, hf.y);
      ctx2d.rotate(hf.rot);
      ctx2d.globalAlpha = p;

      for (let k = 0; k < 4; k++) {
        ctx2d.rotate(Math.PI / 4);
        const r = k % 2 === 0 ? sz : sz * 0.55;
        ctx2d.fillStyle = k % 2 === 0 ? '#ffffff' : hf.color;
        ctx2d.beginPath();
        ctx2d.moveTo(0, -r);
        ctx2d.lineTo(r * 0.11, 0);
        ctx2d.lineTo(0, r);
        ctx2d.lineTo(-r * 0.11, 0);
        ctx2d.closePath();
        ctx2d.fill();
      }
      ctx2d.restore();
    }

    // 11. 2D Arterial Blood Spray Droplets
    for (let i = drops2d.length - 1; i >= 0; i--) {
      const d = drops2d[i];
      d.life -= dt;
      if (d.life <= 0) { drops2d.splice(i, 1); continue; }
      d.vy += 680 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const p = clamp(d.life / d.maxLife, 0, 1);
      const ang = Math.atan2(d.vy, d.vx);
      ctx2d.save();
      ctx2d.translate(d.x, d.y);
      ctx2d.rotate(ang);
      ctx2d.globalAlpha = Math.min(1, p * 1.3);
      ctx2d.fillStyle = d.color;
      ctx2d.beginPath();
      ctx2d.ellipse(0, 0, d.r * 2.1, d.r * 0.75, 0, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();
    }

    // 12. Render Active K.O. Finisher (1 of 80 Distinct K.O. Finishers!)
    if (activeKo) {
      activeKo.t += dt;
      if (activeKo.t <= activeKo.dur) {
        renderKoArchetype(ctx2d, W, H, activeKo, dt);
      } else {
        activeKo = null;
      }
    }
  }

  return {
    start,
    stop,
    update,
    spawnBlood,
    spawnAnimeImpact,
    pushLimbTrail,
    spawnDashAfterimage,
    triggerKoFinisher,
  };
}
