// ============================================================================
// Keday 3D Life, Affection (12), Bed-Sleeping (8), Character Transformation (6)
// & Market Aura / Royal Wardrobe Engine
// ============================================================================

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ── 1. Coin Prices for All 24 Gourmet Foods ─────────────────────────────────
export const FOOD_PRICES = [
  45, // 0: Tonkotsu Ramen
  55, // 1: Somon Nigiri & Maki
  15, // 2: Üçgen Onigiri
  25, // 3: Üç Renkli Hanami Dango
  25, // 4: Çikolatalı Taiyaki
  35, // 5: Osaka Takoyaki
  50, // 6: Özel Okul Bentosu
  45, // 7: Çıtır Katsu Köri
  50, // 8: Çilekli Shortcake
  20, // 9: Pembe Soslu Donut
  30, // 10: Üç Top Dondurma
  55, // 11: Çilekli Kupa Parfe
  60, // 12: Fransız Makaron Seti
  40, // 13: Altın Yaldızlı Çikolata
  30, // 14: Karamelli Purin Puding
  35, // 15: Uzayan Peynirli Pizza
  40, // 16: Çift Katlı Cheeseburger
  35, // 17: Soslu Hatay Dürüm Döner
  30, // 18: Çıtır Limonlu Lahmacun
  65, // 19: Antep Fıstıklı Baklava
  35, // 20: Tapiokalı Bubble Tea
  20, // 21: Pembe Çilekli Süt
  30, // 22: Köpüklü Matcha Latte
  20, // 23: Buz Gibi Karpuz Dilimi
];

// ── 2. Permanent Unlockable Market Luxury Items (Bitmask 0..7) ──────────────
export const MARKET_ITEMS = [
  { idx: 0, bit: 1,   price: 120, slot: 'aura', val: 1, emoji: '🌸', name: 'Dökülen Sakura Aurası',    desc: 'Etrafında sürekli pembe kiraz çiçekleri süzülür' },
  { idx: 1, bit: 2,   price: 150, slot: 'aura', val: 2, emoji: '⚡', name: 'Yıldırım Elektrik Aurası', desc: 'Çevresinde mavi-altın şimşek kıvılcımları çakar' },
  { idx: 2, bit: 4,   price: 180, slot: 'aura', val: 3, emoji: '🔥', name: 'Kızıl İblis Alevi Aurası', desc: 'Yükselen kızıl-altın kor küreleri ve ateş halesi' },
  { idx: 3, bit: 8,   price: 140, slot: 'aura', val: 4, emoji: '❄️', name: 'Kristal Kar Aurası',       desc: 'Zarifçe süzülen 3D buz kristalleri ve kar taneleri' },
  { idx: 4, bit: 16,  price: 200, slot: 'aura', val: 5, emoji: '🌟', name: 'Altın İdol Yıldız Aurası', desc: 'Yörüngede dönen parıltılı altın yıldızlar' },
  { idx: 5, bit: 32,  price: 160, slot: 'gear', val: 1, emoji: '👑', name: 'Kraliyet Elmas Tacı',      desc: 'Başında parlayan mücevherli 3D altın taç' },
  { idx: 6, bit: 64,  price: 175, slot: 'gear', val: 2, emoji: '😇', name: 'Kutsal Melek Halesi',      desc: 'Başının üzerinde süzülen ışıklı altın hale' },
  { idx: 7, bit: 128, price: 220, slot: 'bed',  val: 1, emoji: '🛏️', name: 'Kraliyet Lüks Yatak Seti', desc: 'Uyku yatağını altın işlemeli kadife yatağa yükseltir' },
];

// ── 3. 12 Distinct 3D Love & Affection Animations ───────────────────────────
export const AFFECTION_ANIMATIONS = [
  { idx: 0,  id: 'headpat_melt',     emoji: '🫳', label: '01 • Baş Okşama & Göz Kapatıp Mayışma', bubble: 'Mmm~ Başımın okşanmasına bayılıyorum... ♥' },
  { idx: 1,  id: 'flying_kiss',      emoji: '💋', label: '02 • Ekrana Uçan Öpücük (Chu~)',        bubble: 'Chu~! Bu öpücük sadece senin için! 💋♥' },
  { idx: 2,  id: 'double_heart',     emoji: '🫶', label: '03 • Çift El Kalp & Göz Kırpma',       bubble: 'Kalbim hep seninle atıyor~! 🫶✨' },
  { idx: 3,  id: 'shy_fidget',       emoji: '👉', label: '04 • Utangaç Kızarma & Parmak Oynatma', bubble: 'Ş-şey... Bana öyle bakınca utanıyorum... 😳💕' },
  { idx: 4,  id: 'warm_hug',         emoji: '🤗', label: '05 • Kollarını Açıp Sarılma İsteği',   bubble: 'Gel buraya, sana sımsıkı sarılacağım~! 🤗♥' },
  { idx: 5,  id: 'joy_spin_hop',     emoji: '✨', label: '06 • Sevinçten Dönerek Zıplama',       bubble: 'Yaşasın! Seninle vakit geçirmek harika! ✨💖' },
  { idx: 6,  id: 'cheek_cup_bliss',  emoji: '🥰', label: '07 • Yanaklarını Tutup Erime',         bubble: 'Çok tatlısın, mutluluktan eriyorum~! 🥰' },
  { idx: 7,  id: 'neko_paw_nya',     emoji: '🐾', label: '08 • Kedi Patisi (Nyaa~) Şirinliği',   bubble: 'Nyaa~! Beni hep böyle şımart olur mu? 🐾♥' },
  { idx: 8,  id: 'princess_curtsy',  emoji: '👗', label: '09 • Zarif Prenses Reveransı',          bubble: 'Gününüz aydın olsun, efendim~ ✨💖' },
  { idx: 9,  id: 'cheer_pump',       emoji: '🎉', label: '10 • Enerjik Tezahürat (Ganbatte!)',   bubble: 'Ganbatte~! Sana sonuna kadar inanıyorum! 💪♥' },
  { idx: 10, id: 'overhead_heart',   emoji: '💖', label: '11 • Baş Üstü Kocaman Kalp Pozu',      bubble: 'Sana kocamaaan bir sevgi gönderiyorum! 💖' },
  { idx: 11, id: 'sweet_giggle',     emoji: '🤭', label: '12 • Tatlı Kıkırdama (Ufufu~)',        bubble: 'Ufufu~ Yanımda olman içimi ısıtıyor! 🤭💕' },
];

