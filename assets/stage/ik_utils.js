// ik_utils.js – Shared analytical 2-bone arm IK & Mixamo->VRM rig map (zero per-frame allocations)
import * as THREE from './lib/three.module.js';
import { normalizeAlpha } from './anim_math.js?v=38';

export const MIXAMO_VRM_RIG_MAP = {
  mixamorigHips: 'hips',
  mixamorigSpine: 'spine',
  mixamorigSpine1: 'chest',
  mixamorigSpine2: 'upperChest',
  mixamorigNeck: 'neck',
  mixamorigHead: 'head',
  mixamorigLeftShoulder: 'leftShoulder',
  mixamorigLeftArm: 'leftUpperArm',
  mixamorigLeftForeArm: 'leftLowerArm',
  mixamorigLeftHand: 'leftHand',
  mixamorigLeftHandThumb1: 'leftThumbMetacarpal',
  mixamorigLeftHandThumb2: 'leftThumbProximal',
  mixamorigLeftHandThumb3: 'leftThumbDistal',
  mixamorigLeftHandIndex1: 'leftIndexProximal',
  mixamorigLeftHandIndex2: 'leftIndexIntermediate',
  mixamorigLeftHandIndex3: 'leftIndexDistal',
  mixamorigLeftHandMiddle1: 'leftMiddleProximal',
  mixamorigLeftHandMiddle2: 'leftMiddleIntermediate',
  mixamorigLeftHandMiddle3: 'leftMiddleDistal',
  mixamorigLeftHandRing1: 'leftRingProximal',
  mixamorigLeftHandRing2: 'leftRingIntermediate',
  mixamorigLeftHandRing3: 'leftRingDistal',
  mixamorigLeftHandPinky1: 'leftLittleProximal',
  mixamorigLeftHandPinky2: 'leftLittleIntermediate',
  mixamorigLeftHandPinky3: 'leftLittleDistal',
  mixamorigRightShoulder: 'rightShoulder',
  mixamorigRightArm: 'rightUpperArm',
  mixamorigRightForeArm: 'rightLowerArm',
  mixamorigRightHand: 'rightHand',
  mixamorigRightHandThumb1: 'rightThumbMetacarpal',
  mixamorigRightHandThumb2: 'rightThumbProximal',
  mixamorigRightHandThumb3: 'rightThumbDistal',
  mixamorigRightHandIndex1: 'rightIndexProximal',
  mixamorigRightHandIndex2: 'rightIndexIntermediate',
  mixamorigRightHandIndex3: 'rightIndexDistal',
  mixamorigRightHandMiddle1: 'rightMiddleProximal',
  mixamorigRightHandMiddle2: 'rightMiddleIntermediate',
  mixamorigRightHandMiddle3: 'rightMiddleDistal',
  mixamorigRightHandRing1: 'rightRingProximal',
  mixamorigRightHandRing2: 'rightRingIntermediate',
  mixamorigRightHandRing3: 'rightRingDistal',
  mixamorigRightHandPinky1: 'rightLittleProximal',
  mixamorigRightHandPinky2: 'rightLittleIntermediate',
  mixamorigRightHandPinky3: 'rightLittleDistal',
  mixamorigLeftUpLeg: 'leftUpperLeg',
  mixamorigLeftLeg: 'leftLowerLeg',
  mixamorigLeftFoot: 'leftFoot',
  mixamorigLeftToeBase: 'leftToes',
  mixamorigRightUpLeg: 'rightUpperLeg',
  mixamorigRightLeg: 'rightLowerLeg',
  mixamorigRightFoot: 'rightFoot',
  mixamorigRightToeBase: 'rightToes',
};

const _ikE0    = new THREE.Vector3();
const _ikT     = new THREE.Vector3();
const _ikUDir  = new THREE.Vector3();
const _ikP     = new THREE.Vector3();
const _ikPerp  = new THREE.Vector3();
const _ikElbow = new THREE.Vector3();
const _ikD1    = new THREE.Vector3();
const _ikD2    = new THREE.Vector3();
const _ikLD2   = new THREE.Vector3();
const _ikQU    = new THREE.Quaternion();
const _ikQUInv = new THREE.Quaternion();
const _ikQL    = new THREE.Quaternion();

export function solveArmIK(vrm, isLeft, tx, ty, tz, poleX, poleY, poleZ, alpha) {
  const ndUA = vrm?.humanoid?.getNormalizedBoneNode(isLeft ? 'leftUpperArm' : 'rightUpperArm');
  const ndLA = vrm?.humanoid?.getNormalizedBoneNode(isLeft ? 'leftLowerArm' : 'rightLowerArm');
  if (!ndUA || !ndLA) return;

  const s = isLeft ? 1 : -1;
  const L1 = 0.23, L2 = 0.22;
  _ikE0.set(s, 0, 0);
  _ikT.set(tx, ty, tz);
  const d = THREE.MathUtils.clamp(_ikT.length(), 0.07, L1 + L2 - 0.006);
  _ikUDir.copy(_ikT).normalize();
  _ikP.set(poleX, poleY, poleZ).normalize();
  _ikPerp.copy(_ikP).addScaledVector(_ikUDir, -_ikP.dot(_ikUDir));
  if (_ikPerp.lengthSq() < 1e-5) _ikPerp.set(s * 0.4, -1, 0.2);
  _ikPerp.normalize();

  const cosA = THREE.MathUtils.clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _ikElbow.copy(_ikUDir).multiplyScalar(cosA * L1).addScaledVector(_ikPerp, sinA * L1);
  _ikD1.copy(_ikElbow).normalize();
  _ikD2.copy(_ikUDir).multiplyScalar(d).sub(_ikElbow).normalize();

  _ikQU.setFromUnitVectors(_ikE0, _ikD1);
  _ikQUInv.copy(_ikQU).invert();
  _ikLD2.copy(_ikD2).applyQuaternion(_ikQUInv);
  _ikQL.setFromUnitVectors(_ikE0, _ikLD2);

  if (vrm.meta?.metaVersion === '0') {
    _ikQU.x = -_ikQU.x; _ikQU.z = -_ikQU.z;
    _ikQL.x = -_ikQL.x; _ikQL.z = -_ikQL.z;
  }
  ndUA.quaternion.slerp(_ikQU, normalizeAlpha(alpha));
  ndLA.quaternion.slerp(_ikQL, normalizeAlpha(alpha));
}
