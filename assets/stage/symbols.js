// ============================================================================
// SoraMate Custom Vector Symbol Library (Zero Raw Unicode Emojis!)
// Bespoke anime-studio dual-tone SVG icons shared by Settings UI & 3D Stage.
// Usage:
//   import { renderIcon, renderRichText, createParticleNode } from './symbols.js?v=38';
//   renderIcon('coin', { size: 16 })
//   renderRichText('Harika bir gun! :sparkle: +5 :coin:')
// ============================================================================

const SVG_ATTR = 'viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"';

export const ICONS = {
  // ── Core Brand & UI ───────────────────────────────────────────
  soramate_logo: `<svg ${SVG_ATTR}>
    <defs>
      <linearGradient id="smOrb" x1="3" y1="4" x2="21" y2="21" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#f9a8d4"/>
        <stop offset="52%" stop-color="#c4b5fd"/>
        <stop offset="100%" stop-color="#7dd3fc"/>
      </linearGradient>
    </defs>
    <path d="M5.6 10.2L6.6 5.2c.2-.9 1.3-1.2 2-.6l3 2.5h.8l3-2.5c.7-.6 1.8-.3 2 .6l1 5" fill="url(#smOrb)" opacity=".88" stroke="#fff" stroke-width="1"/>
    <circle cx="12" cy="13.2" r="7.4" fill="url(#smOrb)" stroke="#fff" stroke-width="1.2"/>
    <path d="M12 16.4l-.8-.7C9.4 14.1 8.5 13.1 8.5 11.9c0-1 .8-1.7 1.7-1.7.6 0 1.2.3 1.5.8h.6c.3-.5.9-.8 1.5-.8 1 0 1.7.7 1.7 1.7 0 1.2-.9 2.2-2.7 3.8l-.8.7z" fill="#fff" opacity=".92"/>
    <path d="M19.8 3l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6.6-1.6z" fill="#e0f2fe"/>
  </svg>`,

  camera: `<svg ${SVG_ATTR}>
    <rect x="3" y="6.8" width="18" height="13" rx="3.2" fill="#38bdf8" stroke="#bae6fd" stroke-width="1.3"/>
    <path d="M8.5 6.8l1.2-2.2h4.6l1.2 2.2" fill="#7dd3fc" stroke="#bae6fd" stroke-width="1.2"/>
    <circle cx="12" cy="13.3" r="3.6" fill="#0f172a" stroke="#f9a8d4" stroke-width="1.5"/>
    <circle cx="11" cy="12.2" r="1.1" fill="#fff" opacity=".85"/>
  </svg>`,

  paw: `<svg ${SVG_ATTR}>
    <ellipse cx="6.2" cy="9.2" rx="2.1" ry="2.8" transform="rotate(-18 6.2 9.2)" fill="#fff"/>
    <ellipse cx="10.2" cy="6.6" rx="2.0" ry="2.7" transform="rotate(-6 10.2 6.6)" fill="#fff"/>
    <ellipse cx="14.5" cy="6.8" rx="2.0" ry="2.7" transform="rotate(8 14.5 6.8)" fill="#fff"/>
    <ellipse cx="18.1" cy="9.6" rx="2.0" ry="2.7" transform="rotate(20 18.1 9.6)" fill="#fff"/>
    <path d="M7.3 15.8c0-2.6 2.1-4.6 4.7-4.6s4.7 2 4.7 4.6c0 1.9-1.3 3.1-2.9 3.1-.8 0-1.3-.3-1.8-.3s-1 .3-1.8.3c-1.6 0-2.9-1.2-2.9-3.1z" fill="#fff"/>
  </svg>`,

  coin: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="9.5" fill="#f59e0b" stroke="#fef08a" stroke-width="1.6"/>
    <circle cx="12" cy="12" r="6.8" fill="#fbbf24" stroke="#b45309" stroke-width="1.1"/>
    <path d="M12 7.4l1.2 2.9 3.1.3-2.3 2 0.7 3-2.7-1.6-2.7 1.6.7-3-2.3-2 3.1-.3L12 7.4z" fill="#fef9c3"/>
  </svg>`,

  heart: `<svg ${SVG_ATTR}>
    <path d="M12 20.4l-1.4-1.3C5.4 14.5 2.5 11.8 2.5 8.4 2.5 5.7 4.6 3.6 7.3 3.6c1.6 0 3.1.8 4.1 2.1h1.2c1-1.3 2.5-2.1 4.1-2.1 2.7 0 4.8 2.1 4.8 4.8 0 3.4-2.9 6.1-8.1 10.7L12 20.4z" fill="#ff4d8d" stroke="#ffd1e3" stroke-width="1.2"/>
    <path d="M6.8 6.8c.7-.6 1.7-.7 2.4-.2" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".75"/>
  </svg>`,

  heart_spark: `<svg ${SVG_ATTR}>
    <path d="M10.5 19.6l-1.2-1.1C5 14.7 2.5 12.4 2.5 9.5c0-2.3 1.8-4.1 4.1-4.1 1.4 0 2.7.7 3.5 1.8h.8c.8-1.1 2.1-1.8 3.5-1.8 2.3 0 4.1 1.8 4.1 4.1 0 2.9-2.5 5.2-6.8 9L10.5 19.6z" fill="#fb7185" stroke="#ffe4e6" stroke-width="1.1"/>
    <path d="M18.6 3.2l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8.8-2.1z" fill="#fde047"/>
  </svg>`,

  sparkle: `<svg ${SVG_ATTR}>
    <path d="M12 2.4l2.1 6.5 6.5 2.1-6.5 2.1L12 19.6l-2.1-6.5-6.5-2.1 6.5-2.1L12 2.4z" fill="#fde047" stroke="#fffbeb" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M18.8 15.2l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8z" fill="#c084fc"/>
  </svg>`,

  star: `<svg ${SVG_ATTR}>
    <path d="M12 2.8l2.7 5.7 6.3.8-4.6 4.4 1.1 6.2L12 16.9l-5.5 3 1.1-6.2L3 9.3l6.3-.8L12 2.8z" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.2" stroke-linejoin="round"/>
  </svg>`,

  shop: `<svg ${SVG_ATTR}>
    <path d="M4.5 9.2h15l-1.2 10.6a1.8 1.8 0 0 1-1.8 1.6h-9a1.8 1.8 0 0 1-1.8-1.6L4.5 9.2z" fill="#f59e0b" stroke="#fef08a" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M8.5 9.2V7a3.5 3.5 0 0 1 7 0v2.2" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="9.2" cy="13.2" r="1" fill="#fffbeb"/>
    <circle cx="14.8" cy="13.2" r="1" fill="#fffbeb"/>
  </svg>`,

  kitchen: `<svg ${SVG_ATTR}>
    <path d="M4 15.5a8 8 0 0 1 16 0H4z" fill="#f472b6" stroke="#fbcfe8" stroke-width="1.3"/>
    <circle cx="12" cy="6.4" r="1.4" fill="#fde047"/>
    <rect x="2.8" y="15.5" width="18.4" height="2.8" rx="1.4" fill="#e2e8f0"/>
    <path d="M7.8 11.4c.9-1.2 2.3-1.9 4.2-1.9" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".7"/>
  </svg>`,

  quests: `<svg ${SVG_ATTR}>
    <rect x="5" y="3.5" width="14" height="17.5" rx="2.5" fill="#6366f1" stroke="#c7d2fe" stroke-width="1.3"/>
    <rect x="9" y="2.2" width="6" height="3" rx="1.2" fill="#e0e7ff"/>
    <path d="M8.2 10.4l1.4 1.4 2.8-2.8M8.2 15.2l1.4 1.4 2.8-2.8" stroke="#34d399" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M13.8 10.5h3M13.8 15.3h3" stroke="#e0e7ff" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,

  calendar: `<svg ${SVG_ATTR}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.6" fill="#3b82f6" stroke="#bfdbfe" stroke-width="1.3"/>
    <path d="M3.5 9.5h17" stroke="#dbeafe" stroke-width="1.3"/>
    <path d="M8 3.2v3.2M16 3.2v3.2" stroke="#93c5fd" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="8.5" cy="13.5" r="1.2" fill="#fde047"/>
    <circle cx="12" cy="13.5" r="1.2" fill="#fff"/>
    <circle cx="15.5" cy="13.5" r="1.2" fill="#fff"/>
    <circle cx="8.5" cy="17" r="1.2" fill="#fff"/>
    <circle cx="12" cy="17" r="1.2" fill="#34d399"/>
  </svg>`,

  trophy: `<svg ${SVG_ATTR}>
    <path d="M7 4.2h10v5.5a5 5 0 0 1-10 0V4.2z" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.3"/>
    <path d="M7 6.2H4.2a1.8 1.8 0 0 0 0 3.6c.7 1.3 1.7 1.9 2.8 1.9M17 6.2h2.8a1.8 1.8 0 0 1 0 3.6c-.7 1.3-1.7 1.9-2.8 1.9" stroke="#f59e0b" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M12 14.8v3.6M8.5 20h7" stroke="#fde68a" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  target: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="8.8" fill="#ef4444" stroke="#fecaca" stroke-width="1.2"/>
    <circle cx="12" cy="12" r="5.5" fill="#fff"/>
    <circle cx="12" cy="12" r="2.6" fill="#ef4444"/>
  </svg>`,

  check: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="9" fill="#10b981" stroke="#a7f3d0" stroke-width="1.3"/>
    <path d="M8.2 12.2l2.6 2.6 5.2-5.4" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  lock: `<svg ${SVG_ATTR}>
    <rect x="5.2" y="10.5" width="13.6" height="9.8" rx="2.4" fill="#64748b" stroke="#cbd5e1" stroke-width="1.3"/>
    <path d="M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9" stroke="#cbd5e1" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="12" cy="15.2" r="1.4" fill="#f8fafc"/>
  </svg>`,

  sword: `<svg ${SVG_ATTR}>
    <path d="M5 19l5.5-5.5M19 5l-7.5 7.5" stroke="#e2e8f0" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M14.2 5.2L19 5l-.2 4.8-6.4 6.4-4.6-4.6 6.4-6.4z" fill="#fb7185" stroke="#ffe4e6" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M6.2 13.4l4.4 4.4" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  impact: `<svg ${SVG_ATTR}>
    <path d="M12 2.2l2.2 5.4 5.8-2.2-2.2 5.8 4.4 3.4-5.6 1.2.4 5.6-4.6-3.6-4.8 3.2.8-5.4-5.4-1.6 4.4-3.6-1.8-5.6 5.4 2.4L12 2.2z" fill="#f97316" stroke="#fef08a" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="2.7" fill="#fffbeb"/>
  </svg>`,

  settings: `<svg ${SVG_ATTR}>
    <path d="M12 3l1.6 2.1 2.6-.5.8 2.5 2.4 1.2-.6 2.6 1.5 2.1-1.5 2.1.6 2.6-2.4 1.2-.8 2.5-2.6-.5L12 21l-1.6-2.1-2.6.5-.8-2.5-2.4-1.2.6-2.6L3.7 13l1.5-2.1-.6-2.6L7 7.1l.8-2.5 2.6.5L12 3z" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="3.4" fill="#1e293b" stroke="#e2e8f0" stroke-width="1.3"/>
  </svg>`,

  gamepad: `<svg ${SVG_ATTR}>
    <path d="M6.8 8.2h10.4a4.5 4.5 0 0 1 4.4 5.3l-.7 3.3a2.6 2.6 0 0 1-4.3 1.4l-2-1.8H9.4l-2 1.8a2.6 2.6 0 0 1-4.3-1.4l-.7-3.3a4.5 4.5 0 0 1 4.4-5.3z" fill="#6366f1" stroke="#c7d2fe" stroke-width="1.2"/>
    <path d="M7.5 11.6v3.2M5.9 13.2h3.2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="15.8" cy="12.2" r="1.05" fill="#fde047"/>
    <circle cx="17.8" cy="14" r="1.05" fill="#fb7185"/>
  </svg>`,

  dice: `<svg ${SVG_ATTR}>
    <rect x="4" y="4" width="16" height="16" rx="3.4" fill="#a855f7" stroke="#f3e8ff" stroke-width="1.3"/>
    <circle cx="8.8" cy="8.8" r="1.4" fill="#fff"/>
    <circle cx="15.2" cy="8.8" r="1.4" fill="#fff"/>
    <circle cx="12" cy="12" r="1.4" fill="#fde047"/>
    <circle cx="8.8" cy="15.2" r="1.4" fill="#fff"/>
    <circle cx="15.2" cy="15.2" r="1.4" fill="#fff"/>
  </svg>`,

  lightbulb: `<svg ${SVG_ATTR}>
    <path d="M12 3.2a6.4 6.4 0 0 0-3.6 11.7c.6.5 1 1.2 1 2v.6h5.2v-.6c0-.8.4-1.5 1-2A6.4 6.4 0 0 0 12 3.2z" fill="#fde047" stroke="#fef9c3" stroke-width="1.2"/>
    <path d="M9.6 20h4.8" stroke="#94a3b8" stroke-width="1.9" stroke-linecap="round"/>
  </svg>`,

  plus: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="9" fill="rgba(255,255,255,0.18)" stroke="#fff" stroke-width="1.4"/>
    <path d="M12 7.5v9M7.5 12h9" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  // ── Categories & Themes ───────────────────────────────────────
  flame: `<svg ${SVG_ATTR}>
    <path d="M12.3 2.5c.8 3.6-2.8 5.2-2.8 8.3 0 1.4.8 2.4 2 2.7-.2-1.8 1.2-3 2.3-4.1 2.2 1.8 3.7 4.2 3.7 6.8a5.5 5.5 0 0 1-11 0c0-3.6 2.5-6.6 5.8-13.7z" fill="#f97316" stroke="#fed7aa" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M12 19.6a2.6 2.6 0 0 0 2.6-2.6c0-1.4-1.1-2.5-2.3-3.4-.9 1.1-1.9 2-1.9 3.4A2.6 2.6 0 0 0 12 19.6z" fill="#fde047"/>
  </svg>`,

  ribbon: `<svg ${SVG_ATTR}>
    <path d="M12 11.5L5.2 6.8A2.2 2.2 0 0 0 3 9v5.4a2.2 2.2 0 0 0 2.2 2.2L12 12.2l6.8 4.4a2.2 2.2 0 0 0 2.2-2.2V9a2.2 2.2 0 0 0-2.2-2.2L12 11.5z" fill="#f472b6" stroke="#fbcfe8" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="12" cy="11.8" r="2.3" fill="#ff4d8d" stroke="#fff" stroke-width="1.1"/>
  </svg>`,

  cat: `<svg ${SVG_ATTR}>
    <path d="M5.2 9.8L6.5 4.4l4.1 3.1h2.8l4.1-3.1 1.3 5.4a7 7 0 0 1-13.6 0z" fill="#fb923c" stroke="#fed7aa" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M5.2 10.6c0 4.8 3 8.4 6.8 8.4s6.8-3.6 6.8-8.4" fill="#fb923c"/>
    <circle cx="9.4" cy="12.2" r="1.1" fill="#1e293b"/>
    <circle cx="14.6" cy="12.2" r="1.1" fill="#1e293b"/>
    <path d="M11 14.2h2l-1 1.2-1-1.2z" fill="#ff4d8d"/>
  </svg>`,

  sun: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="4.8" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.3"/>
    <path d="M12 2.8v2.3M12 18.9v2.3M2.8 12h2.3M18.9 12h2.3M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M18.5 5.5l-1.6 1.6M7.1 16.9l-1.6 1.6" stroke="#fde047" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  retro: `<svg ${SVG_ATTR}>
    <rect x="3.5" y="5" width="17" height="14" rx="2.4" fill="#b45309" stroke="#fde68a" stroke-width="1.3"/>
    <path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M16.5 9.5h4M3.5 14.5h4M16.5 14.5h4" stroke="#fde68a" stroke-width="1.2"/>
    <circle cx="12" cy="12" r="2.2" fill="#fef3c7"/>
  </svg>`,

  neon: `<svg ${SVG_ATTR}>
    <path d="M12 3l8.2 14.8H3.8L12 3z" fill="rgba(168,85,247,0.32)" stroke="#38bdf8" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M12 7.8l4.8 8.6H7.2L12 7.8z" fill="#ec4899" opacity=".85"/>
  </svg>`,

  crystal: `<svg ${SVG_ATTR}>
    <path d="M7 4.5h10l4 5.5-9 10.5L3 10l4-5.5z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M3 10h18M7 4.5L9.5 10 12 20.5 14.5 10 17 4.5" stroke="#bae6fd" stroke-width="1.1"/>
  </svg>`,

  moon: `<svg ${SVG_ATTR}>
    <path d="M15.4 3.6a8.2 8.2 0 1 0 5 14.3 7.2 7.2 0 0 1-5-14.3z" fill="#a78bfa" stroke="#ede9fe" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M17.8 5.2l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6.6-1.5z" fill="#fde047"/>
  </svg>`,

  zzz: `<svg ${SVG_ATTR}>
    <path d="M5.5 13h5l-5 5.2h5.2" stroke="#c4b5fd" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M12.2 6h6.2l-6.2 6.5h6.4" stroke="#a78bfa" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  bed: `<svg ${SVG_ATTR}>
    <path d="M3.5 18.5V8.5M20.5 18.5v-5.2a2.5 2.5 0 0 0-2.5-2.5H9.5v5.2" stroke="#f472b6" stroke-width="1.8" stroke-linecap="round"/>
    <rect x="3.5" y="13.5" width="17" height="3.2" rx="1.2" fill="#818cf8" stroke="#e0e7ff" stroke-width="1.1"/>
    <rect x="5" y="10.2" width="4.2" height="2.8" rx="1.2" fill="#fbcfe8"/>
  </svg>`,

  // ── Market Luxury Items & Auras ───────────────────────────────
  sakura: `<svg ${SVG_ATTR}>
    <g fill="#f9a8d4" stroke="#fdf2f8" stroke-width=".9">
      <ellipse cx="12" cy="6.6" rx="2.7" ry="4"/>
      <ellipse cx="17.1" cy="10.3" rx="2.7" ry="4" transform="rotate(72 17.1 10.3)"/>
      <ellipse cx="15.2" cy="16.4" rx="2.7" ry="4" transform="rotate(144 15.2 16.4)"/>
      <ellipse cx="8.8" cy="16.4" rx="2.7" ry="4" transform="rotate(216 8.8 16.4)"/>
      <ellipse cx="6.9" cy="10.3" rx="2.7" ry="4" transform="rotate(288 6.9 10.3)"/>
    </g>
    <circle cx="12" cy="12" r="2.2" fill="#fde047"/>
  </svg>`,

  lightning: `<svg ${SVG_ATTR}>
    <path d="M13.5 2.6L5.5 13h5.4l-1.4 8.4L18.5 11h-5.4l.4-8.4z" fill="#38bdf8" stroke="#fef08a" stroke-width="1.3" stroke-linejoin="round"/>
  </svg>`,

  snowflake: `<svg ${SVG_ATTR}>
    <path d="M12 2.8v18.4M4 7.4l16 9.2M20 7.4L4 16.6" stroke="#7dd3fc" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M9.6 4.8L12 7l2.4-2.2M9.6 19.2L12 17l2.4 2.2M5.2 10.2l2.6-.7-.8-2.6M18.8 13.8l-2.6.7.8 2.6" stroke="#e0f2fe" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="2.1" fill="#bae6fd"/>
  </svg>`,

  crown: `<svg ${SVG_ATTR}>
    <path d="M3.5 17.5L5 7.8l4.5 3.6L12 5.4l2.5 6 4.5-3.6 1.5 9.7H3.5z" fill="#fbbf24" stroke="#fef3c7" stroke-width="1.2" stroke-linejoin="round"/>
    <rect x="4" y="17.5" width="16" height="2.4" rx="1" fill="#d97706"/>
    <circle cx="12" cy="13.5" r="1.4" fill="#ff4d8d"/>
  </svg>`,

  halo: `<svg ${SVG_ATTR}>
    <ellipse cx="12" cy="12" rx="8.5" ry="3.8" stroke="#fde047" stroke-width="2.6" fill="none"/>
    <ellipse cx="12" cy="12" rx="8.5" ry="3.8" stroke="#fffbeb" stroke-width="1" fill="none"/>
    <path d="M12 4.2l.7 1.7 1.7.7-1.7.7-.7 1.7-.7-1.7-1.7-.7 1.7-.7.7-1.7z" fill="#fef08a"/>
  </svg>`,

  // ── Affection & Sleep Custom Symbols ──────────────────────────
  hand_pat: `<svg ${SVG_ATTR}>
    <path d="M5.5 13.5c0-3.2 2.4-5.5 6.5-5.5 3.8 0 6.5 2 6.5 4.8 0 1.6-1 2.7-2.6 2.7H8.2a2.7 2.7 0 0 1-2.7-2z" fill="#fda4af" stroke="#ffe4e6" stroke-width="1.2"/>
    <path d="M12 3.2l.8 1.6 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3.8-1.6z" fill="#fde047"/>
  </svg>`,

  kiss: `<svg ${SVG_ATTR}>
    <path d="M3.5 12.2c2.2-3.4 5.5-4 8.5-1.8 3-2.2 6.3-1.6 8.5 1.8-2.4 3.8-5.6 5.4-8.5 5.4s-6.1-1.6-8.5-5.4z" fill="#f43f5e" stroke="#fecdd3" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M5.5 12.2c2.2.8 4.4.8 6.5 0 2.1.8 4.3.8 6.5 0" stroke="#ffe4e6" stroke-width="1.2" stroke-linecap="round"/>
  </svg>`,

  blush: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="8.6" fill="#fecdd3" stroke="#fff1f2" stroke-width="1.2"/>
    <ellipse cx="7.6" cy="13.5" rx="2.1" ry="1.2" fill="#fb7185"/>
    <ellipse cx="16.4" cy="13.5" rx="2.1" ry="1.2" fill="#fb7185"/>
    <path d="M8.5 10.2c.6-.7 1.4-.7 2 0M13.5 10.2c.6-.7 1.4-.7 2 0M10.4 15.2c.9.7 2.3.7 3.2 0" stroke="#881337" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`,

  hug: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="8.4" fill="#fb923c" stroke="#ffedd5" stroke-width="1.2"/>
    <path d="M7.5 15.2c1.4 1.6 7.6 1.6 9 0" stroke="#fff7ed" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="9.2" cy="10.2" r="1.2" fill="#431407"/>
    <circle cx="14.8" cy="10.2" r="1.2" fill="#431407"/>
  </svg>`,

  cushion: `<svg ${SVG_ATTR}>
    <rect x="4.2" y="4.2" width="15.6" height="15.6" rx="4.2" fill="#ec4899" stroke="#fbcfe8" stroke-width="1.3"/>
    <path d="M12 16.4l-.8-.7C8.4 13.2 7 11.8 7 10.1a2.6 2.6 0 0 1 4.6-1.6h.8a2.6 2.6 0 0 1 4.6 1.6c0 1.7-1.4 3.1-4.2 5.6l-.8.7z" fill="#fff1f2"/>
  </svg>`,

  dress: `<svg ${SVG_ATTR}>
    <path d="M9 4.5l3 2.2 3-2.2 1.2 4.5-1.8 2L18 19.5H6l3.6-8.5-1.8-2L9 4.5z" fill="#a855f7" stroke="#f3e8ff" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M9.6 11h4.8" stroke="#fde047" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,

  pompom: `<svg ${SVG_ATTR}>
    <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" stroke="#f472b6" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M8.5 3.8l7 16.4M15.5 3.8l-7 16.4M3.8 8.5l16.4 7M20.2 8.5l-16.4 7" stroke="#fde047" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="12" cy="12" r="3" fill="#fff"/>
  </svg>`,

  rose: `<svg ${SVG_ATTR}>
    <path d="M12 20.5v-7.5" stroke="#22c55e" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M12 16.8c2.2-.2 3.8-1.4 4.2-3.2-1.9.1-3.4 1.1-4.2 3.2z" fill="#4ade80"/>
    <circle cx="12" cy="8.8" r="4.6" fill="#e11d48" stroke="#fecdd3" stroke-width="1.1"/>
    <path d="M10.4 8.6a1.8 1.8 0 0 1 3.2 0c0 1.2-1.6 1.8-2.4 1.2" stroke="#ffe4e6" stroke-width="1.2" stroke-linecap="round"/>
  </svg>`,

  pillow: `<svg ${SVG_ATTR}>
    <rect x="3.5" y="7.2" width="17" height="9.6" rx="4.5" fill="#f9a8d4" stroke="#fdf2f8" stroke-width="1.3"/>
    <path d="M7.5 10.4c1.6.8 7.4.8 9 0" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".75"/>
  </svg>`,

  cycle: `<svg ${SVG_ATTR}>
    <path d="M6.5 9.5a6.5 6.5 0 0 1 11-2.2M17.5 14.5a6.5 6.5 0 0 1-11 2.2" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
    <path d="M15.6 7.5h2.6V4.9M8.4 16.5H5.8v2.6" stroke="#bae6fd" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  blanket: `<svg ${SVG_ATTR}>
    <path d="M4.5 6.5h15v11.5a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V6.5z" fill="#818cf8" stroke="#e0e7ff" stroke-width="1.2"/>
    <path d="M4.5 10.5h15M9.5 10.5v9.5M14.5 10.5v9.5" stroke="#c7d2fe" stroke-width="1.1"/>
  </svg>`,

  sunrise: `<svg ${SVG_ATTR}>
    <path d="M3 17.5h18" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M6.8 17.5a5.2 5.2 0 0 1 10.4 0" fill="#fb923c" stroke="#fef3c7" stroke-width="1.2"/>
    <path d="M12 6.5v2.5M6.4 9.6l1.7 1.7M17.6 9.6l-1.7 1.7" stroke="#fde047" stroke-width="1.7" stroke-linecap="round"/>
  </svg>`,

  gift: `<svg ${SVG_ATTR}>
    <rect x="4.5" y="9.5" width="15" height="10.5" rx="2" fill="#f43f5e" stroke="#fecdd3" stroke-width="1.2"/>
    <rect x="3.5" y="7" width="17" height="3.2" rx="1.2" fill="#fb7185"/>
    <path d="M12 7v13" stroke="#fde047" stroke-width="2.2"/>
    <path d="M12 7c-1.8-2.8-4.8-2.4-4.2-.2.4 1.3 2.3 1.2 4.2.2zm0 0c1.8-2.8 4.8-2.4 4.2-.2-.4 1.3-2.3 1.2-4.2.2z" fill="#fde047"/>
  </svg>`,

  drop: `<svg ${SVG_ATTR}>
    <path d="M12 3.2c2.8 4.4 6 8.2 6 11.6a6 6 0 1 1-12 0c0-3.4 3.2-7.2 6-11.6z" fill="#ef4444" stroke="#fecaca" stroke-width="1.2"/>
  </svg>`,

  // ── 24 Gourmet Foods Custom Vector Icons ──────────────────────
  ramen: `<svg ${SVG_ATTR}>
    <path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0z" fill="#dc2626" stroke="#fecaca" stroke-width="1.2"/>
    <ellipse cx="12" cy="11.5" rx="8.2" ry="2.2" fill="#fbbf24"/>
    <path d="M8 6.5l11-2.5M8.5 8.5l10.8-1.4" stroke="#fde68a" stroke-width="1.5" stroke-linecap="round"/>
    <circle cx="9.2" cy="11.2" r="1.4" fill="#fffbeb"/>
  </svg>`,

  sushi: `<svg ${SVG_ATTR}>
    <rect x="3.5" y="13.5" width="17" height="4.2" rx="1.6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.1"/>
    <path d="M4.2 13.5c1-4 4.2-6 7.8-6s6.8 2 7.8 6H4.2z" fill="#fb7185" stroke="#ffe4e6" stroke-width="1.1"/>
    <path d="M7.5 9.8l2 3.2M11.5 8.4l1.8 4.6M15.2 9.4l1.4 3.6" stroke="#fff1f2" stroke-width="1.2" stroke-linecap="round"/>
  </svg>`,

  onigiri: `<svg ${SVG_ATTR}>
    <path d="M12 4.2L20 18.2a1.8 1.8 0 0 1-1.6 2.6H5.6A1.8 1.8 0 0 1 4 18.2L12 4.2z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2" stroke-linejoin="round"/>
    <rect x="8.5" y="14.2" width="7" height="6.4" rx="1" fill="#1e293b"/>
  </svg>`,

  dango: `<svg ${SVG_ATTR}>
    <path d="M6 19L18.5 6.5" stroke="#d97706" stroke-width="1.8" stroke-linecap="round"/>
    <circle cx="15.8" cy="8.2" r="3" fill="#f9a8d4" stroke="#fff" stroke-width="1"/>
    <circle cx="12" cy="12" r="3" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1"/>
    <circle cx="8.2" cy="15.8" r="3" fill="#86efac" stroke="#fff" stroke-width="1"/>
  </svg>`,

  taiyaki: `<svg ${SVG_ATTR}>
    <path d="M4 12.5c2.2-4.6 7-5.8 11.4-4 1.6.6 2.8 1.8 3.6 3.5l2-2.2v6.4l-2-2.2c-.8 1.7-2 2.9-3.6 3.5-4.4 1.8-9.2.6-11.4-5z" fill="#d97706" stroke="#fde68a" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="8.2" cy="11.2" r="1.1" fill="#451a03"/>
  </svg>`,

  takoyaki: `<svg ${SVG_ATTR}>
    <path d="M3.5 15.5h17l-2.2 4H5.7l-2.2-4z" fill="#b45309" stroke="#fde68a" stroke-width="1.1"/>
    <circle cx="8.2" cy="12.4" r="3.1" fill="#f59e0b" stroke="#fef3c7" stroke-width="1"/>
    <circle cx="15.8" cy="12.4" r="3.1" fill="#f59e0b" stroke="#fef3c7" stroke-width="1"/>
    <circle cx="12" cy="10.2" r="3.1" fill="#d97706" stroke="#fef3c7" stroke-width="1"/>
  </svg>`,

  bento: `<svg ${SVG_ATTR}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2.4" fill="#1e293b" stroke="#f43f5e" stroke-width="1.5"/>
    <rect x="5.3" y="7.3" width="6.2" height="9.4" rx="1.2" fill="#f8fafc"/>
    <circle cx="8.4" cy="12" r="1.5" fill="#ef4444"/>
    <rect x="13" y="7.3" width="5.7" height="4.2" rx="1" fill="#fbbf24"/>
    <rect x="13" y="12.5" width="5.7" height="4.2" rx="1" fill="#4ade80"/>
  </svg>`,

  curry: `<svg ${SVG_ATTR}>
    <ellipse cx="12" cy="13.5" rx="9" ry="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.2"/>
    <path d="M12 8.2a8.2 5.2 0 0 1 0 10.6V8.2z" fill="#b45309"/>
    <circle cx="15.4" cy="12.8" r="1.2" fill="#fb923c"/>
    <circle cx="14.2" cy="15.6" r="1" fill="#fde047"/>
  </svg>`,

  cake: `<svg ${SVG_ATTR}>
    <path d="M4.2 12.2L12 6.8l7.8 5.4v6.6H4.2v-6.6z" fill="#fffbeb" stroke="#fde68a" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M4.2 14.5h15.6" stroke="#fb7185" stroke-width="2.2"/>
    <circle cx="12" cy="6.6" r="2.3" fill="#ef4444"/>
  </svg>`,

  donut: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="8.2" fill="#f472b6" stroke="#fbcfe8" stroke-width="1.2"/>
    <circle cx="12" cy="12" r="3" fill="#1b2036"/>
    <path d="M8.5 7.5l1.2 1M15.4 8.2l-.9 1.2M16.2 14.8l-1.4-.4M7.8 14.6l1.3-.7" stroke="#fde047" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`,

  ice_cream: `<svg ${SVG_ATTR}>
    <path d="M8 12.5h8l-4 8.5-4-8.5z" fill="#d97706" stroke="#fde68a" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="9.2" cy="10.2" r="3.2" fill="#f9a8d4"/>
    <circle cx="14.8" cy="10.2" r="3.2" fill="#86efac"/>
    <circle cx="12" cy="6.8" r="3.2" fill="#fffbeb"/>
  </svg>`,

  parfait: `<svg ${SVG_ATTR}>
    <path d="M6.8 8.2h10.4l-2 9.2H8.8l-2-9.2z" fill="#fbcfe8" stroke="#fff" stroke-width="1.2"/>
    <path d="M12 17.4v3M8.8 20.4h6.4" stroke="#e2e8f0" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="12" cy="6.4" r="2.6" fill="#fff1f2"/>
    <circle cx="14.5" cy="5.8" r="1.4" fill="#ef4444"/>
  </svg>`,

  macaron: `<svg ${SVG_ATTR}>
    <rect x="4.2" y="6.8" width="15.6" height="4.2" rx="2.1" fill="#f472b6"/>
    <rect x="4.8" y="11" width="14.4" height="2.4" rx="1.1" fill="#fff1f2"/>
    <rect x="4.2" y="13.4" width="15.6" height="4.2" rx="2.1" fill="#f472b6"/>
  </svg>`,

  chocolate: `<svg ${SVG_ATTR}>
    <rect x="5.5" y="4" width="13" height="16" rx="2" fill="#78350f" stroke="#fbbf24" stroke-width="1.3"/>
    <path d="M5.5 9.2h13M5.5 14.5h13M12 4v16" stroke="#b45309" stroke-width="1.2"/>
  </svg>`,

  pudding: `<svg ${SVG_ATTR}>
    <path d="M6.5 10.5l1.6-4.2h7.8l1.6 4.2 1.2 6.5H5.3l1.2-6.5z" fill="#fde047" stroke="#fef9c3" stroke-width="1.1"/>
    <path d="M8.1 6.3h7.8l1.1 3c-1.8 1.2-3.4-.6-5 .6-1.6-1.2-3.2.6-5-.6l1.1-3z" fill="#92400e"/>
    <path d="M3.8 17.5h16.4" stroke="#e2e8f0" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  pizza: `<svg ${SVG_ATTR}>
    <path d="M12 3.8L20 19.2a14 14 0 0 1-16 0L12 3.8z" fill="#fbbf24" stroke="#d97706" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="11.2" cy="11.5" r="1.5" fill="#ef4444"/>
    <circle cx="14.4" cy="15.2" r="1.4" fill="#ef4444"/>
    <circle cx="9.2" cy="15.6" r="1.2" fill="#ef4444"/>
  </svg>`,

  burger: `<svg ${SVG_ATTR}>
    <path d="M4.5 11.2a7.5 5.4 0 0 1 15 0H4.5z" fill="#f59e0b" stroke="#fde68a" stroke-width="1.1"/>
    <rect x="4" y="11.5" width="16" height="2" rx="1" fill="#4ade80"/>
    <rect x="4.5" y="13.5" width="15" height="2.4" rx="1" fill="#78350f"/>
    <rect x="4.5" y="16" width="15" height="2.6" rx="1.3" fill="#d97706"/>
  </svg>`,

  doner: `<svg ${SVG_ATTR}>
    <path d="M6.5 17.5L15.2 5.2a2.6 2.6 0 0 1 4.2 3.1L10.7 20.5a2.6 2.6 0 0 1-4.2-3z" fill="#fde68a" stroke="#d97706" stroke-width="1.2"/>
    <path d="M14.2 6.8l3.6 2.6" stroke="#ef4444" stroke-width="2" stroke-linecap="round"/>
    <path d="M12.2 9.8l3.6 2.6" stroke="#22c55e" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  lahmacun: `<svg ${SVG_ATTR}>
    <ellipse cx="12" cy="12.5" rx="8.8" ry="6.4" fill="#d97706" stroke="#fde68a" stroke-width="1.3"/>
    <ellipse cx="12" cy="12.5" rx="6.6" ry="4.5" fill="#b91c1c"/>
    <circle cx="9.5" cy="11.8" r="1" fill="#4ade80"/>
    <circle cx="14.5" cy="13.2" r="1" fill="#4ade80"/>
    <circle cx="12.2" cy="12.4" r="1.2" fill="#fde047"/>
  </svg>`,

  baklava: `<svg ${SVG_ATTR}>
    <path d="M12 4.5L20 12l-8 7.5L4 12l8-7.5z" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M12 7.8L16.5 12 12 16.2 7.5 12 12 7.8z" fill="#22c55e"/>
  </svg>`,

  boba_tea: `<svg ${SVG_ATTR}>
    <path d="M12 3.2l1.6 5.3" stroke="#f472b6" stroke-width="2" stroke-linecap="round"/>
    <path d="M6.8 8.5h10.4l-1.3 11.2a1.4 1.4 0 0 1-1.4 1.2H9.5a1.4 1.4 0 0 1-1.4-1.2L6.8 8.5z" fill="#fed7aa" stroke="#fff7ed" stroke-width="1.2"/>
    <circle cx="9.8" cy="17.8" r="1.1" fill="#292524"/>
    <circle cx="12.3" cy="18.2" r="1.1" fill="#292524"/>
    <circle cx="14.4" cy="17.4" r="1.1" fill="#292524"/>
  </svg>`,

  milk: `<svg ${SVG_ATTR}>
    <path d="M7.5 8.5l4.5-4 4.5 4v11a1.5 1.5 0 0 1-1.5 1.5H9a1.5 1.5 0 0 1-1.5-1.5v-11z" fill="#fbcfe8" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="12" cy="14.2" r="2.2" fill="#f43f5e"/>
  </svg>`,

  matcha: `<svg ${SVG_ATTR}>
    <path d="M5 10.5h12v5a5.5 5.5 0 0 1-5.5 5.5h-1A5.5 5.5 0 0 1 5 15.5v-5z" fill="#4ade80" stroke="#dcfce7" stroke-width="1.2"/>
    <path d="M17 11.8h1.8a2.2 2.2 0 0 1 0 4.4H17" stroke="#dcfce7" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M9 7.2c0-1.2 1-1.8 1-2.8M13 7.2c0-1.2 1-1.8 1-2.8" stroke="#bbf7d0" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`,

  watermelon: `<svg ${SVG_ATTR}>
    <path d="M4.2 14.5a8.5 8.5 0 0 0 15.6 0L12 5.2l-7.8 9.3z" fill="#22c55e" stroke="#dcfce7" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M6.2 13.6a6.4 6.4 0 0 0 11.6 0L12 6.8l-5.8 6.8z" fill="#f43f5e"/>
    <circle cx="10.4" cy="12.5" r=".9" fill="#1e293b"/>
    <circle cx="13.6" cy="12.5" r=".9" fill="#1e293b"/>
    <circle cx="12" cy="10.4" r=".9" fill="#1e293b"/>
  </svg>`,

  feast: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="7.2" fill="#f8fafc" stroke="#fbbf24" stroke-width="1.6"/>
    <circle cx="12" cy="12" r="4.2" fill="#fde68a"/>
    <path d="M3.2 6.5v11M20.8 6.5v11" stroke="#cbd5e1" stroke-width="1.7" stroke-linecap="round"/>
  </svg>`,

  // ── New Studio Icons (Toys, Focus, Weather, Atelier, Bond, JSON, i18n) ──
  globe: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="8.8" fill="#38bdf8" fill-opacity=".22" stroke="#38bdf8" stroke-width="1.5"/>
    <ellipse cx="12" cy="12" rx="4.2" ry="8.6" stroke="#7dd3fc" stroke-width="1.3"/>
    <path d="M3.5 9.2h17M3.5 14.8h17" stroke="#bae6fd" stroke-width="1.2"/>
  </svg>`,

  timer: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="13.2" r="7.6" fill="#f43f5e" fill-opacity=".2" stroke="#fb7185" stroke-width="1.6"/>
    <path d="M9.5 3.4h5M12 3.4v2.2M12 13.2V9.2M12 13.2l2.8 1.8" stroke="#fde047" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  palette: `<svg ${SVG_ATTR}>
    <path d="M12 3.4a8.6 8.6 0 1 0 0 17.2h1.2a2.2 2.2 0 0 0 1.6-3.7c-.6-.6-.2-1.7.7-1.7h1.4A4.6 4.6 0 0 0 21 10.7C21 6.7 16.9 3.4 12 3.4z" fill="#a855f7" fill-opacity=".25" stroke="#c084fc" stroke-width="1.4"/>
    <circle cx="8" cy="10.2" r="1.4" fill="#fb7185"/>
    <circle cx="11.5" cy="7.6" r="1.4" fill="#fde047"/>
    <circle cx="15.4" cy="9.4" r="1.4" fill="#38bdf8"/>
    <circle cx="7.8" cy="14.2" r="1.3" fill="#4ade80"/>
  </svg>`,

  cloud_sun: `<svg ${SVG_ATTR}>
    <circle cx="15.8" cy="8.4" r="3.4" fill="#fbbf24"/>
    <path d="M6.6 18.2h10.2a3.6 3.6 0 0 0 .6-7.1 5 5 0 0 0-9.6-1A3.7 3.7 0 0 0 6.6 18.2z" fill="#e2e8f0" stroke="#fff" stroke-width="1.1"/>
  </svg>`,

  rain: `<svg ${SVG_ATTR}>
    <path d="M6.2 14.4h11a3.4 3.4 0 0 0 .5-6.7 4.8 4.8 0 0 0-9.2-.9 3.5 3.5 0 0 0-2.3 7.6z" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.1"/>
    <path d="M8.5 16.8l-1.2 3M12.5 16.8l-1.2 3M16.5 16.8l-1.2 3" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  storm: `<svg ${SVG_ATTR}>
    <path d="M6.2 13.6h11a3.4 3.4 0 0 0 .5-6.7 4.8 4.8 0 0 0-9.2-.9 3.5 3.5 0 0 0-2.3 7.6z" fill="#475569" stroke="#cbd5e1" stroke-width="1.1"/>
    <path d="M13 13.5l-2.8 4.2h2.6l-1.4 3.5 4.2-5h-2.6l1.2-2.7z" fill="#fde047"/>
  </svg>`,

  yarn: `<svg ${SVG_ATTR}>
    <circle cx="11.5" cy="12" r="7.5" fill="#ec4899" stroke="#fbcfe8" stroke-width="1.3"/>
    <path d="M6.4 8.2c3.2 1 6.5 3.6 8.4 7.6M5.2 12.6c3.8-.8 7.8.4 11.4 2.8M9.5 5.2c2.6 2.8 4.4 6.5 4.4 11.4" stroke="#fdf2f8" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M18.2 15.8c1.6.4 2.4 1.6 1.8 3.2" stroke="#f472b6" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,

  laser: `<svg ${SVG_ATTR}>
    <circle cx="12" cy="12" r="7.2" fill="#ef4444" fill-opacity=".24"/>
    <circle cx="12" cy="12" r="3.6" fill="#ef4444" stroke="#fecaca" stroke-width="1.2"/>
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" stroke="#f87171" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`,

  mouse: `<svg ${SVG_ATTR}>
    <ellipse cx="11.6" cy="13.8" rx="6.6" ry="4.4" fill="#cbd5e1" stroke="#f8fafc" stroke-width="1.2"/>
    <circle cx="8" cy="9.2" r="2.5" fill="#f9a8d4" stroke="#f8fafc" stroke-width="1.1"/>
    <circle cx="13.2" cy="9.2" r="2.5" fill="#f9a8d4" stroke="#f8fafc" stroke-width="1.1"/>
    <circle cx="7.4" cy="13.2" r=".9" fill="#1e293b"/>
    <path d="M18 14.5c2.2 0 3-1.8 2.2-3.2" stroke="#f472b6" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`,

  water: `<svg ${SVG_ATTR}>
    <path d="M4.2 12.5h15.6l-1.6 6.2a2 2 0 0 1-1.9 1.5H7.7a2 2 0 0 1-1.9-1.5l-1.6-6.2z" fill="#e2e8f0" stroke="#fff" stroke-width="1.1"/>
    <ellipse cx="12" cy="12.5" rx="7.6" ry="2.4" fill="#38bdf8" stroke="#bae6fd" stroke-width="1.1"/>
  </svg>`,

  code: `<svg ${SVG_ATTR}>
    <path d="M8.5 7.2L3.8 12l4.7 4.8M15.5 7.2L20.2 12l-4.7 4.8M13.4 5.5l-2.8 13" stroke="#38bdf8" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  bond: `<svg ${SVG_ATTR}>
    <path d="M12 20.2l-1.3-1.2C5.8 14.6 3 12 3 8.8 3 6.2 5 4.2 7.6 4.2c1.5 0 2.9.7 3.9 1.9h1c1-1.2 2.4-1.9 3.9-1.9 2.6 0 4.6 2 4.6 4.6 0 3.2-2.8 5.8-7.7 10.2L12 20.2z" fill="#ec4899" stroke="#fbcfe8" stroke-width="1.2"/>
    <path d="M12 8.2l.9 2 2.2.2-1.7 1.4.5 2.1L12 12.8l-1.9 1.1.5-2.1-1.7-1.4 2.2-.2.9-2z" fill="#fde047"/>
  </svg>`,

  camera: `<svg ${SVG_ATTR}>
    <rect x="3.5" y="7" width="17" height="12.2" rx="2.6" fill="#6366f1" fill-opacity=".28" stroke="#a5b4fc" stroke-width="1.4"/>
    <path d="M8.5 7l1.2-2.4h4.6L15.5 7" stroke="#c7d2fe" stroke-width="1.4" stroke-linejoin="round"/>
    <circle cx="12" cy="13.2" r="3.2" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.2"/>
  </svg>`,

  play: `<svg ${SVG_ATTR}>
    <path d="M7.5 5.2L19 12 7.5 18.8V5.2z" fill="#34d399" stroke="#a7f3d0" stroke-width="1.2" stroke-linejoin="round"/>
  </svg>`,

  pause: `<svg ${SVG_ATTR}>
    <rect x="6.5" y="5.5" width="4" height="13" rx="1.2" fill="#fbbf24"/>
    <rect x="13.5" y="5.5" width="4" height="13" rx="1.2" fill="#fbbf24"/>
  </svg>`,

  reset: `<svg ${SVG_ATTR}>
    <path d="M5.5 11.5a6.8 6.8 0 1 1 1.6 4.8" stroke="#cbd5e1" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M5.5 6.8v4.8h4.8" stroke="#cbd5e1" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  save: `<svg ${SVG_ATTR}>
    <path d="M5 4.2h11.5L19.8 7.5V19a1.4 1.4 0 0 1-1.4 1.4H5.6A1.4 1.4 0 0 1 4.2 19V5.6A1.4 1.4 0 0 1 5.6 4.2z" fill="#10b981" fill-opacity=".25" stroke="#34d399" stroke-width="1.4"/>
    <rect x="7.5" y="4.2" width="7.5" height="5" rx=".8" fill="#a7f3d0"/>
    <rect x="7.5" y="13" width="9" height="6.8" rx="1" fill="#34d399"/>
  </svg>`,

  wing: `<svg ${SVG_ATTR}>
    <path d="M4 17.5C4.5 9.5 10.5 5 19.5 4.5c-1.8 4.2-4.6 7.4-8.2 9.4 2.4-.2 4.6-.8 6.2-1.8-2.2 3.8-6.4 6-13.5 5.4z" fill="#fde68a" stroke="#fffbeb" stroke-width="1.2" stroke-linejoin="round"/>
  </svg>`,

  mask: `<svg ${SVG_ATTR}>
    <path d="M5.5 8.5L7.5 4l3.5 3h2l3.5-3 2 4.5c.6 5.2-2.6 10-6.5 11.2-3.9-1.2-7.1-6-6.5-11.2z" fill="#f8fafc" stroke="#fda4af" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M8.5 11.4l2.2.8-2.2.8M15.5 11.4l-2.2.8 2.2.8" stroke="#e11d48" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  upload: `<svg ${SVG_ATTR}>
    <path d="M12 15.8V5.2M7.8 9.2L12 5l4.2 4.2" stroke="#38bdf8" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M4.5 16.5v2.2a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-2.2" stroke="#bae6fd" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`,
};

