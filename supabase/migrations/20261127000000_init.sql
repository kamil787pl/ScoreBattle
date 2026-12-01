-- ScoreBattle: schemat startowy.
-- Wzorzec: RLS na każdej tabeli, revoke all dla anon/authenticated, zapisy wyłącznie przez funkcje
-- security definer z search_path = '' i pełnymi nazwami. Wynik meczu liczy tylko serwer (Edge Function settle-round).

-- ===== Tabele =====
create table public.profiles(
  id uuid primary key references auth.users(id) on delete cascade,
  nick text not null check (char_length(nick) between 2 and 24),
  coins integer not null default 100 check (coins >= 0),
  created_at timestamptz not null default now());

create table public.leagues(
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  invite_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  season integer not null,
  started boolean not null default false,
  -- Liga gra cyklami: cykl = każdy z każdym raz, ze składu z chwili startu cyklu.
  cycle integer not null default 0,
  cycle_players uuid[],                 -- skład cyklu w kolejności metody koła (null = pauza przy nieparzystej liczbie)
  cycle_slot integer not null default 0, -- ile kolejek cyklu ma już terminarz
  created_at timestamptz not null default now());

create table public.league_members(
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,                   -- wyszedł albo wyrzucony: jego pojedynki w cyklu zostają (strzela 0)
  skipped integer not null default 0,    -- kolejki z rzędu bez typów
  sitting_out boolean not null default false, -- 2 pominięte z rzędu: nie wchodzi do następnego cyklu, dopóki nie kliknie "Gram dalej"
  primary key(league_id, user_id));
create unique index one_league_per_user on public.league_members(user_id) where left_at is null; -- MVP: 1 liga na gracza

-- Kolejka Premier League (wspólna dla wszystkich lig). Terminy w UTC.
create table public.rounds(
  id serial primary key,
  season integer not null,
  number integer not null,
  bans_deadline timestamptz not null,   -- środa 20:00 czasu PL
  bans_reveal timestamptz not null,     -- czwartek rano
  picks_deadline timestamptz not null,  -- piątek 20:00
  reveal_at timestamptz not null,       -- pierwszy gwizdek soboty: odkrycie kart
  settled_at timestamptz,
  scorers_at timestamptz,              -- gole piłkarzy policzone z tabeli strzelców (warunek rozliczenia)
  unique(season, number),
  check (bans_deadline < bans_reveal and bans_reveal <= picks_deadline and picks_deadline <= reveal_at));

-- Mecz PL; id = id meczu z football-data.org.
create table public.matches(
  id bigint primary key,
  round_id integer not null references public.rounds(id) on delete cascade,
  kickoff timestamptz not null,
  home text not null, away text not null,
  home_team_id integer not null, away_team_id integer not null,
  odds_home numeric(6,2), odds_draw numeric(6,2), odds_away numeric(6,2), -- zamrażane w poniedziałek
  status text not null default 'NS',  -- NS, LIVE, HT, FT, PST, CANC, ABD (sources.ts: mapStatus)
  home_goals integer, away_goals integer,
  goals jsonb not null default '[]',   -- [{playerId, teamId, minute, ownGoal}]
  booked jsonb not null default '[]',  -- [playerId]
  updated_at timestamptz not null default now());

-- Mecz H2H dwóch graczy w kolejce.
create table public.duels(
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues(id) on delete cascade,
  round_id integer not null references public.rounds(id),
  home_user uuid not null references public.profiles(id),
  away_user uuid not null references public.profiles(id),
  home_score integer, away_score integer,
  log jsonb,
  settled_at timestamptz,
  cycle integer not null default 1,
  unique(league_id, round_id, home_user),
  check (home_user <> away_user));

