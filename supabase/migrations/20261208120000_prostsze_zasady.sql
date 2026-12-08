-- 8.12: prostsze zasady. Bez wymiany kart, bez Przechwytu i Pressingu (combo usunięte w rules.ts).

-- Zagrania wycofanych taktyk w nierozliczonych pojedynkach przepadają (karta wraca jako zwrot monet niżej).
delete from public.plays p using public.user_cards u, public.duels d
  where p.card_id = u.id and p.duel_id = d.id and d.settled_at is null
    and u.code in ('przechwyt', 'pressing');

-- Zwrot 15 monet za każdą niezużytą sztukę, potem karta znika z zapasu.
with r as (
  update public.user_cards set spent = true
  where code in ('przechwyt', 'pressing') and not spent
  returning user_id, code)
, ev as (
  insert into public.coin_events(user_id, delta, reason)
  select user_id, 15, 'refund:' || code from r returning user_id, delta)
update public.profiles pr set coins = pr.coins + s.total
  from (select user_id, sum(delta) total from ev group by user_id) s
  where pr.id = s.user_id;

-- Nie do kupienia (price null), opisy zostają dla starych rozliczeń.
update public.card_catalog set price = null where code in ('przechwyt', 'pressing');

-- Start: Faul zamiast Przechwytu.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, nick) values (new.id, left(case when char_length(split_part(new.email, '@', 1)) >= 2 then split_part(new.email, '@', 1) else 'gracz' end, 24)); -- nick musi mieć 2-24 znaki
  insert into public.user_cards(user_id, code)
    select new.id, c from unnest(array['pewniak','kontra','mur','faul']) c;
  insert into public.user_cards(user_id, code)
    select new.id, code from public.card_catalog where kind = 'gk' and tier = 'bronze' and price is not null order by random() limit 1;
  return new;
end $$;

-- Wymiana kart usunięta.
drop function if exists public.swap_cards(uuid, uuid[]);
