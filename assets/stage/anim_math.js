// anim_math.js – Frame-rate independent animation math shared by the stage and the
// animation/expression directors. Pure, dependency-free: unit-testable in Node.

const clamp01 = (v) => (v < 0 ? 0 : (v > 1 ? 1 : v));

// Exponential approach factor: current += (target - current) * damp(lambda, dt).
// Composing damp(l, dt/n) n times equals damp(l, dt), so blends are frame-rate
// independent by construction.
export function damp(lambda, dt) {
  return 1 - Math.exp(-Math.max(0, lambda) * Math.max(0, dt));
}

export function smoothstep(u) {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(u) {
  const t = clamp01(u);
  return 1 - Math.pow(1 - t, 3);
}

export function approach(current, target, lambda, dt) {
  return current + (target - current) * damp(lambda, dt);
}

// Converts a "per reference frame" alpha (the legacy setVrmBoneLerp semantics)
// into the equivalent alpha for an arbitrary frame duration. At dt = 1/60 this
// is the identity, so existing 60 FPS tuning is preserved exactly.
export function normalizeAlpha(alpha, dt, refFps = 60) {
  const a = clamp01(alpha);
  if (a <= 0) return 0;
  if (a >= 1) return 1;
  const frames = Math.max(0, dt) * refFps;
  return 1 - Math.pow(1 - a, frames);
}

// Shortest-path angle interpolation (radians), factor is clamped to 0..1.
export function lerpAngle(current, target, factor) {
  const f = clamp01(factor);
  if (f === 0) return current;
  if (f === 1) return target;
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * f;
}

// Shared frame clock: legacy pose helpers take a "per reference frame" alpha and
// need the current frame duration to stay frame-rate independent. Updated once
// per rendered frame by the stage.
let _frameDt = 1 / 60;
export function setFrameDt(dt) {
  const v = Number(dt);
  _frameDt = Number.isFinite(v) ? Math.min(0.05, Math.max(0.0005, v)) : (1 / 60);
}
export function getFrameDt() { return _frameDt; }

export const _internal = { clamp01 };
