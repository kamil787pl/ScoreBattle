// Uruchom: npm test  (node --test, bez dodatkowych zależności)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPY_COST, SPY_REVEALS, TIER_PRICE, sellPrice, settleDuel, coinsFor, roundRobin, goalValue, playerPoints, type MatchFacts, type Side, type PlayedCard } from './rules.ts';

const m = (id: number, hg: number, ag: number, extra: Partial<MatchFacts> = {}): MatchFacts => ({
  id, homeTeamId: id * 10, awayTeamId: id * 10 + 1, homeGoals: hg, awayGoals: ag, goals: [], bookedPlayerIds: [], ...extra,
});
const none: Side = { picks: [], cards: [] };

test('typ trafiony = 1 gol, ryzykowny (3.50+) = 2, Pewniak podwaja', () => {
  const a: Side = { picks: [{ matchId: 1, outcome: 0, odds: 1.5 }, { matchId: 2, outcome: 1, odds: 3.6 }, { matchId: 3, outcome: 1, odds: 3.3 }], cards: [{ code: 'pewniak', kind: 'tactic', matchId: 1 }] };
  const r = settleDuel(a, none, [m(1, 2, 0), m(2, 1, 1), m(3, 0, 0)]);
  assert.equal(r.a, 2 + 2 + 1); // Pewniak 1x2, remis 3.60 = 2, remis 3.30 = 1
  assert.equal(r.b, 0);
  assert.equal(goalValue(3.49), 1);
  assert.equal(goalValue(3.5), 2);
});

test('punkty piłkarzy wg pozycji i combo z typem', () => {
  const g = [{ playerId: 9, teamId: 10, minute: 30, assistId: 8 }];
  const fact = m(1, 1, 0, { goals: g });
  const win = { matchId: 1, outcome: 0 as const, odds: 1.5 }, draw = { matchId: 1, outcome: 1 as const, odds: 3.6 };
  const card = (playerId: number, position: PlayedCard['position'], teamId = 10): PlayedCard => ({ code: `p:${playerId}`, kind: 'player', matchId: 1, playerId, teamId, position });
  assert.equal(playerPoints(card(9, 'FWD'), fact, draw), 2);       // napastnik strzelił
  assert.equal(playerPoints(card(9, 'FWD'), fact, win), 3);        // + combo
  assert.equal(playerPoints(card(9, 'MID'), fact, draw), 1);       // pomocnik: gol
  assert.equal(playerPoints(card(8, 'MID'), fact, draw), 1);       // pomocnik: asysta
  assert.equal(playerPoints(card(7, 'DEF'), fact, draw), 1);       // obrońca: czyste konto
  assert.equal(playerPoints(card(9, 'DEF'), fact, win), 3);        // obrońca: gol + czyste konto + combo
  assert.equal(playerPoints(card(5, 'FWD'), fact, win), 0);        // bez gola nie ma combo
  assert.equal(playerPoints(card(5, 'DEF', 11), fact, draw), 0);   // goście stracili gola
});

test('piłkarz liczy się bez typu na jego mecz (combo tylko z typem); Przechwyt zabiera pierwszy punkt strzelca', () => {
  const goals = [{ playerId: 9, teamId: 10, minute: 30 }];
  const c: PlayedCard = { code: 'p:9', kind: 'player', matchId: 1, playerId: 9, teamId: 10, position: 'FWD' };
  const a: Side = { picks: [{ matchId: 1, outcome: 1, odds: 3.6 }], cards: [c] };
  const notTyped: Side = { picks: [{ matchId: 2, outcome: 0, odds: 1.4 }], cards: [c] };
  const facts = [m(1, 1, 0, { goals }), m(2, 0, 1)];
  assert.equal(settleDuel(a, none, facts).a, 2);
  assert.equal(settleDuel(notTyped, none, facts).a, 2); // karta bez typu: gol +2, bez combo
  assert.equal(settleDuel({ picks: [{ matchId: 1, outcome: 0, odds: 1.4 }], cards: [c] }, none, facts).a, 1 + 2 + 1); // typ + gol + combo
  // bramkarz z czystym kontem kasuje gola także bez typu na jego mecz
  assert.equal(settleDuel(a, { picks: [], cards: [{ code: 'g:2', kind: 'gk', matchId: 2, teamId: 21 }] }, facts).a, 1);
  assert.equal(settleDuel(a, { picks: [], cards: [{ code: 'przechwyt', kind: 'tactic' }] }, facts).a, 1);
});

