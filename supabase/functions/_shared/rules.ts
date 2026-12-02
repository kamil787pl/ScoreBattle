// Zasady gry ScoreBattle: jedno źródło prawdy dla serwera (Edge Function settle-round) i aplikacji (podgląd).
// Wynik liczy wyłącznie serwer; aplikacja używa tych funkcji tylko do podpowiedzi typu "możesz strzelić do X goli".

export const BANS_PER_PLAYER = 2;
export const BANS_BEFORE_KICKOFF_H = 24; // 1.12: skreślenia zamykają się 24 h przed pierwszym meczem kolejki, typy i karty z pierwszym gwizdkiem
export const PICKS_PER_PLAYER = 3; // 1.12: mniej typów, więcej kart
export const MATCHES_PER_ROUND = 10;
export const DECK_SIZE = 15; // 2.12: bez kolekcji: wszyscy Twoi piłkarze to talia, najwyżej 15
export const SELL_SHARE = 0.5; // sprzedaż piłkarza za połowę obecnej ceny w sklepie (SQL sell_card: price / 2)
export const sellPrice = (price: number) => Math.floor(price * SELL_SHARE);
export const DECK_MAX_SPECIAL = 2;
export const DECK_MIN_GK = 1;
export const HAND_SIZE = 8;
export const SWAP_MAX = 2; // raz na kolejkę
export const MINUTES_PER_WEEKEND = 90;
export const SPY_COST = 10; // 2.12: szpieg przed skreśleniami pokazuje 2 najmocniejsze karty z ręki rywala (z drużyną)
export const SPY_REVEALS = 2;
export const RISKY_ODDS = 3.5; // remisy (~3.30) nie dają już zawsze 2 goli
export const MAX_SPECIAL_PER_WEEKEND = 1;
export const TACTIC_PRICE = 15; // 1.12: taktyki jednorazowe, kupowane w sklepie
export const COINS = { win: 30, draw: 20, loss: 15, perGoal: 5 } as const; // spłaszczone, żeby lepsza talia nie odjeżdżała

export type Outcome = 0 | 1 | 2; // 0 = gospodarz, 1 = remis, 2 = gość

export type CardKind = 'player' | 'gk' | 'tactic' | 'reaction' | 'special';
export type Position = 'FWD' | 'MID' | 'DEF';

export interface MatchFacts {
  id: number;
  homeTeamId: number;
  awayTeamId: number;
  homeGoals: number;
  awayGoals: number;
  /** Gole w kolejności czasu. minute > 90 = doliczony czas drugiej połowy. ownGoal nie liczy się strzelcowi. */
  goals: { playerId: number; teamId: number; minute: number; ownGoal?: boolean; assistId?: number }[];
  /** Piłkarze z żółtą lub czerwoną kartką w tym meczu. */
  bookedPlayerIds: number[];
}

export interface Pick { matchId: number; outcome: Outcome; odds: number }

export interface PlayedCard {
  code: string; // 'pewniak', 'kontra', 'mur', 'faul', 'przechwyt', 'pressing' albo 'p:276' (piłkarz)
  kind: CardKind;
  matchId?: number; // mecz, którego dotyczy karta (piłkarz: mecz jego drużyny; Pewniak/Kontra/Mur: wybrany mecz)
  playerId?: number;
  teamId?: number;
  position?: Position; // karty piłkarzy z pola
}

export interface Side { picks: Pick[]; cards: PlayedCard[] }

/** Wpis przebiegu meczu. src: skąd gol (typ / karta) albo gol rywala skasowany kartą (cancel). code = karta, matchId = mecz PL. */
export interface LogEntry { side: 'a' | 'b'; text: string; delta: number; src: 'typ' | 'card' | 'cancel'; matchId?: number; code?: string }

export interface DuelResult { a: number; b: number; log: LogEntry[] }

export const outcomeOf = (m: MatchFacts): Outcome =>
  m.homeGoals > m.awayGoals ? 0 : m.homeGoals === m.awayGoals ? 1 : 2;

export const goalValue = (odds: number) => (odds >= RISKY_ODDS ? 2 : 1);

