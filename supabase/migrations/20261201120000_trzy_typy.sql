-- 1.12.2026: typujesz 3 mecze z 8 zamiast 5 (karty piłkarzy punktują bez typu, więc typy ważą mniej).
-- p_picks: [{"match_id": 123, "outcome": 0}]
create or replace function public.submit_picks(p_duel uuid, p_picks jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  select * into c from public.duel_ctx(p_duel);
  if now() < (c.r).bans_reveal or now() >= (c.r).picks_deadline then raise exception 'deadline'; end if;
  if jsonb_array_length(p_picks) <> 3 or (select count(distinct (e->>'match_id')) from jsonb_array_elements(p_picks) e) <> 3 then raise exception 'count'; end if;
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

-- Karty piłkarzy punktują w meczu swojej drużyny bez typu: nowe opisy (sync-fixtures ustawia te same przy kolejnej synchronizacji).
update public.card_catalog set description = case position
  when 'FWD' then 'Strzeli w meczu swojej drużyny? +2 gole.'
  when 'MID' then 'W meczu swojej drużyny: +1 za gola, +1 za asystę.'
  when 'DEF' then 'W meczu swojej drużyny: +1 za czyste konto, +1 za gola.' end
where kind = 'player' and position in ('FWD', 'MID', 'DEF');
