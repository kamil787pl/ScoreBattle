-- 2.12.2026: bez kolekcji. Wszyscy Twoi piłkarze to talia (najwyżej 15, co najmniej 1 bramkarz).
-- Żeby kupić nowego przy pełnej talii, sprzedajesz któregoś za połowę obecnej ceny w sklepie.
-- Sprzedany piłkarz zostaje w user_cards jako spent (historia zagrań się nie sypie), więc można go potem odkupić.

create or replace function public.deck_source(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select u.id from public.user_cards u join public.card_catalog cc on cc.code = u.code
  where u.user_id = p_user and not u.spent and cc.kind in ('player', 'gk') $$;

-- Zapisane talie nic już nie znaczą. shortcut: set_deck zostaje jako nieszkodliwa funkcja, dopóki ekran Ręki ma edytor talii; usunąć razem z nim.
delete from public.decks;

create or replace function public.buy_card(p_code text) returns integer
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pr int; k text; left_coins int;
begin
  if uid is null then raise exception 'auth'; end if;
  select price, kind into pr, k from public.card_catalog where code = p_code and kind in ('player', 'gk', 'tactic');
  if pr is null then raise exception 'card'; end if;
  if k <> 'tactic' then
    if exists(select 1 from public.user_cards where user_id = uid and code = p_code and not spent) then raise exception 'owned'; end if;
    if (select count(*) from public.user_cards u join public.card_catalog cc on cc.code = u.code
        where u.user_id = uid and not u.spent and cc.kind in ('player', 'gk')) >= 15 then raise exception 'deck_full'; end if;
  end if;
  update public.profiles set coins = coins - pr where id = uid and coins >= pr returning coins into left_coins;
  if left_coins is null then raise exception 'coins'; end if;
  insert into public.user_cards(user_id, code) values (uid, p_code);
  insert into public.coin_events(user_id, delta, reason) values (uid, -pr, 'buy:' || p_code);
  return left_coins;
end $$;

-- Sprzedaż piłkarza za połowę obecnej ceny (rules.ts: SELL_SHARE). Nie z ręki zamkniętej skreśleniami i nie ostatniego bramkarza.
create or replace function public.sell_card(p_card uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cat public.card_catalog; got int; left_coins int;
begin
  if uid is null then raise exception 'auth'; end if;
  select cc.* into cat from public.user_cards u join public.card_catalog cc on cc.code = u.code
    where u.id = p_card and u.user_id = uid and not u.spent and cc.kind in ('player', 'gk');
  if cat.code is null then raise exception 'card'; end if;
  if cat.kind = 'gk' and (select count(*) from public.user_cards u join public.card_catalog cc on cc.code = u.code
      where u.user_id = uid and not u.spent and cc.kind = 'gk') <= 1 then raise exception 'deck_gk'; end if;
  if exists(select 1 from public.hands h join public.duels d on d.id = h.duel_id join public.rounds r on r.id = d.round_id
            where h.user_id = uid and p_card = any(h.card_ids) and d.settled_at is null and now() >= r.bans_deadline) then raise exception 'locked'; end if;
  got := coalesce(cat.price, 0) / 2;
  update public.user_cards set spent = true where id = p_card;
  update public.hands set card_ids = array_remove(card_ids, p_card) where user_id = uid and p_card = any(card_ids); -- ręka dobierze kogoś z talii
  update public.profiles set coins = coins + got where id = uid returning coins into left_coins;
  insert into public.coin_events(user_id, delta, reason) values (uid, got, 'sell:' || cat.code);
  return left_coins;
end $$;
revoke execute on function public.sell_card(uuid) from public, anon;
grant execute on function public.sell_card(uuid) to authenticated;

-- Profil: piłkarze to obecna talia (bez sprzedanych), a sprzedaż nie liczy się do zarobionych monet.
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
    'players_owned', (select count(*) from public.user_cards u join public.card_catalog c on c.code = u.code where u.user_id = auth.uid() and not u.spent and c.kind in ('player', 'gk')),
    'earned', (select coalesce(sum(delta), 0) from public.coin_events where user_id = auth.uid() and delta > 0 and reason not like 'sell:%'),
    'spent', (select coalesce(-sum(delta), 0) from public.coin_events where user_id = auth.uid() and delta < 0)) $$;
