const WAVE = "M3 15 C 6 6, 9 6, 12 12 S 18 18, 21 9";

const svg = (body, viewBox = "0 0 24 24") =>
  `<svg viewBox="${viewBox}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const LINE_STYLE_ICONS = {
  ribbon: svg(`<path d="${WAVE}" stroke-width="5" opacity="0.9"/><path d="${WAVE}" stroke="var(--icon-core, #fff)" stroke-width="1"/>`),
  line: svg(`<path d="${WAVE}"/>`),
  beads: svg(`<circle cx="4" cy="13" r="1.8" fill="currentColor"/><circle cx="8" cy="8.5" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="16" cy="15" r="1.8" fill="currentColor"/><circle cx="20" cy="10" r="1.8" fill="currentColor"/>`),
  particles: svg(`<g fill="currentColor" stroke="none"><circle cx="4" cy="14" r="1"/><circle cx="6" cy="10" r="0.9"/><circle cx="8" cy="8" r="1.1"/><circle cx="10" cy="10.5" r="0.8"/><circle cx="12" cy="12" r="1.1"/><circle cx="14" cy="15.5" r="0.9"/><circle cx="16" cy="14" r="1"/><circle cx="18" cy="12" r="0.8"/><circle cx="20" cy="9" r="1.1"/><circle cx="9" cy="6.5" r="0.6"/><circle cx="15" cy="17" r="0.6"/></g>`),
  mirror: svg(`<path d="M3 12 C 6 5, 9 5, 12 9 S 18 10, 21 7"/><path d="M3 12 C 6 19, 9 19, 12 15 S 18 14, 21 17"/>`),
};

export const SECTION_ICONS = {
  presets: svg(`<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>`),
  look: svg(`<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.2-1.6-1.2-2.8 0-.9.7-1.5 1.6-1.5H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/><circle cx="15" cy="7" r="1.2" fill="currentColor"/>`),
  tune: svg(`<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>`),
  show: svg(`<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>`),
  subtitles: svg(`<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 11h4M13 11h4M7 15h6M15 15h2"/>`),
  camera: svg(`<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>`),
};

export const SLIDER_ICONS = {
  thickness: svg(`<path d="M4 7h16" stroke-width="1"/><path d="M4 12h16" stroke-width="2.4"/><path d="M4 17.5h16" stroke-width="4"/>`),
  scrollSpeed: svg(`<path d="M4 12h11M11 7l5 5-5 5M19 6v12"/>`),
  glow: svg(`<circle cx="12" cy="12" r="3.5" fill="currentColor"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>`),
  jaggedness: svg(`<path d="M3 15l3-6 3 6 3-6 3 6 3-6 3 6"/>`),
  pitchZoom: svg(`<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M10.5 8v5M8 10.5h5"/>`),
};

export const SWITCH_ICONS = {
  showGrid: svg(`<path d="M3 8h18M3 16h18M8 3v18M16 3v18" stroke-dasharray="2 2.5"/>`),
  showBeats: svg(`<path d="M3 19h18"/><path d="M6 15.5l1.8 3H4.2zM17 15.5l1.8 3h-3.6z" fill="currentColor"/><circle cx="11.5" cy="17" r="1.4" fill="currentColor"/>`),
  showPauses: svg(`<path d="M9 6v12M15 6v12" stroke-width="2.6"/>`),
  showRings: svg(`<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="6" opacity="0.7"/><circle cx="12" cy="12" r="9.5" opacity="0.4"/>`),
  showArrow: svg(`<path d="M5 18L18 6M10 6h8v8"/>`),
  showEmotionLabel: svg(`<path d="M4 5h16v10H9l-5 4z"/><path d="M9 9.5h.01M15 9.5h.01" stroke-width="2.6"/>`),
  showTension: svg(`<defs><linearGradient id="tensionIconGradient" x1="0" x2="1"><stop offset="0" stop-color="#9C928B"/><stop offset="1" stop-color="#FF6200"/></linearGradient></defs><rect x="3" y="9" width="18" height="6" rx="3" fill="url(#tensionIconGradient)" stroke="none"/>`),
  reduceMotion: svg(`<path d="M3 12c3-4 6-4 9 0s6 4 9 0" opacity="0.4"/><path d="M3 17h18"/>`),
  subtitles: svg(`<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 11h4M13 11h4M7 15h6M15 15h2"/>`),
};

export const ENGINE_ICONS = {
  model: svg(`<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>`),
  system: svg(`<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>`),
};

export function sizeIcon(size) {
  const scale = { small: 0.45, medium: 0.65, large: 0.9 }[size];
  const width = 20 * scale;
  const height = 12 * scale;
  return svg(`<rect x="2.5" y="4.5" width="19" height="15" rx="2" opacity="0.45"/><rect x="${21 - width}" y="${19 - height}" width="${width}" height="${height}" rx="1.2" fill="currentColor" stroke="none"/>`);
}
