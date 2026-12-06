// ============================================================================
// SoraMate 3D Life Engine v4 — Full-Body Choreography, Bed Sleep & Beat Auras
// - 12 Full-Body 3D Affection Animations + 8 Sculpted 3D Love Props + clipUrl
// - 8 Living 3D Bed-Sleeping Animations + Get-In / Wake-Up Sequence
// - 6 Character-Switch Henshin Magic Circles + 5 Beat-Reactive Market Auras
// ============================================================================

import { getAudioBus } from './audio_bus.js?v=38';
import { solveArmIK } from './ik_utils.js?v=38';
import {
  FOOD_PRICES,
  MARKET_ITEMS,
  AFFECTION_ANIMATIONS,
  BED_SLEEP_ANIMATIONS,
  MOOD_SLEEP_BUBBLES,
} from './data_loader.js?v=38';

export {
  FOOD_PRICES,
  MARKET_ITEMS,
  AFFECTION_ANIMATIONS,
  BED_SLEEP_ANIMATIONS,
  MOOD_SLEEP_BUBBLES,
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

const SLEEP_PRESET_IDS = [
  'side_curl', 'back_peaceful', 'hug_bolster', 'toss_and_turn',
  'tucked_deep', 'dream_kick', 'sit_nod_off', 'morning_stretch',
];
const AFFECTION_PRESET_IDS = [
  'headpat_melt', 'flying_kiss', 'idol_neon_heart', 'shy_blush_twist',
  'closeup_warm_hug', 'ballet_twirl_peace', 'cushion_cheek_melt', 'neko_paw_dance',
  'royal_curtsy', 'pompom_cheer', 'overhead_ribbon_heart', 'gift_rose_bouquet',
];

class LifeAudio {
  playHenshin() {
    const bus = getAudioBus();
    if (!bus) return;
    const { ctx: c, dest } = bus;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      const now = c.currentTime + i * 0.055;
      const osc = c.createOscillator(), gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.06, now + 0.16);
      gain.gain.setValueAtTime(0.075, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(dest);
      osc.start(now); osc.stop(now + 0.19);
    });
  }
  playBedChime(waking = false) {
    const bus = getAudioBus();
    if (!bus) return;
    const { ctx: c, dest } = bus;
    const notes = waking ? [440, 554.37, 659.25, 880] : [659.25, 587.33, 523.25, 392];
    notes.forEach((f, i) => {
      const now = c.currentTime + i * 0.085;
      const osc = c.createOscillator(), gain = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.045, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(dest);
      osc.start(now); osc.stop(now + 0.25);
    });
  }
}

const LIFE_FINGER_NAMES = [
  'leftIndexProximal', 'leftIndexIntermediate', 'leftMiddleProximal', 'leftMiddleIntermediate',
  'leftRingProximal', 'leftRingIntermediate', 'leftLittleProximal', 'leftLittleIntermediate',
  'rightIndexProximal', 'rightIndexIntermediate', 'rightMiddleProximal', 'rightMiddleIntermediate',
  'rightRingProximal', 'rightRingIntermediate', 'rightLittleProximal', 'rightLittleIntermediate',
];

const LIFE_NEUTRAL_BONES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder', 'leftHand', 'rightHand',
  'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg',
];

const LIFE_AURA_COLORS = {
  1: [0xf472b6, 0xfbcfe8],
  2: [0x22d3ee, 0xfacc15],
  3: [0xef4444, 0xf97316],
  4: [0x7dd3fc, 0xffffff],
  5: [0xfacc15, 0xfef08a],
};
const LIFE_AURA_DEFAULT = [0xf472b6, 0xffffff];

// Build a sculpted 3D puffy heart mesh using two angled capsules!
function buildSculptedHeart(THREE, colorHex, emissiveHex, scale = 1.0) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity: 0.52,
    roughness: 0.25,
  });
  const lobeL = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.068, 8, 14), mat);
  lobeL.position.set(-0.026, 0.01, 0);
  lobeL.rotation.z = 0.58;
  const lobeR = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.068, 8, 14), mat);
  lobeR.position.set(0.026, 0.01, 0);
  lobeR.rotation.z = -0.58;
  g.add(lobeL, lobeR);
  g.scale.set(scale, scale, scale * 0.58);
  return g;
}

