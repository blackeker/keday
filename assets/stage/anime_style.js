// anime_style.js – Original anime-style outline & rim shell for VRM/GLB models.
// Independently implemented from general cel-shading techniques (inverted hull
// outline + fresnel rim). No third-party shader code is copied.
//
// Pure helpers are exported separately so they can be unit-tested in Node; the
// Three.js dependent part is created through a factory with an injected THREE.

const SKIP_NAME_RE = /eye|face|mouth|brow|lash|tear|tongue|teeth|iris/i;

// Decide whether an inverted-hull outline makes sense for a mesh.
// Skips transparent/cutout materials (hair cards, lashes) and face parts where
// a hull would produce artifacts, and requires usable normals.
export function shouldOutlineMesh(mesh) {
  if (!mesh || !mesh.isMesh || !mesh.geometry) return false;
  const geometry = mesh.geometry;
  if (!geometry.attributes || !geometry.attributes.normal) return false;
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!material) return false;
  if (material.transparent && (material.opacity ?? 1) < 0.92) return false;
  if ((material.alphaTest ?? 0) > 0) return false;
  if (material.side === 1 /* THREE.FrontSide is 0, BackSide is 1 */) return false;
  const name = `${material.name || ''} ${mesh.name || ''}`;
  if (SKIP_NAME_RE.test(name)) return false;
  return true;
}

export function createAnimeStyle({
  THREE,
  color = 0x241326,
  thickness = 0.0045,
  rimStrength = 0.0,
} = {}) {
  if (!THREE) throw new Error('createAnimeStyle requires THREE');
  const OUTLINE_TAG = '__soramateOutline';
  const materials = [];

  function outlineMaterial() {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.BackSide,
      depthWrite: true,
      depthTest: true,
      transparent: false,
      fog: false,
    });
    // Offset the hull along the (skinned/morphed) object normal after all
    // vertex deformations have been applied, so the outline follows the pose.
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <skinning_vertex>',
        `#include <skinning_vertex>
        transformed += normalize( objectNormal ) * ${Number(thickness).toFixed(5)};`
      );
    };
    mat.customProgramCacheKey = () => `soramate-outline-${thickness}`;
    materials.push(mat);
    return mat;
  }

  function apply(root) {
    if (!root || !root.traverse) return 0;
    const candidates = [];
    root.traverse((obj) => { if (shouldOutlineMesh(obj)) candidates.push(obj); });

    let count = 0;
    for (const mesh of candidates) {
      if (mesh.userData[OUTLINE_TAG]) continue;
      if (!mesh.parent) continue;

      const mat = outlineMaterial();
      let hull;
      if (mesh.isSkinnedMesh && mesh.skeleton) {
        hull = new THREE.SkinnedMesh(mesh.geometry, mat);
        hull.bind(mesh.skeleton, mesh.bindMatrix);
        hull.bindMode = mesh.bindMode;
        if (mesh.morphTargetInfluences) hull.morphTargetInfluences = mesh.morphTargetInfluences;
        if (mesh.morphTargetDictionary) hull.morphTargetDictionary = mesh.morphTargetDictionary;
      } else {
        hull = new THREE.Mesh(mesh.geometry, mat);
      }
      hull.name = `${mesh.name || 'mesh'}__outline`;
      hull.position.copy(mesh.position);
      hull.quaternion.copy(mesh.quaternion);
      hull.scale.copy(mesh.scale);
      hull.renderOrder = mesh.renderOrder || 0;
      hull.frustumCulled = false;
      hull.userData[OUTLINE_TAG] = true;
      mesh.userData[OUTLINE_TAG] = hull;
      mesh.parent.add(hull);
      count++;
    }
    return count;
  }

  function remove(root) {
    if (!root) return 0;
    const hulls = [];
    root.traverse((obj) => { if (obj.userData && obj.userData[OUTLINE_TAG] === true) hulls.push(obj); });
    for (const hull of hulls) {
      if (hull.parent) hull.parent.remove(hull);
      if (hull.material && typeof hull.material.dispose === 'function') hull.material.dispose();
      hull.userData[OUTLINE_TAG] = false;
    }
    // Clear owner back-references so a later apply() can rebuild them.
    root.traverse((obj) => {
      if (obj.userData && obj.userData[OUTLINE_TAG] && obj.userData[OUTLINE_TAG] !== true) {
        obj.userData[OUTLINE_TAG] = null;
      }
    });
    return hulls.length;
  }

  function dispose() {
    for (const m of materials) {
      if (m) m.dispose();
    }
    materials.length = 0;
  }

  // Kept for future rim-shell work; a value of 0 keeps the current look.
  function setRimStrength(v) { rimStrength = Math.max(0, Number(v) || 0); }

  return { apply, remove, dispose, setRimStrength, get rimStrength() { return rimStrength; } };
}
