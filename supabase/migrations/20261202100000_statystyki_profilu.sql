-- 2.12.2026: statystyki profilu jak w prototypie, pod obecne zasady (3 typy, skreślenia, karty, taktyki, monety).
-- Typy, zagrania i ruchy monet nie są czytelne wprost (RLS), więc profil dostaje tylko własne liczby z jednej funkcji.
-- Liczy wyłącznie rozliczone pojedynki. Ryzykowny typ = kurs >= 3.50 (rules.ts: RISKY_ODDS).
create or replace function public.my_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  with p as (
    select d.id duel, m.kickoff, m.id mid, p.outcome,
           case p.outcome when 0 then m.odds_home when 1 then m.odds_draw else m.odds_away end >= 3.5 risky,
           p.outcome = case when m.home_goals > m.away_goals then 0 when m.home_goals = m.away_goals then 1 else 2 end hit
    from public.picks p join public.duels d on d.id = p.duel_id join public.matches m on m.id = p.match_id
    where p.user_id = auth.uid() and d.settled_at is not null and m.home_goals is not null),
  s as (select hit, row_number() over (order by kickoff, mid) - row_number() over (partition by hit order by kickoff, mid) grp from p),
  pl as (
    select u.code, c.kind from public.plays x join public.duels d on d.id = x.duel_id
      join public.user_cards u on u.id = x.card_id join public.card_catalog c on c.code = u.code
    where x.user_id = auth.uid() and d.settled_at is not null)
  select jsonb_build_object(
    'since', (select created_at from public.profiles where id = auth.uid()),
    'picks', (select count(*) from p),
    'hits', (select count(*) filter (where hit) from p),
    'risky', (select count(*) filter (where risky) from p),
    'risky_hits', (select count(*) filter (where risky and hit) from p),
    'risky_round', (select coalesce(max(n), 0) from (select count(*) n from p where risky and hit group by duel) r),
    'streak', (select coalesce(max(n), 0) from (select count(*) n from s where hit group by grp) r),
    'outcomes', (select jsonb_build_array(count(*) filter (where outcome = 0), count(*) filter (where outcome = 1), count(*) filter (where outcome = 2)) from p),
    'plays', (select coalesce(jsonb_object_agg(code, n), '{}') from (select code, count(*) n from pl group by code) r),
    'tactics', (select count(*) from pl where kind not in ('player', 'gk')),
    'players_owned', (select count(*) from public.user_cards u join public.card_catalog c on c.code = u.code where u.user_id = auth.uid() and c.kind in ('player', 'gk')),
    'earned', (select coalesce(sum(delta), 0) from public.coin_events where user_id = auth.uid() and delta > 0),
    'spent', (select coalesce(-sum(delta), 0) from public.coin_events where user_id = auth.uid() and delta < 0)) $$;
revoke execute on function public.my_stats() from public, anon;
grant execute on function public.my_stats() to authenticated;
