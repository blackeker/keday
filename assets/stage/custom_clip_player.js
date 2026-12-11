// ============================================================================
// SoraMate External Motion Clip Player (.fbx / .glb / .vrma / .bvh)
// Retargets Mixamo, Unity, Unreal, VRMA & BVH animation clips referenced via
// `clipUrl` in assets/data/foods.json or life_animations.json onto any VRM.
// ============================================================================

import { createVRMAnimationClip } from '@pixiv/three-vrm-animation';
import { VRMHumanBoneList } from '@pixiv/three-vrm';
import { MIXAMO_VRM_RIG_MAP } from './ik_utils.js?v=38';
import { disposeObject3D } from './audio_bus.js?v=38';
import { buildBVHClip } from './bvh_loader.js?v=38';

// Common Unity Humanoid / Blender / Unreal bone name aliases -> VRM bone name
const GENERIC_BONE_ALIASES = {
  hips: 'hips', pelvis: 'hips', root: 'hips',
  spine: 'spine', spine1: 'chest', spine2: 'upperChest', chest: 'chest', upperchest: 'upperChest',
  neck: 'neck', head: 'head',
  leftshoulder: 'leftShoulder', rightshoulder: 'rightShoulder',
  leftupperarm: 'leftUpperArm', upperarm_l: 'leftUpperArm', leftarm: 'leftUpperArm',
  leftlowerarm: 'leftLowerArm', lowerarm_l: 'leftLowerArm', leftforearm: 'leftLowerArm',
  lefthand: 'leftHand', hand_l: 'leftHand',
  rightupperarm: 'rightUpperArm', upperarm_r: 'rightUpperArm', rightarm: 'rightUpperArm',
  rightlowerarm: 'rightLowerArm', lowerarm_r: 'rightLowerArm', rightforearm: 'rightLowerArm',
  righthand: 'rightHand', hand_r: 'rightHand',
  leftupperleg: 'leftUpperLeg', thigh_l: 'leftUpperLeg', leftupleg: 'leftUpperLeg',
  leftlowerleg: 'leftLowerLeg', calf_l: 'leftLowerLeg', leftleg: 'leftLowerLeg',
  leftfoot: 'leftFoot', foot_l: 'leftFoot',
  rightupperleg: 'rightUpperLeg', thigh_r: 'rightUpperLeg', rightupleg: 'rightUpperLeg',
  rightlowerleg: 'rightLowerLeg', calf_r: 'rightLowerLeg', rightleg: 'rightLowerLeg',
  rightfoot: 'rightFoot', foot_r: 'rightFoot',
};

function mapSourceBoneToVrm(rawName) {
  const clean = rawName.replace(/^.*:/, '').replace(/[^a-zA-Z0-9_]/g, '');
  if (MIXAMO_VRM_RIG_MAP[clean]) return MIXAMO_VRM_RIG_MAP[clean];
  const withPrefix = rawName.replace(':', '');
  if (MIXAMO_VRM_RIG_MAP[withPrefix]) return MIXAMO_VRM_RIG_MAP[withPrefix];
  const low = clean.toLowerCase();
  if (GENERIC_BONE_ALIASES[low]) return GENERIC_BONE_ALIASES[low];
  // BVH exports of VRM rigs already use VRM humanoid names (fingers, toes,
  // eyes, jaw...): match them case-insensitively against the VRM bone list.
  return VRMHumanBoneList.find((bone) => bone.toLowerCase() === low) || null;
}

