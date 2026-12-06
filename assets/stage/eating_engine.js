// ============================================================================
// SoraMate 3D Gourmet Food & 42-Animation Eating Engine
// - 24 Distinct 3D Sculpted Procedural Gourmet Foods (FOOD_CATALOG) + External GLB/FBX
// - 42 Multi-Phase 3D Eating Animations (EATING_ANIMATIONS) + External clipUrl Retarget
// ============================================================================

import { getAudioBus, disposeObject3D } from './audio_bus.js?v=38';
import { solveArmIK } from './ik_utils.js?v=38';
import { FOOD_CATALOG, EATING_ANIMATIONS } from './data_loader.js?v=38';

export { FOOD_CATALOG, EATING_ANIMATIONS };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ── 3. Procedural 3D Gourmet Food Mesh Builder (24 Distinct Models!) ────────
export function buildFoodMesh(THREE, foodId) {
  const g = new THREE.Group();
  const mat = (hex, rough = 0.42) => new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.24,
    roughness: rough,
    metalness: 0.06,
  });

  switch (foodId) {
    case 'ramen': {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.065, 0.085, 20), mat(0xb91c1c, 0.35));
      const broth = new THREE.Mesh(new THREE.CircleGeometry(0.098, 20), mat(0xf59e0b, 0.25));
      broth.rotation.x = -Math.PI / 2; broth.position.y = 0.036;
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 8), mat(0xfef9c3));
      egg.scale.set(1, 0.55, 1.25); egg.position.set(0.032, 0.042, 0.015);
      const naruto = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 14), mat(0xfda4af));
      naruto.position.set(-0.03, 0.042, -0.015);
      const nori = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.044, 0.004), mat(0x14532d, 0.8));
      nori.position.set(0.0, 0.056, -0.072);
      nori.rotation.x = -0.22;
      g.add(bowl, broth, egg, naruto, nori);
      break;
    }
    case 'sushi': {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.11), mat(0xd97706, 0.6));
      for (const sx of [-0.042, 0.042]) {
        const rice = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.026, 0.032), mat(0xf8fafc));
        rice.position.set(sx, 0.022, 0);
        const fish = new THREE.Mesh(new THREE.BoxGeometry(0.060, 0.012, 0.036), mat(sx < 0 ? 0xfb7185 : 0xef4444, 0.35));
        fish.position.set(sx, 0.038, 0);
        g.add(rice, fish);
      }
      g.add(tray);
      break;
    }
    case 'onigiri': {
      const rice = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.105, 3), mat(0xf8fafc, 0.8));
      rice.scale.set(1, 1, 0.55);
      const nori = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.048, 0.068), mat(0x14532d, 0.85));
      nori.position.y = -0.026;
      g.add(rice, nori);
      break;
    }
    case 'dango': {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.22, 8), mat(0xd97706));
      const cols = [0x86efac, 0xffffff, 0xfda4af];
      cols.forEach((c, i) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 12), mat(c, 0.45));
        b.position.y = -0.02 + i * 0.052;
        g.add(b);
      });
      g.add(stick);
      break;
    }
    case 'taiyaki': {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 10), mat(0xd97706, 0.7));
      body.scale.set(1.25, 0.78, 0.42);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.055, 4), mat(0xb45309, 0.7));
      tail.rotation.z = Math.PI / 2; tail.position.x = -0.085;
      g.add(body, tail);
      break;
    }
    case 'takoyaki': {
      const boat = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.022, 0.095), mat(0xfde68a, 0.7));
      for (const x of [-0.048, 0, 0.048]) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 10), mat(0xb45309, 0.4));
        b.position.set(x, 0.026, 0);
        g.add(b);
      }
      g.add(boat);
      break;
    }
    case 'bento': {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.13), mat(0x991b1b, 0.4));
      const rice = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.105), mat(0xf8fafc));
      rice.position.set(-0.04, 0.018, 0);
      const umeboshi = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), mat(0xdc2626));
      umeboshi.position.set(-0.04, 0.028, 0);
      const egg = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.022, 0.045), mat(0xfacc15));
      egg.position.set(0.04, 0.018, -0.025);
      const octo = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), mat(0xef4444));
      octo.position.set(0.04, 0.022, 0.03);
      g.add(box, rice, umeboshi, egg, octo);
      break;
    }
    case 'curry': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.016, 20), mat(0xf8fafc, 0.3));
      const sauce = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 16), mat(0x92400e, 0.35));
      sauce.position.set(0.015, 0.012, 0);
      const rice = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), mat(0xffffff));
      rice.scale.set(1, 0.55, 1.2); rice.position.set(-0.035, 0.018, 0);
      g.add(plate, sauce, rice);
      break;
    }
    case 'strawberry_cake': {
      const sponge = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.065, 3), mat(0xfef08a, 0.7));
      const cream = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.077, 0.022, 3), mat(0xffffff, 0.5));
      cream.position.y = 0.026;
      const berry = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.038, 10), mat(0xe11d48, 0.4));
      berry.position.y = 0.052;
      g.add(sponge, cream, berry);
      break;
    }
    case 'donut': {
      const dough = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.024, 12, 22), mat(0xd97706, 0.65));
      const icing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.022, 10, 22), mat(0xf472b6, 0.3));
      icing.position.z = 0.005;
      g.add(dough, icing);
      break;
    }
    case 'ice_cream': {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.12, 14), mat(0xd97706, 0.75));
      cone.rotation.x = Math.PI; cone.position.y = -0.04;
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 12), mat(0xfef9c3));
      s1.position.y = 0.03;
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 12), mat(0xfb7185));
      s2.position.y = 0.082;
      const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 14, 12), mat(0x6ee7b7));
      s3.position.y = 0.126;
      g.add(cone, s1, s2, s3);
      break;
    }
    case 'parfait': {
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.032, 0.13, 16), mat(0xfbcfe8, 0.25));
      const cream = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.065, 14), mat(0xffffff, 0.4));
      cream.position.y = 0.088;
      const cherry = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 10), mat(0xdc2626, 0.2));
      cherry.position.set(0.015, 0.122, 0);
      g.add(glass, cream, cherry);
      break;
    }
    case 'macaron': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.012, 16), mat(0xffffff, 0.3));
      const cols = [0xf472b6, 0xc084fc, 0x6ee7b7];
      cols.forEach((c, i) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 14), mat(c, 0.45));
        m.position.set((i - 1) * 0.025, 0.022 + (i === 1 ? 0.022 : 0), 0);
        g.add(m);
      });
      g.add(plate);
      break;
    }
    case 'chocolate': {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.125, 0.018), mat(0x451a03, 0.4));
      const foil = new THREE.Mesh(new THREE.BoxGeometry(0.090, 0.065, 0.022), mat(0xfacc15, 0.25));
      foil.position.y = -0.032;
      g.add(bar, foil);
      break;
    }
    case 'pudding': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.012, 18), mat(0xffffff, 0.3));
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.058, 0.062, 18), mat(0xfde047, 0.3));
      body.position.y = 0.036;
      const caramel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.046, 0.014, 18), mat(0x78350f, 0.2));
      caramel.position.y = 0.068;
      body.name = 'jiggly';
      g.add(plate, body, caramel);
      break;
    }
    case 'pizza': {
      const slice = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.15, 3), mat(0xfacc15, 0.55));
      slice.scale.set(1, 1, 0.22);
      slice.rotation.x = Math.PI * 0.35;
      const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 10), mat(0xb91c1c));
      pep.position.set(0, 0.01, 0.018);
      g.add(slice, pep);
      break;
    }
    case 'burger': {
      const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.062, 0.024, 18), mat(0xd97706, 0.7));
      const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.070, 0.022, 18), mat(0x451a03, 0.8));
      patty.position.y = 0.022;
      const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.006, 0.11), mat(0xfacc15, 0.4));
      cheese.position.y = 0.035;
      const lettuce = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.010, 14), mat(0x22c55e));
      lettuce.position.y = 0.042;
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.068, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), mat(0xd97706, 0.65));
      top.position.y = 0.045;
      g.add(bot, patty, cheese, lettuce, top);
      break;
    }
    case 'doner': {
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.17, 16), mat(0xfde68a, 0.75));
      const foil = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.036, 0.085, 16), mat(0xe2e8f0, 0.25));
      foil.position.y = -0.045;
      const filling = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), mat(0x991b1b, 0.6));
      filling.position.y = 0.085;
      g.add(wrap, foil, filling);
      break;
    }
    case 'lahmacun': {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.026, 0.19, 16), mat(0xd97706, 0.75));
      const greens = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), mat(0x16a34a));
      greens.position.y = 0.095;
      const lemon = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), mat(0xfef08a));
      lemon.position.set(0.025, 0.07, 0);
      g.add(roll, greens, lemon);
      break;
    }
    case 'baklava': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.012, 16), mat(0xffffff, 0.3));
      for (const ox of [-0.028, 0.028]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.034, 0.044), mat(0xd97706, 0.35));
        b.rotation.y = Math.PI / 4; b.position.set(ox, 0.022, 0);
        const pist = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), mat(0x4ade80, 0.8));
        pist.scale.set(1, 0.4, 1); pist.position.set(ox, 0.041, 0);
        g.add(b, pist);
      }
      g.add(plate);
      break;
    }
    case 'boba_tea': {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.13, 18), mat(0xfde68a, 0.3));
      const pearls = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.035, 0.028, 16), mat(0x292524, 0.3));
      pearls.position.y = -0.048;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(0xf8fafc, 0.2));
      dome.position.y = 0.065;
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.17, 10), mat(0xf43f5e, 0.4));
      straw.position.set(0.01, 0.065, 0); straw.rotation.z = -0.12;
      g.add(cup, pearls, dome, straw);
      break;
    }
    case 'strawberry_milk': {
      const carton = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.105, 0.056), mat(0xfbcfe8, 0.5));
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.032, 0.058), mat(0xf43f5e, 0.5));
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.08, 8), mat(0xffffff));
      straw.position.set(0.015, 0.075, 0); straw.rotation.z = -0.2;
      g.add(carton, stripe, straw);
      break;
    }
    case 'matcha_latte': {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.095, 18), mat(0xf8fafc, 0.35));
      const matcha = new THREE.Mesh(new THREE.CircleGeometry(0.044, 16), mat(0x4ade80, 0.4));
      matcha.rotation.x = -Math.PI / 2; matcha.position.y = 0.046;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 14), mat(0xf8fafc, 0.35));
      handle.position.set(0.052, 0, 0);
      g.add(mug, matcha, handle);
      break;
    }
    case 'watermelon':
    default: {
      const red = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.028, 18, 1, false, 0, Math.PI), mat(0xef4444, 0.5));
      red.rotation.x = Math.PI / 2;
      const rind = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.012, 8, 18, Math.PI), mat(0x16a34a, 0.6));
      g.add(red, rind);
      break;
    }
  }
  g.scale.setScalar(1.18);
  g.traverse((o) => {
    if (o.isMesh) {
      o.frustumCulled = false;
      o.renderOrder = 8;
    }
  });
  return g;
}

