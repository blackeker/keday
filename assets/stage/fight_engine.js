// ============================================================================
// SoraMate 3D Motion-Capture Fight Engine v3 (Anime Combat + Blood/Injury + 80 KOs)
// - 59 Real Mocap Clips (MMA-Lab 20, Tekken Unarmed 13, IC 6, Mixamo 11, UAL 9)
// - ZERO circular wave rings — 100% sharp anime cross-flares, speed-lines,
//   limb motion-smear ribbons, dash afterimages & 1-frame Manga Impact Frames
// - 3D Blood Droplets + Persistent Ground Blood Puddles + Progressive Wounds
// - 80 Distinct Named K.O. Finisher Effects (KO_FINISHERS[0..79])
// - Pro Fighting Mechanics: Clash, Wall Bounce, Air-Juggle + Ukemi Tech Roll,
//   Just Defend, Guard Gauge & Guard Break, Rage Awakening, Counter-Hit & Slow-Mo KO
// ============================================================================

import { FBXLoader } from './lib/FBXLoader.js';
import { createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { CHARACTER_LIST } from './characters.js?v=38';
import { createAnimeFightVfx, KO_FINISHERS } from './fight_vfx.js?v=38';
import { createKoChoreographer } from './ko_animations.js?v=38';
import { getAudioBus, disposeObject3D } from './audio_bus.js?v=38';
import { MIXAMO_VRM_RIG_MAP as MIXAMO_VRM_MAP } from './ik_utils.js?v=38';
import { renderRichText } from './symbols.js?v=38';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// Map character IDs -> Customized Display Name & Unique 0..79 K.O. Index
const CHAR_DISPLAY_NAMES = {};
const CHAR_KO_INDEX = {};
if (Array.isArray(CHARACTER_LIST)) {
  let humIdx = 0;
  for (const c of CHARACTER_LIST) {
    if (c?.id && c?.name) {
      CHAR_DISPLAY_NAMES[c.id] = c.name;
      CHAR_KO_INDEX[c.id] = humIdx % KO_FINISHERS.length;
      humIdx++;
    }
  }
}

const COMBO_SCALING = [1.0, 0.90, 0.82, 0.74, 0.66, 0.58, 0.50];

// ── 1. UAL Full Body + 30-Finger Bone Rig Map (Mixamo map imported from ik_utils) ─
const UAL_VRM_MAP = {
  'DEF-hips': 'hips',
  'DEF-spine.001': 'spine',
  'DEF-spine.002': 'chest',
  'DEF-spine.003': 'upperChest',
  'DEF-neck': 'neck',
  'DEF-head': 'head',
  'DEF-shoulder.L': 'leftShoulder',
  'DEF-upper_arm.L': 'leftUpperArm',
  'DEF-forearm.L': 'leftLowerArm',
  'DEF-hand.L': 'leftHand',
  'DEF-shoulder.R': 'rightShoulder',
  'DEF-upper_arm.R': 'rightUpperArm',
  'DEF-forearm.R': 'rightLowerArm',
  'DEF-hand.R': 'rightHand',
  'DEF-thigh.L': 'leftUpperLeg',
  'DEF-shin.L': 'leftLowerLeg',
  'DEF-foot.L': 'leftFoot',
  'DEF-toe.L': 'leftToes',
  'DEF-thigh.R': 'rightUpperLeg',
  'DEF-shin.R': 'rightLowerLeg',
  'DEF-foot.R': 'rightFoot',
  'DEF-toe.R': 'rightToes',
  'DEF-thumb.01.L': 'leftThumbMetacarpal',
  'DEF-thumb.02.L': 'leftThumbProximal',
  'DEF-thumb.03.L': 'leftThumbDistal',
  'DEF-f_index.01.L': 'leftIndexProximal',
  'DEF-f_index.02.L': 'leftIndexIntermediate',
  'DEF-f_index.03.L': 'leftIndexDistal',
  'DEF-f_middle.01.L': 'leftMiddleProximal',
  'DEF-f_middle.02.L': 'leftMiddleIntermediate',
  'DEF-f_middle.03.L': 'leftMiddleDistal',
  'DEF-f_ring.01.L': 'leftRingProximal',
  'DEF-f_ring.02.L': 'leftRingIntermediate',
  'DEF-f_ring.03.L': 'leftRingDistal',
  'DEF-f_pinky.01.L': 'leftLittleProximal',
  'DEF-f_pinky.02.L': 'leftLittleIntermediate',
  'DEF-f_pinky.03.L': 'leftLittleDistal',
  'DEF-thumb.01.R': 'rightThumbMetacarpal',
  'DEF-thumb.02.R': 'rightThumbProximal',
  'DEF-thumb.03.R': 'rightThumbDistal',
  'DEF-f_index.01.R': 'rightIndexProximal',
  'DEF-f_index.02.R': 'rightIndexIntermediate',
  'DEF-f_index.03.R': 'rightIndexDistal',
  'DEF-f_middle.01.R': 'rightMiddleProximal',
  'DEF-f_middle.02.R': 'rightMiddleIntermediate',
  'DEF-f_middle.03.R': 'rightMiddleDistal',
  'DEF-f_ring.01.R': 'rightRingProximal',
  'DEF-f_ring.02.R': 'rightRingIntermediate',
  'DEF-f_ring.03.R': 'rightRingDistal',
  'DEF-f_pinky.01.R': 'rightLittleProximal',
  'DEF-f_pinky.02.R': 'rightLittleIntermediate',
  'DEF-f_pinky.03.R': 'rightLittleDistal',
};

// ── 2. Procedural WebAudio Combat SFX Synthesizer (Shared Master Bus) ───────
class CombatAudioEngine {
  playWhoosh(pitch = 220) {
    const bus = getAudioBus();
    if (!bus) return;
    const { ctx: c, dest } = bus;
    const now = c.currentTime;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.4, now + 0.13);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(dest);
    osc.start(now); osc.stop(now + 0.15);
  }
  playHit(heavy = false, ultimate = false) {
    const bus = getAudioBus();
    if (!bus) return;
    const { ctx: c, dest } = bus;
    const now = c.currentTime;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = ultimate ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(ultimate ? 170 : (heavy ? 140 : 200), now);
    osc.frequency.exponentialRampToValueAtTime(30, now + (ultimate ? 0.36 : (heavy ? 0.22 : 0.12)));
    gain.gain.setValueAtTime(ultimate ? 0.30 : (heavy ? 0.22 : 0.13), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (ultimate ? 0.38 : 0.23));
    osc.connect(gain).connect(dest);
    osc.start(now); osc.stop(now + 0.39);
  }
  playClash() {
    const bus = getAudioBus();
    if (!bus) return;
    const { ctx: c, dest } = bus;
    const now = c.currentTime;
    for (const f of [820, 1240, 1780]) {
      const osc = c.createOscillator(), gain = c.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.35, now + 0.12);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain).connect(dest);
      osc.start(now); osc.stop(now + 0.19);
    }
  }
  playParry() {
    const bus = getAudioBus();
    if (!bus) return;
    const { ctx: c, dest } = bus;
    const now = c.currentTime;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(1680, now + 0.08);
    gain.gain.setValueAtTime(0.10, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(dest);
    osc.start(now); osc.stop(now + 0.15);
  }
  playGuardBreak() {
    const bus = getAudioBus();
    if (!bus) return;
    const { ctx: c, dest } = bus;
    const now = c.currentTime;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.28);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    osc.connect(gain).connect(dest);
    osc.start(now); osc.stop(now + 0.31);
  }
}

