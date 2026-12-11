// Unit tests for the pure parts of assets/stage/anime_style.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldOutlineMesh } from '../assets/stage/anime_style.js';

const baseMesh = (overrides = {}) => ({
  isMesh: true,
  name: 'Body',
  geometry: { attributes: { normal: {} } },
  material: { name: 'BodyMat', transparent: false, opacity: 1, alphaTest: 0 },
  ...overrides,
});

test('outlines opaque meshes with normals', () => {
  assert.equal(shouldOutlineMesh(baseMesh()), true);
});

test('skips meshes without geometry or normals', () => {
  assert.equal(shouldOutlineMesh(null), false);
  assert.equal(shouldOutlineMesh({ isMesh: true }), false);
  assert.equal(shouldOutlineMesh(baseMesh({ geometry: { attributes: {} } })), false);
});

test('skips transparent and alpha-tested materials', () => {
  assert.equal(shouldOutlineMesh(baseMesh({ material: { transparent: true, opacity: 0.4 } })), false);
  assert.equal(shouldOutlineMesh(baseMesh({ material: { transparent: true, opacity: 1 } })), true);
  assert.equal(shouldOutlineMesh(baseMesh({ material: { alphaTest: 0.5 } })), false);
});

test('skips face/eye/eyelash style parts by name', () => {
  for (const name of ['EyeIris', 'Face', 'eyelash', 'Mouth', 'Brow']) {
    assert.equal(shouldOutlineMesh(baseMesh({ material: { name } })), false, name);
  }
  assert.equal(shouldOutlineMesh(baseMesh({ material: { name: 'Hair' } })), true);
});

test('skips materials that are already back-side only', () => {
  assert.equal(shouldOutlineMesh(baseMesh({ material: { name: 'Cloth', side: 1 } })), false);
  assert.equal(shouldOutlineMesh(baseMesh({ material: { name: 'Cloth', side: 2 } })), true);
});
