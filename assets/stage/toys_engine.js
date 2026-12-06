// ============================================================================
// SoraMate Interactive 3D Desktop Toys Engine
// 1 = Yarn Ball (bouncing yarn sphere + click-to-toss impulse + batting arm IK)
// 2 = Laser Pointer Dot (live mouse-guided glowing dot + figure-8 fallback)
// 3 = Wind-Up Plush Mouse (scurrying 3D mouse + playful chase & poke)
// 4 = Shimmering Ceramic Water Bowl (kneeling gentle drinking & sparkles)
// ============================================================================

import { solveArmIK } from './ik_utils.js?v=38';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

export function createToysEngine({ THREE, scene, rootPivot, setVrmBoneLerp, spawnBurstParticles }) {
  const toyRoot = new THREE.Group();
  toyRoot.visible = false;
  scene.add(toyRoot);

  // ── 1. 3D Sculpted Yarn Ball ──────────────────────────────────
  const yarnGroup = new THREE.Group();
  const yarnMat = new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xbe185d, emissiveIntensity: 0.22, roughness: 0.72 });
  const yarnRibbonMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, emissive: 0xf472b6, emissiveIntensity: 0.2, roughness: 0.65 });
  const yarnCore = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 14), yarnMat);
  yarnGroup.add(yarnCore);
  for (let i = 0; i < 4; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.015, 8, 22), i % 2 === 0 ? yarnRibbonMat : yarnMat);
    band.rotation.set(i * 0.78, i * 0.62, i * 0.45);
    yarnGroup.add(band);
  }
  const yarnTail = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.011, 6, 16, Math.PI * 1.15), yarnRibbonMat);
  yarnTail.position.set(0.11, -0.05, 0.03);
  yarnTail.rotation.x = Math.PI / 2;
  yarnGroup.add(yarnTail);
  yarnGroup.visible = false;
  toyRoot.add(yarnGroup);

  // ── 2. 3D Glowing Laser Dot ───────────────────────────────────
  const laserGroup = new THREE.Group();
  const laserCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.028, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2a44 })
  );
  const laserHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.032, 0.082, 20),
    new THREE.MeshBasicMaterial({ color: 0xff4d6d, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  laserHalo.rotation.x = -Math.PI / 2;
  laserHalo.position.y = 0.008;
  const laserLight = new THREE.PointLight(0xff2a44, 0.9, 1.2);
  laserLight.position.y = 0.08;
  laserGroup.add(laserCore, laserHalo, laserLight);
  laserGroup.visible = false;
  toyRoot.add(laserGroup);

  // ── 3. 3D Wind-Up Plush Mouse ─────────────────────────────────
  const mouseGroup = new THREE.Group();
  const mouseBodyMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, emissive: 0x93c5fd, emissiveIntensity: 0.16, roughness: 0.7 });
  const mousePinkMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, emissive: 0xf472b6, emissiveIntensity: 0.22, roughness: 0.5 });
  const mouseBody = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 12), mouseBodyMat);
  mouseBody.scale.set(0.82, 0.72, 1.32);
  mouseBody.position.y = 0.062;
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mousePinkMat);
  earL.scale.set(1, 1, 0.45); earL.position.set(-0.045, 0.115, 0.055);
  const earR = earL.clone(); earR.position.x = 0.045;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), mousePinkMat);
  nose.position.set(0, 0.066, 0.112);
  const windKey = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.006, 6, 12), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.25 }));
  windKey.position.set(0, 0.135, -0.02);
  const mTail = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 14, Math.PI * 1.1), mousePinkMat);
  mTail.position.set(0, 0.06, -0.11);
  mTail.rotation.y = Math.PI / 2;
  mouseGroup.add(mouseBody, earL, earR, nose, windKey, mTail);
  mouseGroup.visible = false;
  toyRoot.add(mouseGroup);

  // ── 4. 3D Shimmering Ceramic Water Bowl ───────────────────────
  const waterGroup = new THREE.Group();
  const bowlOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.125, 0.082, 22),
    new THREE.MeshStandardMaterial({ color: 0xfce7f3, emissive: 0xfbcfe8, emissiveIntensity: 0.18, roughness: 0.35 })
  );
  bowlOuter.position.y = 0.042;
  const waterSurface = new THREE.Mesh(
    new THREE.CircleGeometry(0.142, 22),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.35, roughness: 0.12, metalness: 0.25 })
  );
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.y = 0.075;
  const rippleRing = new THREE.Mesh(
    new THREE.RingGeometry(0.02, 0.045, 18),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.7, side: THREE.DoubleSide })
  );
  rippleRing.rotation.x = -Math.PI / 2;
  rippleRing.position.y = 0.079;
  waterGroup.add(bowlOuter, waterSurface, rippleRing);
  waterGroup.position.set(0, 0, 0.36);
  waterGroup.visible = false;
  toyRoot.add(waterGroup);

  // Dynamic yarn ball bounce & interactive mouse laser tracking state
  let activeToy = 0;
  let toyElapsed = 0;
  let yarnPos = new THREE.Vector3(0.32, 0.11, 0.34);
  let yarnVel = new THREE.Vector3(-0.65, 1.4, 0.12);
  let sparkTimer = 0;
  let lastMouseX = -999;
  let lastMouseY = -999;
  let mouseAimTimer = 0;
  let smoothLaserX = 0;
  let smoothLaserZ = 0.36;

  function kickYarn(normX = 0) {
    if (activeToy !== 1) return false;
    const dirX = clamp(normX * 1.45, -1.2, 1.2) || (Math.random() > 0.5 ? 0.85 : -0.85);
    yarnVel.set(dirX, 2.35 + Math.random() * 0.55, (Math.random() - 0.5) * 0.25);
    if (spawnBurstParticles) spawnBurstParticles('sparkle', 4);
    return true;
  }

  function update(dt, t, { toyType = 0, isFighting = false, isDragging = false, isFalling = false, nekoState = 'idle', currentVrm = null, cursorX = -1, cursorY = -1, winW = 400, winH = 400 }) {
    const busy = isFighting || isDragging || isFalling || nekoState === 'eating' || nekoState === 'sleep' || nekoState === 'affection';
    const want = (!busy && toyType >= 1 && toyType <= 4) ? toyType : 0;

    if (want !== activeToy) {
      activeToy = want;
      toyElapsed = 0;
      sparkTimer = 0.2;
      if (want === 1) {
        yarnPos.set(0.35, 0.32, 0.34);
        yarnVel.set(-0.55, 1.35, 0.05);
      }
    }

    toyRoot.visible = want > 0;
    yarnGroup.visible = want === 1;
    laserGroup.visible = want === 2;
    mouseGroup.visible = want === 3;
    waterGroup.visible = want === 4;
    if (want === 0) return false;

    toyElapsed += dt;
    sparkTimer -= dt;

    const restH = currentVrm?.humanoid?.normalizedRestPose?.hips?.position?.[1] || 0.85;
    const hips = currentVrm?.humanoid?.getNormalizedBoneNode('hips');
    const alpha = Math.min(1, dt * 8.5);

    if (want === 1) {
      // Yarn ball physics bounce across floor
      yarnVel.y -= 5.8 * dt;
      yarnPos.addScaledVector(yarnVel, dt);
      if (yarnPos.y < 0.11) {
        yarnPos.y = 0.11;
        yarnVel.y = Math.abs(yarnVel.y) * 0.72;
        if (yarnVel.y < 0.55) yarnVel.y = 1.45 + Math.random() * 0.55;
      }
      if (yarnPos.x < -0.46) { yarnPos.x = -0.46; yarnVel.x = Math.abs(yarnVel.x) + 0.35; }
      if (yarnPos.x >  0.46) { yarnPos.x =  0.46; yarnVel.x = -Math.abs(yarnVel.x) - 0.35; }
      yarnPos.z = 0.34 + Math.sin(t * 2.2) * 0.08;
      yarnGroup.position.copy(yarnPos);
      yarnGroup.rotation.z -= yarnVel.x * dt * 5.0;
      yarnGroup.rotation.x += dt * 2.4;

      if (currentVrm?.humanoid) {
        const trackYaw = clamp(yarnPos.x * 0.9, -0.45, 0.45);
        const hop = Math.max(0, Math.sin(t * 6.5)) * 0.06;
        if (hips) hips.position.set(trackYaw * 0.18, restH - 0.06 + hop, 0.05);
        setVrmBoneLerp(currentVrm, 'spine', 0.24, trackYaw * 0.5, 0, alpha);
        setVrmBoneLerp(currentVrm, 'head', 0.36, trackYaw * 0.9, Math.sin(t * 4) * 0.08, alpha);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg', -0.22, 0, 0.06, alpha);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.22, 0, -0.06, alpha);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg', 0.36, 0, 0, alpha);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg', 0.36, 0, 0, alpha);
        // Playful swatting hands toward yarn ball!
        const swat = Math.sin(t * 9.5) * 0.12;
        solveArmIK(currentVrm, true,  clamp(yarnPos.x - 0.08, -0.35, 0.2), -0.32 + swat, 0.30, -0.4, -0.8, -0.2, alpha);
        solveArmIK(currentVrm, false, clamp(yarnPos.x + 0.08, -0.2, 0.35), -0.32 - swat, 0.30,  0.4, -0.8, -0.2, alpha);
        if (currentVrm.expressionManager) currentVrm.expressionManager.setValue('happy', 0.72);
      }
      if (sparkTimer <= 0 && spawnBurstParticles) {
        sparkTimer = 1.9;
        spawnBurstParticles('sparkle', 2);
      }
    } else if (want === 2) {
      // Live Mouse-Guided Laser Pointer (falls back to playful figure-8 when mouse rests!)
      const hasMouse = (cursorX >= -140 && cursorX <= winW + 140 && cursorY >= -140 && cursorY <= winH + 140);
      if (hasMouse && (Math.abs(cursorX - lastMouseX) > 2 || Math.abs(cursorY - lastMouseY) > 2)) {
        lastMouseX = cursorX;
        lastMouseY = cursorY;
        mouseAimTimer = 2.6;
      } else {
        mouseAimTimer = Math.max(0, mouseAimTimer - dt);
      }

      let targetLx, targetLz;
      if (mouseAimTimer > 0 && hasMouse) {
        const nx = clamp((cursorX / Math.max(1, winW)) * 2 - 1, -1.1, 1.1);
        const ny = clamp((cursorY / Math.max(1, winH)) * 2 - 1, -1.0, 1.0);
        targetLx = clamp(nx * 0.58, -0.58, 0.58);
        targetLz = clamp(0.36 + ny * 0.18, 0.18, 0.58);
      } else {
        targetLx = Math.sin(t * 2.8) * 0.44 + Math.cos(t * 6.2) * 0.10;
        targetLz = 0.36 + Math.sin(t * 5.6) * 0.14;
      }
      const aimA = 1 - Math.exp(-14.0 * dt);
      smoothLaserX = lerp(smoothLaserX, targetLx, aimA);
      smoothLaserZ = lerp(smoothLaserZ, targetLz, aimA);
      const lx = smoothLaserX;
      const lz = smoothLaserZ;
      laserGroup.position.set(lx, 0.025, lz);
      const pulse = 1.0 + Math.sin(t * 18) * 0.22;
      laserHalo.scale.setScalar(pulse);

      if (currentVrm?.humanoid) {
        const pounce = Math.max(0, Math.sin(t * 4.2));
        const yaw = clamp(lx * 1.15, -0.55, 0.55);
        if (hips) hips.position.set(lx * 0.26, restH * (0.82 - pounce * 0.08), 0.08);
        setVrmBoneLerp(currentVrm, 'spine', 0.38 + pounce * 0.12, yaw * 0.65, 0, alpha);
        setVrmBoneLerp(currentVrm, 'head', 0.48, yaw * 0.9, 0, alpha);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg', -0.45, 0, 0.08, alpha);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.45, 0, -0.08, alpha);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg', 0.78, 0, 0, alpha);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg', 0.78, 0, 0, alpha);
        solveArmIK(currentVrm, true,  lx * 0.5 - 0.10, -0.28 - pounce * 0.14, 0.34, -0.5, -0.6, -0.3, alpha);
        solveArmIK(currentVrm, false, lx * 0.5 + 0.10, -0.28 - pounce * 0.14, 0.34,  0.5, -0.6, -0.3, alpha);
        if (currentVrm.expressionManager) currentVrm.expressionManager.setValue('surprised', 0.55);
      }
      if (sparkTimer <= 0 && spawnBurstParticles) {
        sparkTimer = 2.1;
        spawnBurstParticles('laser', 1);
      }
    } else if (want === 3) {
      // Wind-up plush mouse scurrying in an orbit
      const ang = t * 2.3;
      const mx = Math.cos(ang) * 0.42;
      const mz = 0.24 + Math.sin(ang) * 0.22;
      mouseGroup.position.set(mx, Math.abs(Math.sin(t * 14)) * 0.025, mz);
      mouseGroup.rotation.y = Math.atan2(-Math.sin(ang) * 0.42, Math.cos(ang) * 0.22);
      windKey.rotation.y = t * 10.0;

      if (currentVrm?.humanoid) {
        const yaw = clamp(mx * 1.1, -0.55, 0.55);
        if (hips) hips.position.set(mx * 0.22, restH - 0.08 + Math.abs(Math.sin(t * 7)) * 0.04, 0.04);
        setVrmBoneLerp(currentVrm, 'spine', 0.26, yaw * 0.7, Math.sin(t * 5) * 0.08, alpha);
        setVrmBoneLerp(currentVrm, 'head', 0.38, yaw, 0, alpha);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg', -0.28, 0, 0.07, alpha);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', -0.28, 0, -0.07, alpha);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg', 0.50, 0, 0, alpha);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg', 0.50, 0, 0, alpha);
        solveArmIK(currentVrm, false, clamp(mx, -0.3, 0.3), -0.30, 0.32, 0.4, -0.7, -0.2, alpha);
        solveArmIK(currentVrm, true, -0.18, -0.22, 0.16, -0.4, -0.7, -0.2, alpha);
        if (currentVrm.expressionManager) currentVrm.expressionManager.setValue('happy', 0.68);
      }
      if (sparkTimer <= 0 && spawnBurstParticles) {
        sparkTimer = 2.0;
        spawnBurstParticles('paw', 2);
      }
    } else if (want === 4) {
      // Ceramic water bowl with animated ripple + kneeling gentle sip
      const rip = (t * 1.4) % 1.0;
      rippleRing.scale.setScalar(0.5 + rip * 2.2);
      rippleRing.material.opacity = (1.0 - rip) * 0.75;

      if (currentVrm?.humanoid) {
        const sip = Math.sin(t * 4.5);
        if (hips) hips.position.set(0, restH * 0.56, -0.04);
        setVrmBoneLerp(currentVrm, 'leftUpperLeg', -1.25, 0, 0.10, alpha);
        setVrmBoneLerp(currentVrm, 'rightUpperLeg', -1.25, 0, -0.10, alpha);
        setVrmBoneLerp(currentVrm, 'leftLowerLeg', 2.05, 0, 0, alpha);
        setVrmBoneLerp(currentVrm, 'rightLowerLeg', 2.05, 0, 0, alpha);
        setVrmBoneLerp(currentVrm, 'spine', 0.42 + sip * 0.07, 0, 0, alpha);
        setVrmBoneLerp(currentVrm, 'head', 0.46 + sip * 0.10, 0, 0, alpha);
        solveArmIK(currentVrm, true,  -0.14, -0.38, 0.24, -0.5, -0.8, -0.2, alpha);
        solveArmIK(currentVrm, false,  0.14, -0.38, 0.24,  0.5, -0.8, -0.2, alpha);
        if (currentVrm.expressionManager) {
          currentVrm.expressionManager.setValue('happy', 0.6);
          currentVrm.expressionManager.setValue('oh', Math.max(0, sip) * 0.35);
        }
      }
      if (sparkTimer <= 0 && spawnBurstParticles) {
        sparkTimer = 1.6;
        spawnBurstParticles('heart', 2);
      }
    }

    return true;
  }

  return { update, kickYarn };
}
