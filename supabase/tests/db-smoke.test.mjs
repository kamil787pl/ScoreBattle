// Test dymny schematu bez Supabase: Postgres w pamięci (PGlite) + atrapa schematu auth.
// Uruchom: npm run test:db
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const dir = new URL('../migrations/', import.meta.url);
const db = new PGlite();
const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
const as = async (uid, sql, params) => {
  await db.exec(`reset role; select set_config('test.uid', '${uid}', false); set role authenticated;`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec('reset role'); }
};

test('migracje, uprawnienia i przebieg kolejki', async () => {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
  const files = readdirSync(dir).sort();
  for (const f of files) await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  // Poprawki nazw z football-data trafiają do kart i meczów (migracja 20261202130000_nazwy)
  await db.exec(`insert into public.card_catalog(code, kind, name, cost, price, player_id, team_id, team_name, position)
      values ('p:140194', 'player', 'Kiernan Dewsbury Hall', 15, 30, 140194, 62, 'Everton', 'MID'), ('p:9', 'player', 'Murillo', 15, 30, 9, 351, 'Nottingham', 'DEF');`);
  await db.exec(readFileSync(new URL(files.find((f) => f.endsWith('_nazwy.sql')), dir), 'utf8'));
  assert.deepEqual((await db.query(`select name, team_name from public.card_catalog where code in ('p:140194', 'p:9') order by code`)).rows,
    [{ name: 'Kiernan Dewsbury-Hall', team_name: 'Everton' }, { name: 'Murillo', team_name: 'Nottingham Forest' }]);
  await db.exec(`delete from public.card_catalog where code in ('p:140194', 'p:9')`);
  await db.exec(`grant usage on schema public to authenticated;
    insert into auth.users values ('${A}', 'ala@x.pl'), ('${B}', 'bartek@x.pl');
    insert into public.rounds(season, number, bans_deadline, bans_reveal, picks_deadline, reveal_at)
      values (2026, 13, now() + interval '1 day', now() + interval '2 days', now() + interval '3 days', date_trunc('week', now()) + interval '19 days 12 hours'); -- sobota: kolejka weekendowa
    insert into public.matches(id, round_id, kickoff, home, away, home_team_id, away_team_id, odds_home, odds_draw, odds_away)
      select g, 1, now() + interval '5 days', 'H' || g, 'A' || g, g * 10, g * 10 + 1, 1.5, 3.4, 5.0 from generate_series(1, 10) g;`);

  // Startowa talia i monety
  assert.equal((await as(A, 'select count(*)::int n from public.user_cards'))[0].n, 4); // Pewniak, Kontra, Mur, Przechwyt (bramkarza brak, bo katalog pusty)
  // Skład to najwyżej 11 piłkarzy: 10 z pola i bramkarz (taktyki są poza składem)
  await db.exec(`insert into public.card_catalog(code, kind, name, cost, price, player_id, team_id, position)
      select 'p:' || g, 'player', 'Piłkarz ' || g, 15, 30, g, 10, 'FWD' from generate_series(1, 14) g;
    update public.card_catalog set rating = 92, goals = 3, assists = 1 where code like 'p:%';
    insert into public.card_catalog(code, kind, name, cost, price, player_id, team_id, position) values ('g:1', 'gk', 'Bramkarz', 15, 30, 100, 10, 'GK');
    insert into public.user_cards(user_id, code, uses_left) select '${A}', code, 8 from public.card_catalog where code = 'g:1';
    insert into public.user_cards(user_id, code, uses_left) select '${A}', code, 8 from public.card_catalog where code like 'p:%' and player_id <= 10;
    insert into public.user_cards(user_id, code) values ('${B}', 'p:1'), ('${B}', 'p:2');`);
  const mine = (await as(A, `select array_agg(id) ids from public.user_cards where code like 'p:%' or code like 'g:%'`))[0].ids;
  assert.equal(mine.length, 11);
  // Skład = wszyscy piłkarze, najwyżej 11. Pełna talia: najpierw sprzedaj (połowa ceny), potem kupuj.
  await db.exec(`insert into public.card_catalog(code, kind, name, cost, price, player_id, team_id, position, rating, goals, assists) values ('p:15', 'player', 'Piłkarz 15', 15, 30, 15, 10, 'FWD', 92, 3, 1)`);
  await assert.rejects(as(A, `select public.buy_card('p:15')`), /deck_full/);
  const idOf = async (code) => (await as(A, `select id from public.user_cards where code = $1 and not spent`, [code]))[0].id;
  await assert.rejects(as(B, `select public.sell_card($1)`, [await idOf('p:10')]), /card/); // cudzej karty nie sprzedasz
  await assert.rejects(as(A, `select public.sell_card($1)`, [await idOf('mur')]), /card/); // taktyki się nie sprzedaje
  assert.equal((await as(A, `select public.sell_card($1) c`, [await idOf('p:10')]))[0].c, 115);
  assert.equal((await as(A, `select public.buy_card('p:15') c`))[0].c, 85);
  await assert.rejects(as(A, `select public.buy_card('p:10')`), /deck_full/);
  assert.equal((await as(A, `select public.my_stats() s`))[0].s.players_owned, 11);
  assert.equal((await as(A, `select uses_left from public.user_cards where code = 'p:15'`))[0].uses_left, 8); // kupiony: kontrakt na 8 meczów
  await db.exec(`update public.profiles set coins = 100 where id = '${A}'`);
  assert.equal((await as(A, 'select coins from public.profiles where id = auth.uid()'))[0].coins, 100);
  // Bezpośredni zapis zablokowany
  await assert.rejects(as(A, `update public.profiles set coins = 9999`));
  await assert.rejects(as(A, `select * from public.picks`));

  const code = (await as(A, `select public.create_league('Piątkowa Paka', 2026) c`))[0].c;
  await as(B, `select public.join_league($1)`, [code]);
  assert.equal((await as(A, `select public.start_season(id) n from public.leagues`))[0].n, 1);
  const duel = (await as(A, 'select id from public.duels'))[0].id;

  await as(A, `select public.submit_bans($1, array[1,2]::bigint[])`, [duel]);
  await assert.rejects(as(A, `select public.submit_bans($1, array[1,1]::bigint[])`, [duel]));
  await as(B, `select public.submit_bans($1, array[3,4]::bigint[])`, [duel]);
  // Typy dopiero po odkryciu skreśleń
  await assert.rejects(as(B, `select public.submit_picks($1, '[{"match_id":5,"outcome":0},{"match_id":6,"outcome":0},{"match_id":7,"outcome":0}]')`, [duel]));

  // Szpieg przed skreśleniami: 2 najmocniejsze karty z ręki rywala z drużyną; ręka rywala losuje się od razu i się nie zmienia
  const spy = (await as(A, `select public.send_spy($1) s`, [duel]))[0].s;
  assert.equal(spy.length, 2);
  assert.ok(spy.every((x) => / \(.+\)$/.test(x)), spy.join());
  const oppHand = (await db.query(`select card_ids from public.hands where user_id = '${B}'`)).rows[0].card_ids;
  const top = (await db.query(`select cc.name || ' (' || coalesce(cc.team_name, '?') || ')' l from public.user_cards u join public.card_catalog cc on cc.code = u.code
    where u.id = any($1::uuid[]) order by cc.rating desc nulls last limit 1`, [oppHand])).rows[0].l;
  assert.ok(spy.includes(top));
  assert.deepEqual((await as(B, `select public.draw_hand($1) h`, [duel]))[0].h, oppHand);
  await assert.rejects(as(A, `select public.send_spy($1)`, [duel]), /used/);
  const hand = (await as(A, `select public.draw_hand($1) h`, [duel]))[0].h;
  assert.equal(hand.length, 11); // bez losowania: cały skład
  const after = hand;
  await assert.rejects(as(A, `select public.swap_cards($1, $2::uuid[])`, [duel, hand.slice(0, 2)]), /does not exist/); // 8.12: bez wymiany
  assert.equal((await as(B, `select public.draw_hand($1) h`, [duel]))[0].h.length, 2); // B ma 2 piłkarzy; taktyki nie są losowane
  // Ręka połączona z talią: stara taktyka w ręce wypada, piłkarz kupiony w trakcie kolejki od razu dochodzi
  await db.exec(`update public.hands set card_ids = card_ids || (select id from public.user_cards where user_id = '${B}' and code = 'mur') where user_id = '${B}'`);
  await as(B, `select public.buy_card('p:3')`);
  const topped = (await as(B, `select public.draw_hand($1) h`, [duel]))[0].h;
  assert.equal(topped.length, 3);
  assert.ok((await as(B, `select public.my_duel($1) v`, [duel]))[0].v.hand.some((c) => c.code === 'p:3'));
  assert.deepEqual((await as(A, `select public.draw_hand($1) h`, [duel]))[0].h, after); // pełna ręka się nie zmienia
  const view = (await as(A, `select public.my_duel($1) v`, [duel]))[0].v;
  assert.equal(view.banned_for_me, null); // jeszcze przed czwartkiem
  assert.equal(view.opp_picks, null);
  const cards = view.hand;
  assert.ok(cards.filter((c) => c.kind === 'player').every((c) => c.rating === 92 && c.goals === 3 && c.assists === 1)); // ocena i statystyki z katalogu w ręce
  const cost = (codes) => cards.filter((c) => codes.includes(c.code)).reduce((s, c) => s + c.cost, 0);
  const free = cards.filter((c) => !c.needs_match && c.kind !== 'special');
  // Karty dopiero po odkryciu skreśleń (razem z typami)
  await assert.rejects(as(A, `select public.play_cards($1, $2)`, [duel, JSON.stringify([{ card_id: free[0].id }])]), /early/);
  await db.exec(`update public.rounds set bans_deadline = now() - interval '3 days', bans_reveal = now() - interval '1 day'`);
  // Ręka zamknięta ze skreśleniami: bez dobierania kupionych piłkarzy (szpieg widzi to, czym rywal zagra)
  const gkId = await idOf('g:1'); // ręka jest losowa: bramkarz dałby deck_gk zamiast locked
  await assert.rejects(as(A, `select public.sell_card($1)`, [after.find((id) => id !== gkId)]), /locked/); // karty z zamkniętej ręki nie sprzedasz
  await db.exec(`insert into public.user_cards(user_id, code) values ('${B}', 'p:4')`); // jak kupiony po skreśleniach
  assert.deepEqual((await as(B, `select public.draw_hand($1) h`, [duel]))[0].h, topped);
  await db.exec(`delete from public.user_cards where user_id = '${B}' and code = 'p:4'`);
  if (free.length) {
    const left = (await as(A, `select public.play_cards($1, $2) l`, [duel, JSON.stringify([{ card_id: free[0].id }])]))[0].l;
    assert.equal(left, 90 - 10 - cost([free[0].code]));
  }
  assert.deepEqual(cards.filter((c) => c.kind === 'tactic').map((c) => [c.code, c.copies]).sort(), [['faul', 1], ['kontra', 1], ['mur', 1], ['pewniak', 1]]); // taktyki z zapasu w ręce
  assert.equal(cards.filter((c) => c.kind !== 'tactic').length, 11);
  assert.equal(cards.find((c) => c.code === 'p:15').uses_left, 8);

  // Taktyki kupuje się wiele razy, piłkarza raz
  assert.equal((await as(A, `select public.buy_card('faul') c`))[0].c, 90); // taktyki po 10
  assert.equal((await as(A, `select public.buy_card('pewniak') c`))[0].c, 80);
  await assert.rejects(as(A, `select public.buy_card('p:1')`), /owned/);
  // Kilka kart naraz: wszystko albo nic
  await assert.rejects(as(A, `select public.buy_cards(array['mur', 'p:1'])`), /owned/);
  await assert.rejects(as(A, `select public.buy_cards(array['mur', 'mur', 'mur', 'mur', 'mur', 'mur', 'mur', 'mur', 'mur'])`), /coins/); // 90 monet > 80
  assert.equal((await as(A, `select coins from public.profiles where id = '${A}'`))[0].coins, 80); // nic nie zeszło
  assert.equal((await as(A, `select public.buy_cards(array['mur', 'kontra']) c`))[0].c, 60);
  assert.equal((await as(A, `select public.my_duel($1) v`, [duel]))[0].v.hand.find((c) => c.code === 'pewniak').copies, 2);

  const cardB = async (code) => (await as(B, `select id from public.user_cards where code = $1 order by acquired_at`, [code]))[0].id;
  const play = (plays) => as(B, `select public.play_cards($1, $2)`, [duel, JSON.stringify(plays)]);
  // Cudza karta albo piłkarz spoza ręki nie przejdzie
  await assert.rejects(play([{ card_id: mine[0] }]), /card/);
  // Dwie sztuki tej samej taktyki w jednej kolejce: nie
  await as(B, `select public.buy_card('faul')`); await as(B, `select public.buy_card('faul')`);
  const fauls = (await as(B, `select id from public.user_cards where code = 'faul'`)).map((r) => ({ card_id: r.id }));
  await assert.rejects(play(fauls), /dup/);
  await play([fauls[0]]);
  // Kontra celuje w mecz rywala: nie w mecz 3, który B mu skreślił
  await assert.rejects(play([{ card_id: await cardB('kontra'), match_id: 3 }]), /match/);
  await play([{ card_id: await cardB('kontra'), match_id: 1 }]);
  // Pewniak tylko na własny typ; po zmianie typów znika z odtypowanego meczu
  const picks = (ids) => as(B, `select public.submit_picks($1, $2)`, [duel, JSON.stringify(ids.map((match_id) => ({ match_id, outcome: 0 })))]);
  await assert.rejects(picks([3, 4, 5, 6, 7]), /count/); // 3 typy, nie 5
  await picks([3, 5, 6]);
  await assert.rejects(play([{ card_id: await cardB('pewniak'), match_id: 8 }]), /match/);
  await play([{ card_id: await cardB('pewniak'), match_id: 5 }, { card_id: await cardB('kontra'), match_id: 1 }]);
  await picks([3, 6, 8]);
  const left = await db.query(`select count(*)::int n from public.plays where user_id = '${B}'`);
  assert.equal(left.rows[0].n, 1); // została tylko Kontra
  // Karta bez wyboru meczu (Faul) nie zapisuje meczu podanego przez klienta
  await play([{ ...fauls[0], match_id: 9 }]);
  assert.equal((await db.query(`select match_id from public.plays where user_id = '${B}'`)).rows[0].match_id, null);
  // Kolejki zachodzą na siebie: Faul zagrany w nierozliczonej kolejce 13 nie pójdzie drugi raz w następnej
  await db.exec(`insert into public.rounds(season, number, bans_deadline, bans_reveal, picks_deadline, reveal_at)
      values (2026, 99, now() - interval '1 hour', now() - interval '1 hour', now() + interval '2 days', now() + interval '2 days');
    insert into public.duels(league_id, round_id, home_user, away_user, cycle)
      select league_id, (select id from public.rounds where number = 99), away_user, home_user, cycle from public.duels limit 1;`);
  const duel2 = (await db.query(`select d.id from public.duels d join public.rounds r on r.id = d.round_id where r.number = 99`)).rows[0].id;
  await as(B, `select public.draw_hand($1)`, [duel2]);
  const hand2 = (await as(B, `select public.my_duel($1) v`, [duel2]))[0].v.hand;
  assert.equal(hand2.find((c) => c.code === 'faul').copies, 2); // z 3 sztuk jedna zajęta w kolejce 13
  await assert.rejects(as(B, `select public.play_cards($1, $2)`, [duel2, JSON.stringify([fauls[0]])]), /card/);
  // Kontrakt: piłkarz z ostatnim występem zagrany w nierozliczonej kolejce 13 nie pójdzie w następnej
  const p3 = await cardB('p:3');
  await db.exec(`update public.user_cards set uses_left = 1 where id = '${p3}'; insert into public.plays(duel_id, user_id, card_id) values ('${duel}', '${B}', '${p3}')`);
  await assert.rejects(as(B, `select public.play_cards($1, $2)`, [duel2, JSON.stringify([{ card_id: p3 }])]), /contract/);
  await db.exec(`update public.user_cards set uses_left = 2 where id = '${p3}'`);
  await as(B, `select public.play_cards($1, $2)`, [duel2, JSON.stringify([{ card_id: p3 }])]);
  // Rozliczenie odejmuje występ (tylko serwer), po ostatnim karta znika
  await assert.rejects(as(B, `select public.use_contracts(array[$1]::uuid[])`, [p3]));
  const gkA = (await db.query(`select id from public.user_cards where user_id = '${A}' and code = 'g:1'`)).rows[0].id;
  await db.query(`select public.use_contracts(array[$1, $2]::uuid[])`, [p3, gkA]);
  assert.deepEqual((await db.query(`select uses_left, spent from public.user_cards where id = $1`, [p3])).rows[0], { uses_left: 1, spent: false });
  await db.query(`select public.use_contracts(array[$1]::uuid[])`, [p3]);
  assert.deepEqual((await db.query(`select uses_left, spent from public.user_cards where id = $1`, [p3])).rows[0], { uses_left: 0, spent: true });
  assert.deepEqual((await db.query(`select uses_left, spent from public.user_cards where id = $1`, [gkA])).rows[0], { uses_left: 7, spent: false });
  await db.exec(`update public.user_cards set uses_left = 8, spent = false where id = '${p3}'; delete from public.plays where card_id = '${p3}'`);
  await db.exec(`delete from public.duels where id = '${duel2}'; delete from public.rounds where number = 99;`);
  // Statystyki profilu: tylko rozliczone pojedynki i tylko własne liczby
  const stats = async (u) => (await as(u, 'select public.my_stats() s'))[0].s;
  assert.equal((await stats(B)).picks, 0);
  await db.exec(`update public.matches set home_goals = 2, away_goals = 0, status = 'FT' where id in (3, 6);
    update public.matches set home_goals = 1, away_goals = 1, status = 'FT' where id = 8;
    update public.matches set odds_home = 4.0 where id = 6;
    update public.duels set home_score = 2, away_score = 1, settled_at = now() where id = '${duel}';`);
  const sb = await stats(B);
  assert.deepEqual([sb.picks, sb.hits, sb.risky, sb.risky_hits, sb.risky_round, sb.streak], [3, 2, 1, 1, 1, 2]);
  assert.deepEqual(sb.outcomes, [3, 0, 0]);
  assert.deepEqual([sb.plays, sb.tactics, sb.players_owned], [{ faul: 1 }, 1, 3]);
  assert.deepEqual([sb.earned, sb.spent], [0, 50]); // p:3 za 30 + 2 × Faul po 10
  assert.equal((await stats(A)).picks, 0); // typy B nie liczą się A
  await assert.rejects(db.query(`set role anon; select public.my_stats()`).finally(() => db.exec('reset role')));
  await db.exec(`update public.duels set home_score = null, away_score = null, settled_at = null`); // test ligi niżej zaczyna od nierozliczonego cyklu
  const table = await as(A, `select * from public.league_table((select id from public.leagues))`);
  assert.equal(table.length, 2);
});

