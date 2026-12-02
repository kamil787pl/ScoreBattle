// Szata "Stadion nocą": ciemna murawa w pasy, światło reflektorów, limonkowy akcent jak linie boiska. Font Barlow Condensed.
// Akcent w rgba (poświaty, podświetlenia) zawsze przez tint(), żeby kolor był w jednym miejscu.
const ACCENT_RGB = '215,242,90';
export const tint = (alpha: number) => `rgba(${ACCENT_RGB},${alpha})`;

export const C = {
  bg: '#071812', surface: '#0d241b', surface2: '#123126', line: '#23503d',
  fg: '#eef6f0', muted: '#8fb3a3', accent: '#d7f25a', accentInk: '#0d1c05',
  win: '#5ee08e', loss: '#ff5a4f', draw: '#a3b8ae',
  // kolory kart
  gk: '#e0a83a', def: '#4f8fe0', mid: '#3fb27a', fwd: '#e0604f', tactic: '#8a63d8', special: '#c8406f', reaction: '#3a3f4a',
} as const;

export const F = { display: 'BarlowCondensed_700Bold', displayMed: 'BarlowCondensed_600SemiBold', heavy: 'BarlowCondensed_800ExtraBold_Italic', num: 'BarlowCondensed_800ExtraBold' } as const;

export const glow = { textShadowColor: tint(0.55), textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } } as const;
