# ScoreBattle

Aplikacja mobilna (iOS, Android, web) dla ligi znajomych: co weekend mecz H2H, gole z trafionych typów na Premier League, karty jak w grze karcianej. Zasady: [docs/zasady.md](docs/zasady.md).

Technologia: Expo (React Native, TypeScript, Expo Router) + Supabase (Postgres, logowanie, Edge Functions). Dane meczów: football-data.org (darmowy plan: terminarz, wyniki, składy, tabela strzelców) i The Odds API (darmowy plan: kursy 1X2).

## Co jest w środku

```
src/app/              ekrany: login, Start, Kupon (skreślenia i typy), Ręka (karty), Sklep, Liga
src/components/ui.tsx wspólne elementy w stylu "Tablica wyników"
src/lib/              połączenie z Supabase, kolory, pobieranie bieżącego meczu
supabase/migrations/  schemat bazy: tabele z RLS, zapisy tylko przez funkcje RPC
supabase/functions/   _shared/rules.ts (zasady i liczenie wyniku), _shared/sources.ts (dopasowanie danych z API), sync-fixtures (pobieranie danych), settle-round (rozliczenie)
supabase/tests/       test schematu na bazie w pamięci
docs/                 zasady, prototyp (otwórz prototyp.html w przeglądarce), stary design doc, karty specjalne
```

## Uruchomienie u siebie

Potrzebny Node.js 22 lub nowszy.

```bash
npm install
cp .env.example .env      # Windows: copy .env.example .env, potem uzupełnij klucze
npm start                 # kod QR: zeskanuj w aplikacji Expo Go na telefonie
npm run web               # albo w przeglądarce
```

Bez kluczy aplikacja pokaże ekran logowania z informacją, że brakuje konfiguracji.

## Testy

```bash
npm test          # zasady i liczenie wyniku
npm run test:db   # schemat bazy, uprawnienia i przebieg kolejki (Postgres w pamięci, bez Supabase)
npm run typecheck
```

## Supabase (raz, przy zakładaniu projektu)

1. Załóż darmowy projekt na supabase.com.
2. Wgraj schemat: zawartość `supabase/migrations/` (SQL Editor albo `npx supabase db push`).
3. Authentication > Sign In / Providers > Email: wyłącz „Confirm email” (logujemy e-mailem i hasłem, bez maili, dopóki nie ma własnego SMTP).
4. Do `.env` wpisz Project URL i klucz publishable/anon. Klucz `service_role` nigdy nie trafia do aplikacji ani do repozytorium.
5. Edge Functions: `npx supabase functions deploy sync-fixtures settle-round --no-verify-jwt`, sekrety: `npx supabase secrets set FOOTBALL_DATA_KEY=... ODDS_API_KEY=...` (albo w panelu: Edge Functions > Secrets).
6. Harmonogram: uruchom raz `supabase/cron.sql` w SQL Editor (pg_cron + pg_net, sekret crona powstaje w Vault). Codziennie terminarz i kursy bieżącej i następnej kolejki, co 3 minuty wyniki (gdy trwa kolejka), we wtorek karty piłkarzy, co godzinę rozliczenie.

## Testy ze znajomymi przez GitHub Pages

Workflow (plik `docs/github-pages-workflow.yml`, przy zakładaniu repozytorium przenosimy go do `.github/workflows/pages.yml`) po każdym pushu na `main` uruchamia testy, buduje wersję webową i publikuje ją pod `https://<login>.github.io/<repozytorium>/`.

1. Settings > Pages > Source: **GitHub Actions**.
2. Settings > Secrets and variables > Actions > **Variables**: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
3. W Supabase: Authentication > URL Configuration, dodaj adres strony z Pages.

Strona na Pages jest publiczna. To w porządku, bo klucz anon jest publiczny z założenia, a dane chronią reguły RLS w bazie.

## Zasady pracy

- Wynik meczu, monety i zużycie kart liczy tylko serwer. Aplikacja nie zapisuje niczego bezpośrednio do tabel.
- Każda funkcja RPC: `security definer`, `set search_path = ''`, wykonanie tylko dla zalogowanych.
- Monet nie da się kupić ani wypłacić. Bez zdjęć piłkarzy, herbów i logo.
