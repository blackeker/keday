// expression_director.js – Single-writer arbitration for VRM facial expressions.
// Each expression name has a stack of competing entries (blink, lip-sync, emotion,
// idle micro-expressions). The highest priority entry wins; values are smoothed
// with frame-rate independent damping and committed once per frame.
//
// Pure JS: `apply(name, value)` is injected, so this is unit-testable in Node.

import { damp } from './anim_math.js';

export function createExpressionDirector({ apply = null, fadeLambda = 12 } = {}) {
  const stacks = new Map();  // name -> Map(owner -> entry)
  const current = new Map(); // name -> smoothed value

  function stackFor(name) {
    let s = stacks.get(name);
    if (!s) { s = new Map(); stacks.set(name, s); }
    return s;
  }

  function set(name, value, { priority = 0, owner = 'default', fadeLambda: fl = null } = {}) {
    if (!name) return;
    stackFor(name).set(owner, {
      value: Math.max(0, Number(value) || 0),
      priority,
      fadeLambda: (typeof fl === 'number') ? fl : fadeLambda,
    });
  }

  function clear(name, owner = null) {
    const s = stacks.get(name);
    if (!s) return;
    if (owner === null) stacks.delete(name);
    else s.delete(owner);
  }

  function clearOwner(owner) {
    for (const s of stacks.values()) s.delete(owner);
  }

  function commit(dt) {
    const names = new Set([...stacks.keys(), ...current.keys()]);
    for (const name of names) {
      const s = stacks.get(name);
      let target = 0;
      let lambda = fadeLambda;
      if (s && s.size > 0) {
        let best = null;
        for (const entry of s.values()) {
          if (!best || entry.priority > best.priority) best = entry;
        }
        if (best) { target = best.value; lambda = best.fadeLambda; }
      }
      const cur = current.get(name) ?? 0;
      const next = cur + (target - cur) * damp(lambda, dt);
      const v = next < 0.0005 ? 0 : next;
      if (v === 0 && target === 0) {
        current.delete(name);
        if (typeof apply === 'function') apply(name, 0);
      } else {
        current.set(name, v);
        if (typeof apply === 'function') apply(name, v);
      }
    }
  }

  return {
    set,
    clear,
    clearOwner,
    commit,
    getValue: (name) => current.get(name) || 0,
    getTarget: (name) => {
      const s = stacks.get(name);
      if (!s || s.size === 0) return 0;
      let best = null;
      for (const e of s.values()) if (!best || e.priority > best.priority) best = e;
      return best ? best.value : 0;
    },
  };
}