export function buildUtensilMorselMesh(THREE, food) {
  const g = new THREE.Group();
  const biteGroup = new THREE.Group();
  biteGroup.name = 'morselBite';
  g.add(biteGroup);
  const mat = (hex, rough = 0.35, metal = 0.1) => new THREE.MeshStandardMaterial({
    color: hex,
    emissive: hex,
    emissiveIntensity: 0.22,
    roughness: rough,
    metalness: metal,
  });

  if (food.group === 'bowl') {
    // Pair of wooden chopsticks + lifted food morsel!
    for (const off of [-0.006, 0.006]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.0034, 0.0018, 0.16, 6), mat(0x92400e, 0.55));
      st.rotation.z = Math.PI * 0.46;
      st.position.set(0.055, off * 0.5, off);
      g.add(st);
    }
    if (food.id === 'ramen') {
      // Lifted golden noodle strands!
      for (let i = -2; i <= 2; i++) {
        const nd = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0032, 0.055, 6), mat(0xfef08a, 0.35));
        nd.position.set(-0.015, -0.024, i * 0.005);
        biteGroup.add(nd);
      }
    } else if (food.id === 'sushi') {
      const rice = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.020, 0.024), mat(0xf8fafc));
      const fish = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.009, 0.026), mat(0xfb7185));
      fish.position.y = 0.014;
      rice.position.x = -0.015; fish.position.x = -0.015;
      biteGroup.add(rice, fish);
    } else {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 10), mat(food.id === 'takoyaki' ? 0xd97706 : 0xfb7185));
      ball.position.set(-0.015, -0.004, 0);
      biteGroup.add(ball);
    }
  } else {
    // Gleaming silver fork/spoon + sweet dessert/curry bite!
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.005, 0.010), mat(0xe2e8f0, 0.2, 0.75));
    handle.position.set(0.05, 0, 0);
    const scoop = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), mat(0xe2e8f0, 0.2, 0.75));
    scoop.scale.set(1.3, 0.32, 0.95);
    scoop.position.set(-0.016, -0.003, 0);
    const biteCol = food.id === 'curry' ? 0xb45309 : (food.id === 'baklava' ? 0x84cc16 : (food.id === 'pudding' ? 0xfacc15 : 0xfda4af));
    const bite = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), mat(biteCol, 0.35));
    bite.position.set(-0.016, 0.010, 0);
    g.add(handle, scoop);
    biteGroup.add(bite);
  }
  g.scale.setScalar(1.12);
  g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = 9; } });
  return g;
}