export function createCustomClipPlayer({ THREE, gltfLoader, fbxLoader, onError = null } = {}) {
  const rawAssetCache = new Map(); // url -> { kind, vrmaAnim, rawClip, restQuats, parentRestQuats, hipsH } | 'loading' | 'error'
  const retargetCache = new Map(); // `${url}::${vrmUuid}` -> THREE.AnimationClip
  let activeMixer = null;
  let activeVrmUuid = '';
  let activeAction = null;
  let activeKey = '';

  function snapshotSourceRestPose(rootObj, clip) {
    rootObj.traverse((o) => { if (o.isSkinnedMesh && o.skeleton) o.skeleton.pose(); });
    rootObj.updateMatrixWorld(true);
    const restQuats = new Map();
    const parentRestQuats = new Map();
    let hipsH = 100;
    const hipsNode = rootObj.getObjectByName('mixamorigHips') || rootObj.getObjectByName('mixamorig:Hips') || rootObj.getObjectByName('Hips');
    if (hipsNode && Math.abs(hipsNode.position.y) > 0.001) {
      hipsH = Math.abs(hipsNode.position.y);
    }
    for (const track of clip.tracks) {
      const rawName = track.name.split('.')[0];
      if (restQuats.has(rawName)) continue;
      const clean = rawName.replace(':', '');
      const node = rootObj.getObjectByName(rawName) || rootObj.getObjectByName(clean);
      if (node && node.parent) {
        restQuats.set(rawName, node.getWorldQuaternion(new THREE.Quaternion()).invert());
        parentRestQuats.set(rawName, node.parent.getWorldQuaternion(new THREE.Quaternion()));
      }
    }
    return { restQuats, parentRestQuats, hipsH };
  }

  function retargetGenericClip(asset, vrm) {
    const clip = asset.rawClip;
    if (!clip || !vrm?.humanoid) return null;
    const tracks = [];
    const q = new THREE.Quaternion();
    const vrmHipsY = vrm.humanoid.normalizedRestPose?.hips?.position?.[1] || 0.85;
    const hipsScale = asset.hipsH > 0.001 ? (vrmHipsY / asset.hipsH) : 0.01;
    const isVRM0 = (vrm.meta?.metaVersion === '0');

    for (const track of clip.tracks) {
      const parts = track.name.split('.');
      const rawName = parts[0];
      const prop = parts[1];
      const vrmBone = mapSourceBoneToVrm(rawName);
      if (!vrmBone) continue;
      const vrmNode = vrm.humanoid.getNormalizedBoneNode(vrmBone);
      if (!vrmNode) continue;

      if (track instanceof THREE.QuaternionKeyframeTrack && prop === 'quaternion') {
        const restInv = asset.restQuats.get(rawName);
        const parentRest = asset.parentRestQuats.get(rawName);
        if (!restInv || !parentRest) continue;
        const vals = new Float32Array(track.values.length);
        for (let i = 0; i < track.values.length; i += 4) {
          q.fromArray(track.values, i);
          q.premultiply(parentRest).multiply(restInv);
          if (isVRM0) { q.x = -q.x; q.z = -q.z; }
          q.toArray(vals, i);
        }
        tracks.push(new THREE.QuaternionKeyframeTrack(`${vrmNode.name}.quaternion`, track.times, vals));
      } else if (track instanceof THREE.VectorKeyframeTrack && prop === 'position' && vrmBone === 'hips') {
        const refY = track.values.length >= 2 ? Math.abs(track.values[1]) : 0;
        const sourceHipsY = asset.hipsRefY > 0.01 ? asset.hipsRefY : refY;
        const safeScale = sourceHipsY > 0.01 ? (vrmHipsY / sourceHipsY) : hipsScale;
        const vals = new Float32Array(track.values.length);
        for (let i = 0; i < track.values.length; i += 3) {
          vals[i] = 0;
          vals[i + 1] = track.values[i + 1] * safeScale;
          vals[i + 2] = 0;
        }
        tracks.push(new THREE.VectorKeyframeTrack(`${vrmNode.name}.position`, track.times, vals));
      }
    }
    if (tracks.length === 0) return null;
    return new THREE.AnimationClip(clip.name + '_custom_vrm', clip.duration, tracks);
  }

  function requestLoad(url, nameHint = '') {
    if (!url || rawAssetCache.has(url)) return;
    rawAssetCache.set(url, 'loading');
    // Blob URLs (file picker) carry no extension: use the original file name.
    const low = String(nameHint || url).toLowerCase();

    (async () => {
      try {
        if (low.endsWith('.vrma') && gltfLoader) {
          const g = await gltfLoader.loadAsync(url);
          const anim = g.userData?.vrmAnimations?.[0];
          if (anim) {
            rawAssetCache.set(url, { kind: 'vrma', vrmaAnim: anim });
          } else {
            rawAssetCache.set(url, 'error');
          }
          if (g.scene) disposeObject3D(g.scene);
        } else if (low.endsWith('.fbx') && fbxLoader) {
          const obj = await fbxLoader.loadAsync(url);
          const clip = obj?.animations?.[0];
          if (clip) {
            const snap = snapshotSourceRestPose(obj, clip);
            rawAssetCache.set(url, { kind: 'rig', rawClip: clip, ...snap });
          } else {
            rawAssetCache.set(url, 'error');
          }
          if (obj) disposeObject3D(obj);
        } else if ((low.endsWith('.glb') || low.endsWith('.gltf')) && gltfLoader) {
          const g = await gltfLoader.loadAsync(url);
          const clip = g?.animations?.[0];
          if (clip && g.scene) {
            const snap = snapshotSourceRestPose(g.scene, clip);
            rawAssetCache.set(url, { kind: 'rig', rawClip: clip, ...snap });
          } else {
            rawAssetCache.set(url, 'error');
          }
          if (g?.scene) disposeObject3D(g.scene);
        } else if (low.endsWith('.bvh')) {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
          rawAssetCache.set(url, buildBVHClip(await res.text()));
        } else {
          rawAssetCache.set(url, 'error');
        }
      } catch (err) {
        console.warn('[SoraMateClip] External clip load failed:', url, err);
        rawAssetCache.set(url, 'error');
        if (typeof onError === 'function') onError(url, err);
      }
    })();
  }

  function stop() {
    if (activeAction) {
      try { activeAction.stop(); } catch (_) {}
      activeAction = null;
    }
    activeKey = '';
  }

  function seek(time) {
    if (!activeAction) return;
    activeAction.time = Math.max(0, Math.min(time, activeAction.getClip().duration));
    if (activeMixer) activeMixer.update(0);
  }

  function getClipDuration() {
    return activeAction ? activeAction.getClip().duration : 0;
  }

  function update(dt, clipUrl, vrm, active, nameHint = '') {
    if (!active || !clipUrl || !vrm?.scene) {
      if (activeAction) stop();
      return false;
    }
    const url = String(clipUrl).trim();
    if (!url) {
      if (activeAction) stop();
      return false;
    }

    const cached = rawAssetCache.get(url);
    if (!cached) {
      requestLoad(url, nameHint);
      return false;
    }
    if (cached === 'loading' || cached === 'error') {
      return false;
    }

    const vrmUuid = vrm.scene.uuid;
    if (activeVrmUuid !== vrmUuid || !activeMixer) {
      stop();
      activeMixer = new THREE.AnimationMixer(vrm.scene);
      activeVrmUuid = vrmUuid;
    }

    const cacheKey = `${url}::${vrmUuid}`;
    let clip = retargetCache.get(cacheKey);
    if (clip === undefined) {
      if (cached.kind === 'vrma') {
        try {
          clip = createVRMAnimationClip(cached.vrmaAnim, vrm) || null;
        } catch (_) {
          clip = null;
        }
      } else {
        clip = retargetGenericClip(cached, vrm);
      }
      retargetCache.set(cacheKey, clip);
    }

    if (!clip) return false;

    if (activeKey !== cacheKey) {
      stop();
      activeAction = activeMixer.clipAction(clip);
      activeAction.reset();
      activeAction.setLoop(THREE.LoopRepeat, Infinity);
      activeAction.fadeIn(0.22).play();
      activeKey = cacheKey;
    }

    activeMixer.update(dt);
    return true;
  }

  return { update, stop, seek, getClipDuration };
}