/** Kolor karty piłkarza: z formy w sezonie w obrębie pozycji (sources.ts: assignTiers). */
export type Tier = 'bronze' | 'silver' | 'gold';
/** Cena w sklepie wg koloru: złota to ok. 2 kolejki oszczędzania. */
export const TIER_PRICE: Record<Tier, number> = { bronze: 15, silver: 40, gold: 80 };
/** Koszt w minutach wg koloru: brąz i bramkarz 10', srebro i złoto 20', złoty napastnik 30'. */
export const cardCost = (tier: Tier, position: Position | 'GK') =>
  position === 'GK' || tier === 'bronze' ? 10 : tier === 'gold' && position === 'FWD' ? 30 : 20;

export function coinsFor(my: number, opp: number) {
  const base = my > opp ? COINS.win : my === opp ? COINS.draw : COINS.loss;
  return base + COINS.perGoal * my;
}

export const maxGoals = (picks: Pick[]) => picks.reduce((s, p) => s + goalValue(p.odds), 0);

/** Punkty karty piłkarza w meczu jego drużyny (typ niepotrzebny): NAP +2 za gola, POM +1 gol +1 asysta, OBR +1 czyste konto +1 gol.
 *  Combo: +1, gdy karta coś dała i trafiłeś typ "wygra jego drużyna". */
export function playerPoints(c: PlayedCard, m: MatchFacts, pick?: Pick): number {
  const home = c.teamId === m.homeTeamId;
  const scored = m.goals.some((g) => g.playerId === c.playerId && !g.ownGoal);
  const assisted = m.goals.some((g) => g.assistId === c.playerId);
  const cleanSheet = (home ? m.awayGoals : m.homeGoals) === 0;
  let n = 0;
  if (c.position === 'FWD') n += scored ? 2 : 0;
  if (c.position === 'MID') n += (scored ? 1 : 0) + (assisted ? 1 : 0);
  if (c.position === 'DEF') n += (scored ? 1 : 0) + (cleanSheet ? 1 : 0);
  const teamWin: Outcome = home ? 0 : 2;
  if (n > 0 && pick?.outcome === teamWin && outcomeOf(m) === teamWin) n++;
  return n;
}

type Src = 'typ' | 'scorer' | 'card';
interface Unit { src: Src; playerId?: number; matchId: number }

/** Gole jednej strony przed odjęciami rywala. Zwraca listę jednostek-goli w kolejności meczów. */
function rawGoals(me: Side, opp: Side, facts: Map<number, MatchFacts>, side: 'a' | 'b', log: LogEntry[]): Unit[] {
  const units: Unit[] = [];
  const pewniak = me.cards.find((c) => c.code === 'pewniak')?.matchId;
  const add = (n: number, u: Unit, text: string, code?: string, src: LogEntry['src'] = u.src === 'typ' ? 'typ' : 'card') => {
    for (let i = 0; i < n; i++) units.push(u);
    log.push({ side, text, delta: n, src, matchId: u.matchId, code });
  };

  for (const p of me.picks) {
    const m = facts.get(p.matchId);
    if (!m) continue; // mecz przełożony: typ przepada
    if (outcomeOf(m) === p.outcome) {
      const n = goalValue(p.odds);
      add(n, { src: 'typ', matchId: p.matchId }, 'typ trafiony');
      // Premia Pewniaka to gole z karty, ale dla Muru dalej są golami z typu w tym meczu.
      if (pewniak === p.matchId) add(n, { src: 'typ', matchId: p.matchId }, 'Pewniak: typ liczy się podwójnie', 'pewniak', 'card');
    }
  }

  for (const c of me.cards) {
    if (c.kind === 'player' && c.matchId) {
      const m = facts.get(c.matchId);
      if (m) {
        const n = playerPoints(c, m, me.picks.find((p) => p.matchId === c.matchId));
        if (n) add(n, { src: 'scorer', playerId: c.playerId, matchId: c.matchId }, 'karta piłkarza', c.code);
      }
    }
    if (c.code === 'kontra' && c.matchId) {
      const m = facts.get(c.matchId);
      const oppPick = opp.picks.find((p) => p.matchId === c.matchId);
      if (m && oppPick && outcomeOf(m) !== oppPick.outcome) add(1, { src: 'card', matchId: c.matchId }, 'Kontra: typ rywala nie wszedł', 'kontra');
    }
  }
  return units;
}

