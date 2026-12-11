// ============================================================================
// SoraMate BVH Motion Clip Loader (.bvh)
// Parses Biovision Hierarchy mocap files into a THREE.AnimationClip whose
// tracks are named after the BVH joints. VRM rigs exported to BVH keep the
// VRM humanoid bone names (hips, spine, leftUpperArm, ...), so the generic
// retarget pipeline in custom_clip_player.js maps them onto any VRM directly.
// ============================================================================

import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from './lib/three.module.js';

const AXES = {
  X: new Vector3(1, 0, 0),
  Y: new Vector3(0, 1, 0),
  Z: new Vector3(0, 0, 1),
};

function nextNonEmptyLine(lines, state) {
  while (state.i < lines.length) {
    const line = lines[state.i++].trim();
    if (line.length) return line;
  }
  return '';
}

function readNode(lines, state, firstLine, parent, flatBones) {
  const tokens = firstLine.split(/\s+/);
  const isEndSite = tokens[0].toUpperCase() === 'END' && (tokens[1] || '').toUpperCase() === 'SITE';
  const node = {
    name: isEndSite ? 'ENDSITE' : tokens[1],
    type: isEndSite ? 'ENDSITE' : tokens[0].toUpperCase(),
    parent,
    offset: [0, 0, 0],
    channels: [],
    children: [],
    times: [],
    rotations: [],
    positions: [],
  };
  flatBones.push(node);

  // Opening brace
  if (nextNonEmptyLine(lines, state) !== '{') {
    throw new Error(`BVH: expected "{" after ${firstLine}`);
  }

  // OFFSET
  const offsetLine = nextNonEmptyLine(lines, state).split(/\s+/);
  if (offsetLine[0] !== 'OFFSET' || offsetLine.length < 4) {
    throw new Error(`BVH: invalid OFFSET line for ${node.name}`);
  }
  node.offset = [parseFloat(offsetLine[1]), parseFloat(offsetLine[2]), parseFloat(offsetLine[3])];
  if (node.offset.some((v) => !Number.isFinite(v))) {
    throw new Error(`BVH: non-numeric OFFSET for ${node.name}`);
  }

  if (!isEndSite) {
    // CHANNELS
    const channelLine = nextNonEmptyLine(lines, state).split(/\s+/);
    if (channelLine[0] !== 'CHANNELS') {
      throw new Error(`BVH: CHANNELS expected for ${node.name}`);
    }
    const numChannels = parseInt(channelLine[1], 10);
    node.channels = channelLine.slice(2, 2 + numChannels);
    if (node.channels.length !== numChannels) {
      throw new Error(`BVH: channel count mismatch for ${node.name}`);
    }
  }

  // Children until closing brace
  while (true) {
    const line = nextNonEmptyLine(lines, state);
    if (line === '}') return node;
    if (!line) throw new Error(`BVH: unexpected end of file inside ${node.name}`);
    node.children.push(readNode(lines, state, line, node, flatBones));
  }
}

/**
 * Parse a BVH text file into its hierarchy and per-bone keyframe data.
 * @param {string} text raw .bvh file contents
 */
