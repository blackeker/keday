// ============================================================================
// SoraMate 80-Finisher Skeletal K.O. Choreography & 3D Finisher Prop Engine v2
// - Every single K.O. (0..79) pairs 1 of 20 Distinct Full-Body Defeat Mechanics
//   with 1 of 12 Sculpted 3D Finisher Stage Props + Per-Finisher Color Palette
//   & Custom Trajectory/Spin/Timing = 80 Unmistakably Unique K.O. Scenes!
// - Crisp ~1.8s choreography so K.O. scenes are fast, dramatic & never drag!
// ============================================================================

import { KO_FINISHERS } from './fight_vfx.js?v=38';

const NEUTRAL_SKELETON_BONES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm',
  'leftLowerArm', 'rightLowerArm', 'leftHand', 'rightHand',
  'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot',
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

const TWENTY_KO_MECHANICS = [
  'samurai_delay',          // 00: Frozen samurai shock -> drops to knees -> faceplants
  'ice_coffin_freeze',      // 01: Petrified upright inside giant crystal ice prism
  'abyss_chain_crucifix',   // 02: Hoisted mid-air in X-pose bound by glowing chains
  'guillotine_sword_pin',   // 03: Pinned kneeling beneath giant celestial judgment sword
  'meteor_crater_slam',     // 04: Sky launch -> headfirst crater slam with legs in V-shape!
  'tornado_helicopter',     // 05: 1080° helicopter spin with arms/legs flung wide -> sprawl
  'electro_skeleton_shock', // 06: Mid-air high-voltage arched zigzag jolts -> back slam
  'wall_splat_peel',        // 07: Blasted flat against screen wall -> slowly peels & slides down
  'black_hole_crumple',     // 08: Sucked floating into zero-G singularity sphere above floor
  'sakura_swan_pirouette',  // 09: Balletic 720° swan spin with hand on brow -> graceful faint
  'coffin_tombstone_bury',  // 10: Knocked flat with crossed hands as 3D R.I.P. Tombstone pops up!
  'cartoon_stars_dizzy',    // 11: Wobbles clutching head under orbiting 3D stars -> stiff plank fall!
  'gut_punch_fold',         // 12: Jackknife 90° gut-clutch lift -> drops onto all fours
  'uppercut_moon_launch',   // 13: High backflip moon launch -> dramatic split-bounce landing
  'anvil_pancake_squash',   // 14: 100-Ton 3D Giant Hammer drops from sky -> squashes flat!
  'laser_vaporize_ash',     // 15: Arches chest skyward inside plasma beam pillar -> dissolves!
  'spider_web_cocoon',      // 16: Wrapped spinning in glowing energy rings -> tips over stiff!
  'throne_kneel_submit',    // 17: Forced onto one knee bowing head before winner's royal aura
  'banish_portal_sink',     // 18: Floor magic portal opens -> sinks waist-deep waving one hand up!
  'ragdoll_cartwheel',      // 19: Sideways 720° cartwheel across arena -> dramatic KO sprawl!
];

const PROP_FOR_MECHANIC = {
  samurai_delay:          'soul_wisps',
  ice_coffin_freeze:      'ice',
  abyss_chain_crucifix:   'chains',
  guillotine_sword_pin:   'sword',
  meteor_crater_slam:     'crater',
  tornado_helicopter:     'silk_rings',
  electro_skeleton_shock: 'silk_rings',
  wall_splat_peel:        'crater',
  black_hole_crumple:     'black_hole',
  sakura_swan_pirouette:  'soul_wisps',
  coffin_tombstone_bury:  'tombstone',
  cartoon_stars_dizzy:    'dizzy_stars',
  gut_punch_fold:         'crater',
  uppercut_moon_launch:   'dizzy_stars',
  anvil_pancake_squash:   'hammer',
  laser_vaporize_ash:     'beam_pillar',
  spider_web_cocoon:      'silk_rings',
  throne_kneel_submit:    'sword',
  banish_portal_sink:     'portal',
  ragdoll_cartwheel:      'soul_wisps',
};

const WINNER_POSES = [
  'akuma_back_turn',
  'queen_ojou',
  'crimson_claw',
  'samurai_sheathe',
  'sky_fist_triumph',
  'martial_bow',
  'idol_peace_wink',
  'cross_arms_smirk',
];

