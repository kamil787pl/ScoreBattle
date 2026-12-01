// Szata "Tablica wyników": czarna tablica LED, bursztynowe cyfry, font Teko.
export const C = {
  bg: '#090909', surface: '#141414', surface2: '#1e1e1e', line: '#2c2c2c',
  fg: '#f5f5f5', muted: '#9b9b9b', accent: '#ffb000', accentInk: '#1a1100',
  win: '#3ee06a', loss: '#ff4747', draw: '#a0a0a0',
  // kolory kart
  gk: '#e0a83a', def: '#4f8fe0', mid: '#3fb27a', fwd: '#e0604f', tactic: '#8a63d8', special: '#c8406f', reaction: '#3a3f4a',
} as const;

export const F = { display: 'Teko_600SemiBold', displayMed: 'Teko_500Medium' } as const;

export const glow = { textShadowColor: 'rgba(255,176,0,0.7)', textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } } as const;
