// Dane Premier League z football-data.org (darmowy plan, 10 zapytań na minutę) i kursy z The Odds API (500 kredytów na miesiąc).
// Akcje (body JSON):
//   {"action":"auto"}              bieżąca i następna kolejka wg football-data (harmonogram raz dziennie, 1 kredyt kursów)
//   {"action":"round","round":13}  terminarz kolejki, kursy 1X2 (1 kredyt) i tabela strzelców "przed kolejką"
//   {"action":"players"}           karty piłkarzy ze składów wszystkich drużyn, cena z formy, statystyki (3 zapytania)
//   {"action":"live"} (domyślnie)   wyniki rozpoczętych meczów, a po kolejce gole piłkarzy z różnicy tabeli strzelców
// Sekrety Edge Functions: FOOTBALL_DATA_KEY, ODDS_API_KEY. Dostęp: nagłówek x-cron-secret (Vault, patrz server.ts).
import { admin, guard, json } from '../_shared/server.ts';
import { cardCost, TIER_PRICE } from '../_shared/rules.ts';
import { assignRatings, assignTiers, mapPosition, mapStatus, oddsFor, roundGoals, teamCleanSheets, type Tally } from '../_shared/sources.ts';

const FD = 'https://api.football-data.org/v4';
const SEASON = Number(Deno.env.get('SEASON') ?? '2026');
const DONE = ['FT', 'PST', 'CANC', 'ABD'];
const SCORERS_DELAY = 4 * 3600_000; // tabela strzelców aktualizuje się z opóźnieniem po meczu

async function fd(path: string) {
  const r = await fetch(FD + path, { headers: { 'X-Auth-Token': Deno.env.get('FOOTBALL_DATA_KEY')! } });
  if (!r.ok) throw new Error(`football-data ${r.status} ${path}`);
  return r.json();
}

async function scorers(): Promise<Tally[]> {
  const b = await fd(`/competitions/PL/scorers?season=${SEASON}&limit=500`);
  return (b.scorers ?? []).map((s: any) => ({ playerId: s.player.id, teamId: s.team.id, goals: s.goals ?? 0, assists: s.assists ?? 0 }));
}

async function saveSnapshot(roundId: number, t: Tally[]) {
  const { error } = await admin().from('scorer_snapshots').upsert(
    t.map((x) => ({ round_id: roundId, player_id: x.playerId, team_id: x.teamId, goals: x.goals, assists: x.assists })));
  if (error) throw error;
}

/** Godzina w Warszawie → UTC (uwzględnia czas letni). */
function warsaw(day: Date, addDays: number, hour: number) {
  const d = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + addDays, hour));
  const off = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Warsaw', timeZoneName: 'shortOffset' })
    .formatToParts(d).find((p) => p.type === 'timeZoneName')!.value; // "GMT+1" / "GMT+2"
  return new Date(d.getTime() - Number(off.replace('GMT', '') || 0) * 3600_000);
}

// Jedno zapytanie = kursy wszystkich nadchodzących meczów PL (1 kredyt). Kursy służą tylko do oznaczenia ryzykownych typów.
async function fetchOdds() {
  const r = await fetch(`https://api.the-odds-api.com/v4/sports/soccer_epl/odds?regions=uk&markets=h2h&oddsFormat=decimal&apiKey=${Deno.env.get('ODDS_API_KEY')}`);
  return { events: r.ok ? await r.json() : [], status: r.status, left: r.headers.get('x-requests-remaining') };
}

/** Bieżąca kolejka z football-data i następna: jedno pobranie kursów na obie. */
async function syncAuto() {
  const cur: number = (await fd('/competitions/PL')).currentSeason?.currentMatchday;
  if (!cur) return { error: 'no currentMatchday' };
  const odds = await fetchOdds();
  const rounds = [];
  for (const n of [cur, cur + 1]) if (n <= 38) rounds.push(await syncRound(n, odds));
  return { current: cur, oddsLeft: odds.left, rounds };
}

