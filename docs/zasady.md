# ScoreBattle: aktualne zasady (stan na 8.12.2026)

Źródło prawdy: aplikacja i `supabase/functions/_shared/rules.ts`. Klikalny prototyp (`docs/prototyp.html`) jest nieaktualny (stare karty i kolejność). Ten plik opisuje to, co działa na produkcji.

## W skrócie

Liga znajomych (do 10 osób) gra cyklami: w cyklu każdy z każdym raz, a zwycięzca cyklu dostaje trofeum. Kolejny cykl startuje sam, a nowi gracze wchodzą od następnego cyklu. W każdej kolejce Premier League (także w środku tygodnia) grasz mecz H2H z jednym rywalem. Gole strzelasz trafionymi typami na prawdziwe mecze Premier League, a karty dokładają gole, podwajają typy albo kasują gole rywala. Tabela liczy cały sezon (wszystkie cykle): wygrana 3 pkt, remis 1, porażka 0, potem bilans bramek. Trofeum cyklu liczy tylko mecze danego cyklu.

## Tydzień kolejki (czas polski)

| Kiedy | Co |
| --- | --- |
| do 24 h przed pierwszym meczem kolejki | Skreślasz rywalowi w ciemno 2 z 10 meczów kolejki. Możesz wysłać szpiega (10 minut z puli kart): pokaże 2 najmocniejsze karty ze składu rywala razem z drużyną. Skreśl mecz tej drużyny, a te karty rywala nie zapunktują. Skład zamyka się razem ze skreśleniami, więc rywal już przed tym nie ucieknie. |
| zaraz potem | Odkrycie skreśleń. Zostaje Ci 8 meczów. |
| do pierwszego gwizdka kolejki | Typujesz 3 z 8 meczów (1X2), zagrywasz karty. |
| pierwszy gwizdek kolejki | Odkrycie kart obu graczy. Mecz H2H "trwa" do ostatniego meczu kolejki. |
| po ostatnim meczu | Serwer rozlicza wynik i monety. |

Od 1.12 gramy każdą kolejkę, także w środku tygodnia. Terminy liczą się od pierwszego meczu kolejki, więc kolejki mogą na siebie zachodzić: skreślenia następnej kolejki robisz, gdy poprzednia jeszcze trwa. Taktyka zagrana w nierozliczonej kolejce jest zajęta i nie pójdzie drugi raz.

## Gole

- Trafiony typ = 1 gol. Trafiony typ z kursem 3.50 lub wyższym = 2 gole (próg podniesiony z 3.00, żeby remisy nie dawały zawsze 2 goli). Kursy służą tylko do oznaczenia ryzyka.
- Mecz przełożony się nie liczy: typ i karty na niego przepadają.
- Wynik nie spada poniżej 0.

## Karty

- Skład (8.12, zamiast talii i ręki): wszyscy Twoi piłkarze, od 0 do 11 (bez wymogu bramkarza: można grać samymi typami i taktykami). Nic się nie losuje: w każdej kolejce możesz zagrać każdym, a kogo wystawisz, decyduje budżet 90 minut. Skład zamyka się z końcem skreśleń: piłkarz kupiony później gra od następnej kolejki.
- Kontrakt (8.12): każdy piłkarz (także bramkarz ze startu) ma 8 występów. Występ = karta zagrana w rozliczonej kolejce, której mecz się odbył i nie był Ci skreślony; sama kolejka bez zagrania nic nie zużywa. Po ostatnim występie karta znika. Karta z ostatnim występem zagrana w nierozliczonej kolejce nie pójdzie w następnej.
- Przy pełnym składzie, żeby kupić nowego, najpierw sprzedajesz któregoś za połowę obecnej ceny w sklepie (brąz 7, srebro 20, złoto 40), niezależnie od liczby meczów do końca kontraktu. Sprzedany wraca do sklepu, możesz go kiedyś odkupić (z nowym kontraktem). Piłkarza ze składu zamkniętego skreśleniami sprzedasz dopiero po rozliczeniu kolejki. Taktyk się nie sprzedaje.
- Taktyki są poza składem: grasz je z zapasu, każdy rodzaj raz na kolejkę. Są jednorazowe: zagrana taktyka znika po rozliczeniu kolejki (1.12).
- Budżet: 90 minut na kolejkę, tyle samo dla każdego. Minuty to tylko waluta (bez okien czasowych). Szpieg kosztuje 10 minut.
- Lepszy skład daje wybór, nie przewagę.

| Karta | Rodzaj | Koszt | Efekt |
| --- | --- | --- | --- |
| Napastnik (np. Haaland) | piłkarz | brąz 10', srebro 20', złoto 30' | Strzeli w meczu swojej drużyny: +2 gole. |
| Pomocnik (np. Rice) | piłkarz | brąz 10', srebro i złoto 20' | W meczu swojej drużyny: +1 za gola, +1 za asystę. |
| Obrońca (np. Gabriel) | piłkarz | brąz 10', srebro i złoto 20' | W meczu swojej drużyny: +1 za czyste konto, +1 za gola. |
| Bramkarz (np. Raya) | bramkarz | 10' | Czyste konto jego drużyny kasuje 1 gola rywala. |
| Pewniak | taktyka | 30' | Wybrany własny typ liczy się podwójnie. |
| Kontra | taktyka | 10' | Typ rywala w wybranym meczu nie wejdzie? +1 gol. |
| Mur | taktyka | 10' | Kasuje pierwszego gola rywala w wybranym meczu. |
| Faul | taktyka | 20' | Najlepsza karta piłkarza rywala w kolejce (najwięcej punktów) daje 0. |

