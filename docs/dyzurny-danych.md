# Dyżurny danych: weekendowa kontrola Premier League

Źródła: football-data.org (darmowy, 10 zapytań/min: terminarz, wyniki, tabela strzelców) i The Odds API (darmowy, ~500 kredytów/mies.: kursy 1X2).
Wzorzec prawdy do porównania: oficjalna strona premierleague.com (wyniki i strzelcy).

## Kiedy

| Moment (czas PL) | Co sprawdzić |
|---|---|
| Środa ok. 18:00, przed terminem skreśleń (20:00) | A. Terminarz i kursy |
| Poniedziałek ok. 10:00 (po meczu poniedziałkowym: wtorek rano) | B. Wyniki, C. Strzelcy |
| Tydzień z kolejką w środku tygodnia | dodatkowo D. |

## A. Terminarz i kursy (przed kolejką)

1. Kolejka ma 10 meczów. Mniej = mecz przełożony (np. przez puchar) i gracze mają za mało meczów do skreśleń i typów.
2. Godziny meczów zgadzają się z premierleague.com (football-data podaje UTC; przesunięcia przez TV zdarzają się do ~6 tygodni wcześniej).
3. Każdy mecz ma kursy 1/X/2 (`withOdds` = 10). Brak = nazwa drużyny niedopasowana w `oddsFor` (np. „Nott'm Forest”, „Wolves”, beniaminek).
4. Kursy są sensowne: suma odwrotności 1/k ≈ 1,03–1,10. Inaczej coś poszło źle przy uśrednianiu.
5. Zapisana tabela strzelców „przed kolejką” (`snapshot: true` albo istnieje wiersz w `scorer_snapshots`). Bez niej piłkarze nie dostaną punktów.
6. Kredyty The Odds API: zostało > 50 (nagłówek `x-requests-remaining`).

## B. Wyniki (po kolejce)

1. Wszystkie 10 meczów ma status FT (albo PST/CANC/ABD i to zgadza się z rzeczywistością).
2. Wynik każdego meczu = wynik na premierleague.com. Uwaga na wynik po VAR zmieniony po końcowym gwizdku i walkowery (AWARDED).
3. Mecz przełożony: nie jest liczony jako przegrany typ (settle-round zna PST).

## C. Strzelcy (różnica tabeli strzelców)

Darmowy plan nie daje strzelców meczu, liczymy różnicę tabeli strzelców „po” minus „przed”.

1. Dla każdej drużyny: suma nowych goli jej piłkarzy ≤ gole drużyny w meczu. Różnica powinna być równa liczbie goli samobójczych (samobóje nie trafiają do tabeli strzelców).
2. Suma większa niż wynik = błąd (zła tabela „przed” albo mecz z innej kolejki wpadł do tej).
3. 3–4 losowych strzelców porównaj z premierleague.com, w tym jednego obrońcę (punkty DEF).
4. Piłkarz, który zmienił klub zimą: gole przypisane do nowej drużyny.
5. Asysty: dziś brak w darmowym planie, więc pomocnicy i tak punktują tylko za gole. Jeśli tabela nagle pokaże asysty, zgłoś (można włączyć punktację).
6. Tabela strzelców pobrana co najmniej 4 h po ostatnim meczu (`scorers_at` ustawione).

## D. Kolejka w środku tygodnia i przełożone mecze

Kod zakłada, że tabela „po kolejce N” = „przed kolejką N+1”. To jest błędne, gdy:
- kolejka N+1 zaczęła się, zanim pobraliśmy tabelę po N (np. ostatni mecz w poniedziałek 20:00, następna kolejka we wtorek 19:30),
- przełożony mecz z kolejki N gra się w środku tygodnia (jego gole wpadają do kolejki, w której akurat leci różnica).

Wtedy zgłoś to i sprawdź ręcznie strzelców tych meczów.

## Kiedy meldować

Tylko gdy coś z A–D się nie zgadza albo trzeba decyzji (np. ręczna korekta gola). Gdy wszystko gra: brak wiadomości.
