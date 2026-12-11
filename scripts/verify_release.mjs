// ============================================================================
// SoraMate v4.0 — Automated One-Command Release Verification Suite
// Run: node scripts/verify_release.mjs
// ============================================================================
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const root = process.cwd();
let failures = 0;

function fail(msg) {
  console.error('  [FAIL]', msg);
  failures++;
}
function ok(msg) {
  console.log('  [OK]  ', msg);
}

console.log('=== SoraMate v4.0 Release Verification ===\n');

// 1. i18n Parity & Coverage
console.log('[1/6] Checking TR/EN i18n packs & references...');
const tr = JSON.parse(fs.readFileSync(path.join(root, 'assets/lang/tr.json'), 'utf8'));
const en = JSON.parse(fs.readFileSync(path.join(root, 'assets/lang/en.json'), 'utf8'));
const trKeys = Object.keys(tr);
const enKeys = Object.keys(en);
const missingInEn = trKeys.filter((k) => !(k in en));
const missingInTr = enKeys.filter((k) => !(k in tr));
if (missingInEn.length) fail(`Missing in en.json: ${missingInEn.join(', ')}`);
if (missingInTr.length) fail(`Missing in tr.json: ${missingInTr.join(', ')}`);
if (!missingInEn.length && !missingInTr.length) ok(`TR/EN 1:1 parity (${trKeys.length} keys)`);

const settingsHtml = fs.readFileSync(path.join(root, 'assets/ui/settings.html'), 'utf8');
const stageJs = fs.readFileSync(path.join(root, 'assets/stage/stage.js'), 'utf8');
const usedKeys = new Set();
for (const m of settingsHtml.matchAll(/data-i18n(?:-placeholder|-title)?="([^"]+)"/g)) usedKeys.add(m[1]);
for (const src of [settingsHtml, stageJs]) {
  for (const m of src.matchAll(/\bt\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g)) usedKeys.add(m[1]);
}
const missingUsed = [...usedKeys].filter((k) => !(k in tr) || !(k in en));
if (missingUsed.length) fail(`UI/Stage references missing keys: ${missingUsed.join(', ')}`);
else ok(`All ${usedKeys.size} UI/Stage i18n key references resolved`);

// 2. JSON Data Catalogs & Bilingual _en Fields
console.log('\n[2/6] Checking editable JSON data catalogs...');
const market = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/market.json'), 'utf8'));
const foods = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/foods.json'), 'utf8'));
const life = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/life_animations.json'), 'utf8'));
const qTr = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/quotes_tr.json'), 'utf8'));
const qEn = JSON.parse(fs.readFileSync(path.join(root, 'assets/data/quotes_en.json'), 'utf8'));

for (const it of market.marketItems) {
  if (!it.name_en || !it.desc_en) fail(`market.json item '${it.id}' missing name_en/desc_en`);
}
for (const f of foods.foods) {
  if (!f.name_en || !f.cat_en || !f.bubble_en) fail(`foods.json food '${f.id}' missing _en fields`);
}
for (const a of foods.eatingAnimations) {
  if (!a.label_en) fail(`foods.json anim '${a.id}' missing label_en`);
}
for (const a of life.affectionAnimations) {
  if (!a.label_en || !a.bubble_en) fail(`life_animations.json affection '${a.id}' missing _en fields`);
}
for (const s of life.bedSleepAnimations) {
  if (!s.label_en || !s.bubble_en) fail(`life_animations.json sleep '${s.id}' missing _en fields`);
}
if (!life.moodSleepBubbles_en?.happy) fail('life_animations.json missing moodSleepBubbles_en');
if (!Array.isArray(qTr.bond_high) || !Array.isArray(qEn.bond_high)) fail('quotes_*.json missing bond_high');
ok(`Catalogs valid: market=${market.marketItems.length}, foods=${foods.foods.length}, eatAnims=${foods.eatingAnimations.length}, aff=${life.affectionAnimations.length}, sleep=${life.bedSleepAnimations.length}`);

// 3. Zero Raw Unicode Emojis Check
console.log('\n[3/6] Checking zero raw Unicode emojis across UI, Stage, Lang & Data...');
const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}]/gu;
const scanTargets = [
  'assets/ui/settings.html',
  'assets/stage/stage.html',
  'assets/stage/stage.js',
  'assets/stage/eating_engine.js',
  'assets/stage/life_animations.js',
  'assets/stage/toys_engine.js',
  'assets/stage/weather_engine.js',
  'assets/stage/custom_clip_player.js',
  'assets/stage/data_loader.js',
  'assets/stage/i18n.js',
  'assets/lang/tr.json',
  'assets/lang/en.json',
  'assets/data/foods.json',
  'assets/data/market.json',
  'assets/data/life_animations.json',
  'assets/data/quotes_tr.json',
  'assets/data/quotes_en.json',
];
let emojiHits = 0;
for (const rel of scanTargets) {
  const txt = fs.readFileSync(path.join(root, rel), 'utf8');
  const m = txt.match(emojiRe);
  if (m && m.length) {
    fail(`Raw emoji found in ${rel}: ${[...new Set(m)].join(' ')}`);
    emojiHits += m.length;
  }
}
if (emojiHits === 0) ok(`0 raw emojis across ${scanTargets.length} files`);

