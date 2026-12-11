import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from './lib/FBXLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { CHARACTER_SPECS } from './characters.js?v=38';
import { createFightEngine } from './fight_engine.js?v=38';
import { createEatingEngine, FOOD_CATALOG } from './eating_engine.js?v=38';
import { createCozyProps } from './cozy_props.js?v=38';
import { createLifeEngine, AFFECTION_ANIMATIONS, BED_SLEEP_ANIMATIONS, MOOD_SLEEP_BUBBLES } from './life_animations.js?v=38';
import { createToysEngine } from './toys_engine.js?v=38';
import { createWeatherEngine } from './weather_engine.js?v=38';
import { reloadGameData, pickLocalized, getMoodSleepBubble } from './data_loader.js?v=38';
import { setMasterVolume, disposeObject3D } from './audio_bus.js?v=38';
import { MIXAMO_VRM_RIG_MAP as mixamoVRMRigMap, solveArmIK } from './ik_utils.js?v=38';
import { createParticleNode, renderRichText, renderIcon } from './symbols.js?v=38';
import { setLanguage, t } from './i18n.js?v=38';
import { createCustomClipPlayer } from './custom_clip_player.js?v=38';
import { createAnimeStyle } from './anime_style.js?v=38';
import { normalizeAlpha, setFrameDt } from './anim_math.js?v=38';
import { createAnimationDirector, LAYER } from './animation_director.js?v=38';

// ── DOM & WebGL2 Setup ──────────────────────────────────────────
const canvas      = document.getElementById('glCanvas');
const bubbleEl    = document.getElementById('bubble');
const partsEl     = document.getElementById('particles');
const propEl      = document.getElementById('propBadge');
const pomoPillEl  = document.getElementById('pomoPill');
const wakePillEl  = document.getElementById('wakePill');
const fightHudEl  = document.getElementById('fightHud');
const p1NameEl   = document.getElementById('p1Name');
const p2NameEl   = document.getElementById('p2Name');
const p1HpEl     = document.getElementById('p1Hp');
const p2HpEl     = document.getElementById('p2Hp');
const p1TrailEl  = document.getElementById('p1Trail');
const p2TrailEl  = document.getElementById('p2Trail');
const p1SuperEl  = document.getElementById('p1Super');
const p2SuperEl  = document.getElementById('p2Super');
const calloutEl  = document.getElementById('fightCallout');
const comboEl    = document.getElementById('fightCombo');

const renderer = new THREE.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;

let webglContextLost = false;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  webglContextLost = true;
  logStage('WebGL context lost — waiting for restore', true);
}, false);
canvas.addEventListener('webglcontextrestored', () => {
  webglContextLost = false;
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  if (typeof applyVisualTheme === 'function') applyVisualTheme();
  logStage('WebGL context restored cleanly');
}, false);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(26, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 30);
camera.position.set(0, 1.20, 4.78);
camera.lookAt(0, 1.08, 0);

// Studio 4-point anime lighting (Key + Warm Bounce Fill + Crisp Rim + Soft Hemi)
const hemiLight = new THREE.HemisphereLight(0xfffcff, 0xc9c2f0, 1.32);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff9f2, 1.52);
keyLight.position.set(1.8, 3.1, 3.3);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffdff4, 0.52);
fillLight.position.set(-2.0, 0.7, 2.4);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight(0x9ed8ff, 0.88);
rimLight.position.set(-2.1, 2.4, -2.5);
scene.add(rimLight);

// Soft radial shadow disc on ground
const shadowCanvas = document.createElement('canvas');
shadowCanvas.width = 128; shadowCanvas.height = 128;
const sctx = shadowCanvas.getContext('2d');
const grad = sctx.createRadialGradient(64, 64, 4, 64, 64, 60);
grad.addColorStop(0, 'rgba(15, 16, 28, 0.38)');
grad.addColorStop(0.65, 'rgba(15, 16, 28, 0.14)');
grad.addColorStop(1, 'rgba(15, 16, 28, 0)');
sctx.fillStyle = grad;
sctx.fillRect(0, 0, 128, 128);
const shadowTex = new THREE.CanvasTexture(shadowCanvas);
const groundShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1.15, 0.52),
  new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
);
groundShadow.rotation.x = -Math.PI / 2;
groundShadow.position.y = 0.004;
scene.add(groundShadow);

const rootPivot = new THREE.Group();
scene.add(rootPivot);

const opponentPivot = new THREE.Group();
opponentPivot.visible = false;
scene.add(opponentPivot);

let opponentCharId = '';
let opponentVrm = null;
let opponentLoadSeq = 0;
let opponentShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(1.15, 0.52),
  new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
);
opponentShadow.rotation.x = -Math.PI / 2;
opponentShadow.position.y = 0.004;
opponentShadow.visible = false;
scene.add(opponentShadow);

// Fight engine will be initialized after helpers are defined.

const lookAtTarget = new THREE.Object3D();
lookAtTarget.position.set(0, 1.35, 2.5);
scene.add(lookAtTarget);

// ── Loaders & Caches ────────────────────────────────────────────
const gltfLoader = new GLTFLoader();
gltfLoader.register((p) => new VRMLoaderPlugin(p));
gltfLoader.register((p) => new VRMAnimationLoaderPlugin(p));
const fbxLoader = new FBXLoader();
const animeStyle = createAnimeStyle({ THREE });
const director = createAnimationDirector();

let mixamoScene = null;
const mixamoRawClips = {}; // Idle, Walk, Run, Dance
const vrmaRawCache = {};   // Relax, LookAround, Blush, Clapping, Goodbye, Jump, Sleepy, Surprised, Thinking, PeaceSign, RunwayModel, SurpriseWave
let assetsReadyPromise = null;

async function ensureSharedMotionsLoaded() {
  if (assetsReadyPromise) return assetsReadyPromise;
  assetsReadyPromise = (async () => {
    try {
      const xGltf = await gltfLoader.loadAsync('/motions/Xbot.glb');
      mixamoScene = xGltf.scene;
      if (xGltf.animations) {
        for (const clip of xGltf.animations) {
          const n = (clip.name || '').toLowerCase();
          if (n === 'idle') mixamoRawClips.idle = clip;
          else if (n === 'walk') mixamoRawClips.walk = clip;
          else if (n === 'run') mixamoRawClips.run = clip;
          else if (n === 'agree') mixamoRawClips.agree = clip;
          else if (n === 'headshake') mixamoRawClips.headshake = clip;
          else if (n === 'sad_pose') mixamoRawClips.sad_pose = clip;
          else if (n === 'sneak_pose') mixamoRawClips.sneak_pose = clip;
        }
      }
      if (!mixamoRawClips.idle && xGltf.animations?.length) mixamoRawClips.idle = xGltf.animations[0];
      if (!mixamoRawClips.walk && xGltf.animations?.length > 1) mixamoRawClips.walk = xGltf.animations[1];
      if (!mixamoRawClips.run) mixamoRawClips.run = mixamoRawClips.walk;
    } catch (e) {
      console.warn('Xbot.glb load error:', e);
    }

    try {
      const mGltf = await gltfLoader.loadAsync('/motions/Michelle.glb');
      if (mGltf.animations?.length) {
        mixamoRawClips.dance = mGltf.animations[0];
        mixamoRawClips.danceScene = mGltf.scene;
      }
    } catch (e) {}

    const vrmaNames = [
      'PeaceSign', 'RunwayModel', 'SurpriseWave', 'FingerGun', 'Showcase', 'Warmup', 'Ceaser',
      'Blush', 'Clapping', 'Goodbye', 'Jump', 'LookAround', 'Relax', 'Sleepy', 'Surprised', 'Thinking',
    ];
    await Promise.all(vrmaNames.map(async (name) => {
      try {
        const g = await gltfLoader.loadAsync(`/motions/${name}.vrma`);
        const anim = g.userData?.vrmAnimations?.[0];
        if (anim) vrmaRawCache[name] = anim;
      } catch (e) {
        // Optional motion clip
      }
    }));
  })();
  return assetsReadyPromise;
}

function retargetMixamoClip(clip, vrm, srcScene = mixamoScene) {
  if (!clip || !srcScene || !vrm) return null;
  srcScene.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.pose(); });
  srcScene.updateMatrixWorld(true);

  const tracks = [];
  const restRotationInverse = new THREE.Quaternion();
  const parentRestWorldRotation = new THREE.Quaternion();
  const q = new THREE.Quaternion();

  const motionHips = srcScene.getObjectByName('mixamorigHips') || srcScene.getObjectByName('mixamorig:Hips');
  const motionHipsHeight = motionHips ? Math.abs(motionHips.position.y) : 100;
  const vrmHipsY = vrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
  const hipsScale = motionHipsHeight > 0.001 ? (vrmHipsY / motionHipsHeight) : 0.01;
  const isVRM0 = (vrm.meta?.metaVersion === '0');

  for (const track of clip.tracks) {
    const parts = track.name.split('.');
    const rawNodeName = parts[0];
    const prop = parts[1];
    const clean = rawNodeName.replace(':', '');
    const vrmBoneName = mixamoVRMRigMap[clean];
    if (!vrmBoneName) continue;

    const vrmNode = vrm.humanoid?.getNormalizedBoneNode(vrmBoneName);
    const mixNode = srcScene.getObjectByName(rawNodeName) || srcScene.getObjectByName(clean);
    if (!vrmNode || !mixNode || !mixNode.parent) continue;

    mixNode.getWorldQuaternion(restRotationInverse).invert();
    mixNode.parent.getWorldQuaternion(parentRestWorldRotation);

    if (track instanceof THREE.QuaternionKeyframeTrack && prop === 'quaternion') {
      const vals = new Float32Array(track.values.length);
      for (let i = 0; i < track.values.length; i += 4) {
        q.fromArray(track.values, i);
        q.premultiply(parentRestWorldRotation).multiply(restRotationInverse);
        if (isVRM0) { q.x = -q.x; q.z = -q.z; }
        q.toArray(vals, i);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${vrmNode.name}.quaternion`, track.times, vals));
    } else if (track instanceof THREE.VectorKeyframeTrack && prop === 'position' && vrmBoneName === 'hips') {
      const refY = track.values.length >= 2 ? Math.abs(track.values[1]) : 0;
      const safeScale = refY > 0.01 ? (vrmHipsY / refY) : hipsScale;
      const vals = new Float32Array(track.values.length);
      for (let i = 0; i < track.values.length; i += 3) {
        vals[i] = 0;
        vals[i + 1] = track.values[i + 1] * safeScale;
        vals[i + 2] = 0;
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${vrmNode.name}.position`, track.times, vals));
    }
  }
  return new THREE.AnimationClip(clip.name + '_vrm', clip.duration, tracks);
}

function normalizeVrmaHips(clip, vrm) {
  if (!clip) return clip;
  const vrmHipsY = vrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
  for (const track of clip.tracks) {
    if (track.name.endsWith('.position')) {
      const vals = track.values;
      let sumY = 0, cnt = 0;
      for (let i = 1; i < vals.length; i += 3) { sumY += Math.abs(vals[i]); cnt++; }
      const meanY = cnt > 0 ? (sumY / cnt) : 0;
      const scaleY = meanY > 0.01 ? (vrmHipsY / meanY) : 1.0;
      for (let i = 0; i < vals.length; i += 3) {
        vals[i] = 0;
        vals[i + 1] = vals[i + 1] * scaleY;
        vals[i + 2] = 0;
      }
    }
  }
  return clip;
}

// Outfit cloth hue override (settings "outfitHue"): re-colors cloth/tops/bottoms/
// shoes materials of the current VRM without touching skin/face/hair.
function applyOutfitHue(vrm, spec, hue) {
  if (!vrm?.scene) return;
  vrm.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      const n = (m.name || '').toUpperCase();
      if (n.includes('SKIN') || n.includes('FACE') || n.includes('EYE') || n.includes('HAIR') || n.includes('MOUTH')) continue;
      if (!(n.includes('CLOTH') || n.includes('TOPS') || n.includes('BOTTOMS') || n.includes('SHOES') || n.includes('OUTFIT'))) continue;
      if (!m.color) continue;
      if (hue >= 0) {
        const c = new THREE.Color();
        c.setHSL((hue % 360) / 360, 0.62, 0.52);
        m.color.copy(c);
        if (m.shadeColorFactor) m.shadeColorFactor.copy(c).multiplyScalar(0.62);
      } else if (spec?.clothTint) {
        m.color.setHex(spec.clothTint);
        if (m.shadeColorFactor) m.shadeColorFactor.setHex(spec.clothTint).multiplyScalar(0.65);
      }
    }
  });
}

function styleVrmMaterials(vrm, spec) {
  if (!spec || (!spec.hairTint && !spec.irisTint && !spec.clothTint)) return;
  vrm.scene.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      const n = (m.name || '').toUpperCase();
      // NEVER touch SKIN, FACE, EYELINE, EYELASH, EYEWHITE, MOUTH!
      if (n.includes('SKIN') || n.includes('FACE') || n.includes('EYEWHITE') || n.includes('HIGHLIGHT')) continue;
      if (spec.hairTint && n.includes('HAIR')) {
        if (m.color) m.color.setHex(spec.hairTint);
        if (m.shadeColorFactor) m.shadeColorFactor.setHex(spec.hairTint).multiplyScalar(0.62);
      } else if (spec.irisTint && n.includes('EYEIRIS')) {
        if (m.color) m.color.setHex(spec.irisTint);
      } else if (spec.clothTint && (n.includes('CLOTH') || n.includes('TOPS') || n.includes('BOTTOMS') || n.includes('SHOES'))) {
        if (m.color) m.color.setHex(spec.clothTint);
        if (m.shadeColorFactor) m.shadeColorFactor.setHex(spec.clothTint).multiplyScalar(0.65);
      }
    }
  });
}

