-- 1.12.2026: taktyki jednorazowe i kupowane za monety; nowe karty na rywala: Faul, Przechwyt (zamiast VAR), Pressing; Mur 10'; bramkarz na start.
-- Taktyki nie siedzą w talii: grasz je z zapasu (w ręce widać po jednej z każdego rodzaju i liczbę sztuk). Talia i ręka to piłkarze.

insert into public.card_catalog(code, kind, name, cost, price, needs_match, description) values
  ('faul',      'tactic', 'Faul',      20, 15, false, 'Najlepsza karta piłkarza rywala w tej kolejce daje 0.'),
  ('przechwyt', 'tactic', 'Przechwyt', 20, 15, false, 'Pierwszy punkt z karty piłkarza rywala przechodzi na Ciebie.'),
  ('pressing',  'tactic', 'Pressing',  30, 15, false, 'Taktyki rywala w tej kolejce nie działają.');
update public.card_catalog set price = 15 where code in ('pewniak', 'kontra', 'mur');
update public.card_catalog set cost = 10 where code = 'mur';
-- VAR graczy zamienia się w Przechwyt (także zagrany w nierozliczonej kolejce).
update public.user_cards set code = 'przechwyt' where code = 'var';
delete from public.card_catalog where code = 'var';

-- Talia to tylko piłkarze: taktyki wypadają z zapisanych talii; talia z mniej niż 15 piłkarzami znika (talią jest wtedy cała kolekcja).
update public.decks d set card_ids = array(
  select x from unnest(d.card_ids) x join public.user_cards u on u.id = x join public.card_catalog cc on cc.code = u.code where cc.kind in ('player', 'gk'));
delete from public.decks where cardinality(card_ids) < 15;

-- Losowy brązowy bramkarz: na start i dla graczy, którzy go nie mają (talia wymaga bramkarza).
insert into public.user_cards(user_id, code)
  select p.id, (select code from public.card_catalog where kind = 'gk' and tier = 'bronze' and price is not null and p.id is not null order by random() limit 1) -- p.id: losowanie osobno dla każdego gracza
  from public.profiles p
  where not exists(select 1 from public.user_cards u join public.card_catalog cc on cc.code = u.code where u.user_id = p.id and cc.kind = 'gk')
    and exists(select 1 from public.card_catalog where kind = 'gk' and tier = 'bronze' and price is not null);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, nick) values (new.id, left(case when char_length(split_part(new.email, '@', 1)) >= 2 then split_part(new.email, '@', 1) else 'gracz' end, 24)); -- nick musi mieć 2-24 znaki
  insert into public.user_cards(user_id, code)
    select new.id, c from unnest(array['pewniak','kontra','mur','przechwyt']) c;
  insert into public.user_cards(user_id, code)
    select new.id, code from public.card_catalog where kind = 'gk' and tier = 'bronze' and price is not null order by random() limit 1;
  return new;
end $$;

