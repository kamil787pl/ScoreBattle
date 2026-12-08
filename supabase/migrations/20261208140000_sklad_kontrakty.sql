-- 8.12.2026: skład zamiast talii i ręki + kontrakty.
-- 1. Bez losowania: ręka = wszyscy Twoi piłkarze (najwyżej 11, co najmniej 1 bramkarz). Kogo wystawisz, decyduje budżet 90 minut.
--    Skład zamyka się z końcem skreśleń jak dotąd: kupiony później gra od następnej kolejki.
--    Skład może mieć od 0 do 11 piłkarzy (bez wymogu bramkarza): można grać samymi typami i taktykami.
-- 2. Kontrakt: piłkarz ma 8 występów (także bramkarz ze startu). Występ = karta zagrana w rozliczonej kolejce, której mecz się odbył. Po ostatnim karta znika (spent).
-- 3. Taktyki tanieją z 15 do 10 monet (symulacja: zasady-kontrola/2026-12-08-warianty.md).
-- Nikt na produkcji nie ma więcej niż 11 piłkarzy (8.12: najwięcej 4), więc bez zwrotów za nadmiar.

alter table public.user_cards add column if not exists uses_left smallint check (uses_left >= 0);

-- Obecni piłkarze (także bramkarze) dostają pełny kontrakt.
update public.user_cards u set uses_left = 8 from public.card_catalog cc
  where cc.code = u.code and cc.kind in ('player', 'gk') and not u.spent and u.uses_left is null;

update public.card_catalog set price = 10 where kind = 'tactic' and price is not null;

-- Start: bramkarz z normalnym kontraktem.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, nick) values (new.id, left(case when char_length(split_part(new.email, '@', 1)) >= 2 then split_part(new.email, '@', 1) else 'gracz' end, 24)); -- nick musi mieć 2-24 znaki
  insert into public.user_cards(user_id, code)
    select new.id, c from unnest(array['pewniak','kontra','mur','faul']) c;
  insert into public.user_cards(user_id, code, uses_left)
    select new.id, code, 8 from public.card_catalog where kind = 'gk' and tier = 'bronze' and price is not null order by random() limit 1;
  return new;
end $$;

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
        where u.user_id = uid and not u.spent and cc.kind in ('player', 'gk')) >= 11 then raise exception 'deck_full'; end if;
  end if;
  update public.profiles set coins = coins - pr where id = uid and coins >= pr returning coins into left_coins;
  if left_coins is null then raise exception 'coins'; end if;
  insert into public.user_cards(user_id, code, uses_left) values (uid, p_code, case when k <> 'tactic' then 8 end);
  insert into public.coin_events(user_id, delta, reason) values (uid, -pr, 'buy:' || p_code);
  return left_coins;
end $$;

