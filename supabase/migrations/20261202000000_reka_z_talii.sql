-- 2.12.2026: ręka połączona z talią. Ręka losowała się raz, przy pierwszym wejściu do aplikacji, i potem się nie zmieniała:
-- piłkarz kupiony w trakcie kolejki nie trafiał do ręki, a stare ręce trzymały taktyki (sprzed przeniesienia ich do zapasu) zamiast piłkarzy.
-- Teraz do terminu kart ręka uzupełnia się z talii do 8 piłkarzy, a w ręce zostają tylko piłkarze.
create or replace function public.draw_hand(p_duel uuid) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare c record; h uuid[]; fresh uuid[];
begin
  select * into c from public.duel_ctx(p_duel);
  select card_ids into h from public.hands where duel_id = p_duel and user_id = auth.uid();
  if now() >= (c.r).picks_deadline then
    if h is null then raise exception 'deadline'; end if;
    return h; -- po terminie ręka zamrożona
  end if;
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
