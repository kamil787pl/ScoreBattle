-- 1.12.2026: pojedynki w każdej kolejce Premier League, także w środku tygodnia.
-- Terminy liczone od pierwszego meczu kolejki (sync-fixtures): skreślenia do 24 h przed nim i od razu odkryte, typy i karty do pierwszego gwizdka.
-- Kolejki mogą na siebie zachodzić, więc taktyka zagrana w jeszcze nierozliczonej kolejce nie może pójść drugi raz.

do $$ declare c text;
begin
  select conname into c from pg_constraint where conrelid = 'public.rounds'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%bans_reveal%';
  execute format('alter table public.rounds drop constraint %I', c);
end $$;
alter table public.rounds add constraint rounds_deadlines check (bans_deadline <= bans_reveal and bans_reveal <= picks_deadline and picks_deadline <= reveal_at);

-- Bez filtra "tylko weekend".
create or replace function public.schedule_league(p_league uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare l public.leagues; rid int; arr uuid[]; n int; i int; x uuid; y uuid; made int := 0;
begin
  for rid in select rr.id from public.rounds rr join public.leagues lg on lg.id = p_league and rr.season = lg.season
      where lg.started and rr.bans_deadline > now()
        and not exists(select 1 from public.duels d where d.league_id = p_league and d.round_id = rr.id)
      order by rr.number loop
    select * into l from public.leagues where id = p_league for update;
    if l.cycle_players is null or l.cycle_slot >= array_length(l.cycle_players, 1) - 1 then
      if exists(select 1 from public.duels d where d.league_id = p_league and d.settled_at is null) then exit; end if;
      select array_agg(user_id order by random()) into arr from public.league_members
        where league_id = p_league and left_at is null and not sitting_out;
      if coalesce(array_length(arr, 1), 0) < 2 then exit; end if;
      if array_length(arr, 1) % 2 = 1 then arr := arr || null::uuid; end if;
      update public.leagues set cycle = cycle + 1, cycle_players = arr, cycle_slot = 0 where id = p_league returning * into l;
    end if;
    arr := l.cycle_players; n := array_length(arr, 1);
    for i in 1 .. l.cycle_slot loop arr := arr[1:1] || arr[n:n] || arr[2:n - 1]; end loop;
    for i in 1 .. n / 2 loop
      x := arr[i]; y := arr[n + 1 - i];
      if x is not null and y is not null then  -- null = pauza w tej kolejce
        insert into public.duels(league_id, round_id, home_user, away_user, cycle) values (p_league, rid,
          case when (l.cycle_slot + i) % 2 = 0 then x else y end, case when (l.cycle_slot + i) % 2 = 0 then y else x end, l.cycle);
        made := made + 1;
      end if;
    end loop;
    update public.leagues set cycle_slot = cycle_slot + 1 where id = p_league;
  end loop;
  return made;
end $$;

-- Taktyka zagrana w innym nierozliczonym pojedynku jest już zajęta.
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
    where u.user_id = auth.uid() and not u.spent and (u.id = any(h.card_ids) or (cc.kind not in ('player', 'gk') and not exists(select 1 from public.plays o where o.card_id = u.id and o.duel_id <> p_duel)));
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
                       (select count(*)::int from public.user_cards v where v.user_id = me and v.code = u.code and not v.spent
                          and not exists(select 1 from public.plays o where o.card_id = v.id and o.duel_id <> p_duel)) copies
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
