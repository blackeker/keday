// Unit tests for assets/stage/anim_math.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { damp, smoothstep, easeOutCubic, approach, normalizeAlpha, lerpAngle } from '../assets/stage/anim_math.js';

function simulateApproach(lambda, seconds, fps, target = 1) {
  let v = 0;
  const steps = Math.round(seconds * fps);
  const dt = seconds / steps;
  for (let i = 0; i < steps; i++) v = approach(v, target, lambda, dt);
  return v;
}

test('damp is frame-rate independent when composed', () => {
  const at30 = simulateApproach(8, 1, 30);
  const at60 = simulateApproach(8, 1, 60);
  const at120 = simulateApproach(8, 1, 120);
  assert.ok(Math.abs(at30 - at60) < 1e-9, `${at30} vs ${at60}`);
  assert.ok(Math.abs(at60 - at120) < 1e-9, `${at60} vs ${at120}`);
  // Analytical value: 1 - e^-8
  assert.ok(Math.abs(at60 - (1 - Math.exp(-8))) < 1e-9);
});

test('damp clamps negative inputs to zero progress', () => {
  assert.equal(damp(-5, 0.016), 0);
  assert.equal(damp(5, -1), 0);
});

test('normalizeAlpha is the identity at 60 FPS and composes across splits', () => {
  assert.ok(Math.abs(normalizeAlpha(0.85, 1 / 60) - 0.85) < 1e-12);
  const dt = 1 / 60;
  const once = normalizeAlpha(0.6, dt);
  const half = normalizeAlpha(0.6, dt / 2);
  const twice = 1 - (1 - half) * (1 - half);
  assert.ok(Math.abs(once - twice) < 1e-12, `${once} vs ${twice}`);
});

test('normalizeAlpha handles 0 and 1 exactly', () => {
  assert.equal(normalizeAlpha(0, 0.016), 0);
  assert.equal(normalizeAlpha(1, 0.016), 1);
});

test('smoothstep and easeOutCubic are clamped and monotonic', () => {
  assert.equal(smoothstep(-2), 0);
  assert.equal(smoothstep(2), 1);
  assert.ok(Math.abs(smoothstep(0.5) - 0.5) < 1e-12);
  assert.equal(easeOutCubic(-1), 0);
  assert.equal(easeOutCubic(2), 1);
  let prev = -1;
  for (let u = 0; u <= 1.0001; u += 0.05) {
    const v = easeOutCubic(u);
    assert.ok(v >= prev);
    prev = v;
  }
});

test('lerpAngle takes the shortest path across the wrap point', () => {
  const r = lerpAngle(Math.PI * 0.95, -Math.PI * 0.95, 0.5);
  assert.ok(Math.abs(r) > Math.PI * 0.95, `expected near ±pi, got ${r}`);
  assert.equal(lerpAngle(0.2, 1.0, 1), 1.0);
  assert.equal(lerpAngle(0.2, 1.0, 0), 0.2);
});