// ── 4. 8 Distinct 3D Bed-Sleeping Animations ────────────────────────────────
export const BED_SLEEP_ANIMATIONS = [
  { idx: 0, id: 'side_curl',       emoji: '🌙', label: '01 • Yastığa Sarılıp Yan Kıvrılma',       bubble: 'İyi geceler... Tatlı rüyalar~ 🌙💤' },
  { idx: 1, id: 'back_peaceful',   emoji: '😴', label: '02 • Sırtüstü Prenses Uykusu',            bubble: 'Yastık bulut kadar yumuşak... Zzz... 😴' },
  { idx: 2, id: 'hug_bolster',     emoji: '🧸', label: '03 • Peluş Yastığa (Dakimakura) Sarılma', bubble: 'Sarılma yastığım sıcacık, seni düşünüyorum~ 💤♥' },
  { idx: 3, id: 'toss_and_turn',   emoji: '🔄', label: '04 • Sağa-Sola Dönerek Uyuma',            bubble: 'Mmh... Beş dakika daha uyuyayım... 💤' },
  { idx: 4, id: 'tucked_deep',     emoji: '🛌', label: '05 • Yorganın Altından Gözetleme',        bubble: 'Yorganın altı çok güvenli ve sıcak~ 🛌💕' },
  { idx: 5, id: 'dream_kick',      emoji: '🍰', label: '06 • Yüzüstü Uzanıp Ayak Sallama',        bubble: 'Hihi~ Rüyamda çilekli pasta yiyorum~! 🍰💤' },
  { idx: 6, id: 'sit_nod_off',     emoji: '🥱', label: '07 • Yatak Kenarında Uyuklayıp İrkilme',  bubble: 'Huaaah~ Başım düşüyor, gözlerim kapanıyor... 🥱' },
  { idx: 7, id: 'morning_stretch', emoji: '🌅', label: '08 • Yatakta Esneyip Gerinerek Uyanma',   bubble: 'Günaydııın~! Harika uyudum! 🌅✨' },
];

// ── 5. Transformation Chime & Affection Audio ───────────────────────────────
class LifeAudio {
  constructor() { this.ctx = null; }
  ensure() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      try { const AC = window.AudioContext || window.webkitAudioContext; this.ctx = new AC(); } catch (_) {}
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  playHenshin() {
    const c = this.ensure();
    if (!c) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      const now = c.currentTime + i * 0.055;
      const osc = c.createOscillator(), gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.06, now + 0.16);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(c.destination);
      osc.start(now); osc.stop(now + 0.19);
    });
  }
}

