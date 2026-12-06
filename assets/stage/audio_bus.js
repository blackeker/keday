// audio_bus.js – Shared WebAudio master bus (honors user volume) + Three.js GPU disposer

let _ctx = null;
let _masterGain = null;
let _volumePercent = 50;

export function setMasterVolume(volumePercent) {
  const v = Math.max(0, Math.min(100, Number.isFinite(volumePercent) ? volumePercent : 50));
  _volumePercent = v;
  if (_masterGain && _ctx) {
    try {
      _masterGain.gain.setTargetAtTime(v / 100, _ctx.currentTime, 0.015);
    } catch (_) {
      _masterGain.gain.value = v / 100;
    }
  }
}

export function getMasterVolume() {
  return _volumePercent;
}

export function getAudioBus() {
  if (_volumePercent <= 0) return null;
  if (!_ctx && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      _ctx = new AC();
      _masterGain = _ctx.createGain();
      _masterGain.gain.value = _volumePercent / 100;
      _masterGain.connect(_ctx.destination);
    } catch (_) {
      _ctx = null;
      _masterGain = null;
    }
  }
  if (!_ctx || !_masterGain) return null;
  if (_ctx.state === 'suspended') {
    _ctx.resume().catch(() => {});
  }
  return { ctx: _ctx, dest: _masterGain };
}

const TEX_PROPS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap',
  'aoMap', 'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'envMap',
];

export function disposeMaterial(mat) {
  if (!mat) return;
  for (let i = 0; i < TEX_PROPS.length; i++) {
    const tex = mat[TEX_PROPS[i]];
    if (tex && typeof tex.dispose === 'function') {
      tex.dispose();
    }
  }
  if (typeof mat.dispose === 'function') {
    mat.dispose();
  }
}

export function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        for (let i = 0; i < obj.material.length; i++) disposeMaterial(obj.material[i]);
      } else {
        disposeMaterial(obj.material);
      }
    }
  });
}
