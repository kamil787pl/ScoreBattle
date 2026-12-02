-- 2.12.2026: Szpieg ma sens przy skreśleniach. Przed terminem skreśleń pokazuje 2 najmocniejsze karty z ręki rywala razem z drużyną:
-- skreślając mecz tej drużyny, wyłączasz te karty. Koszt 10' z puli kart (było 15' za 2 losowe karty z talii).
create or replace function public.send_spy(p_duel uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare c record; seen text[];
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).bans_deadline then raise exception 'deadline'; end if;
  perform public.draw_hand(p_duel);
  if (select spy_seen from public.hands where duel_id = p_duel and user_id = auth.uid()) is not null then raise exception 'used'; end if;
  -- Ręka rywala losuje się teraz (jak przy jego pierwszym wejściu), żeby szpieg widział to, czym rywal naprawdę zagra.
  insert into public.hands(duel_id, user_id, card_ids)
    select p_duel, c.opp, coalesce(array(select id from public.deck_source(c.opp) id order by random() limit 8), '{}')
    on conflict do nothing;
  select coalesce(array_agg(k.label), '{}') into seen from (
    select cc.name || ' (' || coalesce(cc.team_name, '?') || ')' label
    from public.hands h join public.user_cards u on u.id = any(h.card_ids) join public.card_catalog cc on cc.code = u.code
    where h.duel_id = p_duel and h.user_id = c.opp and not u.spent and cc.kind in ('player', 'gk')
    order by cc.rating desc nulls last, random() limit 2) k;
  update public.hands set spy_seen = seen where duel_id = p_duel and user_id = auth.uid();
  return seen;
end $$;
-- play_cards bez zmian poza kosztem szpiega (10').
create or replace function public.play_cards(p_duel uuid, p_plays jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare c record; h public.hands; total int; n int; tactics int; kinds int; spy int;
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).picks_deadline then raise exception 'deadline'; end if;
  -- Karty po odkryciu skreśleń (razem z typami): wcześniej zagranie zdradzałoby skreślenia rywala ('banned') i mogło je potem obejść.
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
  spy := (case when h.spy_seen is null then 0 else 10 end);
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


create or replace function public.draw_hand(p_duel uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare c record; h uuid[]; fresh uuid[];
begin
  select * into c from public.duel_ctx(p_duel);
  select card_ids into h from public.hands where duel_id = p_duel and user_id = auth.uid();
  if now() >= (c.r).picks_deadline and h is null then raise exception 'deadline'; end if;
  if now() >= (c.r).bans_deadline and h is not null then return h; end if; -- ręka zamknięta ze skreśleniami: kupiony piłkarz wejdzie od następnej kolejki
  if h is null then
    insert into public.hands(duel_id, user_id, card_ids) values (p_duel, auth.uid(), '{}') on conflict do nothing;
    h := '{}';
  end if;
  h := array(select x from unnest(h) x join public.user_cards u on u.id = x join public.card_catalog cc on cc.code = u.code
             where u.user_id = auth.uid() and not u.spent and cc.kind in ('player', 'gk'));
  if coalesce(array_length(h, 1), 0) < 8 then
    select coalesce(array_agg(id), '{}') into fresh from (
      select id from public.deck_source(auth.uid()) id where not (id = any(h)) order by random() limit 8 - coalesce(array_length(h, 1), 0)) s;
    h := h || fresh;
  end if;
  update public.hands set card_ids = h where duel_id = p_duel and user_id = auth.uid() and card_ids is distinct from h;
  return h;
end $$;

create or replace function public.swap_cards(p_duel uuid, p_out uuid[]) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare c record; h public.hands; fresh uuid[];
begin
  select * into c from public.duel_ctx(p_duel);
  if now() >= (c.r).bans_deadline then raise exception 'deadline'; end if; -- ręka zamknięta ze skreśleniami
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
