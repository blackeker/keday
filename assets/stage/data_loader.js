// ============================================================================
// SoraMate Editable JSON Data Loader
// Dynamically loads user-editable catalogs from /data/*.json with seamless
// TR/EN localization fallback (pickLocalized) so users can customize items
// without editing JavaScript or C++ code.
// ============================================================================

async function loadJsonSafe(url, fallback) {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return fallback;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && typeof data === 'object') return data;
  } catch (err) {
    console.warn(`[SoraMateData] Failed to load ${url}, using fallback:`, err);
  }
  return fallback;
}

const FALLBACK_MARKET = {
  marketItems: [
    { idx: 0, id: 'sakura_aura', bit: 1, price: 120, slot: 'aura', val: 1, rarity: 'Epik', rarity_en: 'Epic', icon: 'sakura', name: 'Dökülen Sakura Aurası', name_en: 'Falling Sakura Aura', desc: 'Etrafında sürekli pembe kiraz çiçekleri süzülür', desc_en: 'Soft pink cherry blossom petals drift around your companion' },
    { idx: 1, id: 'lightning_aura', bit: 2, price: 150, slot: 'aura', val: 2, rarity: 'Epik', rarity_en: 'Epic', icon: 'lightning', name: 'Yıldırım Elektrik Aurası', name_en: 'Thunderstorm Electric Aura', desc: 'Çevresinde mavi-altın şimşek kıvılcımları çakar', desc_en: 'Electric cyan-gold lightning arcs crackle around your companion' },
    { idx: 2, id: 'crimson_flame_aura', bit: 4, price: 180, slot: 'aura', val: 3, rarity: 'Efsanevi', rarity_en: 'Legendary', icon: 'flame', name: 'Kızıl İblis Alevi Aurası', name_en: 'Crimson Flame Aura', desc: 'Yükselen kızıl-altın kor küreleri ve ateş halesi', desc_en: 'Rising crimson-gold embers and radiant fire ring' },
    { idx: 3, id: 'crystal_snow_aura', bit: 8, price: 140, slot: 'aura', val: 4, rarity: 'Epik', rarity_en: 'Epic', icon: 'snowflake', name: 'Kristal Kar Aurası', name_en: 'Crystal Snow Aura', desc: 'Zarifçe süzülen 3D buz kristalleri ve kar taneleri', desc_en: 'Delicate 3D ice crystals and glowing snowflakes drift gracefully' },
    { idx: 4, id: 'golden_idol_aura', bit: 16, price: 200, slot: 'aura', val: 5, rarity: 'Efsanevi', rarity_en: 'Legendary', icon: 'star', name: 'Altın İdol Yıldız Aurası', name_en: 'Golden Idol Starlight Aura', desc: 'Yörüngede dönen parıltılı altın yıldızlar', desc_en: 'Orbiting golden starlight sparkles fit for a stage idol' },
    { idx: 5, id: 'royal_crown', bit: 32, price: 160, slot: 'gear', val: 1, rarity: 'Epik', rarity_en: 'Epic', icon: 'crown', name: 'Kraliyet Elmas Tacı', name_en: 'Royal Diamond Crown', desc: 'Başında parlayan mücevherli 3D altın taç', desc_en: 'A jeweled 3D golden crown shining atop their head' },
    { idx: 6, id: 'angel_halo', bit: 64, price: 175, slot: 'gear', val: 2, rarity: 'Epik', rarity_en: 'Epic', icon: 'halo', name: 'Kutsal Melek Halesi', name_en: 'Celestial Angel Halo', desc: 'Başının üzerinde süzülen ışıklı altın hale', desc_en: 'A luminous golden halo floating serenely overhead' },
    { idx: 7, id: 'royal_bed', bit: 128, price: 220, slot: 'bed', val: 1, rarity: 'Efsanevi', rarity_en: 'Legendary', icon: 'bed', name: 'Kraliyet Lüks Yatak Seti', name_en: 'Royal Luxury Bed Suite', desc: 'Uyku yatağını altın işlemeli kadife yatağa yükseltir', desc_en: 'Upgrades the 3D sleep bed into a gold-trimmed royal velvet suite' },
  ],
};

const FALLBACK_FOODS = {
  foods: [
    { idx: 0, id: 'ramen', price: 45, icon: 'ramen', name: 'Tonkotsu Ramen', name_en: 'Tonkotsu Ramen', cat: 'Japon Mutfağı', cat_en: 'Japanese Cuisine', hot: true, group: 'bowl', meshPreset: 'ramen', bubble: 'İtadakimasu~! Sıcak ramen gibisi yok! :ramen:', bubble_en: 'Itadakimasu~! Nothing beats hot ramen! :ramen:' },
  ],
  eatingAnimations: [
    { idx: 0, id: 'twohand_eager_chomp', group: 'twohand', posture: 'stand', mode: 'twohand', tempo: 6.8, sway: 0.12, flair: 'none', label: '01 • İştahlı Çift El Isırık', label_en: '01 • Eager Two-Hand Chomp' },
  ],
};