function attachNekoGear(vrm, spec) {
  const fwdZ = (vrm.meta?.metaVersion === '0') ? -1 : 1;
  const headBone = vrm.humanoid?.getRawBoneNode('head');
  const chestBone = vrm.humanoid?.getRawBoneNode('chest') || vrm.humanoid?.getRawBoneNode('upperChest');
  const hipsBone = vrm.humanoid?.getRawBoneNode('hips');
  const pals = {
    white: { o: 0xf7f6ff, i: 0xff9ebb },
    black: { o: 0x221d2a, i: 0xe6497a },
    cyber: { o: 0x1e2538, i: 0x00eeff },
    amber: { o: 0xf59e56, i: 0xffc8c0 },
    pink:  { o: 0xffb8d2, i: 0xff5e95 },
    devil: { o: 0x2a1020, i: 0xff2a55 },
  };
  const tailSegs = [];
  const tailFans = [];
  const wingMeshes = [];
  let haloMesh = null;

  if (headBone && spec.ears && pals[spec.ears]) {
    const pal = pals[spec.ears];
    for (const sgn of [-1, 1]) {
      const g = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.125, 16), new THREE.MeshToonMaterial({ color: pal.o }));
      outer.scale.set(1, 1, 0.55); outer.position.y = 0.058;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.088, 12), new THREE.MeshBasicMaterial({ color: pal.i }));
      inner.scale.set(1, 1, 0.35); inner.position.set(0, 0.054, 0.017 * fwdZ);
      g.add(outer, inner);
      g.position.set(sgn * 0.075, 0.135, 0.01 * fwdZ);
      g.rotation.set(0.08 * fwdZ, sgn * 0.1 * fwdZ, -sgn * 0.36);
      headBone.add(g);
    }
  }

  // Neon Cyber Cat-Ear Headphones
  if (headBone && spec.cyberEars) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.013, 10, 28, Math.PI), new THREE.MeshStandardMaterial({ color: 0x161b2e, metalness: 0.65, roughness: 0.25 }));
    band.position.set(0, 0.072, 0);
    headBone.add(band);
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7, roughness: 0.25 });
    for (const sgn of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.025, 18), shellMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sgn * 0.118, 0.042, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.005, 8, 20), glowMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.set(sgn * 0.131, 0.042, 0);
      const ear = new THREE.Group();
      const eo = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.105, 4), shellMat);
      eo.scale.set(1, 1, 0.5); eo.position.y = 0.052;
      const ei = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.068, 4), glowMat);
      ei.scale.set(1, 1, 0.35); ei.position.set(0, 0.048, 0.014 * fwdZ);
      ear.add(eo, ei);
      ear.position.set(sgn * 0.078, 0.155, 0);
      ear.rotation.z = -sgn * 0.34;
      headBone.add(cup, ring, ear);
    }
  }

  // Bunny Girl Ears + Fluffy Tail
  if (headBone && spec.bunny) {
    const earMat = new THREE.MeshToonMaterial({ color: 0x181822 });
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xff85b3 });
    for (const sgn of [-1, 1]) {
      const g = new THREE.Group();
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.22, 8, 12), earMat);
      ear.scale.set(1.0, 1.0, 0.45);
      ear.position.y = 0.12;
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.16, 6, 10), innerMat);
      inner.scale.set(1.0, 1.0, 0.35);
      inner.position.set(0, 0.12, 0.012 * fwdZ);
      g.add(ear, inner);
      g.position.set(sgn * 0.065, 0.14, 0.0);
      g.rotation.set(-0.1 * fwdZ, 0, -sgn * (sgn === 1 ? 0.22 : 0.12));
      headBone.add(g);
    }
    if (hipsBone) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 14), new THREE.MeshToonMaterial({ color: 0xffffff }));
      puff.position.set(0, 0.02, -0.11 * fwdZ);
      hipsBone.add(puff);
    }
  }

  // Succubus Horns
  if (headBone && spec.horns) {
    const hMat = new THREE.MeshToonMaterial({ color: 0x3b1228 });
    for (const sgn of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.13, 12), hMat);
      horn.position.set(sgn * 0.075, 0.145, 0.03 * fwdZ);
      horn.rotation.set(0.35 * fwdZ, 0, -sgn * 0.48);
      headBone.add(horn);
    }
  }

  // Curved Dragon Horns with Metallic Crimson/Gold Sheen
  if (headBone && spec.dragonHorns) {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x241322, metalness: 0.55, roughness: 0.28, emissive: 0x4c0519, emissiveIntensity: 0.35 });
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xfb7185, emissiveIntensity: 0.65, roughness: 0.2 });
    for (const sgn of [-1, 1]) {
      const hg = new THREE.Group();
      const seg1 = new THREE.Mesh(new THREE.ConeGeometry(0.030, 0.12, 12), baseMat);
      seg1.position.y = 0.055;
      const seg2 = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.11, 10), tipMat);
      seg2.position.set(sgn * 0.018, 0.135, -0.02 * fwdZ);
      seg2.rotation.set(-0.35 * fwdZ, 0, -sgn * 0.30);
      hg.add(seg1, seg2);
      hg.position.set(sgn * 0.082, 0.138, 0.015 * fwdZ);
      hg.rotation.set(-0.18 * fwdZ, 0, -sgn * 0.56);
      headBone.add(hg);
    }
  }

  // Pointed Elf Ears (Frieren)
  if (headBone && spec.elfEars) {
    const eMat = new THREE.MeshToonMaterial({ color: 0xffe0cc });
    for (const sgn of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.12, 10), eMat);
      ear.scale.set(0.6, 1.0, 0.45);
      ear.position.set(sgn * 0.125, 0.055, 0.0);
      ear.rotation.set(0, 0, -sgn * 1.28);
      headBone.add(ear);
    }
  }

  // Idol Headset (Miku)
  if (headBone && spec.headset) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 10, 28, Math.PI), new THREE.MeshToonMaterial({ color: 0x1e2230 }));
    band.position.set(0, 0.07, 0);
    headBone.add(band);
    for (const sgn of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.024, 16), new THREE.MeshBasicMaterial({ color: 0x18e0cf }));
      cup.rotation.z = Math.PI / 2;
      cup.position.set(sgn * 0.115, 0.04, 0);
      headBone.add(cup);
    }
  }

  // Oni Horns (Zero Two)
  if (headBone && spec.oniHorns) {
    const oMat = new THREE.MeshToonMaterial({ color: 0xff2a55 });
    for (const sgn of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.11, 12), oMat);
      horn.position.set(sgn * 0.068, 0.145, 0.03 * fwdZ);
      horn.rotation.set(0.28 * fwdZ, 0, -sgn * 0.35);
      headBone.add(horn);
    }
  }

  // Glowing Angel Halo (Animated Floating)
  if (headBone && spec.halo) {
    haloMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.118, 0.011, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0xffe46b })
    );
    haloMesh.rotation.x = Math.PI / 2;
    haloMesh.position.set(0, 0.235, 0);
    headBone.add(haloMesh);
  }

  // Sculpted Crystal Tiara / Crown
  if (headBone && spec.crystalCrown) {
    const cg = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.82, roughness: 0.2, emissive: 0xca8a04, emissiveIntensity: 0.22 });
    const gemMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.72, roughness: 0.15, metalness: 0.2 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.008, 8, 24), goldMat);
    band.rotation.x = Math.PI / 2;
    cg.add(band);
    for (let i = -2; i <= 2; i++) {
      const ang = i * 0.44;
      const h = i === 0 ? 0.056 : (Math.abs(i) === 1 ? 0.042 : 0.030);
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(0.013, 0), i === 0 ? gemMat : goldMat);
      spire.scale.set(0.85, h / 0.024, 0.65);
      spire.position.set(Math.sin(ang) * 0.068, h * 0.48, Math.cos(ang) * 0.068 * fwdZ);
      cg.add(spire);
    }
    cg.position.set(0, 0.175, 0.012 * fwdZ);
    headBone.add(cg);
  }

  // Pastel Sakura Flower Crown
  if (headBone && spec.flowerCrown) {
    const fg = new THREE.Group();
    const vineMat = new THREE.MeshToonMaterial({ color: 0x4ade80 });
    const vine = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.009, 8, 28), vineMat);
    vine.rotation.x = Math.PI / 2;
    fg.add(vine);
    const petalCols = [0xffa8d5, 0xfde047, 0xf9a8d4, 0xc4b5fd, 0xffd1e8];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), new THREE.MeshToonMaterial({ color: petalCols[i % petalCols.length] }));
      bl.scale.set(1.15, 0.65, 1.15);
      bl.position.set(Math.cos(a) * 0.106, 0.008, Math.sin(a) * 0.106);
      fg.add(bl);
    }
    fg.position.set(0, 0.145, 0.01 * fwdZ);
    fg.rotation.x = -0.14 * fwdZ;
    headBone.add(fg);
  }

  // Stylized Side-Worn Kitsune Mask
  if (headBone && spec.kitsuneMask) {
    const mg = new THREE.Group();
    const maskWhite = new THREE.MeshToonMaterial({ color: 0xfffafa });
    const maskRed = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const face = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.092, 6), maskWhite);
    face.scale.set(0.95, 1, 0.36);
    face.rotation.z = Math.PI;
    const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.008, 0.026), maskRed);
    stripeL.position.set(-0.022, 0.01, 0.01 * fwdZ);
    stripeL.rotation.z = 0.25;
    const stripeR = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.008, 0.026), maskRed);
    stripeR.position.set(0.022, 0.01, 0.01 * fwdZ);
    stripeR.rotation.z = -0.25;
    for (const sgn of [-1, 1]) {
      const me = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.044, 6), maskWhite);
      me.position.set(sgn * 0.028, 0.056, 0);
      me.rotation.z = -sgn * 0.22;
      mg.add(me);
    }
    mg.add(face, stripeL, stripeR);
    mg.position.set(0.095, 0.115, 0.03 * fwdZ);
    mg.rotation.set(-0.18 * fwdZ, 0.65 * fwdZ, -0.32);
    headBone.add(mg);
  }

  // Cyber Visor
  if (headBone && spec.visor) {
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.112, 0.112, 0.038, 24, 1, true, -0.7, 1.4),
      new THREE.MeshBasicMaterial({ color: 0x00eeff, transparent: true, opacity: 0.58, side: THREE.DoubleSide })
    );
    visor.position.set(0, 0.045, 0.01 * fwdZ);
    if (fwdZ < 0) visor.rotation.y = Math.PI;
    headBone.add(visor);
  }

  // Sculpted Animated Wings (Angel / Demon / Iridescent Butterfly / Cyber Hologram)
  if (chestBone && spec.wings) {
    const wKind = spec.wings;
    if (wKind === 'butterfly') {
      const upperShape = new THREE.Shape();
      upperShape.moveTo(0, 0);
      upperShape.bezierCurveTo(0.15, 0.26, 0.42, 0.28, 0.38, 0.05);
      upperShape.bezierCurveTo(0.32, -0.04, 0.14, -0.05, 0, 0);
      const lowerShape = new THREE.Shape();
      lowerShape.moveTo(0, -0.02);
      lowerShape.bezierCurveTo(0.18, -0.03, 0.30, -0.20, 0.18, -0.28);
      lowerShape.bezierCurveTo(0.08, -0.26, 0.02, -0.14, 0, -0.02);
      const uGeo = new THREE.ShapeGeometry(upperShape, 14);
      const lGeo = new THREE.ShapeGeometry(lowerShape, 12);
      const uMat = new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xc026d3, emissiveIntensity: 0.42, transparent: true, opacity: 0.82, side: THREE.DoubleSide, roughness: 0.25 });
      const lMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.38, transparent: true, opacity: 0.78, side: THREE.DoubleSide, roughness: 0.25 });
      for (const sgn of [-1, 1]) {
        const wg = new THREE.Group();
        wg.add(new THREE.Mesh(uGeo, uMat), new THREE.Mesh(lGeo, lMat));
        wg.scale.set(sgn, 1, 1);
        wg.position.set(sgn * 0.05, 0.09, -0.10 * fwdZ);
        const baseRotY = -sgn * 0.32 * fwdZ;
        wg.rotation.set(0.08 * fwdZ, baseRotY, sgn * 0.06);
        chestBone.add(wg);
        wingMeshes.push({ mesh: wg, sgn, baseRotY, speed: 4.8, amp: 0.22 });
      }
    } else if (wKind === 'cyber') {
      const bladeMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.62, side: THREE.DoubleSide });
      const accentMat = new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
      for (const sgn of [-1, 1]) {
        const wg = new THREE.Group();
        for (let b = 0; b < 3; b++) {
          const blade = new THREE.Mesh(new THREE.PlaneGeometry(0.30 - b * 0.05, 0.048), b === 1 ? accentMat : bladeMat);
          blade.position.set(0.18 - b * 0.02, 0.14 - b * 0.085, 0);
          blade.rotation.z = 0.22 - b * 0.24;
          wg.add(blade);
        }
        wg.scale.set(sgn, 1, 1);
        wg.position.set(sgn * 0.06, 0.07, -0.11 * fwdZ);
        const baseRotY = -sgn * 0.36 * fwdZ;
        wg.rotation.set(0.06 * fwdZ, baseRotY, 0);
        chestBone.add(wg);
        wingMeshes.push({ mesh: wg, sgn, baseRotY, speed: 3.4, amp: 0.12 });
      }
    } else {
      const isAngel = (wKind === 'angel');
      const wShape = new THREE.Shape();
      wShape.moveTo(0, 0.02);
      wShape.quadraticCurveTo(0.18, 0.26, 0.40, 0.19);
      wShape.quadraticCurveTo(0.34, 0.04, 0.30, -0.04);
      wShape.quadraticCurveTo(0.22, -0.01, 0.17, -0.11);
      wShape.quadraticCurveTo(0.10, -0.04, 0.03, -0.13);
      wShape.closePath();
      const wGeo = new THREE.ShapeGeometry(wShape, 14);
      const wMat = isAngel
        ? new THREE.MeshStandardMaterial({ color: 0xfefeff, emissive: 0xe0f2fe, emissiveIntensity: 0.25, roughness: 0.35, side: THREE.DoubleSide })
        : new THREE.MeshStandardMaterial({ color: 0x260d1c, emissive: 0x4c0519, emissiveIntensity: 0.22, roughness: 0.42, side: THREE.DoubleSide });
      for (const sgn of [-1, 1]) {
        const wing = new THREE.Mesh(wGeo, wMat);
        wing.scale.set(sgn, 1, 1);
        wing.position.set(sgn * 0.06, 0.08, -0.11 * fwdZ);
        const baseRotY = -sgn * 0.35 * fwdZ;
        wing.rotation.set(0.12 * fwdZ, baseRotY, sgn * 0.08);
        chestBone.add(wing);
        wingMeshes.push({ mesh: wing, sgn, baseRotY, speed: isAngel ? 2.4 : 3.0, amp: 0.14 });
      }
    }
  }

  if (headBone && spec.hat === 'maid') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.015, 10, 28, Math.PI), new THREE.MeshToonMaterial({ color: 0xffffff }));
    band.position.set(0, 0.075, 0.015 * fwdZ); band.rotation.x = -0.25 * fwdZ;
    headBone.add(band);
  } else if (headBone && spec.hat === 'witch') {
    const hg = new THREE.Group();
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.014, 28), new THREE.MeshToonMaterial({ color: 0x3b1d68 }));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.25, 24), new THREE.MeshToonMaterial({ color: 0x452475 }));
    cone.position.y = 0.125; cone.rotation.z = -0.14;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.114, 0.024, 24), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    rib.position.y = 0.02;
    const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    buckle.position.set(0, 0.024, 0.115 * fwdZ);
    hg.add(brim, cone, rib, buckle);
    hg.position.set(0, 0.155, 0); hg.rotation.set(-0.12 * fwdZ, 0, 0.08);
    headBone.add(hg);
  } else if (headBone && spec.hat === 'crown') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffcc22, roughness: 0.22, metalness: 0.78 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.048, 8), gold);
    base.position.set(0, 0.175, 0.01 * fwdZ);
    headBone.add(base);
  }

  // Fluffy Multi-Tail Kitsune Fan (5 graceful layered tails)
  if (hipsBone && spec.multiTail && pals[spec.multiTail]) {
    const pal = pals[spec.multiTail];
    const tmat = new THREE.MeshToonMaterial({ color: pal.o });
    const tipMat = new THREE.MeshToonMaterial({ color: pal.i });
    const fanAngles = [-0.68, -0.34, 0, 0.34, 0.68];
    for (let f = 0; f < fanAngles.length; f++) {
      const segs = [];
      let parent = new THREE.Group();
      parent.position.set(Math.sin(fanAngles[f]) * 0.04, 0.03, -0.095 * fwdZ);
      parent.rotation.set(-0.62 * fwdZ, fanAngles[f] * 0.5, fanAngles[f] * 0.78);
      hipsBone.add(parent);
      for (let i = 0; i < 5; i++) {
        const seg = new THREE.Group();
        const r = (i < 2 ? 0.034 : 0.042 * (1 - (i - 1) * 0.18));
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(Math.max(0.014, r), 0.072, 6, 10), i === 4 ? tipMat : tmat);
        m.position.y = 0.042;
        seg.add(m);
        if (i > 0) seg.position.y = 0.068;
        parent.add(seg);
        segs.push(seg);
        parent = seg;
      }
      tailFans.push({ segs, phaseOffset: f * 0.85 });
    }
  } else if (hipsBone && spec.tail && pals[spec.tail]) {
    const pal = pals[spec.tail];
    const tmat = new THREE.MeshToonMaterial({ color: pal.o });
    let parent = new THREE.Group();
    parent.position.set(0, 0.02, -0.09 * fwdZ);
    parent.rotation.x = -0.65 * fwdZ;
    hipsBone.add(parent);
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.024 * (1 - i * 0.07), 0.062, 6, 10), tmat);
      m.position.y = 0.04;
      seg.add(m);
      if (i > 0) seg.position.y = 0.065;
      parent.add(seg);
      tailSegs.push(seg);
      parent = seg;
    }
  }
  return { tailSegs, tailFans, wingMeshes, haloMesh, fwdZ };
}

// ── Active Character State ──────────────────────────────────────
let currentCharId = '';
let currentModel = null;
let currentVrm = null;
let currentMixer = null;
let currentActions = {};
let activeAction = null;
let activeClipKey = '';
let currentTailSegs = [];
let currentTailFans = [];
let currentWingMeshes = [];
let currentHaloMesh = null;
let modelForwardYaw = 0; // VRM0 faces -Z (+PI to face camera), VRM1 faces +Z (0)
let targetYaw = 0;
let currentYaw = 0;
let smoothCurNX = 0;
let smoothCurNY = 0;
let turnLeadHead = 0;
let accelPitchSmooth = 0;
let loadSeq = 0;
let isLoadingChar = false;
let queuedCharId = '';
let lazyRetargetRaf = 0;

// ── URL Parameters & Interactive 3D Preview State ───────────────
const urlParams = new URLSearchParams(location.search);
const urlChar = urlParams.get('char');
const isPreviewMode = urlParams.get('preview') === '1';
let previewYaw = 0;
let previewZoomZ = 3.85;
let previewTargetZoomZ = 3.85;
let previewDragging = false;
let previewLastX = 0;
let previewLockedIdle = 'auto';

// ── Engine / C++ Synced State ───────────────────────────────────
const state = {
  nekoState: 'idle',
  isDragging: false,
  isFalling: false,
  isFastRun: false,
  vx: 0,
  vy: 0,
  cursorX: -1,
  cursorY: -1,
  winW: window.innerWidth,
  winH: window.innerHeight,
  showShadow: true,
  opacity: 1.0,
  colorTheme: 0,
  isDarkMode: true,
  bubbleText: '',
  prop: '',
  foodIdx: 0,
  eatAnimIdx: -1,
  affectionIdx: 0,
  sleepIdx: 0,
  isBedWaking: false,
  happiness: 85,
  activeAura: 0,
  activeGear: 0,
  royalBedEnabled: true,
  unlockedMask: 0,
  volume: 50,
  language: 'tr',
  activeToy: 0,
  pomodoroMode: 0,
  pomodoroPaused: false,
  pomodoroRemainSec: 1500,
  weatherMode: 0,
  timeLighting: true,
  customAccMask: 0,
  customTintHex: '',
  cameraPreset: 0,
  outfitHue: -1,
  bondLevel: 1,
  musicMode: false,
  audioPeak: 0,
  batterySaverActive: false,
  ecchiMode: false,
  animeOutline: false,
  nsfw: { enabled: false, hidden: false, ageConfirmed: false, intensity: 0 },
};
let lastAppliedOpacity = -1;
let lastAppliedDarkMode = null;
let lastAppliedProp = '';
let lastAppliedVolume = -1;
let lastAppliedAccMask = -1;
let lastAppliedAccChar = '';
let atelierGroup = null;
let atelierWings = [];
let atelierTails = [];
let hasCompletedFirstLoad = false;