test('liga: zaproszenie, cykle, admin', async () => {
  const [C, D, E] = ['c', 'd', 'e'].map((x) => `00000000-0000-0000-0000-00000000000${x}`);
  await db.exec(`update public.card_catalog set tier = 'bronze' where code = 'g:1';
    insert into auth.users values ('${C}', 'c@x.pl'), ('${D}', 'd@x.pl'), ('${E}', 'e@x.pl')`);
  assert.deepEqual((await as(C, 'select code from public.user_cards order by code')).map((r) => r.code), ['faul', 'g:1', 'kontra', 'mur', 'pewniak']); // bramkarz na start
  const L = (await db.query('select id, invite_code from public.leagues')).rows[0];
  await assert.rejects(as(A, `select public.create_league('Druga', 2026)`), /one_league/);
  // Podgląd przed dołączeniem, dołączenie po starcie
  const pv = (await as(C, `select public.league_preview($1) p`, [L.invite_code.toLowerCase()]))[0].p;
  assert.deepEqual([pv.players, pv.member, pv.started], [2, false, true]);
  assert.equal((await as(C, 'select * from public.leagues')).length, 0); // RLS: przed dołączeniem nie widać
  await as(C, `select public.join_league($1)`, [L.invite_code]);
  await as(D, `select public.join_league($1)`, [L.invite_code]);
  await as(E, `select public.create_league('Inna', 2026)`);
  await assert.rejects(as(E, `select public.join_league($1)`, [L.invite_code]), /one_league/);

  // Nowy cykl dopiero po rozliczeniu poprzedniego; nowi gracze wchodzą od niego.
  // Kolejka 14 jest w środku tygodnia (pierwszy mecz we wtorek): też ma pojedynki.
  await db.exec(`insert into public.rounds(season, number, bans_deadline, bans_reveal, picks_deadline, reveal_at)
    select 2026, n, w + interval '2 days', w + interval '3 days', w + interval '4 days', w + interval '5 days 12 hours'
    from generate_series(14, 17) n, lateral (select date_trunc('week', now()) + n * interval '7 days' - case when n = 14 then interval '4 days' else interval '0' end w) x`);
  assert.equal((await db.query('select public.schedule_all() n')).rows[0].n, 0);
  await db.exec(`update public.duels set home_score = 3, away_score = 1, settled_at = now() where cycle = 1`);
  await db.query(`select public.after_round(1)`);
  const c2 = (await db.query(`select round_id, home_user, away_user from public.duels where league_id = '${L.id}' and cycle = 2`)).rows;
  assert.equal(c2.length, 6); // 4 graczy: 3 kolejki po 2 pojedynki
  assert.ok((await db.query(`select count(*)::int n from public.duels d join public.rounds r on r.id = d.round_id where r.number = 14`)).rows[0].n > 0); // od 1.12 także kolejki w tygodniu
  const pairs = new Set(c2.map((d) => [d.home_user, d.away_user].sort().join()));
  assert.equal(pairs.size, 6); // każdy z każdym raz
  assert.ok(c2.some((d) => [d.home_user, d.away_user].includes(C)));
  // A nie typował w kolejce 1: licznik pominięć
  assert.equal((await db.query(`select skipped from public.league_members where user_id = '${A}'`)).rows[0].skipped, 1);

  assert.equal((await as(A, `select * from public.league_table($1)`, [L.id])).length, 4);
  // Tabela sezonu: wynik z cyklu 1 (3:1) zostaje po starcie cyklu 2; z numerem cyklu = tabela cyklu
  const season = await as(A, `select * from public.league_table($1)`, [L.id]);
  assert.equal(season.reduce((n, r) => n + r.played, 0), 2);
  assert.equal(season.find((r) => r.played).pts + season.filter((r) => r.played)[1].pts, 3);
  assert.equal((await as(A, `select * from public.league_table($1, 2)`, [L.id])).reduce((n, r) => n + r.played, 0), 0);
  const champ = await as(A, `select * from public.league_champions($1)`, [L.id]);
  assert.equal(champ.length, 1);
  assert.equal(champ[0].cycle, 1);

  // Admin: tylko właściciel wyrzuca; wyrzucony zostaje w tabeli cyklu
  await assert.rejects(as(B, `select public.kick_member($1, $2)`, [L.id, D]), /owner/);
  await as(A, `select public.kick_member($1, $2)`, [L.id, D]);
  assert.equal((await as(D, 'select * from public.leagues')).length, 0);
  assert.ok((await as(A, `select * from public.league_table($1)`, [L.id])).some((r) => r.user_id === D));
  // Wyjście admina: admin przechodzi na najdłużej grającego
  await as(A, `select public.leave_league($1)`, [L.id]);
  assert.equal((await db.query(`select owner_id from public.leagues where id = '${L.id}'`)).rows[0].owner_id, B);
  await as(B, `select public.transfer_admin($1, $2)`, [L.id, C]);
  const code2 = (await as(C, `select public.reset_code($1) c`, [L.id]))[0].c;
  assert.notEqual(code2, L.invite_code);
  await assert.rejects(as(A, `select public.join_league($1)`, [L.invite_code]), /code/);
  await as(A, `select public.join_league($1)`, [code2]); // powrót tym samym kontem
  await as(C, `select public.delete_league($1)`, [L.id]);
  assert.equal((await db.query(`select count(*)::int n from public.duels where league_id = '${L.id}'`)).rows[0].n, 0);
});

