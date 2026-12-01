-- Zakup kilku kart naraz: wszystko albo nic (błąd przy którejkolwiek cofa całość). Zwraca monety po zakupie.
create function public.buy_cards(p_codes text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare c text; left_coins int;
begin
  if coalesce(array_length(p_codes, 1), 0) = 0 or array_length(p_codes, 1) > 50 then raise exception 'card'; end if;
  foreach c in array p_codes loop left_coins := public.buy_card(c); end loop;
  return left_coins;
end $$;
revoke execute on function public.buy_cards(text[]) from public, anon;
grant execute on function public.buy_cards(text[]) to authenticated;