let lastHoverOver = false;
let blinkTimer = 2.0;
let blinkPhase = 0;

function disposeCurrentModel() {
  if (currentModel) animeStyle.remove(currentModel);
  if (atelierGroup?.userData?.cleanup) {
    atelierGroup.userData.cleanup();
  }
  atelierGroup = null;
  atelierWings = [];
  atelierTails = [];
  lastAppliedAccChar = '';
  if (currentMixer) {
    currentMixer.stopAllAction();
    currentMixer = null;
  }
  currentActions = {};
  activeAction = null;
  activeClipKey = '';
  currentTailSegs = [];
  currentTailFans = [];
  currentWingMeshes = [];
  currentHaloMesh = null;
  if (currentVrm) {
    VRMUtils.deepDispose(currentVrm.scene);
    rootPivot.remove(currentVrm.scene);
    currentVrm = null;
    currentModel = null;
  } else if (currentModel) {
    rootPivot.remove(currentModel);
    disposeObject3D(currentModel);
    currentModel = null;
  }
}

function disposeOpponentModel() {
  opponentCharId = '';
  if (opponentVrm) {
    VRMUtils.deepDispose(opponentVrm.scene);
    opponentPivot.remove(opponentVrm.scene);
    opponentVrm = null;
  }
  while (opponentPivot.children.length > 0) {
    const ch = opponentPivot.children[0];
    opponentPivot.remove(ch);
    disposeObject3D(ch);
  }
}

function logStage(msg, isError = false) {
  if (isError) {
    console.error('[SoraMate3D]', msg);
    if (window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'log', msg: String(msg) });
    }
  }
}
window.addEventListener('error', (e) => logStage('WIN_ERR: ' + e.message, true));
window.addEventListener('unhandledrejection', (e) => logStage('REJ: ' + e.reason, true));

async function loadCharacter(charId) {
  if (!charId) return;
  if (charId === currentCharId && !isLoadingChar) return;
  if (isLoadingChar) {
    // Single-flight queue: never run concurrent 16 MB GLTF parses on main thread!
    queuedCharId = charId;
    return;
  }

  isLoadingChar = true;
  queuedCharId = '';
  const seq = ++loadSeq;
  if (lazyRetargetRaf) {
    cancelAnimationFrame(lazyRetargetRaf);
    lazyRetargetRaf = 0;
  }

  let url = '';
  let spec = CHARACTER_SPECS[charId];
  if (spec) {
    url = `/models/${spec.file}`;
  } else if (charId.startsWith('vrm:')) {
    url = `/custom/${encodeURIComponent(charId.slice(4))}`;
    spec = { type: 'vrm', scaleH: 1.48 };
  } else {
    spec = CHARACTER_SPECS.maid_neko;
    url = `/models/${spec.file}`;
  }

  try {
    await ensureSharedMotionsLoaded();
    if (seq !== loadSeq || (queuedCharId && queuedCharId !== charId)) return;

    // Keep previous character smoothly visible while loading next binary from disk
    const gltf = await gltfLoader.loadAsync(url);
    // Yield 1 animation frame before swapping so UI stays responsive at 60 FPS
    await new Promise((resolve) => requestAnimationFrame(resolve));

    if (seq !== loadSeq || (queuedCharId && queuedCharId !== charId)) {
      if (gltf.userData?.vrm) VRMUtils.deepDispose(gltf.userData.vrm.scene);
      else if (gltf.scene) disposeObject3D(gltf.scene);
      return;
    }

    if (typeof customClipPlayer !== 'undefined' && customClipPlayer?.stop) {
      try { customClipPlayer.stop(); } catch (_) {}
    }
    disposeCurrentModel();
    currentCharId = charId;

    const vrm = gltf.userData?.vrm || null;
    if (vrm) {
      // Skip removeUnnecessaryVertices/Joints which stall the CPU for 500-1500ms on switch!
      VRMUtils.rotateVRM0(vrm);
      vrm.scene.traverse((obj) => { obj.frustumCulled = false; });

      // Normalize height using humanoid head & leftFoot bones (exact & immune to huge SkinnedMesh bounds)
      vrm.scene.position.set(0, 0, 0);
      vrm.scene.scale.set(1, 1, 1);
      vrm.scene.updateMatrixWorld(true);
      const headNode = vrm.humanoid?.getRawBoneNode('head');
      const footNode = vrm.humanoid?.getRawBoneNode('leftFoot');
      if (headNode && footNode) {
        const hp = new THREE.Vector3(), fp = new THREE.Vector3();
        headNode.getWorldPosition(hp);
        footNode.getWorldPosition(fp);
        const rawH = Math.max(0.4, (hp.y - fp.y) + 0.28);
        const scale = (spec.scaleH || 1.48) / rawH;
        vrm.scene.scale.setScalar(scale);
        vrm.scene.updateMatrixWorld(true);
        footNode.getWorldPosition(fp);
        vrm.scene.position.set(0, -fp.y + 0.06, 0);
      } else {
        const box = new THREE.Box3().setFromObject(vrm.scene);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = (spec.scaleH || 1.48) / Math.max(0.2, size.y);
        vrm.scene.scale.setScalar(scale);
        vrm.scene.updateMatrixWorld(true);
        const box2 = new THREE.Box3().setFromObject(vrm.scene);
        vrm.scene.position.y -= box2.min.y;
      }

      modelForwardYaw = 0;
      if (!isPreviewMode) {
        currentYaw = 0;
        rootPivot.rotation.y = 0;
      }

      styleVrmMaterials(vrm, spec);
      if (state.outfitHue >= 0) applyOutfitHue(vrm, spec, state.outfitHue);
      const gear = attachNekoGear(vrm, spec);
      currentTailSegs = gear.tailSegs;
      currentTailFans = gear.tailFans || [];
      currentWingMeshes = gear.wingMeshes || [];
      currentHaloMesh = gear.haloMesh || null;

      if (vrm.lookAt) vrm.lookAt.target = lookAtTarget;

      currentVrm = vrm;
      currentModel = vrm.scene;
      rootPivot.add(vrm.scene);

      // Build AnimationMixer & bind ONLY critical clips (idle + walk) synchronously (<15ms)!
      currentMixer = new THREE.AnimationMixer(vrm.scene);
      currentMixer.addEventListener('finished', () => {
        if (director.isActive(LAYER.EMOTE)) {
          director.notifyFinished(LAYER.EMOTE);
          idleEmoteHoldTimer = 0;
          playClip('idle', 0.65, 1.0);
        }
      });
      const addClip = (key, clip) => {
        if (!clip || !currentMixer || vrm !== currentVrm) return;
        const act = currentMixer.clipAction(clip);
        currentActions[key] = act;
      };

      if (mixamoRawClips.idle) addClip('idle', retargetMixamoClip(mixamoRawClips.idle, vrm, mixamoScene));
      if (mixamoRawClips.walk) addClip('walk', retargetMixamoClip(mixamoRawClips.walk, vrm, mixamoScene));

      if (!isPreviewMode || previewLockedIdle === 'auto') {
        idleVarietyClip = 'idle';
        idleEmoteHoldTimer = 0;
      }
      playClip('idle', 0);

      // Lazily retarget all remaining 20+ Mixamo & VRMA clips (1 clip per animation frame, zero UI freeze!)
      const retargetTasks = [];
      if (mixamoRawClips.run)        retargetTasks.push(() => addClip('run',        retargetMixamoClip(mixamoRawClips.run, vrm, mixamoScene)));
      if (mixamoRawClips.agree)      retargetTasks.push(() => addClip('agree',      retargetMixamoClip(mixamoRawClips.agree, vrm, mixamoScene)));
      if (mixamoRawClips.headshake)  retargetTasks.push(() => addClip('headshake',  retargetMixamoClip(mixamoRawClips.headshake, vrm, mixamoScene)));
      if (mixamoRawClips.sad_pose)   retargetTasks.push(() => addClip('sad_pose',   retargetMixamoClip(mixamoRawClips.sad_pose, vrm, mixamoScene)));
      if (mixamoRawClips.sneak_pose) retargetTasks.push(() => addClip('sneak_pose', retargetMixamoClip(mixamoRawClips.sneak_pose, vrm, mixamoScene)));
      if (mixamoRawClips.dance)      retargetTasks.push(() => addClip('dance',      retargetMixamoClip(mixamoRawClips.dance, vrm, mixamoRawClips.danceScene || mixamoScene)));

      for (const [k, anim] of Object.entries(vrmaRawCache)) {
        const lowerK = k.toLowerCase();
        retargetTasks.push(() => {
          try {
            const clip = normalizeVrmaHips(createVRMAnimationClip(anim, vrm), vrm);
            addClip(lowerK, clip);
            if (isPreviewMode && previewLockedIdle === lowerK && currentActions[lowerK]) {
              playClip(lowerK, 0.35, 0.96);
            }
          } catch (e) {}
        });
      }

      let taskIdx = 0;
      const pumpRetarget = () => {
        if (seq !== loadSeq || vrm !== currentVrm) {
          lazyRetargetRaf = 0;
          return;
        }
        if (taskIdx < retargetTasks.length) {
          retargetTasks[taskIdx++]();
          lazyRetargetRaf = requestAnimationFrame(pumpRetarget);
        } else {
          lazyRetargetRaf = 0;
          if (!isPreviewMode && hasCompletedFirstLoad && state.nekoState === 'idle' && !fightEngine.active) {
            const entranceClips = state.ecchiMode
              ? ['blush', 'runwaymodel', 'showcase', 'peacesign', 'fingergun']
              : ['showcase', 'peacesign', 'surprisewave', 'fingergun'];
            const availEnt = entranceClips.filter((k) => currentActions[k]);
            if (availEnt.length > 0) {
              idleVarietyClip = availEnt[Math.floor(Math.random() * availEnt.length)];
              idleEmoteHoldTimer = 3.2;
              playClip(idleVarietyClip, 0.25, 1.0);
            }
          }
        }
      };
      lazyRetargetRaf = requestAnimationFrame(pumpRetarget);
    } else {
      // Rigged 3D Animal GLB
      const obj = gltf.scene;
      if (spec.tint) {
        obj.traverse((o) => {
          if (o.isMesh && o.material) {
            const oldMat = o.material;
            o.material = oldMat.clone();
            o.material.color.setHex(spec.tint);
            if (typeof oldMat.dispose === 'function') oldMat.dispose();
          }
        });
      }
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3();
      box.getSize(size);
      const scale = (spec.scaleH || 0.92) / Math.max(0.2, size.y);
      obj.scale.set(scale * (spec.widthMul || 1.0), scale, scale);
      obj.updateMatrixWorld(true);
      const box2 = new THREE.Box3().setFromObject(obj);
      obj.position.y -= box2.min.y;

      modelForwardYaw = 0;
      if (!isPreviewMode) {
        currentYaw = 0;
        rootPivot.rotation.y = 0;
      }

      currentModel = obj;
      rootPivot.add(obj);

      if (gltf.animations && gltf.animations.length > 0) {
        currentMixer = new THREE.AnimationMixer(obj);
        for (const clip of gltf.animations) {
          const n = clip.name.toLowerCase();
          const act = currentMixer.clipAction(clip);
          if (n.includes('walk')) currentActions.walk = act;
          else if (n.includes('run') || n.includes('gallop')) currentActions.run = act;
          else if (n.includes('idle') || n.includes('survey')) currentActions.idle = act;
          else if (!currentActions.idle) currentActions.idle = act;
        }
        if (!currentActions.idle) currentActions.idle = currentMixer.clipAction(gltf.animations[0]);
        if (!currentActions.walk) currentActions.walk = currentActions.idle;
        if (!currentActions.run)  currentActions.run  = currentActions.walk;
        playClip('idle', 0);
      }
    }
    applyVisualTheme();
    if (state.animeOutline && currentModel) animeStyle.apply(currentModel);
    if (!isPreviewMode && hasCompletedFirstLoad) {
      lifeEngine.triggerCharacterTransform();
    }
    hasCompletedFirstLoad = true;
    if (isPreviewMode && window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'previewLoaded', charId }, '*');
    }
  } catch (err) {
    if (seq === loadSeq) currentCharId = '';
    logStage('Model load failed: ' + (err?.stack || err), true);
  } finally {
    isLoadingChar = false;
    if (queuedCharId && queuedCharId !== currentCharId) {
      const nextChar = queuedCharId;
      queuedCharId = '';
      setTimeout(() => loadCharacter(nextChar), 0);
    }
  }
}

function playClip(key, fadeSec = 0.28, timeScale = 1.0) {
  let targetKey = key;
  if (!currentActions[targetKey]) {
    const fallbacks = {
      run: ['walk', 'idle'],
      walk: ['run', 'idle'],
      dance: ['ceaser', 'runwaymodel', 'warmup', 'peacesign', 'idle'],
      sleepy: ['idle'],
      surprised: ['run', 'idle'],
      coding: ['idle'],
      eat: ['peacesign', 'idle'],
      alert: ['surprisewave', 'fingergun', 'peacesign', 'idle'],
      pet: ['fingergun', 'peacesign', 'showcase', 'surprisewave', 'idle'],
    };
    for (const fb of (fallbacks[key] || ['idle'])) {
      if (currentActions[fb]) { targetKey = fb; break; }
    }
  }
  const nextAct = currentActions[targetKey];
  if (!nextAct) return;
  nextAct.timeScale = timeScale;
  if (activeAction === nextAct) return;

  nextAct.reset().play();
  if (activeAction) {
    activeAction.crossFadeTo(nextAct, fadeSec, true);
  }
  activeAction = nextAct;
  activeClipKey = targetKey;
}

function applyVisualTheme() {
  if (state.colorTheme === 1) {
    hemiLight.color.setHex(0xffe0b2); keyLight.color.setHex(0xffcc80); rimLight.color.setHex(0xd4a373); fillLight.color.setHex(0xfde68a);
  } else if (state.colorTheme === 2) {
    hemiLight.color.setHex(0xd0e8ff); keyLight.color.setHex(0xff55cc); rimLight.color.setHex(0x00ffff); fillLight.color.setHex(0xc084fc);
  } else if (state.colorTheme === 3) {
    hemiLight.color.setHex(0x88f0ff); keyLight.color.setHex(0x44ddff); rimLight.color.setHex(0x00ffff); fillLight.color.setHex(0x7dd3fc);
  } else {
    const atm = (typeof weatherEngine !== 'undefined' && weatherEngine?.getAtmosphereTint)
      ? weatherEngine.getAtmosphereTint(state.weatherMode, state.timeLighting)
      : null;
    hemiLight.color.setHex(0xfffcff);
    keyLight.color.setHex(atm ? atm.key : 0xfff9f2);
    rimLight.color.setHex(atm ? atm.rim : 0x9ed8ff);
    fillLight.color.setHex(atm ? atm.fill : 0xffdff4);
  }
  if (state.customTintHex && /^#[0-9a-fA-F]{6}$/.test(state.customTintHex)) {
    const tintCol = new THREE.Color(state.customTintHex);
    rimLight.color.lerp(tintCol, 0.78);
    fillLight.color.lerp(tintCol, 0.42);
  }
  if (state.ecchiMode) {
    // Tasteful anime rom-com warm rose-pink rim & blush fill aura
    rimLight.color.lerp(new THREE.Color(0xff77b7), 0.58);
    fillLight.color.lerp(new THREE.Color(0xffc2dd), 0.48);
  }
  canvas.style.opacity = String(state.opacity);
}

