import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formOf, type Match } from './form.ts';

const m = (home_team_id: number, away_team_id: number, hg: number | null, ag: number | null, status: string, day: number): Match =>
  ({ home: `T${home_team_id}`, away: `T${away_team_id}`, home_team_id, away_team_id, home_goals: hg, away_goals: ag, status, kickoff: new Date(Date.UTC(2026, 11, day)).toISOString() });

test('forma: 5 ostatnich zakończonych z perspektywy drużyny, najbliższy niezaczęty mecz', () => {
  const now = Date.UTC(2026, 11, 10);
  const ms = [m(1, 2, 0, 1, 'FT', 1), m(3, 1, 0, 2, 'FT', 2), m(1, 4, 1, 1, 'FT', 3), m(5, 1, 3, 0, 'FT', 4), m(1, 6, 2, 0, 'FT', 5), m(7, 1, 1, 1, 'FT', 6),
    m(1, 8, 1, 0, 'LIVE', 9), m(1, 9, null, null, 'PST', 11), m(10, 1, null, null, 'NS', 12), m(1, 11, null, null, 'NS', 19)];
  const r = formOf(ms, 1, now);
  assert.deepEqual(r.form, ['w', 'd', 'l', 'w', 'd']); // bez pierwszej porażki (6. od końca) i bez meczu na żywo
  assert.equal(r.next, 'T10');
  assert.deepEqual(formOf([], 1, now), { form: [], next: null });
});
