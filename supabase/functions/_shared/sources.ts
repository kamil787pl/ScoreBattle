// Czyste funkcje do danych z football-data.org i The Odds API (bez sieci, testowane w sources.test.ts).
import type { MatchFacts, Tier } from './rules.ts';

type Pos = 'GK' | 'DEF' | 'MID' | 'FWD';

/** Status football-data → nasz kod (settle-round zna FT/PST/CANC/ABD). */
export function mapStatus(s: string): string {
  return ({ IN_PLAY: 'LIVE', PAUSED: 'HT', FINISHED: 'FT', AWARDED: 'FT', POSTPONED: 'PST', SUSPENDED: 'ABD', CANCELLED: 'CANC' } as Record<string, string>)[s] ?? 'NS';
}

/** Pozycja ze składu football-data ("Goalkeeper", "Defence", "Midfield", "Offence" albo szczegółowa, np. "Centre-Back"). */
export function mapPosition(p?: string | null): Pos {
  const s = (p ?? '').toLowerCase();
  if (s.includes('goal')) return 'GK';
  if (s.includes('defen') || s.includes('back')) return 'DEF';
  if (s.includes('midfield')) return 'MID';
  return 'FWD';
}

/** "Brighton & Hove Albion FC" i "Brighton and Hove Albion" → ta sama nazwa. */
export const normTeam = (n: string) => n.toLowerCase().replace(/&/g, 'and').replace(/\ba?fc\b/g, '').replace(/[^a-z]/g, '');

/** Nazwy klubów na kartach i w kuponie: shortName z football-data, poza tymi, które tam są złe ("Brighton Hove", "Nottingham"). */
const TEAM_NAME: Record<number, string> = { 397: 'Brighton', 351: 'Nottingham Forest' };
export const teamName = (t: { id: number; name: string; shortName?: string | null }) => TEAM_NAME[t.id] ?? t.shortName ?? t.name;

/** Błędy w nazwiskach w football-data (brak łącznika, znaków, drugiego członu), po id piłkarza. */
const PLAYER_NAME: Record<number, string> = {
  140194: 'Kiernan Dewsbury-Hall', 244778: 'Estêvão', 193627: 'Jens Hjertø-Dahl', 138230: 'Igor Thiago', 1299: 'John Victor',
};
export const playerName = (p: { id: number; name: string }) => PLAYER_NAME[p.id] ?? p.name.trim().replace(/\s+/g, ' ');

/** Piłkarze znani z imienia albo z dwuczłonowego nazwiska, którego nie da się zgadnąć z samego zapisu. */
const KNOWN_AS: Record<string, string> = {
  'Alisson Becker': 'Alisson', 'Gabriel Magalhães': 'Gabriel', 'João Pedro': 'João Pedro', 'Igor Jesus': 'Igor Jesus', 'Igor Thiago': 'Igor Thiago',
  'John Victor': 'John Victor', 'Jørgen Strand Larsen': 'Strand Larsen', 'Rayan Aït Nouri': 'Aït-Nouri',
};
const PARTICLE = /^(van|von|de|den|der|di|da|das|do|dos|du|del|della|la|le|mac|ter|ten|el|al)$/i;

/** Nazwisko na karcie: ostatni człon razem z przedrostkiem (van Dijk, van de Ven, de Ligt, Mac Allister, Le Fée). */
export function shortName(name: string) {
  if (KNOWN_AS[name]) return KNOWN_AS[name];
  const w = name.split(' ');
  let i = w.length - 1;
  while (i > 1 && PARTICLE.test(w[i - 1])) i--;
  return w.slice(i).join(' ');
}

export interface OddsEvent {
  commence_time: string; home_team: string; away_team: string;
  bookmakers: { markets: { key: string; outcomes: { name: string; price: number }[] }[] }[];
}

/** Średni kurs 1X2 z bukmacherów dla meczu; dopasowanie po nazwach, a awaryjnie po godzinie i początku nazwy. */
export function oddsFor(events: OddsEvent[], home: string, away: string, kickoff: string) {
  const h = normTeam(home), a = normTeam(away), t = Date.parse(kickoff);
  const e = events.find((x) => normTeam(x.home_team) === h && normTeam(x.away_team) === a)
    ?? events.find((x) => Math.abs(Date.parse(x.commence_time) - t) < 3 * 3600_000
      && (normTeam(x.home_team).slice(0, 5) === h.slice(0, 5) || normTeam(x.away_team).slice(0, 5) === a.slice(0, 5)));
  if (!e) return null;
  const avg = (name: string) => {
    const ps = e.bookmakers.flatMap((b) => b.markets.filter((m) => m.key === 'h2h').flatMap((m) => m.outcomes.filter((o) => o.name === name).map((o) => o.price)));
    return ps.length ? Math.round((ps.reduce((s, p) => s + p, 0) / ps.length) * 100) / 100 : null;
  };
  return { odds_home: avg(e.home_team), odds_draw: avg('Draw'), odds_away: avg(e.away_team) };
}