function rebuildAtelierAccessories() {
  if (atelierGroup?.userData?.cleanup) {
    atelierGroup.userData.cleanup();
  }
  if (atelierGroup) {
    if (atelierGroup.parent) atelierGroup.parent.remove(atelierGroup);
    disposeObject3D(atelierGroup);
    atelierGroup = null;
  }
  atelierWings = [];
  atelierTails = [];
  lastAppliedAccMask = state.customAccMask;
  lastAppliedAccChar = currentCharId;
  if (!currentVrm?.humanoid || !state.customAccMask) return;

  const mask = state.customAccMask;
  const head = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
  const chest = currentVrm.humanoid.getRawBoneNode('chest') || currentVrm.humanoid.getRawBoneNode('spine');
  const hips = currentVrm.humanoid.getRawBoneNode('hips');
  atelierGroup = new THREE.Group();
  const accentHex = (state.customTintHex && /^#[0-9a-fA-F]{6}$/.test(state.customTintHex))
    ? parseInt(state.customTintHex.slice(1), 16)
    : 0xff4d8d;

  // Bit 1: Angel Wings | Bit 2: Devil Wings
  if (chest && (mask & 3)) {
    const isAngel = (mask & 1) !== 0;
    const wMat = new THREE.MeshStandardMaterial({
      color: isAngel ? 0xfffbeb : 0x991b1b,
      emissive: isAngel ? 0xfde68a : 0xef4444,
      emissiveIntensity: 0.32,
      roughness: 0.3,
      side: THREE.DoubleSide,
    });
    for (const s of [-1, 1]) {
      const wg = new THREE.Group();
      for (let f = 0; f < 4; f++) {
        const feather = new THREE.Mesh(new THREE.CapsuleGeometry(0.032 - f * 0.004, 0.24 - f * 0.035, 5, 10), wMat);
        feather.scale.set(0.32, 1, 1.15);
        feather.position.set(s * (0.14 + f * 0.065), 0.14 - f * 0.055, -0.05);
        feather.rotation.z = s * (-0.55 - f * 0.22);
        wg.add(feather);
      }
      wg.position.set(0, 0.05, -0.10);
      chest.add(wg);
      atelierWings.push({ g: wg, s });
    }
  }
  // Bit 4: Cyber Neon Cat Ears
  if (head && (mask & 4)) {
    const eMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.6 });
    const gMat = new THREE.MeshBasicMaterial({ color: accentHex });
    for (const s of [-1, 1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.095, 4), eMat);
      cone.position.set(s * 0.088, 0.165, 0.0);
      cone.rotation.z = -s * 0.22;
      const glow = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.062, 4), gMat);
      glow.position.set(s * 0.088, 0.162, 0.016);
      glow.rotation.z = -s * 0.22;
      head.add(cone, glow);
      atelierGroup.userData.attached = atelierGroup.userData.attached || [];
      atelierGroup.userData.attached.push(cone, glow);
    }
  }
  // Bit 8: Crystal Crown
  if (head && (mask & 8)) {
    const cMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x7dd3fc, emissiveIntensity: 0.45, roughness: 0.15, metalness: 0.7 });
    const crown = new THREE.Group();
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.008, 8, 20), cMat);
    band.rotation.x = Math.PI / 2;
    crown.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.OctahedronGeometry(i === 0 ? 0.022 : 0.014, 0), cMat);
      sp.position.set(Math.cos(a) * 0.07, 0.024, Math.sin(a) * 0.07);
      crown.add(sp);
    }
    crown.position.set(0, 0.168, 0.01);
    head.add(crown);
    atelierGroup.userData.attached = atelierGroup.userData.attached || [];
    atelierGroup.userData.attached.push(crown);
  }
  // Bit 16: Sakura Flower Crown
  if (head && (mask & 16)) {
    const fGroup = new THREE.Group();
    const pMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, emissive: 0xf472b6, emissiveIntensity: 0.25, roughness: 0.4 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), pMat);
      fl.scale.set(1.2, 0.65, 1.2);
      fl.position.set(Math.cos(a) * 0.095, 0.152, Math.sin(a) * 0.095);
      fGroup.add(fl);
    }
    head.add(fGroup);
    atelierGroup.userData.attached = atelierGroup.userData.attached || [];
    atelierGroup.userData.attached.push(fGroup);
  }
  // Bit 32: Kitsune Shrine Mask
  if (head && (mask & 32)) {
    const mGroup = new THREE.Group();
    const mMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xfecdd3, emissiveIntensity: 0.15, roughness: 0.35 });
    const rMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), mMat);
    face.scale.set(0.95, 1.08, 0.45);
    const ear1 = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 4), rMat);
    ear1.position.set(-0.032, 0.058, 0);
    const ear2 = ear1.clone(); ear2.position.x = 0.032;
    mGroup.add(face, ear1, ear2);
    mGroup.position.set(0.088, 0.12, 0.045);
    mGroup.rotation.set(-0.18, 0.55, -0.25);
    head.add(mGroup);
    atelierGroup.userData.attached = atelierGroup.userData.attached || [];
    atelierGroup.userData.attached.push(mGroup);
  }
  // Bit 64: Nine-Tail Kitsune Fan
  if (hips && (mask & 64)) {
    const tMat = new THREE.MeshStandardMaterial({ color: 0xfff7ed, emissive: accentHex, emissiveIntensity: 0.22, roughness: 0.6 });
    for (let i = -2; i <= 2; i++) {
      const tg = new THREE.Group();
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.32, 6, 12), tMat);
      tail.position.set(0, 0.16, -0.14);
      tail.rotation.x = -0.55;
      tg.add(tail);
      tg.position.set(0, 0.02, -0.08);
      tg.rotation.z = i * 0.34;
      hips.add(tg);
      atelierTails.push({ g: tg, idx: i });
    }
  }
  // Register all bone-attached children for clean disposal on toggle
  for (const w of atelierWings) {
    atelierGroup.userData.attached = atelierGroup.userData.attached || [];
    atelierGroup.userData.attached.push(w.g);
  }
  for (const tl of atelierTails) {
    atelierGroup.userData.attached = atelierGroup.userData.attached || [];
    atelierGroup.userData.attached.push(tl.g);
  }
  atelierGroup.userData.cleanup = () => {
    const list = atelierGroup?.userData?.attached || [];
    for (const obj of list) {
      if (obj.parent) obj.parent.remove(obj);
      disposeObject3D(obj);
    }
  };
}

// ── Map C++ NekoState to 3D Animation & Yaw ─────────────────────
let idleVarietyTimer = 14.0;
let idleEmoteHoldTimer = 0.0;
let idleVarietyClip  = 'idle';
let lastProceduralIdle = 'shy';
const PROCEDURAL_IDLES = new Set(['shy', 'hair_flip_wink', 'heart_hands', 'hip_sway_hum', 'flirty_tease']);

function updateAnimationFromState() {
  if (!currentModel) return;

  let desiredClip = 'idle';
  let desiredTimeScale = 1.0;
  let desiredRelYaw = 0; // 0 = facing camera (South)
  const spd = Math.hypot(state.vx || 0, state.vy || 0);
  const walkRate = THREE.MathUtils.clamp(0.76 + spd / 235, 0.76, 1.32);
  const runRate  = THREE.MathUtils.clamp(0.90 + (spd - 175) / 340, 0.90, 1.32);

  if (state.isDragging || state.isFalling) {
    desiredClip = 'idle';
    desiredTimeScale = 0.52;
    desiredRelYaw = THREE.MathUtils.clamp(state.vx * 0.0010, -0.45, 0.45);
  } else if (MOVE_DIR_STATES.has(state.nekoState) && spd > 10) {
    desiredClip = state.isFastRun ? 'run' : 'walk';
    desiredTimeScale = state.isFastRun ? runRate : walkRate;
    // Continuous 360° velocity-based facing with gentle camera-friendly 3/4 bias (zero 45° snapping!)
    desiredRelYaw = Math.atan2(state.vx || 0, (state.vy || 0) * 0.68 + 52);
  } else {
    switch (state.nekoState) {
      case 'n':  desiredClip = state.isFastRun ? 'run' : 'walk'; desiredTimeScale = state.isFastRun ? runRate : walkRate; desiredRelYaw = Math.PI; break;
      case 'ne': desiredClip = state.isFastRun ? 'run' : 'walk'; desiredTimeScale = state.isFastRun ? runRate : walkRate; desiredRelYaw = Math.PI * 0.65; break;
      case 'e':  desiredClip = state.isFastRun ? 'run' : 'walk'; desiredTimeScale = state.isFastRun ? runRate : walkRate; desiredRelYaw = Math.PI * 0.42; break;
      case 'se': desiredClip = state.isFastRun ? 'run' : 'walk'; desiredTimeScale = state.isFastRun ? runRate : walkRate; desiredRelYaw = Math.PI * 0.24; break;
      case 's':  desiredClip = state.isFastRun ? 'run' : 'walk'; desiredTimeScale = state.isFastRun ? runRate : walkRate; desiredRelYaw = 0; break;
      case 'sw': desiredClip = state.isFastRun ? 'run' : 'walk'; desiredTimeScale = state.isFastRun ? runRate : walkRate; desiredRelYaw = -Math.PI * 0.24; break;
      case 'w':  desiredClip = state.isFastRun ? 'run' : 'walk'; desiredTimeScale = state.isFastRun ? runRate : walkRate; desiredRelYaw = -Math.PI * 0.42; break;
      case 'nw': desiredClip = state.isFastRun ? 'run' : 'walk'; desiredTimeScale = state.isFastRun ? runRate : walkRate; desiredRelYaw = -Math.PI * 0.65; break;
      case 'climb_e':  desiredClip = 'idle'; desiredTimeScale = 0.45; desiredRelYaw = Math.PI * 0.62; break;
      case 'climb_w':  desiredClip = 'idle'; desiredTimeScale = 0.45; desiredRelYaw = -Math.PI * 0.62; break;
      case 'mantle_e': desiredClip = 'idle'; desiredTimeScale = 0.50; desiredRelYaw = Math.PI * 0.28; break;
      case 'mantle_w': desiredClip = 'idle'; desiredTimeScale = 0.50; desiredRelYaw = -Math.PI * 0.28; break;
      case 'dancing': desiredClip = 'dance'; desiredRelYaw = 0; break;
      case 'alert':
      case 'expect_food': desiredClip = 'alert'; desiredRelYaw = 0; break;
      case 'scratch':   desiredClip = 'pet'; desiredRelYaw = 0; break;
      case 'affection': desiredClip = 'idle'; desiredTimeScale = 0.65; desiredRelYaw = 0; break;
      case 'tired':     desiredClip = 'sleepy'; desiredTimeScale = 0.75; desiredRelYaw = 0; break;
      case 'sleep':     desiredClip = 'idle'; desiredTimeScale = 0.40; desiredRelYaw = 0; break;
      case 'coding':  desiredClip = 'coding'; desiredTimeScale = 1.15; desiredRelYaw = 0; break;
      case 'eating':  desiredClip = 'idle'; desiredTimeScale = 0.65; desiredRelYaw = 0; break;
      case 'box':     desiredClip = 'sneak_pose'; desiredRelYaw = 0; break;
      default:        desiredClip = idleVarietyClip; desiredRelYaw = 0; break;
    }
  }

  targetYaw = modelForwardYaw + desiredRelYaw;
  const fadeSec = (desiredClip === 'idle') ? 0.38 : 0.28;
  playClip(desiredClip, fadeSec, desiredTimeScale);
}

// ── 60 FPS Procedural Parkour Climbing, Spring Drag Physics & Natural Locomotion ──
let sitBlend = 0.0;
let airBlend = 0.0;
let climbBlend = 0.0;
let mantleBlend = 0.0;
let extraPoseBlend = 0.0;
let locStridePhase = 0.0;
let landingCushion = 0.0;
let wasAirbornePrev = false;
let prevMoveSpeed = 0.0;
let bankRollSmooth = 0.0;
let dragSwingAngle = 0.0;
let dragSwingVel = 0.0;
let prevDragVx = 0.0;

// 3D Glowing Wall-Grip Contact Sparks for Window Climbing!
const climbGripGroup = new THREE.Group();
climbGripGroup.visible = false;
scene.add(climbGripGroup);
const climbGripSparks = [];
for (let i = 0; i < 4; i++) {
  const sp = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.032, 0),
    new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfef08a : 0x7dd3fc, transparent: true, opacity: 0.85 })
  );
  climbGripGroup.add(sp);
  climbGripSparks.push(sp);
}

const _qTmp = new THREE.Quaternion(), _euTmp = new THREE.Euler(0, 0, 0, 'XYZ');

function setVrmBoneLerp(vrm, name, rx, ry, rz, alpha) {
  const nd = vrm.humanoid.getNormalizedBoneNode(name);
  if (!nd) return;
  const isVRM0 = (vrm.meta?.metaVersion === '0');
  _euTmp.set(rx, ry, rz, 'XYZ');
  _qTmp.setFromEuler(_euTmp);
  if (isVRM0) { _qTmp.x = -_qTmp.x; _qTmp.z = -_qTmp.z; }
  nd.quaternion.slerp(_qTmp, normalizeAlpha(alpha));
}

function addVrmBoneAdditive(vrm, name, rx, ry, rz) {
  const nd = vrm.humanoid.getNormalizedBoneNode(name);
  if (!nd) return;
  const isVRM0 = (vrm.meta?.metaVersion === '0');
  _euTmp.set(rx, ry, rz, 'XYZ');
  _qTmp.setFromEuler(_euTmp);
  if (isVRM0) { _qTmp.x = -_qTmp.x; _qTmp.z = -_qTmp.z; }
  nd.quaternion.multiply(_qTmp);
}