create or replace function public.deck_source(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select u.id from public.user_cards u join public.card_catalog cc on cc.code = u.code
  where u.user_id = p_user and not u.spent and cc.kind in ('player', 'gk')
    and (not exists(select 1 from public.decks d where d.user_id = p_user)
         or exists(select 1 from public.decks d where d.user_id = p_user and u.id = any(d.card_ids))) $$;

create or replace function public.set_deck(p_cards uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare n int; gk int;
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  select count(distinct u.id), count(distinct u.id) filter (where cc.kind = 'gk') into n, gk
    from public.user_cards u join public.card_catalog cc on cc.code = u.code
    where u.id = any(p_cards) and u.user_id = auth.uid() and not u.spent and cc.kind in ('player', 'gk');
  if n <> 15 or array_length(p_cards, 1) <> 15 then raise exception 'deck'; end if;
  if gk < 1 then raise exception 'deck_gk'; end if;
  insert into public.decks(user_id, card_ids) values (auth.uid(), p_cards)
    on conflict (user_id) do update set card_ids = excluded.card_ids;
end $$;

-- Taktyki: wiele sztuk, każda jednorazowa. Piłkarza masz najwyżej raz.
create or replace function public.buy_card(p_code text) returns integer
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pr int; k text; left_coins int;
begin
  if uid is null then raise exception 'auth'; end if;
  select price, kind into pr, k from public.card_catalog where code = p_code and kind in ('player', 'gk', 'tactic');
  if pr is null then raise exception 'card'; end if;
  if k <> 'tactic' and exists(select 1 from public.user_cards where user_id = uid and code = p_code) then raise exception 'owned'; end if;
  update public.profiles set coins = coins - pr where id = uid and coins >= pr returning coins into left_coins;
  if left_coins is null then raise exception 'coins'; end if;
  insert into public.user_cards(user_id, code) values (uid, p_code);
  insert into public.coin_events(user_id, delta, reason) values (uid, -pr, 'buy:' || p_code);
  return left_coins;
end $$;

-- p_plays: [{"card_id": "...", "match_id": 123 | null}]. Piłkarze z ręki, taktyki z zapasu (każdy rodzaj raz). Budżet 90 minut minus szpieg.
create or replace function public.play_cards(p_duel uuid, p_plays jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare c record; h public.hands; total int; n int; tactics int; kinds int; spy int;
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).picks_deadline then raise exception 'deadline'; end if;
  select * into h from public.hands where duel_id = p_duel and user_id = auth.uid();
  if h.duel_id is null then raise exception 'hand'; end if;
  if (select count(distinct e->>'card_id') from jsonb_array_elements(p_plays) e) <> jsonb_array_length(p_plays) then raise exception 'dup'; end if;
  select coalesce(sum(cc.cost), 0), count(*), count(*) filter (where cc.kind not in ('player', 'gk')), count(distinct u.code) filter (where cc.kind not in ('player', 'gk'))
    into total, n, tactics, kinds
    from jsonb_array_elements(p_plays) e join public.user_cards u on u.id = (e->>'card_id')::uuid join public.card_catalog cc on cc.code = u.code
    where u.user_id = auth.uid() and not u.spent and (u.id = any(h.card_ids) or cc.kind not in ('player', 'gk'));
  if n <> jsonb_array_length(p_plays) then raise exception 'card'; end if;
  if tactics <> kinds then raise exception 'dup'; end if;
  spy := (case when h.spy_seen is null then 0 else 15 end);
  if total + spy > 90 then raise exception 'minutes'; end if;
  -- Karty wymagające meczu: mecz z tej kolejki. Kontra i Mur celują w mecz rywala (nie ten, który mu skreśliłem),
  -- pozostałe w mój mecz (nie skreślony mi), a Pewniak tylko w mój typ.
  if exists(select 1 from jsonb_array_elements(p_plays) e join public.user_cards u on u.id = (e->>'card_id')::uuid join public.card_catalog cc on cc.code = u.code
            where cc.needs_match and (e->>'match_id' is null
              or not exists(select 1 from public.matches m where m.id = (e->>'match_id')::bigint and m.round_id = (c.d).round_id)
              or exists(select 1 from public.bans b where b.duel_id = p_duel and b.match_id = (e->>'match_id')::bigint
                        and b.user_id = case when cc.code in ('kontra', 'mur') then auth.uid() else c.opp end)
              or (cc.code = 'pewniak' and not exists(select 1 from public.picks p where p.duel_id = p_duel and p.user_id = auth.uid() and p.match_id = (e->>'match_id')::bigint))))
    then raise exception 'match'; end if;
  -- Piłkarz i bramkarz liczą się w meczu swojej drużyny: ten mecz nie może być mi skreślony.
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

-- my_duel: ręka = piłkarze z losowania + po jednej taktyce każdego rodzaju z zapasu (zagrana w tym meczu ma pierwszeństwo) z liczbą sztuk.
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
                     'team_id', cc.team_id, 'team_name', cc.team_name, 'position', cc.position, 'needs_match', cc.needs_match, 'description', cc.description, 'copies', x.copies)), '[]')
             from (select u.id, u.code, null::int copies from public.user_cards u join public.card_catalog k on k.code = u.code
                     where u.id = any(coalesce(h.card_ids, '{}')) and k.kind in ('player', 'gk')
                   union all
                   select * from (select distinct on (u.code) u.id, u.code,
                       (select count(*)::int from public.user_cards v where v.user_id = me and v.code = u.code and not v.spent) copies
                     from public.user_cards u join public.card_catalog k on k.code = u.code
                     left join public.plays pl on pl.duel_id = p_duel and pl.user_id = me and pl.card_id = u.id
                     where u.user_id = me and k.kind not in ('player', 'gk') and (not u.spent or pl.card_id is not null)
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