export function parseBVH(text) {
  const lines = String(text).split(/\r\n|\r|\n/);
  const state = { i: 0 };
  const flatBones = [];

  if (nextNonEmptyLine(lines, state).toUpperCase() !== 'HIERARCHY') {
    throw new Error('BVH: HIERARCHY expected');
  }
  const root = readNode(lines, state, nextNonEmptyLine(lines, state), null, flatBones);

  if (nextNonEmptyLine(lines, state).toUpperCase() !== 'MOTION') {
    throw new Error('BVH: MOTION expected');
  }

  const framesTokens = nextNonEmptyLine(lines, state).split(/\s+/);
  const numFrames = parseInt(framesTokens[1], 10);
  const timeTokens = nextNonEmptyLine(lines, state).split(/\s+/);
  const frameTime = parseFloat(timeTokens[2]);
  if (!Number.isFinite(numFrames) || !Number.isFinite(frameTime)) {
    throw new Error('BVH: invalid MOTION header');
  }

  const animatedBones = flatBones.filter((b) => b.type !== 'ENDSITE');
  const expectedValues = animatedBones.reduce((sum, b) => sum + b.channels.length, 0);
  const axisQuat = new Quaternion();

  for (let frame = 0; frame < numFrames; frame++) {
    const tokens = nextNonEmptyLine(lines, state).split(/\s+/);
    if (tokens.length < expectedValues) {
      throw new Error(`BVH: frame ${frame} has ${tokens.length} values, expected ${expectedValues}`);
    }
    let tokenIndex = 0;
    const time = frame * frameTime;

    for (const bone of animatedBones) {
      const rotation = new Quaternion();
      let px = 0;
      let py = 0;
      let pz = 0;
      let hasPosition = false;

      // BVH rotations compose in the order the channels are listed.
      for (const channel of bone.channels) {
        const value = parseFloat(tokens[tokenIndex++]);
        if (!Number.isFinite(value)) {
          throw new Error(`BVH: non-numeric value at frame ${frame} (${bone.name}.${channel})`);
        }
        if (channel === 'Xposition') { px = value; hasPosition = true; }
        else if (channel === 'Yposition') { py = value; hasPosition = true; }
        else if (channel === 'Zposition') { pz = value; hasPosition = true; }
        else if (channel === 'Xrotation' || channel === 'Yrotation' || channel === 'Zrotation') {
          axisQuat.setFromAxisAngle(AXES[channel[0]], value * Math.PI / 180);
          rotation.multiply(axisQuat);
        }
      }

      bone.times.push(time);
      bone.rotations.push(rotation.x, rotation.y, rotation.z, rotation.w);
      if (hasPosition) bone.positions.push(px, py, pz);
    }
  }

  // Many VRM->BVH exporters prepend one or more rest-pose frames.
  // Drop them so they neither pop at loop start nor skew root height scaling.
  let trim = 0;
  const isRestFrame = (frame) => animatedBones.every((b) => {
    const i = frame * 4;
    return Math.abs(b.rotations[i]) < 0.1 && Math.abs(b.rotations[i + 1]) < 0.1 &&
      Math.abs(b.rotations[i + 2]) < 0.1 && b.rotations[i + 3] > 0.99;
  });
  while (trim < numFrames - 1 && isRestFrame(trim)) trim++;
  if (trim > 0) {
    for (const bone of animatedBones) {
      bone.times.splice(0, trim);
      bone.rotations.splice(0, trim * 4);
      if (bone.positions.length) bone.positions.splice(0, trim * 3);
      for (let f = 0; f < bone.times.length; f++) bone.times[f] = f * frameTime;
    }
  }

  // Root translation channels are offsets relative to the skeleton rest pose:
  // add the joint OFFSET back so the hips track carries absolute height.
  for (const bone of animatedBones) {
    if (!bone.positions.length) continue;
    for (let i = 0; i < bone.positions.length; i += 3) {
      bone.positions[i] += bone.offset[0];
      bone.positions[i + 1] += bone.offset[1];
      bone.positions[i + 2] += bone.offset[2];
    }
  }

  return { root, bones: flatBones, numFrames: numFrames - trim, frameTime };
}

/**
 * Parse a BVH file into the cached-asset shape consumed by
 * custom_clip_player.js (`rawClip` + rest pose maps + hips height).
 * The BVH rest pose has identity local rotations, so the retarget delta
 * reduces to copying the joint rotations onto the normalized VRM bones.
 * @param {string} text raw .bvh file contents
 */
export function buildBVHClip(text) {
  const { root, bones, frameTime } = parseBVH(text);
  const tracks = [];
  const restQuats = new Map();
  const parentRestQuats = new Map();

  for (const bone of bones) {
    if (bone.type === 'ENDSITE') continue;

    if (bone.rotations.length) {
      tracks.push(new QuaternionKeyframeTrack(`${bone.name}.quaternion`, bone.times, bone.rotations));
      restQuats.set(bone.name, new Quaternion());
      parentRestQuats.set(bone.name, new Quaternion());
    }
    if (bone.positions.length) {
      tracks.push(new VectorKeyframeTrack(`${bone.name}.position`, bone.times, bone.positions));
    }
  }

  const clip = new AnimationClip('bvh_motion', -1, tracks);

  // Root height for hips scaling: prefer the animated root position (many
  // captures, e.g. CMU, keep OFFSET at zero), fall back to the OFFSET value.
  const rootPosTrack = tracks.find((t) => t.name === 'Hips.position' && t.values.length >= 3);
  let hipsHeight = Math.abs(root.offset[1]);
  if (rootPosTrack) {
    const ys = [];
    for (let i = 1; i < rootPosTrack.values.length; i += 3) ys.push(Math.abs(rootPosTrack.values[i]));
    if (ys.length) {
      ys.sort((a, b) => a - b);
      const median = ys[Math.floor(ys.length / 2)];
      if (median > 0.001) hipsHeight = median;
    }
  }
  if (!(hipsHeight > 0.001)) hipsHeight = 100;

  return {
    kind: 'bvh',
    rawClip: clip,
    restQuats,
    parentRestQuats,
    hipsH: hipsHeight,
    hipsRefY: hipsHeight,
    duration: clip.duration,
    frameTime,
  };
}
