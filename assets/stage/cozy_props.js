// ============================================================================
// SoraMate Cozy 3D Contextual Props Engine
// - STATE_CODING ('coding'): 3D Mini RGB Desk + Glowing Anime Laptop + Typing IK!
// - STATE_SLEEPING / TIRED ('sleep' / 'tired'): 3D Fluffy Pastel Cushion Bed!
// - STATE_DANCING ('dancing'): 3D Glowing Neon Cat-Ear Headphones on Head!
// ============================================================================

export function createCozyProps({ THREE, scene, rootPivot, setVrmBoneLerp }) {
  const group = new THREE.Group();
  scene.add(group);

  // 1. 3D Coding Desk + RGB Glowing Mini Laptop
  const codingGroup = new THREE.Group();
  const deskMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.4, metalness: 0.2 });
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.028, 0.28), deskMat);
  deskTop.position.set(0, 0.52, 0.30);
  const legGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.52, 8);
  for (const lx of [-0.24, 0.24]) {
    const leg = new THREE.Mesh(legGeo, deskMat);
    leg.position.set(lx, 0.26, 0.30);
    codingGroup.add(leg);
  }
  const rgbStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.57, 0.010, 0.29),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  rgbStrip.position.set(0, 0.52, 0.30);

  const lapBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.014, 0.19),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.65 })
  );
  lapBase.position.set(0, 0.542, 0.29);

  const lapScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.18, 0.010),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.65 })
  );
  lapScreen.position.set(0, 0.625, 0.375);
  lapScreen.rotation.x = 0.22;

  const screenGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.15),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
  );
  screenGlow.position.set(0, 0.625, 0.368);
  screenGlow.rotation.x = 0.22;

  const mugBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.028, 0.068, 14),
    new THREE.MeshStandardMaterial({ color: 0xf9a8d4, emissive: 0xf472b6, emissiveIntensity: 0.18, roughness: 0.35 })
  );
  mugBody.position.set(0.20, 0.568, 0.28);
  const lampStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.012, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.25 })
  );
  lampStem.position.set(-0.21, 0.61, 0.26);
  const lampHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.055, 14),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.75 })
  );
  lampHead.position.set(-0.19, 0.71, 0.28);
  lampHead.rotation.z = -0.35;

  codingGroup.add(deskTop, rgbStrip, lapBase, lapScreen, screenGlow, mugBody, lampStem, lampHead);
  codingGroup.visible = false;
  group.add(codingGroup);

  // 2. 3D Cozy Pastel Plush Cushion Bed (for 'sleep' / 'tired')
  const bedGroup = new THREE.Group();
  const cushionOuter = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.095, 12, 24),
    new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xf472b6, emissiveIntensity: 0.15, roughness: 0.75 })
  );
  cushionOuter.rotation.x = Math.PI / 2;
  cushionOuter.scale.set(1.15, 0.88, 0.75);
  cushionOuter.position.set(0, 0.065, -0.02);

  const cushionInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.36, 0.075, 22),
    new THREE.MeshStandardMaterial({ color: 0xfce7f3, emissive: 0xfce7f3, emissiveIntensity: 0.15, roughness: 0.85 })
  );
  cushionInner.scale.set(1.12, 1, 0.85);
  cushionInner.position.set(0, 0.04, -0.02);
  bedGroup.add(cushionOuter, cushionInner);
  bedGroup.visible = false;
  group.add(bedGroup);

  // 3. 3D Neon DJ / Music Headphones (attached in world space to head!)
  const hpGroup = new THREE.Group();
  const band = new THREE.Mesh(
    new THREE.TorusGeometry(0.118, 0.012, 8, 20, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.5 })
  );
  band.position.y = 0.045;
  hpGroup.add(band);
  const earGlowMats = [];
  for (const sgn of [-1, 1]) {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, 0.028, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.5 })
    );
    cup.rotation.z = Math.PI / 2;
    cup.position.set(sgn * 0.118, 0.025, 0);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    earGlowMats.push(ringMat);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.005, 8, 16), ringMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(sgn * 0.133, 0.025, 0);
    hpGroup.add(cup, ring);
  }
  hpGroup.visible = false;
  scene.add(hpGroup);

  const headWorldPos = new THREE.Vector3();
  const headWorldQuat = new THREE.Quaternion();

  function update(dt, t, nekoState, isFighting, isDragging, isFalling, currentVrm, pomodoroMode = 0) {
    if (isFighting || isDragging || isFalling) {
      codingGroup.visible = false;
      bedGroup.visible = false;
      hpGroup.visible = false;
      return;
    }

    const showCoding = (nekoState === 'coding' || pomodoroMode === 1) && nekoState !== 'sleep' && nekoState !== 'eating' && nekoState !== 'affection';
    const showBed = nekoState === 'tired';
    const showHp = nekoState === 'dancing' && !!currentVrm?.humanoid;

    codingGroup.visible = showCoding;
    bedGroup.visible = showBed;
    hpGroup.visible = showHp;

    if (showCoding) {
      // Cycle RGB strip & screen coding pulse + animate hands typing!
      const hue = (t * 0.35) % 1.0;
      rgbStrip.material.color.setHSL(hue, 0.9, 0.6);
      screenGlow.material.color.setHSL((hue + 0.5) % 1.0, 0.85, 0.68);
      if (currentVrm?.humanoid) {
        const lTap = Math.sin(t * 18) * 0.09;
        const rTap = Math.cos(t * 19) * 0.09;
        setVrmBoneLerp(currentVrm, 'leftUpperArm',  0.38, -0.62, -0.82, 0.85);
        setVrmBoneLerp(currentVrm, 'rightUpperArm', 0.38,  0.62,  0.82, 0.85);
        setVrmBoneLerp(currentVrm, 'leftLowerArm',  lTap, -1.22, -0.25, 0.85);
        setVrmBoneLerp(currentVrm, 'rightLowerArm', rTap,  1.22,  0.25, 0.85);
        setVrmBoneLerp(currentVrm, 'head', 0.18, Math.sin(t * 2.5) * 0.06, 0, 0.75);
      }
    }

    if (showHp && currentVrm?.humanoid) {
      const headNode = currentVrm.humanoid.getRawBoneNode('head') || currentVrm.humanoid.getNormalizedBoneNode('head');
      if (headNode) {
        currentVrm.scene.updateMatrixWorld(true);
        headNode.getWorldPosition(headWorldPos);
        headNode.getWorldQuaternion(headWorldQuat);
        hpGroup.position.copy(headWorldPos);
        hpGroup.quaternion.copy(headWorldQuat);
        const hue = (t * 0.6) % 1.0;
        for (const m of earGlowMats) m.color.setHSL(hue, 1.0, 0.6);
      } else {
        hpGroup.visible = false;
      }
    }
  }

  return { update };
}