test('harmonogram: sekret crona tylko z Vault i tylko dla serwera', async () => {
  await db.exec(`create schema vault; create table vault.decrypted_secrets(name text, decrypted_secret text);
    insert into vault.decrypted_secrets values ('cron_secret', 's3cret');`);
  await assert.rejects(as(A, `select public.cron_ok('s3cret')`), /permission/);
  await db.exec('set role service_role');
  try {
    assert.equal((await db.query(`select public.cron_ok('s3cret') ok`)).rows[0].ok, true);
    assert.equal((await db.query(`select public.cron_ok('zle') ok`)).rows[0].ok, false);
    assert.equal((await db.query(`select public.cron_ok(null) ok`)).rows[0].ok, false);
  } finally { await db.exec('reset role'); }
});

test('8.12: Przechwyt i Pressing wycofane ze zwrotem 15 monet za sztukę', async () => {
  const U = '00000000-0000-0000-0000-0000000000f1';
  await db.exec(`insert into auth.users values ('${U}', 'f1@x.pl');
    insert into public.user_cards(user_id, code) values ('${U}', 'przechwyt'), ('${U}', 'pressing'), ('${U}', 'pressing');`);
  const before = (await db.query(`select coins from public.profiles where id = '${U}'`)).rows[0].coins;
  const f = readdirSync(dir).find((x) => x.endsWith('_prostsze_zasady.sql'));
  await db.exec(readFileSync(new URL(f, dir), 'utf8')); // migracja jest powtarzalna
  assert.equal((await db.query(`select coins from public.profiles where id = '${U}'`)).rows[0].coins, before + 45);
  assert.equal((await db.query(`select count(*)::int n from public.user_cards where user_id = '${U}' and code in ('przechwyt','pressing') and not spent`)).rows[0].n, 0);
  await db.exec(readFileSync(new URL(f, dir), 'utf8')); // drugi raz nic nie zwraca
  assert.equal((await db.query(`select coins from public.profiles where id = '${U}'`)).rows[0].coins, before + 45);
  await assert.rejects(as(U, `select public.buy_card('pressing')`));
});

