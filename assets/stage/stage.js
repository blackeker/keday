import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin, createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { CHARACTER_SPECS } from './characters.js?v=29';
import { createFightEngine } from './fight_engine.js?v=29';
import { createEatingEngine, FOOD_CATALOG } from './eating_engine.js?v=29';
import { createCozyProps } from './cozy_props.js?v=29';
import { createLifeEngine, AFFECTION_ANIMATIONS, BED_SLEEP_ANIMATIONS } from './life_animations.js?v=29';

// ── Mixamo -> VRM Bone Map ──────────────────────────────────────
const mixamoVRMRigMap = {
  mixamorigHips: 'hips', mixamorigSpine: 'spine', mixamorigSpine1: 'chest', mixamorigSpine2: 'upperChest',
  mixamorigNeck: 'neck', mixamorigHead: 'head',
  mixamorigLeftShoulder: 'leftShoulder', mixamorigLeftArm: 'leftUpperArm', mixamorigLeftForeArm: 'leftLowerArm', mixamorigLeftHand: 'leftHand',
  mixamorigRightShoulder: 'rightShoulder', mixamorigRightArm: 'rightUpperArm', mixamorigRightForeArm: 'rightLowerArm', mixamorigRightHand: 'rightHand',
  mixamorigLeftUpLeg: 'leftUpperLeg', mixamorigLeftLeg: 'leftLowerLeg', mixamorigLeftFoot: 'leftFoot', mixamorigLeftToeBase: 'leftToes',
  mixamorigRightUpLeg: 'rightUpperLeg', mixamorigRightLeg: 'rightLowerLeg', mixamorigRightFoot: 'rightFoot', mixamorigRightToeBase: 'rightToes',
};

// ── DOM & WebGL2 Setup ──────────────────────────────────────────
const canvas     = document.getElementById('glCanvas');
const bubbleEl   = document.getElementById('bubble');
const partsEl    = document.getElementById('particles');
const propEl     = document.getElementById('propBadge');
const fightHudEl = document.getElementById('fightHud');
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
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const gl = renderer.getContext();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(26, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 30);
camera.position.set(0, 1.02, 4.02);
camera.lookAt(0, 0.90, 0);

// Studio 3-point anime lighting
const hemiLight = new THREE.HemisphereLight(0xffffff, 0xd4ccf0, 1.35);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfffaf4, 1.55);
keyLight.position.set(1.8, 3.0, 3.2);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x9ed8ff, 0.75);
rimLight.position.set(-2.2, 2.2, -2.5);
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
let opponentMixer = null;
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

    const vrmaNames = ['PeaceSign', 'RunwayModel', 'SurpriseWave', 'FingerGun', 'Showcase', 'Warmup', 'Ceaser'];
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

  if (headBone && spec.ears && pals[spec.ears]) {
    const pal = pals[spec.ears];
    for (const sgn of [-1, 1]) {
      const g = new THREE.Group();
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.12, 16), new THREE.MeshToonMaterial({ color: pal.o }));
      outer.scale.set(1, 1, 0.55); outer.position.y = 0.055;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.085, 12), new THREE.MeshBasicMaterial({ color: pal.i }));
      inner.scale.set(1, 1, 0.35); inner.position.set(0, 0.052, 0.016 * fwdZ);
      g.add(outer, inner);
      g.position.set(sgn * 0.075, 0.135, 0.01 * fwdZ);
      g.rotation.set(0.08 * fwdZ, sgn * 0.1 * fwdZ, -sgn * 0.36);
      headBone.add(g);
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

  // Glowing Angel Halo (Seraph Angel)
  if (headBone && spec.halo) {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.011, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0xffe46b })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.23, 0);
    headBone.add(halo);
  }

  // Cyber Visor
  if (headBone && spec.visor) {
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.112, 0.112, 0.038, 24, 1, true, -0.7, 1.4),
      new THREE.MeshBasicMaterial({ color: 0x00eeff, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    visor.position.set(0, 0.045, 0.01 * fwdZ);
    if (fwdZ < 0) visor.rotation.y = Math.PI;
    headBone.add(visor);
  }

  // Demon / Angel Wings (Proper sculpted scalloped wing shape)
  if (chestBone && spec.wings) {
    const isAngel = (spec.wings === 'angel');
    const wShape = new THREE.Shape();
    wShape.moveTo(0, 0.02);
    wShape.quadraticCurveTo(0.18, 0.24, 0.38, 0.18);
    wShape.quadraticCurveTo(0.32, 0.04, 0.28, -0.04);
    wShape.quadraticCurveTo(0.21, -0.01, 0.16, -0.10);
    wShape.quadraticCurveTo(0.10, -0.04, 0.03, -0.12);
    wShape.closePath();
    const wGeo = new THREE.ShapeGeometry(wShape, 12);
    const wMat = new THREE.MeshToonMaterial({ color: isAngel ? 0xfafcff : 0x2a0f1e, side: THREE.DoubleSide });
    for (const sgn of [-1, 1]) {
      const wing = new THREE.Mesh(wGeo, wMat);
      wing.scale.set(sgn, 1, 1);
      wing.position.set(sgn * 0.06, 0.08, -0.11 * fwdZ);
      wing.rotation.set(0.12 * fwdZ, -sgn * 0.35 * fwdZ, sgn * 0.08);
      chestBone.add(wing);
    }
  }

  if (headBone && spec.hat === 'maid') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.015, 10, 28, Math.PI), new THREE.MeshToonMaterial({ color: 0xffffff }));
    band.position.set(0, 0.075, 0.015 * fwdZ); band.rotation.x = -0.25 * fwdZ;
    headBone.add(band);
  } else if (headBone && spec.hat === 'witch') {
    const hg = new THREE.Group();
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.23, 0.014, 28), new THREE.MeshToonMaterial({ color: 0x452475 }));
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 24), new THREE.MeshToonMaterial({ color: 0x452475 }));
    cone.position.y = 0.12; cone.rotation.z = -0.14;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.114, 0.024, 24), new THREE.MeshBasicMaterial({ color: 0xffca3a }));
    rib.position.y = 0.02;
    hg.add(brim, cone, rib);
    hg.position.set(0, 0.155, 0); hg.rotation.set(-0.12 * fwdZ, 0, 0.08);
    headBone.add(hg);
  } else if (headBone && spec.hat === 'crown') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffcc22, roughness: 0.25, metalness: 0.75 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.048, 8), gold);
    base.position.set(0, 0.175, 0.01 * fwdZ);
    headBone.add(base);
  }

  if (hipsBone && spec.tail && pals[spec.tail]) {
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
  return { tailSegs, fwdZ };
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
let modelForwardYaw = 0; // VRM0 faces -Z (+PI to face camera), VRM1 faces +Z (0)
let targetYaw = 0;
let currentYaw = 0;
let loadSeq = 0;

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
  nameTag: '',
  accessory: 0,
  foodIdx: 0,
  eatAnimIdx: -1,
  affectionIdx: 0,
  sleepIdx: 0,
  activeAura: 0,
  activeGear: 0,
  unlockedMask: 0,
};
let hasCompletedFirstLoad = false;