test('Mur w wybranym meczu, Przechwyt, czyste konto bramkarza, Kontra', () => {
  const facts = [m(1, 2, 0, { goals: [{ playerId: 9, teamId: 10, minute: 30 }] }), m(2, 0, 0), m(3, 1, 0)];
  const a: Side = {
    picks: [{ matchId: 1, outcome: 0, odds: 1.5 }, { matchId: 2, outcome: 0, odds: 2.0 }, { matchId: 3, outcome: 0, odds: 1.8 }],
    cards: [{ code: 'p:9', kind: 'player', matchId: 1, playerId: 9, teamId: 10, position: 'FWD' }],
  };
  // typ 1 (+1), napastnik 9: gol +2 i combo +1, typ 3 (+1) = 5
  assert.equal(settleDuel(a, none, facts).a, 5);
  assert.equal(settleDuel(a, { picks: [], cards: [{ code: 'mur', kind: 'tactic', matchId: 3 }] }, facts).a, 4); // gol z meczu 3
  assert.equal(settleDuel(a, { picks: [], cards: [{ code: 'mur', kind: 'tactic', matchId: 2 }] }, facts).a, 5); // w meczu 2 rywal nic nie strzelił
  assert.equal(settleDuel(a, { picks: [], cards: [{ code: 'przechwyt', kind: 'tactic' }] }, facts).a, 4); // pierwszy punkt napastnika
  // bramkarz gości meczu 2 (czyste konto), b typował mecz 2
  const gk: Side = { picks: [{ matchId: 2, outcome: 1, odds: 3.6 }], cards: [{ code: 'g:1', kind: 'gk', matchId: 2, teamId: 21 }] };
  const r = settleDuel(a, gk, facts);
  assert.equal(r.a, 4);
  assert.equal(r.b, 2); // remis 3.60 trafiony
  // Kontra b na mecz 2: typ a (wygrana gospodarzy) nie wszedł
  assert.equal(settleDuel(a, { picks: [], cards: [{ code: 'kontra', kind: 'tactic', matchId: 2 }] }, facts).b, 1);
});

test('wynik nie spada poniżej zera, monety i terminarz', () => {
  const r = settleDuel(none, { picks: [], cards: [{ code: 'mur', kind: 'tactic', matchId: 1 }] }, []);
  assert.equal(r.a, 0);
  assert.equal(coinsFor(3, 2), 30 + 15);
  assert.equal(coinsFor(1, 1), 20 + 5);
  assert.equal(coinsFor(0, 2), 15);
  const rr = roundRobin(['A', 'B', 'C', 'D', 'E']);
  assert.equal(rr.length, 10); // 5 graczy: 5 kolejek x 2 rundy, każdy pauzuje raz na rundę
  const pairs = rr.flat().map((p) => p.join(''));
  assert.equal(new Set(pairs).size, 20); // każda para dwa razy, raz u siebie
});

