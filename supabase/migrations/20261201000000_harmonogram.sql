-- Automatyczne pobieranie meczów i rozliczanie (pg_cron → Edge Functions).

-- Sekret harmonogramu żyje w Supabase Vault (nazwa 'cron_secret'), nigdy nie opuszcza bazy.
-- Edge Function porównuje nagłówek x-cron-secret przez tę funkcję (tylko service_role).
create function public.cron_ok(p_secret text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return p_secret is not null and p_secret = (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret');
end $$;
revoke execute on function public.cron_ok(text) from public, anon, authenticated;
grant execute on function public.cron_ok(text) to service_role;

-- Gramy tylko kolejki weekendowe. Kolejka w środku tygodnia (pierwszy mecz pn-czw) nachodzi na weekendową
-- (skreślenia przed jej końcem), więc nie dostaje pojedynków.
create or replace function public.schedule_league(p_league uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare l public.leagues; rid int; arr uuid[]; n int; i int; x uuid; y uuid; made int := 0;
begin
  for rid in select rr.id from public.rounds rr join public.leagues lg on lg.id = p_league and rr.season = lg.season
      where lg.started and rr.bans_deadline > now()
        and not exists(select 1 from public.duels d where d.league_id = p_league and d.round_id = rr.id)
        and extract(isodow from rr.reveal_at at time zone 'Europe/Warsaw') >= 5  -- pierwszy mecz pt-nd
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