const SIT_STATES = new Set(['tired', 'coding', 'box']);
const MOVE_DIR_STATES = new Set(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
const HAPPY_STATES = new Set(['dancing', 'eating', 'scratch', 'alert']);
const SLEEPY_STATES = new Set(['sleep', 'tired']);
const OVERRIDE_EXPR_STATES = new Set(['eating', 'affection', 'sleep']);

const FINGER_BONES_L = [
  ['leftIndexProximal', 0.22], ['leftIndexIntermediate', 0.28],
  ['leftMiddleProximal', 0.34], ['leftMiddleIntermediate', 0.42],
  ['leftRingProximal', 0.44], ['leftRingIntermediate', 0.52],
  ['leftLittleProximal', 0.52], ['leftLittleIntermediate', 0.60],
];
const FINGER_BONES_R = [
  ['rightIndexProximal', 0.22], ['rightIndexIntermediate', 0.28],
  ['rightMiddleProximal', 0.34], ['rightMiddleIntermediate', 0.42],
  ['rightRingProximal', 0.44], ['rightRingIntermediate', 0.52],
  ['rightLittleProximal', 0.52], ['rightLittleIntermediate', 0.60],
];

function applyAnimeHandGrace(vrm, t, curlScale = 1.0, alpha = 0.85) {
  const wave = Math.sin(t * 2.4) * 0.05;
  for (let i = 0; i < FINGER_BONES_L.length; i++) {
    const [nm, base] = FINGER_BONES_L[i];
    setVrmBoneLerp(vrm, nm, 0, 0, -(base * curlScale + wave * (i % 2 === 0 ? 1 : 0.6)), alpha);
  }
  for (let i = 0; i < FINGER_BONES_R.length; i++) {
    const [nm, base] = FINGER_BONES_R[i];
    setVrmBoneLerp(vrm, nm, 0, 0, (base * curlScale + wave * (i % 2 === 0 ? 1 : 0.6)), alpha);
  }
}

function applyProceduralPoses(vrm, dt, t) {
  if (!vrm?.humanoid) return;
  const hips = vrm.humanoid.getNormalizedBoneNode('hips');
  const restH = vrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;

  // Detect landing or sudden sprint stop -> trigger cute 60 FPS knee-bend cushion!
  const isAirNow = state.isDragging || state.isFalling;
  const curSpd = Math.hypot(state.vx || 0, state.vy || 0);
  if (wasAirbornePrev && !isAirNow) {
    landingCushion = 1.0;
  } else if (prevMoveSpeed > 180 && curSpd < 45 && state.nekoState === 'idle') {
    landingCushion = Math.max(landingCushion, 0.62);
  }
  wasAirbornePrev = isAirNow;
  prevMoveSpeed = curSpd;
  if (landingCushion > 0.005) {
    landingCushion = Math.max(0, landingCushion - dt * 4.2);
  }

  // 1. Mid-air Gliding / Dangling with Spring-Pendulum Inertia when grabbed or falling
  airBlend = THREE.MathUtils.lerp(airBlend, isAirNow ? 1.0 : 0.0, 1 - Math.exp(-11.0 * dt));
  if (state.isDragging) {
    const dvx = (state.vx - prevDragVx) / Math.max(0.012, dt);
    prevDragVx = state.vx;
    const drive = THREE.MathUtils.clamp(-dvx * 0.00018 - state.vx * 0.00055, -0.45, 0.45);
    const springAcc = (drive - dragSwingAngle) * 32.0 - dragSwingVel * 6.4;
    dragSwingVel += springAcc * dt;
    dragSwingAngle = THREE.MathUtils.clamp(dragSwingAngle + dragSwingVel * dt, -0.34, 0.34);
  } else {
    prevDragVx = 0;
    dragSwingAngle = THREE.MathUtils.lerp(dragSwingAngle, 0, 1 - Math.exp(-9.0 * dt));
    dragSwingVel *= Math.exp(-9.0 * dt);
  }
  if (airBlend > 0.01) {
    climbGripGroup.visible = false;
    const kick = Math.sin(t * 7.6) * 0.28 + Math.sin(t * 3.8) * 0.08;
    const flap = Math.sin(t * 5.8) * 0.17;
    applyAnimeHandGrace(vrm, t, 0.85, airBlend);
    if (state.isFalling && !state.isDragging) {
      setVrmBoneLerp(vrm, 'spine', -0.15, 0, Math.sin(t * 4.2) * 0.08, airBlend);
      setVrmBoneLerp(vrm, 'head',  -0.18, Math.sin(t * 3.5) * 0.08, 0, airBlend);
      solveArmIK(vrm, true,   0.18, 0.14 + flap * 0.45, 0.14,  0.45, -0.7, 0.25, airBlend);
      solveArmIK(vrm, false, -0.18, 0.14 - flap * 0.45, 0.14, -0.45, -0.7, 0.25, airBlend);
      setVrmBoneLerp(vrm, 'leftUpperLeg',   0.22 + kick * 0.4, 0.0,  0.14, airBlend);
      setVrmBoneLerp(vrm, 'rightUpperLeg',  0.22 - kick * 0.4, 0.0, -0.14, airBlend);
      setVrmBoneLerp(vrm, 'leftLowerLeg',   0.58, 0.0, 0.0, airBlend);
      setVrmBoneLerp(vrm, 'rightLowerLeg',  0.58, 0.0, 0.0, airBlend);
    } else {
      setVrmBoneLerp(vrm, 'spine', 0.08, dragSwingAngle * 0.35, dragSwingAngle, airBlend);
      setVrmBoneLerp(vrm, 'head',  0.04, -dragSwingAngle * 0.45, -dragSwingAngle * 0.35, airBlend);
      solveArmIK(vrm, true,   0.12 + dragSwingAngle * 0.12, 0.08 + flap * 0.28, 0.16,  0.45, -0.8, 0.2, airBlend);
      solveArmIK(vrm, false, -0.12 + dragSwingAngle * 0.12, 0.08 - flap * 0.28, 0.16, -0.45, -0.8, 0.2, airBlend);
      setVrmBoneLerp(vrm, 'leftUpperLeg',  -0.28 + kick, 0.0,  0.08 + dragSwingAngle * 0.65, airBlend);
      setVrmBoneLerp(vrm, 'rightUpperLeg', -0.28 - kick, 0.0, -0.08 + dragSwingAngle * 0.65, airBlend);
      setVrmBoneLerp(vrm, 'leftLowerLeg',   0.68 - kick * 0.5, 0.0, 0.0, airBlend);
      setVrmBoneLerp(vrm, 'rightLowerLeg',  0.68 + kick * 0.5, 0.0, 0.0, airBlend);
    }
    return;
  }

  // 2A. Top-Corner Parkour Ledge-Grab & Mantle Vault ('mantle_e' / 'mantle_w')!
  const wantMantle = (state.nekoState === 'mantle_e' || state.nekoState === 'mantle_w');
  mantleBlend = THREE.MathUtils.lerp(mantleBlend, wantMantle ? 1.0 : 0.0, Math.min(1, dt * 15.0));
  if (mantleBlend > 0.02) {
    climbGripGroup.visible = false;
    const u = THREE.MathUtils.clamp((state.climbM || 0) / 1000.0, 0, 1);
    const pressPhase = Math.sin(u * Math.PI); // Peak at mid-vault (u = 0.5)!
    const landSquat  = u > 0.72 ? Math.sin(((u - 0.72) / 0.28) * Math.PI) : 0;

    if (hips) {
      hips.position.y = THREE.MathUtils.lerp(
        hips.position.y,
        restH * (0.72 + pressPhase * 0.20 - landSquat * 0.18),
        mantleBlend
      );
    }
    applyAnimeHandGrace(vrm, t, 1.35, mantleBlend);
    setVrmBoneLerp(vrm, 'spine', 0.34 * pressPhase + 0.12 * landSquat, 0, 0, mantleBlend);
    setVrmBoneLerp(vrm, 'chest', 0.18 * pressPhase, 0, 0, mantleBlend);
    setVrmBoneLerp(vrm, 'head', -0.16 * pressPhase + 0.08 * landSquat, 0, 0, mantleBlend);

    // Both hands press down on the window's top ledge (u < 0.65), then swing out for balance on landing!
    const handY = THREE.MathUtils.lerp(-0.22, 0.04, THREE.MathUtils.clamp((u - 0.55) / 0.45, 0, 1));
    const handZ = THREE.MathUtils.lerp(0.24, 0.16, u);
    const handX = THREE.MathUtils.lerp(0.02, 0.14, THREE.MathUtils.clamp((u - 0.5) / 0.5, 0, 1));
    solveArmIK(vrm, true,   handX, handY, handZ,  0.45, -0.9, 0.25, mantleBlend);
    solveArmIK(vrm, false, -handX, handY, handZ, -0.45, -0.9, 0.25, mantleBlend);

    // Gymnastic double knee-tuck over the corner -> soft cushioned landing!
    const tuck = pressPhase;
    setVrmBoneLerp(vrm, 'leftUpperLeg',  -1.42 * tuck - 0.35 * landSquat, 0,  0.12, mantleBlend);
    setVrmBoneLerp(vrm, 'rightUpperLeg', -1.28 * tuck - 0.35 * landSquat, 0, -0.12, mantleBlend);
    setVrmBoneLerp(vrm, 'leftLowerLeg',   1.85 * tuck + 0.65 * landSquat, 0, 0, mantleBlend);
    setVrmBoneLerp(vrm, 'rightLowerLeg',  1.72 * tuck + 0.65 * landSquat, 0, 0, mantleBlend);
    return;
  }

  // 2B. 4-Phase Hand-Over-Hand 2-Bone IK Window Climbing ('climb_e' / 'climb_w')!
  const wantClimb = (state.nekoState === 'climb_e' || state.nekoState === 'climb_w');
  climbBlend = THREE.MathUtils.lerp(climbBlend, wantClimb ? 1.0 : 0.0, Math.min(1, dt * 12.0));
  if (climbBlend > 0.02) {
    const wallDir = state.nekoState === 'climb_e' ? 1 : -1;
    const ph = ((state.climbM || 0) / 1000.0) * 2.0; // Synchronized with C++ pull-up surge!
    const sL = Math.sin(ph);
    const cL = Math.cos(ph);
    const sR = -sL; // Opposite phase for right arm & left leg!
    const cR = -cL;

    // Elliptical handhold cycle: c > 0 reaches outward & UP; c < 0 grips tight against frame & PULLS DOWN!
    const reachYL = 0.14 + sL * 0.22;
    const reachYR = 0.14 + sR * 0.22;
    const reachZL = 0.21 + Math.max(0, cL) * 0.07; // Pulls close to wall during downward stroke!
    const reachZR = 0.21 + Math.max(0, cR) * 0.07;

    if (hips) {
      const surgeBob = Math.abs(sL) * 0.04;
      hips.position.set(sL * 0.035 * climbBlend, THREE.MathUtils.lerp(hips.position.y, restH * 0.92 + surgeBob, climbBlend), 0);
    }

    // Tightly grip fingers when pulling down; open fingers slightly when reaching up for next hold!
    for (let i = 0; i < FINGER_BONES_L.length; i++) {
      const [nm, base] = FINGER_BONES_L[i];
      const gripL = cL < 0 ? 1.65 : 0.55;
      setVrmBoneLerp(vrm, nm, 0, 0, -base * gripL, climbBlend);
    }
    for (let i = 0; i < FINGER_BONES_R.length; i++) {
      const [nm, base] = FINGER_BONES_R[i];
      const gripR = cR < 0 ? 1.65 : 0.55;
      setVrmBoneLerp(vrm, nm, 0, 0, base * gripR, climbBlend);
    }

    // Torso twists into reaching shoulder + head looks UP toward the top window ledge!
    setVrmBoneLerp(vrm, 'hips',  0.06, -sL * 0.14, sL * 0.09, climbBlend);
    setVrmBoneLerp(vrm, 'spine', 0.14,  sL * 0.18, -sL * 0.10, climbBlend);
    setVrmBoneLerp(vrm, 'chest', -0.08, sL * 0.12, 0, climbBlend);
    setVrmBoneLerp(vrm, 'head',  -0.38, -wallDir * 0.22, sL * 0.08, climbBlend);

    solveArmIK(vrm, true,  -0.04, reachYL, reachZL,  0.42, -0.75, 0.22, climbBlend);
    solveArmIK(vrm, false,  0.04, reachYR, reachZR, -0.42, -0.75, 0.22, climbBlend);

    // Contra-lateral High-Knee Foothold Push-Off (Right knee steps high as Left hand reaches high!)
    const legLiftL = (sR + 1) * 0.5; // 0 = extended pushing down, 1 = high knee stepping up!
    const legLiftR = (sL + 1) * 0.5;
    setVrmBoneLerp(vrm, 'leftUpperLeg',  THREE.MathUtils.lerp(-0.18, -1.32, legLiftL), 0.08,  0.14, climbBlend);
    setVrmBoneLerp(vrm, 'rightUpperLeg', THREE.MathUtils.lerp(-0.18, -1.32, legLiftR), -0.08, -0.14, climbBlend);
    setVrmBoneLerp(vrm, 'leftLowerLeg',  THREE.MathUtils.lerp( 0.26,  1.68, legLiftL), 0, 0, climbBlend);
    setVrmBoneLerp(vrm, 'rightLowerLeg', THREE.MathUtils.lerp( 0.26,  1.68, legLiftR), 0, 0, climbBlend);
    setVrmBoneLerp(vrm, 'leftFoot',      THREE.MathUtils.lerp( 0.35, -0.25, legLiftL), 0, 0, climbBlend);
    setVrmBoneLerp(vrm, 'rightFoot',     THREE.MathUtils.lerp( 0.35, -0.25, legLiftR), 0, 0, climbBlend);

    // 3D Glowing Grip Contact Sparks right along the window edge!
    climbGripGroup.visible = true;
    const edgeX = wallDir * 0.18;
    for (let i = 0; i < climbGripSparks.length; i++) {
      const sp = climbGripSparks[i];
      const holdY = i < 2 ? (1.12 + (i === 0 ? sL : sR) * 0.22) : (0.42 + (i === 2 ? -sL : -sR) * 0.20);
      const activeGrip = (i === 0 ? cL < 0 : (i === 1 ? cR < 0 : true));
      sp.position.set(edgeX, holdY, (i % 2 === 0 ? 0.08 : -0.06));
      sp.scale.setScalar(activeGrip ? (0.85 + Math.sin(t * 18 + i) * 0.25) : 0.35);
      sp.rotation.set(t * 5, t * 4, 0);
    }
    return;
  } else if (climbGripGroup.visible) {
    climbGripGroup.visible = false;
  }

  // 3. Rich Procedural Idle Choreographies (Shy, Hair-Flip Wink, Heart Hands, Hip-Sway Hum, Flirty Tease)
  const isExtra = (state.nekoState === 'idle' && PROCEDURAL_IDLES.has(idleVarietyClip));
  if (isExtra) lastProceduralIdle = idleVarietyClip;
  extraPoseBlend = THREE.MathUtils.lerp(extraPoseBlend, isExtra ? 1.0 : 0.0, 1 - Math.exp(-5.0 * dt));
  if (extraPoseBlend > 0.01) {
    const poseName = isExtra ? idleVarietyClip : lastProceduralIdle;
    if (poseName === 'shy') {
      const tilt = Math.sin(t * 1.4) * 0.06;
      setVrmBoneLerp(vrm, 'head', 0.12, tilt, 0.11, extraPoseBlend);
      setVrmBoneLerp(vrm, 'spine', 0.05, Math.sin(t * 1.1) * 0.05, 0, extraPoseBlend);
      setVrmBoneLerp(vrm, 'leftUpperArm',  -0.35, -0.25, -1.05, extraPoseBlend);
      setVrmBoneLerp(vrm, 'rightUpperArm', -0.35,  0.25,  1.05, extraPoseBlend);
      setVrmBoneLerp(vrm, 'leftLowerArm',  -0.85, -0.20,  0.0,  extraPoseBlend);
      setVrmBoneLerp(vrm, 'rightLowerArm', -0.85,  0.20,  0.0,  extraPoseBlend);
    } else if (poseName === 'hair_flip_wink') {
      const sweep = Math.sin(t * 2.2) * 0.04;
      setVrmBoneLerp(vrm, 'hips',  0.0,  0.08, -0.06, extraPoseBlend);
      setVrmBoneLerp(vrm, 'spine', -0.04, -0.06, 0.06, extraPoseBlend);
      setVrmBoneLerp(vrm, 'head',  -0.06, -0.14, 0.16 + sweep * 0.6, extraPoseBlend);
      // Right hand gracefully sweeps hair beside cheek, left hand rests on hip
      solveArmIK(vrm, false, 0.16 + sweep * 0.4, 0.24 + sweep * 0.5, 0.10, -0.85, -0.20, -0.25, extraPoseBlend);
      solveArmIK(vrm, true, -0.19, -0.18, 0.02, 0.90, -0.15, -0.30, extraPoseBlend);
    } else if (poseName === 'heart_hands') {
      const pulse = Math.sin(t * 3.4) * 0.014;
      setVrmBoneLerp(vrm, 'spine', 0.04, 0, Math.sin(t * 1.7) * 0.04, extraPoseBlend);
      setVrmBoneLerp(vrm, 'head',  0.05, Math.sin(t * 1.7) * 0.07, -0.10, extraPoseBlend);
      // Both hands form a cute anime heart right in front of the upper chest
      solveArmIK(vrm, true,  -0.055, 0.04 + pulse, 0.24,  0.65, -0.55, 0.15, extraPoseBlend);
      solveArmIK(vrm, false,  0.055, 0.04 + pulse, 0.24, -0.65, -0.55, 0.15, extraPoseBlend);
    } else if (poseName === 'hip_sway_hum') {
      const sway = Math.sin(t * 3.2);
      const bob = Math.abs(Math.cos(t * 3.2)) * 0.025;
      if (hips) hips.position.x = THREE.MathUtils.lerp(hips.position.x, sway * 0.045, extraPoseBlend);
      setVrmBoneLerp(vrm, 'hips',  0.0,  sway * 0.10, sway * 0.08, extraPoseBlend);
      setVrmBoneLerp(vrm, 'spine', 0.02, -sway * 0.08, -sway * 0.06, extraPoseBlend);
      setVrmBoneLerp(vrm, 'chest', -bob, -sway * 0.05, 0, extraPoseBlend);
      setVrmBoneLerp(vrm, 'head',  -0.04 + bob * 1.2, sway * 0.12, -sway * 0.10, extraPoseBlend);
      setVrmBoneLerp(vrm, 'leftUpperArm',  -0.18 + sway * 0.14, 0, -1.02 - sway * 0.08, extraPoseBlend);
      setVrmBoneLerp(vrm, 'rightUpperArm', -0.18 - sway * 0.14, 0,  1.02 - sway * 0.08, extraPoseBlend);
      setVrmBoneLerp(vrm, 'leftLowerArm',  -0.65, -0.15, 0, extraPoseBlend);
      setVrmBoneLerp(vrm, 'rightLowerArm', -0.65,  0.15, 0, extraPoseBlend);
    } else if (poseName === 'flirty_tease') {
      // Tasteful PG-13 anime rom-com pose: gentle hip-pop, cheek finger tap, playful lean & wink
      const sway = Math.sin(t * 2.1);
      if (hips) hips.position.x = THREE.MathUtils.lerp(hips.position.x, 0.04 + sway * 0.018, extraPoseBlend);
      setVrmBoneLerp(vrm, 'hips',  0.04,  0.14, -0.11, extraPoseBlend);
      setVrmBoneLerp(vrm, 'spine', 0.08, -0.10,  0.09, extraPoseBlend);
      setVrmBoneLerp(vrm, 'chest', 0.05, -0.05,  0.04, extraPoseBlend);
      setVrmBoneLerp(vrm, 'head',  0.06,  0.12 + sway * 0.05, -0.15, extraPoseBlend);
      // Right hand softly touches cheek/chin, left hand rests stylishly on hip
      solveArmIK(vrm, false, 0.09, 0.19 + Math.sin(t * 2.8) * 0.012, 0.17, -0.55, -0.60, 0.15, extraPoseBlend);
      solveArmIK(vrm, true, -0.18, -0.17, 0.03, 0.88, -0.20, -0.28, extraPoseBlend);
    }
  }

  // 4. Natural Seated Pose (Tired, Coding with lively typing hands, Box)
  const wantSit = SIT_STATES.has(state.nekoState);
  sitBlend = THREE.MathUtils.lerp(sitBlend, wantSit ? 1.0 : 0.0, 1 - Math.exp(-6.5 * dt));
  if (sitBlend > 0.01) {
    applyAnimeHandGrace(vrm, t, 0.95, sitBlend);
    if (hips) {
      hips.position.y = THREE.MathUtils.lerp(hips.position.y, restH * 0.48, sitBlend);
    }
    const breathe = Math.sin(t * 2.0) * 0.025;
    const sway = Math.sin(t * 1.1) * 0.05;
    const isCoding = state.nekoState === 'coding';
    setVrmBoneLerp(vrm, 'leftUpperLeg',  -1.38,  0.08,  0.10, sitBlend);
    setVrmBoneLerp(vrm, 'rightUpperLeg', -1.38, -0.08, -0.10, sitBlend);
    setVrmBoneLerp(vrm, 'leftLowerLeg',   1.48 + (isCoding ? Math.sin(t * 3.0) * 0.05 : 0), 0.0, 0.0, sitBlend);
    setVrmBoneLerp(vrm, 'rightLowerLeg',  1.48 - (isCoding ? Math.sin(t * 3.0) * 0.05 : 0), 0.0, 0.0, sitBlend);
    setVrmBoneLerp(vrm, 'leftFoot',       0.22,  0.0,   0.0,  sitBlend);
    setVrmBoneLerp(vrm, 'rightFoot',      0.22,  0.0,   0.0,  sitBlend);
    setVrmBoneLerp(vrm, 'spine',          (isCoding ? 0.14 : 0.08) + breathe, sway * 0.4, 0, sitBlend);
    setVrmBoneLerp(vrm, 'chest',          0.06 + breathe, sway * 0.4, 0, sitBlend);
    setVrmBoneLerp(vrm, 'head',           isCoding ? (0.14 + Math.sin(t * 4.5) * 0.03) : 0.04, sway, 0.04, sitBlend);
    if (isCoding) {
      const typL = Math.sin(t * 13.5) * 0.022;
      const typR = Math.sin(t * 15.2 + 1.4) * 0.022;
      solveArmIK(vrm, true,  -0.06 + Math.cos(t * 6.5) * 0.015, -0.12 + typL, 0.25,  0.42, -1, 0.18, sitBlend);
      solveArmIK(vrm, false,  0.06 + Math.sin(t * 7.1) * 0.015, -0.12 + typR, 0.25, -0.42, -1, 0.18, sitBlend);
    } else {
      setVrmBoneLerp(vrm, 'leftUpperArm',  -0.25, -0.15, -1.18, sitBlend);
      setVrmBoneLerp(vrm, 'rightUpperArm', -0.25,  0.15,  1.18, sitBlend);
      setVrmBoneLerp(vrm, 'leftLowerArm',  -0.35, -0.20, -0.15, sitBlend);
      setVrmBoneLerp(vrm, 'rightLowerArm', -0.35,  0.20,  0.15, sitBlend);
    }
    return;
  }

  // 5. 60-144 FPS Fluid Anime Locomotion, Breathing, Finger Grace & Cursor Head Gaze!
  if (state.nekoState !== 'eating') {
    applyAnimeHandGrace(vrm, t, 0.90, 0.88);
  }

  const isMovingDir = MOVE_DIR_STATES.has(state.nekoState);
  const movePitchTarget = isMovingDir ? (state.isFastRun ? 0.11 : 0.04) : 0.0;
  accelPitchSmooth = THREE.MathUtils.lerp(accelPitchSmooth, movePitchTarget, 1 - Math.exp(-7.5 * dt));

  if (isMovingDir) {
    const strideHz = state.isFastRun ? 9.4 : 6.0;
    locStridePhase += dt * strideHz * THREE.MathUtils.clamp(curSpd / 145, 0.72, 1.32);
    const hipSway = Math.sin(locStridePhase);
    const bob = Math.abs(Math.cos(locStridePhase));
    // Graceful anime hip figure-8 roll + counter-twisted waist + natural forward run lean + head lead!
    addVrmBoneAdditive(vrm, 'hips',  0, hipSway * 0.065, hipSway * 0.072);
    addVrmBoneAdditive(vrm, 'spine', accelPitchSmooth, -hipSway * 0.06, -hipSway * 0.042);
    addVrmBoneAdditive(vrm, 'chest', accelPitchSmooth * 0.35, -hipSway * 0.04, 0);
    addVrmBoneAdditive(vrm, 'head',  -bob * 0.032 - accelPitchSmooth * 0.55, turnLeadHead * 0.45, hipSway * 0.032);
    if (hips) hips.position.y += (bob - 0.5) * (state.isFastRun ? 0.026 : 0.014);
  } else if (state.nekoState !== 'eating') {
    // Organic VTuber-grade standing life: multi-harmonic breathing, weight shift, curious tilt & smooth cursor gaze!
    const br1 = Math.sin(t * 2.05);
    const br2 = Math.sin(t * 0.72);
    const tiltWave = Math.sin(t * 0.43) * Math.sin(t * 0.19);
    if (hips) {
      hips.position.x = THREE.MathUtils.lerp(hips.position.x, br2 * 0.018, 1 - Math.exp(-5.5 * dt));
      if (landingCushion > 0.01) {
        const sq = Math.sin(landingCushion * Math.PI);
        hips.position.y -= sq * 0.085;
        addVrmBoneAdditive(vrm, 'leftUpperLeg',  -sq * 0.28, 0, 0);
        addVrmBoneAdditive(vrm, 'rightUpperLeg', -sq * 0.28, 0, 0);
        addVrmBoneAdditive(vrm, 'leftLowerLeg',   sq * 0.52, 0, 0);
        addVrmBoneAdditive(vrm, 'rightLowerLeg',  sq * 0.52, 0, 0);
        addVrmBoneAdditive(vrm, 'spine',          sq * 0.12, 0, 0);
        addVrmBoneAdditive(vrm, 'leftUpperArm',   0, 0, -sq * 0.24);
        addVrmBoneAdditive(vrm, 'rightUpperArm',  0, 0,  sq * 0.24);
      }
    }
    addVrmBoneAdditive(vrm, 'hips',  0, br2 * 0.028, br2 * 0.028);
    addVrmBoneAdditive(vrm, 'spine', br1 * 0.020 + accelPitchSmooth * 0.4, -br2 * 0.022, -br2 * 0.024);
    addVrmBoneAdditive(vrm, 'chest', br1 * 0.026, 0, tiltWave * 0.020);
    addVrmBoneAdditive(vrm, 'leftShoulder',  0, 0, -br1 * 0.024 - br2 * 0.012);
    addVrmBoneAdditive(vrm, 'rightShoulder', 0, 0,  br1 * 0.024 - br2 * 0.012);
    addVrmBoneAdditive(vrm, 'leftUpperArm',  br2 * 0.022, 0, -br1 * 0.018);
    addVrmBoneAdditive(vrm, 'rightUpperArm', -br2 * 0.022, 0,  br1 * 0.018);

    // Smooth critically-damped cursor neck & head gaze (never snaps!)
    const hasCur = (state.cursorX >= 0 && state.cursorY >= 0 && state.winW > 0 && state.winH > 0);
    const targetNX = hasCur ? THREE.MathUtils.clamp((state.cursorX / state.winW) * 2 - 1, -1, 1) : (Math.sin(t * 0.55) * 0.18);
    const targetNY = hasCur ? THREE.MathUtils.clamp(-((state.cursorY / state.winH) * 2 - 1), -1, 1) : (Math.sin(t * 0.37) * 0.08);
    const gazeK = 1 - Math.exp(-(hasCur ? 7.5 : 2.8) * dt);
    smoothCurNX = THREE.MathUtils.lerp(smoothCurNX, targetNX, gazeK);
    smoothCurNY = THREE.MathUtils.lerp(smoothCurNY, targetNY, gazeK);
    addVrmBoneAdditive(vrm, 'neck', -smoothCurNY * 0.065, smoothCurNX * 0.11 + turnLeadHead * 0.35, smoothCurNX * 0.028 + tiltWave * 0.035);
    addVrmBoneAdditive(vrm, 'head', -smoothCurNY * 0.085, smoothCurNX * 0.15 + turnLeadHead * 0.55, smoothCurNX * 0.042 + tiltWave * 0.055);
  }
}

// ── Expressions, Blinking & LookAt ──────────────────────────────
function updateVrmMicroLife(dt, t) {
  if (!currentVrm) return;
  const em = currentVrm.expressionManager;
  if (em) {
    // Automatic natural blinking (with occasional realistic double-blink!)
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      blinkPhase = 1.0;
      blinkTimer = (Math.random() < 0.18) ? 0.26 : (2.2 + Math.random() * 3.4);
    }
    let blinkVal = 0;
    if (blinkPhase > 0) {
      blinkPhase = Math.max(0, blinkPhase - dt * 6.5);
      blinkVal = Math.sin(blinkPhase * Math.PI);
    }

    const isHappy = HAPPY_STATES.has(state.nekoState);
    const isSurprised = state.isDragging || state.isFalling;
    const isSleepy = SLEEPY_STATES.has(state.nekoState);
    const isIdleState = (state.nekoState === 'idle' && !state.isDragging && !state.isFalling);
    const idleWink = isIdleState && (idleVarietyClip === 'hair_flip_wink' || idleVarietyClip === 'flirty_tease');
    const idleHappy = isIdleState && (
      idleVarietyClip === 'blush' || idleVarietyClip === 'shy' || idleVarietyClip === 'heart_hands' ||
      idleVarietyClip === 'peacesign' || idleVarietyClip === 'clapping' || idleVarietyClip === 'hip_sway_hum' ||
      idleVarietyClip === 'surprisewave' || idleVarietyClip === 'fingergun' || idleVarietyClip === 'runwaymodel'
    );
    const idleRelax = isIdleState && (idleVarietyClip === 'sleepy' || idleVarietyClip === 'relax');
    const idleSurprised = isIdleState && idleVarietyClip === 'surprised';

    try {
      em.setValue('blink', (isSleepy || idleRelax) ? 0.82 : (idleWink ? 0 : blinkVal));
      if (!OVERRIDE_EXPR_STATES.has(state.nekoState)) {
        em.setValue('blinkLeft', idleWink ? 0.0 : 0);
        em.setValue('blinkRight', idleWink ? 0.92 : 0);
        const happyVal = isHappy ? 0.85 : (idleWink ? 0.68 : (idleHappy ? 0.78 : (state.ecchiMode ? 0.28 : 0.0)));
        em.setValue('happy', happyVal);
        em.setValue('surprised', (isSurprised || idleSurprised) ? 0.76 : 0.0);
        em.setValue('relaxed', (isSleepy || idleRelax) ? 0.72 : (state.ecchiMode && idleVarietyClip === 'blush' ? 0.35 : 0.0));
        // Real-Time Multi-Vowel Speech Lip-Sync whenever speech bubble is visible!
        if (bubbleEl && bubbleEl.classList.contains('visible')) {
          const syl = Math.max(0, Math.sin(t * 14.5));
          const vow = Math.floor(t * 4.5) % 4;
          em.setValue('aa', vow === 0 ? syl * 0.58 : (vow === 2 ? syl * 0.28 : 0));
          em.setValue('ih', vow === 1 ? syl * 0.48 : 0);
          em.setValue('oh', vow === 2 ? syl * 0.46 : 0);
          em.setValue('ou', vow === 3 ? syl * 0.42 : 0);
        } else {
          em.setValue('aa', 0);
          em.setValue('ih', 0);
          em.setValue('oh', 0);
          em.setValue('ou', 0);
        }
      }
    } catch (e) {}
  }

  // Smooth dt-independent mouse eye tracking
  const lookFast = 1 - Math.exp(-9.0 * dt);
  const lookSlow = 1 - Math.exp(-3.2 * dt);
  if (state.cursorX >= 0 && state.cursorY >= 0 && state.winW > 0 && state.winH > 0) {
    const nx = (state.cursorX / state.winW) * 2 - 1;
    const ny = -((state.cursorY / state.winH) * 2 - 1);
    lookAtTarget.position.x = THREE.MathUtils.lerp(lookAtTarget.position.x, THREE.MathUtils.clamp(nx * 1.4, -1.6, 1.6), lookFast);
    lookAtTarget.position.y = THREE.MathUtils.lerp(lookAtTarget.position.y, THREE.MathUtils.clamp(1.25 + ny * 0.9, 0.4, 2.2), lookFast);
  } else {
    lookAtTarget.position.x = THREE.MathUtils.lerp(lookAtTarget.position.x, Math.sin(t * 0.7) * 0.25, lookSlow);
    lookAtTarget.position.y = THREE.MathUtils.lerp(lookAtTarget.position.y, 1.32, lookSlow);
  }

  // Tail physics wag + Multi-tail kitsune wave + Animated wing flutter + Floating halo
  const tailSpd = (state.nekoState === 'dancing' || state.nekoState === 'eating') ? 6.5 : 2.6;
  for (let i = 0; i < currentTailSegs.length; i++) {
    currentTailSegs[i].rotation.z = Math.sin(t * tailSpd - i * 0.55) * 0.14;
  }
  for (let f = 0; f < currentTailFans.length; f++) {
    const fan = currentTailFans[f];
    for (let i = 0; i < fan.segs.length; i++) {
      fan.segs[i].rotation.z = Math.sin(t * (tailSpd * 0.85) + fan.phaseOffset - i * 0.52) * 0.13;
      fan.segs[i].rotation.x = Math.cos(t * (tailSpd * 0.65) + fan.phaseOffset - i * 0.45) * 0.06;
    }
  }
  for (let w = 0; w < currentWingMeshes.length; w++) {
    const wm = currentWingMeshes[w];
    const flap = Math.sin(t * wm.speed) * wm.amp;
    wm.mesh.rotation.y = wm.baseRotY + wm.sgn * flap;
  }
  if (currentHaloMesh) {
    currentHaloMesh.position.y = 0.235 + Math.sin(t * 2.6) * 0.012;
    currentHaloMesh.rotation.z = t * 0.65;
  }
}

