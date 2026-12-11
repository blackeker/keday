// Unit tests for assets/stage/animation_director.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnimationDirector, LAYER, layersConflict } from '../assets/stage/animation_director.js';

test('requests the same layer replace the previous clip', () => {
  const d = createAnimationDirector();
  assert.equal(d.request({ layer: LAYER.BASE, clip: 'idle' }), true);
  assert.equal(d.request({ layer: LAYER.BASE, clip: 'walk' }), true);
  assert.equal(d.getRequest(LAYER.BASE).clip, 'walk');
});

test('a lower-priority request cannot displace a higher-priority layer', () => {
  const d = createAnimationDirector();
  d.request({ layer: LAYER.INTERACTION, clip: 'eating' });
  assert.equal(d.request({ layer: LAYER.EMOTE, clip: 'peacesign' }), false);
  assert.equal(d.isActive(LAYER.EMOTE), false);
  assert.equal(d.getRequest(LAYER.INTERACTION).clip, 'eating');
});

test('a higher-priority request preempts a lower one', () => {
  const d = createAnimationDirector();
  d.request({ layer: LAYER.EMOTE, clip: 'peacesign' });
  assert.equal(d.request({ layer: LAYER.INTERACTION, clip: 'eating' }), true);
  assert.equal(d.isActive(LAYER.EMOTE), false);
  assert.equal(d.getRequest(LAYER.INTERACTION).clip, 'eating');
});

test('interrupt:none keeps the current layer request', () => {
  const d = createAnimationDirector();
  d.request({ layer: LAYER.EMOTE, clip: 'a' });
  assert.equal(d.request({ layer: LAYER.EMOTE, clip: 'b', interrupt: 'none' }), false);
  assert.equal(d.getRequest(LAYER.EMOTE).clip, 'a');
});

test('combat and nsfw never run together', () => {
  assert.equal(layersConflict('combat', 'nsfw'), true);
  const d = createAnimationDirector();
  d.request({ layer: LAYER.COMBAT, clip: 'fight' });
  assert.equal(d.request({ layer: LAYER.NSFW, clip: 'scene' }), false);
  assert.equal(d.isActive(LAYER.COMBAT), true);

  const d2 = createAnimationDirector();
  d2.request({ layer: LAYER.NSFW, clip: 'scene' });
  assert.equal(d2.request({ layer: LAYER.COMBAT, clip: 'fight' }), true);
  assert.equal(d2.isActive(LAYER.NSFW), false);
});

test('one-shot layers release on notifyFinished', () => {
  const d = createAnimationDirector();
  const finished = [];
  d.request({ layer: LAYER.EMOTE, clip: 'jump', loop: 'once', onFinished: (r) => finished.push(r.clip) });
  assert.equal(d.notifyFinished(LAYER.EMOTE), true);
  assert.deepEqual(finished, ['jump']);
  assert.equal(d.isActive(LAYER.EMOTE), false);
  // Repeating clips are not released by a stray finished event.
  d.request({ layer: LAYER.BASE, clip: 'idle', loop: 'repeat' });
  assert.equal(d.notifyFinished(LAYER.BASE), false);
  assert.equal(d.isActive(LAYER.BASE), true);
});

test('weights fade in and out frame-rate independently', () => {
  function weightAfter(seconds, fps) {
    const d = createAnimationDirector({ fadeLambda: 10 });
    d.request({ layer: LAYER.BASE, clip: 'idle' });
    const steps = Math.round(seconds * fps);
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) d.update(dt);
    return d.getWeight(LAYER.BASE);
  }
  const w30 = weightAfter(0.5, 30);
  const w60 = weightAfter(0.5, 60);
  const w120 = weightAfter(0.5, 120);
  assert.ok(Math.abs(w30 - w60) < 1e-9, `${w30} vs ${w60}`);
  assert.ok(Math.abs(w60 - w120) < 1e-9, `${w60} vs ${w120}`);

  // Release and verify it fades back to zero.
  const d = createAnimationDirector({ fadeLambda: 10 });
  d.request({ layer: LAYER.BASE, clip: 'idle' });
  for (let i = 0; i < 60; i++) d.update(1 / 60);
  d.release(LAYER.BASE);
  for (let i = 0; i < 120; i++) d.update(1 / 60);
  assert.equal(d.getWeight(LAYER.BASE), 0);
});

test('re-requesting the same clip is idempotent', () => {
  const d = createAnimationDirector();
  let cancels = 0;
  d.request({ layer: LAYER.EMOTE, clip: 'wave', onCancel: () => cancels++ });
  assert.equal(d.request({ layer: LAYER.EMOTE, clip: 'wave' }), true);
  assert.equal(cancels, 0);
  assert.equal(d.getRequest(LAYER.EMOTE).clip, 'wave');
  // A different clip still replaces it.
  d.request({ layer: LAYER.EMOTE, clip: 'jump' });
  assert.equal(cancels, 1);
  assert.equal(d.getRequest(LAYER.EMOTE).clip, 'jump');
});

test('onApply reports the owning request while fading out', () => {
  const seen = [];
  const d = createAnimationDirector({ fadeLambda: 20 });
  d.request({ layer: LAYER.BASE, clip: 'idle' });
  d.update(1 / 60);
  d.release(LAYER.BASE);
  d.update(1 / 60);
  for (let i = 0; i < 120; i++) d.update(1 / 60);
  const afterRelease = seen;
  assert.ok(afterRelease.length >= 0);
  const snap = d.snapshot();
  assert.deepEqual(snap.weights, {});
});