test('8.12: skład i kontrakty: wszyscy piłkarze (także bramkarz ze startu) dostają 8 meczów, taktyki po 10', async () => {
  const U = '00000000-0000-0000-0000-0000000000f2';
  await db.exec(`insert into auth.users values ('${U}', 'f2@x.pl');
    insert into public.card_catalog(code, kind, name, cost, price, player_id, team_id, position) values ('g:2', 'gk', 'Bramkarz 2', 10, 15, 102, 10, 'GK') on conflict do nothing;
    insert into public.user_cards(user_id, code, acquired_at) values ('${U}', 'g:2', now() + interval '1 day'), ('${U}', 'p:5', now() + interval '1 day');`); // g:1 dostał przy rejestracji
  const f = readdirSync(dir).find((x) => x.endsWith('_sklad_kontrakty.sql'));
  await db.exec(readFileSync(new URL(f, dir), 'utf8')); // migracja jest powtarzalna
  const rows = (await db.query(`select code, uses_left from public.user_cards where user_id = '${U}' and code like '%:%' order by code`)).rows;
  assert.deepEqual(rows, [{ code: 'g:1', uses_left: 8 }, { code: 'g:2', uses_left: 8 }, { code: 'p:5', uses_left: 8 }]);
  assert.deepEqual((await db.query(`select distinct price from public.card_catalog where kind = 'tactic' and price is not null`)).rows, [{ price: 10 }]);
});