// ── Zero-GPU-Stall 3D Projected Bounding Hit-Test (Replaces gl.readPixels!) ──
const _hitTop = new THREE.Vector3();
const _hitBot = new THREE.Vector3();
function checkCursorHit() {
  if (state.cursorX < 0 || state.cursorY < 0 || state.cursorX >= state.winW || state.cursorY >= state.winH || !currentModel) {
    setHover(false);
    return;
  }
  const cxWorld = rootPivot.position.x;
  const czWorld = rootPivot.position.z;
  const topY = state.nekoState === 'sleep' ? 0.95 : 1.56;
  const botY = state.nekoState === 'sleep' ? 0.04 : 0.00;
  _hitTop.set(cxWorld, rootPivot.position.y + topY, czWorld).project(camera);
  _hitBot.set(cxWorld, rootPivot.position.y + botY, czWorld).project(camera);

  const sxCenter = (_hitTop.x * 0.5 + 0.5) * state.winW;
  const syTop    = (-_hitTop.y * 0.5 + 0.5) * state.winH;
  const syBot    = (-_hitBot.y * 0.5 + 0.5) * state.winH;
  const charH    = Math.max(48, Math.abs(syBot - syTop));
  const halfW    = state.nekoState === 'sleep' ? charH * 0.78 : charH * 0.28;

  let over = (
    Math.abs(state.cursorX - sxCenter) <= halfW &&
    state.cursorY >= Math.min(syTop, syBot) - 8 &&
    state.cursorY <= Math.max(syTop, syBot) + 8
  );
  if (!over && wakePillEl && wakePillEl.classList.contains('active')) {
    const r = wakePillEl.getBoundingClientRect();
    if (state.cursorX >= r.left - 6 && state.cursorX <= r.right + 6 &&
        state.cursorY >= r.top - 6 && state.cursorY <= r.bottom + 6) {
      over = true;
    }
  }
  setHover(over);
}

function setHover(over) {
  if (over === lastHoverOver) return;
  lastHoverOver = over;
  if (window.chrome?.webview) {
    window.chrome.webview.postMessage({ type: 'hover', over });
  }
}

// ── HUD Sync (Bubble, Props, Particles) ─────────────────────────
let activeParticles = [];
let lastBubbleSig = '';
let bubbleFadeTimer = 0;

let lastRenderedBubble = '';

function spawnBurstParticles(symbol, count) {
  for (let i = 0; i < count; i++) {
    const el = createParticleNode(symbol || 'heart', 19);
    partsEl.appendChild(el);
    // Spawn around the LEFT & RIGHT shoulders/sides so particles NEVER cover the face!
    const side = (i % 2 === 0 ? -1 : 1);
    const sideOffset = side * (36 + Math.random() * 28);
    activeParticles.push({
      el,
      x: state.winW * 0.5 + sideOffset,
      y: state.winH * 0.44 + (Math.random() - 0.5) * 26,
      vx: side * (12 + Math.random() * 18),
      vy: -34 - Math.random() * 26,
      life: 1.0,
    });
  }
}