-- Katalog kart. Piłkarze z cenami (monety) synchronizowani z API; taktyki i specjalne stałe.
create table public.card_catalog(
  code text primary key,                -- 'pewniak' | 'p:<api player id>' | 'g:<api player id>'
  kind text not null check (kind in ('player','gk','tactic','reaction','special')),
  name text not null,
  cost integer not null check (cost between 10 and 30),  -- minuty
  price integer check (price > 0),      -- monety w sklepie wg koloru (rules.ts: TIER_PRICE); null = nie do kupienia
  tier text check (tier in ('bronze','silver','gold')), -- kolor karty piłkarza z formy w sezonie
  player_id integer, team_id integer, team_name text,
  position text check (position in ('GK','DEF','MID','FWD')),
  needs_match boolean not null default false,
  description text not null default '');

create table public.user_cards(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  code text not null references public.card_catalog(code),
  spent boolean not null default false,  -- karty specjalne po użyciu
  acquired_at timestamptz not null default now());

create table public.bans(      -- gracz user_id skreśla rywalowi mecz match_id
  duel_id uuid not null references public.duels(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  match_id bigint not null references public.matches(id),
  primary key(duel_id, user_id, match_id));

create table public.picks(
  duel_id uuid not null references public.duels(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  match_id bigint not null references public.matches(id),
  outcome smallint not null check (outcome in (0,1,2)),
  primary key(duel_id, user_id, match_id));

-- Talia: 15 kart z kolekcji (max 2 specjalne, min 1 bramkarz). Dopóki kolekcja jest mniejsza, talią jest cała kolekcja.
create table public.decks(
  user_id uuid primary key references public.profiles(id) on delete cascade,
  card_ids uuid[] not null);

create table public.hands(     -- 8 kart wylosowanych z talii na kolejkę
  duel_id uuid not null references public.duels(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  card_ids uuid[] not null,
  spy_seen text[],             -- karty rywala podejrzane przez szpiega (null = bez szpiega)
  swapped boolean not null default false,  -- jedna wymiana do 2 kart na kolejkę
  primary key(duel_id, user_id));

create table public.plays(
  duel_id uuid not null references public.duels(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  card_id uuid not null references public.user_cards(id),
  match_id bigint references public.matches(id),
  primary key(duel_id, user_id, card_id));

create table public.coin_events(
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  delta integer not null,
  reason text not null,
  duel_id uuid references public.duels(id) on delete set null,
  created_at timestamptz not null default now());

-- Tabela strzelców sezonu przed kolejką (football-data za darmo nie podaje strzelców w meczu). Tylko serwer.
create table public.scorer_snapshots(
  round_id integer not null references public.rounds(id) on delete cascade,
  player_id integer not null, team_id integer not null,
  goals integer not null, assists integer not null default 0,
  primary key (round_id, player_id));

-- ===== Uprawnienia: wszystko zamknięte, odczyt jawnych tabel przez polityki, zapis tylko przez RPC =====
do $$ declare t text; begin
  foreach t in array array['profiles','leagues','league_members','rounds','matches','duels','card_catalog','user_cards','decks','bans','picks','hands','plays','coin_events','scorer_snapshots'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated, public', t);
  end loop; end $$;

create function public.is_league_member(p_league uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.league_members m where m.league_id = p_league and m.user_id = auth.uid() and m.left_at is null) $$;
revoke execute on function public.is_league_member(uuid) from public, anon;
grant execute on function public.is_league_member(uuid) to authenticated;

grant select on public.rounds, public.matches, public.card_catalog to authenticated;
create policy rounds_read on public.rounds for select to authenticated using (true);
create policy matches_read on public.matches for select to authenticated using (true);
create policy catalog_read on public.card_catalog for select to authenticated using (true);

grant select on public.profiles, public.leagues, public.league_members, public.duels, public.user_cards, public.decks to authenticated;
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid() or exists(select 1 from public.league_members a join public.league_members b on a.league_id = b.league_id
                            where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy leagues_read on public.leagues for select to authenticated using (public.is_league_member(id));
create policy members_read on public.league_members for select to authenticated using (public.is_league_member(league_id));
create policy duels_read on public.duels for select to authenticated using (public.is_league_member(league_id));
create policy my_cards_read on public.user_cards for select to authenticated using (user_id = auth.uid());
create policy my_deck_read on public.decks for select to authenticated using (user_id = auth.uid());
-- bans, picks, hands, plays, coin_events: brak polityk. Czyta się je tylko przez my_duel(), która pilnuje terminów odkrycia.

-- ===== Nowy gracz: profil, 100 monet i startowa talia taktyk =====
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, nick) values (new.id, left(case when char_length(split_part(new.email, '@', 1)) >= 2 then split_part(new.email, '@', 1) else 'gracz' end, 24)); -- nick musi mieć 2-24 znaki
  insert into public.user_cards(user_id, code)
    select new.id, c from unnest(array['pewniak','kontra','mur','var']) c;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ===== RPC =====
create function public.set_nick(p_nick text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  if char_length(trim(p_nick)) not between 2 and 24 then raise exception 'nick'; end if;
  update public.profiles set nick = trim(p_nick) where id = auth.uid();
end $$;

create function public.create_league(p_name text, p_season integer) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); lid uuid; code text;
begin
  if uid is null then raise exception 'auth'; end if;
  if exists(select 1 from public.league_members where user_id = uid and left_at is null) then raise exception 'one_league'; end if;
  insert into public.leagues(name, owner_id, season) values (trim(p_name), uid, p_season) returning id, invite_code into lid, code;
  insert into public.league_members(league_id, user_id) values (lid, uid);
  return code;
end $$;

-- Podgląd zaproszenia przed dołączeniem (RLS ukrywa ligi przed nie-członkami).
create function public.league_preview(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare l public.leagues; n int;
begin
  select * into l from public.leagues where invite_code = upper(trim(p_code));
  if l.id is null then raise exception 'code'; end if;
  select count(*) into n from public.league_members where league_id = l.id and left_at is null;
  return jsonb_build_object('name', l.name, 'players', n, 'full', n >= 10, 'started', l.started,
    'admin', (select nick from public.profiles where id = l.owner_id),
    'member', exists(select 1 from public.league_members where league_id = l.id and user_id = auth.uid() and left_at is null),
    'other_league', exists(select 1 from public.league_members where league_id <> l.id and user_id = auth.uid() and left_at is null));
end $$;

-- Dołączyć można też po starcie: nowy gracz wchodzi od następnego cyklu.
create function public.join_league(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); l public.leagues;
begin
  if uid is null then raise exception 'auth'; end if;
  select * into l from public.leagues where invite_code = upper(trim(p_code)) for update;
  if l.id is null then raise exception 'code'; end if;
  if exists(select 1 from public.league_members where league_id = l.id and user_id = uid and left_at is null) then return l.id; end if;
  if exists(select 1 from public.league_members where user_id = uid and left_at is null) then raise exception 'one_league'; end if;
  if (select count(*) from public.league_members where league_id = l.id and left_at is null) >= 10 then raise exception 'full'; end if;
  insert into public.league_members(league_id, user_id) values (l.id, uid)
    on conflict (league_id, user_id) do update set left_at = null, skipped = 0, sitting_out = false, joined_at = now();
  return l.id;
end $$;

-- Terminarz na przyszłe kolejki bez pojedynków tej ligi. Cykl = metoda koła na składzie z cycle_players.
-- Nowy cykl startuje dopiero, gdy wszystkie pojedynki poprzedniego są rozliczone. Tylko dla funkcji w bazie i serwera.
create function public.schedule_league(p_league uuid) returns integer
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

create function public.schedule_all() returns integer
language sql security definer set search_path = '' as $$
  select coalesce(sum(public.schedule_league(id)), 0)::int from public.leagues where started $$;

-- Po rozliczeniu kolejki: licznik pominiętych kolejek, potem terminarze (także nowe cykle). Wywołuje settle-round.
create function public.after_round(p_round integer) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  update public.league_members m set skipped = case when exists(
      select 1 from public.picks p join public.duels d on d.id = p.duel_id
      where d.round_id = p_round and d.league_id = m.league_id and p.user_id = m.user_id) then 0 else m.skipped + 1 end
    where m.left_at is null and exists(select 1 from public.duels d where d.round_id = p_round and d.league_id = m.league_id and m.user_id in (d.home_user, d.away_user));
  update public.league_members set sitting_out = true where skipped >= 2 and left_at is null;
  return public.schedule_all();
end $$;

-- Start ligi: terminarz od najbliższej kolejki.
create function public.start_season(p_league uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare l public.leagues;
begin
  select * into l from public.leagues where id = p_league;
  if l.owner_id is distinct from auth.uid() then raise exception 'owner'; end if;
  if l.started then raise exception 'started'; end if;
  if (select count(*) from public.league_members where league_id = p_league and left_at is null) < 2 then raise exception 'players'; end if;
  update public.leagues set started = true where id = p_league;
  return public.schedule_league(p_league);
end $$;

-- ===== Admin ligi i wyjście =====
create function public.league_owner_check(p_league uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.leagues where id = p_league and owner_id = auth.uid()) then raise exception 'owner'; end if;
end $$;

create function public.rename_league(p_league uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.league_owner_check(p_league);
  update public.leagues set name = trim(p_name) where id = p_league;
end $$;

create function public.reset_code(p_league uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare code text;
begin
  perform public.league_owner_check(p_league);
  update public.leagues set invite_code = upper(substr(md5(gen_random_uuid()::text), 1, 6)) where id = p_league returning invite_code into code;
  return code;
end $$;

create function public.kick_member(p_league uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.league_owner_check(p_league);
  if p_user = auth.uid() then raise exception 'self'; end if;
  update public.league_members set left_at = now() where league_id = p_league and user_id = p_user and left_at is null;
end $$;

create function public.transfer_admin(p_league uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.league_owner_check(p_league);
  if not exists(select 1 from public.league_members where league_id = p_league and user_id = p_user and left_at is null) then raise exception 'member'; end if;
  update public.leagues set owner_id = p_user where id = p_league;
end $$;

create function public.delete_league(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.league_owner_check(p_league);
  delete from public.leagues where id = p_league;
end $$;

-- Wyjście: pojedynki w cyklu zostają. Admin przechodzi na najdłużej grającego; ostatni gracz zamyka ligę.
create function public.leave_league(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare heir uuid;
begin
  update public.league_members set left_at = now() where league_id = p_league and user_id = auth.uid() and left_at is null;
  if not found then raise exception 'member'; end if;
  if exists(select 1 from public.leagues where id = p_league and owner_id = auth.uid()) then
    select user_id into heir from public.league_members where league_id = p_league and left_at is null order by joined_at limit 1;
    if heir is null then delete from public.leagues where id = p_league;
    else update public.leagues set owner_id = heir where id = p_league; end if;
  end if;
end $$;

create function public.keep_playing(p_league uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.league_members set sitting_out = false, skipped = 0 where league_id = p_league and user_id = auth.uid() and left_at is null;
end $$;

-- Pomocnicza: mój pojedynek i rywal; rzuca wyjątek, gdy nie gram w nim.
create function public.duel_ctx(p_duel uuid, out d public.duels, out r public.rounds, out opp uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select * into d from public.duels where id = p_duel;
  if d.id is null or auth.uid() not in (d.home_user, d.away_user) then raise exception 'duel'; end if;
  select * into r from public.rounds where id = d.round_id;
  opp := case when d.home_user = auth.uid() then d.away_user else d.home_user end;
end $$;

create function public.submit_bans(p_duel uuid, p_matches bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).bans_deadline then raise exception 'deadline'; end if;
  if (select count(distinct x) from unnest(p_matches) x) <> 2 or array_length(p_matches, 1) <> 2 then raise exception 'count'; end if;
  if exists(select 1 from unnest(p_matches) x where not exists(select 1 from public.matches m where m.id = x and m.round_id = (c.d).round_id)) then raise exception 'match'; end if;
  delete from public.bans where duel_id = p_duel and user_id = auth.uid();
  insert into public.bans(duel_id, user_id, match_id) select p_duel, auth.uid(), x from unnest(p_matches) x;
end $$;

-- p_picks: [{"match_id": 123, "outcome": 0}]
create function public.submit_picks(p_duel uuid, p_picks jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select * into c from public.duel_ctx(p_duel);
  if now() < (c.r).bans_reveal or now() >= (c.r).picks_deadline then raise exception 'deadline'; end if;
  if jsonb_array_length(p_picks) <> 5 or (select count(distinct (e->>'match_id')) from jsonb_array_elements(p_picks) e) <> 5 then raise exception 'count'; end if;
  if exists(select 1 from jsonb_array_elements(p_picks) e
            where (e->>'outcome')::int not in (0,1,2)
               or not exists(select 1 from public.matches m where m.id = (e->>'match_id')::bigint and m.round_id = (c.d).round_id and m.kickoff > now())
               or exists(select 1 from public.bans b where b.duel_id = p_duel and b.user_id = c.opp and b.match_id = (e->>'match_id')::bigint))
    then raise exception 'pick'; end if;
  delete from public.picks where duel_id = p_duel and user_id = auth.uid();
  insert into public.picks(duel_id, user_id, match_id, outcome)
    select p_duel, auth.uid(), (e->>'match_id')::bigint, (e->>'outcome')::smallint from jsonb_array_elements(p_picks) e;
  -- Pewniak na meczu, którego już nie typuję, wraca na rękę.
  delete from public.plays pl using public.user_cards u
    where pl.duel_id = p_duel and pl.user_id = auth.uid() and u.id = pl.card_id and u.code = 'pewniak'
      and not exists(select 1 from public.picks p where p.duel_id = p_duel and p.user_id = auth.uid() and p.match_id = pl.match_id);
end $$;

-- Karty, z których losuje się rękę: talia (jeśli ustawiona) albo cała niezużyta kolekcja.
create function public.deck_source(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select u.id from public.user_cards u
  where u.user_id = p_user and not u.spent
    and (not exists(select 1 from public.decks d where d.user_id = p_user)
         or exists(select 1 from public.decks d where d.user_id = p_user and u.id = any(d.card_ids))) $$;

-- Ustawia talię 15 kart.
create function public.set_deck(p_cards uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare n int; sp int; gk int;
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  select count(distinct u.id), count(distinct u.id) filter (where cc.kind = 'special'), count(distinct u.id) filter (where cc.kind = 'gk')
    into n, sp, gk
    from public.user_cards u join public.card_catalog cc on cc.code = u.code
    where u.id = any(p_cards) and u.user_id = auth.uid() and not u.spent;
  if n <> 15 or array_length(p_cards, 1) <> 15 then raise exception 'deck'; end if;
  if sp > 2 then raise exception 'deck_special'; end if;
  if gk < 1 then raise exception 'deck_gk'; end if;
  insert into public.decks(user_id, card_ids) values (auth.uid(), p_cards)
    on conflict (user_id) do update set card_ids = excluded.card_ids;
end $$;

-- Losuje rękę 8 kart z talii (raz na pojedynek).
create function public.draw_hand(p_duel uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare c record; h uuid[];
begin
  select * into c from public.duel_ctx(p_duel);
  select card_ids into h from public.hands where duel_id = p_duel and user_id = auth.uid();
  if h is not null then return h; end if;
  if now() >= (c.r).picks_deadline then raise exception 'deadline'; end if;
  select coalesce(array_agg(id), '{}') into h from (select id from public.deck_source(auth.uid()) id order by random() limit 8) s;
  insert into public.hands(duel_id, user_id, card_ids) values (p_duel, auth.uid(), h);
  return h;
end $$;

-- Jedna wymiana na kolejkę: oddajesz 1-2 karty z ręki, dobierasz tyle samo losowych z talii.
create function public.swap_cards(p_duel uuid, p_out uuid[]) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare c record; h public.hands; fresh uuid[];
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).picks_deadline then raise exception 'deadline'; end if;
  select * into h from public.hands where duel_id = p_duel and user_id = auth.uid();
  if h.duel_id is null then raise exception 'hand'; end if;
  if h.swapped then raise exception 'swapped'; end if;
  if coalesce(array_length(p_out, 1), 0) not between 1 and 2 or not (p_out <@ h.card_ids)
     or (select count(distinct x) from unnest(p_out) x) <> array_length(p_out, 1) then raise exception 'card'; end if;
  select coalesce(array_agg(id), '{}') into fresh from (
    select id from public.deck_source(auth.uid()) id where not (id = any(h.card_ids)) order by random() limit array_length(p_out, 1)) s;
  if coalesce(array_length(fresh, 1), 0) < array_length(p_out, 1) then raise exception 'pool'; end if; -- nie zużywaj wymiany na nic
  delete from public.plays where duel_id = p_duel and user_id = auth.uid() and card_id = any(p_out);
  update public.hands set swapped = true,
    card_ids = array(select x from unnest(h.card_ids) x where not (x = any(p_out))) || fresh
    where duel_id = p_duel and user_id = auth.uid()
    returning card_ids into fresh;
  return fresh;
end $$;

-- Szpieg: 15 minut z puli, pokazuje 2 losowe karty z talii rywala. Raz na pojedynek, przed terminem skreśleń.
create function public.send_spy(p_duel uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare c record; seen text[];
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).bans_deadline then raise exception 'deadline'; end if;
  perform public.draw_hand(p_duel);
  if (select spy_seen from public.hands where duel_id = p_duel and user_id = auth.uid()) is not null then raise exception 'used'; end if;
  select coalesce(array_agg(k.name), '{}') into seen from (
    select cc.name from public.user_cards u join public.card_catalog cc on cc.code = u.code
    where u.id in (select public.deck_source(c.opp)) order by random() limit 2) k;
  update public.hands set spy_seen = seen where duel_id = p_duel and user_id = auth.uid();
  return seen;
end $$;

-- p_plays: [{"card_id": "...", "match_id": 123 | null}]. Budżet 90 minut minus szpieg, max 1 karta specjalna.
create function public.play_cards(p_duel uuid, p_plays jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare c record; h public.hands; total int; specials int; spy int;
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).picks_deadline then raise exception 'deadline'; end if;
  select * into h from public.hands where duel_id = p_duel and user_id = auth.uid();
  if h.duel_id is null then raise exception 'hand'; end if;
  if (select count(*) from jsonb_array_elements(p_plays) e where not ((e->>'card_id')::uuid = any(h.card_ids))) > 0 then raise exception 'card'; end if;
  if (select count(distinct e->>'card_id') from jsonb_array_elements(p_plays) e) <> jsonb_array_length(p_plays) then raise exception 'dup'; end if;
  select coalesce(sum(cc.cost), 0), count(*) filter (where cc.kind = 'special') into total, specials
    from jsonb_array_elements(p_plays) e join public.user_cards u on u.id = (e->>'card_id')::uuid join public.card_catalog cc on cc.code = u.code
    where u.user_id = auth.uid() and not u.spent;
  spy := (case when h.spy_seen is null then 0 else 15 end);
  if total + spy > 90 then raise exception 'minutes'; end if;
  if specials > 1 then raise exception 'special'; end if;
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

create function public.buy_card(p_code text) returns integer
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pr int; left_coins int;
begin
  if uid is null then raise exception 'auth'; end if;
  select price into pr from public.card_catalog where code = p_code and kind in ('player','gk');
  if pr is null then raise exception 'card'; end if;
  if exists(select 1 from public.user_cards where user_id = uid and code = p_code) then raise exception 'owned'; end if;
  update public.profiles set coins = coins - pr where id = uid and coins >= pr returning coins into left_coins;
  if left_coins is null then raise exception 'coins'; end if;
  insert into public.user_cards(user_id, code) values (uid, p_code);
  insert into public.coin_events(user_id, delta, reason) values (uid, -pr, 'buy:' || p_code);
  return left_coins;
end $$;

-- Widok pojedynku dla gracza. Ukryte informacje rywala wychodzą dopiero po terminach.
create function public.my_duel(p_duel uuid) returns jsonb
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
    'hand', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'code', u.code, 'kind', cc.kind, 'name', cc.name, 'cost', cc.cost, 'price', cc.price,
                     'team_id', cc.team_id, 'team_name', cc.team_name, 'position', cc.position, 'needs_match', cc.needs_match, 'description', cc.description)), '[]')
             from public.user_cards u join public.card_catalog cc on cc.code = u.code where u.id = any(coalesce(h.card_ids, '{}'))),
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

-- Tabela cyklu (domyślnie bieżącego): 3/1/0, potem bilans bramek. Wyrzuceni zostają w tabeli cyklu, w którym grali.
create function public.league_table(p_league uuid, p_cycle integer default null)
returns table(user_id uuid, nick text, played int, won int, drawn int, lost int, gf int, ga int, pts int)
language sql stable security definer set search_path = '' as $$
  with c as (select coalesce(p_cycle, l.cycle) n from public.leagues l where l.id = p_league),
  ds as (select d.* from public.duels d where d.league_id = p_league and d.cycle = (select n from c)),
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

-- Trofea: zwycięzca każdego zakończonego cyklu.
create function public.league_champions(p_league uuid) returns table(cycle int, nick text)
language sql stable security definer set search_path = '' as $$
  select c.n, (select t.nick from public.league_table(p_league, c.n) t limit 1)
  from generate_series(1, (select l.cycle from public.leagues l where l.id = p_league)) c(n)
  where public.is_league_member(p_league)
    and exists(select 1 from public.duels d where d.league_id = p_league and d.cycle = c.n)
    and not exists(select 1 from public.duels d where d.league_id = p_league and d.cycle = c.n and d.settled_at is null)
  order by 1 desc $$;

-- Execute tylko dla zalogowanych.
do $$ declare f text; begin
  foreach f in array array['set_nick(text)','create_league(text,integer)','join_league(text)','start_season(uuid)','duel_ctx(uuid)',
    'submit_bans(uuid,bigint[])','submit_picks(uuid,jsonb)','set_deck(uuid[])','draw_hand(uuid)','swap_cards(uuid,uuid[])','send_spy(uuid)','play_cards(uuid,jsonb)',
    'buy_card(text)','my_duel(uuid)','league_table(uuid,integer)','league_champions(uuid)','league_preview(text)','rename_league(uuid,text)',
    'reset_code(uuid)','kick_member(uuid,uuid)','transfer_admin(uuid,uuid)','delete_league(uuid)','leave_league(uuid)','keep_playing(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  revoke execute on function public.handle_new_user() from public, anon, authenticated;
  revoke execute on function public.deck_source(uuid) from public, anon, authenticated;  -- tylko dla funkcji wewnątrz bazy
  revoke execute on function public.schedule_league(uuid) from public, anon, authenticated;
  revoke execute on function public.league_owner_check(uuid) from public, anon, authenticated;
  -- Tylko serwer (Edge Functions z kluczem service_role).
  revoke execute on function public.schedule_all() from public, anon, authenticated;
  revoke execute on function public.after_round(integer) from public, anon, authenticated;
  grant execute on function public.schedule_all() to service_role;
  grant execute on function public.after_round(integer) to service_role;
end $$;

-- ===== Karty stałe (koszty w minutach z prototypu) =====
insert into public.card_catalog(code, kind, name, cost, needs_match, description) values
  ('pewniak',  'tactic',  'Pewniak',         30, true,  'Wybrany typ liczy się podwójnie.'),
  ('kontra',   'tactic',  'Kontra',          10, true,  'Jeśli typ rywala w tym meczu nie wejdzie, masz +1 gola.'),
  ('mur',      'tactic',  'Mur',             20, true,  'Kasuje pierwszego gola rywala w wybranym meczu.'),
  ('var',      'reaction','VAR',             20, false, 'Kasuje pierwszy punkt z karty piłkarza rywala.');
