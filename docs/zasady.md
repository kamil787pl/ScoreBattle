# ScoreBattle: aktualne zasady (1.12.2026: karty bez typowania, 3 typy, nowe nagrody)

Źródło prawdy: klikalny prototyp (`docs/prototyp.html`, online: https://claude.ai/artifact/1XbddduhpCr5TWTK8LNHeN).
Starszy design doc (`docs/design-doc-v1.1.md`) opisuje skład i strzelców, które zastąpiły karty. Karty specjalne są na razie wycofane: `docs/karty-specjalne.md`. Prototyp może jeszcze pokazywać starsze karty.

## W skrócie

Liga znajomych (do 10 osób) gra cyklami: w cyklu każdy z każdym raz, a zwycięzca cyklu dostaje trofeum. Kolejny cykl startuje sam, a nowi gracze wchodzą od następnego cyklu. W każdej kolejce Premier League (także w środku tygodnia) grasz mecz H2H z jednym rywalem. Gole strzelasz trafionymi typami na prawdziwe mecze Premier League, a karty dokładają gole, podwajają typy albo kasują gole rywala. Tabela liczy cały sezon (wszystkie cykle): wygrana 3 pkt, remis 1, porażka 0, potem bilans bramek. Trofeum cyklu liczy tylko mecze danego cyklu.

## Tydzień kolejki (czas polski)

| Kiedy | Co |
| --- | --- |
| do 24 h przed pierwszym meczem kolejki | Skreślasz rywalowi w ciemno 2 z 10 meczów kolejki. Możesz wysłać szpiega (10 minut z puli kart): pokaże 2 najmocniejsze karty z ręki rywala razem z drużyną. Skreśl mecz tej drużyny, a te karty rywala nie zapunktują. Ręka zamyka się razem ze skreśleniami, więc rywal już przed tym nie ucieknie. |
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

- Talia: wszyscy Twoi piłkarze, najwyżej 15, co najmniej 1 bramkarz (bez osobnej kolekcji). Przy pełnej talii, żeby kupić nowego, najpierw sprzedajesz któregoś za połowę obecnej ceny w sklepie (brąz 7, srebro 20, złoto 40). Sprzedany wraca do sklepu, możesz go kiedyś odkupić. Piłkarza z ręki zamkniętej skreśleniami sprzedasz dopiero po rozliczeniu kolejki. Taktyk się nie sprzedaje.
- Ręka: 8 piłkarzy losowanych z talii na kolejkę. Raz na kolejkę, do końca skreśleń, możesz wymienić do 2 z nich na losowych z talii. Potem ręka jest zamknięta. Jeśli w ręce jest mniej niż 8 piłkarzy (mała kolekcja), do końca skreśleń dochodzą do niej nowo kupieni piłkarze z talii.
- Taktyki są poza talią: grasz je z zapasu, każdy rodzaj raz na kolejkę. Są jednorazowe: zagrana taktyka znika po rozliczeniu kolejki (1.12).
- Budżet: 90 minut na kolejkę, tyle samo dla każdego. Minuty to tylko waluta (bez okien czasowych). Szpieg kosztuje 10 minut.
- Lepsza talia daje wybór, nie przewagę.

| Karta | Rodzaj | Koszt | Efekt |
| --- | --- | --- | --- |
| Napastnik (np. Haaland) | piłkarz | brąz 10', srebro 20', złoto 30' | Strzeli w meczu swojej drużyny: +2 gole. |
| Pomocnik (np. Rice) | piłkarz | brąz 10', srebro i złoto 20' | W meczu swojej drużyny: +1 za gola, +1 za asystę. |
| Obrońca (np. Gabriel) | piłkarz | brąz 10', srebro i złoto 20' | W meczu swojej drużyny: +1 za czyste konto, +1 za gola. |
| Combo | dla piłkarzy z pola | | +1, gdy karta coś dała, a Ty trafiłeś typ "wygra jego drużyna". |
| Bramkarz (np. Raya) | bramkarz | 10' | Czyste konto jego drużyny kasuje 1 gola rywala. |
| Pewniak | taktyka | 30' | Wybrany własny typ liczy się podwójnie. |
| Kontra | taktyka | 10' | Typ rywala w wybranym meczu nie wejdzie? +1 gol. |
| Mur | taktyka | 10' | Kasuje pierwszego gola rywala w wybranym meczu. |
| Faul | taktyka | 20' | Najlepsza karta piłkarza rywala w kolejce (najwięcej punktów) daje 0. |
| Przechwyt | taktyka | 20' | Pierwszy punkt z karty piłkarza rywala przechodzi na Ciebie (rywal −1, Ty +1). |
| Pressing | taktyka | 30' | Taktyki rywala w tej kolejce nie działają. Dwa Pressingi kasują się nawzajem razem z resztą taktyk. |

- Karta piłkarza (i bramkarza) liczy się w meczu swojej drużyny, nawet jeśli go nie typujesz. Typ na wygraną jego drużyny daje combo +1. Meczu skreślonego Tobie nie zagrasz.
- Pewniak tylko na własny typ. Kontra i Mur na mecz, który rywal może typować.
- Kolor karty piłkarza wynika z formy w sezonie w obrębie pozycji: złoto = top 10%, srebro = następne 30%, reszta brąz. Na darmowych danych forma to gole i asysty, więc bramkarze są na razie brązowi.
- Ocena na karcie (60–92) też wynika z formy: złoto 82–92, srebro 72–81, brąz 60–71; w obrębie koloru i pozycji najlepszy dostaje górę przedziału, najsłabszy dół. Bez goli i asyst: 60.
- Odwrót karty piłkarza (kółko ze strzałką obraca kartę): gole i asysty w sezonie (bramkarz: czyste konta drużyny), forma drużyny z 5 ostatnich zakończonych meczów (W/R/P), najbliższy rywal, a w ScoreBattle: ile razy zagrałeś kartę i ile goli Ci dała (bramkarz: ile goli rywala skasował). Tylko podgląd, zasad nie zmienia.
- Na karcie są statystyki sezonu: gole (G) i asysty (A), a u bramkarzy czyste konta (CK) jego drużyny.
- Kolejność kart rywala przy liczeniu: Pressing, potem Faul, Przechwyt, Mur, bramkarz.
- Start: 100 monet, po 1 sztuce Pewniaka, Kontry, Muru i Przechwytu oraz losowy brązowy bramkarz.
- 1.12: VAR zamieniony na Przechwyt (VAR dawał +0.29 gola za 20'). Symulacja nowych kart: `zasady-kontrola/2026-12-01-karty-na-rywala.md`.
- Usunięte 28.11: Krycie, Spalony i Doliczony czas (Mur dublował Spalonego, Krycie prawie nic nie dawało, Doliczony czas nie działa bez minut goli).

## Monety

- Tylko z meczu H2H: wygrana 30, remis 20, porażka 15, plus 5 za każdego swojego gola (spłaszczone 1.12, żeby lepsza talia nie odjeżdżała).
- Za monety kupujesz karty piłkarzy w sklepie (na zawsze): brąz 15, srebro 40, złoto 80. Złota karta to ok. 2 kolejki oszczędzania.
- Taktyki kosztują po 15 monet za sztukę i można mieć ich kilka.
- Monet nie da się kupić ani wypłacić (prawo hazardowe). Brak stawek i żetonów.

## Wygląd i prawo

- Szata "Stadion nocą": ciemna murawa w pasy, światło reflektorów, limonkowy akcent (#d7f25a), font Barlow Condensed. Karta piłkarza: stadion nocą i koszulka „Klasyk” (widok z tyłu) w barwach klubu, z nazwiskiem i oceną zamiast numeru; bramkarz w zielonej z długim rękawem. Rzadkość (brąz, srebro, złoto) widać po ramce, gwiazdkach i obwódce numeru. Tylko kolory klubu, bez herbów i wzorów strojów. Karty taktyk mają to samo tło i ilustrację rysowaną kodem, która pokazuje działanie (kupon z pieczątką, błyskawica, mur, przechwycone podanie, gwizdek i kartki, pressing).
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
