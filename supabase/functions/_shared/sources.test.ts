import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignRatings, assignTiers, teamCleanSheets, mapPosition, mapStatus, normTeam, oddsFor, roundGoals, type OddsEvent } from './sources.ts';
import { cardCost, TIER_PRICE } from './rules.ts';

test('nazwy drużyn z obu serwisów pasują do siebie', () => {
  assert.equal(normTeam('Brighton & Hove Albion FC'), normTeam('Brighton and Hove Albion'));
  assert.equal(normTeam('AFC Bournemouth'), normTeam('Bournemouth'));
  assert.equal(normTeam('Hull City AFC'), normTeam('Hull City'));
  assert.equal(normTeam('Nottingham Forest FC'), normTeam('Nottingham Forest'));
});

test('kursy: średnia z bukmacherów, dopasowanie awaryjne po godzinie', () => {
  const ev: OddsEvent[] = [{
    commence_time: '2026-11-27T20:00:00Z', home_team: 'Nottingham Forest', away_team: 'Chelsea',
    bookmakers: [
      { markets: [{ key: 'h2h', outcomes: [{ name: 'Nottingham Forest', price: 2.4 }, { name: 'Chelsea', price: 2.88 }, { name: 'Draw', price: 3.4 }] }] },
      { markets: [{ key: 'h2h', outcomes: [{ name: 'Nottingham Forest', price: 2.5 }, { name: 'Chelsea', price: 2.8 }, { name: 'Draw', price: 3.5 }] }] },
    ],
  }];
  assert.deepEqual(oddsFor(ev, 'Nottingham Forest FC', 'Chelsea FC', '2026-11-27T20:00:00Z'), { odds_home: 2.45, odds_draw: 3.45, odds_away: 2.84 });
  assert.ok(oddsFor(ev, "Nott'm Forest", 'Chelsea FC', '2026-11-27T20:00:00Z')); // inna pisownia, ta sama godzina
  assert.equal(oddsFor(ev, 'Arsenal FC', 'Man City', '2026-11-29T16:30:00Z'), null);
});

test('gole kolejki z różnicy tabeli strzelców', () => {
  const ms = [{ id: 1, homeTeamId: 10, awayTeamId: 11 }, { id: 2, homeTeamId: 20, awayTeamId: 21 }];
  const before = [{ playerId: 7, teamId: 10, goals: 5, assists: 1 }];
  const after = [{ playerId: 7, teamId: 10, goals: 7, assists: 2 }, { playerId: 8, teamId: 21, goals: 1, assists: 0 }, { playerId: 9, teamId: 99, goals: 3, assists: 0 }];
  const g = roundGoals(before, after, ms);
  assert.equal(g.get(1)!.filter((x) => x.playerId === 7).length, 2);
  assert.equal(g.get(1)!.filter((x) => x.assistId === 7).length, 1);
  assert.deepEqual(g.get(2), [{ playerId: 8, teamId: 21, minute: 0 }]); // nowy na liście = gole od zera
  // piłkarz drużyny bez meczu w kolejce pominięty
});

test('kolor karty z formy w obrębie pozycji, koszt i cena z koloru', () => {
  const fwd = Array.from({ length: 10 }, (_, i) => ({ position: 'FWD' as const, form: 10 - i }));
  const t = assignTiers([...fwd, { position: 'DEF', form: 3 }, { position: 'DEF', form: 0 }, { position: 'GK', form: 0 }]);
  assert.deepEqual(t.slice(0, 10), ['gold', 'silver', 'silver', 'silver', 'bronze', 'bronze', 'bronze', 'bronze', 'bronze', 'bronze']);
  assert.deepEqual(t.slice(10), ['gold', 'bronze', 'bronze']); // 2 obrońców: top 10% to 1; bez formy brąz
  assert.deepEqual([cardCost('bronze', 'FWD'), cardCost('silver', 'MID'), cardCost('gold', 'DEF'), cardCost('gold', 'FWD'), cardCost('gold', 'GK')], [10, 20, 20, 30, 10]);
  assert.deepEqual(TIER_PRICE, { bronze: 15, silver: 40, gold: 80 });
});

test('ocena karty: różna w obrębie koloru, zgodna z kolorem', () => {
  const ps = [{ position: 'FWD' as const, form: 10 }, { position: 'FWD' as const, form: 6 }, { position: 'FWD' as const, form: 8 },
    { position: 'FWD' as const, form: 0 }, { position: 'GK' as const, form: 0 }];
  const r = assignRatings(ps, ['gold', 'gold', 'gold', 'bronze', 'bronze']);
  assert.deepEqual(r, [92, 82, 87, 60, 60]); // najlepszy złoty 92, najsłabszy złoty 82; bez formy 60
  assert.deepEqual(assignRatings([{ position: 'DEF', form: 3 }], ['silver']), [81]); // jedyny w kolorze = góra przedziału
});

test('statusy i pozycje', () => {
  assert.equal(mapStatus('TIMED'), 'NS');
  assert.equal(mapStatus('FINISHED'), 'FT');
  assert.equal(mapStatus('POSTPONED'), 'PST');
  assert.deepEqual(['Goalkeeper', 'Defence', 'Centre-Back', 'Midfield', 'Offence', null].map(mapPosition), ['GK', 'DEF', 'DEF', 'MID', 'FWD', 'FWD']);
});

test('czyste konta drużyn z wyników', () => {
  const m = (h: number, a: number, hg: number | null, ag: number | null) => ({ homeTeam: { id: h }, awayTeam: { id: a }, score: { fullTime: { home: hg, away: ag } } });
  const cs = teamCleanSheets([m(1, 2, 2, 0), m(2, 3, 0, 0), m(3, 1, 1, 1), m(1, 3, null, null)]);
  assert.deepEqual([cs.get(1), cs.get(2), cs.get(3)], [1, 1, 1]); // 0:0 to czyste konto obu; mecz bez wyniku pominięty
});
