-- Harmonogram na produkcji (Supabase: pg_cron + pg_net). Nie jest migracją, bo zawiera adres projektu
-- i wymaga rozszerzeń, których nie ma w teście PGlite. Uruchom raz w SQL Editor; ponowne uruchomienie nadpisuje zadania.
-- Sekret 'cron_secret' powstaje w bazie (Vault) i nie opuszcza jej; Edge Functions sprawdzają go przez public.cron_ok().
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret')
  where not exists (select 1 from vault.secrets where name = 'cron_secret');

create or replace function public.call_fn(p_fn text, p_body jsonb) returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://abwmjmyfnvhugokmnyad.supabase.co/functions/v1/' || p_fn,
    headers := jsonb_build_object('content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := p_body, timeout_milliseconds := 60000) $$;
revoke execute on function public.call_fn(text, jsonb) from public, anon, authenticated;

-- Czasy w UTC. The Odds API: 1 kredyt na "auto" = ok. 30 z 500 na miesiąc.
select cron.schedule('sb-auto',    '0 5 * * *',    $$ select public.call_fn('sync-fixtures', '{"action":"auto"}') $$);    -- terminarz i kursy: bieżąca + następna kolejka
select cron.schedule('sb-live',    '*/3 * * * *',  $$ select public.call_fn('sync-fixtures', '{"action":"live"}') $$);    -- wyniki co 3 min, żeby GOL! w aplikacji był prawie na żywo (football-data tylko, gdy trwa kolejka)
select cron.schedule('sb-players', '0 4 * * 2',    $$ select public.call_fn('sync-fixtures', '{"action":"players"}') $$); -- karty piłkarzy, wtorek
select cron.schedule('sb-settle',  '30 * * * *',   $$ select public.call_fn('settle-round', '{}') $$);                    -- rozliczenie co godzinę