export const KO_MOTION_SPECS = Array.from({ length: 80 }, (_, idx) => {
  const mechIdx = (idx * 7 + Math.floor(idx / 20) * 3) % 20;
  const mechanic = TWENTY_KO_MECHANICS[mechIdx];
  const tier = Math.floor(idx / 20); // 0..3 distinct variation per mechanic!
  const fin = KO_FINISHERS?.[idx] || { col1: '#f43f5e', col2: '#fbbf24' };
  return {
    idx,
    mechanic,
    tier,
    propKind: PROP_FOR_MECHANIC[mechanic],
    col1: fin.col1 || '#f43f5e',
    col2: fin.col2 || '#fbbf24',
    winnerPose: WINNER_POSES[(idx + tier) % WINNER_POSES.length],
    launchH: 0.42 + tier * 0.16,
    spinTurns: 1.5 + tier * 0.75,
    knockDist: 0.24 + (idx % 4) * 0.08,
    plankDir: (tier % 2 === 0) ? 1 : -1,
  };
});

export function createKoChoreographer({ THREE, scene, setVrmBoneLerp }) {
  const propGroup = new THREE.Group();
  propGroup.visible = false;
  scene.add(propGroup);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.55,
    transparent: true, opacity: 0.78, roughness: 0.2, metalness: 0.4, side: THREE.DoubleSide,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.65,
    transparent: true, opacity: 0.88, roughness: 0.22, metalness: 0.65, side: THREE.DoubleSide,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x64748b, emissive: 0x1e293b, emissiveIntensity: 0.25, roughness: 0.75, metalness: 0.2,
  });

  // 1. Crystal Ice Prism ('ice')
  const icePrism = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.56, 6), primaryMat);
  icePrism.position.y = 0.78;
  propGroup.add(icePrism);

  // 2. Abyssal Chains ('chains')
  const chainGroup = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.75, 8), primaryMat);
    const a = (i / 4) * Math.PI * 2 + 0.4;
    rod.position.set(Math.cos(a) * 0.24, 0.82, Math.sin(a) * 0.18);
    rod.rotation.set(Math.sin(a) * 0.35, 0, Math.cos(a) * 0.42);
    chainGroup.add(rod);
  }
  propGroup.add(chainGroup);

  // 3. Giant Celestial Sword ('sword')
  const swordGroup = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.075, 1.55, 4), accentMat);
  blade.rotation.x = Math.PI;
  blade.position.y = 0.78;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.08), accentMat);
  guard.position.y = 1.52;
  swordGroup.add(blade, guard);
  propGroup.add(swordGroup);

  // 4. 3D R.I.P. Stone Tombstone + Halo Cross ('tombstone')
  const tombGroup = new THREE.Group();
  const tombBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.46, 0.10), stoneMat);
  tombBody.position.set(0, 0.23, -0.14);
  const tombArch = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.10, 16), stoneMat);
  tombArch.rotation.x = Math.PI / 2;
  tombArch.position.set(0, 0.46, -0.14);
  const tombCrossV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.20, 0.12), accentMat);
  tombCrossV.position.set(0, 0.34, -0.14);
  const tombCrossH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.12), accentMat);
  tombCrossH.position.set(0, 0.38, -0.14);
  tombGroup.add(tombBody, tombArch, tombCrossV, tombCrossH);
  propGroup.add(tombGroup);

  // 5. 100-Ton Giant Iron Hammer / Anvil ('hammer')
  const hammerGroup = new THREE.Group();
  const hammerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.58, 16), stoneMat);
  hammerHead.rotation.z = Math.PI / 2;
  hammerHead.position.y = 0.34;
  const hammerRim1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.028, 8, 20), accentMat);
  hammerRim1.rotation.y = Math.PI / 2;
  hammerRim1.position.set(-0.26, 0.34, 0);
  const hammerRim2 = hammerRim1.clone();
  hammerRim2.position.set(0.26, 0.34, 0);
  const hammerHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.95, 10), primaryMat);
  hammerHandle.position.set(0, 0.88, 0);
  hammerGroup.add(hammerHead, hammerRim1, hammerRim2, hammerHandle);
  propGroup.add(hammerGroup);

  // 6. Orbiting 3D Dizzy Stars ('dizzy_stars')
  const dizzyGroup = new THREE.Group();
  const dizzyStars = [];
  for (let i = 0; i < 6; i++) {
    const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), accentMat);
    dizzyGroup.add(st);
    dizzyStars.push(st);
  }
  propGroup.add(dizzyGroup);

  // 7. Zero-G Black Hole Sphere + Accretion Ring ('black_hole')
  const bhGroup = new THREE.Group();
  const bhCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 20, 16),
    new THREE.MeshBasicMaterial({ color: 0x090514 })
  );
  const bhRing = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.48, 32), primaryMat);
  bhRing.rotation.x = Math.PI * 0.38;
  bhGroup.position.y = 0.92;
  bhGroup.add(bhCore, bhRing);
  propGroup.add(bhGroup);

  // 8. Void / Hell Floor Portal ('portal')
  const portalGroup = new THREE.Group();
  const portalDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 32),
    new THREE.MeshBasicMaterial({ color: 0x090418, side: THREE.DoubleSide })
  );
  portalDisc.rotation.x = -Math.PI / 2;
  portalDisc.position.y = 0.015;
  const portalRim = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.54, 32), primaryMat);
  portalRim.rotation.x = -Math.PI / 2;
  portalRim.position.y = 0.02;
  portalGroup.add(portalDisc, portalRim);
  propGroup.add(portalGroup);

  // 9. Vertical Orbital Plasma Pillar ('beam_pillar')
  const beamPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.6, 20, 1, true), primaryMat);
  beamPillar.position.y = 1.3;
  propGroup.add(beamPillar);

  // 10. Impact Rock Crater Spikes ('crater')
  const craterGroup = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const spk = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.22, 5), stoneMat);
    const a = (i / 8) * Math.PI * 2;
    spk.position.set(Math.cos(a) * 0.36, 0.09, Math.sin(a) * 0.28);
    spk.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
    craterGroup.add(spk);
  }
  propGroup.add(craterGroup);

  // 11. Spinning Energy / Silk Binding Rings ('silk_rings')
  const silkGroup = new THREE.Group();
  const silkRings = [];
  for (let i = 0; i < 4; i++) {
    const tr = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 8, 24), accentMat);
    tr.rotation.x = Math.PI / 2 + (i % 2 === 0 ? 0.22 : -0.22);
    tr.position.y = 0.35 + i * 0.24;
    silkGroup.add(tr);
    silkRings.push(tr);
  }
  propGroup.add(silkGroup);

  // 12. Rising Spirit / Petal Wisps ('soul_wisps')
  const wispGroup = new THREE.Group();
  const wisps = [];
  for (let i = 0; i < 7; i++) {
    const wm = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), i % 2 === 0 ? primaryMat : accentMat);
    wispGroup.add(wm);
    wisps.push(wm);
  }
  propGroup.add(wispGroup);

  const allPropMap = {
    ice: icePrism,
    chains: chainGroup,
    sword: swordGroup,
    tombstone: tombGroup,
    hammer: hammerGroup,
    dizzy_stars: dizzyGroup,
    black_hole: bhGroup,
    portal: portalGroup,
    beam_pillar: beamPillar,
    crater: craterGroup,
    silk_rings: silkGroup,
    soul_wisps: wispGroup,
  };

  let active = null;
  let lastLoserPivot = null;

  function hideAllProps() {
    for (const obj of Object.values(allPropMap)) obj.visible = false;
  }

  function resetSkeletonNeutral(vrm) {
    if (!vrm?.humanoid) return;
    for (let i = 0; i < NEUTRAL_SKELETON_BONES.length; i++) {
      setVrmBoneLerp(vrm, NEUTRAL_SKELETON_BONES[i], 0, 0, 0, 1.0);
    }
  }

  function start(koIdx, loserIdx, startX, dirToLoser) {
    const spec = KO_MOTION_SPECS[((koIdx % 80) + 80) % 80];
    active = {
      spec,
      loserIdx,
      t: 0,
      startX,
      dir: dirToLoser >= 0 ? 1 : -1,
    };
    primaryMat.color.set(spec.col1);
    primaryMat.emissive.set(spec.col1);
    accentMat.color.set(spec.col2);
    accentMat.emissive.set(spec.col2);
    hideAllProps();
    propGroup.visible = true;
    if (allPropMap[spec.propKind]) allPropMap[spec.propKind].visible = true;
    return spec;
  }

  function stop() {
    if (lastLoserPivot) {
      lastLoserPivot.scale.setScalar(1.0);
      lastLoserPivot.rotation.set(0, 0, 0);
      lastLoserPivot = null;
    }
    active = null;
    propGroup.visible = false;
    hideAllProps();
  }

  function applyWinnerFinisherPose(winnerVrm, winnerPivot, pose, t, dirToLoser, dt) {
    if (!winnerVrm?.humanoid || !winnerPivot) return;
    const a = clamp(t * 4.5, 0, 1);
    const rotA = 1 - Math.exp(-9.0 * Math.max(0.001, dt || 0.016));
    const breathe = Math.sin(t * 2.8) * 0.03;

    if (pose === 'akuma_back_turn') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, Math.PI, rotA);
      setVrmBoneLerp(winnerVrm, 'spine', -0.05 + breathe, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'head', 0.06, 0.34, 0, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.35, -0.75, -0.95, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.35,  0.75,  0.95, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -1.45,  0.0,  a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,   1.45,  0.0,  a);
    } else if (pose === 'samurai_sheathe') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, -dirToLoser * 0.45, rotA);
      const hips = winnerVrm.humanoid.getNormalizedBoneNode('hips');
      const restH = winnerVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
      if (hips) hips.position.y = lerp(hips.position.y, restH * 0.84, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperLeg',  -0.38, 0,  0.12, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperLeg',  0.24, 0, -0.12, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerLeg',   0.56, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerLeg',  0.30, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'spine', 0.14, -0.25, 0, a);
      setVrmBoneLerp(winnerVrm, 'head',  0.12,  0.28, 0, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.25, -0.35, -1.05, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -1.15,  0.0,  a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.15,  0.45,  0.85, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,   0.95,  0.0,  a);
    } else if (pose === 'sky_fist_triumph') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, 0.05, rotA);
      setVrmBoneLerp(winnerVrm, 'spine', -0.10, -0.15, 0, a);
      setVrmBoneLerp(winnerVrm, 'head',  -0.16,  0.10, 0, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.0, 0.15, -1.38, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0, 0.12, 0, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.2, -0.25, -1.05, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0, -1.10, 0, a);
    } else if (pose === 'queen_ojou') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, 0.10, rotA);
      setVrmBoneLerp(winnerVrm, 'spine', -0.06, 0.12, 0.06, a);
      setVrmBoneLerp(winnerVrm, 'head',  -0.08 + Math.sin(t * 6) * 0.04, -0.10, 0.08, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.45, 0.72, 0.78, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,  1.85, 0.55, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.15, -0.15, -1.12, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -0.45, 0, a);
    } else if (pose === 'crimson_claw') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, dirToLoser * 0.25, rotA);
      setVrmBoneLerp(winnerVrm, 'spine', -0.06, -0.22, 0, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.15, 1.05, 0.22, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,  0.35, 0.15, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.25, -0.35, -1.05, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -0.85, 0, a);
    } else if (pose === 'martial_bow') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, dirToLoser * 0.35, rotA);
      const bow = clamp((t - 0.2) * 2.2, 0, 1) * 0.36;
      setVrmBoneLerp(winnerVrm, 'spine', bow, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'head',  bow * 0.6, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.42, -0.78, -0.82, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.42,  0.78,  0.82, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -1.65, -0.35, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,   1.65,  0.35, a);
    } else if (pose === 'cross_arms_smirk') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, 0.0, rotA);
      setVrmBoneLerp(winnerVrm, 'spine', -0.06, 0, 0.06, a);
      setVrmBoneLerp(winnerVrm, 'head',   0.04, -0.15, 0.08, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.38, -0.72, -0.92, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.38,  0.72,  0.92, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -1.40, 0, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,   1.40, 0, a);
    } else if (pose === 'idol_peace_wink') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, 0.08, rotA);
      const sway = Math.sin(t * 3.8) * 0.05;
      setVrmBoneLerp(winnerVrm, 'spine', -0.05 + breathe, -0.10, sway, a);
      setVrmBoneLerp(winnerVrm, 'head',  -0.06, 0.12, 0.16 + sway, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.25, 0.65, -0.65, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,  1.65,  0.35, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.18, -0.22, -1.08, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -0.65,  0.0, a);
    }
  }

  function update(dt, loserVrm, loserPivot, winnerVrm, winnerPivot) {
    if (!active || !loserVrm?.humanoid || !loserPivot) return;
    lastLoserPivot = loserPivot;
    active.t += dt;
    const t = active.t;
    const sp = active.spec;
    const m = sp.mechanic;
    const dir = active.dir;

    resetSkeletonNeutral(loserVrm);
    const hips = loserVrm.humanoid.getNormalizedBoneNode('hips');
    const restH = loserVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
    if (hips) hips.position.set(0, restH, 0);

    let px = clamp(active.startX + dir * sp.knockDist * clamp(t / 0.35, 0, 1), -0.94, 0.94);
    let py = 0;
    let pitch = 0;
    let roll = 0;
    let yaw = active.loserIdx === 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
    let sx = 1, sy = 1, sz = 1;

    if (m === 'samurai_delay') {
      // #01 Stand frozen trembling -> drop to knees -> collapse face-down!
      if (t < 0.38) {
        px = active.startX + Math.sin(t * 55) * 0.015;
        setVrmBoneLerp(loserVrm, 'spine', 0.18, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'head',  0.26, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.2, -0.2, -1.05, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.2,  0.2,  1.05, 1);
      } else {
        const k = clamp((t - 0.38) / 0.38, 0, 1);
        const f = clamp((t - 0.68) / 0.36, 0, 1);
        px = active.startX;
        if (hips) hips.position.y = lerp(restH, restH * 0.22, k);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  lerp(0, -1.25, k), 0,  0.12, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', lerp(0, -1.25, k), 0, -0.12, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerLeg',  lerp(0,  2.15, k), 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerLeg', lerp(0,  2.15, k), 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'spine', lerp(0.18, 1.28, f), 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'head',  lerp(0.26, 0.42, f), 0, 0.25, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.3, -0.4, lerp(-1.05, -0.55, f), 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.3,  0.4, lerp( 1.05,  0.55, f), 1);
      }
    } else if (m === 'ice_coffin_freeze') {
      // #02 Petrified upright inside giant Crystal Ice Prism in dramatic recoil!
      px = clamp(active.startX + dir * 0.16, -0.92, 0.92);
      yaw = 0.25 * -dir;
      if (hips) hips.position.y = restH * 0.92;
      setVrmBoneLerp(loserVrm, 'spine', -0.26, 0.22, -0.10, 1);
      setVrmBoneLerp(loserVrm, 'head',  -0.28, -0.24, 0.14, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.25, -0.68, -0.52, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.25,  0.58,  0.55, 1);
      setVrmBoneLerp(loserVrm, 'leftLowerArm',  0, -1.35, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightLowerArm', 0,  1.20, 0, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg', -0.28, 0,  0.14, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0.20, 0, -0.14, 1);
      setVrmBoneLerp(loserVrm, 'leftLowerLeg',  0.42, 0, 0, 1);
    } else if (m === 'abyss_chain_crucifix') {
      // #03 Hoisted mid-air in X-crucifixion bound by glowing chains!
      const lift = clamp(t / 0.35, 0, 1);
      const sway = Math.sin(t * 3.5) * 0.05;
      py = lerp(0, 0.38, lift) + Math.sin(t * 2.5) * 0.025;
      yaw = 0;
      setVrmBoneLerp(loserVrm, 'spine', 0.24, sway, 0, 1);
      setVrmBoneLerp(loserVrm, 'head',  0.52, 0, sway * 2, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  -0.2,  0.25, -0.35, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', -0.2, -0.25,  0.35, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',   0.18, 0,  0.18, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg',  0.24, 0, -0.18, 1);
      setVrmBoneLerp(loserVrm, 'leftLowerLeg',   0.62, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightLowerLeg',  0.72, 0, 0, 1);
    } else if (m === 'guillotine_sword_pin') {
      // #04 Forced onto knees with hands braced against floor beneath giant Celestial Sword!
      const k = clamp(t / 0.32, 0, 1);
      if (hips) hips.position.y = lerp(restH, restH * 0.34, k);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',  -1.35 * k, 0,  0.14, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', -1.35 * k, 0, -0.14, 1);
      setVrmBoneLerp(loserVrm, 'leftLowerLeg',   2.15 * k, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightLowerLeg',  2.15 * k, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'spine', 0.72 * k, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'head',  0.42 * k, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.55, -0.5, -0.75, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.55,  0.5,  0.75, 1);
    } else if (m === 'meteor_crater_slam') {
      // #05 Sky launch -> slammed head/shoulders-first into rock crater with legs sticking up in V-shape!
      if (t < 0.44) {
        const u = t / 0.44;
        py = Math.sin(u * Math.PI) * sp.launchH;
        pitch = u * Math.PI * 0.88;
      } else {
        const shk = Math.max(0, 1 - (t - 0.44) * 3) * Math.sin(t * 36) * 0.06;
        py = 0.18;
        pitch = Math.PI * 0.86; // Inverted head-down in crater, legs up in V!
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  -0.35, 0,  0.38 + shk, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', -0.35, 0, -0.38 - shk, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerLeg',   0.45, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerLeg',  0.45, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',   0, 0, -0.65, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm',  0, 0,  0.65, 1);
      }
    } else if (m === 'tornado_helicopter') {
      // #06 1080° Helicopter spin in mid-air with limbs flung wide -> sprawled flat!
      if (t < 0.72) {
        const u = t / 0.72;
        py = Math.sin(u * Math.PI) * (sp.launchH + 0.15);
        yaw += u * Math.PI * 2 * sp.spinTurns * dir;
        pitch = -0.25;
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.15, 1); // T-pose helicopter spin!
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.15, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0,  0.35, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0, -0.35, 1);
      } else {
        const f = clamp((t - 0.72) / 0.25, 0, 1);
        if (hips) hips.position.y = lerp(restH * 0.5, 0.11, f);
        pitch = lerp(-0.4, -1.50, f);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.75, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.75, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0,  0.28, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0, -0.28, 1);
      }
    } else if (m === 'electro_skeleton_shock') {
      // #07 Violent mid-air electric spasm jolts -> smoking collapse!
      if (t < 0.58) {
        const shk = Math.sin(t * 58);
        py = 0.28 * Math.sin((t / 0.58) * Math.PI);
        yaw = 0;
        setVrmBoneLerp(loserVrm, 'spine', -0.42 + shk * 0.18, shk * 0.15, shk * 0.14, 1);
        setVrmBoneLerp(loserVrm, 'head',  -0.48 - shk * 0.20, shk * 0.22, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  -0.2,  0.3, -0.35 + shk * 0.35, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', -0.2, -0.3,  0.35 - shk * 0.35, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerArm',   0, -0.75 + shk * 0.4, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerArm',  0,  0.75 - shk * 0.4, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  -0.2 + shk * 0.2, 0,  0.22, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', -0.2 - shk * 0.2, 0, -0.22, 1);
      } else {
        const f = clamp((t - 0.58) / 0.32, 0, 1);
        if (hips) hips.position.y = lerp(restH * 0.85, 0.12, f * f);
        pitch = lerp(-0.2, -1.48, f * f);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.80, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.80, 1);
      }
    } else if (m === 'wall_splat_peel') {
      // #08 Blasted flat onto arena edge -> pinned -> slowly peels & slides down into seated heap!
      const wallX = dir > 0 ? 0.94 : -0.94;
      yaw = 0;
      if (t < 0.20) {
        const u = t / 0.20;
        px = lerp(active.startX, wallX, u);
        py = 0.28 * u;
      } else if (t < 0.56) {
        px = wallX;
        py = 0.28;
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.32, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.32, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0,  0.22, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0, -0.22, 1);
      } else {
        const s = clamp((t - 0.56) / 0.52, 0, 1);
        px = wallX - dir * 0.06 * s;
        py = lerp(0.28, 0, s);
        if (hips) hips.position.y = lerp(restH, restH * 0.42, s);
        setVrmBoneLerp(loserVrm, 'spine', 0.45 * s, 0, 0.14 * s, 1);
        setVrmBoneLerp(loserVrm, 'head',  0.55 * s, 0, 0.20 * s, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  -1.35 * s, 0,  0.18, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', -1.35 * s, 0, -0.18, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerLeg',   0.52 * s, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerLeg',  0.52 * s, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',   0.2, 0, -1.12, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm',  0.2, 0,  1.12, 1);
      }
    } else if (m === 'black_hole_crumple') {
      // #09 Pulled floating into a zero-G curled ball orbiting the Black Hole core!
      const pull = clamp(t / 0.55, 0, 1);
      py = lerp(0, 0.48, pull);
      pitch = t * 3.4;
      roll = t * 2.1;
      const sh = lerp(1.0, 0.62, clamp((t - 0.35) / 0.85, 0, 1));
      sx = sh; sy = sh; sz = sh;
      setVrmBoneLerp(loserVrm, 'spine', 0.65, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',  -1.45, 0,  0.1, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', -1.45, 0, -0.1, 1);
      setVrmBoneLerp(loserVrm, 'leftLowerLeg',   2.10, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightLowerLeg',  2.10, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',   0.45, -0.7, -0.85, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm',  0.45,  0.7,  0.85, 1);
    } else if (m === 'sakura_swan_pirouette') {
      // #10 Balletic 720° swan-lake spin with hand to forehead -> graceful side faint!
      if (t < 0.68) {
        const u = t / 0.68;
        yaw += u * Math.PI * 4;
        setVrmBoneLerp(loserVrm, 'spine', -0.16, 0, 0.12, 1);
        setVrmBoneLerp(loserVrm, 'head',  -0.22, 0, 0.18, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.35, 0.75, 0.45, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerArm', 0, 1.65, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.1, -0.2, -0.65, 1);
      } else {
        const f = clamp((t - 0.68) / 0.42, 0, 1);
        if (hips) hips.position.y = lerp(restH * 0.9, 0.14, f * f);
        roll = dir * 1.48 * (f * f);
        yaw = 0;
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  -0.45 * f, 0, 0.08, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', -0.65 * f, 0, -0.08, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerLeg',   0.85 * f, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerLeg',  1.05 * f, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',   0.3, -0.5, -0.95, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm',  0.3,  0.5,  0.95, 1);
      }
    } else if (m === 'coffin_tombstone_bury') {
      // #11 Knocked flat on back with hands folded peacefully on chest as R.I.P. Tombstone rises!
      const f = clamp(t / 0.36, 0, 1);
      if (hips) hips.position.y = lerp(restH, 0.11, f * f);
      pitch = lerp(0, -1.52, f * f);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.38, -0.78, -0.92, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.38,  0.78,  0.92, 1);
      setVrmBoneLerp(loserVrm, 'leftLowerArm',  0, -1.48, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightLowerArm', 0,  1.48, 0, 1);
    } else if (m === 'cartoon_stars_dizzy') {
      // #12 Wobbles in big circles clutching head under orbiting 3D stars -> stiff plank timber fall!
      if (t < 0.68) {
        const wob = t * 12;
        yaw = 0;
        setVrmBoneLerp(loserVrm, 'spine', Math.cos(wob) * 0.24, 0, Math.sin(wob) * 0.26, 1);
        setVrmBoneLerp(loserVrm, 'head',  Math.cos(wob) * 0.28, 0, Math.sin(wob) * 0.32, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.35, -0.65, -0.35, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.35,  0.65,  0.35, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerArm',  0, -1.65, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerArm', 0,  1.65, 0, 1);
      } else {
        const f = clamp((t - 0.68) / 0.34, 0, 1);
        const e = f * f;
        if (hips) hips.position.y = lerp(restH, 0.12, e);
        pitch = sp.plankDir * 1.50 * e; // Stiff as a board timber fall forward or backward!
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -1.18, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  1.18, 1);
      }
    } else if (m === 'gut_punch_fold') {
      // #13 Devastating gut-punch lift -> folded 90° clutching stomach -> collapses onto all-fours!
      const k1 = clamp(t / 0.30, 0, 1);
      const k2 = clamp((t - 0.34) / 0.42, 0, 1);
      py = t < 0.34 ? Math.sin((t / 0.34) * Math.PI) * 0.26 : 0;
      if (hips) hips.position.y = lerp(restH * 0.90, restH * 0.34, k2);
      setVrmBoneLerp(loserVrm, 'spine', lerp(0.65, 0.92, k1), 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'chest', 0.38, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'head',  0.38, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',  lerp(-0.55, -1.32, k2), 0,  0.12, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', lerp(-0.55, -1.32, k2), 0, -0.12, 1);
      setVrmBoneLerp(loserVrm, 'leftLowerLeg',  lerp( 0.75,  2.08, k2), 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightLowerLeg', lerp( 0.75,  2.08, k2), 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.48, -0.72, -0.88, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.48,  0.72,  0.88, 1);
      setVrmBoneLerp(loserVrm, 'leftLowerArm',  0, -1.38, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightLowerArm', 0,  1.38, 0, 1);
    } else if (m === 'uppercut_moon_launch') {
      // #14 Launched high into backflip moon arc -> heavy bounce -> splayed KO!
      if (t < 0.68) {
        const u = t / 0.68;
        py = Math.sin(u * Math.PI) * (sp.launchH + 0.35);
        pitch = -u * Math.PI * 2.45;
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.45, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.45, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerLeg',  0.75, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerLeg', 0.75, 0, 0, 1);
      } else {
        const b = clamp((t - 0.68) / 0.28, 0, 1);
        py = b < 1 ? Math.sin(b * Math.PI) * 0.18 : 0;
        if (hips) hips.position.y = 0.11;
        pitch = -1.50;
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.78, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.78, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0,  0.32, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0, -0.28, 1);
      }
    } else if (m === 'anvil_pancake_squash') {
      // #15 Giant 100-Ton Hammer drops from sky at t=0.22 -> squashes loser flat on floor!
      yaw = 0;
      if (t < 0.22) {
        setVrmBoneLerp(loserVrm, 'head', -0.55, 0, 0, 1); // Looking straight up in terror at falling hammer!
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.35, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.35, 1);
      } else {
        const sq = clamp((t - 0.22) / 0.12, 0, 1);
        sx = lerp(1.0, 1.38, sq);
        sy = lerp(1.0, 0.16, sq);
        sz = lerp(1.0, 1.38, sq);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.25, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.25, 1);
      }
    } else if (m === 'laser_vaporize_ash') {
      // #16 Engulfed inside vertical plasma pillar -> arches skyward & dissolves upward!
      yaw = 0;
      const lift = clamp(t / 0.85, 0, 1);
      py = lift * 0.35;
      const sh = clamp(1.0 - Math.max(0, t - 0.45) * 1.1, 0.18, 1.0);
      sx = sh; sy = lerp(1.0, 1.25, lift) * sh; sz = sh;
      setVrmBoneLerp(loserVrm, 'spine', -0.45, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'head',  -0.55, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  -0.2, 0, -0.48, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', -0.2, 0,  0.48, 1);
    } else if (m === 'spider_web_cocoon') {
      // #17 Spun rapidly as glowing silk rings bind arms tight to sides -> tips over like a mummy!
      if (t < 0.52) {
        yaw += (t / 0.52) * Math.PI * 6;
      } else {
        const f = clamp((t - 0.52) / 0.36, 0, 1);
        if (hips) hips.position.y = lerp(restH, 0.13, f * f);
        roll = dir * 1.48 * (f * f);
        yaw = 0;
      }
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -1.25, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  1.25, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0, -0.04, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0,  0.04, 1);
    } else if (m === 'throne_kneel_submit') {
      // #18 Forced down onto one knee in defeated royal submission facing the winner!
      const k = clamp(t / 0.38, 0, 1);
      yaw = active.loserIdx === 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
      if (hips) hips.position.y = lerp(restH, restH * 0.50, k);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',  -1.42 * k, 0,  0.08, 1);
      setVrmBoneLerp(loserVrm, 'leftLowerLeg',   1.48 * k, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', -0.32 * k, 0, -0.08, 1);
      setVrmBoneLerp(loserVrm, 'rightLowerLeg',  1.95 * k, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'spine', 0.38 * k, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'head',  0.48 * k, 0, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.35, 0.65, 0.85, 1);
      setVrmBoneLerp(loserVrm, 'rightLowerArm', 0, 1.25, 0, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.25, 0, -1.05, 1);
    } else if (m === 'banish_portal_sink') {
      // #19 Floor void portal opens -> sinks down through floor waving one arm desperately skyward!
      const sink = clamp((t - 0.12) / 0.85, 0, 1);
      yaw = 0;
      py = -sink * 0.92;
      setVrmBoneLerp(loserVrm, 'head', -0.45, Math.sin(t * 14) * 0.2, 0, 1);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0.15, -1.35 + Math.sin(t * 16) * 0.15, 1);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, -0.2, -0.55, 1);
    } else {
      // #20 'ragdoll_cartwheel': Sideways 720° cartwheel across arena -> dramatic splayed bounce!
      yaw = 0;
      if (t < 0.64) {
        const u = t / 0.64;
        py = Math.sin(u * Math.PI) * 0.45;
        roll = -dir * u * Math.PI * 4;
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.22, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.22, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0,  0.42, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0, -0.42, 1);
      } else {
        if (hips) hips.position.y = 0.12;
        pitch = -1.50;
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.68, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.68, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0,  0.34, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0, -0.34, 1);
      }
    }

    loserPivot.position.set(px, py, 0);
    loserPivot.rotation.set(pitch, yaw, roll);
    loserPivot.scale.set(sx, sy, sz);

    // Animate Active 3D Finisher Stage Prop!
    if (propGroup.visible) {
      propGroup.position.set(px, 0, 0);
      if (icePrism.visible) {
        const g = clamp(t * 5.0, 0, 1);
        icePrism.scale.set(g, g, g);
        icePrism.rotation.y = t * 0.5;
      }
      if (chainGroup.visible) {
        chainGroup.rotation.y = Math.sin(t * 2.2) * 0.14;
      }
      if (swordGroup.visible) {
        swordGroup.position.y = lerp(2.0, 0.0, clamp(t * 6.0, 0, 1));
        swordGroup.rotation.y = t * 2.4;
      }
      if (tombGroup.visible) {
        const pop = clamp((t - 0.25) * 4.5, 0, 1);
        tombGroup.scale.setScalar(pop);
      }
      if (hammerGroup.visible) {
        const drop = clamp(t / 0.22, 0, 1);
        hammerGroup.position.y = lerp(2.2, 0.0, drop * drop);
      }
      if (dizzyGroup.visible) {
        dizzyGroup.position.y = t < 0.68 ? 1.48 : 0.35;
        for (let i = 0; i < dizzyStars.length; i++) {
          const a = t * 5.5 + (i / dizzyStars.length) * Math.PI * 2;
          dizzyStars[i].position.set(Math.cos(a) * 0.26, Math.sin(a * 2) * 0.04, Math.sin(a) * 0.26);
          dizzyStars[i].rotation.y = t * 6;
        }
      }
      if (bhGroup.visible) {
        bhRing.rotation.z = t * 5.5;
        const pulse = 1 + Math.sin(t * 9) * 0.12;
        bhCore.scale.setScalar(pulse);
      }
      if (portalGroup.visible) {
        const open = clamp(t * 4.5, 0, 1);
        portalGroup.scale.setScalar(open);
        portalRim.rotation.z = t * 4.0;
      }
      if (beamPillar.visible) {
        const w = clamp(1.15 - Math.max(0, t - 0.6) * 0.8, 0.15, 1.15);
        beamPillar.scale.set(w, 1, w);
        beamPillar.rotation.y = t * 6.0;
      }
      if (craterGroup.visible) {
        const cr = clamp((t - 0.18) * 5.0, 0, 1);
        craterGroup.scale.setScalar(cr);
      }
      if (silkGroup.visible) {
        silkRings.forEach((r, idx) => { r.rotation.z = t * (idx % 2 === 0 ? 6 : -6); });
      }
      if (wispGroup.visible) {
        for (let i = 0; i < wisps.length; i++) {
          const a = t * 2.8 + (i / wisps.length) * Math.PI * 2;
          wisps[i].position.set(Math.cos(a) * 0.34, 0.20 + ((t * 0.55 + i * 0.18) % 1.15), Math.sin(a) * 0.26);
          wisps[i].rotation.y = t * 4;
        }
      }
    }

    applyWinnerFinisherPose(winnerVrm, winnerPivot, sp.winnerPose, t, dir, dt);
  }

  return {
    start,
    stop,
    update,
    KO_MOTION_SPECS,
  };
}