/** Odejmuje od goli `victim` efekty kart obronnych strony `defender`. Zwraca gole ofiary i punkty przejęte Przechwytem. */
function applyDefence(victim: Unit[], defender: Side, facts: Map<number, MatchFacts>, defSide: 'a' | 'b', log: LogEntry[]) {
  const goals = [...victim];
  let stolen = 0;
  const removeFirst = (pred: (u: Unit) => boolean, text: string, code: string) => {
    const i = goals.findIndex(pred);
    if (i >= 0) { log.push({ side: defSide, text, delta: -1, src: 'cancel', matchId: goals[i].matchId, code }); goals.splice(i, 1); }
    return i >= 0;
  };
  const has = (code: string) => defender.cards.some((c) => c.code === code);
  // Jednostki 'scorer' to punkty kart piłkarzy (gol, asysta, czyste konto, combo).

  if (has('faul')) { // najlepsza karta piłkarza rywala (najwięcej punktów, przy remisie pierwsza) daje 0
    const pts = new Map<number, number>();
    for (const u of goals) if (u.src === 'scorer') pts.set(u.playerId!, (pts.get(u.playerId!) ?? 0) + 1);
    let best = -1, bn = 0;
    for (const [p, n] of pts) if (n > bn) { bn = n; best = p; }
    while (removeFirst((u) => u.src === 'scorer' && u.playerId === best, 'Faul: najlepsza karta piłkarza rywala bez punktów', 'faul'));
  }
  if (has('przechwyt') && removeFirst((u) => u.src === 'scorer', 'Przechwyt: punkt z karty piłkarza rywala przechodzi na Ciebie', 'przechwyt')) {
    stolen = 1;
    log.push({ side: defSide, text: 'Przechwyt: przejęty punkt', delta: 1, src: 'card', code: 'przechwyt' });
  }
  for (const c of defender.cards) {
    if (c.code === 'mur' && c.matchId) removeFirst((u) => u.matchId === c.matchId, 'Mur: pierwszy gol rywala w tym meczu anulowany', 'mur');
  }
  for (const c of defender.cards) {
    if (c.kind !== 'gk' || !c.matchId) continue;
    const m = facts.get(c.matchId);
    if (!m) continue;
    const conceded = c.teamId === m.homeTeamId ? m.awayGoals : m.homeGoals;
    if (conceded === 0) removeFirst(() => true, 'Czyste konto bramkarza: gol rywala anulowany', c.code);
  }
  return { goals: goals.length, stolen };
}

/** Pressing: taktyki strony `s` nie działają, jeśli rywal zagrał Pressing (dwa Pressingi kasują się nawzajem razem z resztą taktyk). */
const pressed = (s: Side, opp: Side): Side =>
  opp.cards.some((c) => c.code === 'pressing') ? { ...s, cards: s.cards.filter((c) => c.kind === 'player' || c.kind === 'gk') } : s;

/** Rozlicza mecz H2H dwóch graczy w kolejce. */
export function settleDuel(a0: Side, b0: Side, matches: MatchFacts[]): DuelResult {
  const facts = new Map(matches.map((m) => [m.id, m]));
  const log: LogEntry[] = [];
  const a = pressed(a0, b0), b = pressed(b0, a0);
  if (a !== a0) log.push({ side: 'b', text: 'Pressing: taktyki rywala nie działają', delta: 0, src: 'card', code: 'pressing' });
  if (b !== b0) log.push({ side: 'a', text: 'Pressing: taktyki rywala nie działają', delta: 0, src: 'card', code: 'pressing' });
  const ra = rawGoals(a, b, facts, 'a', log);
  const rb = rawGoals(b, a, facts, 'b', log);
  const da = applyDefence(ra, b, facts, 'b', log), db = applyDefence(rb, a, facts, 'a', log);
  return { a: da.goals + db.stolen, b: db.goals + da.stolen, log };
}

/** Terminarz każdy z każdym (metoda koła). Zwraca kolejki par [gospodarz, gość]; null = pauza przy nieparzystej liczbie. */
export function roundRobin<T>(players: T[], legs = 2): [T, T][][] {
  const list: (T | null)[] = [...players];
  if (list.length % 2) list.push(null);
  const n = list.length, rounds: [T, T][][] = [];
  for (let leg = 0; leg < legs; leg++) {
    const arr = [...list];
    for (let r = 0; r < n - 1; r++) {
      const pairs: [T, T][] = [];
      for (let i = 0; i < n / 2; i++) {
        const x = arr[i], y = arr[n - 1 - i];
        if (x !== null && y !== null) pairs.push(leg % 2 ? [y, x] : [x, y]);
      }
      rounds.push(pairs);
      arr.splice(1, 0, arr.pop()!);
    }
  }
  return rounds;
}