let lastHoverOver = false;
let blinkTimer = 2.0;
let blinkPhase = 0;

function disposeCurrentModel() {
  if (currentMixer) {
    currentMixer.stopAllAction();
    currentMixer = null;
  }
  currentActions = {};
  activeAction = null;
  activeClipKey = '';
  currentTailSegs = [];
  if (currentVrm) {
    VRMUtils.deepDispose(currentVrm.scene);
    rootPivot.remove(currentVrm.scene);
    currentVrm = null;
    currentModel = null;
  } else if (currentModel) {
    rootPivot.remove(currentModel);
    currentModel.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => m.dispose());
      }
    });
    currentModel = null;
  }
}

function logStage(msg) {
  console.log('[Keday3D]', msg);
  if (window.chrome?.webview) {
    window.chrome.webview.postMessage({ type: 'log', msg: String(msg) });
  }
}
window.addEventListener('error', (e) => logStage('WIN_ERR: ' + e.message));
window.addEventListener('unhandledrejection', (e) => logStage('REJ: ' + e.reason));

async function loadCharacter(charId) {
  if (charId === currentCharId) return;
  currentCharId = charId;
  const seq = ++loadSeq;
  logStage('loadCharacter start: ' + charId);

  await ensureSharedMotionsLoaded();
  if (seq !== loadSeq) return;
  logStage('motions loaded, xbot=' + !!mixamoRawClips.idle);

  disposeCurrentModel();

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
    logStage('loading gltf: ' + url);
    const gltf = await gltfLoader.loadAsync(url);
    if (seq !== loadSeq) return;
    logStage('gltf loaded! has vrm=' + !!gltf.userData?.vrm);

    const vrm = gltf.userData?.vrm || null;
    if (vrm) {
      VRMUtils.removeUnnecessaryVertices(vrm.scene);
      VRMUtils.removeUnnecessaryJoints(vrm.scene);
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
      currentYaw = 0;
      rootPivot.rotation.y = 0;

      styleVrmMaterials(vrm, spec);
      const gear = attachNekoGear(vrm, spec);
      currentTailSegs = gear.tailSegs;

      if (vrm.lookAt) vrm.lookAt.target = lookAtTarget;

      currentVrm = vrm;
      currentModel = vrm.scene;
      rootPivot.add(vrm.scene);

      // Build AnimationMixer & bind clips
      currentMixer = new THREE.AnimationMixer(vrm.scene);
      const addClip = (key, clip) => {
        if (!clip) return;
        const act = currentMixer.clipAction(clip);
        currentActions[key] = act;
      };

      if (mixamoRawClips.idle)       addClip('idle',       retargetMixamoClip(mixamoRawClips.idle, vrm, mixamoScene));
      if (mixamoRawClips.walk)       addClip('walk',       retargetMixamoClip(mixamoRawClips.walk, vrm, mixamoScene));
      if (mixamoRawClips.run)        addClip('run',        retargetMixamoClip(mixamoRawClips.run, vrm, mixamoScene));
      if (mixamoRawClips.agree)      addClip('agree',      retargetMixamoClip(mixamoRawClips.agree, vrm, mixamoScene));
      if (mixamoRawClips.headshake)  addClip('headshake',  retargetMixamoClip(mixamoRawClips.headshake, vrm, mixamoScene));
      if (mixamoRawClips.sad_pose)   addClip('sad_pose',   retargetMixamoClip(mixamoRawClips.sad_pose, vrm, mixamoScene));
      if (mixamoRawClips.sneak_pose) addClip('sneak_pose', retargetMixamoClip(mixamoRawClips.sneak_pose, vrm, mixamoScene));
      if (mixamoRawClips.dance)      addClip('dance',      retargetMixamoClip(mixamoRawClips.dance, vrm, mixamoRawClips.danceScene || mixamoScene));

      for (const [k, anim] of Object.entries(vrmaRawCache)) {
        try {
          const clip = normalizeVrmaHips(createVRMAnimationClip(anim, vrm), vrm);
          addClip(k.toLowerCase(), clip);
        } catch (e) {}
      }

      playClip('idle', 0);
    } else {
      // Rigged 3D Animal GLB
      const obj = gltf.scene;
      if (spec.tint) {
        obj.traverse((o) => {
          if (o.isMesh && o.material) {
            o.material = o.material.clone();
            o.material.color.setHex(spec.tint);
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
      currentYaw = 0;
      rootPivot.rotation.y = 0;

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
    if (hasCompletedFirstLoad) {
      lifeEngine.triggerCharacterTransform();
      const entranceClips = ['showcase', 'peacesign', 'surprisewave', 'fingergun'];
      const availEnt = entranceClips.filter((k) => currentActions[k]);
      if (availEnt.length > 0) {
        playClip(availEnt[Math.floor(Math.random() * availEnt.length)], 0.18, 1.1);
      }
    }
    hasCompletedFirstLoad = true;
    logStage('character ready! actions=' + Object.keys(currentActions).join(','));
  } catch (err) {
    logStage('Model load failed: ' + (err?.stack || err));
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
  if (!currentModel) return;
  if (state.colorTheme === 1) {
    hemiLight.color.setHex(0xffe0b2); keyLight.color.setHex(0xffcc80); rimLight.color.setHex(0xd4a373);
  } else if (state.colorTheme === 2) {
    hemiLight.color.setHex(0xd0e8ff); keyLight.color.setHex(0xff55cc); rimLight.color.setHex(0x00ffff);
  } else if (state.colorTheme === 3) {
    hemiLight.color.setHex(0x88f0ff); keyLight.color.setHex(0x44ddff); rimLight.color.setHex(0x00ffff);
  } else {
    hemiLight.color.setHex(0xffffff); keyLight.color.setHex(0xfffaf4); rimLight.color.setHex(0x9ed8ff);
  }
  canvas.style.opacity = String(state.opacity);
}

// ── Map C++ NekoState to 3D Animation & Yaw ─────────────────────
let idleVarietyTimer = 5.5;
let idleVarietyClip  = 'idle';

function updateAnimationFromState() {
  if (!currentModel) return;

  let desiredClip = 'idle';
  let desiredTimeScale = 1.0;
  let desiredRelYaw = 0; // 0 = facing camera (South)

  if (state.isDragging || state.isFalling) {
    desiredClip = 'idle'; // Driven by applyProceduralAirPose (gliding/dangling, NEVER running!)
    desiredTimeScale = 0.5;
    desiredRelYaw = THREE.MathUtils.clamp(state.vx * 0.0012, -0.5, 0.5);
  } else {
    switch (state.nekoState) {
      case 'n':  desiredClip = 'walk'; desiredRelYaw = Math.PI; break;
      case 'ne': desiredClip = state.isFastRun ? 'run' : 'walk'; desiredRelYaw = Math.PI * 0.68; break;
      case 'e':  desiredClip = state.isFastRun ? 'run' : 'walk'; desiredRelYaw = Math.PI * 0.45; break;
      case 'se': desiredClip = state.isFastRun ? 'run' : 'walk'; desiredRelYaw = Math.PI * 0.25; break;
      case 's':  desiredClip = 'walk'; desiredRelYaw = 0; break;
      case 'sw': desiredClip = state.isFastRun ? 'run' : 'walk'; desiredRelYaw = -Math.PI * 0.25; break;
      case 'w':  desiredClip = state.isFastRun ? 'run' : 'walk'; desiredRelYaw = -Math.PI * 0.45; break;
      case 'nw': desiredClip = state.isFastRun ? 'run' : 'walk'; desiredRelYaw = -Math.PI * 0.68; break;
      case 'climb_e': desiredClip = 'idle'; desiredRelYaw = Math.PI * 0.42; break;
      case 'climb_w': desiredClip = 'idle'; desiredRelYaw = -Math.PI * 0.42; break;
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
  playClip(desiredClip, 0.30, desiredTimeScale);
}

// ── Procedural 3D Sitting, Air-Gliding, Climbing & Extra Poses ──
let sitBlend = 0.0;
let airBlend = 0.0;
let climbBlend = 0.0;
let extraPoseBlend = 0.0;

function setVrmBoneLerp(vrm, name, rx, ry, rz, alpha) {
  const nd = vrm.humanoid.getNormalizedBoneNode(name);
  if (!nd) return;
  const isVRM0 = (vrm.meta?.metaVersion === '0');
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
  if (isVRM0) { q.x = -q.x; q.z = -q.z; }
  nd.quaternion.slerp(q, alpha);
}

function applyProceduralPoses(vrm, dt, t) {
  if (!vrm?.humanoid) return;

  // 1. Mid-air Gliding / Dangling when grabbed by mouse or falling
  const wantAir = state.isDragging || state.isFalling;
  airBlend = THREE.MathUtils.lerp(airBlend, wantAir ? 1.0 : 0.0, Math.min(1, dt * 10.0));
  if (airBlend > 0.01) {
    const kick = Math.sin(t * 7.5) * 0.28;
    const flap = Math.sin(t * 5.0) * 0.14;
    if (state.isFalling && !state.isDragging) {
      // Cute skydiving / gliding pose!
      setVrmBoneLerp(vrm, 'leftUpperArm',   0.15, 0.0, -0.32 + flap, airBlend);
      setVrmBoneLerp(vrm, 'rightUpperArm',  0.15, 0.0,  0.32 - flap, airBlend);
      setVrmBoneLerp(vrm, 'leftLowerArm',  -0.35, 0.0, -0.15, airBlend);
      setVrmBoneLerp(vrm, 'rightLowerArm', -0.35, 0.0,  0.15, airBlend);
      setVrmBoneLerp(vrm, 'leftUpperLeg',   0.25, 0.0,  0.12, airBlend);
      setVrmBoneLerp(vrm, 'rightUpperLeg',  0.25, 0.0, -0.12, airBlend);
      setVrmBoneLerp(vrm, 'leftLowerLeg',   0.45, 0.0,  0.0,  airBlend);
      setVrmBoneLerp(vrm, 'rightLowerLeg',  0.45, 0.0,  0.0,  airBlend);
    } else {
      // Held by cursor: dangling gently kicking legs + balanced arms!
      setVrmBoneLerp(vrm, 'leftUpperArm',  -0.1,  0.0, -0.65 + flap, airBlend);
      setVrmBoneLerp(vrm, 'rightUpperArm', -0.1,  0.0,  0.65 - flap, airBlend);
      setVrmBoneLerp(vrm, 'leftLowerArm',  -0.3,  0.0, -0.1, airBlend);
      setVrmBoneLerp(vrm, 'rightLowerArm', -0.3,  0.0,  0.1, airBlend);
      setVrmBoneLerp(vrm, 'leftUpperLeg',  -0.25 + kick, 0.0,  0.06, airBlend);
      setVrmBoneLerp(vrm, 'rightUpperLeg', -0.25 - kick, 0.0, -0.06, airBlend);
      setVrmBoneLerp(vrm, 'leftLowerLeg',   0.65 - kick * 0.5, 0.0, 0.0, airBlend);
      setVrmBoneLerp(vrm, 'rightLowerLeg',  0.65 + kick * 0.5, 0.0, 0.0, airBlend);
    }
    return;
  }

  // 2. Window Side-Edge Climbing Animation!
  const wantClimb = (state.nekoState === 'climb_e' || state.nekoState === 'climb_w');
  climbBlend = THREE.MathUtils.lerp(climbBlend, wantClimb ? 1.0 : 0.0, Math.min(1, dt * 10.0));
  if (climbBlend > 0.01) {
    const c = Math.sin(t * 8.5);
    setVrmBoneLerp(vrm, 'spine',         0.12, 0.0, 0.0, climbBlend);
    setVrmBoneLerp(vrm, 'leftUpperArm', -1.8 + c * 0.55,  0.1, -0.25, climbBlend);
    setVrmBoneLerp(vrm, 'rightUpperArm',-1.8 - c * 0.55, -0.1,  0.25, climbBlend);
    setVrmBoneLerp(vrm, 'leftLowerArm', -0.85, 0.0, 0.0, climbBlend);
    setVrmBoneLerp(vrm, 'rightLowerArm',-0.85, 0.0, 0.0, climbBlend);
    setVrmBoneLerp(vrm, 'leftUpperLeg', -0.65 - c * 0.45, 0.0,  0.08, climbBlend);
    setVrmBoneLerp(vrm, 'rightUpperLeg',-0.65 + c * 0.45, 0.0, -0.08, climbBlend);
    setVrmBoneLerp(vrm, 'leftLowerLeg',  1.05 + c * 0.35, 0.0, 0.0, climbBlend);
    setVrmBoneLerp(vrm, 'rightLowerLeg', 1.05 - c * 0.35, 0.0, 0.0, climbBlend);
    return;
  }

  // 3. Extra Idle Variety Procedural Poses ('shy', 'stretch', 'twirl')
  const isExtra = (state.nekoState === 'idle' && ['shy', 'stretch', 'twirl'].includes(idleVarietyClip));
  extraPoseBlend = THREE.MathUtils.lerp(extraPoseBlend, isExtra ? 1.0 : 0.0, Math.min(1, dt * 5.0));
  if (extraPoseBlend > 0.01) {
    if (idleVarietyClip === 'shy') {
      const tilt = Math.sin(t * 1.5) * 0.08;
      setVrmBoneLerp(vrm, 'head', 0.12, tilt, 0.14, extraPoseBlend);
      setVrmBoneLerp(vrm, 'leftUpperArm',  -0.55, -0.35, -0.95, extraPoseBlend);
      setVrmBoneLerp(vrm, 'rightUpperArm', -0.55,  0.35,  0.95, extraPoseBlend);
      setVrmBoneLerp(vrm, 'leftLowerArm',  -1.15, -0.25,  0.0,  extraPoseBlend);
      setVrmBoneLerp(vrm, 'rightLowerArm', -1.15,  0.25,  0.0,  extraPoseBlend);
    } else if (idleVarietyClip === 'stretch') {
      const sway = Math.sin(t * 2.2) * 0.12;
      setVrmBoneLerp(vrm, 'spine', -0.08, 0.0, sway, extraPoseBlend);
      setVrmBoneLerp(vrm, 'leftUpperArm',  -2.45, 0.0, -0.25, extraPoseBlend);
      setVrmBoneLerp(vrm, 'rightUpperArm', -2.45, 0.0,  0.25, extraPoseBlend);
      setVrmBoneLerp(vrm, 'leftLowerArm',  -0.35, 0.0,  0.0,  extraPoseBlend);
      setVrmBoneLerp(vrm, 'rightLowerArm', -0.35, 0.0,  0.0,  extraPoseBlend);
    } else if (idleVarietyClip === 'twirl') {
      rootPivot.rotation.y += dt * 4.2;
      setVrmBoneLerp(vrm, 'leftUpperArm',  -0.1, 0.0, -0.35, extraPoseBlend);
      setVrmBoneLerp(vrm, 'rightUpperArm', -0.1, 0.0,  0.35, extraPoseBlend);
    }
  }

  // 4. Natural Seated Pose (Tired, Coding, Box — Eating & Bed-Sleep are driven by their own 3D engines!)
  const wantSit = ['tired', 'coding', 'box'].includes(state.nekoState);
  sitBlend = THREE.MathUtils.lerp(sitBlend, wantSit ? 1.0 : 0.0, Math.min(1, dt * 6.0));
  if (sitBlend < 0.01) return;

  const hips = vrm.humanoid.getNormalizedBoneNode('hips');
  if (hips) {
    const restH = vrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
    hips.position.y = THREE.MathUtils.lerp(hips.position.y, restH * 0.48, sitBlend);
  }

  const breathe = Math.sin(t * 2.0) * 0.025;
  const sway = Math.sin(t * 1.1) * 0.05;
  setVrmBoneLerp(vrm, 'leftUpperLeg',  -1.38,  0.08,  0.10, sitBlend);
  setVrmBoneLerp(vrm, 'rightUpperLeg', -1.38, -0.08, -0.10, sitBlend);
  setVrmBoneLerp(vrm, 'leftLowerLeg',   1.48,  0.0,   0.0,  sitBlend);
  setVrmBoneLerp(vrm, 'rightLowerLeg',  1.48,  0.0,   0.0,  sitBlend);
  setVrmBoneLerp(vrm, 'leftFoot',       0.22,  0.0,   0.0,  sitBlend);
  setVrmBoneLerp(vrm, 'rightFoot',      0.22,  0.0,   0.0,  sitBlend);
  setVrmBoneLerp(vrm, 'spine',          0.08 + breathe, sway * 0.4, 0, sitBlend);
  setVrmBoneLerp(vrm, 'chest',          0.06 + breathe, sway * 0.4, 0, sitBlend);
  setVrmBoneLerp(vrm, 'head',           state.nekoState === 'sleep' ? 0.22 : 0.04, sway, 0.04, sitBlend);
  setVrmBoneLerp(vrm, 'leftUpperArm',  -0.25, -0.15, -1.18, sitBlend);
  setVrmBoneLerp(vrm, 'rightUpperArm', -0.25,  0.15,  1.18, sitBlend);
  setVrmBoneLerp(vrm, 'leftLowerArm',  -0.35, -0.20, -0.15, sitBlend);
  setVrmBoneLerp(vrm, 'rightLowerArm', -0.35,  0.20,  0.15, sitBlend);
}

// ── Expressions, Blinking & LookAt ──────────────────────────────
function updateVrmMicroLife(dt, t) {
  if (!currentVrm) return;
  const em = currentVrm.expressionManager;
  if (em) {
    // Automatic natural blinking
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      blinkPhase = 1.0;
      blinkTimer = 2.4 + Math.random() * 3.2;
    }
    let blinkVal = 0;
    if (blinkPhase > 0) {
      blinkPhase = Math.max(0, blinkPhase - dt * 6.5);
      blinkVal = Math.sin(blinkPhase * Math.PI);
    }

    const isHappy = ['dancing', 'eating', 'scratch', 'alert'].includes(state.nekoState);
    const isSurprised = state.isDragging || state.isFalling;
    const isSleepy = ['sleep', 'tired'].includes(state.nekoState);

    try {
      em.setValue('blink', isSleepy ? 0.88 : blinkVal);
      if (!['eating', 'affection', 'sleep'].includes(state.nekoState)) {
        em.setValue('happy', isHappy ? 0.85 : 0.0);
        em.setValue('surprised', isSurprised ? 0.8 : 0.0);
        em.setValue('relaxed', isSleepy ? 0.7 : 0.0);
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

  // Smooth mouse eye tracking
  if (state.cursorX >= 0 && state.cursorY >= 0 && state.winW > 0 && state.winH > 0) {
    const nx = (state.cursorX / state.winW) * 2 - 1;
    const ny = -((state.cursorY / state.winH) * 2 - 1);
    lookAtTarget.position.x = THREE.MathUtils.lerp(lookAtTarget.position.x, THREE.MathUtils.clamp(nx * 1.4, -1.6, 1.6), 0.14);
    lookAtTarget.position.y = THREE.MathUtils.lerp(lookAtTarget.position.y, THREE.MathUtils.clamp(1.25 + ny * 0.9, 0.4, 2.2), 0.14);
  } else {
    lookAtTarget.position.x = THREE.MathUtils.lerp(lookAtTarget.position.x, Math.sin(t * 0.7) * 0.25, 0.05);
    lookAtTarget.position.y = THREE.MathUtils.lerp(lookAtTarget.position.y, 1.32, 0.05);
  }

  // Tail physics wag
  for (let i = 0; i < currentTailSegs.length; i++) {
    const spd = (state.nekoState === 'dancing' || state.nekoState === 'eating') ? 7.0 : 2.8;
    currentTailSegs[i].rotation.z = Math.sin(t * spd - i * 0.55) * 0.14;
  }
}

// ── Hit-Testing (Throttled 1x1 Pixel Alpha Check via WebGL) ─────
const hitPixel = new Uint8Array(4);
let hitFrameCounter = 0;
function checkCursorHit() {
  if (state.cursorX < 0 || state.cursorY < 0 || state.cursorX >= state.winW || state.cursorY >= state.winH) {
    setHover(false);
    return;
  }
  if ((++hitFrameCounter % 3) !== 0) return;
  const dpr = renderer.getPixelRatio();
  const px = Math.floor(state.cursorX * dpr);
  const py = Math.floor((state.winH - 1 - state.cursorY) * dpr);
  if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) {
    setHover(false);
    return;
  }
  gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, hitPixel);
  setHover(hitPixel[3] > 18);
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
function spawnBurstParticles(symbol, count) {
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'particle';
    el.textContent = symbol || '♥';
    el.style.color = symbol === '♥' ? '#ff5e8a' : '#ffd166';
    partsEl.appendChild(el);
    activeParticles.push({
      el,
      x: state.winW * 0.5 + (Math.random() - 0.5) * 38,
      y: state.winH * 0.35 + (Math.random() - 0.5) * 18,
      vx: (Math.random() - 0.5) * 32,
      vy: -38 - Math.random() * 28,
      life: 1.0,
    });
  }
}

function updateHudParticles(dt) {
  for (let i = activeParticles.length - 1; i >= 0; i--) {
    const p = activeParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 1.1;
    if (p.life <= 0) {
      p.el.remove();
      activeParticles.splice(i, 1);
    } else {
      p.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) scale(${0.7 + p.life * 0.45})`;
      p.el.style.opacity = String(Math.min(1, p.life * 1.4));
    }
  }
}

function syncHud() {
  bubbleEl.classList.toggle('dark', !!state.isDarkMode);
  const eatBubble = (!fightEngine.active && state.nekoState === 'eating')
    ? (FOOD_CATALOG[((state.foodIdx % FOOD_CATALOG.length) + FOOD_CATALOG.length) % FOOD_CATALOG.length]?.bubble || '')
    : '';
  const affBubble = (!fightEngine.active && state.nekoState === 'affection')
    ? (AFFECTION_ANIMATIONS[((state.affectionIdx % AFFECTION_ANIMATIONS.length) + AFFECTION_ANIMATIONS.length) % AFFECTION_ANIMATIONS.length]?.bubble || '')
    : '';
  const slpBubble = (!fightEngine.active && state.nekoState === 'sleep')
    ? (BED_SLEEP_ANIMATIONS[((state.sleepIdx % BED_SLEEP_ANIMATIONS.length) + BED_SLEEP_ANIMATIONS.length) % BED_SLEEP_ANIMATIONS.length]?.bubble || '')
    : '';
  const shownBubble = eatBubble || affBubble || state.bubbleText || slpBubble;
  if (shownBubble) {
    if (bubbleEl.textContent !== shownBubble) bubbleEl.textContent = shownBubble;
    bubbleEl.classList.add('visible');
  } else {
    bubbleEl.classList.remove('visible');
  }

  if (state.prop) {
    propEl.textContent = state.prop;
    propEl.classList.add('visible');
  } else {
    propEl.classList.remove('visible');
  }

  groundShadow.visible = !!state.showShadow && !state.isDragging && !state.isFalling;
}

async function setupFightOpponent(oppId) {
  if (!oppId || oppId === opponentCharId) return;
  opponentCharId = oppId;
  if (opponentVrm) {
    VRMUtils.deepDispose(opponentVrm.scene);
    opponentPivot.remove(opponentVrm.scene);
    opponentVrm = null;
  }
  while (opponentPivot.children.length > 0) {
    opponentPivot.remove(opponentPivot.children[0]);
  }
  opponentMixer = null;
  const spec = CHARACTER_SPECS[oppId] || CHARACTER_SPECS.bunny_girl;
  try {
    if (spec.type === 'vrm') {
      const gltf = await gltfLoader.loadAsync(`/models/${spec.file}`);
      const vrm = gltf.userData?.vrm;
      if (!vrm) return;
      VRMUtils.removeUnnecessaryVertices(vrm.scene);
      VRMUtils.removeUnnecessaryJoints(vrm.scene);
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
      opponentMixer = new THREE.AnimationMixer(vrm.scene);
      if (mixamoRawClips.idle) {
        opponentMixer.clipAction(retargetMixamoClip(mixamoRawClips.idle, vrm, mixamoScene)).play();
      }
    } else if (spec.type === 'glb') {
      const gltf = await gltfLoader.loadAsync(`/models/${spec.file}`);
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
  } catch (e) {}
}

const eatingEngine = createEatingEngine({
  THREE,
  scene,
  rootPivot,
  setVrmBoneLerp,
  spawnBurstParticles,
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
if (window.chrome?.webview) {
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
      state.cursorX    = (typeof msg.cursorX === 'number') ? msg.cursorX : state.cursorX;
      state.cursorY    = (typeof msg.cursorY === 'number') ? msg.cursorY : state.cursorY;
      state.showShadow = msg.showShadow !== false;
      state.opacity    = (typeof msg.opacity === 'number') ? msg.opacity : 1.0;
      state.isDarkMode = msg.isDarkMode !== false;
      state.bubbleText = msg.bubbleText || '';
      state.prop       = msg.prop || '';
      state.foodIdx      = (typeof msg.foodIdx === 'number') ? msg.foodIdx : 0;
      state.eatAnimIdx   = (typeof msg.eatAnimIdx === 'number') ? msg.eatAnimIdx : -1;
      state.affectionIdx = (typeof msg.affectionIdx === 'number') ? msg.affectionIdx : 0;
      state.sleepIdx     = (typeof msg.sleepIdx === 'number') ? msg.sleepIdx : 0;
      state.activeAura   = (typeof msg.activeAura === 'number') ? msg.activeAura : 0;
      state.activeGear   = (typeof msg.activeGear === 'number') ? msg.activeGear : 0;
      state.unlockedMask = (typeof msg.unlockedMask === 'number') ? msg.unlockedMask : 0;
      if (msg.isFighting && !fightEngine.active) {
        fightEngine.start(msg.character || 'P1', msg.fightOpponent || 'P2', {
          forcedKoIdx: typeof msg.forcedKoIdx === 'number' ? msg.forcedKoIdx : -1,
          instantKo: !!msg.instantKo,
        });
        setupFightOpponent(msg.fightOpponent);
      } else if (!msg.isFighting && fightEngine.active) {
        fightEngine.stop(currentVrm, opponentVrm);
      }
      if (typeof msg.colorTheme === 'number' && msg.colorTheme !== state.colorTheme) {
        state.colorTheme = msg.colorTheme;
        applyVisualTheme();
      }
      canvas.style.opacity = String(state.opacity);
      updateAnimationFromState();
      syncHud();
    } else if (msg.type === 'fightInput') {
      fightEngine.handleInput(msg.cmd);
    } else if (msg.type === 'burst') {
      spawnBurstParticles(msg.symbol || '♥', msg.count || 6);
    } else if (msg.type === 'loadCustom') {
      loadCharacter(msg.character);
    }
  });
}

// Forward pointer interactions to Win32 host
canvas.addEventListener('pointerdown', (e) => {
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

// ── 60/120 FPS Main Render Loop ─────────────────────────────────
let prevTime = performance.now();
let renderFrameCount = 0;
let loggedFirstReadyFrame = false;
function animate(now) {
  requestAnimationFrame(animate);
  try {
    renderFrameCount++;
    const dt = Math.min(0.05, (now - prevTime) / 1000);
    prevTime = now;
    const t = now * 0.001;

    // Shortest-angle yaw interpolation for smooth 3D turns (skip during twirl, bed sleep, or fight)
    if (!fightEngine.active && state.nekoState !== 'sleep' && !(state.nekoState === 'idle' && idleVarietyClip === 'twirl') && !(state.nekoState === 'affection' && state.affectionIdx === 5)) {
      let diff = ((targetYaw - currentYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      currentYaw += diff * Math.min(1, dt * 10);
      rootPivot.rotation.y = currentYaw;
    }

    // Subtle air dangle tilt when dragged/falling (skip during bed sleep so quaternion isn't overwritten!)
    if (!fightEngine.active && state.nekoState !== 'sleep') {
      const targetTilt = state.isDragging ? THREE.MathUtils.clamp(-state.vx * 0.0008, -0.22, 0.22) : 0;
      rootPivot.rotation.z = THREE.MathUtils.lerp(rootPivot.rotation.z, targetTilt, 0.16);
    }

    if (fightEngine.active) {
      eatingEngine.update(dt, t, false, 0, -1, currentVrm, currentModel);
      cozyProps.update(dt, t, state.nekoState, true, false, false, currentVrm);
      lifeEngine.update(dt, t, { nekoState: 'idle', isFighting: true, currentVrm });
      fightEngine.update(dt, t, currentVrm, opponentVrm);
    } else {
      if (currentMixer && state.nekoState !== 'sleep') currentMixer.update(dt);
      if (currentVrm) applyProceduralPoses(currentVrm, dt, t);
      eatingEngine.update(dt, t, state.nekoState === 'eating', state.foodIdx, state.eatAnimIdx, currentVrm, currentModel);
      cozyProps.update(dt, t, state.nekoState, false, state.isDragging, state.isFalling, currentVrm);
      lifeEngine.update(dt, t, {
        nekoState: state.nekoState,
        affectionIdx: state.affectionIdx,
        sleepIdx: state.sleepIdx,
        activeAura: state.activeAura,
        activeGear: state.activeGear,
        unlockedMask: state.unlockedMask,
        isFighting: false,
        isDragging: state.isDragging,
        isFalling: state.isFalling,
        currentVrm,
      });
    }
    if (!fightEngine.active && state.nekoState === 'idle' && !state.isDragging && !state.isFalling && currentModel) {
      idleVarietyTimer -= dt;
      if (idleVarietyTimer <= 0) {
        idleVarietyTimer = 3.2 + Math.random() * 3.0;
        const pool = [
          'idle', 'warmup', 'showcase', 'fingergun', 'peacesign',
          'runwaymodel', 'surprisewave', 'dance', 'ceaser',
          'shy', 'stretch', 'twirl'
        ];
        const avail = pool.filter((k) => currentActions[k] || ['shy', 'stretch', 'twirl'].includes(k));
        if (avail.length > 0) {
          idleVarietyClip = avail[Math.floor(Math.random() * avail.length)];
          if (currentActions[idleVarietyClip]) {
            playClip(idleVarietyClip, 0.35, 1.0);
          } else {
            playClip('idle', 0.35, 1.0);
          }
        }
      }
    } else if (!fightEngine.active) {
      idleVarietyClip = 'idle';
    }
    if (currentVrm) {
      if (!fightEngine.active) updateVrmMicroLife(dt, t);
      currentVrm.update(dt);
    }
    updateHudParticles(dt);

    renderer.render(scene, camera);
    if (currentVrm && !loggedFirstReadyFrame) {
      loggedFirstReadyFrame = true;
      const h = currentVrm.humanoid?.getRawBoneNode('head');
      const f = currentVrm.humanoid?.getRawBoneNode('leftFoot');
      const hp = new THREE.Vector3(), fp = new THREE.Vector3();
      if (h) h.getWorldPosition(hp);
      if (f) f.getWorldPosition(fp);
      logStage(`rendered! win=${state.winW}x${state.winH} op=${canvas.style.opacity} scale=${currentVrm.scene.scale.y.toFixed(3)} posY=${currentVrm.scene.position.y.toFixed(3)} head=(${hp.x.toFixed(2)},${hp.y.toFixed(2)},${hp.z.toFixed(2)}) foot=(${fp.x.toFixed(2)},${fp.y.toFixed(2)},${fp.z.toFixed(2)})`);
    }
    checkCursorHit();
  } catch (err) {
    if (!loggedFirstReadyFrame) {
      loggedFirstReadyFrame = true;
      logStage('ANIMATE_ERR: ' + (err?.stack || err));
    }
  }
}

// Initial boot
const urlParams = new URLSearchParams(location.search);
const urlChar = urlParams.get('char');
if (urlParams.get('thumb') === '1') {
  camera.fov = 20;
  camera.position.set(0, 1.24, 1.85);
  camera.lookAt(0, 1.20, 0);
  camera.updateProjectionMatrix();
  groundShadow.visible = false;
  state.showShadow = false;
}
if (window.chrome?.webview) {
  window.chrome.webview.postMessage({ type: 'ready' });
} else {
  loadCharacter(urlChar || 'rias_gremory');
}
requestAnimationFrame(animate);
