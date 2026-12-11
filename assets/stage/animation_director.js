// animation_director.js – Priority-based animation layer arbitration for the 3D
// stage. Pure JS with an injected `onApply` sink, so the transition logic can be
// unit-tested in Node without Three.js or a VRM.
//
// Ownership rule: gameplay code never writes bones directly. It requests a layer;
// the director decides which layer wins, fades weights in/out and reports the
// current weight for each layer. The renderer/mixer applies those weights.

import { damp } from './anim_math.js';

export const LAYER = Object.freeze({
  BASE:        Object.freeze({ id: 'base',        priority: 0,  mode: 'replace' }),
  EMOTE:       Object.freeze({ id: 'emote',       priority: 20, mode: 'once'    }),
  INTERACTION: Object.freeze({ id: 'interaction', priority: 30, mode: 'replace' }),
  NSFW:        Object.freeze({ id: 'nsfw',        priority: 35, mode: 'replace' }),
  COMBAT:      Object.freeze({ id: 'combat',      priority: 40, mode: 'replace' }),
  PROCEDURAL:  Object.freeze({ id: 'procedural',  priority: 50, mode: 'additive' }),
  EXPRESSION:  Object.freeze({ id: 'expression',  priority: 60, mode: 'override' }),
});

const LAYER_BY_ID = new Map(Object.values(LAYER).map((l) => [l.id, l]));

// Layers that can never be active together (adult content vs combat).
const HARD_CONFLICTS = [['combat', 'nsfw']];

export function layersConflict(aId, bId) {
  return HARD_CONFLICTS.some(([a, b]) => (a === aId && b === bId) || (a === bId && b === aId));
}

// Layers that occupy the same "performance slot": at most one can be active.
// BASE and PROCEDURAL are additive underlays and are not part of this set.
const EXCLUSIVE = new Set(['emote', 'interaction', 'nsfw', 'combat']);

function resolveLayer(layer) {
  if (!layer) return null;
  if (typeof layer === 'string') return LAYER_BY_ID.get(layer) || null;
  return LAYER_BY_ID.get(layer.id) || null;
}

export function createAnimationDirector({
  onApply = null,
  fadeLambda = 14,
  autoReleaseOneShot = true,
} = {}) {
  const active = new Map();  // layerId -> request
  const weights = new Map(); // layerId -> current weight

  function emit(layerId, request, weight) {
    if (typeof onApply === 'function') onApply(layerId, request, weight);
  }

  function cancel(layerId, reason = 'interrupt') {
    const req = active.get(layerId);
    if (!req) return false;
    active.delete(layerId);
    req.cancelled = true;
    if (typeof req.onCancel === 'function') req.onCancel(reason, req);
    return true;
  }

  function request(input = {}) {
    const layer = resolveLayer(input.layer);
    if (!layer) return false;

    const interrupt = input.interrupt || 'lower';
    if (interrupt === 'none' && active.has(layer.id)) return false;

    // A lower-priority request can never displace a higher-priority layer.
    for (const [id, cur] of active) {
      if (id === layer.id) continue;
      if (cur.layer.priority > layer.priority) return false;
      if (cur.layer.priority === layer.priority && interrupt !== 'all' && interrupt !== 'same') return false;
    }

    // Resolve hard conflicts in favour of the higher-priority layer.
    for (const [id, cur] of active) {
      if (id === layer.id) continue;
      if (layersConflict(id, layer.id)) {
        if (cur.layer.priority > layer.priority) return false;
        cancel(id, 'conflict');
      } else if (EXCLUSIVE.has(layer.id) && EXCLUSIVE.has(id) && cur.layer.priority <= layer.priority) {
        // One performance slot: a stronger request preempts the weaker one.
        cancel(id, 'preempt');
      }
    }

    if (active.has(layer.id)) {
      const existing = active.get(layer.id);
      // Idempotent re-request: the 60 Hz state bridge repeats the same intent.
      if (existing.clip === (input.clip ?? null)) return true;
      cancel(layer.id, 'replace');
    }

    const req = {
      ...input,
      layer,
      clip: input.clip ?? null,
      weight: input.weight ?? 1,
      loop: input.loop || (layer.mode === 'once' ? 'once' : 'repeat'),
      interrupt,
      cancelled: false,
    };
    active.set(layer.id, req);
    return true;
  }

  // Called by the clip owner when a LoopOnce action finishes.
  function notifyFinished(layerId) {
    const id = resolveLayer(layerId)?.id || layerId;
    const req = active.get(id);
    if (!req || req.loop !== 'once') return false;
    if (typeof req.onFinished === 'function') req.onFinished(req);
    if (autoReleaseOneShot) cancel(id, 'finished');
    return true;
  }

  function update(dt) {
    const ids = new Set([...active.keys(), ...weights.keys()]);
    for (const id of ids) {
      const req = active.get(id) || null;
      const target = req ? req.weight : 0;
      const cur = weights.get(id) ?? 0;
      const next = cur + (target - cur) * damp(fadeLambda, dt);
      const w = next < 0.001 ? 0 : next;
      if (w === 0 && !req) {
        weights.delete(id);
        emit(id, null, 0);
      } else {
        weights.set(id, w);
        emit(id, req, w);
      }
    }
  }

  return {
    request,
    release: (layerId) => cancel(resolveLayer(layerId)?.id || layerId, 'release'),
    notifyFinished,
    update,
    cancelAll: (reason = 'reset') => { for (const id of [...active.keys()]) cancel(id, reason); },
    isActive: (layerId) => active.has(resolveLayer(layerId)?.id || layerId),
    getRequest: (layerId) => active.get(resolveLayer(layerId)?.id || layerId) || null,
    getWeight: (layerId) => weights.get(resolveLayer(layerId)?.id || layerId) || 0,
    snapshot: () => ({
      active: [...active.entries()].map(([id, r]) => ({ layer: id, clip: r.clip, loop: r.loop, weight: r.weight })),
      weights: Object.fromEntries(weights),
    }),
  };
}