async function syncRound(number: number, odds?: Awaited<ReturnType<typeof fetchOdds>>) {
  const db = admin();
  const fx: any[] = (await fd(`/competitions/PL/matches?season=${SEASON}&matchday=${number}`)).matches ?? [];
  if (!fx.length) return { round: number, matches: 0 };
  const first = new Date(Math.min(...fx.map((f) => Date.parse(f.utcDate))));
  // Tydzień meczowy liczony od środy przed pierwszym meczem.
  const wed = new Date(first); wed.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 4) % 7));
  const { data: round, error } = await db.from('rounds').upsert({
    season: SEASON, number,
    bans_deadline: warsaw(wed, 0, 20).toISOString(),
    bans_reveal: warsaw(wed, 1, 8).toISOString(),
    picks_deadline: new Date(Math.min(warsaw(wed, 2, 20).getTime(), first.getTime())).toISOString(), // mecz w piątek przed 20:00
    reveal_at: first.toISOString(),
  }, { onConflict: 'season,number' }).select().single();
  if (error) throw error;

  const or = odds ?? await fetchOdds(), events = or.events;
  let withOdds = 0;
  for (const f of fx) {
    const odds = oddsFor(events, f.homeTeam.name, f.awayTeam.name, f.utcDate);
    if (odds) withOdds++;
    const { error: e } = await db.from('matches').upsert({
      id: f.id, round_id: round.id, kickoff: f.utcDate,
      home: f.homeTeam.shortName ?? f.homeTeam.name, away: f.awayTeam.shortName ?? f.awayTeam.name,
      home_team_id: f.homeTeam.id, away_team_id: f.awayTeam.id, status: mapStatus(f.status),
      home_goals: f.score.fullTime.home, away_goals: f.score.fullTime.away, // bez wyniku "live" pominąłby mecz już FT
      ...(odds ?? {}), // brak dopasowania nie kasuje kursów z poprzedniego pobrania
    });
    if (e) throw e;
  }

  // Tabela strzelców "przed kolejką", jeśli jeszcze jej nie ma i żaden mecz się nie zaczął (inaczej różnica byłaby błędna).
  const { count } = await db.from('scorer_snapshots').select('*', { count: 'exact', head: true }).eq('round_id', round.id);
  const snapshot = !count && fx.every((f) => mapStatus(f.status) === 'NS');
  if (snapshot) await saveSnapshot(round.id, await scorers());
  // Nowa kolejka w bazie = ligi dostają na nią terminarz (bieżący cykl albo nowy).
  const { data: duels, error: se } = await db.rpc('schedule_all');
  if (se) throw se;
  return { round: number, matches: fx.length, withOdds, oddsApi: or.status, snapshot, duels };
}