// ── 3. Pure Unarmed MMA / Muay Thai / Tekken / Boxing Mocap Arsenal ─────────
const MOCAP_MOVES = {
  mma_jab: {
    clip: 'mma_jab', timeScale: 1.45, range: 0.56, meterGain: 12, limb: 'leftHand',
    hits: [{ u: 0.36, dmg: 8, kb: 0.9, launch: 0, type: 'light', zone: 'head' }],
  },
  mma_cross: {
    clip: 'mma_cross', timeScale: 1.45, range: 0.60, meterGain: 16, limb: 'rightHand',
    hits: [{ u: 0.40, dmg: 14, kb: 2.3, launch: 0.05, type: 'heavy', zone: 'head' }],
  },
  mma_jab_cross: {
    clip: 'mma_jab_cross', timeScale: 1.50, range: 0.60, meterGain: 22, limb: 'rightHand',
    hits: [
      { u: 0.28, dmg: 7, kb: 0.6, launch: 0, type: 'light', zone: 'head', limb: 'leftHand' },
      { u: 0.56, dmg: 12, kb: 2.4, launch: 0.06, type: 'heavy', zone: 'head', limb: 'rightHand' },
    ],
  },
  mma_lead_hook: {
    clip: 'mma_lead_hook', timeScale: 1.45, range: 0.56, meterGain: 18, limb: 'leftHand',
    hits: [{ u: 0.42, dmg: 14, kb: 2.4, launch: 0.06, type: 'heavy', zone: 'head' }],
  },
  mma_rear_hook: {
    clip: 'mma_rear_hook', timeScale: 1.25, range: 0.56, meterGain: 19, limb: 'rightHand',
    hits: [{ u: 0.45, dmg: 16, kb: 2.9, launch: 0.08, type: 'heavy', zone: 'head' }],
  },
  mma_uppercut: {
    clip: 'mma_uppercut', timeScale: 1.50, range: 0.54, meterGain: 20, limb: 'leftHand',
    hits: [{ u: 0.44, dmg: 16, kb: 1.9, launch: 0.36, type: 'heavy', zone: 'head' }],
  },
  mma_body_upper: {
    clip: 'mma_body_upper', timeScale: 1.50, range: 0.54, meterGain: 20, limb: 'rightHand',
    hits: [{ u: 0.44, dmg: 16, kb: 2.0, launch: 0.14, type: 'heavy', zone: 'body' }],
  },
  ual_jab: {
    clip: 'ual_jab', timeScale: 1.35, range: 0.56, meterGain: 13, limb: 'leftHand',
    hits: [{ u: 0.34, dmg: 9, kb: 1.1, launch: 0, type: 'light', zone: 'head' }],
  },
  ual_cross: {
    clip: 'ual_cross', timeScale: 1.35, range: 0.60, meterGain: 18, limb: 'rightHand',
    hits: [{ u: 0.38, dmg: 15, kb: 2.6, launch: 0.08, type: 'heavy', zone: 'head' }],
  },
  mma_lead_elbow: {
    clip: 'mma_lead_elbow', timeScale: 1.50, range: 0.52, meterGain: 18, limb: 'leftLowerArm',
    hits: [{ u: 0.42, dmg: 15, kb: 2.1, launch: 0.05, type: 'heavy', zone: 'head' }],
  },
  mma_rear_elbow: {
    clip: 'mma_rear_elbow', timeScale: 1.50, range: 0.52, meterGain: 19, limb: 'rightLowerArm',
    hits: [{ u: 0.44, dmg: 16, kb: 2.5, launch: 0.06, type: 'heavy', zone: 'head' }],
  },
  mma_elbow_combo: {
    clip: 'mma_elbow_combo', timeScale: 1.55, range: 0.54, meterGain: 26, limb: 'rightHand',
    hits: [
      { u: 0.30, dmg: 9, kb: 0.8, launch: 0, type: 'light', zone: 'head', limb: 'leftLowerArm' },
      { u: 0.62, dmg: 13, kb: 2.5, launch: 0.28, type: 'heavy', zone: 'body', limb: 'rightHand' },
    ],
  },
  mma_clinch_knee: {
    clip: 'mma_clinch_knee', timeScale: 1.25, range: 0.50, meterGain: 18, limb: 'leftLowerLeg',
    hits: [{ u: 0.46, dmg: 15, kb: 2.2, launch: 0.16, type: 'heavy', zone: 'body' }],
  },
  mma_rear_knee: {
    clip: 'mma_rear_knee', timeScale: 1.55, range: 0.54, meterGain: 22, limb: 'rightLowerLeg',
    hits: [{ u: 0.46, dmg: 18, kb: 2.9, launch: 0.24, type: 'heavy', zone: 'body' }],
  },
  mma_teep: {
    clip: 'mma_teep', timeScale: 1.50, range: 0.64, meterGain: 15, limb: 'leftFoot',
    hits: [{ u: 0.42, dmg: 11, kb: 3.6, launch: 0.04, type: 'light', zone: 'body' }],
  },
  mma_leg_kick: {
    clip: 'mma_leg_kick', timeScale: 1.40, range: 0.60, meterGain: 16, limb: 'rightFoot',
    hits: [{ u: 0.44, dmg: 13, kb: 1.6, launch: 0.06, type: 'light', zone: 'legs' }],
  },
  mma_lead_kick: {
    clip: 'mma_lead_kick', timeScale: 1.45, range: 0.62, meterGain: 17, limb: 'leftFoot',
    hits: [{ u: 0.44, dmg: 14, kb: 2.3, launch: 0.08, type: 'heavy', zone: 'body' }],
  },
  mma_body_kick: {
    clip: 'mma_body_kick', timeScale: 1.40, range: 0.64, meterGain: 20, limb: 'rightFoot',
    hits: [{ u: 0.46, dmg: 17, kb: 3.1, launch: 0.14, type: 'heavy', zone: 'body' }],
  },
  mma_head_kick: {
    clip: 'mma_head_kick', timeScale: 1.55, range: 0.66, meterGain: 25, limb: 'rightFoot',
    hits: [{ u: 0.48, dmg: 21, kb: 3.8, launch: 0.26, type: 'heavy', zone: 'head' }],
  },
  tk_kick1: {
    clip: 'tk_kick1', timeScale: 1.40, range: 0.62, meterGain: 18, limb: 'rightFoot',
    hits: [{ u: 0.45, dmg: 15, kb: 2.8, launch: 0.12, type: 'heavy', zone: 'body' }],
  },
  tk_kick2: {
    clip: 'tk_kick2', timeScale: 1.35, range: 0.62, meterGain: 18, limb: 'leftFoot',
    hits: [{ u: 0.46, dmg: 15, kb: 2.9, launch: 0.14, type: 'heavy', zone: 'head' }],
  },
  tk_360_high: {
    clip: 'tk_360_high', timeScale: 1.75, range: 0.66, meterGain: 26, limb: 'rightFoot',
    hits: [{ u: 0.52, dmg: 21, kb: 3.9, launch: 0.32, type: 'heavy', zone: 'head' }],
  },
  tk_360_low: {
    clip: 'tk_360_low', timeScale: 1.60, range: 0.64, meterGain: 22, limb: 'rightFoot',
    hits: [{ u: 0.50, dmg: 16, kb: 2.5, launch: 0.28, type: 'heavy', zone: 'legs' }],
  },
  tk_backhand: {
    clip: 'tk_backhand', timeScale: 1.75, range: 0.60, meterGain: 22, limb: 'rightHand',
    hits: [{ u: 0.48, dmg: 18, kb: 3.4, launch: 0.12, type: 'heavy', zone: 'head' }],
  },
  tk_jump_atk: {
    clip: 'tk_jump_atk', timeScale: 1.85, range: 0.68, meterGain: 26, limb: 'rightFoot',
    hits: [{ u: 0.56, dmg: 21, kb: 3.8, launch: 0.34, type: 'heavy', zone: 'head' }],
  },
  mma_double_leg: {
    clip: 'mma_double_leg', timeScale: 1.45, range: 0.64, meterGain: 22, limb: 'rightHand',
    hits: [{ u: 0.48, dmg: 17, kb: 3.4, launch: 0.30, type: 'heavy', zone: 'legs' }],
  },
  ual_palm_blast: {
    clip: 'ual_palm_blast', timeScale: 1.15, range: 0.56, meterGain: 20, limb: 'rightHand',
    hits: [{ u: 0.48, dmg: 16, kb: 3.8, launch: 0.18, type: 'heavy', zone: 'body' }],
  },
  mx_combo3: {
    clip: 'mx_combo3', timeScale: 1.55, range: 0.62, meterGain: 26, limb: 'rightHand',
    hits: [
      { u: 0.30, dmg: 9, kb: 0.7, launch: 0, type: 'light', zone: 'head', limb: 'leftHand' },
      { u: 0.66, dmg: 14, kb: 3.3, launch: 0.22, type: 'heavy', zone: 'body', limb: 'rightHand' },
    ],
  },
  mx_combo2: {
    clip: 'mx_combo2', timeScale: 1.75, range: 0.62, meterGain: 28, limb: 'rightHand',
    hits: [
      { u: 0.24, dmg: 7, kb: 0.5, launch: 0, type: 'light', zone: 'head', limb: 'leftHand' },
      { u: 0.50, dmg: 8, kb: 0.7, launch: 0, type: 'light', zone: 'body', limb: 'rightHand' },
      { u: 0.78, dmg: 14, kb: 3.6, launch: 0.26, type: 'heavy', zone: 'head', limb: 'rightHand' },
    ],
  },
  // SUPER / ULTIMATE ARTS
  ult_muay_tempest: {
    clip: 'mma_elbow_combo', timeScale: 1.55, range: 0.58, meterGain: 0, isUltimate: true, limb: 'rightHand',
    hits: [
      { u: 0.28, dmg: 14, kb: 0.8, launch: 0.10, type: 'heavy', zone: 'head', limb: 'leftLowerArm' },
      { u: 0.62, dmg: 26, kb: 4.6, launch: 0.46, type: 'ultimate', zone: 'head', limb: 'rightHand' },
    ],
  },
  ult_sky_roundhouse: {
    clip: 'tk_360_high', timeScale: 1.65, range: 0.66, meterGain: 0, isUltimate: true, limb: 'rightFoot',
    hits: [
      { u: 0.32, dmg: 12, kb: 0.8, launch: 0.14, type: 'heavy', zone: 'body', limb: 'leftFoot' },
      { u: 0.56, dmg: 28, kb: 4.9, launch: 0.48, type: 'ultimate', zone: 'head', limb: 'rightFoot' },
    ],
  },
  ult_crimson_rush: {
    clip: 'mx_combo1', timeScale: 1.95, range: 0.62, meterGain: 0, isUltimate: true, limb: 'rightHand',
    hits: [
      { u: 0.22, dmg: 10, kb: 0.6, launch: 0.08, type: 'heavy', zone: 'head', limb: 'leftHand' },
      { u: 0.48, dmg: 11, kb: 0.8, launch: 0.14, type: 'heavy', zone: 'body', limb: 'rightHand' },
      { u: 0.76, dmg: 21, kb: 4.8, launch: 0.48, type: 'ultimate', zone: 'head', limb: 'rightHand' },
    ],
  },
  ult_astral_cataclysm: {
    clip: 'staff_cast2', timeScale: 1.55, range: 0.60, meterGain: 0, isUltimate: true, limb: 'rightHand',
    hits: [
      { u: 0.42, dmg: 14, kb: 1.0, launch: 0.18, type: 'heavy', zone: 'body', limb: 'leftHand' },
      { u: 0.74, dmg: 26, kb: 5.0, launch: 0.50, type: 'ultimate', zone: 'head', limb: 'rightHand' },
    ],
  },
};

