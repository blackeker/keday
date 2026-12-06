// ============================================================================
// SoraMate Live Location Weather & Time-of-Day 3D Atmosphere Engine
// - Auto-detects user city/coordinates via keyless IP geolocation
// - Fetches live weather via Open-Meteo (no API key needed, 30-min cache)
// - Renders 3D Rain, Snow, Sakura Petals, Storm Lightning, Sunbeams & Starlight
// - Smoothly adjusts 4-point 3D studio lighting by time of day & live weather
// ============================================================================

const WEATHER_CACHE_KEY = 'keday_live_weather_v1';
const CACHE_TTL_MS = 30 * 60 * 1000;

function mapWmoCodeToKind(code, isDay) {
  const c = Number(code) || 0;
  if (c >= 95) return 'storm';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if (!isDay) return 'night';
  if (c <= 1) return 'sunny';
  return 'cloudy';
}

export function readCachedWeather() {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.ts === 'number') return parsed;
  } catch {}
  return null;
}

export async function fetchLiveWeatherInfo(force = false) {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  const cached = readCachedWeather();
  if (!force && cached && (Date.now() - cached.ts) < CACHE_TTL_MS) {
    return cached;
  }

  let lat = null, lon = null, city = '';
  const geoEndpoints = [
    { url: 'https://ipapi.co/json/', parse: (d) => ({ lat: d.latitude, lon: d.longitude, city: d.city || d.region || '' }) },
    { url: 'https://get.geojs.io/v1/ip/geo.json', parse: (d) => ({ lat: Number(d.latitude), lon: Number(d.longitude), city: d.city || d.country || '' }) },
  ];

  for (const ep of geoEndpoints) {
    try {
      const ctrl = new AbortController();
      const tid = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(ep.url, { signal: ctrl.signal });
      clearTimeout(tid);
      if (!res.ok) continue;
      const d = await res.json();
      const parsed = ep.parse(d);
      if (Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon)) {
        lat = parsed.lat;
        lon = parsed.lon;
        city = parsed.city || '';
        break;
      }
    } catch {}
  }

  if (lat === null || lon === null) return cached;

  try {
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 5500);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,weather_code,is_day&timezone=auto`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(tid);
    if (!res.ok) return cached;
    const data = await res.json();
    const cur = data?.current;
    if (!cur) return cached;
    const info = {
      ts: Date.now(),
      city: city || 'Local',
      temp: Math.round(Number(cur.temperature_2m) || 0),
      wmo: Number(cur.weather_code) || 0,
      isDay: cur.is_day !== 0,
      kind: mapWmoCodeToKind(cur.weather_code, cur.is_day !== 0),
    };
    try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(info)); } catch {}
    return info;
  } catch {
    return cached;
  }
}

export function createWeatherEngine({ THREE, scene }) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  // ── 1. Rain Drops (46 slanted glistening streaks) ─────────────
  const rainGroup = new THREE.Group();
  const rainMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.62 });
  const rainGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.14, 5);
  const rainDrops = [];
  for (let i = 0; i < 46; i++) {
    const m = new THREE.Mesh(rainGeo, rainMat);
    m.rotation.z = 0.16;
    const x = (Math.random() - 0.5) * 2.2;
    const y = Math.random() * 2.5;
    const z = (Math.random() - 0.5) * 1.4;
    m.position.set(x, y, z);
    rainGroup.add(m);
    rainDrops.push({ m, speed: 2.8 + Math.random() * 1.4 });
  }
  rainGroup.visible = false;
  root.add(rainGroup);

  // ── 2. Snowflakes (40 drifting crystals) ──────────────────────
  const snowGroup = new THREE.Group();
  const snowMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 });
  const snowGeo = new THREE.OctahedronGeometry(0.018, 0);
  const snowFlakes = [];
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(snowGeo, snowMat);
    m.position.set((Math.random() - 0.5) * 2.2, Math.random() * 2.5, (Math.random() - 0.5) * 1.4);
    snowGroup.add(m);
    snowFlakes.push({ m, speed: 0.38 + Math.random() * 0.35, phase: Math.random() * Math.PI * 2 });
  }
  snowGroup.visible = false;
  root.add(snowGroup);

  // ── 3. Sakura Petals (32 fluttering pink petals) ──────────────
  const sakuraGroup = new THREE.Group();
  const sakuraMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
  const sakuraGeo = new THREE.CircleGeometry(0.025, 6);
  const sakuraPetals = [];
  for (let i = 0; i < 32; i++) {
    const m = new THREE.Mesh(sakuraGeo, sakuraMat);
    m.scale.set(1.25, 0.72, 1);
    m.position.set((Math.random() - 0.5) * 2.3, Math.random() * 2.5, (Math.random() - 0.5) * 1.4);
    sakuraGroup.add(m);
    sakuraPetals.push({ m, speed: 0.42 + Math.random() * 0.35, phase: Math.random() * Math.PI * 2 });
  }
  sakuraGroup.visible = false;
  root.add(sakuraGroup);

  // ── 4. Sunbeams / Starlight Motes (24 gentle floating sparkles)
  const moteGroup = new THREE.Group();
  const moteMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.72 });
  const moteGeo = new THREE.OctahedronGeometry(0.014, 0);
  const motes = [];
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(moteGeo, moteMat);
    m.position.set((Math.random() - 0.5) * 2.1, 0.2 + Math.random() * 2.0, (Math.random() - 0.5) * 1.2);
    moteGroup.add(m);
    motes.push({ m, baseY: m.position.y, phase: Math.random() * Math.PI * 2 });
  }
  moteGroup.visible = false;
  root.add(moteGroup);

  const stormLight = new THREE.PointLight(0x93c5fd, 0, 5);
  stormLight.position.set(0.6, 2.4, 1.4);
  root.add(stormLight);

  let liveInfo = readCachedWeather();
  let fetchStarted = false;
  let flashTimer = 3.5;

  function refreshWeather(force = false) {
    fetchStarted = true;
    fetchLiveWeatherInfo(force).then((info) => {
      if (info) liveInfo = info;
    });
  }

  function resolveKind(weatherMode) {
    // 0=Auto(Location), 1=Off, 2=Sunny, 3=Rain, 4=Snow, 5=Sakura, 6=Storm, 7=Night
    if (weatherMode === 1) return 'off';
    if (weatherMode === 2) return 'sunny';
    if (weatherMode === 3) return 'rain';
    if (weatherMode === 4) return 'snow';
    if (weatherMode === 5) return 'sakura';
    if (weatherMode === 6) return 'storm';
    if (weatherMode === 7) return 'night';
    if (!fetchStarted) refreshWeather(false);
    if (liveInfo?.kind) return liveInfo.kind;
    const h = new Date().getHours();
    return (h >= 21 || h < 6) ? 'night' : 'sunny';
  }

  function getAtmosphereTint(weatherMode, timeLighting) {
    const kind = resolveKind(weatherMode);
    if (kind === 'rain' || kind === 'storm') return { key: 0xdbeafe, rim: 0x38bdf8, fill: 0x94a3b8 };
    if (kind === 'snow') return { key: 0xf0f9ff, rim: 0x7dd3fc, fill: 0xcffafe };
    if (kind === 'sakura') return { key: 0xfff1f2, rim: 0xf9a8d4, fill: 0xfde68a };
    if (kind === 'night') return { key: 0xdbeafe, rim: 0x818cf8, fill: 0x6366f1 };
    if (!timeLighting) return null;

    const h = new Date().getHours();
    if (h >= 6 && h < 10) return { key: 0xfff3d6, rim: 0xfde68a, fill: 0xfecdd3 };   // Morning gold
    if (h >= 17 && h < 20) return { key: 0xffd7b5, rim: 0xfb7185, fill: 0xfdba74 };  // Sunset amber
    if (h >= 20 || h < 6) return { key: 0xdbeafe, rim: 0x818cf8, fill: 0x93c5fd };   // Night moonlight
    return { key: 0xfff9f2, rim: 0x9ed8ff, fill: 0xffdff4 };                         // Crisp studio day
  }

  function update(dt, t, { weatherMode = 0, isFighting = false }) {
    const kind = isFighting ? 'off' : resolveKind(weatherMode);
    root.visible = kind !== 'off' && kind !== 'cloudy';
    rainGroup.visible = (kind === 'rain' || kind === 'storm');
    snowGroup.visible = (kind === 'snow');
    sakuraGroup.visible = (kind === 'sakura');
    moteGroup.visible = (kind === 'sunny' || kind === 'night');

    if (rainGroup.visible) {
      for (const d of rainDrops) {
        d.m.position.y -= d.speed * dt;
        d.m.position.x -= d.speed * 0.16 * dt;
        if (d.m.position.y < -0.1) {
          d.m.position.y = 2.4 + Math.random() * 0.4;
          d.m.position.x = (Math.random() - 0.4) * 2.3;
        }
      }
      if (kind === 'storm') {
        flashTimer -= dt;
        if (flashTimer <= 0) {
          flashTimer = 3.2 + Math.random() * 4.5;
          stormLight.intensity = 3.2;
        } else {
          stormLight.intensity = Math.max(0, stormLight.intensity - dt * 11.0);
        }
      } else {
        stormLight.intensity = 0;
      }
    } else {
      stormLight.intensity = 0;
    }

    if (snowGroup.visible) {
      for (const f of snowFlakes) {
        f.m.position.y -= f.speed * dt;
        f.m.position.x += Math.sin(t * 1.4 + f.phase) * 0.18 * dt;
        f.m.rotation.y += dt * 1.6;
        if (f.m.position.y < -0.05) {
          f.m.position.y = 2.4 + Math.random() * 0.3;
          f.m.position.x = (Math.random() - 0.5) * 2.2;
        }
      }
    }

    if (sakuraGroup.visible) {
      for (const p of sakuraPetals) {
        p.m.position.y -= p.speed * dt;
        p.m.position.x += (0.28 + Math.sin(t * 1.8 + p.phase) * 0.25) * dt;
        p.m.rotation.set(t * 1.5 + p.phase, t * 2.1, p.phase);
        if (p.m.position.y < -0.05 || p.m.position.x > 1.35) {
          p.m.position.y = 2.2 + Math.random() * 0.4;
          p.m.position.x = -1.2 + Math.random() * 1.6;
        }
      }
    }

    if (moteGroup.visible) {
      moteMat.color.setHex(kind === 'night' ? 0xc4b5fd : 0xfef08a);
      for (const q of motes) {
        q.m.position.y = q.baseY + Math.sin(t * 1.3 + q.phase) * 0.12;
        const sc = 0.65 + Math.abs(Math.sin(t * 2.2 + q.phase)) * 0.6;
        q.m.scale.setScalar(sc);
        q.m.rotation.y = t + q.phase;
      }
    }
  }

  return { update, refreshWeather, getAtmosphereTint };
}