function updateHudParticles(dt) {
  if (bubbleFadeTimer > 0) {
    bubbleFadeTimer = Math.max(0, bubbleFadeTimer - dt);
    if (bubbleFadeTimer <= 0 && !state.bubbleText) {
      bubbleEl.classList.remove('visible');
    }
  }
  for (let i = activeParticles.length - 1; i >= 0; i--) {
    const p = activeParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 1.15;
    if (p.life <= 0) {
      p.el.remove();
      activeParticles.splice(i, 1);
    } else {
      p.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${0.65 + p.life * 0.4})`;
      p.el.style.opacity = String(Math.min(1, p.life * 1.4));
    }
  }
}

// Keep the director's performance slots in sync with the C++ state. Idempotent:
// the 60 Hz state bridge repeats the same intent without restarting requests.
function updatePerformanceContext(fighting) {
  if (fighting) director.request({ layer: LAYER.COMBAT, clip: 'fight', loop: 'repeat' });
  else director.release(LAYER.COMBAT);

  const interaction = (state.nekoState === 'eating' || state.nekoState === 'affection' || state.nekoState === 'sleep');
  if (interaction) director.request({ layer: LAYER.INTERACTION, clip: state.nekoState, loop: 'repeat' });
  else director.release(LAYER.INTERACTION);
}

function syncHud() {
  bubbleEl.classList.toggle('dark', !!state.isDarkMode);
  const lang = state.language || 'tr';
  const eatItem = FOOD_CATALOG[((state.foodIdx % FOOD_CATALOG.length) + FOOD_CATALOG.length) % FOOD_CATALOG.length];
  const eatBubble = (!fightEngine.active && state.nekoState === 'eating')
    ? pickLocalized(eatItem, 'bubble', lang)
    : '';
  const affItem = AFFECTION_ANIMATIONS[((state.affectionIdx % AFFECTION_ANIMATIONS.length) + AFFECTION_ANIMATIONS.length) % AFFECTION_ANIMATIONS.length];
  const affBubble = (!fightEngine.active && state.nekoState === 'affection')
    ? pickLocalized(affItem, 'bubble', lang)
    : '';
  const slpItem = BED_SLEEP_ANIMATIONS[((state.sleepIdx % BED_SLEEP_ANIMATIONS.length) + BED_SLEEP_ANIMATIONS.length) % BED_SLEEP_ANIMATIONS.length];
  const slpBubble = (!fightEngine.active && state.nekoState === 'sleep')
    ? (state.sleepIdx < 0
        ? getMoodSleepBubble(state.happiness >= 85 ? 'happy' : (state.happiness < 55 ? 'tired' : 'normal'), lang)
        : pickLocalized(slpItem, 'bubble', lang))
    : '';
  const autoBubble = eatBubble || affBubble || slpBubble;
  const sig = `${state.nekoState}:${state.foodIdx}:${state.affectionIdx}:${state.sleepIdx}:${lang}:${state.bubbleText}`;
  if (sig !== lastBubbleSig) {
    lastBubbleSig = sig;
    if (autoBubble || state.bubbleText) {
      bubbleFadeTimer = 2.35; // Show caption briefly in top sky margin, then fade so animation is 100% clear!
    }
  }
  const shownBubble = state.bubbleText || (bubbleFadeTimer > 0 ? autoBubble : '');
  if (shownBubble) {
    if (lastRenderedBubble !== shownBubble) {
      lastRenderedBubble = shownBubble;
      bubbleEl.innerHTML = renderRichText(shownBubble, 11);
    }
    bubbleEl.classList.add('visible');
  } else {
    bubbleEl.classList.remove('visible');
  }

  // The fight hint is owned by fight_engine.js (it sets the default hint on
  // start and the player-control hint on input). Re-writing it here on every
  // 60 Hz state message both wasted DOM work and clobbered the engine's text.

  if (state.prop !== lastAppliedProp) {
    lastAppliedProp = state.prop;
    if (state.prop) {
      propEl.innerHTML = renderIcon(state.prop, { size: 24 });
      propEl.classList.add('visible');
    } else {
      propEl.classList.remove('visible');
    }
  }

  if (pomoPillEl) {
    if (state.pomodoroMode > 0) {
      const mm = String(Math.floor(Math.max(0, state.pomodoroRemainSec) / 60)).padStart(2, '0');
      const ss = String(Math.max(0, state.pomodoroRemainSec) % 60).padStart(2, '0');
      const tag = state.pomodoroMode === 2 ? t('stage.pomoBreak', 'MOLA') : t('stage.pomoFocus', 'ODAK');
      const pauseTag = state.pomodoroPaused ? ' ||' : '';
      pomoPillEl.innerHTML = `${renderIcon('timer', { size: 12 })}<span>${tag} ${mm}:${ss}${pauseTag}</span>`;
      pomoPillEl.classList.add('active');
      pomoPillEl.classList.toggle('break', state.pomodoroMode === 2);
    } else {
      pomoPillEl.classList.remove('active');
    }
  }

  if (wakePillEl) {
    const showWake = !fightEngine.active && state.nekoState === 'sleep' && !state.isBedWaking;
    if (showWake) {
      const wakeHtml = `${renderIcon('sun', { size: 13 })}<span>${t('stage.wakeBtn', 'Uyandır')}</span>`;
      if (wakePillEl.innerHTML !== wakeHtml) wakePillEl.innerHTML = wakeHtml;
      wakePillEl.classList.add('active');
    } else {
      wakePillEl.classList.remove('active');
    }
  }

  groundShadow.visible = !!state.showShadow && !state.isDragging && !state.isFalling;
}

async function setupFightOpponent(oppId) {
  if (!oppId || oppId === opponentCharId) return;
  const seq = ++opponentLoadSeq;
  disposeOpponentModel();
  opponentCharId = oppId;
  const spec = CHARACTER_SPECS[oppId] || CHARACTER_SPECS.bunny_girl;
  try {
    if (spec.type === 'vrm') {
      const gltf = await gltfLoader.loadAsync(`/models/${spec.file}`);
      const vrm = gltf.userData?.vrm;
      if (seq !== opponentLoadSeq) {
        if (vrm) VRMUtils.deepDispose(vrm.scene);
        else if (gltf.scene) disposeObject3D(gltf.scene);
        return;
      }
      if (!vrm) { opponentCharId = ''; return; }
      VRMUtils.rotateVRM0(vrm);
      vrm.scene.traverse((o) => { o.frustumCulled = false; });
      vrm.scene.position.set(0, 0, 0);
      vrm.scene.scale.set(1, 1, 1);
      vrm.scene.updateMatrixWorld(true);
      const headNode = vrm.humanoid?.getRawBoneNode('head');
      const footNode = vrm.humanoid?.getRawBoneNode('leftFoot');
      if (headNode && footNode) {
        const hp = new THREE.Vector3(), fp = new THREE.Vector3();
        headNode.getWorldPosition(hp); footNode.getWorldPosition(fp);
        const s = (spec.scaleH || 1.48) / Math.max(0.4, (hp.y - fp.y) + 0.28);
        vrm.scene.scale.setScalar(s);
        vrm.scene.updateMatrixWorld(true);
        footNode.getWorldPosition(fp);
        vrm.scene.position.set(0, -fp.y + 0.06, 0);
      }
      styleVrmMaterials(vrm, spec);
      attachNekoGear(vrm, spec);
      opponentVrm = vrm;
      opponentPivot.add(vrm.scene);
    } else if (spec.type === 'glb') {
      const gltf = await gltfLoader.loadAsync(`/models/${spec.file}`);
      if (seq !== opponentLoadSeq) {
        if (gltf.scene) disposeObject3D(gltf.scene);
        return;
      }
      const model = gltf.scene;
      model.traverse((o) => { o.frustumCulled = false; });
      const box = new THREE.Box3().setFromObject(model);
      const sz = new THREE.Vector3(); box.getSize(sz);
      const s = (spec.scaleH || 0.85) / Math.max(0.25, sz.y);
      model.scale.setScalar(s);
      const box2 = new THREE.Box3().setFromObject(model);
      model.position.set(0, -box2.min.y + 0.04, 0);
      opponentPivot.add(model);
    }
  } catch (e) {
    if (seq === opponentLoadSeq) opponentCharId = '';
    logStage('Opponent load failed: ' + (e?.message || e), true);
  }
}

const customClipPlayer = createCustomClipPlayer({
  THREE,
  gltfLoader,
  fbxLoader,
});

const eatingEngine = createEatingEngine({
  THREE,
  scene,
  rootPivot,
  setVrmBoneLerp,
  spawnBurstParticles,
  gltfLoader,
  fbxLoader,
  customClipPlayer,
});

const cozyProps = createCozyProps({
  THREE,
  scene,
  rootPivot,
  setVrmBoneLerp,
});

const lifeEngine = createLifeEngine({
  THREE,
  scene,
  camera,
  rootPivot,
  setVrmBoneLerp,
  spawnBurstParticles,
  customClipPlayer,
});

const toysEngine = createToysEngine({
  THREE,
  scene,
  rootPivot,
  setVrmBoneLerp,
  spawnBurstParticles,
});

const weatherEngine = createWeatherEngine({
  THREE,
  scene,
});

const fightEngine = createFightEngine({
  THREE,
  scene,
  camera,
  gltfLoader,
  vrmaRawCache,
  mixamoRawClips,
  rootPivot,
  opponentPivot,
  groundShadow,
  opponentShadow,
  hud: { fightHudEl, p1NameEl, p2NameEl, p1HpEl, p2HpEl, p1TrailEl, p2TrailEl, p1SuperEl, p2SuperEl, calloutEl, comboEl },
  setVrmBoneLerp,
  spawnBurstParticles,
  logStage,
});

// ── WebView2 Message Bridge ─────────────────────────────────────
if (window.chrome?.webview && !isPreviewMode) {
  window.chrome.webview.addEventListener('message', (ev) => {
    const msg = ev.data;
    if (!msg) return;
    if (msg.type === 'state') {
      if (msg.character && msg.character !== currentCharId) {
        loadCharacter(msg.character);
      }
      state.nekoState  = msg.nekoState || 'idle';
      state.isDragging = !!msg.isDragging;
      state.isFalling  = !!msg.isFalling;
      state.isFastRun  = !!msg.isFastRun;
      state.vx         = msg.vx || 0;
      state.vy         = msg.vy || 0;
      state.climbM     = (typeof msg.climbM === 'number') ? msg.climbM : (state.climbM || 0);
      // C++ sends the cursor in physical (DPI-aware) pixels on Windows. The DOM and
      // WebGL coordinate space is CSS pixels, so normalize by the real window ratio
      // (winW / innerWidth == DPI scale; it is 1.0 on GTK/WebKit and at 100% DPI).
      const cursorScale = (typeof msg.winW === 'number' && msg.winW > 0 && window.innerWidth > 0)
        ? (msg.winW / window.innerWidth)
        : 1;
      state.cursorX    = (typeof msg.cursorX === 'number') ? (msg.cursorX / cursorScale) : state.cursorX;
      state.cursorY    = (typeof msg.cursorY === 'number') ? (msg.cursorY / cursorScale) : state.cursorY;
      state.showShadow = msg.showShadow !== false;
      state.opacity    = (typeof msg.opacity === 'number') ? msg.opacity : 1.0;
      state.isDarkMode = msg.isDarkMode !== false;
      state.bubbleText = msg.bubbleText || '';
      state.prop       = msg.prop || '';
      state.foodIdx      = (typeof msg.foodIdx === 'number') ? msg.foodIdx : 0;
      state.eatAnimIdx   = (typeof msg.eatAnimIdx === 'number') ? msg.eatAnimIdx : -1;
      state.affectionIdx = (typeof msg.affectionIdx === 'number') ? msg.affectionIdx : 0;
      state.sleepIdx     = (typeof msg.sleepIdx === 'number') ? msg.sleepIdx : 0;
      state.isBedWaking  = !!msg.isBedWaking;
      if (typeof msg.happiness === 'number') state.happiness = msg.happiness;
      state.activeAura      = (typeof msg.activeAura === 'number') ? msg.activeAura : 0;
      state.activeGear      = (typeof msg.activeGear === 'number') ? msg.activeGear : 0;
      state.royalBedEnabled = msg.royalBedEnabled !== false;
      state.unlockedMask    = (typeof msg.unlockedMask === 'number') ? msg.unlockedMask : 0;
      if (typeof msg.language === 'string' && msg.language !== state.language) {
        state.language = msg.language;
        setLanguage(state.language).then(() => syncHud());
      }
      state.activeToy       = (typeof msg.activeToy === 'number') ? msg.activeToy : 0;
      state.pomodoroMode    = (typeof msg.pomodoroMode === 'number') ? msg.pomodoroMode : 0;
      state.pomodoroPaused  = !!msg.pomodoroPaused;
      if (typeof msg.pomodoroRemainSec === 'number') state.pomodoroRemainSec = msg.pomodoroRemainSec;
      state.musicMode       = !!msg.musicMode;
      state.audioPeak       = (typeof msg.audioPeak === 'number') ? Math.max(0, Math.min(1, msg.audioPeak / 100)) : 0;
      state.batterySaverActive = !!msg.batterySaverActive;
      const prevEcchiMode   = state.ecchiMode;
      const prevWeatherMode = state.weatherMode;
      const prevTimeLight   = state.timeLighting;
      const prevTintHex     = state.customTintHex;
      if (typeof msg.ecchiMode === 'boolean') state.ecchiMode = msg.ecchiMode;
      if (msg.nsfw && typeof msg.nsfw === 'object') {
        state.nsfw = { ...state.nsfw, ...msg.nsfw };
      }
      const nextOutline = !!msg.animeOutline;
      if (nextOutline !== state.animeOutline) {
        state.animeOutline = nextOutline;
        if (currentModel) {
          if (nextOutline) animeStyle.apply(currentModel);
          else animeStyle.remove(currentModel);
        }
      }
      updatePerformanceContext(!!msg.isFighting);
      if (typeof msg.weatherMode === 'number') state.weatherMode = msg.weatherMode;
      if (typeof msg.timeLighting === 'boolean') state.timeLighting = msg.timeLighting;
      if (typeof msg.customAccMask === 'number') state.customAccMask = msg.customAccMask;
      if (typeof msg.outfitHue === 'number' && msg.outfitHue !== state.outfitHue) {
        state.outfitHue = msg.outfitHue;
        if (currentVrm) {
          const spec = CHARACTER_SPECS[currentCharId] || null;
          applyOutfitHue(currentVrm, spec, state.outfitHue);
        }
      }
      if (typeof msg.customTintHex === 'string') state.customTintHex = msg.customTintHex;
      if (typeof msg.cameraPreset === 'number') state.cameraPreset = msg.cameraPreset;
      if (typeof msg.bondLevel === 'number') state.bondLevel = msg.bondLevel;
      if (prevWeatherMode !== state.weatherMode || prevTimeLight !== state.timeLighting || prevTintHex !== state.customTintHex || prevEcchiMode !== state.ecchiMode) {
        applyVisualTheme();
      }
      if (state.customAccMask !== lastAppliedAccMask || currentCharId !== lastAppliedAccChar) {
        rebuildAtelierAccessories();
      }
      if (typeof msg.volume === 'number' && msg.volume !== lastAppliedVolume) {
        lastAppliedVolume = msg.volume;
        state.volume = msg.volume;
        setMasterVolume(msg.volume);
      }
      if (msg.isFighting && !fightEngine.active) {
        fightEngine.start(msg.character || 'P1', msg.fightOpponent || 'P2', {
          forcedKoIdx: typeof msg.forcedKoIdx === 'number' ? msg.forcedKoIdx : -1,
          instantKo: !!msg.instantKo,
        });
        setupFightOpponent(msg.fightOpponent);
      } else if (!msg.isFighting && fightEngine.active) {
        fightEngine.stop(currentVrm, opponentVrm);
        opponentLoadSeq++;
        disposeOpponentModel();
        if (currentVrm?.humanoid?.resetNormalizedPose) {
          try { currentVrm.humanoid.resetNormalizedPose(); } catch (_) {}
        }
        currentYaw = modelForwardYaw;
        targetYaw = modelForwardYaw;
        bankRollSmooth = 0;
        rootPivot.position.set(0, 0, 0);
        rootPivot.rotation.set(0, currentYaw, 0);
        rootPivot.scale.setScalar(1.0);
        activeAction = null;
        playClip('idle', 0.18, 1.0);
      }
      if (typeof msg.colorTheme === 'number' && msg.colorTheme !== state.colorTheme) {
        state.colorTheme = msg.colorTheme;
        applyVisualTheme();
      }
      if (state.opacity !== lastAppliedOpacity) {
        lastAppliedOpacity = state.opacity;
        canvas.style.opacity = String(state.opacity);
      }
      if (state.isDarkMode !== lastAppliedDarkMode) {
        lastAppliedDarkMode = state.isDarkMode;
        bubbleEl.classList.toggle('dark', state.isDarkMode);
      }
      updateAnimationFromState();
      syncHud();
    } else if (msg.type === 'fightInput') {
      fightEngine.handleInput(msg.cmd);
    } else if (msg.type === 'burst') {
      spawnBurstParticles(msg.symbol || 'heart', msg.count || 6);
    } else if (msg.type === 'reloadData') {
      reloadGameData().then(() => syncHud());
    } else if (msg.type === 'refreshWeather') {
      weatherEngine.refreshWeather(true);
      setTimeout(() => applyVisualTheme(), 1200);
    } else if (msg.type === 'capturePhoto') {
      try {
        renderer.render(scene, camera);
        const dataUrl = canvas.toDataURL('image/png');
        if (window.chrome?.webview && dataUrl && dataUrl.startsWith('data:image/png')) {
          window.chrome.webview.postMessage({ type: 'photoData', data: dataUrl });
        }
      } catch (e) {
        logStage('Photo capture failed: ' + (e?.message || e), true);
      }
    }
  });
}

if (wakePillEl) {
  wakePillEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  wakePillEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'wakeBed' });
    }
  });
}

// Forward pointer interactions to Win32 host (+ interactive yarn ball toss & 3D Preview orbit!)
if (isPreviewMode) {
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    previewDragging = true;
    previewLastX = e.clientX;
    canvas.style.cursor = 'grabbing';
    canvas.setPointerCapture?.(e.pointerId);
  });
  window.addEventListener('pointermove', (e) => {
    if (!previewDragging) return;
    const dx = e.clientX - previewLastX;
    previewLastX = e.clientX;
    previewYaw += dx * 0.012;
  });
  window.addEventListener('pointerup', () => {
    previewDragging = false;
    canvas.style.cursor = 'grab';
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    previewTargetZoomZ = THREE.MathUtils.clamp(previewTargetZoomZ + e.deltaY * 0.0025, 2.05, 5.25);
  }, { passive: false });
  canvas.addEventListener('dblclick', () => {
    previewYaw = 0;
    previewTargetZoomZ = 3.85;
  });
  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (!m || typeof m !== 'object') return;
    if (m.type === 'previewChar' && m.charId) {
      loadCharacter(m.charId);
    } else if (m.type === 'previewIdle') {
      const clip = m.clip || 'auto';
      previewLockedIdle = clip;
      if (clip === 'auto') {
        idleVarietyClip = 'idle';
        idleVarietyTimer = 4.0;
        idleEmoteHoldTimer = 0;
        playClip('idle', 0.35, 1.0);
      } else {
        idleVarietyClip = clip;
        idleEmoteHoldTimer = 99999;
        if (currentActions[clip]) {
          playClip(clip, 0.35, 0.96);
        } else {
          playClip('idle', 0.30, 1.0);
        }
      }
    } else if (m.type === 'previewEcchi') {
      state.ecchiMode = !!m.enabled;
      applyVisualTheme();
      if (state.ecchiMode) {
        previewLockedIdle = 'flirty_tease';
        idleVarietyClip = 'flirty_tease';
        idleEmoteHoldTimer = 99999;
        playClip('idle', 0.30, 1.0);
        spawnBurstParticles('heart_spark', 5);
      } else if (previewLockedIdle === 'flirty_tease') {
        previewLockedIdle = 'auto';
        idleVarietyClip = 'idle';
        idleEmoteHoldTimer = 0;
        playClip('idle', 0.35, 1.0);
      }
    } else if (m.type === 'previewResetCam') {
      previewYaw = 0;
      previewTargetZoomZ = 3.85;
    }
  });
} else {
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0 && state.activeToy === 1) {
      const nx = ((e.clientX / Math.max(1, state.winW)) * 2 - 1);
      toysEngine.kickYarn(nx);
    }
    if (e.button === 0 && window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'pointerdown',
        screenX: e.screenX,
        screenY: e.screenY,
        clientX: e.clientX,
        clientY: e.clientY,
      });
    }
  });
  canvas.addEventListener('dblclick', () => {
    if (window.chrome?.webview) {
      window.chrome.webview.postMessage({ type: 'dblclick' });
    }
  });
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (window.chrome?.webview) {
      window.chrome.webview.postMessage({
        type: 'contextmenu',
        screenX: e.screenX,
        screenY: e.screenY,
      });
    }
  });
}

window.addEventListener('keydown', (e) => {
  if (!fightEngine.active) return;
  const k = e.key.toLowerCase();
  if (k === 'j') fightEngine.handleInput('jab');
  else if (k === 'k') fightEngine.handleInput('kick');
  else if (k === 'l') fightEngine.handleInput('guard');
  else if (k === 'u' || k === ' ') fightEngine.handleInput('ult');
});

window.addEventListener('resize', () => {
  state.winW = window.innerWidth;
  state.winH = window.innerHeight;
  camera.aspect = state.winW / Math.max(1, state.winH);
  camera.updateProjectionMatrix();
  renderer.setSize(state.winW, state.winH, false);
});

// ── Adaptive 60/30/0 FPS Native VSync Main Render Loop ──────────
let prevTime = performance.now();
let loggedRenderErr = false;
let loggedFirstFrame = false;

function getMinFrameMs() {
  if (document.hidden || webglContextLost) return Infinity;
  if (isPreviewMode) return 15.5;
  if (state.batterySaverActive && !fightEngine.active && !state.isDragging) return 32.0; // Smart Laptop Battery Saver 30 FPS!
  const activeMotion =
    fightEngine.active ||
    state.isDragging ||
    state.isFalling ||
    MOVE_DIR_STATES.has(state.nekoState) ||
    state.nekoState === 'climb_e' ||
    state.nekoState === 'climb_w' ||
    state.nekoState === 'mantle_e' ||
    state.nekoState === 'mantle_w' ||
    state.nekoState === 'eating' ||
    state.nekoState === 'affection' ||
    state.nekoState === 'dancing' ||
    state.activeToy > 0 ||
    state.weatherMode === 3 || state.weatherMode === 4 || state.weatherMode === 5 || state.weatherMode === 6 ||
    lastHoverOver;
  return activeMotion ? 15.5 : 32.0; // 60 FPS active, 30 FPS calm idle/sleep, 0 FPS hidden
}

function renderStep(now) {
  if (document.hidden) {
    prevTime = now;
    return;
  }
  const elapsedMs = now - prevTime;
  if (elapsedMs < getMinFrameMs()) return;
  try {
    const rawDt = elapsedMs / 1000;
    const dt = Math.min(0.05, Math.max(0.0005, rawDt));
    setFrameDt(dt);
    director.update(dt);
    prevTime = now;
    const t = now * 0.001;

    // Shortest-angle yaw interpolation + anticipatory head-lead + dynamic turn-banking lean!
    let turnBank = 0;
    if (isPreviewMode) {
      targetYaw = modelForwardYaw + previewYaw;
      currentYaw = THREE.MathUtils.lerp(currentYaw, targetYaw, 1 - Math.exp(-12.0 * dt));
      rootPivot.rotation.y = currentYaw;
      turnLeadHead = 0;
    } else if (!fightEngine.active && state.nekoState !== 'sleep' && state.nekoState !== 'affection') {
      let diff = ((targetYaw - currentYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      currentYaw += diff * (1 - Math.exp(-9.5 * dt));
      rootPivot.rotation.y = currentYaw;
      turnBank = THREE.MathUtils.clamp(-diff * 0.12, -0.14, 0.14);
      turnLeadHead = THREE.MathUtils.lerp(turnLeadHead, THREE.MathUtils.clamp(diff * 0.55, -0.32, 0.32), 1 - Math.exp(-10.0 * dt));
    } else {
      turnLeadHead = THREE.MathUtils.lerp(turnLeadHead, 0, 1 - Math.exp(-8.0 * dt));
    }

    if (!fightEngine.active && state.nekoState !== 'sleep' && state.nekoState !== 'affection') {
      const dragTilt = state.isDragging ? (dragSwingAngle * 0.65) : turnBank;
      bankRollSmooth = THREE.MathUtils.lerp(bankRollSmooth, dragTilt, 1 - Math.exp(-8.5 * dt));
      rootPivot.rotation.z = bankRollSmooth;
    }

    let vrmDt = dt;
    if (fightEngine.active) {
      eatingEngine.update(dt, t, false, 0, -1, currentVrm, currentModel);
      cozyProps.update(dt, t, state.nekoState, true, false, false, currentVrm);
      lifeEngine.update(dt, t, { nekoState: 'idle', isFighting: true, currentVrm });
      if (!opponentVrm && currentMixer) currentMixer.update(dt);
      const fightSdt = fightEngine.update(dt, t, currentVrm, opponentVrm);
      if (typeof fightSdt === 'number') vrmDt = fightSdt;
    } else {
      if (currentMixer && state.nekoState !== 'sleep' && state.nekoState !== 'affection') currentMixer.update(dt);
      if (currentVrm && state.nekoState !== 'sleep' && state.nekoState !== 'affection') applyProceduralPoses(currentVrm, dt, t);
      eatingEngine.update(dt, t, state.nekoState === 'eating', state.foodIdx, state.eatAnimIdx, currentVrm, currentModel);
      cozyProps.update(dt, t, state.nekoState, false, state.isDragging, state.isFalling, currentVrm, state.pomodoroMode);
      toysEngine.update(dt, t, {
        toyType: state.activeToy,
        isFighting: false,
        isDragging: state.isDragging,
        isFalling: state.isFalling,
        nekoState: state.nekoState,
        currentVrm,
        cursorX: state.cursorX,
        cursorY: state.cursorY,
        winW: state.winW,
        winH: state.winH,
      });
      lifeEngine.update(dt, t, {
        nekoState: state.nekoState,
        affectionIdx: state.affectionIdx,
        sleepIdx: state.sleepIdx,
        isBedWaking: state.isBedWaking,
        happiness: state.happiness,
        activeAura: state.activeAura,
        activeGear: state.activeGear,
        royalBedEnabled: state.royalBedEnabled,
        unlockedMask: state.unlockedMask,
        isFighting: false,
        isDragging: state.isDragging,
        isFalling: state.isFalling,
        audioPeak: state.audioPeak,
        musicMode: state.musicMode,
        currentVrm,
      });

      // Real-time WASAPI Music Beat-Reactive Bounce & Rim Glow!
      if (state.musicMode && state.audioPeak > 0.04 && state.nekoState !== 'sleep' && !state.isDragging && !state.isFalling) {
        const beat = Math.min(1, state.audioPeak * 1.45);
        rootPivot.position.y = Math.abs(Math.sin(t * 9.5)) * beat * 0.055;
        rimLight.intensity = 0.88 + beat * 1.15;
      } else if (state.nekoState !== 'sleep' && state.nekoState !== 'affection') {
        rootPivot.position.y = THREE.MathUtils.lerp(rootPivot.position.y, 0, 1 - Math.exp(-10 * dt));
      }

      // Live Camera Framing Preset (or smooth 3D Preview Studio Framing)
      if (isPreviewMode) {
        const camA = 1 - Math.exp(-8.5 * dt);
        previewZoomZ = THREE.MathUtils.lerp(previewZoomZ, previewTargetZoomZ, camA);
        const zoomFrac = THREE.MathUtils.clamp((previewZoomZ - 2.05) / (5.25 - 2.05), 0, 1);
        const camY = THREE.MathUtils.lerp(1.36, 1.08, zoomFrac);
        const lookY = THREE.MathUtils.lerp(1.30, 0.94, zoomFrac);
        camera.position.set(0, camY, previewZoomZ);
        camera.lookAt(0, lookY, 0);
      } else if (state.nekoState !== 'sleep' && !state.isBedWaking && urlParams.get('thumb') !== '1') {
        const CAM_PRESETS = [
          [0, 1.20, 4.78, 1.08],    // 0: Full Body (Default)
          [0, 1.38, 2.95, 1.30],    // 1: Close-Up Portrait
          [0.35, 0.92, 4.35, 1.12], // 2: Dynamic Heroic Angle
          [0, 1.32, 5.45, 1.02],    // 3: Wide Cozy Stage
        ];
        const cp = CAM_PRESETS[state.cameraPreset] || CAM_PRESETS[0];
        const camA = 1 - Math.exp(-5.0 * dt);
        camera.position.x = THREE.MathUtils.lerp(camera.position.x, cp[0], camA);
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, cp[1], camA);
        camera.position.z = THREE.MathUtils.lerp(camera.position.z, cp[2], camA);
        camera.lookAt(0, cp[3], 0);
      }

      // Animate live Atelier Wings & Kitsune Tails + Weather Atmosphere
      if (state.customAccMask !== lastAppliedAccMask || (currentVrm && currentCharId !== lastAppliedAccChar)) {
        rebuildAtelierAccessories();
      }
      for (const w of atelierWings) {
        w.g.rotation.y = w.s * (0.22 + Math.sin(t * 2.8) * 0.16);
      }
      for (const tl of atelierTails) {
        tl.g.rotation.y = Math.sin(t * 2.4 + tl.idx * 0.6) * 0.18;
      }
    }
    weatherEngine.update(dt, t, { weatherMode: state.weatherMode, isFighting: fightEngine.active });
    // Rich 20-Animation Idle Variety System (16 VRMA Mocap + 4 Procedural Anime Choreographies + Base Idle)
    if (!fightEngine.active && state.nekoState === 'idle' && !state.isDragging && !state.isFalling && currentModel) {
      const previewLocked = isPreviewMode && previewLockedIdle !== 'auto';
      if (!previewLocked) {
        if (idleVarietyClip !== 'idle') {
          idleEmoteHoldTimer -= dt;
          if (idleEmoteHoldTimer <= 0) {
            director.release(LAYER.EMOTE);
            idleVarietyClip = 'idle';
            playClip('idle', 0.65, 1.0);
          }
        } else {
          idleVarietyTimer -= dt;
          if (idleVarietyTimer <= 0) {
            idleVarietyTimer = state.ecchiMode
              ? (7.5 + Math.random() * 5.0)
              : (11.0 + Math.random() * 7.5);
            const rawPool = state.ecchiMode
              ? ['blush', 'flirty_tease', 'hair_flip_wink', 'heart_hands', 'runwaymodel', 'showcase', 'peacesign', 'fingergun', 'shy', 'hip_sway_hum', 'surprisewave', 'clapping']
              : ['peacesign', 'surprisewave', 'runwaymodel', 'fingergun', 'showcase', 'warmup', 'blush', 'clapping', 'goodbye', 'jump', 'lookaround', 'relax', 'sleepy', 'surprised', 'thinking', 'shy', 'hair_flip_wink', 'heart_hands', 'hip_sway_hum'];
            const availPool = rawPool.filter((k) => currentActions[k] || PROCEDURAL_IDLES.has(k));
            if (availPool.length > 0) {
              const pick = availPool[Math.floor(Math.random() * availPool.length)];
              const accepted = director.request({
                layer: LAYER.EMOTE,
                clip: pick,
                loop: 'once',
                onCancel: () => { idleEmoteHoldTimer = 0; idleVarietyClip = 'idle'; },
              });
              if (accepted) {
                idleVarietyClip = pick;
                idleEmoteHoldTimer = 4.4 + Math.random() * 1.4;
                if (currentActions[idleVarietyClip]) {
                  const emoteAction = currentActions[idleVarietyClip];
                  emoteAction.setLoop(THREE.LoopOnce, 1);
                  emoteAction.clampWhenFinished = true;
                  playClip(idleVarietyClip, 0.55, 0.94);
                } else {
                  playClip('idle', 0.45, 0.96);
                }
                if (state.ecchiMode && (idleVarietyClip === 'blush' || idleVarietyClip === 'flirty_tease' || idleVarietyClip === 'heart_hands' || idleVarietyClip === 'hair_flip_wink')) {
                  spawnBurstParticles(Math.random() < 0.5 ? 'blush' : 'heart_spark', 3);
                }
              } else {
                idleVarietyTimer = 1.5; // interaction/combat slot busy: retry shortly
              }
            }
          }
        }
      }
    } else if (!fightEngine.active) {
      idleVarietyClip = 'idle';
      idleEmoteHoldTimer = 0;
    }
    if (currentVrm) {
      if (!fightEngine.active) updateVrmMicroLife(dt, t);
      currentVrm.update(vrmDt);
    }
    updateHudParticles(dt);

    renderer.render(scene, camera);
    if (currentVrm && !loggedFirstFrame) {
      loggedFirstFrame = true;
      if (window.chrome?.webview && !isPreviewMode) {
        window.chrome.webview.postMessage({
          type: 'log',
          msg: `first_frame char=${currentCharId} win=${state.winW}x${state.winH} op=${canvas.style.opacity} hidden=${document.hidden}`,
        });
      }
    }
    if (!isPreviewMode) checkCursorHit();
  } catch (err) {
    if (!loggedRenderErr) {
      loggedRenderErr = true;
      logStage('ANIMATE_ERR: ' + (err?.stack || err), true);
    }
  }
}

// Initial boot
if (urlParams.get('thumb') === '1') {
  camera.fov = 20;
  camera.position.set(0, 1.24, 1.85);
  camera.lookAt(0, 1.20, 0);
  camera.updateProjectionMatrix();
  groundShadow.visible = false;
  state.showShadow = false;
}
if (isPreviewMode) {
  camera.fov = 26;
  camera.position.set(0, 1.15, previewZoomZ);
  camera.lookAt(0, 1.02, 0);
  camera.updateProjectionMatrix();
  if (bubbleEl) bubbleEl.style.display = 'none';
  if (pomoPillEl) pomoPillEl.style.display = 'none';
  if (wakePillEl) wakePillEl.style.display = 'none';
  loadCharacter(urlChar || 'rias_gremory');
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ type: 'previewReady' }, '*');
  }
} else if (window.chrome?.webview) {
  window.chrome.webview.postMessage({ type: 'ready' });
} else {
  loadCharacter(urlChar || 'rias_gremory');
}
function rafLoop(now) {
  requestAnimationFrame(rafLoop);
  renderStep(now);
}
requestAnimationFrame(rafLoop);