const STYLE_ARCHETYPES = [
  {
    title: 'In-Fighter Boksör',
    stanceClip: 'mma_stance',
    color: 0xf59e0b,
    callout: 'DEMPSEY OVERDRIVE!',
    chain: ['mma_jab', 'mma_jab_cross', 'mma_body_upper', 'mma_rear_hook', 'mma_uppercut'],
    ult: 'ult_crimson_rush',
  },
  {
    title: 'Kızıl İblis Kavgacı',
    stanceClip: 'mma_stance',
    color: 0xf43f5e,
    callout: 'KIZIL YIKIM!',
    chain: ['mma_jab_cross', 'tk_backhand', 'mma_rear_knee', 'tk_jump_atk', 'mma_head_kick'],
    ult: 'ult_crimson_rush',
  },
  {
    title: 'Tekvando Yıldızı',
    stanceClip: 'mma_stance',
    color: 0xec4899,
    callout: '360 YILDIZ FIRTINASI!',
    chain: ['tk_kick1', 'tk_kick2', 'tk_360_low', 'mma_head_kick', 'tk_360_high'],
    ult: 'ult_sky_roundhouse',
  },
  {
    title: 'Mistik Ki Ustası',
    stanceClip: 'mx_idle',
    color: 0x10b981,
    callout: 'ASTRAL KIYAMET!',
    chain: ['mma_teep', 'ual_palm_blast', 'tk_kick2', 'tk_360_high'],
    ult: 'ult_astral_cataclysm',
  },
  {
    title: 'Muay Thai Şampiyonu',
    stanceClip: 'mma_stance',
    color: 0x38bdf8,
    callout: 'YILDIRIM DİRSEK!',
    chain: ['mma_teep', 'mma_leg_kick', 'mma_elbow_combo', 'mma_clinch_knee', 'mma_rear_knee'],
    ult: 'ult_muay_tempest',
  },
  {
    title: 'K-1 Kickboks Ası',
    stanceClip: 'mma_stance',
    color: 0xa855f7,
    callout: 'GÖKYÜZÜ TEKMESİ!',
    chain: ['mma_jab_cross', 'mma_lead_hook', 'mma_leg_kick', 'mma_body_kick', 'mma_head_kick'],
    ult: 'ult_sky_roundhouse',
  },
  {
    title: 'MMA Kafes Avcısı',
    stanceClip: 'mma_stance',
    color: 0xf97316,
    callout: 'KAFES YIKIMI!',
    chain: ['mma_jab', 'mma_lead_elbow', 'mma_rear_knee', 'mma_double_leg', 'mma_rear_hook'],
    ult: 'ult_muay_tempest',
  },
  {
    title: 'Gölge Suikastçı',
    stanceClip: 'mx_idle',
    color: 0x06b6d4,
    callout: 'GÖLGE İNFAZI!',
    chain: ['mma_lead_kick', 'tk_360_low', 'mx_combo3', 'tk_jump_atk'],
    ult: 'ult_crimson_rush',
  },
];

function getProfileForCharacter(charId) {
  const low = (charId || '').toLowerCase();
  if (/rias|akeno|demon|succubus|vampire|oni|power|makima|esdeath|yuno/.test(low)) return STYLE_ARCHETYPES[1];
  if (/miku|idol|sakura|bunny|marin|chika|vivi|candy|momoka|shibu|fem_vroid/.test(low)) return STYLE_ARCHETYPES[2];
  if (/frieren|elf|mage|megumin|fern|witch|princess|kaguya|kitsune|fox|angel|seraph|fairy|goddess/.test(low)) return STYLE_ARCHETYPES[3];
  if (/2b|mikasa|yor|cyber|orion|shinobu|mitsuri|akame|kuroha|shadow|liya/.test(low)) return STYLE_ARCHETYPES[7];
  if (/maid|rem|ram|alice|violet|asuna|sailor|rin/.test(low)) return STYLE_ARCHETYPES[5];
  if (/neko|vita|mio|mint|lavender|ruby/.test(low)) return STYLE_ARCHETYPES[4];
  let h = 0;
  for (let i = 0; i < low.length; i++) h = ((h << 5) - h + low.charCodeAt(i)) | 0;
  return STYLE_ARCHETYPES[Math.abs(h) % STYLE_ARCHETYPES.length];
}

// ── 4. Shared Mocap Loader & Exact Telescopic VRM Retargeter ────────────────
const rawMocapStore = {
  loaded: false,
  loadingPromise: null,
  ualScene: null,
  ualStandHipsY: 0.917,
  ualClips: {},
  fbxAssets: {},
};

const FBX_MANIFEST = {
  mma_stance: 'mma_stance.fbx',
  mma_jab: 'mma_jab.fbx',
  mma_cross: 'mma_cross.fbx',
  mma_jab_cross: 'mma_jab_cross.fbx',
  mma_lead_hook: 'mma_lead_hook.fbx',
  mma_rear_hook: 'mma_rear_hook.fbx',
  mma_uppercut: 'mma_uppercut.fbx',
  mma_body_upper: 'mma_body_upper.fbx',
  mma_lead_elbow: 'mma_lead_elbow.fbx',
  mma_rear_elbow: 'mma_rear_elbow.fbx',
  mma_elbow_combo: 'mma_elbow_combo.fbx',
  mma_clinch_knee: 'mma_clinch_knee.fbx',
  mma_rear_knee: 'mma_rear_knee.fbx',
  mma_teep: 'mma_teep.fbx',
  mma_leg_kick: 'mma_leg_kick.fbx',
  mma_lead_kick: 'mma_lead_kick.fbx',
  mma_body_kick: 'mma_body_kick.fbx',
  mma_head_kick: 'mma_head_kick.fbx',
  mma_single_leg: 'mma_single_leg.fbx',
  mma_double_leg: 'mma_double_leg.fbx',
  tk_kick1: 'tk_kick1.fbx',
  tk_kick2: 'tk_kick2.fbx',
  tk_360_high: 'tk_360_high.fbx',
  tk_360_low: 'tk_360_low.fbx',
  tk_backhand: 'tk_backhand.fbx',
  tk_jump_atk: 'tk_jump_atk.fbx',
  tk_block_idle: 'tk_block_idle.fbx',
  tk_block_react: 'tk_block_react.fbx',
  tk_react_left: 'tk_react_left.fbx',
  tk_react_right: 'tk_react_right.fbx',
  tk_react_gut: 'tk_react_gut.fbx',
  tk_taunt1: 'tk_taunt1.fbx',
  tk_taunt2: 'tk_taunt2.fbx',
  ic_impact1: 'ic_impact1.fbx',
  ic_impact2: 'ic_impact2.fbx',
  ic_breaks: 'ic_breaks.fbx',
  ic_dies: 'ic_dies.fbx',
  ic_ely_wins: 'ic_ely_wins.fbx',
  mx_idle: 'melee_idle.fbx',
  mx_fwd: 'melee_fwd.fbx',
  mx_bwd: 'melee_bwd.fbx',
  mx_combo1: 'melee_combo1.fbx',
  mx_combo2: 'melee_combo2.fbx',
  mx_combo3: 'melee_combo3.fbx',
  mx_block: 'melee_block.fbx',
  ss_block_hit: 'ss_block_hit.fbx',
  staff_cast2: 'staff_cast2.fbx',
  hit_small: 'hit_small.fbx',
  hit_large: 'hit_large.fbx',
};

const UAL_CLIP_MAP = {
  ual_guard: 'Punch_Enter',
  ual_jab: 'Punch_Jab',
  ual_cross: 'Punch_Cross',
  ual_palm_blast: 'Spell_Simple_Shoot',
  ual_roll: 'Roll',
  ual_hit_head: 'Hit_Head',
  ual_hit_chest: 'Hit_Chest',
  ual_ko: 'Death01',
  ual_dance: 'Dance_Loop',
};

function extractRestPoseMap(THREE, srcScene) {
  srcScene.updateMatrixWorld(true);
  const restMap = new Map();
  srcScene.traverse((node) => {
    if (!node.name || !node.parent) return;
    if (restMap.has(node.name)) return;
    const restInv = new THREE.Quaternion();
    const parentRest = new THREE.Quaternion();
    node.getWorldQuaternion(restInv).invert();
    node.parent.getWorldQuaternion(parentRest);
    const entry = { restInv, parentRest };
    restMap.set(node.name, entry);
    const clean = node.name.replace(':', '');
    if (clean !== node.name && !restMap.has(clean)) {
      restMap.set(clean, entry);
    }
  });
  return restMap;
}

const CORE_FIGHT_FBX_KEYS = new Set([
  'mma_stance', 'mma_jab', 'mma_cross', 'mma_jab_cross',
  'mma_lead_hook', 'mma_rear_hook', 'mma_head_kick',
  'tk_block_idle', 'tk_block_react', 'ic_impact1', 'mx_fwd', 'mx_bwd',
]);

async function loadFbxAsset(fbxLoader, THREE, key, file) {
  try {
    const group = await fbxLoader.loadAsync(`/motions/fight/${file}`);
    const clip = group.animations?.[0];
    if (clip) {
      const posTrack = clip.tracks.find((t) => t.name.endsWith('.position'));
      const y0 = (posTrack && posTrack.values.length >= 2) ? Math.abs(posTrack.values[1]) : 92.0;
      const standHipsY = clamp(y0 * 1.05, 72.0, 108.0);
      const restMap = extractRestPoseMap(THREE, group);
      rawMocapStore.fbxAssets[key] = { restMap, clip, standHipsY };
    }
    disposeObject3D(group);
  } catch (_) {}
}

function ensureFightMocapLoaded(THREE, gltfLoader, logStage) {
  if (rawMocapStore.loadingPromise) return rawMocapStore.loadingPromise;
  rawMocapStore.loadingPromise = (async () => {
    const fbxLoader = new FBXLoader();
    const coreEntries = Object.entries(FBX_MANIFEST).filter(([k]) => CORE_FIGHT_FBX_KEYS.has(k));
    const extraEntries = Object.entries(FBX_MANIFEST).filter(([k]) => !CORE_FIGHT_FBX_KEYS.has(k));

    // Stage 1 (Fast ~0.3-0.5s): Load UAL + 12 core combat clips so fight starts immediately!
    const ualTask = (async () => {
      try {
        const ual = await gltfLoader.loadAsync('/motions/fight/UAL.gltf');
        const ualScene = ual.scene;
        const byName = {};
        for (const c of (ual.animations || [])) byName[c.name] = c;
        if (byName.A_TPose) {
          const tmpMixer = new THREE.AnimationMixer(ualScene);
          tmpMixer.clipAction(byName.A_TPose).play();
          tmpMixer.update(0);
        }
        ualScene.updateMatrixWorld(true);
        const hipsNode = ualScene.getObjectByName('DEF-hips');
        if (hipsNode) {
          const hp = new THREE.Vector3();
          hipsNode.getWorldPosition(hp);
          if (hp.y > 0.2) rawMocapStore.ualStandHipsY = hp.y;
        }
        rawMocapStore.ualRestMap = extractRestPoseMap(THREE, ualScene);
        for (const [key, animName] of Object.entries(UAL_CLIP_MAP)) {
          if (byName[animName]) rawMocapStore.ualClips[key] = byName[animName];
        }
        disposeObject3D(ualScene);
      } catch (e) {
        if (logStage) logStage('UAL load err: ' + e.message, true);
      }
    })();

    await Promise.all([
      ualTask,
      ...coreEntries.map(([key, file]) => loadFbxAsset(fbxLoader, THREE, key, file)),
    ]);

    rawMocapStore.loaded = true;

    // Stage 2 (Background stream): Load remaining 37 specialty clips silently while fight runs!
    Promise.all(extraEntries.map(([key, file]) => loadFbxAsset(fbxLoader, THREE, key, file)))
      .catch(() => {});
  })();
  return rawMocapStore.loadingPromise;
}