const FALLBACK_LIFE = {
  affectionAnimations: [
    { idx: 0, id: 'headpat_melt', motionPreset: 0, icon: 'hand_pat', label: '01 • Baş Okşama Keyfi', label_en: '01 • Headpat Bliss Melt', bubble: 'Mmm~ Başımın okşanmasına bayılıyorum~ :heart:', bubble_en: 'Mmm~ I love getting headpats so much~ :heart:' },
  ],
  bedSleepAnimations: [
    { idx: 0, id: 'side_curl', posePreset: 0, icon: 'moon', label: '01 • Yastığa Sarılıp Yan Kıvrılma', label_en: '01 • Cozy Side Pillow Curl', bubble: 'İyi geceler... Uyandırana kadar mışıl mışıl~ :moon:', bubble_en: 'Good night... Sleeping soundly until you wake me~ :moon:' },
  ],
  moodSleepBubbles: {
    happy: 'Harika bir gün oldu~ Keyifle dinleniyorum! :heart_spark: :moon:',
    tired: 'Biraz yoruldum... Yorganın altında ısınacağım~ :moon:',
    normal: 'İyi geceler... Uyandırana kadar mışıl mışıl~ :zzz:',
  },
  moodSleepBubbles_en: {
    happy: 'Such a wonderful day~ Resting with a full heart! :heart_spark: :moon:',
    tired: 'A bit sleepy... Getting cozy under the blanket~ :moon:',
    normal: 'Good night... Sleeping peacefully until you wake me~ :zzz:',
  },
};

export const MARKET_ITEMS = [];
export const FOOD_CATALOG = [];
export const FOOD_PRICES = [];
export const EATING_ANIMATIONS = [];
export const AFFECTION_ANIMATIONS = [];
export const BED_SLEEP_ANIMATIONS = [];
export const MOOD_SLEEP_BUBBLES = { ...FALLBACK_LIFE.moodSleepBubbles };
export const MOOD_SLEEP_BUBBLES_EN = { ...FALLBACK_LIFE.moodSleepBubbles_en };

export function pickLocalized(item, field, lang = 'tr') {
  if (!item || typeof item !== 'object') return '';
  const code = String(lang || 'tr').toLowerCase();
  if (code !== 'tr') {
    const loc = item[`${field}_${code}`] || item.i18n?.[code]?.[field];
    if (typeof loc === 'string' && loc.length > 0) return loc;
  }
  return item[field] || '';
}

export function getMoodSleepBubble(mood = 'normal', lang = 'tr') {
  const code = String(lang || 'tr').toLowerCase();
  if (code === 'en' && MOOD_SLEEP_BUBBLES_EN[mood]) return MOOD_SLEEP_BUBBLES_EN[mood];
  return MOOD_SLEEP_BUBBLES[mood] || MOOD_SLEEP_BUBBLES.normal || '';
}

function normalizeList(arr, fallbackArr) {
  const src = (Array.isArray(arr) && arr.length > 0) ? arr : fallbackArr;
  return src.map((item, i) => ({
    ...item,
    idx: typeof item.idx === 'number' ? item.idx : i,
  }));
}

function replaceArrayInPlace(target, nextItems) {
  target.length = 0;
  for (const item of nextItems) target.push(item);
}

export async function reloadGameData() {
  const [marketData, foodsData, lifeData] = await Promise.all([
    loadJsonSafe('/data/market.json', FALLBACK_MARKET),
    loadJsonSafe('/data/foods.json', FALLBACK_FOODS),
    loadJsonSafe('/data/life_animations.json', FALLBACK_LIFE),
  ]);

  replaceArrayInPlace(MARKET_ITEMS, normalizeList(marketData?.marketItems, FALLBACK_MARKET.marketItems).map((it, i) => ({
    ...it,
    bit: typeof it.bit === 'number' ? it.bit : (1 << Math.min(30, i)),
    price: Math.max(0, Number(it.price) || 0),
    icon: it.icon || it.emoji || 'sparkle',
  })));

  replaceArrayInPlace(FOOD_CATALOG, normalizeList(foodsData?.foods, FALLBACK_FOODS.foods).map((f) => ({
    ...f,
    price: Math.max(0, Number(f.price) || 30),
    icon: f.icon || f.emoji || 'feast',
    meshPreset: f.meshPreset || f.id || 'ramen',
    modelUrl: f.modelUrl || '',
    modelScale: Number(f.modelScale) || 1.0,
  })));

  replaceArrayInPlace(FOOD_PRICES, FOOD_CATALOG.map((f) => f.price));

  replaceArrayInPlace(EATING_ANIMATIONS, normalizeList(foodsData?.eatingAnimations, FALLBACK_FOODS.eatingAnimations).map((a) => ({
    ...a,
    clipUrl: a.clipUrl || '',
  })));

  replaceArrayInPlace(AFFECTION_ANIMATIONS, normalizeList(lifeData?.affectionAnimations, FALLBACK_LIFE.affectionAnimations).map((a, i) => ({
    ...a,
    icon: a.icon || a.emoji || 'heart_spark',
    motionPreset: typeof a.motionPreset === 'number' ? a.motionPreset : (i % 12),
    clipUrl: a.clipUrl || '',
  })));

  replaceArrayInPlace(BED_SLEEP_ANIMATIONS, normalizeList(lifeData?.bedSleepAnimations, FALLBACK_LIFE.bedSleepAnimations).map((s, i) => ({
    ...s,
    icon: s.icon || s.emoji || 'moon',
    posePreset: typeof s.posePreset === 'number' ? s.posePreset : (i % 8),
    clipUrl: s.clipUrl || '',
  })));

  Object.assign(MOOD_SLEEP_BUBBLES, FALLBACK_LIFE.moodSleepBubbles, lifeData?.moodSleepBubbles || {});
  Object.assign(MOOD_SLEEP_BUBBLES_EN, FALLBACK_LIFE.moodSleepBubbles_en, lifeData?.moodSleepBubbles_en || {});
}

await reloadGameData();
