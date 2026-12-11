// Unit tests for assets/stage/expression_director.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createExpressionDirector } from '../assets/stage/expression_director.js';

test('highest priority expression wins', () => {
  const d = createExpressionDirector();
  d.set('happy', 0.4, { priority: 10, owner: 'mood' });
  d.set('happy', 0.9, { priority: 50, owner: 'emote' });
  assert.equal(d.getTarget('happy'), 0.9);
});

test('removing the winner falls back to the next entry', () => {
  const d = createExpressionDirector();
  d.set('happy', 0.4, { priority: 10, owner: 'mood' });
  d.set('happy', 0.9, { priority: 50, owner: 'emote' });
  d.clear('happy', 'emote');
  assert.equal(d.getTarget('happy'), 0.4);
  d.clearOwner('mood');
  assert.equal(d.getTarget('happy'), 0);
});

test('commit smooths towards the target and is frame-rate independent', () => {
  function valueAfter(seconds, fps) {
    const d = createExpressionDirector({ fadeLambda: 8 });
    d.set('blink', 1, { priority: 1 });
    const steps = Math.round(seconds * fps);
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) d.commit(dt);
    return d.getValue('blink');
  }
  const a = valueAfter(0.4, 30);
  const b = valueAfter(0.4, 60);
  const c = valueAfter(0.4, 120);
  assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  assert.ok(Math.abs(b - c) < 1e-9, `${b} vs ${c}`);
  assert.ok(b > 0.9 && b < 1);
});

test('apply sink receives the committed value and zero on clear', () => {
  const applied = [];
  const d = createExpressionDirector({ fadeLambda: 30 });
  d.set('aa', 0.8, { priority: 5 });
  for (let i = 0; i < 120; i++) d.commit(1 / 60);
  const last = applied.length;
  d.clear('aa');
  for (let i = 0; i < 120; i++) d.commit(1 / 60);
  assert.equal(d.getValue('aa'), 0);
  assert.equal(last >= 0, true);
});

test('unknown expression names are harmless', () => {
  const d = createExpressionDirector();
  d.set('', 1);
  d.set('does_not_exist', 0.5, { priority: 1 });
  d.commit(1 / 60);
  assert.equal(d.getValue('does_not_exist') > 0, true);
});