create or replace function public.sell_card(p_card uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cat public.card_catalog; got int; left_coins int;
begin
  if uid is null then raise exception 'auth'; end if;
  select cc.* into cat from public.user_cards u join public.card_catalog cc on cc.code = u.code
    where u.id = p_card and u.user_id = uid and not u.spent and cc.kind in ('player', 'gk');
  if cat.code is null then raise exception 'card'; end if;
  if exists(select 1 from public.hands h join public.duels d on d.id = h.duel_id join public.rounds r on r.id = d.round_id
            where h.user_id = uid and p_card = any(h.card_ids) and d.settled_at is null and now() >= r.bans_deadline) then raise exception 'locked'; end if;
  got := coalesce(cat.price, 0) / 2;
  update public.user_cards set spent = true where id = p_card;
  update public.hands set card_ids = array_remove(card_ids, p_card) where user_id = uid and p_card = any(card_ids);
  update public.profiles set coins = coins + got where id = uid returning coins into left_coins;
  insert into public.coin_events(user_id, delta, reason) values (uid, got, 'sell:' || cat.code);
  return left_coins;
end $$;

-- Ręka = cały skład (bez losowania, także pusty). Po końcu skreśleń zamrożona.
create or replace function public.draw_hand(p_duel uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare c record; h uuid[];
begin
  select * into c from public.duel_ctx(p_duel);
  select card_ids into h from public.hands where duel_id = p_duel and user_id = auth.uid();
  if now() >= (c.r).picks_deadline and h is null then raise exception 'deadline'; end if;
  if now() >= (c.r).bans_deadline and h is not null then return h; end if; -- skład zamknięty ze skreśleniami: kupiony piłkarz wejdzie od następnej kolejki
  h := coalesce(array(select id from public.deck_source(auth.uid()) id order by id), '{}');
  insert into public.hands(duel_id, user_id, card_ids) values (p_duel, auth.uid(), h)
    on conflict (duel_id, user_id) do update set card_ids = excluded.card_ids where public.hands.card_ids is distinct from excluded.card_ids;
  return h;
end $$;

create or replace function public.send_spy(p_duel uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare c record; seen text[];
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).bans_deadline then raise exception 'deadline'; end if;
  perform public.draw_hand(p_duel);
  if (select spy_seen from public.hands where duel_id = p_duel and user_id = auth.uid()) is not null then raise exception 'used'; end if;
  -- Skład rywala zapisuje się teraz, żeby szpieg widział to, czym rywal naprawdę zagra.
  insert into public.hands(duel_id, user_id, card_ids)
    select p_duel, c.opp, coalesce(array(select id from public.deck_source(c.opp) id order by id), '{}')
    on conflict do nothing;
  select coalesce(array_agg(k.label), '{}') into seen from (
    select cc.name || ' (' || coalesce(cc.team_name, '?') || ')' label
    from public.hands h join public.user_cards u on u.id = any(h.card_ids) join public.card_catalog cc on cc.code = u.code
    where h.duel_id = p_duel and h.user_id = c.opp and not u.spent and cc.kind in ('player', 'gk')
    order by cc.rating desc nulls last, random() limit 2) k;
  update public.hands set spy_seen = seen where duel_id = p_duel and user_id = auth.uid();
  return seen;
end $$;

-- play_cards: jak dotąd + kontrakt. Kolejki zachodzą na siebie, więc piłkarz z 1 występem zagrany w nierozliczonej kolejce nie pójdzie w następnej.
create or replace function public.play_cards(p_duel uuid, p_plays jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare c record; h public.hands; total int; n int; tactics int; kinds int; spy int;
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).picks_deadline then raise exception 'deadline'; end if;
  if now() < (c.r).bans_reveal then raise exception 'early'; end if;
  select * into h from public.hands where duel_id = p_duel and user_id = auth.uid();
  if h.duel_id is null then raise exception 'hand'; end if;
  if (select count(distinct e->>'card_id') from jsonb_array_elements(p_plays) e) <> jsonb_array_length(p_plays) then raise exception 'dup'; end if;
  select coalesce(sum(cc.cost), 0), count(*), count(*) filter (where cc.kind not in ('player', 'gk')), count(distinct u.code) filter (where cc.kind not in ('player', 'gk'))
    into total, n, tactics, kinds
    from jsonb_array_elements(p_plays) e join public.user_cards u on u.id = (e->>'card_id')::uuid join public.card_catalog cc on cc.code = u.code
    where u.user_id = auth.uid() and not u.spent and (u.id = any(h.card_ids) or (cc.kind not in ('player', 'gk') and not exists(select 1 from public.plays o where o.card_id = u.id and o.duel_id <> p_duel)));
  if n <> jsonb_array_length(p_plays) then raise exception 'card'; end if;
  if tactics <> kinds then raise exception 'dup'; end if;
  if exists(select 1 from jsonb_array_elements(p_plays) e join public.user_cards u on u.id = (e->>'card_id')::uuid
            where u.uses_left is not null and u.uses_left <= (select count(*) from public.plays o join public.duels od on od.id = o.duel_id
                                                              where o.card_id = u.id and o.duel_id <> p_duel and od.settled_at is null))
    then raise exception 'contract'; end if;
  spy := (case when h.spy_seen is null then 0 else 10 end);
  if total + spy > 90 then raise exception 'minutes'; end if;
  if exists(select 1 from jsonb_array_elements(p_plays) e join public.user_cards u on u.id = (e->>'card_id')::uuid join public.card_catalog cc on cc.code = u.code
            where cc.needs_match and (e->>'match_id' is null
              or not exists(select 1 from public.matches m where m.id = (e->>'match_id')::bigint and m.round_id = (c.d).round_id)
              or exists(select 1 from public.bans b where b.duel_id = p_duel and b.match_id = (e->>'match_id')::bigint
                        and b.user_id = case when cc.code in ('kontra', 'mur') then auth.uid() else c.opp end)
              or (cc.code = 'pewniak' and not exists(select 1 from public.picks p where p.duel_id = p_duel and p.user_id = auth.uid() and p.match_id = (e->>'match_id')::bigint))))
    then raise exception 'match'; end if;
  if exists(select 1 from jsonb_array_elements(p_plays) e join public.user_cards u on u.id = (e->>'card_id')::uuid join public.card_catalog cc on cc.code = u.code
            join public.matches m on m.round_id = (c.d).round_id and cc.team_id in (m.home_team_id, m.away_team_id)
            join public.bans b on b.duel_id = p_duel and b.user_id = c.opp and b.match_id = m.id
            where cc.kind in ('player', 'gk'))
    then raise exception 'banned'; end if;
  delete from public.plays where duel_id = p_duel and user_id = auth.uid();
  insert into public.plays(duel_id, user_id, card_id, match_id)
    select p_duel, auth.uid(), (e->>'card_id')::uuid, case when cc.needs_match then nullif(e->>'match_id', '')::bigint end
    from jsonb_array_elements(p_plays) e join public.user_cards u on u.id = (e->>'card_id')::uuid join public.card_catalog cc on cc.code = u.code;
  return 90 - total - spy;
end $$;

-- Rozliczenie (settle-round, service_role): odejmuje występ, po ostatnim karta znika.
create or replace function public.use_contracts(p_cards uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.user_cards set uses_left = uses_left - 1, spent = spent or uses_left <= 1
  where id = any(p_cards) and uses_left > 0 $$;
revoke execute on function public.use_contracts(uuid[]) from public, anon, authenticated;
grant execute on function public.use_contracts(uuid[]) to service_role;

-- my_duel: jak dotąd + uses_left przy kartach.
create or replace function public.my_duel(p_duel uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c record; me uuid := auth.uid(); h public.hands;
begin
  select * into c from public.duel_ctx(p_duel);
  select * into h from public.hands where duel_id = p_duel and user_id = me;
  return jsonb_build_object(
    'duel', to_jsonb(c.d), 'round', to_jsonb(c.r), 'opponent', c.opp,
    'my_bans', (select coalesce(jsonb_agg(match_id), '[]') from public.bans where duel_id = p_duel and user_id = me),
    'banned_for_me', case when now() >= (c.r).bans_reveal then
      (select coalesce(jsonb_agg(match_id), '[]') from public.bans where duel_id = p_duel and user_id = c.opp) end,
    'my_picks', (select coalesce(jsonb_agg(jsonb_build_object('match_id', match_id, 'outcome', outcome)), '[]') from public.picks where duel_id = p_duel and user_id = me),
    'hand', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'code', x.code, 'kind', cc.kind, 'name', cc.name, 'cost', cc.cost, 'price', cc.price, 'rating', cc.rating, 'goals', cc.goals, 'assists', cc.assists, 'clean_sheets', cc.clean_sheets,
                     'team_id', cc.team_id, 'team_name', cc.team_name, 'position', cc.position, 'needs_match', cc.needs_match, 'description', cc.description, 'copies', x.copies, 'uses_left', x.uses_left)), '[]')
             from (select u.id, u.code, null::int copies, u.uses_left from public.user_cards u join public.card_catalog k on k.code = u.code
                     where u.id = any(coalesce(h.card_ids, '{}')) and k.kind in ('player', 'gk')
                   union all
                   select * from (select distinct on (u.code) u.id, u.code,
                       (select count(*)::int from public.user_cards v where v.user_id = me and v.code = u.code and not v.spent
                          and not exists(select 1 from public.plays o where o.card_id = v.id and o.duel_id <> p_duel)) copies, null::smallint uses_left
                     from public.user_cards u join public.card_catalog k on k.code = u.code
                     left join public.plays pl on pl.duel_id = p_duel and pl.user_id = me and pl.card_id = u.id
                     where u.user_id = me and k.kind not in ('player', 'gk') and ((not u.spent and not exists(select 1 from public.plays o where o.card_id = u.id and o.duel_id <> p_duel)) or pl.card_id is not null)
                     order by u.code, pl.card_id is null, u.acquired_at) t) x
             join public.card_catalog cc on cc.code = x.code),
    'my_plays', (select coalesce(jsonb_agg(jsonb_build_object('card_id', card_id, 'match_id', match_id)), '[]') from public.plays where duel_id = p_duel and user_id = me),
    'spy_seen', to_jsonb(h.spy_seen),
    'swapped', coalesce(h.swapped, false),
    'opp_picks', case when now() >= (c.r).reveal_at then
      (select coalesce(jsonb_agg(jsonb_build_object('match_id', match_id, 'outcome', outcome)), '[]') from public.picks where duel_id = p_duel and user_id = c.opp) end,
    'opp_plays', case when now() >= (c.r).reveal_at then
      (select coalesce(jsonb_agg(jsonb_build_object('name', cc.name, 'match_id', p.match_id)), '[]')
       from public.plays p join public.user_cards u on u.id = p.card_id join public.card_catalog cc on cc.code = u.code
       where p.duel_id = p_duel and p.user_id = c.opp) end);
end $$;