- Karta piłkarza (i bramkarza) liczy się w meczu swojej drużyny, nawet jeśli go nie typujesz. Meczu skreślonego Tobie nie zagrasz.
- Pewniak tylko na własny typ. Kontra i Mur na mecz, który rywal może typować.
- Kolor karty piłkarza wynika z formy w sezonie w obrębie pozycji: złoto = top 10%, srebro = następne 30%, reszta brąz. Na darmowych danych forma to gole i asysty, więc bramkarze są na razie brązowi.
- Ocena na karcie (60–92) też wynika z formy: złoto 82–92, srebro 72–81, brąz 60–71; w obrębie koloru i pozycji najlepszy dostaje górę przedziału, najsłabszy dół. Bez goli i asyst: 60.
- Odwrót karty piłkarza (kółko ze strzałką obraca kartę): gole i asysty w sezonie (bramkarz: czyste konta drużyny), forma drużyny z 5 ostatnich zakończonych meczów (W/R/P), najbliższy rywal, a w ScoreBattle: ile razy zagrałeś kartę i ile goli Ci dała (bramkarz: ile goli rywala skasował). Tylko podgląd, zasad nie zmienia.
- Na karcie są statystyki sezonu: gole (G) i asysty (A), a u bramkarzy czyste konta (CK) jego drużyny.
- Kolejność kart rywala przy liczeniu: Faul, Mur, bramkarz.
- Start: 100 monet, po 1 sztuce Pewniaka, Kontry, Muru i Faulu oraz losowy brązowy bramkarz.
- 1.12: VAR zamieniony na Przechwyt (VAR dawał +0.29 gola za 20'). Symulacja nowych kart: `zasady-kontrola/2026-12-01-karty-na-rywala.md`.
- 8.12: dla prostoty usunięte combo +1, wymiana kart z ręki oraz taktyki Przechwyt i Pressing. Tego samego dnia ręka i talia połączone w skład (11 piłkarzy, bez losowania) i dodane kontrakty (8 występów), taktyki potaniały do 10 monet. Obecni piłkarze dostali pełny kontrakt. Wybór wariantu: symulacja `zasady-kontrola/2026-12-08-warianty.md` (kontrakt 5 drenował skład; 8 + tańsze taktyki najlepiej na wybór co kolejkę, cel monet, szanse słabszego i brak jednej słusznej strategii). Nikt nie miał więcej niż 11 piłkarzy, więc obyło się bez zwrotów. Kto miał Przechwyt lub Pressing w zapasie, dostał zwrot 15 monet za sztukę. Faul zastępuje Przechwyt w zestawie startowym.
- Usunięte 28.11: Krycie, Spalony i Doliczony czas (Mur dublował Spalonego, Krycie prawie nic nie dawało, Doliczony czas nie działa bez minut goli).

## Monety

- Tylko z meczu H2H: wygrana 30, remis 20, porażka 15, plus 5 za każdego swojego gola (spłaszczone 1.12, żeby lepszy skład nie odjeżdżał).
- Za monety kupujesz karty piłkarzy w sklepie (na 8 występów): brąz 15, srebro 40, złoto 80. Złota karta to ok. 2 kolejki oszczędzania. Nawet porażka daje 15 monet, czyli brązowego piłkarza, więc słabszy gracz zawsze uzupełni skład.
- Taktyki kosztują po 10 monet za sztukę (od 8.12, wcześniej 15) i można mieć ich kilka.
- Monet nie da się kupić ani wypłacić (prawo hazardowe). Brak stawek i żetonów.

## Wygląd i prawo

- Szata "Stadion nocą": ciemna murawa w pasy, światło reflektorów, limonkowy akcent (#d7f25a), font Barlow Condensed. Karta piłkarza: stadion nocą i koszulka „Klasyk” (widok z tyłu) w barwach klubu, z nazwiskiem i oceną zamiast numeru; bramkarz w zielonej z długim rękawem. Rzadkość (brąz, srebro, złoto) widać po ramce, gwiazdkach i obwódce numeru. Tylko kolory klubu, bez herbów i wzorów strojów. Karty taktyk mają to samo tło i ilustrację rysowaną kodem, która pokazuje działanie (kupon z pieczątką, błyskawica, mur, przechwycone podanie, gwizdek i kartki).
- Karty: własny wzór, tylko imię, nazwisko, pozycja, drużyna tekstem i statystyki. Bez zdjęć piłkarzy, herbów, strojów i logo ligi; nie kopiujemy wyglądu kart FIFA/EA FC.
- Kursy pokazujemy bez nazw i logo bukmacherów.

## Dane

football-data.org (darmowy plan, 10 zapytań na minutę): terminarz, wyniki, składy z pozycjami, tabela strzelców z sezonu. The Odds API (darmowy plan, 500 kredytów na miesiąc, ok. 1 na kolejkę): kursy 1X2.

Darmowy football-data nie podaje strzelców w meczu, minut goli ani kartek. Gole i asysty piłkarzy liczymy z różnicy tabeli strzelców przed i po kolejce, dlatego rozliczenie czeka ok. 4 godziny po ostatnim meczu. Liczby kosztów i progów są na oko, do strojenia po kilku kolejkach.

## Otwarte decyzje

- Pewniak na typie 3.50+ daje 4 gole. Może lepiej +1 zamiast podwojenia.
- Czy ta sama karta piłkarza może być u kilku graczy w lidze (teraz: tak).
- Karty specjalne i nagrody (wyzwania tygodnia): na razie brak, do zaprojektowania od nowa albo zbędne w MVP.
- Asysty: tabela strzelców football-data może nie wypisywać piłkarzy z asystą bez gola. Jeśli się potwierdzi, pomocnik dostaje +1 tylko za gola.