export function createLifeEngine({ THREE, scene, camera, rootPivot, setVrmBoneLerp, spawnBurstParticles }) {
  const audio = new LifeAudio();

  // Analytical 2-Bone Arm IK
  const _e0 = new THREE.Vector3(), _T = new THREE.Vector3(), _uDir = new THREE.Vector3();
  const _P = new THREE.Vector3(), _pPerp = new THREE.Vector3(), _elbow = new THREE.Vector3();
  const _dir1 = new THREE.Vector3(), _dir2 = new THREE.Vector3(), _localDir2 = new THREE.Vector3();
  const _qU = new THREE.Quaternion(), _qUInv = new THREE.Quaternion(), _qL = new THREE.Quaternion();
  const _bX = new THREE.Vector3(), _bY = new THREE.Vector3(), _bZ = new THREE.Vector3();
  const _bMat = new THREE.Matrix4(), _qBedTarget = new THREE.Quaternion(), _qIdent = new THREE.Quaternion();

  function buildBedBasisQuat(yx, yy, yz, zx, zy, zz) {
    _bY.set(yx, yy, yz).normalize();
    _bZ.set(zx, zy, zz).addScaledVector(_bY, -(_bY.x * zx + _bY.y * zy + _bY.z * zz)).normalize();
    _bX.crossVectors(_bY, _bZ).normalize();
    _bMat.makeBasis(_bX, _bY, _bZ);
    return _qBedTarget.setFromRotationMatrix(_bMat);
  }

  function curlFingers(vrm, curlRad, alpha) {
    if (!vrm?.humanoid) return;
    const fNames = [
      'leftIndexProximal', 'leftIndexIntermediate', 'leftMiddleProximal', 'leftMiddleIntermediate',
      'leftRingProximal', 'leftRingIntermediate', 'leftLittleProximal', 'leftLittleIntermediate',
      'rightIndexProximal', 'rightIndexIntermediate', 'rightMiddleProximal', 'rightMiddleIntermediate',
      'rightRingProximal', 'rightRingIntermediate', 'rightLittleProximal', 'rightLittleIntermediate',
    ];
    for (const fn of fNames) {
      const s = fn.startsWith('left') ? -1 : 1;
      setVrmBoneLerp(vrm, fn, 0, 0, s * curlRad, alpha);
    }
  }

  function solveArmIK(vrm, isLeft, tx, ty, tz, poleX, poleY, poleZ, alpha) {
    const ndUA = vrm?.humanoid?.getNormalizedBoneNode(isLeft ? 'leftUpperArm' : 'rightUpperArm');
    const ndLA = vrm?.humanoid?.getNormalizedBoneNode(isLeft ? 'leftLowerArm' : 'rightLowerArm');
    if (!ndUA || !ndLA) return;
    const s = isLeft ? 1 : -1;
    const L1 = 0.23, L2 = 0.22;
    _e0.set(s, 0, 0);
    _T.set(tx, ty, tz);
    const d = clamp(_T.length(), 0.07, L1 + L2 - 0.006);
    _uDir.copy(_T).normalize();
    _P.set(poleX, poleY, poleZ).normalize();
    _pPerp.copy(_P).addScaledVector(_uDir, -_P.dot(_uDir));
    if (_pPerp.lengthSq() < 1e-5) _pPerp.set(s * 0.4, -1, 0.2);
    _pPerp.normalize();
    const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    _elbow.copy(_uDir).multiplyScalar(cosA * L1).addScaledVector(_pPerp, sinA * L1);
    _dir1.copy(_elbow).normalize();
    _dir2.copy(_uDir).multiplyScalar(d).sub(_elbow).normalize();
    _qU.setFromUnitVectors(_e0, _dir1);
    _qUInv.copy(_qU).invert();
    _localDir2.copy(_dir2).applyQuaternion(_qUInv);
    _qL.setFromUnitVectors(_e0, _localDir2);
    if (vrm.meta?.metaVersion === '0') {
      _qU.x = -_qU.x; _qU.z = -_qU.z;
      _qL.x = -_qL.x; _qL.z = -_qL.z;
    }
    ndUA.quaternion.slerp(_qU, alpha);
    ndLA.quaternion.slerp(_qL, alpha);
  }

  // ── A. Sculpted Kawaii Anime 3D Bed + Plushie + Nightstand Star Lamp! ─────
  const bedRoot = new THREE.Group();
  bedRoot.visible = false;
  scene.add(bedRoot);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0xf5d0c5, emissive: 0xfecdd3, emissiveIntensity: 0.12, roughness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.16, roughness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.30, roughness: 0.22, metalness: 0.78 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0xfff8fa, emissive: 0xffe4e6, emissiveIntensity: 0.18, roughness: 0.72 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf8fafc, emissiveIntensity: 0.22, roughness: 0.6 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, emissive: 0xf472b6, emissiveIntensity: 0.22, roughness: 0.58 });
  const rugMat = new THREE.MeshStandardMaterial({ color: 0xfce7f3, emissive: 0xfbcfe8, emissiveIntensity: 0.15, roughness: 0.9 });

  // Soft Oval Bedroom Rug under the bed
  const cozyRug = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.012, 32), rugMat);
  cozyRug.scale.set(1.18, 1, 0.78);
  cozyRug.position.set(0, 0.008, 0.02);

  // Rounded Bed Frame + 4 Cute Turned Legs
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.14, 0.92), woodMat);
  bedBase.position.set(0, 0.15, 0);
  for (const lx of [-0.76, 0.76]) {
    for (const lz of [-0.40, 0.40]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.16, 12), woodMat);
      leg.position.set(lx, 0.08, lz);
      bedRoot.add(leg);
    }
  }

  // Arched Kawaii Cushioned Headboard (at x = -0.82) with Cat-Ear Silhouette!
  const hbPanel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 24), woodMat);
  hbPanel.rotation.z = Math.PI / 2;
  hbPanel.scale.set(1.15, 1, 1);
  hbPanel.position.set(-0.82, 0.46, 0);
  const hbCushion = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.095, 22), trimMat);
  hbCushion.rotation.z = Math.PI / 2;
  hbCushion.position.set(-0.80, 0.46, 0);
  for (const ez of [-0.26, 0.26]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 12), woodMat);
    ear.position.set(-0.82, 0.92, ez);
    bedRoot.add(ear);
  }

  // Low Rounded Footboard (at x = +0.82)
  const footboard = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.84, 8, 14), woodMat);
  footboard.rotation.x = Math.PI / 2;
  footboard.position.set(0.82, 0.30, 0);

  // Thick Cloud Mattress (top surface at y = 0.36!)
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 0.86), mattressMat);
  mattress.position.set(0, 0.28, 0);

  // Double Plump Pillows on Head Side (-X)
  const headPillowBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.46, 10, 16), trimMat);
  headPillowBack.rotation.x = Math.PI / 2;
  headPillowBack.scale.set(1.1, 0.62, 1.0);
  headPillowBack.position.set(-0.62, 0.42, 0);

  const headPillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.44, 12, 18), sheetMat);
  headPillow.rotation.x = Math.PI / 2;
  headPillow.scale.set(1.15, 0.58, 1.0);
  headPillow.position.set(-0.50, 0.41, 0);

  // Cute Sleeping Bunny Plushie perched at top-back corner of pillow!
  const plushGroup = new THREE.Group();
  const plushBody = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), sheetMat);
  const plushHead = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), sheetMat);
  plushHead.position.set(0.03, 0.085, 0.02);
  for (const sgn of [-1, 1]) {
    const pEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.07, 6, 10), trimMat);
    pEar.position.set(0.03, 0.16, sgn * 0.028);
    pEar.rotation.z = -0.25;
    plushGroup.add(pEar);
  }
  plushGroup.add(plushBody, plushHead);
  plushGroup.position.set(-0.64, 0.44, -0.30);

  // Draped Soft Quilt Blanket + Folded White Top Cuff (breathes up & down!)
  const blanketGroup = new THREE.Group();
  const blanketMain = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.94, 24, 1, false, 0, Math.PI), blanketMat);
  blanketMain.rotation.z = Math.PI / 2;
  blanketMain.rotation.x = -Math.PI / 2;
  blanketMain.scale.set(1.0, 1.0, 0.56);
  blanketMain.position.set(0.24, 0.35, 0);
  const blanketCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.13, 24, 1, false, 0, Math.PI), sheetMat);
  blanketCuff.rotation.z = Math.PI / 2;
  blanketCuff.rotation.x = -Math.PI / 2;
  blanketCuff.scale.set(1.0, 1.0, 0.58);
  blanketCuff.position.set(-0.19, 0.355, 0);
  blanketGroup.add(blanketMain, blanketCuff);

  // Hug Bolster Pillow (Dakimakura) for anim #2!
  const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.52, 10, 16), new THREE.MeshStandardMaterial({
    color: 0xfda4af, emissive: 0xfb7185, emissiveIntensity: 0.25, roughness: 0.5,
  }));
  bolster.rotation.z = Math.PI * 0.47;
  bolster.position.set(-0.10, 0.47, 0.18);
  bolster.visible = false;

  // Cozy Bedside Nightstand + Warm Glowing Star Night-Lamp!
  const nightStand = new THREE.Group();
  const nsTable = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.34, 16), woodMat);
  nsTable.position.set(-0.68, 0.17, -0.62);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.14, 10), goldMat);
  lampStem.position.set(-0.68, 0.40, -0.62);
  const lampStar = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lampStar.position.set(-0.68, 0.50, -0.62);
  const warmSleepLight = new THREE.PointLight(0xffcf87, 1.45, 2.8);
  warmSleepLight.position.set(-0.52, 0.82, -0.32);
  nightStand.add(nsTable, lampStem, lampStar, warmSleepLight);

  // Floating 3D Dream Stars above bed
  const dreamStars = [];
  for (let i = 0; i < 6; i++) {
    const dm = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.028, 0),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfef08a : 0xfbcfe8, transparent: true, opacity: 0.85 })
    );
    bedRoot.add(dm);
    dreamStars.push({ m: dm, phase: (i / 6) * Math.PI * 2, r: 0.35 + (i % 2) * 0.18 });
  }

  // Royal Bed Upgrade Golden Canopy Posts & Crown Finials
  const royalGroup = new THREE.Group();
  for (const sx of [-0.80, 0.80]) {
    for (const sz of [-0.42, 0.42]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.86, 10), goldMat);
      post.position.set(sx, 0.46, sz);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), goldMat);
      finial.position.set(sx, 0.92, sz);
      royalGroup.add(post, finial);
    }
  }
  royalGroup.visible = false;

  bedRoot.add(
    cozyRug, bedBase, hbPanel, hbCushion, footboard, mattress,
    headPillowBack, headPillow, plushGroup, blanketGroup, bolster, nightStand, royalGroup
  );

  // ── B. 3D Affection Props (Glowing Headpat Hand + Flying Kiss Heart!) ─────
  const patHandGroup = new THREE.Group();
  const patPalm = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xffe4e6, emissive: 0xfda4af, emissiveIntensity: 0.45, transparent: true, opacity: 0.88 })
  );
  patPalm.scale.set(1.15, 0.38, 1.25);
  patHandGroup.add(patPalm);
  patHandGroup.visible = false;
  scene.add(patHandGroup);

  const kissHeart = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 1),
    new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xfb7185, emissiveIntensity: 0.65, roughness: 0.2 })
  );
  kissHeart.scale.set(1.2, 1.1, 0.55);
  kissHeart.visible = false;
  scene.add(kissHeart);

  // ── C. 3D Character Transformation (Henshin Magic Circle + Spiral Gems!) ──
  const henshinGroup = new THREE.Group();
  henshinGroup.visible = false;
  scene.add(henshinGroup);

  const ringOuterMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
  const ringInnerMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
  const magicRing1 = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.54, 32), ringOuterMat);
  magicRing1.rotation.x = -Math.PI / 2;
  magicRing1.position.y = 0.02;
  const magicRing2 = new THREE.Mesh(new THREE.RingGeometry(0.30, 0.34, 6), ringInnerMat);
  magicRing2.rotation.x = -Math.PI / 2;
  magicRing2.position.y = 0.025;
  henshinGroup.add(magicRing1, magicRing2);

  const henshinShards = [];
  const hShardGeo = new THREE.OctahedronGeometry(0.036, 0);
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(hShardGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
    henshinGroup.add(m);
    henshinShards.push({ m, baseAng: (i / 26) * Math.PI * 2, speed: 3.5 + (i % 4) * 0.8, yOff: (i / 26) * 1.4 });
  }

  const HENSHIN_PALETTES = [
    [0xf472b6, 0xfbcfe8, '🌸'], // Sakura Storm
    [0xfacc15, 0xfef08a, '✨'], // Magical Star Seal
    [0x22d3ee, 0xbae6fd, '⚡'], // Cyber Teleport
    [0xf43f5e, 0xfda4af, '🔥'], // Crimson Flame
    [0x60a5fa, 0xe0f2fe, '❄️'], // Crystal Prism
    [0xa855f7, 0xe9d5ff, '🌙'], // Moonlight Goddess
  ];

  // ── D. 3D Market Auras (5 Themes) & Head Gear (Crown / Halo) ──────────────
  const auraGroup = new THREE.Group();
  auraGroup.visible = false;
  scene.add(auraGroup);

  const auraOrbs = [];
  const auraGeo = new THREE.OctahedronGeometry(0.028, 0);
  for (let i = 0; i < 20; i++) {
    const m = new THREE.Mesh(auraGeo, new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.85 }));
    auraGroup.add(m);
    auraOrbs.push({ m, phase: (i / 20) * Math.PI * 2, r: 0.34 + (i % 3) * 0.09, yPhase: i * 0.37 });
  }

  const headGearGroup = new THREE.Group();
  headGearGroup.visible = false;
  scene.add(headGearGroup);

  const crownMesh = new THREE.Group();
  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.066, 0.052, 8), goldMat);
  const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
  crownGem.position.set(0, 0.01, 0.072);
  crownMesh.add(crownBase, crownGem);
  crownMesh.position.set(0, 0.175, 0);

  const haloMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.012, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  haloMesh.rotation.x = Math.PI / 2;
  haloMesh.position.set(0, 0.24, 0);
  headGearGroup.add(crownMesh, haloMesh);

  let henshinTimer = 0;
  let henshinDur = 1.25;
  let henshinTheme = 0;
  let affBlend = 0;
  let bedBlend = 0;
  let zzzTimer = 0;
  let heartTimer = 0;
  const _headPos = new THREE.Vector3();
  const _headQuat = new THREE.Quaternion();

  function triggerCharacterTransform() {
    henshinTheme = (henshinTheme + 1) % HENSHIN_PALETTES.length;
    const pal = HENSHIN_PALETTES[henshinTheme];
    ringOuterMat.color.setHex(pal[0]);
    ringInnerMat.color.setHex(pal[1]);
    henshinShards.forEach((s, i) => s.m.material.color.setHex(i % 2 === 0 ? pal[0] : pal[1]));
    henshinTimer = henshinDur;
    henshinGroup.visible = true;
    audio.playHenshin();
    if (spawnBurstParticles) spawnBurstParticles(pal[2], 7);
  }

  function updateAurasAndGear(t, activeAura, activeGear, isBusyHidden, currentVrm) {
    if (isBusyHidden || activeAura <= 0) {
      auraGroup.visible = false;
    } else {
      auraGroup.visible = true;
      auraGroup.position.set(rootPivot.position.x, 0, 0);
      const auraCols = {
        1: [0xf472b6, 0xfbcfe8], // Sakura
        2: [0x22d3ee, 0xfacc15], // Lightning
        3: [0xef4444, 0xf97316], // Demon Flame
        4: [0x7dd3fc, 0xffffff], // Snow Crystal
        5: [0xfacc15, 0xfef08a], // Idol Stars
      }[activeAura] || [0xf472b6, 0xffffff];

      for (let i = 0; i < auraOrbs.length; i++) {
        const o = auraOrbs[i];
        o.m.material.color.setHex(i % 2 === 0 ? auraCols[0] : auraCols[1]);
        const a = o.phase + t * (activeAura === 2 ? 4.8 : 1.9);
        let y = 0.6;
        if (activeAura === 1 || activeAura === 4) {
          // Falling petals / snow crystals!
          y = 1.55 - ((t * 0.55 + o.yPhase) % 1.50);
          o.m.scale.set(1.2, 0.45, 0.9);
        } else if (activeAura === 3) {
          // Rising crimson flames!
          y = 0.08 + ((t * 0.95 + o.yPhase) % 1.45);
          o.m.scale.set(0.8, 1.5, 0.8);
        } else {
          // Orbiting stars / lightning sparks!
          y = 0.35 + ((i / auraOrbs.length) * 1.1) + Math.sin(t * 3.5 + i) * 0.08;
          o.m.scale.setScalar(activeAura === 2 ? (0.6 + Math.random() * 0.8) : 1.0);
        }
        o.m.position.set(Math.cos(a) * o.r, y, Math.sin(a) * o.r);
        o.m.rotation.set(t * 3, a, t * 2);
      }
    }

    const headNode = currentVrm?.humanoid?.getRawBoneNode('head') || currentVrm?.humanoid?.getNormalizedBoneNode('head');
    if (isBusyHidden || activeGear <= 0 || !headNode) {
      headGearGroup.visible = false;
    } else {
      headGearGroup.visible = true;
      crownMesh.visible = activeGear === 1;
      haloMesh.visible = activeGear === 2;
      currentVrm.scene.updateMatrixWorld(true);
      headNode.getWorldPosition(_headPos);
      headNode.getWorldQuaternion(_headQuat);
      headGearGroup.position.copy(_headPos);
      headGearGroup.quaternion.copy(_headQuat);
      haloMesh.position.y = 0.24 + Math.sin(t * 3.2) * 0.015;
    }
  }

  function update(dt, t, opts) {
    const {
      nekoState,
      affectionIdx = 0,
      sleepIdx = 0,
      activeAura = 0,
      activeGear = 0,
      unlockedMask = 0,
      isFighting = false,
      isDragging = false,
      isFalling = false,
      currentVrm,
    } = opts;

    // 1. Update Henshin Character-Switch Magic Circle & Scale-Spin Entrance!
    if (henshinTimer > 0) {
      henshinTimer = Math.max(0, henshinTimer - dt);
      const u = 1.0 - (henshinTimer / henshinDur); // 0 -> 1
      const fade = u < 0.7 ? 1.0 : (1.0 - (u - 0.7) / 0.3);
      magicRing1.rotation.z = t * 3.8;
      magicRing2.rotation.z = -t * 5.2;
      const ringScale = u < 0.25 ? (u / 0.25) : (1.0 + (u - 0.25) * 0.25);
      magicRing1.scale.setScalar(ringScale);
      magicRing2.scale.setScalar(ringScale);
      ringOuterMat.opacity = 0.9 * fade;
      ringInnerMat.opacity = 0.85 * fade;

      for (const s of henshinShards) {
        const ang = s.baseAng + t * s.speed;
        const rad = lerp(0.52, 0.16, u) + Math.sin(u * Math.PI) * 0.12;
        const sy = ((s.yOff + u * 1.6) % 1.55);
        s.m.position.set(Math.cos(ang) * rad, sy, Math.sin(ang) * rad);
        s.m.rotation.set(t * 6, ang, 0);
        s.m.material.opacity = fade;
      }

      if (!isFighting) {
        const popScale = u < 0.35 ? lerp(0.25, 1.08, u / 0.35) : lerp(1.08, 1.0, (u - 0.35) / 0.65);
        rootPivot.scale.setScalar(popScale);
        if (u < 0.45) {
          rootPivot.rotation.y += dt * (1.0 - u / 0.45) * 14.0;
        }
      }
      if (henshinTimer <= 0) {
        henshinGroup.visible = false;
        if (!isFighting) rootPivot.scale.setScalar(1.0);
      }
    }

    const wantBed = !isFighting && !isDragging && !isFalling && nekoState === 'sleep';
    const wantAff = !isFighting && !isDragging && !isFalling && nekoState === 'affection';

    // 2. Update Sculpted 3D Kawaii Bed, 3/4 Cozy Camera & 8 Living Sleep Animations!
    bedBlend = lerp(bedBlend, wantBed ? 1.0 : 0.0, Math.min(1, dt * 5.5));
    if (bedBlend > 0.01) {
      bedRoot.visible = true;
      bedRoot.scale.setScalar(lerp(0.85, 1.0, bedBlend));
      royalGroup.visible = (unlockedMask & 128) !== 0;

      // Smoothly glide camera to a warm 3/4 overhead bedroom view so bed & sleeping face look gorgeous!
      if (camera && !isFighting) {
        camera.position.set(
          lerp(0, 0.22, bedBlend),
          lerp(1.02, 1.92, bedBlend),
          lerp(4.02, 3.25, bedBlend)
        );
        camera.lookAt(
          lerp(0, -0.04, bedBlend),
          lerp(0.90, 0.46, bedBlend),
          0
        );
      }

      // Animate floating dream stars & gentle star-lamp pulse
      lampStar.rotation.y = t * 1.4;
      warmSleepLight.intensity = 1.35 + Math.sin(t * 2.2) * 0.25;
      for (let i = 0; i < dreamStars.length; i++) {
        const ds = dreamStars[i];
        const a = ds.phase + t * 0.75;
        ds.m.position.set(
          -0.20 + Math.cos(a) * ds.r,
          0.78 + ((t * 0.22 + i * 0.18) % 0.55),
          Math.sin(a) * (ds.r * 0.65)
        );
        ds.m.rotation.set(t * 2, a, 0);
      }

      const sAnim = BED_SLEEP_ANIMATIONS[((sleepIdx % BED_SLEEP_ANIMATIONS.length) + BED_SLEEP_ANIMATIONS.length) % BED_SLEEP_ANIMATIONS.length];
      bolster.visible = sAnim.id === 'hug_bolster';
      const isSittingEdge = sAnim.id === 'sit_nod_off' || sAnim.id === 'morning_stretch';
      const isProneKick = sAnim.id === 'dream_kick';
      blanketGroup.visible = !isSittingEdge && !isProneKick;

      const breathe = Math.sin(t * 2.0);
      blanketGroup.scale.y = 1.0 + breathe * 0.035;
      blanketGroup.position.x = sAnim.id === 'tucked_deep' ? -0.10 : 0.0;

      zzzTimer -= dt;
      if (zzzTimer <= 0 && spawnBurstParticles && sAnim.id !== 'morning_stretch') {
        zzzTimer = 1.45;
        spawnBurstParticles('💤', 1);
      }

      if (currentVrm?.humanoid) {
        const hips = currentVrm.humanoid.getNormalizedBoneNode('hips');
        const restH = currentVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
        // Neutralize shoulders/neck/feet from previous clips and softly curl fingers!
        setVrmBoneLerp(currentVrm, 'leftShoulder',  0, 0, 0, bedBlend);
        setVrmBoneLerp(currentVrm, 'rightShoulder', 0, 0, 0, bedBlend);
        setVrmBoneLerp(currentVrm, 'upperChest',    breathe * 0.025, 0, 0, bedBlend);
        setVrmBoneLerp(currentVrm, 'neck',          0, 0, 0, bedBlend);
        setVrmBoneLerp(currentVrm, 'leftFoot',      0.18, 0, 0, bedBlend);
        setVrmBoneLerp(currentVrm, 'rightFoot',     0.18, 0, 0, bedBlend);
        curlFingers(currentVrm, 0.58, bedBlend);

        if (isSittingEdge) {
          // #07 Bedside Nod-Off & Snap Awake  |  #08 Morning Yawn & Big Stretch!
          rootPivot.position.set(0, 0.06 * bedBlend, 0.34 * bedBlend);
          rootPivot.quaternion.slerp(_qIdent, bedBlend);
          if (hips) hips.position.set(0, lerp(hips.position.y, restH * 0.48, bedBlend), 0);
          const legSwing = Math.sin(t * 2.6) * 0.10;
          setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -1.36, 0,  0.09, bedBlend);
          setVrmBoneLerp(currentVrm, 'rightUpperLeg', -1.36, 0, -0.09, bedBlend);
          setVrmBoneLerp(currentVrm, 'leftLowerLeg',   1.38 + legSwing, 0, 0, bedBlend);
          setVrmBoneLerp(currentVrm, 'rightLowerLeg',  1.38 - legSwing, 0, 0, bedBlend);

          if (sAnim.id === 'sit_nod_off') {
            // Slowly nods head down... snaps awake surprised... rubs eye!
            const cyc = (t * 0.32) % 1.0; // ~3.1s loop
            const nod = cyc < 0.62 ? (cyc / 0.62) : (cyc < 0.72 ? (1.0 - (cyc - 0.62) / 0.10) : 0.08);
            const rubbing = cyc >= 0.74;
            setVrmBoneLerp(currentVrm, 'spine', 0.06 + nod * 0.22, 0, Math.sin(t * 1.4) * 0.05, bedBlend);
            setVrmBoneLerp(currentVrm, 'chest', nod * 0.12, 0, 0, bedBlend);
            setVrmBoneLerp(currentVrm, 'head',  0.06 + nod * 0.48, 0, nod * 0.12, bedBlend);
            if (rubbing) {
              const rub = Math.sin(t * 11) * 0.025;
              solveArmIK(currentVrm, false, 0.07, 0.13 + rub, 0.15, -0.38, -1, 0.2, bedBlend);
            } else {
              solveArmIK(currentVrm, false, 0.04, -0.22, 0.16, -0.40, -1, 0.15, bedBlend);
            }
            solveArmIK(currentVrm, true, -0.04, -0.22, 0.16, 0.40, -1, 0.15, bedBlend);
            if (currentVrm.expressionManager) {
              try {
                const snapWake = cyc >= 0.62 && cyc < 0.75;
                currentVrm.expressionManager.setValue('blink', snapWake ? 0.0 : clamp(0.45 + nod * 0.55, 0, 1));
                currentVrm.expressionManager.setValue('surprised', snapWake ? 0.82 : 0.0);
                currentVrm.expressionManager.setValue('oh', snapWake ? 0.45 : 0.0);
              } catch (_) {}
            }
          } else {
            // #08 Morning Big Stretch & Sleepy Yawn!
            const cyc = (Math.sin(t * 1.6) + 1) * 0.5; // 0..1 smooth stretch wave
            setVrmBoneLerp(currentVrm, 'spine', lerp(0.04, -0.18, cyc), 0, Math.sin(t * 2.0) * 0.08, bedBlend);
            setVrmBoneLerp(currentVrm, 'chest', lerp(0.02, -0.12, cyc), 0, 0, bedBlend);
            setVrmBoneLerp(currentVrm, 'head',  lerp(0.04, -0.16, cyc), Math.sin(t * 1.5) * 0.12, 0.06, bedBlend);
            solveArmIK(currentVrm, true,   lerp(-0.04, 0.10, cyc),  lerp(-0.18, 0.36, cyc), lerp(0.18, 0.05, cyc),  0.42, -0.5, 0.25, bedBlend);
            solveArmIK(currentVrm, false,  lerp( 0.04,-0.10, cyc),  lerp(-0.18, 0.36, cyc), lerp(0.18, 0.05, cyc), -0.42, -0.5, 0.25, bedBlend);
            if (currentVrm.expressionManager) {
              try {
                currentVrm.expressionManager.setValue('blink', cyc > 0.45 ? 0.94 : 0.1);
                currentVrm.expressionManager.setValue('aa', cyc > 0.5 ? (cyc - 0.5) * 1.4 : 0.0);
                currentVrm.expressionManager.setValue('happy', cyc <= 0.5 ? 0.88 : 0.2);
              } catch (_) {}
            }
          }
        } else if (isProneKick) {
          // #06 Lying on Stomach (Prone) Propped on Pillow Happily Kicking Both Feet in the Air!
          if (hips) hips.position.set(0, restH, 0);
          const qProne = buildBedBasisQuat(-0.96, 0.25, 0.04, -0.24, -0.88, 0.38);
          rootPivot.position.set(lerp(0, 0.70, bedBlend), lerp(0, 0.43, bedBlend), lerp(0, 0.04, bedBlend));
          rootPivot.quaternion.slerp(qProne, bedBlend);

          const kick = Math.sin(t * 5.6) * 0.44;
          setVrmBoneLerp(currentVrm, 'spine', -0.22 + breathe * 0.02, 0, 0, bedBlend);
          setVrmBoneLerp(currentVrm, 'chest', -0.18, 0, 0, bedBlend);
          setVrmBoneLerp(currentVrm, 'head',  -0.52, Math.sin(t * 2.0) * 0.16, Math.sin(t * 2.8) * 0.10, bedBlend);
          // Cup chin/prop on pillow with both hands!
          solveArmIK(currentVrm, true,  -0.06, 0.06, 0.20,  0.42, -1, 0.25, bedBlend);
          solveArmIK(currentVrm, false,  0.06, 0.06, 0.20, -0.42, -1, 0.25, bedBlend);
          // Alternate swinging calves up into the air!
          setVrmBoneLerp(currentVrm, 'leftUpperLeg',   0.08, 0,  0.09, bedBlend);
          setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.08, 0, -0.09, bedBlend);
          setVrmBoneLerp(currentVrm, 'leftLowerLeg',   1.22 + kick, 0, 0, bedBlend);
          setVrmBoneLerp(currentVrm, 'rightLowerLeg',  1.22 - kick, 0, 0, bedBlend);
          if (currentVrm.expressionManager) {
            try {
              currentVrm.expressionManager.setValue('happy', 0.92);
              currentVrm.expressionManager.setValue('blink', 0.88);
              currentVrm.expressionManager.setValue('oh', Math.max(0, Math.sin(t * 4.2)) * 0.38);
            } catch (_) {}
          }
        } else {
          // Lying Horizontally on Top of Cloud Mattress with Orthonormal Basis (Zero Clipping!)
          if (hips) hips.position.set(0, restH, 0);

          let rollBlend = 0; // -1 = facing away/back, 0 = supine (on back), +1 = side-curl facing camera!
          if (sAnim.id === 'side_curl' || sAnim.id === 'hug_bolster') {
            rollBlend = 1.0;
          } else if (sAnim.id === 'toss_and_turn') {
            rollBlend = Math.sin(t * 0.85); // Smoothly rolls from side -> back -> other side!
          } else {
            rollBlend = 0.0; // 'back_peaceful' & 'tucked_deep'
          }

          const fz = lerp(0.42, 0.92, Math.abs(rollBlend)) * (rollBlend < -0.2 ? 0.5 : 1.0);
          const fy = lerp(0.90, 0.38, Math.abs(rollBlend));
          const qLie = buildBedBasisQuat(-0.99, 0.14, 0.02 * rollBlend, 0.10, fy, fz);
          rootPivot.position.set(
            lerp(0, 0.74, bedBlend),
            lerp(0, 0.46, bedBlend),
            lerp(0, 0.03 * rollBlend, bedBlend)
          );
          rootPivot.quaternion.slerp(qLie, bedBlend);

          const kneeCurl = Math.abs(rollBlend);
          const nestle = Math.sin(t * 1.4) * 0.04;
          setVrmBoneLerp(currentVrm, 'spine', lerp(0.03, 0.18, kneeCurl) + breathe * 0.025, rollBlend * 0.08, 0, bedBlend);
          setVrmBoneLerp(currentVrm, 'chest', breathe * 0.03, 0, 0, bedBlend);
          setVrmBoneLerp(currentVrm, 'head',  0.06 + nestle, lerp(0.18, 0.06, kneeCurl), nestle, bedBlend);

          setVrmBoneLerp(currentVrm, 'leftUpperLeg',  lerp(-0.10, -0.72, kneeCurl), 0,  0.07, bedBlend);
          setVrmBoneLerp(currentVrm, 'rightUpperLeg', lerp(-0.10, -0.84, kneeCurl), 0, -0.07, bedBlend);
          setVrmBoneLerp(currentVrm, 'leftLowerLeg',  lerp( 0.18,  1.05, kneeCurl), 0, 0, bedBlend);
          setVrmBoneLerp(currentVrm, 'rightLowerLeg', lerp( 0.18,  1.18, kneeCurl), 0, 0, bedBlend);

          if (sAnim.id === 'side_curl' || sAnim.id === 'hug_bolster') {
            // Hands tucked together cozily under blushing cheek / hugging bolster!
            const hy = sAnim.id === 'hug_bolster' ? -0.02 : 0.08;
            const hz = sAnim.id === 'hug_bolster' ? 0.24 : 0.17;
            solveArmIK(currentVrm, true,  -0.07, hy, hz,  0.38, -1, 0.22, bedBlend);
            solveArmIK(currentVrm, false,  0.07, hy - 0.02, hz + 0.02, -0.38, -1, 0.22, bedBlend);
          } else if (sAnim.id === 'tucked_deep') {
            // Both hands gripping the fluffy top cuff of the blanket near chin!
            solveArmIK(currentVrm, true,  -0.06, 0.03, 0.19,  0.38, -1, 0.2, bedBlend);
            solveArmIK(currentVrm, false,  0.06, 0.03, 0.19, -0.38, -1, 0.2, bedBlend);
          } else {
            // Peaceful folded hands / gentle shifting with toss_and_turn
            const shift = rollBlend * 0.05;
            solveArmIK(currentVrm, true,  -0.07 + shift, -0.10, 0.19,  0.40, -1, 0.18, bedBlend);
            solveArmIK(currentVrm, false,  0.07 + shift, -0.10, 0.19, -0.40, -1, 0.18, bedBlend);
          }

          if (currentVrm.expressionManager) {
            try {
              const peekBlink = sAnim.id === 'tucked_deep' ? (Math.sin(t * 1.2) > 0.7 ? 0.15 : 0.94) : 0.96;
              currentVrm.expressionManager.setValue('blink', peekBlink);
              currentVrm.expressionManager.setValue('relaxed', 0.88);
              currentVrm.expressionManager.setValue('happy', 0.35);
            } catch (_) {}
          }
        }
      }
    } else if (bedRoot.visible) {
      bedRoot.visible = false;
      if (!isFighting) {
        rootPivot.position.set(0, 0, 0);
        rootPivot.quaternion.identity();
        if (camera) {
          camera.position.set(0, 1.02, 4.02);
          camera.lookAt(0, 0.90, 0);
        }
      }
    }

    // 3. Update 12 3D Love & Affection Animations!
    affBlend = lerp(affBlend, wantAff ? 1.0 : 0.0, Math.min(1, dt * 8.0));
    if (affBlend > 0.02 && currentVrm?.humanoid) {
      const aAnim = AFFECTION_ANIMATIONS[((affectionIdx % AFFECTION_ANIMATIONS.length) + AFFECTION_ANIMATIONS.length) % AFFECTION_ANIMATIONS.length];
      const hips = currentVrm.humanoid.getNormalizedBoneNode('hips');
      const restH = currentVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
      const sway = Math.sin(t * 4.2) * 0.10;

      patHandGroup.visible = aAnim.id === 'headpat_melt';
      kissHeart.visible = aAnim.id === 'flying_kiss';

      heartTimer -= dt;
      if (heartTimer <= 0 && spawnBurstParticles) {
        heartTimer = 0.65;
        spawnBurstParticles('♥', 2);
      }

      if (aAnim.id === 'headpat_melt') {
        const patY = Math.sin(t * 8.0) * 0.025;
        const headNode = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
        if (headNode) {
          currentVrm.scene.updateMatrixWorld(true);
          headNode.getWorldPosition(_headPos);
          patHandGroup.position.set(_headPos.x + Math.sin(t * 4) * 0.03, _headPos.y + 0.19 + patY, _headPos.z + 0.04);
        }
        setVrmBoneLerp(currentVrm, 'head', 0.12 - patY * 1.5, sway * 0.5, sway, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.06, 0, sway * 0.5, affBlend);
        solveArmIK(currentVrm, true,  -0.06, -0.06, 0.18,  0.38, -1, 0.2, affBlend);
        solveArmIK(currentVrm, false,  0.06, -0.06, 0.18, -0.38, -1, 0.2, affBlend);
      } else if (aAnim.id === 'flying_kiss') {
        const cycle = (t * 0.85) % 1.0;
        const kissLift = cycle < 0.35 ? (cycle / 0.35) : 1.0;
        setVrmBoneLerp(currentVrm, 'spine', 0.14 * kissLift, 0, 0.06, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.06, -0.08, 0.10, affBlend);
        solveArmIK(currentVrm, false, lerp(0.08, 0.16, cycle > 0.35 ? (cycle - 0.35) : 0), 0.08, lerp(0.18, 0.32, cycle), -0.38, -1, 0.2, affBlend);
        solveArmIK(currentVrm, true, -0.04, -0.22, 0.14, 0.42, -1, 0.1, affBlend);
        const headNode = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
        if (headNode) {
          currentVrm.scene.updateMatrixWorld(true);
          headNode.getWorldPosition(_headPos);
          const u = clamp((cycle - 0.28) / 0.72, 0, 1);
          kissHeart.position.set(_headPos.x + Math.sin(u * 6) * 0.05, _headPos.y - 0.04 + u * 0.12, _headPos.z + 0.16 + u * 0.95);
          kissHeart.rotation.y = t * 5;
          kissHeart.scale.setScalar((1 - u * 0.4) * 1.15);
        }
      } else if (aAnim.id === 'double_heart' || aAnim.id === 'cheek_cup_bliss') {
        const yTarget = aAnim.id === 'cheek_cup_bliss' ? 0.09 : 0.02;
        const zTarget = aAnim.id === 'cheek_cup_bliss' ? 0.15 : 0.24;
        setVrmBoneLerp(currentVrm, 'spine', 0.05, 0, sway * 0.7, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.04, 0, sway * 1.2, affBlend);
        solveArmIK(currentVrm, true,  -0.08, yTarget, zTarget,  0.38, -1, 0.22, affBlend);
        solveArmIK(currentVrm, false,  0.08, yTarget, zTarget, -0.38, -1, 0.22, affBlend);
      } else if (aAnim.id === 'shy_fidget') {
        const fid = Math.sin(t * 9.5) * 0.025;
        setVrmBoneLerp(currentVrm, 'head', 0.20, Math.sin(t * 2.2) * 0.14, 0.10, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.08, 0, sway * 0.4, affBlend);
        solveArmIK(currentVrm, true,  -0.09 + fid, -0.11, 0.21,  0.35, -1, 0.2, affBlend);
        solveArmIK(currentVrm, false,  0.09 - fid, -0.11, 0.21, -0.35, -1, 0.2, affBlend);
      } else if (aAnim.id === 'warm_hug') {
        const bounce = Math.abs(Math.sin(t * 5.0)) * 0.04;
        if (hips) hips.position.y = lerp(hips.position.y, restH + bounce, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.10, 0, sway * 0.4, affBlend);
        solveArmIK(currentVrm, true,   0.08, 0.04, 0.34,  0.45, -1, 0.2, affBlend);
        solveArmIK(currentVrm, false, -0.08, 0.04, 0.34, -0.45, -1, 0.2, affBlend);
      } else if (aAnim.id === 'joy_spin_hop') {
        const hop = Math.abs(Math.sin(t * 6.5)) * 0.11;
        if (hips) hips.position.y = lerp(hips.position.y, restH + hop, affBlend);
        rootPivot.rotation.y += dt * 4.4;
        solveArmIK(currentVrm, true,   0.06, 0.26, 0.14,  0.45, -0.7, 0.25, affBlend);
        solveArmIK(currentVrm, false, -0.06, 0.26, 0.14, -0.45, -0.7, 0.25, affBlend);
      } else if (aAnim.id === 'neko_paw_nya') {
        const paw = Math.sin(t * 7.5) * 0.04;
        setVrmBoneLerp(currentVrm, 'head', 0.06, 0, 0.18 + paw, affBlend);
        solveArmIK(currentVrm, true,   0.02, 0.14 + paw, 0.18,  0.42, -1, 0.25, affBlend);
        solveArmIK(currentVrm, false, -0.02, 0.14 - paw, 0.18, -0.42, -1, 0.25, affBlend);
      } else if (aAnim.id === 'princess_curtsy') {
        const dip = clamp(Math.sin(t * 2.8) * 0.5 + 0.5, 0, 1);
        if (hips) hips.position.y = lerp(hips.position.y, restH * (1.0 - dip * 0.18), affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.16 * dip, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.14 * dip, 0, 0.06, affBlend);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.28 * dip, 0,  0.1, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.22 * dip, 0, -0.1, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.52 * dip, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.45 * dip, 0, 0, affBlend);
        solveArmIK(currentVrm, true,   0.12, -0.22, 0.14,  0.45, -1, 0.15, affBlend);
        solveArmIK(currentVrm, false, -0.12, -0.22, 0.14, -0.45, -1, 0.15, affBlend);
      } else if (aAnim.id === 'cheer_pump') {
        const pump = Math.sin(t * 9.0) * 0.12;
        solveArmIK(currentVrm, true,   0.04, 0.22 + pump, 0.18,  0.42, -0.8, 0.2, affBlend);
        solveArmIK(currentVrm, false, -0.04, 0.22 - pump, 0.18, -0.42, -0.8, 0.2, affBlend);
      } else if (aAnim.id === 'overhead_heart') {
        setVrmBoneLerp(currentVrm, 'spine', -0.06, 0, sway * 0.5, affBlend);
        solveArmIK(currentVrm, true,  -0.06, 0.34, 0.08,  0.48, -0.4, 0.25, affBlend);
        solveArmIK(currentVrm, false,  0.06, 0.34, 0.08, -0.48, -0.4, 0.25, affBlend);
      } else {
        // 'sweet_giggle'
        const sh = Math.sin(t * 14.0) * 0.025;
        setVrmBoneLerp(currentVrm, 'spine', 0.06 + sh, 0, 0.06, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.08, -0.10, 0.12, affBlend);
        solveArmIK(currentVrm, false, 0.08, 0.07 + sh, 0.18, -0.38, -1, 0.2, affBlend);
        solveArmIK(currentVrm, true, -0.04, -0.22, 0.14, 0.42, -1, 0.1, affBlend);
      }

      if (currentVrm.expressionManager) {
        try {
          if (aAnim.id === 'headpat_melt' || aAnim.id === 'cheek_cup_bliss') {
            currentVrm.expressionManager.setValue('blink', 0.92);
            currentVrm.expressionManager.setValue('happy', 0.95);
          } else if (aAnim.id === 'flying_kiss') {
            currentVrm.expressionManager.setValue('blinkLeft', 0.95);
            currentVrm.expressionManager.setValue('oh', 0.65);
          } else if (aAnim.id === 'double_heart') {
            currentVrm.expressionManager.setValue('blinkLeft', 0.95);
            currentVrm.expressionManager.setValue('happy', 0.90);
          } else {
            currentVrm.expressionManager.setValue('happy', 0.92);
          }
        } catch (_) {}
      }
    } else {
      patHandGroup.visible = false;
      kissHeart.visible = false;
    }

    // 4. Update Equipped Market 3D Auras & Crown/Halo!
    updateAurasAndGear(t, activeAura, activeGear, isFighting || wantBed, currentVrm);
  }

  return {
    update,
    triggerCharacterTransform,
    FOOD_PRICES,
    MARKET_ITEMS,
    AFFECTION_ANIMATIONS,
    BED_SLEEP_ANIMATIONS,
  };
}