// 4. ES Module Transitive Import Graph (stage.html & settings.html)
console.log('\n[4/6] Checking transitive ES module import graph...');
const importMap = {
  'three': 'assets/stage/lib/three.module.js',
  'three/examples/jsm/loaders/GLTFLoader.js': 'assets/stage/lib/GLTFLoader.js',
  '@pixiv/three-vrm': 'assets/stage/lib/three-vrm.module.js',
  '@pixiv/three-vrm-animation': 'assets/stage/lib/three-vrm-animation.module.js',
};
const visited = new Set();
function checkImports(fileRel, allowImportMap) {
  if (visited.has(fileRel)) return;
  visited.add(fileRel);
  const full = path.join(root, fileRel);
  if (!fs.existsSync(full)) { fail(`Missing module: ${fileRel}`); return; }
  const txt = fs.readFileSync(full, 'utf8');
  for (const m of txt.matchAll(/(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)) {
    const spec = m[1].split('?')[0];
    let targetRel = null;
    if (spec.startsWith('/')) {
      targetRel = path.posix.join('assets', spec.slice(1));
    } else if (spec.startsWith('.')) {
      targetRel = path.posix.normalize(path.posix.join(path.posix.dirname(fileRel), spec));
    } else if (allowImportMap && importMap[spec]) {
      targetRel = importMap[spec];
    } else {
      fail(`Bare import '${spec}' in ${fileRel} (importmap allowed=${allowImportMap})`);
      continue;
    }
    if (!fs.existsSync(path.join(root, targetRel))) {
      fail(`Broken import '${spec}' in ${fileRel} -> ${targetRel} not found`);
    } else {
      checkImports(targetRel, allowImportMap);
    }
  }
}
checkImports('assets/stage/stage.js', true);
visited.clear();
checkImports('assets/ui/settings.html', false);
for (const f of fs.readdirSync(path.join(root, 'assets/stage')).filter((x) => x.endsWith('.js'))) {
  try {
    execFileSync(process.execPath, ['--input-type=module', '--check'], {
      input: fs.readFileSync(path.join(root, 'assets/stage', f), 'utf8'),
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch (err) {
    fail(`ES module syntax error in assets/stage/${f}: ${err.stderr?.toString() || err.message}`);
  }
}
ok('Both stage.html and settings.html ES module graphs & syntax verified cleanly');

// 5. 114 Characters Parity + Models + Thumbnails + Legacy atlas.png Cleanup
console.log('\n[5/6] Checking character registry, models, thumbnails, quotes & legacy 2D cleanup...');
const { CHARACTER_LIST, CHARACTER_SPECS } = await import(new URL('../assets/stage/characters.js', import.meta.url));
const charIds = CHARACTER_LIST.map((c) => c.id);
const appCpp = fs.readFileSync(path.join(root, 'src/app.cpp'), 'utf8');
// Registry grew to 148 with the v4.1 glamour batch; keep in sync with characters.js.
const EXPECTED_CHARACTERS = 148;
if (charIds.length !== EXPECTED_CHARACTERS) fail(`Expected ${EXPECTED_CHARACTERS} characters, found ${charIds.length}`);
for (const c of CHARACTER_LIST) {
  const id = c.id;
  if (!appCpp.includes(`L"${id}"`)) fail(`Character '${id}' missing in src/app.cpp`);
  if (!qTr.characters?.[id]?.length) fail(`Character '${id}' missing in quotes_tr.json`);
  if (!qEn.characters?.[id]?.length) fail(`Character '${id}' missing in quotes_en.json`);
  const spec = CHARACTER_SPECS[id];
  if (!spec?.file || !fs.existsSync(path.join(root, 'assets/models', spec.file))) {
    fail(`Character '${id}' missing model file: ${spec?.file}`);
  }
  const thumbDir = c.thumb || id;
  if (!fs.existsSync(path.join(root, 'assets/atlases', thumbDir, 'thumb.png'))) {
    fail(`Character '${id}' missing thumb.png in assets/atlases/${thumbDir}`);
  }
}
let legacyAtlases = 0;
for (const d of fs.readdirSync(path.join(root, 'assets/atlases'), { withFileTypes: true })) {
  if (d.isDirectory() && fs.existsSync(path.join(root, 'assets/atlases', d.name, 'atlas.png'))) {
    legacyAtlases++;
  }
}
if (legacyAtlases > 0) fail(`${legacyAtlases} unused legacy atlas.png files still present!`);
else ok(`${charIds.length} characters verified across C++/JS/TR/EN quotes + 0 legacy atlas.png`);

// 6. SoraMate Branding & Icon Check
console.log('\n[6/6] Checking SoraMate branding & icon pack...');
for (const reqFile of ['assets/icon.ico', 'assets/icon.png', 'assets/stage/custom_clip_player.js', 'setup.nsi', 'build.bat']) {
  if (!fs.existsSync(path.join(root, reqFile))) fail(`Required file missing: ${reqFile}`);
}
if (!fs.readFileSync(path.join(root, 'src/app.manifest'), 'utf8').includes('PerMonitorV2')) {
  fail('src/app.manifest missing PerMonitorV2 DPI awareness');
}
ok('SoraMate icon pack, PerMonitorV2 manifest & release files verified');

console.log(`\n=== Result: ${failures === 0 ? 'ALL CHECKS PASSED (0 failures)' : `${failures} FAILURE(S)`} ===`);
process.exit(failures === 0 ? 0 : 1);