// ── 4. Procedural Munch / Sip / Sparkle Sound Synthesizer (Shared Master Bus) ─
class GourmetAudio {
  playBite(isDrink = false) {
    const bus = getAudioBus();
    if (!bus) return;
    const { ctx: c, dest } = bus;
    const now = c.currentTime;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = isDrink ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(isDrink ? 340 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(isDrink ? 560 : 120, now + 0.08);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(dest);
    osc.start(now); osc.stop(now + 0.10);
  }
}

// ── 5. Main Eating Engine Factory ───────────────────────────────────────────
export function createEatingEngine({ THREE, scene, rootPivot, setVrmBoneLerp, spawnBurstParticles, gltfLoader = null, fbxLoader = null, customClipPlayer = null }) {
  const audio = new GourmetAudio();
  const customFoodCache = new Map();
  let externalFoodSeq = 0;
  const _headPos = new THREE.Vector3();
  const _mouthPos = new THREE.Vector3();
  const _chestDishPos = new THREE.Vector3();
  const _morselStartPos = new THREE.Vector3();
  const _lowPos = new THREE.Vector3();
  const _leftHandPos = new THREE.Vector3();
  const _rightHandPos = new THREE.Vector3();
  const _midHandPos = new THREE.Vector3();
  const EAT_FINGERS = [
    'leftIndexProximal', 'leftIndexIntermediate', 'leftMiddleProximal', 'leftMiddleIntermediate',
    'leftRingProximal', 'leftRingIntermediate', 'leftLittleProximal', 'leftLittleIntermediate',
    'rightIndexProximal', 'rightIndexIntermediate', 'rightMiddleProximal', 'rightMiddleIntermediate',
    'rightRingProximal', 'rightRingIntermediate', 'rightLittleProximal', 'rightLittleIntermediate',
  ];
  const smooth01 = (v) => { const c = clamp(v, 0, 1); return c * c * (3 - 2 * c); };
  let lastBiteCycleNum = -1;

  const foodAnchor = new THREE.Group();
  foodAnchor.visible = false;
  scene.add(foodAnchor);

  const morselAnchor = new THREE.Group();
  morselAnchor.visible = false;
  scene.add(morselAnchor);

  // Steam & Crumb 3D Particles
  const steamParticles = [];
  const steamGeo = new THREE.SphereGeometry(0.026, 8, 8);
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(steamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthTest: false }));
    m.renderOrder = 11;
    m.visible = false;
    scene.add(m);
    steamParticles.push({ m, vx: 0, vy: 0, life: 0, maxLife: 0.75, isCrumb: false });
  }

  let currentFoodMesh = null;
  let currentMorselMesh = null;
  let currentFoodId = '';
  let currentAnimIdx = 0;
  let eatElapsed = 0;
  let biteSoundTimer = 0;
  let steamTimer = 0;
  let blend = 0;

  function clearFoodMeshes() {
    while (foodAnchor.children.length > 0) {
      const ch = foodAnchor.children[0];
      foodAnchor.remove(ch);
      disposeObject3D(ch);
    }
    while (morselAnchor.children.length > 0) {
      const ch = morselAnchor.children[0];
      morselAnchor.remove(ch);
      disposeObject3D(ch);
    }
    currentFoodMesh = null;
    currentMorselMesh = null;
  }

  function spawnSteamOrCrumb(wx, wy, wz, isCrumb, colHex = 0xfef3c7) {
    const p = steamParticles.find((q) => q.life <= 0);
    if (!p) return;
    p.isCrumb = isCrumb;
    p.life = isCrumb ? 0.45 : 0.75;
    p.maxLife = p.life;
    p.m.position.set(wx + (Math.random() - 0.5) * 0.06, wy, wz + (Math.random() - 0.5) * 0.04);
    p.vx = (Math.random() - 0.5) * (isCrumb ? 0.5 : 0.12);
    p.vy = isCrumb ? (0.35 + Math.random() * 0.4) : (0.28 + Math.random() * 0.2);
    p.m.material.color.setHex(isCrumb ? colHex : 0xffffff);
    p.m.visible = true;
  }

  function ensureFoodLoaded(foodIdx, animIdx) {
    const food = FOOD_CATALOG[((foodIdx % FOOD_CATALOG.length) + FOOD_CATALOG.length) % FOOD_CATALOG.length];
    if (food.id !== currentFoodId || !currentFoodMesh) {
      clearFoodMeshes();
      currentFoodMesh = buildFoodMesh(THREE, food.meshPreset || food.id);
      foodAnchor.add(currentFoodMesh);
      if (food.group === 'bowl' || food.group === 'fork') {
        currentMorselMesh = buildUtensilMorselMesh(THREE, food);
        morselAnchor.add(currentMorselMesh);
      } else {
        currentMorselMesh = null;
      }
      currentFoodId = food.id;
      eatElapsed = 0;

      // Optional external 3D food model (Sketchfab / CGTrader .glb / .gltf / .fbx)
      if (food.modelUrl && (gltfLoader || fbxLoader)) {
        const mySeq = ++externalFoodSeq;
        const url = food.modelUrl;
        const scaleMul = Number(food.modelScale) || 1.0;
        const applyLoadedModel = (rawScene) => {
          if (mySeq !== externalFoodSeq || currentFoodId !== food.id || !rawScene) return;
          const clone = rawScene.clone(true);
          const box = new THREE.Box3().setFromObject(clone);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);
          const maxDim = Math.max(size.x, size.y, size.z, 0.001);
          const normScale = (0.18 / maxDim) * scaleMul;
          clone.scale.setScalar(normScale);
          clone.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
          const wrap = new THREE.Group();
          wrap.add(clone);
          while (foodAnchor.children.length > 0) {
            const ch = foodAnchor.children[0];
            foodAnchor.remove(ch);
            disposeObject3D(ch);
          }
          currentFoodMesh = wrap;
          foodAnchor.add(wrap);
        };
        if (customFoodCache.has(url)) {
          applyLoadedModel(customFoodCache.get(url));
        } else {
          const isFbx = url.toLowerCase().endsWith('.fbx');
          const loader = isFbx ? fbxLoader : gltfLoader;
          if (loader && typeof loader.loadAsync === 'function') {
            loader.loadAsync(url).then((res) => {
              const obj = isFbx ? res : res?.scene;
              if (obj) {
                customFoodCache.set(url, obj);
                applyLoadedModel(obj);
              }
            }).catch((err) => console.warn('[EatingEngine] External food model load error:', url, err));
          }
        }
      }
    }
    if (typeof animIdx === 'number' && animIdx >= 0) {
      currentAnimIdx = animIdx % EATING_ANIMATIONS.length;
    } else {
      const matching = EATING_ANIMATIONS.filter((a) => a.group === food.group || a.group === 'any');
      currentAnimIdx = matching[Math.floor(Math.random() * matching.length)]?.idx ?? 0;
    }
    return { food, anim: EATING_ANIMATIONS[currentAnimIdx] };
  }

  function updateParticles(dt) {
    for (const p of steamParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.isCrumb) p.vy -= 2.4 * dt;
      p.m.position.x += p.vx * dt;
      p.m.position.y += p.vy * dt;
      const k = clamp(p.life / p.maxLife, 0, 1);
      p.m.scale.setScalar(p.isCrumb ? 0.45 * k : (0.5 + (1 - k) * 0.9));
      p.m.material.opacity = p.isCrumb ? k : k * 0.42;
      if (p.life <= 0) p.m.visible = false;
    }
  }

  function update(dt, t, isEating, foodIdx, animIdx, currentVrm, currentModel) {
    updateParticles(dt);
    blend = lerp(blend, isEating ? 1.0 : 0.0, Math.min(1, dt * 8.0));

    if (blend < 0.01) {
      if (foodAnchor.visible || morselAnchor.visible || currentFoodMesh) {
        foodAnchor.visible = false;
        morselAnchor.visible = false;
        currentFoodId = '';
        lastBiteCycleNum = -1;
        clearFoodMeshes();
        if (currentVrm?.expressionManager) {
          try {
            currentVrm.expressionManager.setValue('aa', 0);
            currentVrm.expressionManager.setValue('oh', 0);
            currentVrm.expressionManager.setValue('blink', 0);
            currentVrm.expressionManager.setValue('blinkLeft', 0);
          } catch (_) {}
        }
      }
      return false;
    }

    const { food } = ensureFoodLoaded(foodIdx, eatElapsed === 0 ? animIdx : currentAnimIdx);
    const anim = EATING_ANIMATIONS[currentAnimIdx] || EATING_ANIMATIONS[0];
    eatElapsed += dt;
    foodAnchor.visible = true;

    // Gentle progressive bite shrinking (1.0 -> 0.78 so food stays clearly visible!)
    const biteShrink = lerp(1.0, 0.78, clamp(eatElapsed / 7.5, 0, 1));
    foodAnchor.scale.setScalar(biteShrink * blend);

    // Jiggly pudding physics!
    if (food.id === 'pudding' && currentFoodMesh) {
      const jig = currentFoodMesh.getObjectByName('jiggly');
      if (jig) jig.rotation.z = Math.sin(t * 22) * 0.09;
    }

    // Non-VRM 3D Animal Eating (cat / fox / owl)
    if (!currentVrm && currentModel) {
      foodAnchor.position.set(0, 0.10, 0.42);
      foodAnchor.rotation.set(0, t * 0.6, 0);
      currentModel.rotation.x = Math.sin(t * 7.5) * 0.16;
      return true;
    }

    if (!currentVrm?.humanoid) return false;

    // 4-Phase Natural Eating Choreography (0..0.24 Scoop -> 0.24..0.48 Lift/Blow -> 0.48..0.64 Bite -> 0.64..1.00 Happy Chew!)
    const cycleDur = clamp(14.5 / Math.max(2.5, anim.tempo || 5.4), 1.65, 3.2);
    const cycleNum = Math.floor(eatElapsed / cycleDur);
    const p = (eatElapsed % cycleDur) / cycleDur;

    let lift = 0;
    let isBlowPhase = false;
    let isBitePhase = false;
    let isChewPhase = false;
    if (p < 0.24) {
      // Phase 1: Dip/Scoop into dish or lower treat
      lift = 0.25 * (1.0 - smooth01(p / 0.24));
    } else if (p < 0.48) {
      // Phase 2: Smooth curved lift up toward mouth (+ blow steam pause if hot!)
      const u = (p - 0.24) / 0.24;
      lift = smooth01(u);
      isBlowPhase = food.hot && u > 0.42 && u < 0.88;
    } else if (p < 0.64) {
      // Phase 3: Hold at mouth & take bite!
      lift = 1.0;
      isBitePhase = true;
    } else {
      // Phase 4: Relax hand down & chew happily!
      const u = (p - 0.64) / 0.36;
      lift = lerp(1.0, 0.25, smooth01(u * 1.45));
      isChewPhase = true;
    }

    const chew = isChewPhase ? Math.abs(Math.sin(eatElapsed * 13.5)) : 0;
    const sway = Math.sin(t * (isChewPhase ? 4.2 : 2.4)) * anim.sway * (isChewPhase ? 1.25 : 0.75);

    // Support external Mixamo/Unity/VRMA clipUrl when defined in foods.json!
    const playingExternalClip = !!(customClipPlayer && anim.clipUrl && customClipPlayer.update(dt, anim.clipUrl, currentVrm, true));
    if (customClipPlayer && !playingExternalClip) {
      customClipPlayer.stop();
    }

    if (!playingExternalClip) {
    // Naturally curl fingers around bowl, chopsticks, fork, or cup
    for (let i = 0; i < EAT_FINGERS.length; i++) {
      const s = i < 8 ? -1 : 1;
      setVrmBoneLerp(currentVrm, EAT_FINGERS[i], 0, 0, s * 0.72, blend);
    }

    // 1. Lower Body Posture ('stand' | 'sit' | 'seiza' | 'hop')
    const hips = currentVrm.humanoid.getNormalizedBoneNode('hips');
    const restH = currentVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;

    if (anim.posture === 'sit') {
      if (hips) hips.position.y = lerp(hips.position.y, restH * 0.48, blend);
      const kick = anim.flair === 'leg_kick' ? Math.sin(t * 6.5) * 0.22 : 0;
      setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -1.38,  0.10,  0.12, blend);
      setVrmBoneLerp(currentVrm, 'rightUpperLeg', -1.38, -0.10, -0.12, blend);
      setVrmBoneLerp(currentVrm, 'leftLowerLeg',   1.42 + kick, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightLowerLeg',  1.42 - kick, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'leftFoot',       0.20, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightFoot',      0.20, 0, 0, blend);
    } else if (anim.posture === 'seiza') {
      if (hips) hips.position.y = lerp(hips.position.y, restH * 0.44, blend);
      setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -1.32,  0.08,  0.08, blend);
      setVrmBoneLerp(currentVrm, 'rightUpperLeg', -1.32, -0.08, -0.08, blend);
      setVrmBoneLerp(currentVrm, 'leftLowerLeg',   2.18, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightLowerLeg',  2.18, 0, 0, blend);
    } else if (anim.posture === 'hop') {
      const hopY = Math.abs(Math.sin(t * 4.2)) * 0.05;
      if (hips) hips.position.y = lerp(hips.position.y, restH + hopY, blend);
      setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.10, 0,  0.06, blend);
      setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.12, 0, -0.06, blend);
      setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.24, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.24, 0, 0, blend);
    } else {
      const bob = Math.sin(t * 4.5) * 0.018;
      if (hips) hips.position.y = lerp(hips.position.y, restH * 0.96 + bob, blend);
      setVrmBoneLerp(currentVrm, 'leftUpperLeg',  -0.06, 0,  0.05, blend);
      setVrmBoneLerp(currentVrm, 'rightUpperLeg',  0.06, 0, -0.05, blend);
      setVrmBoneLerp(currentVrm, 'leftLowerLeg',   0.12, 0, 0, blend);
      setVrmBoneLerp(currentVrm, 'rightLowerLeg',  0.12, 0, 0, blend);
    }

    // 2. Torso & Head Flair Choreography (Watches scoop, leans to bite, bobs happily while chewing!)
    let headPitch = isBitePhase ? 0.16 : (p < 0.24 ? 0.24 : (isChewPhase ? (0.04 + Math.sin(eatElapsed * 11.0) * 0.05) : lerp(0.20, 0.10, lift)));
    let headYaw = sway * 0.65;
    let headRoll = sway * (isChewPhase ? 1.25 : 0.8);
    if (anim.flair === 'nod') headPitch = 0.08 + Math.sin(t * 8.0) * 0.16;
    else if (anim.flair === 'look_around') headYaw = Math.sin(t * 3.2) * 0.42;
    else if (anim.flair === 'sniff' && eatElapsed < 1.0) headPitch = 0.28 + Math.sin(t * 14) * 0.06;
    else if (anim.flair === 'brainfreeze' && eatElapsed > 1.8) { headPitch = -0.18; headRoll = Math.sin(t * 16) * 0.14; }
    else if (anim.mode === 'twohand_pan') headYaw = Math.sin(t * 5.5) * 0.24;

    setVrmBoneLerp(currentVrm, 'spine', 0.06 + (isBitePhase ? 0.06 : 0) + (p < 0.24 ? 0.04 : 0), 0, sway * 0.45, blend);
    setVrmBoneLerp(currentVrm, 'chest', 0.04 + (isChewPhase ? Math.sin(eatElapsed * 9.0) * 0.02 : 0), 0, sway * 0.35, blend);
    setVrmBoneLerp(currentVrm, 'head', headPitch, headYaw, headRoll, blend);

    // 3. Exact 2-Bone IK Hand-to-Mouth Choreography (Elbows Down, Zero Arm Crossing!)
    // Offsets (tx, ty, tz) are from each shoulder (+0.13 left / -0.13 right) in VRM space:
    //   Mouth height ~ ty = +0.08, Chest height ~ ty = -0.13, Forward ~ tz = +0.22..0.28
    const isOfferPhase = (anim.mode === 'offer_first' || anim.mode === 'cheers_sip') && eatElapsed < 1.3;
    const useUtensil = (anim.mode === 'bowl_chop' || anim.mode === 'fork_plate') && !!currentMorselMesh;
    morselAnchor.visible = useUtensil;

    if (isOfferPhase) {
      // Extend right hand forward offering the treat/drink to the user ("Aaa~!" / "Şerefe!")
      morselAnchor.visible = false;
      solveArmIK(currentVrm, false, 0.08, 0.02, 0.34, -0.35, -1.0, 0.20, blend);
      solveArmIK(currentVrm, true, -0.03, -0.22, 0.14, 0.45, -1.0, 0.10, blend);
    } else if (anim.flair === 'brainfreeze' && eatElapsed > 2.0) {
      // Cute Brain-Freeze! Left hand holds temple (+0.04, +0.16, +0.10), right hand lowers cone!
      solveArmIK(currentVrm, true, -0.05, 0.16, 0.11, 0.45, -1.0, 0.25, blend);
      solveArmIK(currentVrm, false, 0.06, -0.14, 0.24, -0.40, -1.0, 0.18, blend);
    } else if (anim.mode === 'twohand' || anim.mode === 'twohand_pan' || anim.mode === 'twohand_sip' || anim.mode === 'pull_stretch') {
      const panX = anim.mode === 'twohand_pan' ? Math.sin(t * 5.5) * 0.04 : 0;
      const pullZ = anim.mode === 'pull_stretch' ? (1 - lift) * 0.08 : 0;
      const handY = lerp(-0.11, 0.07, lift);
      const handZ = lerp(0.25 + pullZ, 0.20, lift);
      solveArmIK(currentVrm, true,  -0.075 + panX, handY, handZ,  0.38, -1.0, 0.22, blend);
      solveArmIK(currentVrm, false,  0.075 + panX, handY, handZ, -0.38, -1.0, 0.22, blend);
    } else if (anim.mode === 'bowl_chop' || anim.mode === 'fork_plate') {
      // Left hand holds bowl/plate steadily at chest; right hand brings chopsticks/fork to mouth!
      solveArmIK(currentVrm, true, -0.06, -0.14, 0.25, 0.42, -1.0, 0.15, blend);
      if (anim.flair === 'hot_fan' && lift < 0.42) {
        const fan = Math.sin(t * 24) * 0.04;
        solveArmIK(currentVrm, false, 0.06 + fan, 0.08, 0.20, -0.42, -1.0, 0.22, blend);
      } else {
        solveArmIK(currentVrm, false, lerp(0.05, 0.09, lift), lerp(-0.11, 0.08, lift), lerp(0.25, 0.20, lift), -0.38, -1.0, 0.22, blend);
      }
    } else if (anim.mode === 'idol_pose') {
      // Left hand peace/idol pose beside cheek, right hand feeds mouth!
      solveArmIK(currentVrm, true, 0.02, 0.12, 0.16, 0.48, -1.0, 0.25, blend);
      solveArmIK(currentVrm, false, 0.085, lerp(-0.11, 0.075, lift), lerp(0.25, 0.20, lift), -0.38, -1.0, 0.22, blend);
    } else {
      // Single right-hand treat / cone lick / straw sip / skewer / tummy pat / cheek hold
      if (anim.flair === 'tummy_pat' && eatElapsed > 1.8) {
        const pat = Math.sin(t * 9) * 0.03;
        solveArmIK(currentVrm, true, -0.08 + pat, -0.22, 0.17, 0.42, -1.0, 0.12, blend);
      } else if (anim.flair === 'cheek_hold') {
        solveArmIK(currentVrm, true, -0.06, 0.08, 0.14, 0.40, -1.0, 0.22, blend);
      } else {
        solveArmIK(currentVrm, true, -0.02, -0.24, 0.12, 0.45, -1.0, 0.08, blend);
      }
      solveArmIK(currentVrm, false, 0.085, lerp(-0.11, 0.075, lift), lerp(0.25, 0.20, lift), -0.38, -1.0, 0.22, blend);
    }
    } // end procedural body choreography (skipped when external clipUrl drives body)

    // Flush normalized bone rotations to raw skeleton BEFORE reading world positions!
    try { currentVrm.humanoid.update(); } catch (_) {}
    currentVrm.scene.updateMatrixWorld(true);

    // 4. Anchor 3D Food & Utensil Directly to Actual VRM Hand Bones (Zero Floating Props!)
    const headNode = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
    const lHandNode = currentVrm.humanoid.getRawBoneNode('leftHand') || currentVrm.humanoid.getNormalizedBoneNode('leftHand');
    const rHandNode = currentVrm.humanoid.getRawBoneNode('rightHand') || currentVrm.humanoid.getNormalizedBoneNode('rightHand');
    _headPos.set(0, 1.25, 0);
    if (headNode) headNode.getWorldPosition(_headPos);
    _leftHandPos.set(_headPos.x + 0.08, _headPos.y - 0.22, _headPos.z + 0.20);
    _rightHandPos.set(_headPos.x - 0.08, _headPos.y - 0.18, _headPos.z + 0.20);
    if (lHandNode) lHandNode.getWorldPosition(_leftHandPos);
    if (rHandNode) rHandNode.getWorldPosition(_rightHandPos);

    _mouthPos.set(
      _headPos.x + (anim.mode === 'twohand_pan' ? Math.sin(t * 5.5) * 0.04 : 0),
      _headPos.y - 0.055,
      _headPos.z + 0.16
    );
    _chestDishPos.set(_leftHandPos.x - 0.02, _leftHandPos.y + 0.045, _leftHandPos.z + 0.035);

    if (useUtensil) {
      // Bowl / Plate sits directly in her left palm; chopsticks/fork move smoothly from bowl to lips!
      foodAnchor.position.copy(_chestDishPos);
      foodAnchor.rotation.set(0.18, rootPivot.rotation.y + sway * 0.35, 0);
      _morselStartPos.set(_chestDishPos.x - 0.01, _chestDishPos.y + 0.042, _chestDishPos.z + 0.015);
      // Curved natural lift arc with subtle outward arc so utensil never clips chin
      const arcZ = Math.sin(lift * Math.PI) * 0.045;
      morselAnchor.position.lerpVectors(_morselStartPos, _mouthPos, lift);
      morselAnchor.position.z += arcZ;
      morselAnchor.rotation.set(lerp(0.28, -0.05, lift), rootPivot.rotation.y - 0.22, lerp(-0.32, 0.06, lift));
      morselAnchor.scale.setScalar(blend);
      const biteObj = currentMorselMesh?.getObjectByName('morselBite');
      if (biteObj) {
        const hasBite = (p < 0.56);
        const biteVis = hasBite ? (p < 0.14 ? smooth01(p / 0.14) : 1.0) : Math.max(0, 1.0 - (p - 0.56) / 0.08);
        biteObj.visible = biteVis > 0.02;
        biteObj.scale.setScalar(Math.max(0.01, biteVis));
      }
    } else if (isOfferPhase) {
      foodAnchor.position.set(_rightHandPos.x, _rightHandPos.y + 0.03, _rightHandPos.z + 0.05);
      foodAnchor.rotation.set(0.18, rootPivot.rotation.y + Math.sin(t * 4) * 0.12, 0);
    } else if (anim.mode === 'twohand' || anim.mode === 'twohand_pan' || anim.mode === 'twohand_sip' || anim.mode === 'pull_stretch') {
      _midHandPos.addVectors(_leftHandPos, _rightHandPos).multiplyScalar(0.5);
      _midHandPos.y += 0.03;
      _midHandPos.z += 0.03;
      foodAnchor.position.lerpVectors(_midHandPos, _mouthPos, lift * 0.55);
      foodAnchor.rotation.set(lerp(0.14, 0.05, lift), rootPivot.rotation.y + sway * 0.5, 0);
    } else {
      _lowPos.set(_rightHandPos.x, _rightHandPos.y + 0.035, _rightHandPos.z + 0.025);
      foodAnchor.position.lerpVectors(_lowPos, _mouthPos, lift * 0.65);
      foodAnchor.rotation.set(0.12, rootPivot.rotation.y + sway * 0.6, 0);
    }

    // 5. Steam Wisps, Crumbs, Mouth Chewing ('aa'/'oh') & Happy Blink/Wink!
    if (food.hot) {
      steamTimer -= dt;
      if (steamTimer <= 0) {
        steamTimer = isBlowPhase ? 0.14 : 0.26;
        spawnSteamOrCrumb(foodAnchor.position.x, foodAnchor.position.y + 0.045, foodAnchor.position.z, false);
      }
    }

    biteSoundTimer -= dt;
    if (isBitePhase && cycleNum !== lastBiteCycleNum && biteSoundTimer <= 0) {
      lastBiteCycleNum = cycleNum;
      biteSoundTimer = 0.45;
      audio.playBite(food.group === 'drink');
      if (food.group !== 'drink') {
        spawnSteamOrCrumb(_mouthPos.x, _mouthPos.y - 0.01, _mouthPos.z + 0.02, true, 0xfde68a);
      }
      if (anim.flair === 'hearts' || Math.random() < 0.45) {
        spawnBurstParticles('heart', 2);
      }
    }

    const em = currentVrm.expressionManager;
    if (em) {
      try {
        const isDrink = food.group === 'drink';
        const blowNow = isBlowPhase || (anim.flair === 'blow_steam' && lift > 0.35 && lift < 0.8);
        const mouthOpen = isBitePhase ? 0.72 : (isChewPhase ? chew * 0.38 : 0);
        em.setValue('aa', (!isDrink && !blowNow) ? mouthOpen : 0);
        em.setValue('oh', (isDrink && (isBitePhase || isChewPhase)) ? (0.48 + chew * 0.22) : (blowNow ? 0.55 : 0));
        em.setValue('happy', anim.flair === 'brainfreeze' && eatElapsed > 1.8 ? 0.0 : (isChewPhase ? 0.94 : 0.62));
        em.setValue('surprised', anim.flair === 'brainfreeze' && eatElapsed > 1.8 ? 0.85 : 0.0);
        if (anim.flair === 'wink') em.setValue('blinkLeft', 0.95);
        else if (anim.flair === 'sleepy') em.setValue('blink', 0.72);
        else em.setValue('blink', isChewPhase ? 0.65 : 0);
      } catch (_) {}
    }

    return true;
  }

  return {
    update,
    FOOD_CATALOG,
    EATING_ANIMATIONS,
  };
}
