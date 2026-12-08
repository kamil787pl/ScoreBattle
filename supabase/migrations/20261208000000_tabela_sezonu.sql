-- 8.12.2026: tabela ligi liczy cały sezon (wszystkie cykle). Wcześniej pokazywała tylko bieżący cykl,
-- więc po starcie nowego cyklu wyniki poprzednich kolejek znikały z tabeli. Z numerem cyklu nadal daje tabelę cyklu (trofea).
create or replace function public.league_table(p_league uuid, p_cycle integer default null)
returns table(user_id uuid, nick text, played int, won int, drawn int, lost int, gf int, ga int, pts int)
language sql stable security definer set search_path = '' as $$
  with ds as (select d.* from public.duels d where d.league_id = p_league and (p_cycle is null or d.cycle = p_cycle)),
  g as (
    select home_user u, home_score f, away_score a from ds where settled_at is not null
    union all
    select away_user, away_score, home_score from ds where settled_at is not null),
  who as (
    select m.user_id u from public.league_members m where m.league_id = p_league and m.left_at is null
    union select home_user from ds union select away_user from ds)
  select w.u, p.nick, count(g.u)::int, count(*) filter (where g.f > g.a)::int, count(*) filter (where g.f = g.a)::int,
         count(*) filter (where g.f < g.a)::int, coalesce(sum(g.f), 0)::int, coalesce(sum(g.a), 0)::int,
         (3 * count(*) filter (where g.f > g.a) + count(*) filter (where g.f = g.a))::int
  from who w join public.profiles p on p.id = w.u left join g on g.u = w.u
  where public.is_league_member(p_league)
  group by w.u, p.nick
  order by 9 desc, coalesce(sum(g.f), 0) - coalesce(sum(g.a), 0) desc, 7 desc $$;