export function createLifeEngine({ THREE, scene, camera, rootPivot, setVrmBoneLerp, spawnBurstParticles, customClipPlayer = null }) {
  const audio = new LifeAudio();

  const BASE_CAM_Y = 1.20;
  const BASE_CAM_Z = 4.78;
  const BASE_LOOK_Y = 1.08;

  // Orthonormal Bed Basis scratch state
  const _bX = new THREE.Vector3(), _bY = new THREE.Vector3(), _bZ = new THREE.Vector3();
  const _bMat = new THREE.Matrix4(), _qBedTarget = new THREE.Quaternion(), _qIdent = new THREE.Quaternion();
  const _tmpPos = new THREE.Vector3(), _tmpPos2 = new THREE.Vector3();

  function buildBedBasisQuat(yx, yy, yz, zx, zy, zz) {
    _bY.set(yx, yy, yz).normalize();
    _bZ.set(zx, zy, zz).addScaledVector(_bY, -(_bY.x * zx + _bY.y * zy + _bY.z * zz)).normalize();
    _bX.crossVectors(_bY, _bZ).normalize();
    _bMat.makeBasis(_bX, _bY, _bZ);
    return _qBedTarget.setFromRotationMatrix(_bMat);
  }

  function curlFingers(vrm, curlRad, alpha) {
    if (!vrm?.humanoid) return;
    for (let i = 0; i < LIFE_FINGER_NAMES.length; i++) {
      const fn = LIFE_FINGER_NAMES[i];
      const s = i < 8 ? -1 : 1;
      setVrmBoneLerp(vrm, fn, 0, 0, s * curlRad, alpha);
    }
  }

  function resetBodyNeutral(vrm, alpha) {
    if (!vrm?.humanoid) return;
    const hips = vrm.humanoid.getNormalizedBoneNode('hips');
    const restH = vrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
    if (hips) hips.position.set(0, lerp(hips.position.y, restH, alpha), 0);
    for (let i = 0; i < LIFE_NEUTRAL_BONES.length; i++) {
      setVrmBoneLerp(vrm, LIFE_NEUTRAL_BONES[i], 0, 0, 0, alpha);
    }
    setVrmBoneLerp(vrm, 'leftFoot', 0.05, 0, 0, alpha);
    setVrmBoneLerp(vrm, 'rightFoot', 0.05, 0, 0, alpha);
  }

  // ── A. Compact Proportioned 3D Kawaii Bed (Fits Window Cleanly, Zero Size Jump!) ──
  const bedRoot = new THREE.Group();
  bedRoot.visible = false;
  scene.add(bedRoot);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0xf5d0c5, emissive: 0xfecdd3, emissiveIntensity: 0.14, roughness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.18, roughness: 0.4 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.30, roughness: 0.22, metalness: 0.78 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0xfff8fa, emissive: 0xffe4e6, emissiveIntensity: 0.20, roughness: 0.72 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf8fafc, emissiveIntensity: 0.24, roughness: 0.6 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, emissive: 0xf472b6, emissiveIntensity: 0.22, roughness: 0.58 });
  const rugMat = new THREE.MeshStandardMaterial({ color: 0xfce7f3, emissive: 0xfbcfe8, emissiveIntensity: 0.16, roughness: 0.9 });

  const cozyRug = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 0.94, 0.012, 32), rugMat);
  cozyRug.scale.set(1.18, 1, 0.72);
  cozyRug.position.set(-0.05, 0.008, 0.02);

  const bedFrameGroup = new THREE.Group();
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.13, 0.84), woodMat);
  bedBase.position.set(-0.05, 0.14, 0);
  bedFrameGroup.add(bedBase);
  for (const lx of [-0.85, 0.75]) {
    for (const lz of [-0.36, 0.36]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.14, 12), woodMat);
      leg.position.set(lx, 0.07, lz);
      bedFrameGroup.add(leg);
    }
  }

  const hbPanel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 24), woodMat);
  hbPanel.rotation.z = Math.PI / 2;
  hbPanel.scale.set(1.12, 1, 1);
  hbPanel.position.set(-0.92, 0.44, 0);
  const hbCushion = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.085, 22), trimMat);
  hbCushion.rotation.z = Math.PI / 2;
  hbCushion.position.set(-0.90, 0.44, 0);
  bedFrameGroup.add(hbPanel, hbCushion);
  for (const sgn of [-1, 1]) {
    const catEar = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.15, 12), woodMat);
    catEar.position.set(-0.92, 0.81, sgn * 0.23);
    catEar.rotation.x = -sgn * 0.24;
    bedFrameGroup.add(catEar);
  }

  const footboard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.86), woodMat);
  footboard.position.set(0.82, 0.22, 0);
  bedFrameGroup.add(footboard);

  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.15, 0.78), mattressMat);
  mattress.position.set(-0.05, 0.27, 0);

  const pillowGroup = new THREE.Group();
  const headPillowBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.38, 10, 16), trimMat);
  headPillowBack.rotation.x = Math.PI / 2;
  headPillowBack.scale.set(1.0, 1.0, 0.62);
  headPillowBack.position.set(-0.74, 0.40, -0.04);

  const headPillow = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.36, 10, 16), sheetMat);
  headPillow.rotation.x = Math.PI / 2;
  headPillow.scale.set(1.08, 1.0, 0.65);
  headPillow.position.set(-0.63, 0.39, 0.02);

  // Cute Sleeping Bunny Plushie
  const plushGroup = new THREE.Group();
  const plushBody = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), sheetMat);
  const plushHead = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), sheetMat);
  plushHead.position.set(0.025, 0.075, 0.02);
  for (const sgn of [-1, 1]) {
    const pEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.062, 6, 10), trimMat);
    pEar.position.set(0.025, 0.145, sgn * 0.025);
    pEar.rotation.z = -0.25;
    plushGroup.add(pEar);
  }
  plushGroup.add(plushBody, plushHead);
  plushGroup.position.set(-0.74, 0.42, -0.28);
  pillowGroup.add(headPillowBack, headPillow, plushGroup);

  // Quilted Blanket + White Cuff
  const blanketGroup = new THREE.Group();
  const blanketMain = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.42, 0.96, 24, 1, false, 0, Math.PI), blanketMat);
  blanketMain.rotation.z = Math.PI / 2;
  blanketMain.rotation.x = -Math.PI / 2;
  blanketMain.scale.set(1.0, 1.0, 0.56);
  blanketMain.position.set(0.24, 0.33, 0);
  const blanketCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.13, 24, 1, false, 0, Math.PI), sheetMat);
  blanketCuff.rotation.z = Math.PI / 2;
  blanketCuff.rotation.x = -Math.PI / 2;
  blanketCuff.scale.set(1.0, 1.0, 0.58);
  blanketCuff.position.set(-0.22, 0.335, 0);
  blanketGroup.add(blanketMain, blanketCuff);

  // Dakimakura Bolster Pillow
  const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.48, 10, 16), new THREE.MeshStandardMaterial({
    color: 0xfda4af, emissive: 0xfb7185, emissiveIntensity: 0.26, roughness: 0.48,
  }));
  bolster.rotation.z = Math.PI * 0.47;
  bolster.position.set(-0.08, 0.44, 0.17);
  bolster.visible = false;

  // Bedside Nightstand + Glowing Star Night-Lamp
  const nightStand = new THREE.Group();
  const nsTable = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.30, 16), woodMat);
  nsTable.position.set(-0.78, 0.15, -0.54);
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.022, 0.12, 10), goldMat);
  lampStem.position.set(-0.78, 0.36, -0.54);
  const lampStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  lampStar.position.set(-0.78, 0.45, -0.54);
  const warmSleepLight = new THREE.PointLight(0xffcf87, 1.35, 2.8);
  warmSleepLight.position.set(-0.56, 0.78, -0.30);
  nightStand.add(nsTable, lampStem, lampStar, warmSleepLight);

  const dreamStars = [];
  for (let i = 0; i < 6; i++) {
    const dm = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.024, 0),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfef08a : 0xfbcfe8, transparent: true, opacity: 0.85 })
    );
    bedRoot.add(dm);
    dreamStars.push({ m: dm, phase: (i / 6) * Math.PI * 2, r: 0.30 + (i % 2) * 0.15 });
  }

  const royalGroup = new THREE.Group();
  for (const sx of [-0.88, 0.79]) {
    for (const sz of [-0.38, 0.38]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.78, 10), goldMat);
      post.position.set(sx, 0.42, sz);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), goldMat);
      finial.position.set(sx, 0.84, sz);
      royalGroup.add(post, finial);
    }
  }
  royalGroup.visible = false;

  bedRoot.add(
    cozyRug, bedFrameGroup, mattress, pillowGroup, blanketGroup, bolster, nightStand, royalGroup
  );

  // ── B. 8 Sculpted 3D Props for the 12 Rewritten Affection Animations! ─────
  const affPropsGroup = new THREE.Group();
  scene.add(affPropsGroup);

  // 1. Headpat Hand (#01)
  const patHandGroup = new THREE.Group();
  const patPalm = new THREE.Mesh(
    new THREE.SphereGeometry(0.082, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xffe4e6, emissive: 0xfda4af, emissiveIntensity: 0.45, transparent: true, opacity: 0.9 })
  );
  patPalm.scale.set(1.15, 0.36, 1.25);
  patHandGroup.add(patPalm);
  patHandGroup.visible = false;
  affPropsGroup.add(patHandGroup);

  // 2. Flying Kiss Sculpted 3D Heart (#02)
  const kissHeart = buildSculptedHeart(THREE, 0xf43f5e, 0xfb7185, 1.25);
  kissHeart.visible = false;
  affPropsGroup.add(kissHeart);

  // 3. Idol Neon Chest Heart (#03)
  const neonHeart = buildSculptedHeart(THREE, 0xff4d94, 0xf472b6, 1.35);
  neonHeart.visible = false;
  affPropsGroup.add(neonHeart);

  // 4. Shy Glowing Blush Cheeks (#04)
  const blushGroup = new THREE.Group();
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xff6b9d, transparent: true, opacity: 0.65 });
  for (const sgn of [-1, 1]) {
    const bl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), blushMat);
    bl.scale.set(1.3, 0.65, 0.5);
    bl.position.set(sgn * 0.056, -0.015, 0.095);
    blushGroup.add(bl);
  }
  blushGroup.visible = false;
  affPropsGroup.add(blushGroup);

  // 5. Magical Pirouette Star Ring (#06)
  const twirlStarsGroup = new THREE.Group();
  const twirlStars = [];
  for (let i = 0; i < 8; i++) {
    const st = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.032, 0),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfef08a : 0xf472b6 })
    );
    twirlStarsGroup.add(st);
    twirlStars.push(st);
  }
  twirlStarsGroup.visible = false;
  affPropsGroup.add(twirlStarsGroup);

  // 6. Plump Pink Heart Floor Cushion (#07)
  const heartCushion = buildSculptedHeart(THREE, 0xf472b6, 0xec4899, 3.6);
  heartCushion.rotation.x = -Math.PI / 2;
  heartCushion.position.set(0, 0.07, 0);
  heartCushion.visible = false;
  affPropsGroup.add(heartCushion);

  // 7. Twin Fluffy Cheerleader Pom-Poms (#10)
  function buildPomPom() {
    const g = new THREE.Group();
    const cols = [0xf472b6, 0xfacc15, 0xffffff];
    for (let i = 0; i < 12; i++) {
      const puff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.044, 0),
        new THREE.MeshStandardMaterial({ color: cols[i % 3], emissive: cols[i % 3], emissiveIntensity: 0.32, roughness: 0.4 })
      );
      const a = (i / 12) * Math.PI * 2;
      puff.position.set(Math.cos(a) * 0.045, Math.sin(a * 2) * 0.035, Math.sin(a) * 0.045);
      g.add(puff);
    }
    return g;
  }
  const pomL = buildPomPom();
  const pomR = buildPomPom();
  pomL.visible = false;
  pomR.visible = false;
  affPropsGroup.add(pomL, pomR);

  // 8. Giant Overhead Glowing Heart (#11)
  const overheadHeart = buildSculptedHeart(THREE, 0xf43f5e, 0xfef08a, 1.95);
  overheadHeart.visible = false;
  affPropsGroup.add(overheadHeart);

  // 9. Sculpted Ribbon-Wrapped Rose Bouquet (#12)
  const bouquetGroup = new THREE.Group();
  const wrapCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.24, 14),
    new THREE.MeshStandardMaterial({ color: 0xffe4e6, emissive: 0xfbcfe8, emissiveIntensity: 0.2, roughness: 0.5 })
  );
  wrapCone.rotation.x = Math.PI;
  wrapCone.position.y = -0.06;
  const ribbonBow = new THREE.Mesh(
    new THREE.TorusGeometry(0.045, 0.014, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0xf43f5e, emissiveIntensity: 0.35 })
  );
  ribbonBow.position.set(0, -0.05, 0.06);
  bouquetGroup.add(wrapCone, ribbonBow);
  const roseCols = [0xe11d48, 0xf43f5e, 0xfb7185, 0xfda4af, 0xfef08a];
  for (let i = 0; i < 7; i++) {
    const rose = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.036, 1),
      new THREE.MeshStandardMaterial({ color: roseCols[i % roseCols.length], emissive: roseCols[i % roseCols.length], emissiveIntensity: 0.25, roughness: 0.35 })
    );
    const a = (i / 6) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.055;
    rose.position.set(Math.cos(a) * r, 0.075 + (i === 0 ? 0.015 : 0), Math.sin(a) * r);
    bouquetGroup.add(rose);
  }
  bouquetGroup.rotation.x = 0.48;
  bouquetGroup.visible = false;
  affPropsGroup.add(bouquetGroup);

  function hideAllAffProps() {
    patHandGroup.visible = false;
    kissHeart.visible = false;
    neonHeart.visible = false;
    blushGroup.visible = false;
    twirlStarsGroup.visible = false;
    heartCushion.visible = false;
    pomL.visible = false;
    pomR.visible = false;
    overheadHeart.visible = false;
    bouquetGroup.visible = false;
  }

  // ── C. 3D Character Transformation (Henshin Magic Circle + Spiral Gems) ───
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
    [0xf472b6, 0xfbcfe8, 'sakura'],
    [0xfacc15, 0xfef08a, 'sparkle'],
    [0x22d3ee, 0xbae6fd, 'lightning'],
    [0xf43f5e, 0xfda4af, 'flame'],
    [0x60a5fa, 0xe0f2fe, 'snowflake'],
    [0xa855f7, 0xe9d5ff, 'moon'],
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
  let henshinDur = 1.20;
  let henshinTheme = 0;
  let affBlend = 0;
  let affElapsed = 0;
  let lastAffIdx = -1;
  let bedBlend = 0;
  let sleepElapsed = 0;
  let wakeElapsed = 0;
  let lastSleepIdx = -99;
  let resolvedSleepIdx = 0;
  let sleepPoseBlend = 1.0;
  let bedSetupSparkled = false;
  let blanketSlide = 0.0;
  let bolsterScale = 0.0;
  const _wakeStartPos = new THREE.Vector3();
  const _wakeStartQuat = new THREE.Quaternion();
  let wakeCaptured = false;
  let wasAffActive = false;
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
    if (spawnBurstParticles) spawnBurstParticles(pal[2], 6);
  }

  function updateAurasAndGear(t, activeAura, activeGear, isBusyHidden, currentVrm, beatBoost = 0) {
    if (isBusyHidden || activeAura <= 0) {
      auraGroup.visible = false;
    } else {
      auraGroup.visible = true;
      auraGroup.position.set(rootPivot.position.x, 0, rootPivot.position.z);
      const auraCols = LIFE_AURA_COLORS[activeAura] || LIFE_AURA_DEFAULT;
      const pulseScale = 1.0 + beatBoost * 0.65;
      const radiusBoost = 1.0 + beatBoost * 0.24;

      for (let i = 0; i < auraOrbs.length; i++) {
        const o = auraOrbs[i];
        o.m.material.color.setHex(i % 2 === 0 ? auraCols[0] : auraCols[1]);
        const a = o.phase + t * ((activeAura === 2 ? 4.8 : 1.9) + beatBoost * 2.2);
        let y = 0.6;
        if (activeAura === 1 || activeAura === 4) {
          y = 1.55 - ((t * 0.55 + o.yPhase) % 1.50);
          o.m.scale.set(1.2 * pulseScale, 0.45 * pulseScale, 0.9 * pulseScale);
        } else if (activeAura === 3) {
          y = 0.08 + ((t * 0.95 + o.yPhase) % 1.45);
          o.m.scale.set(0.8 * pulseScale, 1.5 * pulseScale, 0.8 * pulseScale);
        } else {
          y = 0.35 + ((i / auraOrbs.length) * 1.1) + Math.sin(t * 3.5 + i) * 0.08;
          o.m.scale.setScalar((activeAura === 2 ? (0.6 + Math.random() * 0.8) : 1.0) * pulseScale);
        }
        o.m.position.set(Math.cos(a) * o.r * radiusBoost, y, Math.sin(a) * o.r * radiusBoost);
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
      try { currentVrm.humanoid.update(); } catch (_) {}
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
      isBedWaking = false,
      happiness = 85,
      activeAura = 0,
      activeGear = 0,
      royalBedEnabled = true,
      unlockedMask = 0,
      isFighting = false,
      isFalling = false,
      audioPeak = 0,
      musicMode = false,
      currentVrm,
    } = opts;

    // 1. Character-Switch Henshin Magic Circle
    if (henshinTimer > 0) {
      henshinTimer = Math.max(0, henshinTimer - dt);
      const u = 1.0 - (henshinTimer / henshinDur);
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

      if (!isFighting && nekoState !== 'sleep') {
        const popScale = u < 0.35 ? lerp(0.55, 1.05, u / 0.35) : lerp(1.05, 1.0, (u - 0.35) / 0.65);
        rootPivot.scale.setScalar(popScale);
      }
      if (henshinTimer <= 0) {
        henshinGroup.visible = false;
        if (!isFighting) rootPivot.scale.setScalar(1.0);
      }
    }

    const wantBed = !isFighting && !isFalling && nekoState === 'sleep';
    const wantAff = !isFighting && !isFalling && nekoState === 'affection';

    // 2. Persistent 3D Bed Sleep: Staged 3D Bed Assembly + Mood/Time-Aware Sleep + 3-Stage Wake-Up!
    const smooth01 = (x) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
    const easeOutBack = (x) => {
      const c = clamp(x, 0, 1);
      const c1 = 1.70158, c3 = c1 + 1;
      return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
    };

    if (wantBed) {
      if (lastSleepIdx === -99) {
        // Fresh bed session: pick mood & time-of-day aware pose if sleepIdx < 0!
        sleepElapsed = 0;
        sleepPoseBlend = 1.0;
        bedSetupSparkled = false;
        audio.playBedChime(false);
        if (sleepIdx < 0) {
          const hr = new Date().getHours();
          if (hr >= 6 && hr < 11) {
            resolvedSleepIdx = happiness >= 85 ? 5 : 7; // Happy morning dream kick or morning stretch
          } else if (hr >= 0 && hr < 6) {
            resolvedSleepIdx = happiness < 55 ? 4 : 0;  // Deep midnight tucked/side curl
          } else if (happiness >= 85) {
            resolvedSleepIdx = Math.random() < 0.5 ? 5 : 2; // Playful dream_kick or hug_bolster
          } else if (happiness < 55) {
            resolvedSleepIdx = Math.random() < 0.55 ? 4 : 3; // Comfort tucked_deep or toss_and_turn
          } else {
            const calmPool = [0, 1, 6];
            resolvedSleepIdx = calmPool[Math.floor(Math.random() * calmPool.length)];
          }
        } else {
          resolvedSleepIdx = ((sleepIdx % BED_SLEEP_ANIMATIONS.length) + BED_SLEEP_ANIMATIONS.length) % BED_SLEEP_ANIMATIONS.length;
        }
        lastSleepIdx = sleepIdx;
      } else if (lastSleepIdx !== sleepIdx && sleepIdx >= 0) {
        resolvedSleepIdx = ((sleepIdx % BED_SLEEP_ANIMATIONS.length) + BED_SLEEP_ANIMATIONS.length) % BED_SLEEP_ANIMATIONS.length;
        lastSleepIdx = sleepIdx;
        sleepPoseBlend = 0.0; // Smooth roll/shift into newly selected pose!
      }
      sleepElapsed += dt;
      sleepPoseBlend = Math.min(1.0, sleepPoseBlend + dt * 2.4);
      if (isBedWaking) {
        if (!wakeCaptured) {
          wakeCaptured = true;
          _wakeStartPos.copy(rootPivot.position);
          _wakeStartQuat.copy(rootPivot.quaternion);
          audio.playBedChime(true);
        }
        wakeElapsed += dt;
      } else {
        wakeElapsed = 0;
        wakeCaptured = false;
      }
    } else {
      sleepElapsed = 0;
      wakeElapsed = 0;
      lastSleepIdx = -99;
      wakeCaptured = false;
      bedSetupSparkled = false;
      sleepPoseBlend = 1.0;
    }

    bedBlend = lerp(bedBlend, wantBed ? 1.0 : 0.0, 1 - Math.exp(-6.5 * dt));
    if (bedBlend > 0.01) {
      bedRoot.visible = true;
      bedRoot.scale.setScalar(0.94);
      royalGroup.visible = ((unlockedMask & 128) !== 0) && royalBedEnabled;

      // ── Staged 3D Bed Assembly (0.0 -> 0.85s) & Reverse Pack-Away on Wake (1.0 -> 1.48s) ──
      const packFactor = isBedWaking ? (1.0 - smooth01((wakeElapsed - 0.98) / 0.48)) : 1.0;
      const rugK      = smooth01(sleepElapsed / 0.22) * packFactor;
      const frameK    = easeOutBack((sleepElapsed - 0.08) / 0.28) * packFactor;
      const mattressK = easeOutBack((sleepElapsed - 0.20) / 0.28) * packFactor;
      const pillowK   = easeOutBack((sleepElapsed - 0.32) / 0.28) * packFactor;
      const standK    = easeOutBack((sleepElapsed - 0.42) / 0.30) * packFactor;

      cozyRug.scale.set(1.16 * Math.max(0.001, rugK), 1.0, 0.76 * Math.max(0.001, rugK));

      bedFrameGroup.scale.setScalar(Math.max(0.001, frameK));
      bedFrameGroup.position.y = (1.0 - clamp(frameK, 0, 1.15)) * 0.18;

      const matSc = Math.max(0.001, mattressK);
      const matSquish = mattressK > 0.7 && mattressK < 1.08 ? (1.0 - Math.sin(clamp((mattressK - 0.7) / 0.38, 0, 1) * Math.PI) * 0.14) : 1.0;
      mattress.scale.set(matSc, matSc * matSquish, matSc);
      mattress.position.y = 0.27 + (1.0 - clamp(mattressK, 0, 1.12)) * 0.24;

      const pilSc = Math.max(0.001, pillowK);
      pillowGroup.scale.setScalar(pilSc);
      pillowGroup.position.y = (1.0 - clamp(pillowK, 0, 1.12)) * 0.22;

      const stSc = Math.max(0.001, standK);
      nightStand.scale.setScalar(stSc);
      nightStand.position.y = (1.0 - clamp(standK, 0, 1.12)) * -0.18;
      if (royalGroup.visible) {
        royalGroup.scale.set(1.0, Math.max(0.001, stSc), 1.0);
      }

      if (!bedSetupSparkled && sleepElapsed >= 0.48 && !isBedWaking) {
        bedSetupSparkled = true;
        if (spawnBurstParticles) spawnBurstParticles('sparkle', 5);
      }

      // ── Mood & Time-of-Day Bedside Atmosphere Lighting ──
      const hourNow = new Date().getHours();
      const isNight = (hourNow >= 22 || hourNow < 6);
      const isMorning = (hourNow >= 6 && hourNow < 11);
      if (happiness >= 85) {
        warmSleepLight.color.setHex(0xffb6d9);
        lampStar.material.color.setHex(0xfde047);
      } else if (happiness < 55 || isNight) {
        warmSleepLight.color.setHex(0x93c5fd);
        lampStar.material.color.setHex(0xbae6fd);
      } else if (isMorning) {
        warmSleepLight.color.setHex(0xfde68a);
        lampStar.material.color.setHex(0xfef08a);
      } else {
        warmSleepLight.color.setHex(0xffcf87);
        lampStar.material.color.setHex(0xfef08a);
      }

      if (camera && !isFighting) {
        const viewAlpha = isBedWaking
          ? (1.0 - smooth01(wakeElapsed / 1.42)) * bedBlend
          : smooth01(bedBlend);
        camera.position.set(
          -0.04 * viewAlpha,
          lerp(BASE_CAM_Y, 1.62, viewAlpha),
          lerp(BASE_CAM_Z, 5.28, viewAlpha)
        );
        camera.lookAt(-0.04 * viewAlpha, lerp(BASE_LOOK_Y, 0.78, viewAlpha), 0);
      }

      lampStar.rotation.y = t * 1.15;
      lampStar.position.y = 0.45 + Math.sin(t * 2.0) * 0.012;
      warmSleepLight.intensity = (1.32 + Math.sin(t * 1.9) * 0.18) * packFactor;
      plushGroup.rotation.z = Math.sin(t * 1.4) * 0.045;
      for (let i = 0; i < dreamStars.length; i++) {
        const ds = dreamStars[i];
        const a = ds.phase + t * 0.68;
        const hPhase = (t * 0.19 + i * 0.18) % 1.0;
        ds.m.position.set(
          -0.16 + Math.cos(a) * ds.r,
          0.72 + hPhase * 0.52,
          Math.sin(a) * (ds.r * 0.65)
        );
        ds.m.material.opacity = Math.sin(hPhase * Math.PI) * 0.82 * packFactor;
        ds.m.rotation.set(t * 1.8, a, 0);
      }

      const rawSleepAnim = BED_SLEEP_ANIMATIONS[resolvedSleepIdx] || BED_SLEEP_ANIMATIONS[0];
      const sleepPresetId = SLEEP_PRESET_IDS.includes(rawSleepAnim?.id)
        ? rawSleepAnim.id
        : (SLEEP_PRESET_IDS[((rawSleepAnim?.posePreset ?? resolvedSleepIdx) % SLEEP_PRESET_IDS.length + SLEEP_PRESET_IDS.length) % SLEEP_PRESET_IDS.length] || 'side_curl');
      const sAnim = { ...rawSleepAnim, id: sleepPresetId };
      const isSittingPose = sAnim.id === 'sit_nod_off' || sAnim.id === 'morning_stretch';
      const isProneKick = sAnim.id === 'dream_kick';
      // Character climbs in right after bed frame & mattress land (~0.32 -> 0.96s)!
      const settleK = smooth01((sleepElapsed - 0.30) / 0.62);

      const wantBolster = !isBedWaking && sAnim.id === 'hug_bolster' && settleK > 0.25;
      bolsterScale = lerp(bolsterScale, wantBolster ? 1.0 : 0.0, 1 - Math.exp(-7.5 * dt));
      bolster.visible = bolsterScale > 0.02;
      if (bolster.visible) {
        const hugPulse = Math.sin(t * 1.8) * 0.03;
        bolster.scale.set(bolsterScale * (1.0 - hugPulse), bolsterScale * (1.0 + hugPulse), bolsterScale);
      }

      const wantBlanket = !isSittingPose && !isProneKick && (!isBedWaking || wakeElapsed < 0.42) && settleK > 0.30;
      blanketSlide = lerp(blanketSlide, wantBlanket ? 1.0 : 0.0, 1 - Math.exp(-(isBedWaking ? 8.5 : 5.2) * dt));
      blanketGroup.visible = blanketSlide > 0.02;

      const breathFreq = happiness < 55 ? 1.45 : (happiness >= 85 ? 2.05 : 1.75);
      const breathe = Math.sin(t * breathFreq);
      const breatheDeep = Math.sin(t * breathFreq - 0.5);
      headPillow.scale.set(1.05 + breathe * 0.02, 1.0, 0.65 - breathe * 0.025);

      const peekCycle = sAnim.id === 'tucked_deep' ? smooth01((Math.sin(t * 1.15) - 0.15) / 0.55) : 0;
      const baseBlanketX = sAnim.id === 'tucked_deep' ? lerp(-0.15, -0.04, peekCycle) : 0.0;
      blanketGroup.position.x = lerp(0.58, baseBlanketX, blanketSlide);
      blanketGroup.position.y = lerp(-0.04, 0.0, blanketSlide) + breathe * 0.008;
      blanketGroup.scale.set(lerp(0.55, 1.0, blanketSlide), 1.0 + breathe * 0.032, 1.0);

      zzzTimer -= dt;
      if (zzzTimer <= 0 && spawnBurstParticles && !isBedWaking && sleepElapsed > 0.9) {
        zzzTimer = happiness >= 85 ? 1.65 : 2.1;
        const sym = sAnim.id === 'morning_stretch' ? 'sun'
                  : (happiness >= 85 && Math.random() < 0.45 ? 'heart_spark'
                  : (isNight ? 'moon' : 'zzz'));
        spawnBurstParticles(sym, 1);
      }

      if (currentVrm?.humanoid) {
        const hips = currentVrm.humanoid.getNormalizedBoneNode('hips');
        const restH = currentVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
        const poseK = 1 - Math.exp(-8.5 * dt);
        const softBlend = clamp(bedBlend * (0.25 + 0.75 * smooth01(sleepPoseBlend)), 0.08, 1.0);
        const boneAlpha = Math.min(1.0, Math.max(poseK, 0.14) * softBlend);
        resetBodyNeutral(currentVrm, boneAlpha * 0.42);
        curlFingers(currentVrm, 0.52, boneAlpha);

        if (isBedWaking) {
          // ── Cinematic 3-Stage Wake-Up FROM exact last bed position: Sit Up -> Stretch & Yawn -> Step Down! ──
          const sitUpK = smooth01(wakeElapsed / 0.52);
          const stretchK = Math.sin(smooth01((wakeElapsed - 0.42) / 0.60) * Math.PI);
          const standMoveK = smooth01((wakeElapsed - 0.96) / 0.50);

          const edgeX = 0.0, edgeY = 0.04, edgeZ = 0.30;
          rootPivot.position.set(
            lerp(lerp(_wakeStartPos.x, edgeX, sitUpK), 0.0, standMoveK),
            lerp(lerp(_wakeStartPos.y, edgeY, sitUpK), 0.0, standMoveK),
            lerp(lerp(_wakeStartPos.z, edgeZ, sitUpK), 0.0, standMoveK)
          );
          rootPivot.quaternion.copy(_wakeStartQuat).slerp(_qIdent, smooth01(wakeElapsed / 0.58));

          if (hips) hips.position.set(0, lerp(lerp(restH * 0.85, restH * 0.48, sitUpK), restH, standMoveK), 0);

          setVrmBoneLerp(currentVrm, 'leftUpperLeg',  lerp(-1.32, 0, standMoveK), 0,  0.08 * (1 - standMoveK), 0.35);
          setVrmBoneLerp(currentVrm, 'rightUpperLeg', lerp(-1.32, 0, standMoveK), 0, -0.08 * (1 - standMoveK), 0.35);
          setVrmBoneLerp(currentVrm, 'leftLowerLeg',  lerp(1.36, 0, standMoveK), 0, 0, 0.35);
          setVrmBoneLerp(currentVrm, 'rightLowerLeg', lerp(1.36, 0, standMoveK), 0, 0, 0.35);
          setVrmBoneLerp(currentVrm, 'spine', -0.20 * stretchK, 0, Math.sin(wakeElapsed * 3.5) * 0.04 * stretchK, 0.35);
          setVrmBoneLerp(currentVrm, 'chest', -0.12 * stretchK, 0, 0, 0.35);
          setVrmBoneLerp(currentVrm, 'head',  -0.14 * stretchK, Math.sin(wakeElapsed * 2.2) * 0.08, 0.06 * stretchK, 0.35);

          solveArmIK(currentVrm, true,  lerp(-0.04, 0.14, stretchK), lerp(-0.20, 0.34, stretchK), lerp(0.14, 0.06, stretchK),  0.42, -0.55, 0.2, 0.35);
          solveArmIK(currentVrm, false, lerp( 0.04,-0.14, stretchK), lerp(-0.20, 0.34, stretchK), lerp(0.14, 0.06, stretchK), -0.42, -0.55, 0.2, 0.35);

          if (currentVrm.expressionManager) {
            try {
              currentVrm.expressionManager.setValue('blink', stretchK > 0.35 ? 0.90 : 0.0);
              currentVrm.expressionManager.setValue('aa', stretchK * 0.62);
              currentVrm.expressionManager.setValue('oh', stretchK * 0.25);
              currentVrm.expressionManager.setValue('happy', standMoveK > 0.2 ? 0.95 : 0.45);
              currentVrm.expressionManager.setValue('surprised', 0);
            } catch (_) {}
          }
        } else if (isSittingPose || settleK < 0.03) {
          // ── #07 Bedside Nod-Off & Startle Eye-Rub  |  #08 Cozy Morning Stretch & Yawn ──
          rootPivot.position.lerp(_tmpPos.set(0, 0.04 * bedBlend, 0.30 * bedBlend), poseK);
          rootPivot.quaternion.slerp(_qIdent, poseK);
          if (hips) hips.position.set(0, lerp(hips.position.y, lerp(restH, restH * 0.47, bedBlend), poseK), 0);
          const legSwing = Math.sin(t * 2.1) * 0.11;
          setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -1.36, 0,  0.09, boneAlpha);
          setVrmBoneLerp(currentVrm, 'rightUpperLeg', -1.36, 0, -0.09, boneAlpha);
          setVrmBoneLerp(currentVrm, 'leftLowerLeg',   1.38 + legSwing, 0, 0, boneAlpha);
          setVrmBoneLerp(currentVrm, 'rightLowerLeg',  1.38 - legSwing, 0, 0, boneAlpha);

          if (sAnim.id === 'sit_nod_off') {
            const cyc = (t * 0.26) % 1.0;
            const nod = cyc < 0.58
              ? Math.pow(cyc / 0.58, 1.8)
              : (cyc < 0.67 ? (1.0 - smooth01((cyc - 0.58) / 0.09)) : 0.05);
            const rubbing = cyc >= 0.70 && cyc < 0.94;
            setVrmBoneLerp(currentVrm, 'spine', 0.06 + nod * 0.28, 0, Math.sin(t * 1.1) * 0.055, boneAlpha);
            setVrmBoneLerp(currentVrm, 'chest', nod * 0.14 + breathe * 0.02, 0, 0, boneAlpha);
            setVrmBoneLerp(currentVrm, 'head',  0.06 + nod * 0.54, rubbing ? 0.08 : 0, nod * 0.15, boneAlpha);
            if (rubbing) {
              const rub = Math.sin(t * 10.5) * 0.024;
              solveArmIK(currentVrm, false, 0.065 + rub * 0.5, 0.135 + rub, 0.15, -0.38, -1, 0.2, boneAlpha);
            } else {
              solveArmIK(currentVrm, false, 0.05, -0.22, 0.16, -0.40, -1, 0.15, boneAlpha);
            }
            solveArmIK(currentVrm, true, -0.05, -0.22, 0.16, 0.40, -1, 0.15, boneAlpha);
            if (currentVrm.expressionManager) {
              try {
                const snapWake = cyc >= 0.58 && cyc < 0.70;
                currentVrm.expressionManager.setValue('blink', snapWake ? 0.0 : clamp(0.42 + nod * 0.58, 0, 1));
                currentVrm.expressionManager.setValue('surprised', snapWake ? 0.82 : 0.0);
                currentVrm.expressionManager.setValue('oh', snapWake ? 0.45 : 0.0);
                currentVrm.expressionManager.setValue('aa', 0);
              } catch (_) {}
            }
          } else {
            const rawWave = (Math.sin(t * 1.25 - Math.PI * 0.5) + 1) * 0.5;
            const cyc = smooth01(rawWave);
            const tiltZ = Math.sin(t * 0.625) * 0.13 * cyc;
            setVrmBoneLerp(currentVrm, 'spine', lerp(0.05, -0.20, cyc), 0, tiltZ, boneAlpha);
            setVrmBoneLerp(currentVrm, 'chest', lerp(0.02, -0.14, cyc) + breathe * 0.025, 0, tiltZ * 0.6, boneAlpha);
            setVrmBoneLerp(currentVrm, 'head',  lerp(0.05, -0.16, cyc), Math.sin(t * 1.1) * 0.10, tiltZ, boneAlpha);
            solveArmIK(currentVrm, true,  lerp(-0.04, 0.13, cyc), lerp(-0.18, 0.32, cyc), lerp(0.18, 0.06, cyc),  0.42, -0.5, 0.25, boneAlpha);
            solveArmIK(currentVrm, false, lerp( 0.04,-0.13, cyc), lerp(-0.18, 0.32, cyc), lerp(0.18, 0.06, cyc), -0.42, -0.5, 0.25, boneAlpha);
            if (currentVrm.expressionManager) {
              try {
                currentVrm.expressionManager.setValue('blink', cyc > 0.42 ? 0.94 : 0.10);
                currentVrm.expressionManager.setValue('aa', cyc > 0.48 ? (cyc - 0.48) * 1.25 : 0.0);
                currentVrm.expressionManager.setValue('oh', cyc > 0.55 ? 0.22 : 0.0);
                currentVrm.expressionManager.setValue('happy', cyc <= 0.48 ? 0.92 : 0.28);
                currentVrm.expressionManager.setValue('surprised', 0);
              } catch (_) {}
            }
          }
        } else if (isProneKick) {
          // ── #06 Stomach-Lie Propped on Elbows, Cheek-Cupping & Playful Alternating Foot Kick! ──
          if (hips) hips.position.set(0, lerp(hips.position.y, lerp(restH * 0.52, restH, settleK), poseK), 0);
          const qProne = buildBedBasisQuat(-0.96, 0.24, 0.04, -0.22, -0.87, 0.41);
          _tmpPos.set(lerp(0, 0.72, settleK), lerp(0.05, 0.38, settleK), lerp(0.28, 0.03, settleK));
          rootPivot.position.lerp(_tmpPos, poseK);
          rootPivot.quaternion.slerp(qProne, poseK);

          const kickRate = happiness >= 85 ? 4.8 : 3.9;
          const kickL = Math.sin(t * kickRate) * 0.42 + Math.sin(t * kickRate * 2) * 0.08;
          const kickR = Math.sin(t * kickRate + Math.PI) * 0.42 + Math.sin(t * kickRate * 2 + Math.PI) * 0.08;
          setVrmBoneLerp(currentVrm, 'spine', -0.24 + breathe * 0.025, 0, Math.sin(t * 2.2) * 0.04, boneAlpha);
          setVrmBoneLerp(currentVrm, 'chest', -0.20, 0, 0, boneAlpha);
          setVrmBoneLerp(currentVrm, 'head',  -0.50, Math.sin(t * 1.6) * 0.16, Math.sin(t * 2.2) * 0.11, boneAlpha);
          solveArmIK(currentVrm, true,  -0.06, 0.085, 0.19,  0.42, -1, 0.25, boneAlpha);
          solveArmIK(currentVrm, false,  0.06, 0.085, 0.19, -0.42, -1, 0.25, boneAlpha);
          setVrmBoneLerp(currentVrm, 'leftUpperLeg',   0.10, 0,  0.10, boneAlpha);
          setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.10, 0, -0.10, boneAlpha);
          setVrmBoneLerp(currentVrm, 'leftLowerLeg',   1.18 + kickL, 0, 0, boneAlpha);
          setVrmBoneLerp(currentVrm, 'rightLowerLeg',  1.18 + kickR, 0, 0, boneAlpha);
          setVrmBoneLerp(currentVrm, 'leftFoot',  0.22 + kickL * 0.25, 0, 0, boneAlpha);
          setVrmBoneLerp(currentVrm, 'rightFoot', 0.22 + kickR * 0.25, 0, 0, boneAlpha);
          if (currentVrm.expressionManager) {
            try {
              currentVrm.expressionManager.setValue('happy', happiness >= 80 ? 0.96 : 0.72);
              currentVrm.expressionManager.setValue('blink', Math.sin(t * 0.9) > 0.75 ? 0.9 : 0.18);
              currentVrm.expressionManager.setValue('oh', Math.max(0, Math.sin(t * 3.2)) * 0.28);
              currentVrm.expressionManager.setValue('aa', 0);
              currentVrm.expressionManager.setValue('surprised', 0);
            } catch (_) {}
          }
        } else {
          // ── #01..#05 Horizontal Mattress Sleep (Cushioned Alignment + Mood-Adaptive Breathing & Rolling!) ──
          if (hips) hips.position.set(0, lerp(hips.position.y, lerp(restH * 0.52, restH, settleK), poseK), 0);

          let rollBlend = 0;
          if (sAnim.id === 'side_curl' || sAnim.id === 'hug_bolster') {
            rollBlend = 1.0;
          } else if (sAnim.id === 'toss_and_turn') {
            const s = Math.sin(t * 0.68);
            rollBlend = clamp(s * 1.45, -1, 1);
          } else {
            rollBlend = 0.0;
          }

          const absRoll = Math.abs(rollBlend);
          const fz = lerp(0.40, 0.94, absRoll) * (rollBlend < -0.25 ? 0.45 : 1.0);
          const fy = lerp(0.91, 0.34, absRoll);
          const qLie = buildBedBasisQuat(-0.99, 0.13, 0.02 * rollBlend, 0.09, fy, fz);
          _tmpPos.set(lerp(0, 0.74, settleK), lerp(0.05, 0.40, settleK) + breathe * 0.006, lerp(0.28, 0.025 * rollBlend, settleK));
          rootPivot.position.lerp(_tmpPos, poseK);
          rootPivot.quaternion.slerp(qLie, poseK);

          const kneeCurl = absRoll;
          const nestle = Math.sin(t * 1.25) * 0.04;
          setVrmBoneLerp(currentVrm, 'spine', lerp(0.03, 0.22, kneeCurl) + breathe * 0.024, rollBlend * 0.09, 0, boneAlpha);
          setVrmBoneLerp(currentVrm, 'chest', breathe * 0.038 + breatheDeep * 0.014, 0, 0, boneAlpha);
          setVrmBoneLerp(currentVrm, 'neck',  0.04 + breathe * 0.015, lerp(0.08, 0.02, kneeCurl), 0, boneAlpha);
          setVrmBoneLerp(currentVrm, 'head',  0.08 + nestle, lerp(0.16, 0.04, kneeCurl) + (sAnim.id === 'tucked_deep' ? Math.sin(t * 2.1) * 0.14 * peekCycle : 0), nestle * 0.85, boneAlpha);

          if (sAnim.id === 'hug_bolster') {
            const hugSqueeze = Math.sin(t * 1.8) * 0.015;
            setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -1.04 + breathe * 0.035, 0.12,  0.16, boneAlpha);
            setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.56, 0, -0.06, boneAlpha);
            setVrmBoneLerp(currentVrm, 'leftLowerLeg',   1.30, 0, 0, boneAlpha);
            setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.84, 0, 0, boneAlpha);
            solveArmIK(currentVrm, true,  -0.075 - hugSqueeze, -0.02, 0.24,  0.38, -1, 0.22, boneAlpha);
            solveArmIK(currentVrm, false,  0.075 + hugSqueeze, -0.05, 0.24, -0.38, -1, 0.22, boneAlpha);
          } else if (sAnim.id === 'back_peaceful') {
            setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.08, 0,  0.07, boneAlpha);
            setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.14, 0, -0.07, boneAlpha);
            setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.16, 0, 0, boneAlpha);
            setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.26, 0, 0, boneAlpha);
            solveArmIK(currentVrm, true,  -0.14, 0.05 + breathe * 0.01, 0.16,  0.42, -1, 0.18, boneAlpha);
            solveArmIK(currentVrm, false, -0.02, -0.12 + breathe * 0.015, 0.20, -0.40, -1, 0.22, boneAlpha);
          } else {
            const footTwitch = Math.sin(t * 1.1) * 0.05;
            setVrmBoneLerp(currentVrm, 'leftUpperLeg',  lerp(-0.10, -0.82, kneeCurl), 0,  0.07, boneAlpha);
            setVrmBoneLerp(currentVrm, 'rightUpperLeg', lerp(-0.10, -0.94, kneeCurl), 0, -0.07, boneAlpha);
            setVrmBoneLerp(currentVrm, 'leftLowerLeg',  lerp( 0.18,  1.16, kneeCurl) + footTwitch, 0, 0, boneAlpha);
            setVrmBoneLerp(currentVrm, 'rightLowerLeg', lerp( 0.18,  1.28, kneeCurl) - footTwitch, 0, 0, boneAlpha);

            if (sAnim.id === 'side_curl') {
              solveArmIK(currentVrm, true,  -0.06, 0.10 + nestle * 0.4, 0.16,  0.38, -1, 0.22, boneAlpha);
              solveArmIK(currentVrm, false,  0.05, 0.08 + nestle * 0.4, 0.18, -0.38, -1, 0.22, boneAlpha);
            } else if (sAnim.id === 'tucked_deep') {
              const tug = Math.sin(t * 2.0) * 0.014 - peekCycle * 0.03;
              solveArmIK(currentVrm, true,  -0.06, 0.05 + tug, 0.19,  0.38, -1, 0.2, boneAlpha);
              solveArmIK(currentVrm, false,  0.06, 0.05 + tug, 0.19, -0.38, -1, 0.2, boneAlpha);
            } else {
              const shift = rollBlend * 0.065;
              solveArmIK(currentVrm, true,  -0.07 + shift, -0.08, 0.19,  0.40, -1, 0.18, boneAlpha);
              solveArmIK(currentVrm, false,  0.07 + shift, -0.08, 0.19, -0.40, -1, 0.18, boneAlpha);
            }
          }

          if (currentVrm.expressionManager) {
            try {
              const isPeeking = sAnim.id === 'tucked_deep' && peekCycle > 0.35;
              const happyAmt = happiness >= 85 ? 0.68 : (happiness < 55 ? 0.18 : 0.42);
              currentVrm.expressionManager.setValue('blink', isPeeking ? (Math.sin(t * 3.8) > 0.9 ? 0.9 : 0.05) : 0.96);
              currentVrm.expressionManager.setValue('relaxed', 0.90);
              currentVrm.expressionManager.setValue('happy', isPeeking ? Math.max(0.55, happyAmt) : happyAmt);
              currentVrm.expressionManager.setValue('surprised', 0);
              currentVrm.expressionManager.setValue('aa', 0);
              currentVrm.expressionManager.setValue('oh', sAnim.id === 'toss_and_turn' ? Math.max(0, Math.sin(t * 2.2)) * 0.26 : 0);
            } catch (_) {}
          }
        }
      }
    } else if (bedRoot.visible) {
      bedRoot.visible = false;
      blanketGroup.visible = false;
      bolster.visible = false;
      if (!isFighting) {
        rootPivot.position.set(0, 0, 0);
        rootPivot.quaternion.identity();
        if (currentVrm?.expressionManager) {
          try {
            currentVrm.expressionManager.setValue('aa', 0);
            currentVrm.expressionManager.setValue('oh', 0);
            currentVrm.expressionManager.setValue('relaxed', 0);
            currentVrm.expressionManager.setValue('surprised', 0);
          } catch (_) {}
        }
        if (camera) {
          camera.position.set(0, BASE_CAM_Y, BASE_CAM_Z);
          camera.lookAt(0, BASE_LOOK_Y, 0);
        }
      }
    }

    // 3. Complete Rewrite of All 12 Full-Body 3D Affection Animations!
    if (wantAff) {
      if (!wasAffActive || affectionIdx !== lastAffIdx) {
        affElapsed = 0;
        lastAffIdx = affectionIdx;
      }
      affElapsed += dt;
      wasAffActive = true;
    } else if (wasAffActive && affBlend < 0.03) {
      wasAffActive = false;
      hideAllAffProps();
      if (currentVrm?.expressionManager) {
        try {
          currentVrm.expressionManager.setValue('blinkLeft', 0);
          currentVrm.expressionManager.setValue('blinkRight', 0);
          currentVrm.expressionManager.setValue('oh', 0);
          currentVrm.expressionManager.setValue('aa', 0);
        } catch (_) {}
      }
      if (!isFighting && !wantBed) {
        rootPivot.position.set(0, 0, 0);
        rootPivot.quaternion.identity();
      }
    }

    affBlend = lerp(affBlend, wantAff ? 1.0 : 0.0, Math.min(1, dt * 8.5));
    if (affBlend > 0.02 && currentVrm?.humanoid) {
      const safeAffIdx = ((affectionIdx % AFFECTION_ANIMATIONS.length) + AFFECTION_ANIMATIONS.length) % AFFECTION_ANIMATIONS.length;
      const rawAffAnim = AFFECTION_ANIMATIONS[safeAffIdx] || AFFECTION_ANIMATIONS[0];
      const affPresetId = AFFECTION_PRESET_IDS.includes(rawAffAnim?.id)
        ? rawAffAnim.id
        : (AFFECTION_PRESET_IDS[((rawAffAnim?.motionPreset ?? safeAffIdx) % AFFECTION_PRESET_IDS.length + AFFECTION_PRESET_IDS.length) % AFFECTION_PRESET_IDS.length] || 'headpat_melt');
      const aAnim = { ...rawAffAnim, id: affPresetId };
      const hips = currentVrm.humanoid.getNormalizedBoneNode('hips');
      const restH = currentVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
      const tau = affElapsed;

      hideAllAffProps();
      resetBodyNeutral(currentVrm, affBlend);
      curlFingers(currentVrm, 0.48, affBlend);
      rootPivot.position.set(0, 0, 0);
      rootPivot.rotation.set(0, 0, 0);

      heartTimer -= dt;
      if (heartTimer <= 0 && spawnBurstParticles) {
        heartTimer = 0.85;
        spawnBurstParticles('heart', 2);
      }

      // Support external Mixamo/Unity/VRMA clipUrl when defined in life_animations.json!
      const playingAffClip = !!(customClipPlayer && aAnim.clipUrl && customClipPlayer.update(dt, aAnim.clipUrl, currentVrm, true));
      if (playingAffClip) {
        // External motion clip drives body bones; keep expressions & hearts active!
      } else if (aAnim.id === 'headpat_melt') {
        // #01 Headpat Melt: Knees softly bent, hands clasped behind back, leaning head into 3D patting hand!
        patHandGroup.visible = true;
        const pat = Math.sin(tau * 8.2) * 0.026;
        const sway = Math.sin(tau * 3.6) * 0.12;
        if (hips) hips.position.set(sway * 0.04, lerp(restH, restH * 0.91 - Math.max(0, pat) * 0.4, affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.22, 0,  0.07, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.22, 0, -0.07, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.42, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.42, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.09, 0, sway * 0.55, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.14 - pat * 1.8, sway * 0.4, sway * 1.1, affBlend);
        // Hands clasped cutely behind lower back!
        solveArmIK(currentVrm, true,  -0.08, -0.26, -0.14,  0.35, -1, -0.3, affBlend);
        solveArmIK(currentVrm, false,  0.08, -0.26, -0.14, -0.35, -1, -0.3, affBlend);

        try { currentVrm.humanoid.update(); } catch (_) {}
        currentVrm.scene.updateMatrixWorld(true);
        const hn = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
        if (hn) {
          hn.getWorldPosition(_headPos);
          patHandGroup.position.set(_headPos.x + Math.sin(tau * 4.1) * 0.035, _headPos.y + 0.18 + pat, _headPos.z + 0.04);
        }
      } else if (aAnim.id === 'flying_kiss') {
        // #02 Flying Kiss: Steps forward, leans chest forward, touches lips -> flings arm wide sending 3D Heart!
        kissHeart.visible = true;
        const cyc = (tau * 0.72) % 1.0;
        const blow = clamp((cyc - 0.30) / 0.45, 0, 1);
        rootPivot.position.z = lerp(0, 0.28, affBlend);
        rootPivot.rotation.y = -0.18 * affBlend;
        if (hips) hips.position.set(0, lerp(restH, restH * 0.94, affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.24, 0,  0.08, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.22, 0, -0.08, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.36, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.48, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.22, 0.10 * blow, 0.08, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.04, 0.14, 0.12, affBlend);
        // Right hand touches lips (cyc < 0.3) then sweeps outward/forward!
        solveArmIK(currentVrm, false, lerp(0.08, -0.16, blow), lerp(0.09, 0.12, blow), lerp(0.18, 0.34, blow), -0.40, -1, 0.2, affBlend);
        solveArmIK(currentVrm, true,   0.10, -0.18, -0.06, 0.45, -1, 0.1, affBlend);

        try { currentVrm.humanoid.update(); } catch (_) {}
        currentVrm.scene.updateMatrixWorld(true);
        const hn = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
        if (hn) {
          hn.getWorldPosition(_headPos);
          kissHeart.visible = cyc > 0.24;
          const u = clamp((cyc - 0.24) / 0.76, 0, 1);
          kissHeart.position.set(_headPos.x + Math.sin(u * 6.2) * 0.09, _headPos.y - 0.03 + Math.sin(u * Math.PI) * 0.14, _headPos.z + 0.16 + u * 1.15);
          kissHeart.rotation.y = tau * 5.5;
          kissHeart.scale.set(1.3 * (1 - u * 0.3), 1.3 * (1 - u * 0.3), 0.75);
        }
      } else if (aAnim.id === 'idol_neon_heart') {
        // #03 Idol Jump & Neon Heart: Cheerful idol hop with one heel kicked up behind + 3D Neon Heart at chest!
        neonHeart.visible = true;
        const hop = Math.abs(Math.sin(tau * 5.2));
        const side = Math.sin(tau * 2.6);
        if (hips) hips.position.set(side * 0.05, lerp(restH, restH + hop * 0.065, affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.14, 0,  0.08, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.18, 0, -0.10, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.26, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.55 + hop * 0.85, 0, 0, affBlend); // Cute idol heel kick!
        setVrmBoneLerp(currentVrm, 'spine', -0.06, side * 0.14, side * 0.10, affBlend);
        setVrmBoneLerp(currentVrm, 'head',   0.04, -side * 0.10, side * 0.16, affBlend);
        solveArmIK(currentVrm, true,  -0.08, -0.02, 0.25,  0.42, -1, 0.22, affBlend);
        solveArmIK(currentVrm, false,  0.08, -0.02, 0.25, -0.42, -1, 0.22, affBlend);

        try { currentVrm.humanoid.update(); } catch (_) {}
        currentVrm.scene.updateMatrixWorld(true);
        const ch = currentVrm.humanoid.getRawBoneNode('chest') || currentVrm.humanoid.getNormalizedBoneNode('chest');
        if (ch) {
          ch.getWorldPosition(_tmpPos);
          const pulse = 1.25 + Math.sin(tau * 9.0) * 0.18;
          neonHeart.position.set(_tmpPos.x, _tmpPos.y + 0.04, _tmpPos.z + 0.26);
          neonHeart.scale.set(pulse, pulse, pulse * 0.55);
          neonHeart.rotation.z = side * 0.15;
        }
      } else if (aAnim.id === 'shy_blush_twist') {
        // #04 Shy Pigeon-Toed Twist & Blush: Knees turned inward, twisting torso left/right, tapping fingers + 3D blush!
        blushGroup.visible = true;
        const twist = Math.sin(tau * 2.8) * 0.26;
        const fid = Math.sin(tau * 10.5) * 0.022;
        rootPivot.rotation.y = twist * 0.65 * affBlend;
        if (hips) hips.position.set(0, lerp(restH, restH * 0.93, affBlend), 0);
        // Pigeon-toed bashful leg stance!
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.16, -0.28, -0.05, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.16,  0.28,  0.05, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.32, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.32, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.12, twist * 0.5, 0.05, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.24, -twist * 0.55, 0.12, affBlend);
        curlFingers(currentVrm, 0.22, affBlend);
        solveArmIK(currentVrm, true,  -0.09 + fid, -0.12, 0.22,  0.36, -1, 0.2, affBlend);
        solveArmIK(currentVrm, false,  0.09 - fid, -0.12, 0.22, -0.36, -1, 0.2, affBlend);

        try { currentVrm.humanoid.update(); } catch (_) {}
        currentVrm.scene.updateMatrixWorld(true);
        const hn = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
        if (hn) {
          hn.getWorldPosition(_headPos);
          hn.getWorldQuaternion(_headQuat);
          blushGroup.position.copy(_headPos);
          blushGroup.quaternion.copy(_headQuat);
        }
      } else if (aAnim.id === 'closeup_warm_hug') {
        // #05 Close-Up Warm Hug: Walks right up toward the screen, spreads arms wide, then wraps in a warm hug!
        const stepIn = clamp(tau / 0.55, 0, 1);
        const embrace = clamp((Math.sin(tau * 2.4 - 0.8) + 1) * 0.5, 0, 1);
        const walkBob = stepIn < 1 ? Math.abs(Math.sin(tau * 12)) * 0.04 : Math.sin(tau * 3.2) * 0.015;
        rootPivot.position.z = lerp(0, 0.62, stepIn * affBlend);
        if (hips) hips.position.set(0, lerp(restH, restH * 0.96 + walkBob, affBlend), 0);
        setVrmBoneLerp(currentVrm, 'spine', 0.12 - embrace * 0.06, 0, Math.sin(tau * 2.8) * 0.08, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.06, 0, 0.14 * embrace, affBlend);
        // Open arms wide (+0.18/-0.18) -> wrap warmly inward (-0.09/+0.09)!
        solveArmIK(currentVrm, true,  lerp( 0.18, -0.09, embrace), lerp(0.05, -0.03, embrace), lerp(0.24, 0.26, embrace),  0.46, -0.8, 0.2, affBlend);
        solveArmIK(currentVrm, false, lerp(-0.18,  0.09, embrace), lerp(0.05, -0.05, embrace), lerp(0.24, 0.28, embrace), -0.46, -0.8, 0.2, affBlend);
      } else if (aAnim.id === 'ballet_twirl_peace') {
        // #06 Magical Ballet Twirl -> Stops Facing Camera in One-Legged Idol V-Sign Pose!
        twirlStarsGroup.visible = true;
        const spinPhase = clamp(tau / 0.88, 0, 1);
        const easeSpin = 1 - Math.pow(1 - spinPhase, 3);
        const poseK = clamp((tau - 0.72) / 0.35, 0, 1);
        rootPivot.rotation.y = easeSpin * Math.PI * 2;
        if (hips) hips.position.set(0, lerp(restH, restH + Math.sin(spinPhase * Math.PI) * 0.08, affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  lerp(-0.10, -0.08, poseK), 0, 0.08, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', lerp(-0.35,  0.14, poseK), 0, -0.12, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg', lerp( 0.85,  0.65, poseK), 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', -0.08 * poseK, 0, 0.10 * poseK, affBlend);
        setVrmBoneLerp(currentVrm, 'head',   0.04, -0.08 * poseK, 0.14 * poseK, affBlend);
        // Right hand Peace Sign beside cheek; left hand hip/flair!
        solveArmIK(currentVrm, false, lerp(-0.16, 0.04, poseK), lerp(0.12, 0.14, poseK), lerp(0.16, 0.18, poseK), -0.45, -0.8, 0.25, affBlend);
        solveArmIK(currentVrm, true,  lerp( 0.16, 0.08, poseK), lerp(0.12,-0.16, poseK), 0.12,  0.45, -0.9, 0.15, affBlend);
        for (let i = 0; i < twirlStars.length; i++) {
          const a = (i / twirlStars.length) * Math.PI * 2 + tau * 3.5;
          const r = 0.36 + poseK * 0.10;
          twirlStars[i].position.set(Math.cos(a) * r, 0.55 + (i % 3) * 0.32 + Math.sin(tau * 4 + i) * 0.05, Math.sin(a) * r);
          twirlStars[i].rotation.set(tau * 4, a, 0);
        }
      } else if (aAnim.id === 'cushion_cheek_melt') {
        // #07 Seated on 3D Pink Heart Cushion, Cupping Both Cheeks & Wiggling Happily!
        heartCushion.visible = true;
        const sitK = clamp(tau / 0.38, 0, 1);
        const wig = Math.sin(tau * 4.6) * 0.14;
        if (hips) hips.position.set(0, lerp(restH, restH * 0.45, sitK * affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  lerp(0, -1.34, sitK),  0.10,  0.10, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', lerp(0, -1.34, sitK), -0.10, -0.10, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',  lerp(0,  2.14, sitK), 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg', lerp(0,  2.14, sitK), 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.08, 0, wig * 0.75, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.04, wig * 0.35, wig * 1.15, affBlend);
        solveArmIK(currentVrm, true,  -0.07, 0.09, 0.15,  0.38, -1, 0.24, affBlend);
        solveArmIK(currentVrm, false,  0.07, 0.09, 0.15, -0.38, -1, 0.24, affBlend);
      } else if (aAnim.id === 'neko_paw_dance') {
        // #08 Playful Cat-Girl Crouch + Alternating Curled Cat-Paws & Hip Sway!
        const beat = Math.sin(tau * 6.8);
        const hipX = beat * 0.065;
        curlFingers(currentVrm, 0.92, affBlend); // Tightly curled cute cat paws!
        if (hips) hips.position.set(hipX, lerp(restH, restH * 0.87 + Math.abs(beat) * 0.035, affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.30, 0,  0.12, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.30, 0, -0.12, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.56, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.56, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.12, 0, -beat * 0.12, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.05, beat * 0.10, beat * 0.20, affBlend);
        setVrmBoneLerp(currentVrm, 'leftHand',  0.55, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightHand', 0.55, 0, 0, affBlend);
        solveArmIK(currentVrm, true,   0.03, 0.14 + beat * 0.07, 0.19,  0.44, -1, 0.25, affBlend);
        solveArmIK(currentVrm, false, -0.03, 0.14 - beat * 0.07, 0.19, -0.44, -1, 0.25, affBlend);
      } else if (aAnim.id === 'royal_curtsy') {
        // #09 Deep Graceful Royal Princess Curtsy Holding Skirt Wide!
        const dip = Math.sin(clamp(tau / 1.8, 0, 1) * Math.PI);
        const holdDip = tau < 1.8 ? dip : (0.5 + Math.sin((tau - 1.8) * 2.4) * 0.35);
        if (hips) hips.position.set(0, lerp(restH, restH * (1.0 - holdDip * 0.24), affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.36 * holdDip, 0,  0.08, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.28 * holdDip, 0.18 * holdDip, -0.18 * holdDip, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.68 * holdDip, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.72 * holdDip, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.22 * holdDip, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.20 * holdDip, 0, 0.08, affBlend);
        // Spread both hands gracefully outward holding skirt hem!
        solveArmIK(currentVrm, true,   0.17, -0.18 + holdDip * 0.04, 0.12,  0.48, -1, 0.15, affBlend);
        solveArmIK(currentVrm, false, -0.17, -0.18 + holdDip * 0.04, 0.12, -0.48, -1, 0.15, affBlend);
      } else if (aAnim.id === 'pompom_cheer') {
        // #10 Cheerleader Side-Hops Pumping Twin 3D Fluffy Pom-Poms!
        pomL.visible = true;
        pomR.visible = true;
        const pump = Math.sin(tau * 8.2);
        const hopY = Math.abs(Math.cos(tau * 8.2)) * 0.065;
        rootPivot.position.x = pump * 0.08 * affBlend;
        if (hips) hips.position.set(0, lerp(restH, restH + hopY, affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.16 + pump * 0.18, 0,  0.12, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.16 - pump * 0.18, 0, -0.12, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.35 + Math.max(0, pump) * 0.45, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.35 + Math.max(0, -pump) * 0.45, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', -0.06, 0, pump * 0.14, affBlend);
        setVrmBoneLerp(currentVrm, 'head',   0.02, 0, -pump * 0.12, affBlend);
        solveArmIK(currentVrm, true,   0.10, 0.18 + pump * 0.14, 0.16,  0.48, -0.6, 0.25, affBlend);
        solveArmIK(currentVrm, false, -0.10, 0.18 - pump * 0.14, 0.16, -0.48, -0.6, 0.25, affBlend);

        try { currentVrm.humanoid.update(); } catch (_) {}
        currentVrm.scene.updateMatrixWorld(true);
        const lh = currentVrm.humanoid.getRawBoneNode('leftHand') || currentVrm.humanoid.getNormalizedBoneNode('leftHand');
        const rh = currentVrm.humanoid.getRawBoneNode('rightHand') || currentVrm.humanoid.getNormalizedBoneNode('rightHand');
        if (lh) { lh.getWorldPosition(_tmpPos); pomL.position.copy(_tmpPos); pomL.rotation.y = tau * 6; }
        if (rh) { rh.getWorldPosition(_tmpPos2); pomR.position.copy(_tmpPos2); pomR.rotation.y = -tau * 6; }
      } else if (aAnim.id === 'overhead_ribbon_heart') {
        // #11 Giant Glowing 3D Heart Framed Cleanly Above Head + Happy Hip Sway!
        overheadHeart.visible = true;
        const sway = Math.sin(tau * 3.8) * 0.12;
        if (hips) hips.position.set(sway * 0.35, lerp(restH, restH * 0.96, affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.08, 0,  0.09, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.08, 0, -0.09, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', -0.05, 0, sway * 0.65, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  -0.04, 0, sway * 0.85, affBlend);
        solveArmIK(currentVrm, true,  -0.04, 0.28, 0.10,  0.48, -0.35, 0.25, affBlend);
        solveArmIK(currentVrm, false,  0.04, 0.28, 0.10, -0.48, -0.35, 0.25, affBlend);

        try { currentVrm.humanoid.update(); } catch (_) {}
        currentVrm.scene.updateMatrixWorld(true);
        const hn = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
        if (hn) {
          hn.getWorldPosition(_headPos);
          const p = 1.85 + Math.sin(tau * 7.5) * 0.20;
          overheadHeart.position.set(_headPos.x, _headPos.y + 0.26, _headPos.z + 0.08);
          overheadHeart.scale.set(p, p, p * 0.52);
          overheadHeart.rotation.y = Math.sin(tau * 3.0) * 0.22;
        }
      } else {
        // #12 'gift_rose_bouquet': Steps forward & presents a sculpted 3D Rose Bouquet with both hands!
        bouquetGroup.visible = true;
        const present = clamp(tau / 0.55, 0, 1);
        const sway = Math.sin(tau * 3.0) * 0.08;
        rootPivot.position.z = lerp(0, 0.32, present * affBlend);
        if (hips) hips.position.set(0, lerp(restH, restH * 0.94, affBlend), 0);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.18 * present, 0,  0.07, affBlend);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.14 * present, 0, -0.07, affBlend);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.28 * present, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.28 * present, 0, 0, affBlend);
        setVrmBoneLerp(currentVrm, 'spine', 0.15 * present, 0, sway * 0.4, affBlend);
        setVrmBoneLerp(currentVrm, 'head',  0.08 * present, -0.06, 0.12 + sway * 0.5, affBlend);
        solveArmIK(currentVrm, true,  lerp( 0.08, -0.06, present), lerp(-0.22, -0.04, present), lerp(-0.10, 0.30, present),  0.40, -1, 0.2, affBlend);
        solveArmIK(currentVrm, false, lerp(-0.08,  0.06, present), lerp(-0.22, -0.04, present), lerp(-0.10, 0.30, present), -0.40, -1, 0.2, affBlend);

        try { currentVrm.humanoid.update(); } catch (_) {}
        currentVrm.scene.updateMatrixWorld(true);
        const ch = currentVrm.humanoid.getRawBoneNode('chest') || currentVrm.humanoid.getNormalizedBoneNode('chest');
        if (ch) {
          ch.getWorldPosition(_tmpPos);
          bouquetGroup.position.set(_tmpPos.x, _tmpPos.y - 0.04, _tmpPos.z + lerp(0.05, 0.34, present));
          bouquetGroup.rotation.set(0.55, sway * 0.6, 0);
          bouquetGroup.scale.setScalar(lerp(0.4, 1.15, present));
        }
      }

      if (currentVrm.expressionManager) {
        try {
          const em = currentVrm.expressionManager;
          em.setValue('blinkLeft', 0);
          em.setValue('surprised', 0);
          if (aAnim.id === 'headpat_melt' || aAnim.id === 'cushion_cheek_melt' || aAnim.id === 'closeup_warm_hug') {
            em.setValue('blink', 0.92);
            em.setValue('happy', 0.96);
          } else if (aAnim.id === 'flying_kiss') {
            em.setValue('blinkLeft', 0.96);
            em.setValue('oh', 0.62);
            em.setValue('happy', 0.55);
          } else if (aAnim.id === 'idol_neon_heart' || aAnim.id === 'ballet_twirl_peace') {
            em.setValue('blinkLeft', 0.92);
            em.setValue('happy', 0.95);
          } else if (aAnim.id === 'shy_blush_twist') {
            em.setValue('relaxed', 0.75);
            em.setValue('oh', 0.28);
          } else {
            em.setValue('happy', 0.95);
            em.setValue('aa', aAnim.id === 'pompom_cheer' || aAnim.id === 'neko_paw_dance' ? Math.max(0, Math.sin(tau * 7)) * 0.45 : 0);
          }
        } catch (_) {}
      }
    }

    // 4. Equipped Market 3D Auras (Beat-Reactive when Music Mode active!) & Crown/Halo
    const beatBoost = musicMode ? clamp(audioPeak, 0, 1) : 0;
    updateAurasAndGear(t, activeAura, activeGear, isFighting || wantBed, currentVrm, beatBoost);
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
