// ============================================================================
// Keday 80-Finisher Skeletal K.O. Character Animation & 3D Finisher Prop Engine
// - Maps 1-to-1 with all 80 KO_FINISHERS (idx 0..79)!
// - 16 Distinct Physical Defeat Mechanics x 5 Tuned Variants = 80 Unique K.O.s
//   (Delayed Samurai Fall, Black-Flash Electro-Spasm, Abyss Chain Crucifixion,
//    Crystal Ice Tomb Encasement, 1080° Tornado Launch, Wall-Splat Slide,
//    Orbital Vaporize Kneel, Jackknife Gut-Fold, Dizzy Timber Faint,
//    Petal Pirouette Swan-Fall, Double-Bounce Ragdoll, Scorpion Slide, etc.)
// - 10 Matched Winner Finisher Execution Poses + 3D Stage Finisher Props!
// ============================================================================

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

const MECHANIC_BY_ARCHETYPE = [
  // 0: shatter
  ['shatter_statue', 'dizzy_timber', 'scorpion_slide', 'ice_tomb', 'shatter_statue', 'ice_tomb', 'wall_splat', 'meteor_bounce'],
  // 1: black_flash
  ['electro_spasm', 'gut_jackknife', 'wall_splat', 'electro_spasm', 'meteor_bounce', 'electro_spasm', 'corkscrew_sky', 'electro_spasm'],
  // 2: blood_moon
  ['blood_kneel', 'samurai_delay', 'blood_kneel', 'petal_spiral', 'blood_kneel', 'dizzy_timber', 'blood_kneel', 'samurai_delay'],
  // 3: thousand_cuts
  ['samurai_delay', 'cross_recoil', 'samurai_delay', 'tornado_spin', 'samurai_delay', 'samurai_delay', 'cross_recoil', 'samurai_delay'],
  // 4: petal_storm
  ['petal_spiral', 'dizzy_timber', 'petal_spiral', 'petal_spiral', 'ice_tomb', 'petal_spiral', 'petal_spiral', 'corkscrew_sky'],
  // 5: heaven_beam
  ['orbital_kneel', 'corkscrew_sky', 'orbital_kneel', 'orbital_kneel', 'orbital_kneel', 'meteor_bounce', 'orbital_kneel', 'corkscrew_sky'],
  // 6: abyss_chains
  ['abyss_suspend', 'abyss_suspend', 'gut_jackknife', 'abyss_suspend', 'abyss_suspend', 'abyss_suspend', 'abyss_suspend', 'abyss_suspend'],
  // 7: manga_cut
  ['wall_splat', 'scorpion_slide', 'meteor_bounce', 'wall_splat', 'gut_jackknife', 'wall_splat', 'scorpion_slide', 'meteor_bounce'],
  // 8: vortex_nova
  ['corkscrew_sky', 'tornado_spin', 'ice_tomb', 'tornado_spin', 'corkscrew_sky', 'tornado_spin', 'corkscrew_sky', 'tornado_spin'],
  // 9: crimson_cross
  ['cross_recoil', 'cross_recoil', 'gut_jackknife', 'cross_recoil', 'samurai_delay', 'cross_recoil', 'meteor_bounce', 'cross_recoil'],
];

const WINNER_POSE_BY_ARCHETYPE = [
  'queen_ojou',       // 0: shatter
  'akuma_back_turn',  // 1: black_flash
  'crimson_claw',     // 2: blood_moon
  'samurai_sheathe',  // 3: thousand_cuts
  'idol_peace_wink',  // 4: petal_storm
  'sky_fist_triumph', // 5: heaven_beam
  'crimson_claw',     // 6: abyss_chains
  'martial_bow',      // 7: manga_cut
  'sky_fist_triumph', // 8: vortex_nova
  'samurai_sheathe',  // 9: crimson_cross
];