test('przebieg meczu mówi, skąd gol i która karta go dała albo skasowała', () => {
  const facts = [m(1, 2, 0, { goals: [{ playerId: 9, teamId: 10, minute: 30 }] }), m(2, 0, 0)];
  const a: Side = {
    picks: [{ matchId: 1, outcome: 0, odds: 1.5 }, { matchId: 2, outcome: 1, odds: 3.6 }],
    cards: [{ code: 'p:9', kind: 'player', matchId: 1, playerId: 9, teamId: 10, position: 'FWD' }, { code: 'pewniak', kind: 'tactic', matchId: 2 }],
  };
  const r = settleDuel(a, { picks: [], cards: [{ code: 'przechwyt', kind: 'tactic' }] }, facts);
  const sum = (f: (e: (typeof r.log)[number]) => boolean) => r.log.filter(f).reduce((s, e) => s + e.delta, 0);
  assert.equal(sum((e) => e.side === 'a' && e.src === 'typ'), 1 + 2);
  assert.equal(sum((e) => e.side === 'a' && e.code === 'pewniak'), 2);   // premia Pewniaka liczy się jako gole z karty
  assert.equal(sum((e) => e.side === 'a' && e.code === 'p:9'), 3);       // gol napastnika + combo
  assert.deepEqual(r.log.filter((e) => e.src === 'cancel').map((e) => [e.side, e.code, e.matchId, e.delta]), [['b', 'przechwyt', 1, -1]]);
  assert.equal(r.a, sum((e) => e.side === 'a' && e.src !== 'cancel') - 1); // wynik = gole z przebiegu minus skasowane
});

test('Faul, Przechwyt i Pressing', () => {
  const facts = [m(1, 2, 0, { goals: [{ playerId: 9, teamId: 10, minute: 30 }, { playerId: 7, teamId: 10, minute: 60, assistId: 9 }] }), m(2, 0, 0)];
  const fwd: PlayedCard = { code: 'p:9', kind: 'player', matchId: 1, playerId: 9, teamId: 10, position: 'FWD' };
  const mid: PlayedCard = { code: 'p:7', kind: 'player', matchId: 1, playerId: 7, teamId: 10, position: 'MID' };
  const a: Side = { picks: [{ matchId: 2, outcome: 1, odds: 3.6 }], cards: [fwd, mid] }; // remis 3.60 = 2, napastnik 2, pomocnik 1
  assert.equal(settleDuel(a, none, facts).a, 5);
  // Faul zeruje najlepszą kartę (napastnik, 2 pkt), pomocnik zostaje
  const f = settleDuel(a, { picks: [], cards: [{ code: 'faul', kind: 'tactic' }] }, facts);
  assert.equal(f.a, 3);
  assert.deepEqual(f.log.filter((e) => e.code === 'faul').map((e) => e.delta), [-1, -1]);
  // Przechwyt: rywal −1, Ty +1
  const p = settleDuel(a, { picks: [], cards: [{ code: 'przechwyt', kind: 'tactic' }] }, facts);
  assert.deepEqual([p.a, p.b], [4, 1]);
  assert.deepEqual(settleDuel({ picks: [], cards: [] }, { picks: [], cards: [{ code: 'przechwyt', kind: 'tactic' }] }, facts), { a: 0, b: 0, log: [] }); // bez kart piłkarzy nic nie przejmuje
  // Pressing wyłącza taktyki rywala, karty piłkarzy działają dalej
  const def: Side = { picks: [], cards: [{ code: 'faul', kind: 'tactic' }, { code: 'mur', kind: 'tactic', matchId: 2 }] };
  const pr = settleDuel({ ...a, cards: [...a.cards, { code: 'pressing', kind: 'tactic' }] }, def, facts);
  assert.equal(pr.a, 5);
  // Dwa Pressingi kasują się nawzajem (i resztę taktyk)
  const both = settleDuel({ ...a, cards: [...a.cards, { code: 'pressing', kind: 'tactic' }] }, { ...def, cards: [...def.cards, { code: 'pressing', kind: 'tactic' }] }, facts);
  assert.equal(both.a, 5);
});

test('Szpieg: 10 minut z puli kart, 2 karty z ręki rywala (koszt w SQL play_cards ten sam)', () => {
  assert.equal(SPY_COST, 10);
  assert.equal(SPY_REVEALS, 2);
});

test('sprzedaż za połowę ceny: zakup i sprzedaż zawsze kosztują (nie da się kręcić monet)', () => {
  assert.deepEqual([sellPrice(TIER_PRICE.bronze), sellPrice(TIER_PRICE.silver), sellPrice(TIER_PRICE.gold)], [7, 20, 40]);
  for (const p of Object.values(TIER_PRICE)) assert.ok(sellPrice(p) < p);
});
