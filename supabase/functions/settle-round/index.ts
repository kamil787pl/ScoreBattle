// Rozlicza kolejkę, gdy wszystkie jej mecze są zakończone lub przełożone, a gole piłkarzy policzone.
// Liczy wyłącznie serwer: wynik H2H (rules.ts), monety, zużycie kart specjalnych.
import { admin, guard, json } from '../_shared/server.ts';
import { coinsFor, settleDuel, type MatchFacts, type PlayedCard, type Side, type Outcome } from '../_shared/rules.ts';

const DONE = ['FT', 'AET', 'PEN', 'PST', 'CANC', 'ABD'];

Deno.serve(async (req) => {
  const denied = await guard(req); if (denied) return denied;
  const db = admin();
  const { data: rounds } = await db.from('rounds').select('id').is('settled_at', null).not('scorers_at', 'is', null).lt('reveal_at', new Date().toISOString()); // scorers_at: gole piłkarzy już policzone (sync-fixtures live)
  const out: unknown[] = [];

  for (const { id: roundId } of rounds ?? []) {
    const { data: ms } = await db.from('matches').select('*').eq('round_id', roundId);
    if (!ms?.length || ms.some((m) => !DONE.includes(m.status))) continue;
    // Mecz przełożony nie liczy się: typ i karta na niego przepadają.
    const played = ms.filter((m) => !['PST', 'CANC', 'ABD'].includes(m.status));
    const facts: MatchFacts[] = played.map((m) => ({
      id: m.id, homeTeamId: m.home_team_id, awayTeamId: m.away_team_id,
      homeGoals: m.home_goals ?? 0, awayGoals: m.away_goals ?? 0, goals: m.goals ?? [], bookedPlayerIds: m.booked ?? [],
    }));
    const odds = new Map(ms.map((m) => [m.id, [m.odds_home, m.odds_draw, m.odds_away].map(Number)]));
    const byTeam = (teamId: number) => ms.find((m) => m.home_team_id === teamId || m.away_team_id === teamId)?.id;
    const playedIds = new Set(played.map((m) => m.id));

    const { data: duels } = await db.from('duels').select('*').eq('round_id', roundId).is('settled_at', null);
    for (const d of duels ?? []) {
      const side = async (uid: string): Promise<{ side: Side; specials: string[]; appeared: string[] }> => {
        // Mecze skreślone temu graczowi przez rywala: jego piłkarze i bramkarz tam nie grają (także zagrani przed odkryciem skreśleń).
        const { data: bans } = await db.from('bans').select('match_id').eq('duel_id', d.id).neq('user_id', uid);
        const struck = new Set((bans ?? []).map((b) => b.match_id));
        const { data: picks } = await db.from('picks').select('match_id,outcome').eq('duel_id', d.id).eq('user_id', uid);
        const { data: plays } = await db.from('plays')
          .select('match_id, card:user_cards(id, code, cat:card_catalog(kind, player_id, team_id, position))').eq('duel_id', d.id).eq('user_id', uid);
        const cards: PlayedCard[] = (plays ?? []).filter((p: any) => !(['player', 'gk'].includes(p.card.cat.kind) && struck.has(byTeam(p.card.cat.team_id)))).map((p: any) => ({
          code: p.card.code, kind: p.card.cat.kind, playerId: p.card.cat.player_id ?? undefined, teamId: p.card.cat.team_id ?? undefined,
          position: p.card.cat.position ?? undefined,
          // Piłkarz i bramkarz zawsze w meczu swojej drużyny, nigdy w meczu wskazanym przez klienta.
          matchId: ['player', 'gk'].includes(p.card.cat.kind) ? byTeam(p.card.cat.team_id) : p.match_id ?? undefined,
        }));
        return {
          side: { picks: (picks ?? []).map((p) => ({ matchId: p.match_id, outcome: p.outcome as Outcome, odds: odds.get(p.match_id)?.[p.outcome] ?? 0 })), cards },
          specials: (plays ?? []).filter((p: any) => !['player', 'gk'].includes(p.card.cat.kind)).map((p: any) => p.card.id), // taktyki są jednorazowe
          // Kontrakt: występ = piłkarz zagrany, mecz jego drużyny się odbył i nie był mu skreślony.
          appeared: (plays ?? []).filter((p: any) => ['player', 'gk'].includes(p.card.cat.kind) && playedIds.has(byTeam(p.card.cat.team_id)) && !struck.has(byTeam(p.card.cat.team_id))).map((p: any) => p.card.id),
        };
      };
      const h = await side(d.home_user), a = await side(d.away_user);
      const r = settleDuel(h.side, a.side, facts);

      await db.from('duels').update({ home_score: r.a, away_score: r.b, log: r.log, settled_at: new Date().toISOString() }).eq('id', d.id);
      for (const [uid, my, opp] of [[d.home_user, r.a, r.b], [d.away_user, r.b, r.a]] as const) {
        const coins = coinsFor(my, opp);
        // shortcut: odczyt+zapis zamiast atomowego RPC; bezpieczne, bo rozlicza tylko jeden cron. Przy wielu workerach przenieść do SQL.
        const { data: p } = await db.from('profiles').select('coins').eq('id', uid).single();
        await db.from('profiles').update({ coins: (p?.coins ?? 0) + coins }).eq('id', uid);
        await db.from('coin_events').insert({ user_id: uid, delta: coins, reason: 'h2h', duel_id: d.id });
      }
      const spent = [...h.specials, ...a.specials];
      if (spent.length) await db.from('user_cards').update({ spent: true }).in('id', spent);
      const appeared = [...h.appeared, ...a.appeared];
      if (appeared.length) { const { error: ce } = await db.rpc('use_contracts', { p_cards: appeared }); if (ce) throw ce; }
      out.push({ duel: d.id, score: `${r.a}:${r.b}` });
    }
    await db.from('rounds').update({ settled_at: new Date().toISOString() }).eq('id', roundId);
    // Licznik pominiętych kolejek i terminarz: po ostatniej kolejce cyklu startuje następny cykl.
    const { error: e } = await db.rpc('after_round', { p_round: roundId });
    if (e) throw e;
  }
  return json({ settled: out });
});
