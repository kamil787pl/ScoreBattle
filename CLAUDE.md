# ScoreBattle – zasady pracy

- Język: odpowiedzi, interfejs, commity po polsku. Właściciel lubi szczere, konkretne uwagi.
- Stos: Expo SDK 58 (Expo Router, ekrany w `src/app/`), Supabase, football-data.org + The Odds API (darmowe plany; tylko sync-fixtures z nimi rozmawia). Przed użyciem API Expo sprawdź dokumentację wersji 58 (patrz AGENTS.md).
- Zasady gry: `docs/zasady.md`. Prototyp `docs/prototyp.html` jest źródłem prawdy, gdy coś jest niejasne.
- Logika wyniku tylko w `supabase/functions/_shared/rules.ts` (ten sam kod na serwerze i w aplikacji). Każda zmiana zasad = zmiana `rules.ts` + test w `rules.test.ts` + wpis w `docs/zasady.md`.
- Baza: RLS na każdej tabeli, `revoke all` dla anon/authenticated, zapisy tylko przez RPC `security definer` z `set search_path = ''` i execute tylko dla `authenticated`. Nowa migracja = nowy plik w `supabase/migrations/` + test w `supabase/tests/db-smoke.test.mjs`.
- Klucz `service_role` tylko w Edge Functions. Klucze w `.env` (nie w repozytorium), wzór w `.env.example`.
- Przed commitem: `npm test`, `npm run test:db`, `npm run typecheck`.
- Monet nie da się kupić ani wypłacić. Karty bez zdjęć, herbów i logo; nie kopiujemy wyglądu FIFA/EA FC.
- Wszystko poza folderem (konta, klucze, płatne usługi, publikacja w sklepach, zmiany na produkcji) zatwierdza właściciel.