// Map legacy emojis or short tokens to our custom SVG icon keys
const LEGACY_TO_ICON = {
  '♥': 'heart', '❤': 'heart', '💕': 'heart_spark', '💖': 'heart_spark', '💗': 'heart_spark',
  '💜': 'heart', '💙': 'heart', '🤍': 'heart', '🫶': 'heart_spark',
  '🪙': 'coin', '✨': 'sparkle', '🌟': 'star', '⭐': 'star',
  '🌸': 'sakura', '⚡': 'lightning', '🔥': 'flame', '❄': 'snowflake', '❄️': 'snowflake',
  '👑': 'crown', '😇': 'halo', '🛏': 'bed', '🛏️': 'bed',
  '🌙': 'moon', '💤': 'zzz', '😴': 'zzz', '☀': 'sun', '☀️': 'sun', '🌅': 'sunrise',
  '🎁': 'gift', '🏆': 'trophy', '🎉': 'pompom', '💥': 'impact', '⚔': 'sword', '⚔️': 'sword',
  '🩸': 'drop', '💧': 'drop', '🐾': 'paw', '🐱': 'cat', '🎀': 'ribbon', '💐': 'rose',
  '💋': 'kiss', '😳': 'blush', '🤗': 'hug', '🥰': 'cushion', '👗': 'dress', '🫳': 'hand_pat',
  '🧸': 'pillow', '🔄': 'cycle', '🛌': 'blanket', '🥱': 'moon', '🍰': 'cake',
  '🍜': 'ramen', '🍣': 'sushi', '🍙': 'onigiri', '🍡': 'dango', '🥞': 'taiyaki',
  '🐙': 'takoyaki', '🍱': 'bento', '🍛': 'curry', '🍩': 'donut', '🍦': 'ice_cream',
  '🍨': 'parfait', '🧁': 'macaron', '🍫': 'chocolate', '🍮': 'pudding', '🍕': 'pizza',
  '🍔': 'burger', '🥙': 'doner', '🫓': 'lahmacun', '🍯': 'baklava', '🧋': 'boba_tea',
  '🥛': 'milk', '🍵': 'matcha', '🍉': 'watermelon', '🍓': 'milk', '🍋': 'lahmacun',
  '🎮': 'gamepad', '🎲': 'dice', '💡': 'lightbulb', '🛒': 'shop', '📋': 'quests',
  '⚙': 'settings', '⚙️': 'settings', '✅': 'check', '🎯': 'target', '🔒': 'lock',
  '📅': 'calendar', '🍽': 'feast', '🍽️': 'feast', '🎞': 'retro', '🎞️': 'retro',
  '🌆': 'neon', '💎': 'crystal', '😋': 'sparkle', '✌': 'sparkle',
};