function retargetSkeletonClip(THREE, clip, restMap, rigMap, vrm, standHipsY, allowCollapseZ = false) {
  if (!clip || !restMap || !vrm?.humanoid) return null;

  const tracks = [];
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const v0 = new THREE.Vector3();

  const vrmHipsY = vrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
  const posScale = vrmHipsY / Math.max(0.1, standHipsY);
  const isVRM0 = (vrm.meta?.metaVersion === '0');

  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf('.');
    if (dot < 0) continue;
    const rawNodeName = track.name.slice(0, dot);
    const prop = track.name.slice(dot + 1);
    const cleanName = rawNodeName.replace(':', '');
    const vrmBoneName = rigMap[rawNodeName] || rigMap[cleanName] || rigMap['mixamorig' + cleanName];
    if (!vrmBoneName) continue;

    const vrmNode = vrm.humanoid.getNormalizedBoneNode(vrmBoneName);
    if (!vrmNode) continue;

    const poseEntry = restMap.get(rawNodeName) || restMap.get(cleanName);
    if (!poseEntry) continue;
    const { restInv, parentRest } = poseEntry;

    if (track instanceof THREE.QuaternionKeyframeTrack && prop === 'quaternion') {
      const vals = new Float32Array(track.values.length);
      for (let i = 0; i < track.values.length; i += 4) {
        q.fromArray(track.values, i);
        q.premultiply(parentRest).multiply(restInv);
        if (isVRM0) { q.x = -q.x; q.z = -q.z; }
        q.toArray(vals, i);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(`${vrmNode.name}.quaternion`, track.times, vals));
    } else if (track instanceof THREE.VectorKeyframeTrack && prop === 'position' && vrmBoneName === 'hips') {
      const vals = new Float32Array(track.values.length);
      if (track.values.length >= 3) {
        v0.fromArray(track.values, 0).applyQuaternion(parentRest);
      }
      for (let i = 0; i < track.values.length; i += 3) {
        v.fromArray(track.values, i).applyQuaternion(parentRest);
        if (allowCollapseZ) {
          const dx = (v.x - v0.x) * posScale;
          const dz = (v.z - v0.z) * posScale;
          vals[i] = isVRM0 ? -dx : dx;
          vals[i + 1] = Math.max(0.05, v.y * posScale);
          vals[i + 2] = isVRM0 ? -dz : dz;
        } else {
          vals[i] = 0;
          vals[i + 1] = Math.max(0.16, v.y * posScale);
          vals[i + 2] = 0;
        }
      }
      tracks.push(new THREE.VectorKeyframeTrack(`${vrmNode.name}.position`, track.times, vals));
    }
  }
  return new THREE.AnimationClip(clip.name + '_fight', clip.duration, tracks);
}