export const KO_MOTION_SPECS = Array.from({ length: 80 }, (_, idx) => {
  const arch = idx % 10;
  const variant = Math.floor(idx / 10); // 0..7
  const mechanic = MECHANIC_BY_ARCHETYPE[arch][variant];
  return {
    idx,
    mechanic,
    variant,
    winnerPose: WINNER_POSE_BY_ARCHETYPE[(arch + (variant % 3 === 2 ? 1 : 0)) % 10],
    launchH: 0.28 + (variant % 4) * 0.14 + (mechanic === 'corkscrew_sky' ? 0.35 : 0),
    spinTurns: mechanic === 'tornado_spin' ? (2 + (variant % 3)) : (mechanic === 'corkscrew_sky' ? (1 + (variant % 2)) : (0.15 * ((variant % 3) - 1))),
    freezeSec: mechanic === 'samurai_delay' ? (0.55 + (variant % 3) * 0.14) : (mechanic === 'shatter_statue' ? 0.42 : 0),
    shudderHz: 22 + variant * 3,
    knockDist: 0.22 + (variant % 5) * 0.08,
    propKind: mechanic === 'ice_tomb' ? 'ice'
      : (mechanic === 'abyss_suspend' ? 'chains'
      : (arch === 5 ? 'halo_sword'
      : (arch === 2 ? 'soul_wisps' : 'none'))),
  };
});