export function resolveIconKey(raw, fallback = 'sparkle') {
  if (!raw) return fallback;
  const key = String(raw).trim();
  if (ICONS[key]) return key;
  if (LEGACY_TO_ICON[key]) return LEGACY_TO_ICON[key];
  const stripped = key.replace(/\uFE0F/g, '');
  if (LEGACY_TO_ICON[stripped]) return LEGACY_TO_ICON[stripped];
  return fallback;
}

export function renderIcon(rawKey, { size = 16, cls = '' } = {}) {
  const key = resolveIconKey(rawKey, 'sparkle');
  const svg = ICONS[key] || ICONS.sparkle;
  const s = Number(size) || 16;
  const extra = cls ? ` ${cls}` : '';
  return `<span class="k-ico${extra}" style="width:${s}px;height:${s}px;display:inline-flex;align-items:center;justify-content:center;vertical-align:-0.18em;flex-shrink:0;">${svg}</span>`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Safely converts plain text containing `:icon_name:` tokens (or any legacy emojis)
// into escaped HTML with crisp inline Keday SVG symbols.
const LEGACY_EMOJI_KEYS = Object.keys(LEGACY_TO_ICON)
  .sort((a, b) => b.length - a.length)
  .map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const RICH_TOKEN_RE = new RegExp(`(:([a-z0-9_]+):|${LEGACY_EMOJI_KEYS.join('|')})`, 'g');

export function renderRichText(text, iconSize = 13) {
  const raw = String(text ?? '');
  let out = '';
  let lastIdx = 0;
  RICH_TOKEN_RE.lastIndex = 0;
  let m;
  while ((m = RICH_TOKEN_RE.exec(raw)) !== null) {
    if (m.index > lastIdx) {
      out += escapeHtml(raw.slice(lastIdx, m.index));
    }
    if (m[2]) {
      out += ICONS[m[2]] ? renderIcon(m[2], { size: iconSize }) : escapeHtml(m[0]);
    } else {
      out += renderIcon(m[1], { size: iconSize });
    }
    lastIdx = RICH_TOKEN_RE.lastIndex;
  }
  if (lastIdx < raw.length) {
    out += escapeHtml(raw.slice(lastIdx));
  }
  return out;
}

// Strips raw legacy emojis / `:token:` markup when plain text is required (e.g. <option>)
export function stripSymbols(text) {
  return String(text ?? '')
    .replace(RICH_TOKEN_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function createParticleNode(rawSymbol, size = 20) {
  const el = document.createElement('div');
  el.className = 'particle';
  el.innerHTML = renderIcon(rawSymbol, { size });
  return el;
}
