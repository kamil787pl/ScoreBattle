// Barwy klubów na koszulkach kart: tylko kolory (koszulka, wykończenia, numer), bez herbów, logo i wzorów strojów.
// Klucz to team_name z card_catalog (teamName w sources.ts).
export type Kit = { shirt: string; trim: string; text: string };
const K = (shirt: string, trim: string, text = trim): Kit => ({ shirt, trim, text });
export const KITS: Record<string, Kit> = {
  Arsenal: K('#db0007', '#ffffff'),
  'Aston Villa': K('#6b1238', '#95bfe5'),
  Bournemouth: K('#c8102e', '#151515'),
  Brentford: K('#e30613', '#ffffff'),
  Brighton: K('#0057b8', '#ffffff'),
  Chelsea: K('#034694', '#ffffff'),
  'Coventry City': K('#5fb5e6', '#ffffff', '#0b2545'),
  'Crystal Palace': K('#1b458f', '#c4122e', '#ffffff'),
  Everton: K('#003399', '#ffffff'),
  Fulham: K('#f4f4f2', '#151515'),
  'Hull City': K('#f5a12d', '#151515'),
  'Ipswich Town': K('#0044a9', '#ffffff'),
  'Leeds United': K('#f4f4f2', '#1d428a'),
  Liverpool: K('#c8102e', '#ffffff'),
  'Man City': K('#6cabdd', '#1c2c5b'),
  'Man United': K('#da291c', '#151515', '#ffffff'),
  Newcastle: K('#241f20', '#ffffff'),
  'Nottingham Forest': K('#dd0000', '#ffffff'),
  Sunderland: K('#eb172b', '#ffffff'),
  Tottenham: K('#f4f4f2', '#132257'),
};
const NEUTRAL = K('#3a4a44', '#d7f25a', '#ffffff');
/** Bramkarz: zawsze zielona koszulka z długim rękawem, wykończenia w barwie klubu. */
const GK_SHIRT = '#2f9a70';
export const kitFor = (team?: string | null, gk = false): Kit => {
  const k = (team && KITS[team]) || NEUTRAL;
  return gk ? { shirt: GK_SHIRT, trim: k.shirt === GK_SHIRT ? '#ffffff' : k.shirt, text: '#0c1712' } : k;
};