async function syncLive() {
  const db = admin();
  const now = Date.now();
  // Wyniki: jedno zapytanie na kolejkę, w której jest rozpoczęty i niezakończony mecz.
  const { data: open } = await db.from('matches').select('round_id').lt('kickoff', new Date(now).toISOString()).not('status', 'in', `(${DONE.join(',')})`);
  const roundIds = [...new Set((open ?? []).map((m) => m.round_id))];
  for (const rid of roundIds) {
    const { data: r } = await db.from('rounds').select('number').eq('id', rid).single();
    const fx: any[] = (await fd(`/competitions/PL/matches?season=${SEASON}&matchday=${r!.number}`)).matches ?? [];
    for (const f of fx) {
      await db.from('matches').update({
        status: mapStatus(f.status), home_goals: f.score.fullTime.home, away_goals: f.score.fullTime.away,
        kickoff: f.utcDate, updated_at: new Date(now).toISOString(),
      }).eq('id', f.id);
    }
  }

  // Gole piłkarzy: gdy kolejka jest zakończona, różnica tabeli strzelców przed i po.
  const { data: pending } = await db.from('rounds').select('id,number,season').is('scorers_at', null).lt('reveal_at', new Date(now).toISOString());
  const done: number[] = [];
  for (const r of pending ?? []) {
    const { data: ms } = await db.from('matches').select('id,status,kickoff,home_team_id,away_team_id').eq('round_id', r.id);
    if (!ms?.length || ms.some((m) => !DONE.includes(m.status))) continue;
    if (now - Math.max(...ms.map((m) => Date.parse(m.kickoff))) < SCORERS_DELAY) continue;
    const { data: before } = await db.from('scorer_snapshots').select('*').eq('round_id', r.id);
    const after = await scorers();
    // shortcut: bez tabeli "przed" (np. start w środku kolejki) piłkarze nie dostają punktów w tej kolejce.
    if (before?.length) {
      const played = ms.filter((m) => m.status === 'FT').map((m) => ({ id: m.id, homeTeamId: m.home_team_id, awayTeamId: m.away_team_id }));
      const goals = roundGoals(before.map((b) => ({ playerId: b.player_id, teamId: b.team_id, goals: b.goals, assists: b.assists })), after, played);
      for (const [id, g] of goals) await db.from('matches').update({ goals: g }).eq('id', id);
    }
    // Ta sama tabela jest stanem "przed" następnej kolejki. shortcut: błędna, jeśli następna kolejka już się zaczęła (mecze w tygodniu).
    const { data: next } = await db.from('rounds').select('id').eq('season', r.season).eq('number', r.number + 1).maybeSingle();
    if (next) await saveSnapshot(next.id, after);
    await db.from('rounds').update({ scorers_at: new Date(now).toISOString() }).eq('id', r.id);
    done.push(r.number);
  }
  return { rounds: roundIds.length, scorers: done };
}

const DESC: Record<string, string> = {
  FWD: 'Strzeli w meczu swojej drużyny? +2 gole.', MID: 'W meczu swojej drużyny: +1 za gola, +1 za asystę.',
  DEF: 'W meczu swojej drużyny: +1 za czyste konto, +1 za gola.', GK: 'Czyste konto jego drużyny kasuje gola rywala.',
};

/** Karty wszystkich piłkarzy ze składów (także bramkarze). Kolor z formy w sezonie, z koloru cena i koszt w minutach. */
async function syncPlayers() {
  const [teams, form] = [(await fd(`/competitions/PL/teams?season=${SEASON}`)).teams ?? [], await scorers()];
  const cs = teamCleanSheets((await fd(`/competitions/PL/matches?season=${SEASON}&status=FINISHED`)).matches ?? []);
  const byId = new Map(form.map((t) => [t.playerId, t]));
  const squad = teams.flatMap((t: any) => (t.squad ?? []).map((p: any) => {
    const f = byId.get(p.id);
    return { p, t, f, position: mapPosition(p.position), form: (f?.goals ?? 0) + (f?.assists ?? 0) };
  }));
  const tiers = assignTiers(squad); // kolor z formy w obrębie pozycji, z koloru koszt i cena
  const ratings = assignRatings(squad, tiers);
  const rows = squad.map(({ p, t, f, position }: any, i: number) => ({
    code: `p:${p.id}`, kind: position === 'GK' ? 'gk' : 'player', name: p.name, tier: tiers[i], rating: ratings[i], price: TIER_PRICE[tiers[i]], cost: cardCost(tiers[i], position),
    player_id: p.id, team_id: t.id, team_name: t.shortName ?? t.name, position, description: DESC[position],
    // shortcut: czyste konta drużyny dostaje każdy jej bramkarz (także rezerwowy); per bramkarz wymaga płatnych danych.
    goals: f?.goals ?? 0, assists: f?.assists ?? 0, clean_sheets: position === 'GK' ? cs.get(t.id) ?? 0 : null,
  }));
  const { error } = await admin().from('card_catalog').upsert(rows);
  if (error) throw error;
  return { teams: teams.length, players: rows.length, gk: rows.filter((r: any) => r.kind === 'gk').length };
}

Deno.serve(async (req) => {
  const denied = await guard(req); if (denied) return denied;
  const body = await req.json().catch(() => ({}));
  try {
    return json(body.action === 'auto' ? await syncAuto() : body.action === 'round' ? await syncRound(Number(body.round)) : body.action === 'players' ? await syncPlayers() : await syncLive());
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
