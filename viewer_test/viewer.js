// ============================================================================
// SoraMate Motion Viewer - plays motion clips on VRM characters in the browser
// ============================================================================

import * as THREE from 'three';
import { GLTFLoader } from '/stage/lib/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { VRMAnimationLoaderPlugin } from '@pixiv/three-vrm-animation';
import { FBXLoader } from '/stage/lib/FBXLoader.js';
import { createCustomClipPlayer } from '/stage/custom_clip_player.js';
import { OrbitControls } from './lib/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const statusEl = $('status');
const setStatus = (text, isError = false) => {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
};

// ---------------------------------------------------------------- renderer
const wrap = $('stage-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14141b);

const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
camera.position.set(0, 1.35, 2.8);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.75, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 0.4;
controls.maxDistance = 8;
controls.maxPolarAngle = Math.PI * 0.52;
controls.update();

scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 2.0));
const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
keyLight.position.set(1.5, 3, 2.5);
scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0x88aaff, 1.2);
rimLight.position.set(-2, 1.5, -2.5);
scene.add(rimLight);

const grid = new THREE.GridHelper(6, 30, 0x555570, 0x333340);
scene.add(grid);
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(3, 64).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x1b1b25 })
);
floor.position.y = -0.002;
scene.add(floor);

function resize() {
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(wrap);
resize();

// ---------------------------------------------------------------- state
const gltfLoader = new GLTFLoader();
gltfLoader.register((parser) => new VRMLoaderPlugin(parser));
// Required so .vrma files parse into vrmAnimations (otherwise they fail silently).
gltfLoader.register((parser) => new VRMAnimationLoaderPlugin(parser));
const fbxLoader = new FBXLoader();
const player = createCustomClipPlayer({
  THREE, gltfLoader, fbxLoader,
  // Surface silent load failures in the status line instead of hanging.
  onError: (url, err) => setStatus(`Yüklenemedi: ${url} — ${err && err.message || err}`, true),
});
// Debug hook used by the automated viewer tests.
window.__viewer = { getVrm: () => vrm, getPlayer: () => player };

let vrm = null;
let baseYaw = 0;
let motionUrl = '';
let motionLabel = '';
let playing = true;
let playhead = 0;
let speed = 1;
let lastStartedKey = '';

// ---------------------------------------------------------------- UI wiring
const characterSelect = $('character');
const animationSelect = $('animation');
const timeline = $('timeline');
const currentLabel = $('current');
const durationLabel = $('duration');
const playButton = $('play');
const speedLabel = $('speedLabel');
const flipCheck = $('flip');

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

async function loadCharacter(name) {
  setStatus(`Karakter yükleniyor: ${name} ...`);
  const gltf = await gltfLoader.loadAsync(`/models/${name}`);
  const next = gltf.userData.vrm;
  if (!next) throw new Error(`${name} bir VRM değil`);

  if (vrm) {
    scene.remove(vrm.scene);
    player.stop();
    try { VRMUtils.deepDispose(vrm.scene); } catch (_) {}
  }
  vrm = next;
  // VRM0 faces -Z: rotate it towards the camera before anything else.
  VRMUtils.rotateVRM0(vrm);
  // Normalize height and put the feet on the floor (same approach as the stage).
  vrm.scene.position.set(0, 0, 0);
  vrm.scene.scale.set(1, 1, 1);
  vrm.scene.updateMatrixWorld(true);
  const headNode = vrm.humanoid?.getRawBoneNode('head');
  const footNode = vrm.humanoid?.getRawBoneNode('leftFoot');
  if (headNode && footNode) {
    const hp = new THREE.Vector3(), fp = new THREE.Vector3();
    headNode.getWorldPosition(hp);
    footNode.getWorldPosition(fp);
    const rawH = Math.max(0.4, (hp.y - fp.y) + 0.28);
    vrm.scene.scale.setScalar(1.48 / rawH);
    vrm.scene.updateMatrixWorld(true);
    footNode.getWorldPosition(fp);
    vrm.scene.position.set(0, -fp.y + 0.02, 0);
  }
  baseYaw = vrm.scene.rotation.y;
  vrm.scene.rotation.y = baseYaw + (flipCheck.checked ? Math.PI : 0);
  scene.add(vrm.scene);
  vrm.update(0);
  playhead = 0;
  lastStartedKey = '';
  setStatus(`Karakter hazır: ${name}`);
}

async function loadMotion(url, label) {
  player.stop();
  motionUrl = url;
  motionLabel = label;
  playhead = 0;
  lastStartedKey = '';
  playing = true;
  playButton.textContent = 'Duraklat';
  setStatus(`Animasyon yükleniyor: ${label} ...`);
}

characterSelect.addEventListener('change', async () => {
  try {
    await loadCharacter(characterSelect.value);
  } catch (err) {
    setStatus(String(err && err.message || err), true);
  }
});

animationSelect.addEventListener('change', () => {
  const opt = animationSelect.selectedOptions[0];
  if (opt && opt.value) loadMotion(opt.value, opt.textContent);
});

$('file').addEventListener('change', (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  const option = document.createElement('option');
  option.value = url;
  option.textContent = `📄 ${file.name}`;
  option.selected = true;
  animationSelect.appendChild(option);
  loadMotion(url, file.name);
});

playButton.addEventListener('click', () => {
  playing = !playing;
  playButton.textContent = playing ? 'Duraklat' : 'Oynat';
});

$('restart').addEventListener('click', () => {
  playhead = 0;
  player.seek(0);
  playing = true;
  playButton.textContent = 'Duraklat';
});

timeline.addEventListener('input', () => {
  playhead = parseFloat(timeline.value) || 0;
  player.seek(playhead);
});

$('speed').addEventListener('input', (e) => {
  speed = parseFloat(e.target.value) || 1;
  speedLabel.textContent = speed.toFixed(2) + 'x';
});

flipCheck.addEventListener('change', () => {
  if (vrm) vrm.scene.rotation.y = baseYaw + (flipCheck.checked ? Math.PI : 0);
});

// ---------------------------------------------------------------- boot
(async () => {
  try {
    const models = await fetchJson('/api/list?dir=models');
    const vrmFiles = models.files.filter((f) => f.toLowerCase().endsWith('.vrm'));
    if (!vrmFiles.length) throw new Error('assets/models içinde .vrm bulunamadı');
    for (const f of vrmFiles) {
      const opt = document.createElement('option');
      opt.value = f;
      opt.textContent = f;
      characterSelect.appendChild(opt);
    }

    const anims = await fetchJson('/api/animations');
    const motions = await fetchJson('/api/list?dir=motions');
    const custom = await fetchJson('/api/list?dir=custom_motions');
    const addGroup = (label, entries) => {
      if (!entries.length) return;
      const group = document.createElement('optgroup');
      group.label = label;
      for (const e of entries) {
        const opt = document.createElement('option');
        opt.value = e.url;
        opt.textContent = e.label;
        group.appendChild(opt);
      }
      animationSelect.appendChild(group);
    };
    addGroup('Animasyon klasörü', anims.files.map((f) => ({ url: `/anim/${encodeURIComponent(f)}`, label: f })));
    addGroup('assets/motions', motions.files.map((f) => ({ url: `/motions/${encodeURIComponent(f)}`, label: f })));
    addGroup('assets/custom_motions', custom.files.map((f) => ({ url: `/custom_motions/${encodeURIComponent(f)}`, label: f })));
    if (!animationSelect.options.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '(animasyon yok - dosya seç)';
      animationSelect.appendChild(opt);
    }

    await loadCharacter(vrmFiles[0]);
    const first = animationSelect.options[0];
    if (first && first.value) loadMotion(first.value, first.textContent);
    else setStatus('Karakter hazır. Bir animasyon dosyası seç.');
  } catch (err) {
    setStatus(String(err && err.message || err), true);
  }
})();

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);

  if (vrm && motionUrl && playing) {
    const scaled = dt * speed;
    const ok = player.update(scaled, motionUrl, vrm, true, motionLabel);
    if (ok) {
      const duration = player.getClipDuration();
      if (duration > 0) {
        playhead = (playhead + scaled) % duration;
        timeline.max = String(duration);
        timeline.value = String(playhead);
        currentLabel.textContent = playhead.toFixed(2) + 's';
        durationLabel.textContent = duration.toFixed(2) + 's';
        if (lastStartedKey !== motionUrl) {
          lastStartedKey = motionUrl;
          setStatus(`Oynatılıyor: ${motionLabel} (${duration.toFixed(2)}s)`);
        }
      }
    }
  }
  if (vrm) vrm.update(playing ? dt : 0);
  controls.update();
  renderer.render(scene, camera);
}
animate();