// ── 5. Main Fight Engine Factory ────────────────────────────────────────────
export function createFightEngine(ctx) {
  const {
    THREE, scene, camera, gltfLoader, vrmaRawCache, mixamoRawClips,
    rootPivot, opponentPivot, groundShadow, opponentShadow,
    hud, setVrmBoneLerp, spawnBurstParticles, logStage,
  } = ctx;

  const hitFlashEl = document.getElementById('hitFlash');
  const hudLayerEl = document.getElementById('hudLayer');
  const p1GuardEl = document.getElementById('p1Guard');
  const p2GuardEl = document.getElementById('p2Guard');
  const p1WrapEl = document.getElementById('p1Wrap');
  const p2WrapEl = document.getElementById('p2Wrap');
  const fightHintEl = document.getElementById('fightHint');

  const audio = new CombatAudioEngine();
  const vfx = createAnimeFightVfx({ THREE, scene, camera });
  const koChoreo = createKoChoreographer({ THREE, scene, setVrmBoneLerp });
  const rigCache = new WeakMap();

  const _tmpProj = new THREE.Vector3();
  const _tmpLimbPos = new THREE.Vector3();
  const _tmpDefPos = new THREE.Vector3();
  let flashTimeoutId = 0;
  const activePopups = new Set();

  function flashScreen(alpha = 0.45, colorCss = '') {
    if (!hitFlashEl) return;
    if (flashTimeoutId) { clearTimeout(flashTimeoutId); flashTimeoutId = 0; }
    if (colorCss) {
      hitFlashEl.style.background = colorCss;
    } else {
      hitFlashEl.style.background = 'radial-gradient(circle, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0) 70%)';
    }
    hitFlashEl.style.opacity = String(alpha);
    flashTimeoutId = setTimeout(() => {
      flashTimeoutId = 0;
      if (hitFlashEl) hitFlashEl.style.opacity = '0';
    }, 65);
  }

  function spawnDamagePopup(worldX, worldY, text, kind = '') {
    if (!hudLayerEl) return;
    _tmpProj.set(worldX, worldY, 0.2).project(camera);
    const px = (_tmpProj.x * 0.5 + 0.5) * window.innerWidth;
    const py = (-_tmpProj.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = 'dmg-pop' + (kind ? ' ' + kind : '');
    el.innerHTML = renderRichText(text, 14);
    el.style.left = `${px + (Math.random() - 0.5) * 18}px`;
    el.style.top = `${py}px`;
    hudLayerEl.appendChild(el);
    const rec = { el, tid: 0 };
    activePopups.add(rec);
    rec.tid = setTimeout(() => {
      activePopups.delete(rec);
      el.remove();
    }, 660);
  }

  function getBoneWorldPos(vrm, boneName, fallbackX, fallbackY, outVec = _tmpLimbPos) {
    outVec.set(fallbackX, fallbackY, 0.12);
    const nd = vrm?.humanoid?.getRawBoneNode(boneName) || vrm?.humanoid?.getNormalizedBoneNode(boneName);
    if (nd) nd.getWorldPosition(outVec);
    return outVec;
  }

  function getOrBuildAction(rig, vrm, key) {
    if (rig.actions[key]) return rig.actions[key];
    let clip = null;
    if (rawMocapStore.ualClips[key] && rawMocapStore.ualRestMap) {
      clip = retargetSkeletonClip(
        THREE, rawMocapStore.ualClips[key], rawMocapStore.ualRestMap,
        UAL_VRM_MAP, vrm, rawMocapStore.ualStandHipsY, key === 'ual_ko'
      );
    } else if (rawMocapStore.fbxAssets[key]) {
      const { restMap, clip: fbxClip, standHipsY } = rawMocapStore.fbxAssets[key];
      clip = retargetSkeletonClip(
        THREE, fbxClip, restMap, MIXAMO_VRM_MAP, vrm, standHipsY, key === 'ic_dies'
      );
    } else if (key.startsWith('vrma_') && vrmaRawCache) {
      const vrmaName = key.slice(5);
      if (vrmaRawCache[vrmaName]) {
        try { clip = createVRMAnimationClip(vrmaRawCache[vrmaName], vrm); } catch (_) {}
      }
    } else if (key === 'win_samba' && mixamoRawClips?.dance && mixamoRawClips?.danceScene) {
      clip = retargetSkeletonClip(THREE, mixamoRawClips.dance, mixamoRawClips.danceScene, MIXAMO_VRM_MAP, vrm, 94.0, false);
    }
    if (!clip || clip.tracks.length === 0) return null;
    const act = rig.mixer.clipAction(clip);
    rig.clips[key] = clip;
    rig.actions[key] = act;
    return act;
  }

  function getFighterRig(vrm) {
    if (!vrm) return null;
    let rig = rigCache.get(vrm);
    if (!rig) {
      const mixer = new THREE.AnimationMixer(vrm.scene);
      rig = {
        mixer,
        vrm,
        actions: {},
        clips: {},
        activeBlends: [],
        currentKey: '',
        stanceKey: 'mma_stance',
        lockedKo: false,
      };
      mixer.addEventListener('finished', (e) => {
        if (!st?.active || rig.lockedKo) return;
        if (e.action && rig.currentKey !== rig.stanceKey) {
          playMocap(vrm, rig.stanceKey, { loop: true, timeScale: 1.05, fade: 0.14 });
        }
      });
      rigCache.set(vrm, rig);
    }
    return rig;
  }

  function playMocap(vrm, key, opts = {}) {
    const rig = getFighterRig(vrm);
    if (!rig) return 0.8;
    const {
      loop = false,
      timeScale = 1.0,
      fade = 0.12,
      forceRestart = false,
      isKo = false,
    } = opts;

    let act = getOrBuildAction(rig, vrm, key);
    if (!act) {
      const fbKey = loop
        ? 'mma_stance'
        : (/react|hit|impact/.test(key) ? 'ic_impact1' : 'mma_jab_cross');
      act = getOrBuildAction(rig, vrm, fbKey) || getOrBuildAction(rig, vrm, 'mma_stance') || getOrBuildAction(rig, vrm, 'mx_idle');
    }
    if (!act) return 0.8;

    const dur = (rig.clips[key]?.duration || act.getClip().duration || 1.0) / Math.max(0.1, timeScale);
    if (rig.currentKey === key && !forceRestart && loop) {
      act.timeScale = timeScale;
      return dur;
    }

    rig.lockedKo = !!isKo;
    rig.currentKey = key;

    const fadeSpeed = 1.0 / Math.max(0.03, fade);
    for (const b of rig.activeBlends) {
      if (b.action !== act) {
        b.targetWeight = 0.0;
        b.speed = fadeSpeed;
      }
    }

    act.enabled = true;
    act.timeScale = timeScale;
    act.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    act.clampWhenFinished = !loop;
    if (forceRestart || !loop || !act.isRunning()) {
      act.reset();
    }

    const existing = rig.activeBlends.find((b) => b.action === act);
    if (!existing) {
      const startW = rig.activeBlends.length === 0 ? 1.0 : 0.05;
      act.setEffectiveWeight(startW);
      act.play();
      rig.activeBlends.push({ action: act, weight: startW, targetWeight: 1.0, speed: fadeSpeed });
    } else {
      existing.targetWeight = 1.0;
      existing.speed = fadeSpeed;
      act.play();
    }
    return dur;
  }

  function updateFighterMixer(vrm, dt) {
    const rig = getFighterRig(vrm);
    if (!rig || rig.lockedKo) return;
    if (rig.activeBlends.length === 0) {
      playMocap(vrm, rig.stanceKey || 'mma_stance', { loop: true, fade: 0.05 });
    }
    for (let i = rig.activeBlends.length - 1; i >= 0; i--) {
      const b = rig.activeBlends[i];
      if (b.weight < b.targetWeight) b.weight = Math.min(b.targetWeight, b.weight + b.speed * dt);
      else if (b.weight > b.targetWeight) b.weight = Math.max(b.targetWeight, b.weight - b.speed * dt);
      b.action.setEffectiveWeight(b.weight);
      if (b.targetWeight === 0 && b.weight <= 0.001) {
        b.action.stop();
        rig.activeBlends.splice(i, 1);
      }
    }
    rig.mixer.update(dt);
  }

  function setExpression(vrm, exprName, weight) {
    if (!vrm?.expressionManager) return;
    try {
      for (const k of ['angry', 'surprised', 'happy', 'sorrow', 'blink']) {
        vrm.expressionManager.setValue(k, k === exprName ? weight : 0);
      }
    } catch (_) {}
  }

  function selectHitReactionClip(zone, isHeavy, comboCount) {
    if (zone === 'body') {
      const pool = isHeavy ? ['tk_react_gut', 'ual_hit_chest', 'ic_impact2'] : ['ual_hit_chest', 'tk_react_gut'];
      return pool[comboCount % pool.length];
    }
    if (zone === 'legs') {
      const pool = ['ic_impact1', 'hit_small', 'tk_react_left'];
      return pool[comboCount % pool.length];
    }
    const pool = isHeavy
      ? ['tk_react_left', 'tk_react_right', 'ic_impact2', 'hit_large']
      : ['ual_hit_head', 'ic_impact1', 'tk_react_left', 'tk_react_right'];
    return pool[comboCount % pool.length];
  }

  let matchSeed = 0;
  let st = null;
  function resetState() {
    st = {
      active: false,
      timer: 0,
      phase: 'intro', // intro | footwork | evade | clash | attack | ko
      phaseTimer: 0,
      moveDur: 0.9,
      turn: 0,
      winner: 0,
      koStarted: false,
      koSlowTimer: 0,
      koRealTimer: 0,
      koFinishPosted: false,
      readyPosted: false,
      stancesInit: [false, false],
      charIds: ['rias_gremory', 'succubus_akeno'],
      hp: [100, 100],
      trailHp: [100, 100],
      guard: [100, 100],
      rage: [false, false],
      superMeter: [30, 30],
      profiles: [STYLE_ARCHETYPES[0], STYLE_ARCHETYPES[1]],
      chainIdx: [0, 0],
      comboCount: 0,
      comboOwner: -1,
      moveKey: 'mma_jab_cross',
      chainLeft: 0,
      hitIdx: 0,
      hitStop: 0,
      camShake: 0,
      camRoll: 0,
      zoomPunch: 0,
      x: [-0.62, 0.62],
      y: [0, 0],
      vx: [0, 0],
      vy: [0, 0],
      wallBounced: [false, false],
      hurtTimer: [0, 0],
      blockTimer: [0, 0],
      dizzyTimer: [0, 0],
      calloutTimer: 0,
      whooshPlayed: false,
      clashTriggered: false,
      footDir: 1,
      forcedKoIdx: -1,
      activeKoIdx: 0,
      instantKo: false,
      playerTimer: 0,
      pendingCounter: null,
      parryWindow: 0,
      queuedCmd: '',
    };
  }
  resetState();

  function showCallout(text, color) {
    if (!hud.calloutEl) return;
    hud.calloutEl.innerHTML = renderRichText(text, 15);
    hud.calloutEl.style.color = color || '#fbbf24';
    hud.calloutEl.classList.add('show');
    st.calloutTimer = 0.85;
  }

  function syncHudBars(dt) {
    st.trailHp[0] = lerp(st.trailHp[0], st.hp[0], Math.min(1, dt * 3.5));
    st.trailHp[1] = lerp(st.trailHp[1], st.hp[1], Math.min(1, dt * 3.5));
    if (hud.p1HpEl) hud.p1HpEl.style.width = st.hp[0] + '%';
    if (hud.p2HpEl) hud.p2HpEl.style.width = st.hp[1] + '%';
    if (hud.p1TrailEl) hud.p1TrailEl.style.width = st.trailHp[0] + '%';
    if (hud.p2TrailEl) hud.p2TrailEl.style.width = st.trailHp[1] + '%';
    if (p1GuardEl) p1GuardEl.style.width = clamp(st.guard[0], 0, 100) + '%';
    if (p2GuardEl) p2GuardEl.style.width = clamp(st.guard[1], 0, 100) + '%';
    if (p1WrapEl) p1WrapEl.classList.toggle('rage', st.rage[0]);
    if (p2WrapEl) p2WrapEl.classList.toggle('rage', st.rage[1]);
    if (hud.p1SuperEl) {
      hud.p1SuperEl.style.width = st.superMeter[0] + '%';
      hud.p1SuperEl.classList.toggle('max', st.superMeter[0] >= 100);
    }
    if (hud.p2SuperEl) {
      hud.p2SuperEl.style.width = st.superMeter[1] + '%';
      hud.p2SuperEl.classList.toggle('max', st.superMeter[1] >= 100);
    }
    if (st.calloutTimer > 0) {
      st.calloutTimer -= dt;
      if (st.calloutTimer <= 0 && hud.calloutEl) hud.calloutEl.classList.remove('show');
    }
    if (hud.comboEl) {
      if (st.comboCount >= 2 && st.winner === 0) {
        hud.comboEl.textContent = `${st.comboCount} HIT COMBO!`;
        hud.comboEl.classList.add('show');
      } else {
        hud.comboEl.classList.remove('show');
      }
    }
  }

  function pickNextMove(attacker) {
    const prof = st.profiles[attacker];
    if (st.superMeter[attacker] >= 100) {
      st.superMeter[attacker] = 0;
      return prof.ult || 'ult_crimson_rush';
    }
    const mv = prof.chain[st.chainIdx[attacker] % prof.chain.length];
    st.chainIdx[attacker] = (st.chainIdx[attacker] + 1) % prof.chain.length;
    return MOCAP_MOVES[mv] ? mv : 'mma_jab_cross';
  }

  function returnToStance(idx, vrm) {
    if (!vrm) return;
    const rig = getFighterRig(vrm);
    const prof = st.profiles[idx];
    const stance = st.hp[idx] < 35 ? 'tk_block_idle' : (prof.stanceClip || 'mma_stance');
    if (rig) rig.stanceKey = stance;
    playMocap(vrm, stance, { loop: true, timeScale: st.rage[idx] ? 1.18 : 1.05, fade: 0.16 });
  }

  function beginAttack(attacker, vrmAtk, moveKeyOverride = null) {
    st.turn = attacker;
    st.phase = 'attack';
    st.phaseTimer = 0;
    st.hitIdx = 0;
    st.whooshPlayed = false;
    st.moveKey = moveKeyOverride || pickNextMove(attacker);
    const mv = MOCAP_MOVES[st.moveKey] || MOCAP_MOVES.mma_jab_cross;
    const rageBoost = st.rage[attacker] ? 1.16 : 1.0;
    const dir = attacker === 0 ? 1 : -1;
    vfx.spawnDashAfterimage(st.x[attacker], st.y[attacker], dir, st.profiles[attacker].color);
    const dur = playMocap(vrmAtk, mv.clip, {
      loop: false,
      timeScale: (mv.timeScale || 1.4) * rageBoost,
      fade: 0.10,
      forceRestart: true,
    });
    st.moveDur = Math.max(0.38, dur * 0.90);
    if (mv.isUltimate) {
      flashScreen(0.38);
      showCallout(st.profiles[attacker].callout || 'SUPER ART!', '#f43f5e');
    }
  }

  return {
    get active() { return st.active; },

    start(p1Id, p2Id, opts = {}) {
      if (gltfLoader) ensureFightMocapLoaded(THREE, gltfLoader, logStage);
      matchSeed++;
      resetState();
      st.active = true;
      st.forcedKoIdx = (typeof opts.forcedKoIdx === 'number') ? opts.forcedKoIdx : -1;
      st.instantKo = !!opts.instantKo;
      if (st.instantKo) {
        st.hp[1] = 18;
        st.trailHp[1] = 18;
        st.superMeter[0] = 100;
      }
      st.charIds = [p1Id || 'rias_gremory', p2Id || 'succubus_akeno'];
      const p1 = getProfileForCharacter(p1Id);
      const p2 = getProfileForCharacter(p2Id);
      st.profiles = [p1, p2];
      const disp1 = CHAR_DISPLAY_NAMES[p1Id] || p1Id || 'P1';
      const disp2 = CHAR_DISPLAY_NAMES[p2Id] || p2Id || 'P2';
      vfx.start();
      koChoreo.stop();
      if (hud.fightHudEl) hud.fightHudEl.classList.add('active');
      if (hud.p1NameEl) hud.p1NameEl.textContent = `${disp1} • ${p1.title}`;
      if (hud.p2NameEl) hud.p2NameEl.textContent = `${disp2} • ${p2.title}`;
      if (fightHintEl) fightHintEl.innerHTML = renderRichText(':gamepad: Klavye: [J] Yumruk • [K] Tekme • [L] Parry • [U] Ulti', 12);
      syncHudBars(1);
      showCallout(st.instantKo ? 'K.O. SHOWCASE!' : 'FIGHT!', '#fbbf24');
    },

    handleInput(cmd) {
      if (!st.active || st.winner !== 0) return;
      st.playerTimer = 3.5;
      st.queuedCmd = cmd;
      if (fightHintEl) fightHintEl.innerHTML = renderRichText(':flame: OYUNCU KONTROLÜ AKTİF! [J] Yumruk [K] Tekme [L] Parry [U] Ulti', 12);
    },

    stop(currentVrm, opponentVrm) {
      if (!st.active) return;
      st.active = false;
      if (flashTimeoutId) { clearTimeout(flashTimeoutId); flashTimeoutId = 0; }
      if (hitFlashEl) hitFlashEl.style.opacity = '0';
      for (const rec of activePopups) {
        clearTimeout(rec.tid);
        rec.el.remove();
      }
      activePopups.clear();
      vfx.stop([currentVrm, opponentVrm]);
      koChoreo.stop();
      for (const vrm of [currentVrm, opponentVrm]) {
        const rig = rigCache.get(vrm);
        if (rig) {
          rig.mixer.stopAllAction();
          rig.activeBlends = [];
          rig.currentKey = '';
          rig.lockedKo = false;
        }
        setExpression(vrm, '', 0);
      }
      if (p1WrapEl) p1WrapEl.classList.remove('rage');
      if (p2WrapEl) p2WrapEl.classList.remove('rage');
      if (hud.fightHudEl) hud.fightHudEl.classList.remove('active');
      if (hud.calloutEl) hud.calloutEl.classList.remove('show');
      if (hud.comboEl) hud.comboEl.classList.remove('show');
      rootPivot.position.set(0, 0, 0);
      rootPivot.rotation.set(0, 0, 0);
      rootPivot.scale.setScalar(1.0);
      opponentPivot.position.set(0, 0, 0);
      opponentPivot.rotation.set(0, 0, 0);
      opponentPivot.scale.setScalar(1.0);
      opponentPivot.visible = false;
      opponentShadow.visible = false;
      groundShadow.position.set(0, 0.004, 0);
      if (Math.abs(camera.fov - 26) > 0.01) {
        camera.fov = 26;
        camera.updateProjectionMatrix();
      }
      camera.position.set(0, 1.20, 4.78);
      camera.rotation.z = 0;
      camera.lookAt(0, 1.08, 0);
    },

    update(dt, t, currentVrm, opponentVrm) {
      if (!st.active) return;

      opponentPivot.visible = true;
      opponentShadow.visible = true;
      const vrms = [currentVrm, opponentVrm];

      syncHudBars(dt);
      vfx.update(dt, [
        { vrm: currentVrm, x: st.x[0], y: st.y[0], hp: st.hp[0], rage: st.rage[0] },
        { vrm: opponentVrm, x: st.x[1], y: st.y[1], hp: st.hp[1], rage: st.rage[1] },
      ]);

      if (!rawMocapStore.loaded || !currentVrm || !opponentVrm) {
        camera.position.set(0, 1.02, 4.20);
        camera.lookAt(0, 0.85, 0);
        rootPivot.position.set(-0.62, 0, 0);
        opponentPivot.position.set(0.62, 0, 0);
        rootPivot.rotation.y = Math.PI * 0.46;
        opponentPivot.rotation.y = -Math.PI * 0.46;
        if (opponentVrm) opponentVrm.update(dt);
        return dt;
      }

      if (!st.readyPosted) {
        st.readyPosted = true;
        if (window.chrome?.webview) {
          window.chrome.webview.postMessage({ type: 'fightReady' });
        }
      }

      for (let i = 0; i < 2; i++) {
        if (vrms[i] && !st.stancesInit[i]) {
          st.stancesInit[i] = true;
          returnToStance(i, vrms[i]);
        }
      }

      // Hit-stop impact freeze
      if (st.hitStop > 0) {
        st.hitStop -= dt;
        const jx = (Math.random() - 0.5) * st.camShake;
        const jy = (Math.random() - 0.5) * st.camShake;
        camera.position.x = lerp(camera.position.x, jx, 0.6);
        camera.position.y = lerp(camera.position.y, 1.02 + jy, 0.6);
        if (opponentVrm) opponentVrm.update(0);
        return 0;
      }

      let timeScale = 1.0;
      if (st.koSlowTimer > 0) {
        st.koSlowTimer -= dt;
        timeScale = 0.52;
      }
      const sdt = dt * timeScale;
      if (st.phase === 'parry_counter' && st.pendingCounter && st.winner === 0) {
        st.pendingCounter.delay -= sdt;
        if (st.pendingCounter.delay <= 0) {
          const pc = st.pendingCounter;
          st.pendingCounter = null;
          if (vrms[pc.def]) beginAttack(pc.def, vrms[pc.def], pc.moveKey);
          else { st.phase = 'footwork'; st.phaseTimer = 0; }
        }
      }
      if (st.winner !== 0) {
        st.koRealTimer += dt;
        if (!st.koFinishPosted && st.koRealTimer >= 2.25) {
          st.koFinishPosted = true;
          if (window.chrome?.webview) {
            window.chrome.webview.postMessage({ type: 'fightDone' });
          }
        }
      }

      for (let i = 0; i < 2; i++) {
        if (vrms[i]) updateFighterMixer(vrms[i], sdt);
      }

      st.timer += sdt;
      st.phaseTimer += sdt;
      st.guard[0] = Math.min(100, st.guard[0] + sdt * 10);
      st.guard[1] = Math.min(100, st.guard[1] + sdt * 10);
      if (st.parryWindow > 0) st.parryWindow = Math.max(0, st.parryWindow - sdt);
      if (st.playerTimer > 0) {
        st.playerTimer = Math.max(0, st.playerTimer - dt);
        if (st.playerTimer === 0 && fightHintEl) {
          fightHintEl.innerHTML = renderRichText(':gamepad: Klavye: [J] Yumruk • [K] Tekme • [L] Parry • [U] Ulti', 12);
        }
      }

      // Process Real-Time Player Controls (J / K / L / U)!
      if (st.queuedCmd && st.winner === 0 && vrms[0] && st.hurtTimer[0] <= 0 && st.dizzyTimer[0] <= 0) {
        const cmd = st.queuedCmd;
        st.queuedCmd = '';
        if (cmd === 'guard') {
          st.parryWindow = 0.65;
          st.blockTimer[0] = 0.45;
          playMocap(vrms[0], 'tk_block_idle', { loop: false, timeScale: 1.2, fade: 0.06, forceRestart: true });
          showCallout('PARRY STANCE!', '#38bdf8');
        } else if (!(st.phase === 'attack' && st.turn === 0)) {
          if (cmd === 'ult') {
            st.superMeter[0] = 0;
            st.chainLeft = 0;
            beginAttack(0, vrms[0], st.profiles[0].ult || 'ult_crimson_rush');
          } else if (cmd === 'kick') {
            const kicks = ['mma_head_kick', 'tk_360_high', 'tk_jump_atk', 'mma_rear_knee'];
            st.chainLeft = 0;
            beginAttack(0, vrms[0], kicks[st.chainIdx[0]++ % kicks.length]);
          } else if (cmd === 'jab') {
            const punches = ['mma_jab_cross', 'mma_lead_hook', 'mma_uppercut', 'mma_elbow_combo'];
            st.chainLeft = 0;
            beginAttack(0, vrms[0], punches[st.chainIdx[0]++ % punches.length]);
          }
        }
      }

      for (let i = 0; i < 2; i++) {
        if (st.hurtTimer[i] > 0) {
          st.hurtTimer[i] -= sdt;
          if (st.hurtTimer[i] <= 0 && st.winner === 0 && !(st.phase === 'attack' && st.turn === i)) {
            returnToStance(i, vrms[i]);
          }
        }
        if (st.blockTimer[i] > 0) {
          st.blockTimer[i] -= sdt;
          if (st.blockTimer[i] <= 0 && st.winner === 0 && !(st.phase === 'attack' && st.turn === i)) {
            returnToStance(i, vrms[i]);
          }
        }
        if (st.dizzyTimer[i] > 0) st.dizzyTimer[i] -= sdt;
      }

      // Update Frame-Motion Limb Ribbon Trails!
      if (st.phase === 'attack' && st.winner === 0) {
        const mv = MOCAP_MOVES[st.moveKey] || MOCAP_MOVES.mma_jab_cross;
        const u = clamp(st.phaseTimer / st.moveDur, 0, 1);
        const limb = mv.limb || 'rightHand';
        const lp = getBoneWorldPos(vrms[st.turn], limb, st.x[st.turn], 1.0);
        vfx.pushLimbTrail(st.turn, lp.x, lp.y, lp.z, st.profiles[st.turn].color, u > 0.14 && u < 0.86);
        vfx.pushLimbTrail(1 - st.turn, 0, 0, 0, 0xffffff, false);
      } else {
        vfx.pushLimbTrail(0, 0, 0, 0, 0xffffff, false);
        vfx.pushLimbTrail(1, 0, 0, 0, 0xffffff, false);
      }

      // Combat State Machine
      if (st.winner === 0) {
        if (st.phase === 'intro' && st.phaseTimer >= 0.45) {
          st.phase = 'footwork';
          st.phaseTimer = 0;
          st.footDir = Math.random() < 0.68 ? 1 : -1;
          for (let i = 0; i < 2; i++) {
            if (vrms[i]) playMocap(vrms[i], st.footDir > 0 ? 'mx_fwd' : 'mx_bwd', { loop: true, timeScale: 1.25, fade: 0.14 });
          }
        } else if (st.phase === 'footwork' && st.phaseTimer >= 0.28) {
          const roll = Math.random();
          if (roll < 0.12 && vrms[0] && vrms[1]) {
            // ANIME CLASH MECHANIC! Both fighters strike simultaneously!
            st.phase = 'clash';
            st.phaseTimer = 0;
            st.clashTriggered = false;
            playMocap(vrms[0], 'mma_cross', { loop: false, timeScale: 1.5, fade: 0.08, forceRestart: true });
            playMocap(vrms[1], 'mma_cross', { loop: false, timeScale: 1.5, fade: 0.08, forceRestart: true });
            vfx.spawnDashAfterimage(st.x[0], 0, 1, st.profiles[0].color);
            vfx.spawnDashAfterimage(st.x[1], 0, -1, st.profiles[1].color);
            } else if (roll < 0.20 && vrms[st.turn]) {
              st.phase = 'evade';
              st.phaseTimer = 0;
              const dir = st.turn === 0 ? 1 : -1;
              st.vx[st.turn] = dir * 0.85;
              vfx.spawnDashAfterimage(st.x[st.turn], 0, dir, 0x38bdf8);
              playMocap(vrms[st.turn], 'ual_roll', { loop: false, timeScale: 1.45, fade: 0.10, forceRestart: true });
              returnToStance(1 - st.turn, vrms[1 - st.turn]);
              showCallout('FLASH STEP!', '#38bdf8');
            } else {
            if (vrms[1 - st.turn] && st.dizzyTimer[1 - st.turn] <= 0) {
              returnToStance(1 - st.turn, vrms[1 - st.turn]);
            }
            st.chainLeft = Math.random() < 0.58 ? (Math.random() < 0.38 ? 2 : 1) : 0;
            beginAttack(st.turn, vrms[st.turn]);
          }
        } else if (st.phase === 'clash') {
          if (!st.clashTriggered && st.phaseTimer >= 0.24) {
            st.clashTriggered = true;
            const mid = (st.x[0] + st.x[1]) * 0.5;
            audio.playClash();
            st.hitStop = 0.12;
            st.camShake = 0.15;
            st.zoomPunch = 0.42;
            st.vx[0] = -2.4;
            st.vx[1] = 2.4;
            st.superMeter[0] = clamp(st.superMeter[0] + 22, 0, 100);
            st.superMeter[1] = clamp(st.superMeter[1] + 22, 0, 100);
            vfx.spawnAnimeImpact(mid, 1.05, 0xfacc15, 0, 'ultimate');
            spawnDamagePopup(mid, 1.25, ':sword: CLASH!', 'crit');
            showCallout('CLASH!', '#fde047');
          }
          if (st.phaseTimer >= 0.52) {
            st.turn = Math.random() < 0.5 ? 0 : 1;
            st.phase = 'footwork';
            st.phaseTimer = 0;
            returnToStance(0, vrms[0]);
            returnToStance(1, vrms[1]);
          }
        } else if (st.phase === 'evade' && st.phaseTimer >= 0.44) {
          st.chainLeft = 1;
          beginAttack(st.turn, vrms[st.turn]);
        } else if (st.phase === 'attack') {
          const mv = MOCAP_MOVES[st.moveKey] || MOCAP_MOVES.mma_jab_cross;
          const u = clamp(st.phaseTimer / st.moveDur, 0, 1);

          if (!st.whooshPlayed && u >= 0.18) {
            st.whooshPlayed = true;
            audio.playWhoosh(mv.hits[0]?.type === 'light' ? 275 : 195);
          }

          while (st.hitIdx < mv.hits.length && u >= mv.hits[st.hitIdx].u) {
            const hit = mv.hits[st.hitIdx++];
            const atk = st.turn;
            const def = 1 - atk;
            const dir = atk === 0 ? 1 : -1;
            const isUltimateHit = hit.type === 'ultimate';
            const isDizzy = st.dizzyTimer[def] > 0;
            const isAirborne = st.y[def] > 0.08;
            const playerParried = (def === 0 && st.parryWindow > 0);
            const parried = !st.instantKo && (playerParried || (!isUltimateHit && !isDizzy && !isAirborne && st.hitIdx === 1 && Math.random() < 0.10));
            const justDefend = !st.instantKo && !isUltimateHit && !isDizzy && !isAirborne && !parried && Math.random() < 0.08;
            const blocked = !st.instantKo && !isUltimateHit && !isDizzy && !isAirborne && !parried && !justDefend && Math.random() < 0.18;

            const limbName = hit.limb || mv.limb || 'rightHand';
            const limbPos = getBoneWorldPos(vrms[atk], limbName, (st.x[0] + st.x[1]) * 0.5, 1.0, _tmpLimbPos);
            const defChest = getBoneWorldPos(vrms[def], hit.zone === 'head' ? 'head' : 'chest', st.x[def], hit.zone === 'legs' ? 0.45 : 1.0, _tmpDefPos);
            const impactX = lerp(limbPos.x, defChest.x, 0.65);
            const impactY = clamp(lerp(limbPos.y, defChest.y, 0.5), 0.35, 1.45);

            if (parried) {
              st.blockTimer[def] = 0.16;
              st.vx[atk] = -dir * 2.1;
              st.superMeter[def] = clamp(st.superMeter[def] + 28, 0, 100);
              st.hitStop = 0.08;
              st.camShake = 0.09;
              st.zoomPunch = 0.32;
              audio.playParry();
              if (vrms[def]) playMocap(vrms[def], 'tk_block_react', { loop: false, timeScale: 1.35, fade: 0.06, forceRestart: true });
              vfx.spawnAnimeImpact(impactX, impactY, 0x38bdf8, -dir, 'heavy');
              spawnDamagePopup(impactX, impactY + 0.18, 'PARRY!', 'crit');
              showCallout('COUNTER PARRY!', '#38bdf8');
              st.comboCount = 0;
              st.chainLeft = 1;
              st.phase = 'parry_counter';
              st.phaseTimer = 0;
              st.pendingCounter = { def, moveKey: 'mma_rear_hook', delay: 0.14 };
              break;
            } else if (justDefend) {
              st.blockTimer[def] = 0.25;
              st.guard[def] = Math.min(100, st.guard[def] + 20);
              st.superMeter[def] = clamp(st.superMeter[def] + 18, 0, 100);
              st.hitStop = 0.05;
              audio.playParry();
              if (vrms[def]) playMocap(vrms[def], 'tk_block_react', { loop: false, timeScale: 1.4, fade: 0.06, forceRestart: true });
              vfx.spawnAnimeImpact(impactX, impactY, 0xbae6fd, -dir, 'light');
              spawnDamagePopup(impactX, impactY + 0.15, 'JUST DEFEND!', 'block');
              showCallout('JUST DEFEND!', '#7dd3fc');
            } else if (blocked) {
              const chip = Math.max(2, Math.round(hit.dmg * 0.20));
              st.hp[def] = Math.max(1, st.hp[def] - chip);
              st.guard[def] -= (hit.type === 'heavy' ? 42 : 26);

              if (st.guard[def] <= 0) {
                st.guard[def] = 100;
                st.dizzyTimer[def] = 1.1;
                st.hurtTimer[def] = 0.75;
                st.vx[def] = dir * 2.2;
                st.hitStop = 0.10;
                st.camShake = 0.14;
                st.zoomPunch = 0.40;
                audio.playGuardBreak();
                flashScreen(0.35);
                if (vrms[def]) playMocap(vrms[def], 'ic_breaks', { loop: false, timeScale: 0.95, fade: 0.06, forceRestart: true });
                vfx.spawnAnimeImpact(impactX, impactY, 0xf59e0b, dir, 'ultimate');
                spawnDamagePopup(impactX, impactY + 0.2, 'GUARD BREAK!', 'crit');
                showCallout('GUARD CRUSH!', '#f59e0b');
              } else {
                st.blockTimer[def] = 0.36;
                st.vx[def] = dir * (hit.kb * 0.40);
                st.superMeter[def] = clamp(st.superMeter[def] + 12, 0, 100);
                st.hitStop = 0.032;
                st.camShake = 0.04;
                audio.playHit(false, false);
                if (vrms[def]) playMocap(vrms[def], 'tk_block_react', { loop: false, timeScale: 1.35, fade: 0.06, forceRestart: true });
                vfx.spawnAnimeImpact(impactX, impactY, 0x60a5fa, dir, 'light');
                spawnDamagePopup(impactX, impactY + 0.12, `-${chip}`, 'block');
                showCallout('GUARD', '#60a5fa');
              }
            } else {
              // UNBLOCKED CLEAN HIT -> Blood, Injury, Anime Flare, Knockback/Juggle!
              if (st.comboOwner === atk) st.comboCount++;
              else { st.comboOwner = atk; st.comboCount = 1; }
              const scale = COMBO_SCALING[Math.min(st.comboCount - 1, COMBO_SCALING.length - 1)];
              const isCounter = isDizzy || (st.comboCount === 1 && Math.random() < 0.18);
              const isHeavy = hit.type === 'heavy' || isUltimateHit;
              const rageDmg = st.rage[atk] ? 1.22 : 1.0;
              const isCrit = isCounter || isUltimateHit || (isHeavy && Math.random() < 0.22);
              const finalDmg = Math.max(5, Math.round(hit.dmg * 1.58 * scale * rageDmg * (isCrit ? 1.25 : 1.0)));

              st.hp[def] = Math.max(0, st.hp[def] - finalDmg);
              st.hurtTimer[def] = isHeavy ? 0.46 : 0.32;
              st.vx[def] = dir * Math.min(hit.kb * 0.55, 1.45);
              if (hit.launch > 0 || isAirborne) {
                st.vy[def] = Math.max(st.vy[def], (hit.launch > 0 ? hit.launch : 0.22) * 4.9);
              }
              st.superMeter[atk] = clamp(st.superMeter[atk] + (mv.meterGain || 18), 0, 100);
              st.superMeter[def] = clamp(st.superMeter[def] + 14, 0, 100);

              // Check Rage Awakening (< 30% HP)!
              if (st.hp[def] > 0 && st.hp[def] <= 30 && !st.rage[def]) {
                st.rage[def] = true;
                showCallout(':flame: RAGE AWAKENED!', '#f43f5e');
              } else if (isCounter && st.hp[def] > 0) {
                showCallout('COUNTER HIT!', '#fde047');
              }

              // Spawn Blood & Injury Splatter + Sharp Anime Impact!
              const bloodIntensity = isUltimateHit ? 1.8 : (isHeavy ? 1.25 : 0.75);
              vfx.spawnBlood(impactX, impactY, dir, bloodIntensity, vrms[def]);
              vfx.spawnAnimeImpact(impactX, impactY, st.profiles[atk].color || 0xff4d8d, dir, isUltimateHit ? 'ultimate' : (isHeavy ? 'heavy' : 'light'));

              if (st.hp[def] > 0 && vrms[def]) {
                const hClip = selectHitReactionClip(hit.zone || 'head', isHeavy, st.comboCount);
                playMocap(vrms[def], hClip, { loop: false, timeScale: 1.18, fade: 0.06, forceRestart: true });
              }

              st.hitStop = isUltimateHit ? 0.12 : (isHeavy ? 0.065 : 0.028);
              st.camShake = isUltimateHit ? 0.19 : (isHeavy ? 0.11 : 0.045);
              st.camRoll = dir * (isUltimateHit ? 0.065 : 0.025);
              if (isHeavy) st.zoomPunch = isUltimateHit ? 0.55 : 0.30;
              if (isCrit) {
                flashScreen(isUltimateHit ? 0.45 : 0.24, 'radial-gradient(circle, rgba(225,29,72,0.38) 0%, rgba(0,0,0,0) 75%)');
              }
              audio.playHit(isHeavy, isUltimateHit);

              spawnDamagePopup(
                impactX,
                impactY + 0.15,
                isCounter ? `COUNTER -${finalDmg}!` : (isCrit ? `CRIT -${finalDmg}!` : `-${finalDmg}`),
                isCrit ? 'crit' : ''
              );
            }

            // Trigger 1 of the 80 Distinct K.O. Finishers!
            if (st.hp[def] <= 0) {
              st.winner = atk + 1;
              st.phase = 'ko';
              st.phaseTimer = 0;
              st.koStarted = false;
              st.koSlowTimer = 0.20;
              st.hitStop = 0.09;
              st.camShake = 0.20;
              st.zoomPunch = 0.52;
              audio.playHit(true, true);

              const baseKoIdx = CHAR_KO_INDEX[st.charIds[atk]] ?? 0;
              const koIdx = st.forcedKoIdx >= 0
                ? (st.forcedKoIdx % KO_FINISHERS.length)
                : ((baseKoIdx + matchSeed * 7) % KO_FINISHERS.length);
              st.activeKoIdx = koIdx;
              vfx.spawnBlood(impactX, impactY, dir, 2.2, vrms[def]);
              const koFin = vfx.triggerKoFinisher(koIdx, impactX, impactY);
              showCallout(koFin.title, koFin.col1);
              spawnBurstParticles('drop', 5);
              break;
            }
          }

          if (st.phase === 'attack' && u >= 1.0) {
            if (st.chainLeft > 0 && st.winner === 0 && st.superMeter[st.turn] < 100) {
              st.chainLeft--;
              beginAttack(st.turn, vrms[st.turn]);
            } else {
              returnToStance(st.turn, vrms[st.turn]);
              st.turn = 1 - st.turn;
              st.phase = 'footwork';
              st.phaseTimer = 0;
              st.comboCount = 0;
              st.wallBounced = [false, false];
              st.footDir = Math.random() < 0.7 ? 1 : -1;
              for (let i = 0; i < 2; i++) {
                if (vrms[i] && st.hurtTimer[i] <= 0 && st.blockTimer[i] <= 0) {
                  playMocap(vrms[i], st.footDir > 0 ? 'mx_fwd' : 'mx_bwd', { loop: true, timeScale: 1.25, fade: 0.16 });
                }
              }
            }
          }
        }
      } else if (!st.koStarted) {
        st.koStarted = true;
        const winIdx = st.winner - 1;
        const loseIdx = 1 - winIdx;
        // Stop active mocap blends on loser so 80-finisher skeletal K.O. choreographer has clean full-body control!
        if (vrms[loseIdx]) {
          const rigL = getFighterRig(vrms[loseIdx]);
          if (rigL) {
            rigL.lockedKo = true;
            rigL.mixer.stopAllAction();
            rigL.activeBlends = [];
          }
        }
        koChoreo.start(st.activeKoIdx, loseIdx, st.x[loseIdx], winIdx === 0 ? 1 : -1);
        if (vrms[winIdx]) {
          const winClips = ['ic_ely_wins', 'tk_taunt1', 'tk_taunt2', 'ual_dance', 'win_samba', 'vrma_PeaceSign', 'vrma_Showcase', 'vrma_FingerGun'];
          const rigW = getFighterRig(vrms[winIdx]);
          const avail = winClips.filter((k) => getOrBuildAction(rigW, vrms[winIdx], k));
          const pick = avail.length > 0 ? avail[st.activeKoIdx % avail.length] : 'ual_dance';
          playMocap(vrms[winIdx], pick, { loop: true, timeScale: 1.0, fade: 0.20, forceRestart: true });
        }
      }

      // Smooth Physics (Zero Teleporting!)
      for (let i = 0; i < 2; i++) {
        if (st.winner !== 0) {
          st.vx[i] = 0;
          st.vy[i] = 0;
          continue;
        }
        st.x[i] = clamp(st.x[i] + st.vx[i] * sdt, -0.94, 0.94);
        st.vx[i] *= Math.pow(0.025, sdt);

        if (st.hurtTimer[i] > 0 && !st.wallBounced[i] && Math.abs(st.x[i]) >= 0.92 && Math.abs(st.vx[i]) > 0.85) {
          st.wallBounced[i] = true;
          const bounceDir = st.x[i] > 0 ? -1 : 1;
          st.vx[i] = bounceDir * 1.15;
          st.vy[i] = Math.max(st.vy[i], 2.1);
          vfx.spawnAnimeImpact(st.x[i], 0.95, 0xfbbf24, bounceDir, 'heavy');
          spawnDamagePopup(st.x[i], 1.15, 'WALL BOUNCE!', 'crit');
        }

        if (st.y[i] > 0 || st.vy[i] > 0) {
          const wasHighAir = st.y[i] > 0.18;
          st.y[i] += st.vy[i] * sdt;
          st.vy[i] -= 13.0 * sdt;
          if (st.y[i] <= 0) {
            st.y[i] = 0;
            st.vy[i] = 0;
            if (wasHighAir && st.hp[i] > 0 && vrms[i]) {
              playMocap(vrms[i], 'ual_roll', { loop: false, timeScale: 1.5, fade: 0.08, forceRestart: true });
            }
          }
        }
      }

      if (st.winner === 0) {
        let tx0 = -0.52, tx1 = 0.52;
        if (st.phase === 'footwork') {
          const step = st.footDir * 0.07;
          tx0 = -0.52 + step;
          tx1 = 0.52 - step;
        } else if (st.phase === 'clash') {
          tx0 = -0.26;
          tx1 = 0.26;
        } else if (st.phase === 'attack') {
          const mv = MOCAP_MOVES[st.moveKey] || MOCAP_MOVES.mma_jab_cross;
          const u = clamp(st.phaseTimer / st.moveDur, 0, 1);
          const lunge = Math.sin(clamp(u / 0.88, 0, 1) * Math.PI) * Math.min(mv.range || 0.32, 0.42);
          if (st.turn === 0) tx0 = -0.52 + lunge;
          else tx1 = 0.52 - lunge;
        }
        if (st.hurtTimer[0] <= 0) st.x[0] = clamp(lerp(st.x[0], tx0, Math.min(1, sdt * 4.5)), -0.94, 0.28);
        if (st.hurtTimer[1] <= 0) st.x[1] = clamp(lerp(st.x[1], tx1, Math.min(1, sdt * 4.5)), -0.28, 0.94);
        if (st.x[1] - st.x[0] < 0.40) {
          const mid = (st.x[0] + st.x[1]) * 0.5;
          st.x[0] = lerp(st.x[0], mid - 0.20, Math.min(1, sdt * 8));
          st.x[1] = lerp(st.x[1], mid + 0.20, Math.min(1, sdt * 8));
        }

        rootPivot.position.set(st.x[0], st.y[0], 0);
        opponentPivot.position.set(st.x[1], st.y[1], 0);
        rootPivot.rotation.y = lerp(rootPivot.rotation.y, Math.PI * 0.46, Math.min(1, sdt * 10));
        opponentPivot.rotation.y = lerp(opponentPivot.rotation.y, -Math.PI * 0.46, Math.min(1, sdt * 10));
      } else {
        const winIdx = st.winner - 1;
        const loseIdx = 1 - winIdx;
        const winTargetX = winIdx === 0 ? -0.46 : 0.46;
        st.x[winIdx] = lerp(st.x[winIdx], winTargetX, Math.min(1, dt * 4.5));
        const winPivot = winIdx === 0 ? rootPivot : opponentPivot;
        const losePivot = loseIdx === 0 ? rootPivot : opponentPivot;
        winPivot.position.set(st.x[winIdx], 0, 0);
        koChoreo.update(dt, vrms[loseIdx], losePivot, vrms[winIdx], winPivot);
        st.x[loseIdx] = losePivot.position.x;
      }

      groundShadow.position.x = st.x[0];
      opponentShadow.position.x = st.x[1];

      // Dynamic Separation + Zoom-Punch Camera
      const midX = (st.x[0] + st.x[1]) * 0.28;
      const sep = Math.abs(st.x[1] - st.x[0]);
      const high = Math.max(st.y[0], st.y[1]);
      const isUlt = st.phase === 'attack' && MOCAP_MOVES[st.moveKey]?.isUltimate;
      const targetZ = isUlt ? 4.05 : clamp(4.15 + sep * 0.28 + high * 0.25, 4.28, 4.82);

      st.camShake *= Math.pow(0.015, dt);
      st.camRoll *= Math.pow(0.02, dt);
      st.zoomPunch = Math.max(0, st.zoomPunch - dt * 2.2);

      const targetFov = 26 - st.zoomPunch * 3.2;
      if (Math.abs(camera.fov - targetFov) > 0.02) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }

      const sx = st.camShake > 0.002 ? (Math.random() - 0.5) * st.camShake : 0;
      const sy = st.camShake > 0.002 ? (Math.random() - 0.5) * st.camShake : 0;
      camera.position.set(
        lerp(camera.position.x, midX + sx, Math.min(1, dt * 8)),
        1.02 + high * 0.20 + sy,
        lerp(camera.position.z, targetZ, Math.min(1, dt * 5))
      );
      camera.lookAt(midX, 0.84 + high * 0.22, 0);
      camera.rotation.z = st.camRoll;

      for (let i = 0; i < 2; i++) {
        const vrm = vrms[i];
        if (!vrm) continue;
        if (st.winner !== 0) {
          setExpression(vrm, st.winner === i + 1 ? 'happy' : 'sorrow', 0.9);
        } else if (st.hurtTimer[i] > 0 || st.dizzyTimer[i] > 0) {
          setExpression(vrm, 'surprised', 0.95);
        } else if (st.phase === 'attack' && st.turn === i) {
          setExpression(vrm, 'angry', 0.90);
        } else {
          setExpression(vrm, 'angry', st.rage[i] ? 0.75 : 0.38);
        }
      }

      if (opponentVrm) opponentVrm.update(sdt);
      return sdt;
    },
  };
}