/** Stan tabeli strzelców sezonu dla jednego piłkarza. */
export interface Tally { playerId: number; teamId: number; goals: number; assists: number }

/**
 * Darmowy football-data nie podaje strzelców w meczu, więc gole kolejki = różnica tabeli strzelców przed i po kolejce,
 * przypisana do meczu drużyny piłkarza. Asysta to osobny wpis z playerId 0 (nie liczy się jako czyjś gol).
 * shortcut: przy dwóch meczach drużyny w kolejce wszystko trafia do pierwszego; minuty goli nieznane (0).
 */
export function roundGoals(before: Tally[], after: Tally[], matches: { id: number; homeTeamId: number; awayTeamId: number }[]) {
  const prev = new Map(before.map((t) => [t.playerId, t]));
  const out = new Map<number, MatchFacts['goals']>(matches.map((m) => [m.id, []]));
  for (const p of after) {
    const m = matches.find((x) => x.homeTeamId === p.teamId || x.awayTeamId === p.teamId);
    if (!m) continue;
    const list = out.get(m.id)!;
    for (let i = 0; i < p.goals - (prev.get(p.playerId)?.goals ?? 0); i++) list.push({ playerId: p.playerId, teamId: p.teamId, minute: 0 });
    for (let i = 0; i < p.assists - (prev.get(p.playerId)?.assists ?? 0); i++) list.push({ playerId: 0, teamId: p.teamId, minute: 0, assistId: p.playerId });
  }
  return out;
}

/**
 * Kolor karty z formy w sezonie w obrębie pozycji: top 10% złoto, następne 30% srebro, reszta brąz.
 * Bez formy (0) zawsze brąz. shortcut: forma = gole + asysty, więc bramkarze są brązowi, dopóki nie ma danych o czystych kontach.
 */
export function assignTiers(players: { position: Pos; form: number }[]): Tier[] {
  const out: Tier[] = players.map(() => 'bronze');
  for (const pos of ['GK', 'DEF', 'MID', 'FWD'] as Pos[]) {
    const idx = players.map((p, i) => i).filter((i) => players[i].position === pos).sort((x, y) => players[y].form - players[x].form);
    idx.forEach((i, rank) => {
      if (players[i].form <= 0) return;
      if (rank < Math.ceil(idx.length * 0.1)) out[i] = 'gold';
      else if (rank < Math.ceil(idx.length * 0.4)) out[i] = 'silver';
    });
  }
  return out;
}

const BAND: Record<Tier, [number, number]> = { bronze: [60, 71], silver: [72, 81], gold: [82, 92] };

/** Ocena na karcie (60–92): przedział z koloru, w nim miejsce wg formy względem innych z tej samej pozycji i koloru. */
export function assignRatings(players: { position: Pos; form: number }[], tiers: Tier[]): number[] {
  return players.map((p, i) => {
    const forms = players.filter((q, j) => q.position === p.position && tiers[j] === tiers[i]).map((q) => q.form);
    const [min, max] = [Math.min(...forms), Math.max(...forms)], [lo, hi] = BAND[tiers[i]];
    return lo + Math.round((hi - lo) * (max > min ? (p.form - min) / (max - min) : p.form > 0 ? 1 : 0));
  });
}

/** Czyste konta drużyn z zakończonych meczów football-data (darmowy plan nie ma ich per piłkarz). */
export function teamCleanSheets(matches: { homeTeam: { id: number }; awayTeam: { id: number }; score: { fullTime: { home: number | null; away: number | null } } }[]) {
  const out = new Map<number, number>();
  for (const m of matches) {
    const { home, away } = m.score.fullTime;
    if (home == null || away == null) continue;
    if (away === 0) out.set(m.homeTeam.id, (out.get(m.homeTeam.id) ?? 0) + 1);
    if (home === 0) out.set(m.awayTeam.id, (out.get(m.awayTeam.id) ?? 0) + 1);
  }
  return out;
}