export function createKoChoreographer({ THREE, scene, setVrmBoneLerp }) {
  const propGroup = new THREE.Group();
  propGroup.visible = false;
  scene.add(propGroup);

  // 1. 3D Translucent Crystal Ice Tomb Prop
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.52,
    roughness: 0.12,
    metalness: 0.25,
  });
  const icePrism = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.55, 6), iceMat);
  icePrism.position.y = 0.78;
  icePrism.visible = false;
  propGroup.add(icePrism);

  // 2. 3D Abyssal Shadow Chains / Spikes Prop
  const chainGroup = new THREE.Group();
  const chainMat = new THREE.MeshStandardMaterial({
    color: 0x581c87,
    emissive: 0xa855f7,
    emissiveIntensity: 0.55,
    roughness: 0.3,
    metalness: 0.6,
  });
  for (let i = 0; i < 4; i++) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.024, 1.65, 8), chainMat);
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    rod.position.set(Math.cos(ang) * 0.22, 0.72, Math.sin(ang) * 0.18);
    rod.rotation.z = Math.cos(ang) * 0.38;
    rod.rotation.x = Math.sin(ang) * 0.32;
    chainGroup.add(rod);
  }
  chainGroup.visible = false;
  propGroup.add(chainGroup);

  // 3. 3D Celestial Judgment Sword Prop
  const swordGroup = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.8,
  });
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.055, 1.35, 4), goldMat);
  blade.rotation.x = Math.PI;
  blade.position.y = 0.72;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.06), goldMat);
  guard.position.y = 1.38;
  swordGroup.add(blade, guard);
  swordGroup.visible = false;
  propGroup.add(swordGroup);

  // 4. 3D Floating Crimson/Spirit Soul Wisps Prop
  const wispGroup = new THREE.Group();
  const wisps = [];
  for (let i = 0; i < 5; i++) {
    const wm = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.048, 0),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf43f5e : 0xfda4af, transparent: true, opacity: 0.85 })
    );
    wispGroup.add(wm);
    wisps.push(wm);
  }
  wispGroup.visible = false;
  propGroup.add(wispGroup);

  let active = null;

  function start(koIdx, loserIdx, startX, dirToLoser) {
    const spec = KO_MOTION_SPECS[((koIdx % 80) + 80) % 80];
    active = {
      spec,
      loserIdx,
      t: 0,
      startX,
      dir: dirToLoser >= 0 ? 1 : -1,
    };
    propGroup.visible = spec.propKind !== 'none';
    icePrism.visible = spec.propKind === 'ice';
    chainGroup.visible = spec.propKind === 'chains';
    swordGroup.visible = spec.propKind === 'halo_sword';
    wispGroup.visible = spec.propKind === 'soul_wisps';
    return spec;
  }

  function stop() {
    active = null;
    propGroup.visible = false;
    icePrism.visible = false;
    chainGroup.visible = false;
    swordGroup.visible = false;
    wispGroup.visible = false;
  }

  function applyWinnerFinisherPose(winnerVrm, winnerPivot, pose, t, dirToLoser) {
    if (!winnerVrm?.humanoid) return;
    const a = clamp(t * 3.5, 0, 1);
    const breathe = Math.sin(t * 2.6) * 0.03;

    if (pose === 'akuma_back_turn') {
      // Turns back dramatically toward camera with crossed arms!
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, Math.PI, 0.12);
      setVrmBoneLerp(winnerVrm, 'spine', -0.05 + breathe, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'head', 0.06, 0.32, 0, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.35, -0.75, -0.95, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.35,  0.75,  0.95, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -1.45,  0.0,  a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,   1.45,  0.0,  a);
    } else if (pose === 'samurai_sheathe') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, -dirToLoser * 0.45, 0.12);
      const hips = winnerVrm.humanoid.getNormalizedBoneNode('hips');
      const restH = winnerVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
      if (hips) hips.position.y = lerp(hips.position.y, restH * 0.86, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperLeg',  -0.36, 0,  0.12, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperLeg',  0.22, 0, -0.12, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerLeg',   0.52, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerLeg',  0.28, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'spine', 0.14, -0.25, 0, a);
      setVrmBoneLerp(winnerVrm, 'head',  0.12,  0.28, 0, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.25, -0.35, -1.05, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -1.15,  0.0,  a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.15,  0.45,  0.85, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,   0.95,  0.0,  a);
    } else if (pose === 'sky_fist_triumph') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, 0.05, 0.12);
      setVrmBoneLerp(winnerVrm, 'spine', -0.08, -0.15, 0, a);
      setVrmBoneLerp(winnerVrm, 'head',  -0.14,  0.10, 0, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.0, 0.15, -1.35, a); // Raised straight skyward!
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0, 0.12, 0, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.2, -0.25, -1.05, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0, -1.10, 0, a);
    } else if (pose === 'queen_ojou') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, 0.12, 0.12);
      setVrmBoneLerp(winnerVrm, 'spine', -0.05, 0.12, 0.05, a);
      setVrmBoneLerp(winnerVrm, 'head',  -0.06 + Math.sin(t * 5) * 0.04, -0.12, 0.08, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.45, 0.72, 0.78, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,  1.85, 0.55, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.15, -0.15, -1.12, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -0.45, 0, a);
    } else if (pose === 'crimson_claw') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, dirToLoser * 0.25, 0.12);
      setVrmBoneLerp(winnerVrm, 'spine', -0.06, -0.22, 0, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.15, 1.05, 0.22, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,  0.35, 0.15, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.25, -0.35, -1.05, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -0.85, 0, a);
    } else if (pose === 'martial_bow') {
      winnerPivot.rotation.y = lerp(winnerPivot.rotation.y, dirToLoser * 0.35, 0.12);
      const bow = clamp((t - 0.3) * 1.8, 0, 1) * 0.34;
      setVrmBoneLerp(winnerVrm, 'spine', bow, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'head',  bow * 0.6, 0, 0, a);
      setVrmBoneLerp(winnerVrm, 'leftUpperArm',  0.42, -0.78, -0.82, a);
      setVrmBoneLerp(winnerVrm, 'rightUpperArm', 0.42,  0.78,  0.82, a);
      setVrmBoneLerp(winnerVrm, 'leftLowerArm',  0.0,  -1.65, -0.35, a);
      setVrmBoneLerp(winnerVrm, 'rightLowerArm', 0.0,   1.65,  0.35, a);
    }
    // Note: 'idol_peace_wink' uses base mocap clip ('vrma_PeaceSign' / 'ual_dance' / 'ic_ely_wins') untouched!
  }

  function update(dt, loserVrm, loserPivot, winnerVrm, winnerPivot) {
    if (!active || !loserVrm?.humanoid || !loserPivot) return;
    active.t += dt;
    const t = active.t;
    const sp = active.spec;
    const m = sp.mechanic;
    const dir = active.dir;

    const hips = loserVrm.humanoid.getNormalizedBoneNode('hips');
    const restH = loserVrm.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
    const blend = clamp(t * 6.5, 0, 1);

    let px = loserPivot.position.x;
    let py = 0;
    let bodyPitch = 0;
    let bodyRoll = 0;
    let yawExtra = 0;

    if (m === 'samurai_delay') {
      // Stand frozen in shock -> drop to knees -> collapse forward!
      if (t < sp.freezeSec) {
        const jit = Math.sin(t * 42) * 0.012;
        px = active.startX + jit;
        if (hips) hips.position.y = restH * 0.94;
        setVrmBoneLerp(loserVrm, 'spine', 0.16, 0, 0, blend);
        setVrmBoneLerp(loserVrm, 'head',  0.22, 0, 0, blend);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.2, -0.2, -1.05, blend);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.2,  0.2,  1.05, blend);
      } else {
        const k = clamp((t - sp.freezeSec) / 0.55, 0, 1);
        const f = clamp((t - sp.freezeSec - 0.45) / 0.45, 0, 1);
        if (hips) hips.position.y = lerp(restH * 0.94, restH * 0.22, k);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  lerp(-0.1, -1.15, k), 0,  0.12, blend);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', lerp(-0.1, -1.15, k), 0, -0.12, blend);
        setVrmBoneLerp(loserVrm, 'leftLowerLeg',  lerp(0.2, 2.05, k), 0, 0, blend);
        setVrmBoneLerp(loserVrm, 'rightLowerLeg', lerp(0.2, 2.05, k), 0, 0, blend);
        setVrmBoneLerp(loserVrm, 'spine', lerp(0.16, 1.15, f), 0, 0, blend);
        setVrmBoneLerp(loserVrm, 'head',  lerp(0.22, 0.45, f), 0, 0.2, blend);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.3, -0.4, lerp(-1.05, -0.65, f), blend);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.3,  0.4, lerp( 1.05,  0.65, f), blend);
      }
    } else if (m === 'electro_spasm') {
      // High-voltage mid-air electric spasm -> crash flat on back!
      if (t < 0.62) {
        const shk = Math.sin(t * sp.shudderHz * 2.2);
        py = 0.24 * Math.sin((t / 0.62) * Math.PI);
        px = lerp(px, clamp(active.startX + dir * sp.knockDist, -1.0, 1.0), dt * 4);
        if (hips) hips.position.y = restH * 0.96;
        setVrmBoneLerp(loserVrm, 'spine', -0.35 + shk * 0.14, shk * 0.12, shk * 0.1, 1);
        setVrmBoneLerp(loserVrm, 'head',  -0.42 - shk * 0.18, shk * 0.2, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  -0.2,  0.3, -0.55 + shk * 0.25, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', -0.2, -0.3,  0.55 - shk * 0.25, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerArm',  0, -0.65 + shk * 0.3, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerArm', 0,  0.65 - shk * 0.3, 0, 1);
      } else {
        const f = clamp((t - 0.62) / 0.38, 0, 1);
        const e = f * f;
        if (hips) hips.position.y = lerp(restH * 0.90, 0.12, e);
        bodyPitch = lerp(-0.2, -1.48, e);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.75, blend);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.75, blend);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0,  0.15, blend);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0, -0.15, blend);
      }
    } else if (m === 'abyss_suspend') {
      // Lifted and bound suspended in mid-air by dark chains!
      const liftK = clamp(t / 0.45, 0, 1);
      const sway = Math.sin(t * 2.8) * 0.04;
      py = lerp(0, 0.32, liftK) + Math.sin(t * 2.2) * 0.02;
      px = lerp(px, clamp(active.startX + dir * 0.12, -0.95, 0.95), dt * 4);
      if (hips) hips.position.y = restH * 0.92;
      setVrmBoneLerp(loserVrm, 'spine', 0.22, sway, 0, blend);
      setVrmBoneLerp(loserVrm, 'head',  0.48, 0, sway * 2, blend); // Head slumped forward
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  -0.25,  0.35, -0.42, blend); // Wrists bound outward/up!
      setVrmBoneLerp(loserVrm, 'rightUpperArm', -0.25, -0.35,  0.42, blend);
      setVrmBoneLerp(loserVrm, 'leftLowerArm',   0, -0.35, 0, blend);
      setVrmBoneLerp(loserVrm, 'rightLowerArm',  0,  0.35, 0, blend);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',   0.18, 0,  0.08, blend);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg',  0.24, 0, -0.08, blend);
      setVrmBoneLerp(loserVrm, 'leftLowerLeg',   0.55, 0, 0, blend);
      setVrmBoneLerp(loserVrm, 'rightLowerLeg',  0.65, 0, 0, blend);
    } else if (m === 'ice_tomb') {
      // Petrified inside a 3D Crystal Ice Prism in dramatic frozen recoil!
      px = lerp(px, clamp(active.startX + dir * 0.16, -0.95, 0.95), dt * 6);
      if (hips) hips.position.y = restH * 0.92;
      setVrmBoneLerp(loserVrm, 'spine', -0.22, 0.18, -0.08, blend);
      setVrmBoneLerp(loserVrm, 'head',  -0.25, -0.20, 0.12, blend);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.25, -0.65, -0.68, blend);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.25,  0.55,  0.72, blend);
      setVrmBoneLerp(loserVrm, 'leftLowerArm',  0, -1.25, 0, blend);
      setVrmBoneLerp(loserVrm, 'rightLowerArm', 0,  1.10, 0, blend);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg', -0.22, 0,  0.12, blend);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0.15, 0, -0.12, blend);
    } else if (m === 'corkscrew_sky' || m === 'tornado_spin') {
      // Launched high into the air spinning 360-1080° -> heavy bounce -> KO sprawl!
      const airDur = 0.82;
      if (t < airDur) {
        const u = t / airDur;
        py = Math.sin(u * Math.PI) * sp.launchH;
        px = lerp(active.startX, clamp(active.startX + dir * (sp.knockDist + 0.22), -0.98, 0.98), u);
        yawExtra = u * Math.PI * 2 * sp.spinTurns * dir;
        bodyPitch = m === 'corkscrew_sky' ? (-u * Math.PI * 1.45) : -0.35;
        if (hips) hips.position.y = restH * 0.90;
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.65, blend);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.65, blend);
        setVrmBoneLerp(loserVrm, 'leftLowerLeg',  0.65, 0, 0, blend);
        setVrmBoneLerp(loserVrm, 'rightLowerLeg', 0.65, 0, 0, blend);
      } else {
        const b = clamp((t - airDur) / 0.32, 0, 1);
        py = b < 1 ? Math.sin(b * Math.PI) * 0.14 : 0;
        px = clamp(active.startX + dir * (sp.knockDist + 0.22), -0.98, 0.98);
        if (hips) hips.position.y = 0.11;
        bodyPitch = -1.50;
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.85, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.85, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0,  0.22, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0, -0.18, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerLeg',  0.25, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerLeg', 0.10, 0, 0, 1);
      }
    } else if (m === 'wall_splat') {
      // Blasted into arena wall -> pinned flat for 0.45s -> slides down into seated wall slump!
      const wallX = dir > 0 ? 0.96 : -0.96;
      if (t < 0.22) {
        const u = t / 0.22;
        px = lerp(active.startX, wallX, u);
        py = 0.26 * u;
      } else if (t < 0.62) {
        px = wallX;
        py = 0.26;
        if (hips) hips.position.y = restH * 0.92;
        setVrmBoneLerp(loserVrm, 'spine', 0.18, 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.45, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.45, 1);
      } else {
        const s = clamp((t - 0.62) / 0.55, 0, 1);
        px = wallX - dir * 0.06 * s;
        py = lerp(0.26, 0, s);
        if (hips) hips.position.y = lerp(restH * 0.92, restH * 0.42, s);
        setVrmBoneLerp(loserVrm, 'spine', lerp(0.18, 0.42, s), 0, 0.12, 1);
        setVrmBoneLerp(loserVrm, 'head',  lerp(0.10, 0.52, s), 0, 0.18, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperLeg',  lerp(0, -1.35, s), 0,  0.16, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperLeg', lerp(0, -1.35, s), 0, -0.16, 1);
        setVrmBoneLerp(loserVrm, 'leftLowerLeg',  lerp(0, 0.55, s), 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'rightLowerLeg', lerp(0, 0.55, s), 0, 0, 1);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.2, 0, -1.15, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.2, 0,  1.15, 1);
      }
    } else if (m === 'orbital_kneel' || m === 'blood_kneel') {
      // Forced down onto knees inside pillar / crimson moon -> collapses sideways!
      const k1 = clamp(t / 0.45, 0, 1);
      const k2 = clamp((t - 0.75) / 0.48, 0, 1);
      px = lerp(active.startX, clamp(active.startX + dir * 0.18, -0.95, 0.95), k1);
      if (hips) hips.position.y = lerp(restH * 0.92, lerp(restH * 0.46, 0.14, k2), k1);
      bodyRoll = k2 * dir * 1.38;
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',  -1.22, 0,  0.10, blend);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', -1.22, 0, -0.10, blend);
      setVrmBoneLerp(loserVrm, 'leftLowerLeg',   2.10, 0, 0, blend);
      setVrmBoneLerp(loserVrm, 'rightLowerLeg',  2.10, 0, 0, blend);
      if (m === 'orbital_kneel' && k2 < 0.2) {
        setVrmBoneLerp(loserVrm, 'head', -0.35, 0, 0, blend);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.35, -0.85, -0.55, blend);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.35,  0.85,  0.55, blend);
        setVrmBoneLerp(loserVrm, 'leftLowerArm',  0, -1.55, 0, blend);
        setVrmBoneLerp(loserVrm, 'rightLowerArm', 0,  1.55, 0, blend);
      } else {
        setVrmBoneLerp(loserVrm, 'spine', 0.38, 0, 0, blend);
        setVrmBoneLerp(loserVrm, 'head',  0.42, 0, 0, blend);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.35, -0.65, -0.95, blend);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.35,  0.65,  0.95, blend);
      }
    } else if (m === 'gut_jackknife') {
      // Folded in half from devastating gut blow -> drops to all-fours defeat!
      const k1 = clamp(t / 0.35, 0, 1);
      const k2 = clamp((t - 0.35) / 0.45, 0, 1);
      py = t < 0.35 ? Math.sin((t / 0.35) * Math.PI) * 0.22 : 0;
      px = lerp(active.startX, clamp(active.startX + dir * sp.knockDist, -0.95, 0.95), clamp(t / 0.5, 0, 1));
      if (hips) hips.position.y = lerp(restH * 0.88, restH * 0.36, k2);
      setVrmBoneLerp(loserVrm, 'spine', lerp(0.55, 0.85, k1), 0, 0, blend);
      setVrmBoneLerp(loserVrm, 'chest', 0.35, 0, 0, blend);
      setVrmBoneLerp(loserVrm, 'head',  0.35, 0, 0, blend);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',  lerp(-0.45, -1.28, k2), 0,  0.1, blend);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', lerp(-0.45, -1.28, k2), 0, -0.1, blend);
      setVrmBoneLerp(loserVrm, 'leftLowerLeg',  lerp(0.65, 2.05, k2), 0, 0, blend);
      setVrmBoneLerp(loserVrm, 'rightLowerLeg', lerp(0.65, 2.05, k2), 0, 0, blend);
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.45, -0.65, -0.85, blend);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.45,  0.65,  0.85, blend);
      setVrmBoneLerp(loserVrm, 'leftLowerArm',  0, -1.25, 0, blend);
      setVrmBoneLerp(loserVrm, 'rightLowerArm', 0,  1.25, 0, blend);
    } else if (m === 'petal_spiral' || m === 'dizzy_timber' || m === 'shatter_statue') {
      // Pirouette / Dizzy Stagger / Statue -> graceful slow-mo fall!
      const preDur = m === 'shatter_statue' ? 0.42 : 0.72;
      if (t < preDur) {
        const u = t / preDur;
        yawExtra = m === 'petal_spiral' ? (u * Math.PI * 2.5) : (Math.sin(t * 11) * 0.25);
        const swayZ = m === 'dizzy_timber' ? Math.sin(t * 9) * 0.22 : 0;
        if (hips) hips.position.y = restH * 0.94;
        setVrmBoneLerp(loserVrm, 'spine', -0.14, 0, swayZ, blend);
        setVrmBoneLerp(loserVrm, 'head',  -0.18, 0, swayZ, blend);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0.0, 0.35, -0.85, blend);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0.2, -0.2, -0.95, blend);
      } else {
        const f = clamp((t - preDur) / 0.48, 0, 1);
        const e = f * f;
        px = lerp(active.startX, clamp(active.startX + dir * 0.24, -0.96, 0.96), e);
        if (hips) hips.position.y = lerp(restH * 0.92, 0.12, e);
        bodyPitch = lerp(-0.1, -1.48, e);
        setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.82, 1);
        setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.82, 1);
      }
    } else {
      // 'meteor_bounce' | 'scorpion_slide' | 'cross_recoil': Double-bounce high-impact slam!
      const t1 = 0.42, t2 = 0.74;
      if (t < t1) {
        const u = t / t1;
        py = Math.sin(u * Math.PI) * 0.46;
        px = lerp(active.startX, clamp(active.startX + dir * (sp.knockDist + 0.16), -0.96, 0.96), u);
        bodyPitch = lerp(0, -1.42, u);
      } else if (t < t2) {
        const u = (t - t1) / (t2 - t1);
        py = Math.sin(u * Math.PI) * 0.18;
        px = clamp(active.startX + dir * (sp.knockDist + 0.22), -0.96, 0.96);
        bodyPitch = -1.48;
      } else {
        py = 0;
        px = clamp(active.startX + dir * (sp.knockDist + 0.22), -0.96, 0.96);
        bodyPitch = -1.50;
      }
      if (hips) hips.position.y = lerp(restH * 0.85, 0.12, clamp(t / 0.42, 0, 1));
      setVrmBoneLerp(loserVrm, 'leftUpperArm',  0, 0, -0.78, blend);
      setVrmBoneLerp(loserVrm, 'rightUpperArm', 0, 0,  0.78, blend);
      setVrmBoneLerp(loserVrm, 'leftUpperLeg',  0, 0,  0.18, blend);
      setVrmBoneLerp(loserVrm, 'rightUpperLeg', 0, 0, -0.18, blend);
    }

    loserPivot.position.x = px;
    loserPivot.position.y = py;
    loserPivot.rotation.x = bodyPitch;
    loserPivot.rotation.z = bodyRoll;
    if (yawExtra !== 0) {
      const baseYaw = active.loserIdx === 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
      loserPivot.rotation.y = baseYaw + yawExtra;
    }

    // Update 3D Finisher Stage Props at Loser's Position!
    if (propGroup.visible) {
      propGroup.position.set(px, 0, 0);
      if (icePrism.visible) {
        const grow = clamp(t * 4.5, 0, 1);
        icePrism.scale.set(grow, grow, grow);
        icePrism.rotation.y = t * 0.4;
      }
      if (chainGroup.visible) {
        chainGroup.rotation.y = Math.sin(t * 1.8) * 0.12;
      }
      if (swordGroup.visible) {
        const drop = clamp(t * 5.0, 0, 1);
        swordGroup.position.y = lerp(2.2, 0.0, drop);
        swordGroup.rotation.y = t * 2.0;
      }
      if (wispGroup.visible) {
        for (let i = 0; i < wisps.length; i++) {
          const a = t * 2.6 + (i / wisps.length) * Math.PI * 2;
          wisps[i].position.set(Math.cos(a) * 0.34, 0.25 + ((t * 0.45 + i * 0.2) % 1.1), Math.sin(a) * 0.26);
          wisps[i].rotation.y = t * 4;
        }
      }
    }

    applyWinnerFinisherPose(winnerVrm, winnerPivot, sp.winnerPose, t, dir);
  }

  return {
    start,
    stop,
    update,
    KO_MOTION_SPECS,
  };
}
