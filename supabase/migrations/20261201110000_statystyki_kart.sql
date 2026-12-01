-- Statystyki na karcie piłkarza z sync-fixtures: gole i asysty z tabeli strzelców, czyste konta (bramkarze) z wyników drużyny.
alter table public.card_catalog add column goals smallint, add column assists smallint, add column clean_sheets smallint;

-- my_duel: karty w ręce ze statystykami.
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
    'hand', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'code', u.code, 'kind', cc.kind, 'name', cc.name, 'cost', cc.cost, 'price', cc.price, 'rating', cc.rating, 'goals', cc.goals, 'assists', cc.assists, 'clean_sheets', cc.clean_sheets,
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
