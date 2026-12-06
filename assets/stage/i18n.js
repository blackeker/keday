// ============================================================================
// SoraMate Multi-Language i18n Engine
// Loads language packs from /lang/languages.json and /lang/<code>.json.
// Add new languages anytime by dropping /lang/de.json, /lang/ja.json, etc.
// ============================================================================

let availableLanguages = [
  { code: 'tr', name: 'Türkçe', native: 'Türkçe' },
  { code: 'en', name: 'English', native: 'English' },
];
let currentLang = 'tr';
let activeDict = {};
let fallbackDict = {};
const langCache = new Map();

async function fetchJsonSafe(url) {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function loadDict(code) {
  const safeCode = String(code || 'tr').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'tr';
  if (langCache.has(safeCode)) return langCache.get(safeCode);
  const d = await fetchJsonSafe(`/lang/${safeCode}.json`);
  if (d && typeof d === 'object') {
    langCache.set(safeCode, d);
    return d;
  }
  return null;
}

// Initialize language registry & default Turkish fallback at module load
const reg = await fetchJsonSafe('/lang/languages.json');
if (Array.isArray(reg?.languages) && reg.languages.length > 0) {
  availableLanguages = reg.languages;
}
fallbackDict = (await loadDict('tr')) || {};
activeDict = fallbackDict;

export function getAvailableLanguages() {
  return availableLanguages;
}

export function getLanguage() {
  return currentLang;
}

export async function setLanguage(code) {
  const safe = String(code || 'tr').replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'tr';
  const dict = await loadDict(safe);
  if (dict) {
    currentLang = safe;
    activeDict = dict;
  } else {
    currentLang = 'tr';
    activeDict = fallbackDict;
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = currentLang;
  }
  return currentLang;
}

export function t(key, params = null) {
  let str = activeDict[key] ?? fallbackDict[key] ?? key;
  if (params && typeof params === 'object') {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v ?? ''));
    }
  }
  return str;
}

export function applyI18nToDom(root = document) {
  if (!root) return;
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.dataset.i18n;
    if (k) el.textContent = t(k);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const k = el.dataset.i18nPlaceholder;
    if (k) el.setAttribute('placeholder', t(k));
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const k = el.dataset.i18nTitle;
    if (k) el.setAttribute('title', t(k));
  });
}
