> Uwaga: dokument z 27.11.2026 (MVP v1.1). NIEAKTUALNY względem prototypu (skład/strzelcy zastąpione kartami). Aktualne zasady: docs/zasady.md. Źródło: https://claude.ai/artifact/ALd2AqBF9jpzfH5NW2DvmH

# ScoreBattle: zasady i struktura gry (MVP v1.1)

Nov 27, 2026 · @kk

## Gra w trzech krokach

ScoreBattle to liga menadżerów, w której co weekend grasz mecz z innym graczem. Gole w tym meczu strzelasz trafnymi typami i strzelcami z własnego składu. Zasady są zgodne z [prototypem](https://claude.ai/artifact/1XbddduhpCr5TWTK8LNHeN).

1. **Typy:** wybierasz 5 z 7 meczów weekendu i typujesz wynik. Trafienie to gol.
2. **Strzelcy:** wskazujesz do 3 strzelców z własnej jedenastki. Każdy, kto strzeli, to gol.
3. **Monety:** za wynik meczu z rywalem dostajesz monety i kupujesz za nie lepsze karty piłkarzy.

Gramy jedną ligę piłkarską, na telefonie, na darmowych danych. Nie ma żetonów ani stawek.

## Krok 1: typy na mecze

System wybiera 7 meczów z weekendu. Gracz wybiera 5 z nich i typuje 1X2 (wygrana gospodarzy, remis, wygrana gości).

| Typ | Gol w meczu H2H |
| --- | --- |
| Trafiony typ | 1 |
| Trafiony ryzykowny typ (kurs 3,00 lub wyższy) | 2 |
| Nietrafiony | 0 |

Kursy służą tylko do oznaczenia ryzykownych typów. Pobieramy je w poniedziałek i zamrażamy na całą kolejkę. Typ na mecz zamyka się w chwili jego startu.

## Krok 2: skład i strzelcy

Ustawiasz 11 kart piłkarzy w formacji 4-4-2, 4-3-3 albo 3-5-2. Skład decyduje o dwóch rzeczach:

- **Strzelcy:** wskazujesz do 3 piłkarzy z jedenastki. Każdy, który strzeli w prawdziwym meczu, daje +1 gol (samobój się nie liczy).
- **Bramkarz:** jeśli jego drużyna zachowa czyste konto, anuluje 1 gola rywala.
- Piłkarz, który nie zagrał, nic nie daje. Z jednej prawdziwej drużyny można mieć najwyżej 3 piłkarzy.

**Przykład:** Gracz A trafia 3 typy, w tym 1 ryzykowny (4 gole), i 1 strzelca (1 gol). Gracz B trafia 2 typy (2 gole) i 1 strzelca (1 gol), a jego bramkarz ma czyste konto i anuluje 1 gola A. Wynik **4:3** dla A.

**Tabela:** wygrana 3 pkt, remis 1, porażka 0, potem bilans bramek.

## Krok 3: monety i karty

Monety zarabia się tylko wynikiem meczu z rywalem:

| Wynik | Monety |
| --- | --- |
| Wygrana | 40 |
| Remis | 20 |
| Porażka | 10 |
| Każdy strzelony gol | +5 |

W przykładzie wyżej A dostaje 40 + 20 = 60 monet, a B 10 + 15 = 25.

- **Karty:** każdy piłkarz ligi ma jedną kartę, kupowaną raz na zawsze. Lepsi strzelcy i bramkarze mocnych drużyn są drożsi (ok. 20–150 monet, cena ustalona przed sezonem).
- **Start:** 11 losowych kart (pełny skład 4-4-2) i 100 monet.
- Ta sama karta może być u kilku graczy w lidze. Kart nie da się kupić za prawdziwe pieniądze.

## Liga graczy i tydzień kolejki

Gracz zakłada prywatną ligę i zaprasza 3–9 znajomych linkiem. Terminarz każdy z każdym generuje się na start sezonu, a przy nieparzystej liczbie graczy jeden pauzuje w każdej kolejce.

1. **Poniedziałek:** wynik poprzedniej kolejki jest ostateczny, monety trafiają do portfeli, pojawia się 7 meczów następnego weekendu z oznaczonymi ryzykownymi typami.
2. **Do piątku:** kupujesz karty, ustawiasz skład, wybierasz 5 typów i do 3 strzelców. W piątek wieczorem przychodzi przypomnienie.
3. **Weekend:** wynik meczu z rywalem odświeża się co około 20 minut.
4. **24 godziny po ostatnim meczu** wynik się blokuje, na wypadek poprawek w danych.

Mecz przełożony nie liczy się: typ na niego i strzelec z niego przepadają bez kary.

## Dane, technologia i prawo

- **Dane:** API-Football w darmowym planie (100 zapytań dziennie): terminarz, kursy 1X2, wyniki, strzelcy i minuty piłkarzy. Wyniki co 20 minut w trakcie meczy, minuty piłkarzy raz po meczu. Najgorszy dzień to około 35 zapytań. Trzeba sprawdzić, czy darmowy plan obejmuje bieżący sezon ([API-Football](https://api-football.com)).
- **Aplikacja:** Expo (React Native) na iOS i Android, backend Supabase, darmowe powiadomienia push. Sklepy kosztują ok. 99 USD rocznie (Apple) i 25 USD jednorazowo (Google), kwoty z pamięci.
- **Typowanie a prawo:** bez stawek, żetonów i wypłat, a monety są wirtualne i nie da się ich kupić. To dużo mniejsze ryzyko niż kupon ze stawkami. Kursy pokazujemy tylko jako oznaczenie "ryzykowny typ", bez nazw i logo bukmacherów.
- **Karty a prawo:** imię, nazwisko, pozycja, drużyna tekstem i statystyki. Bez zdjęć, herbów, strojów i logo ligi. Czy użycie nazwisk wymaga licencji, trzeba sprawdzić z prawnikiem przed startem.

## Na później

Te pomysły są dobre, ale dodamy je dopiero, gdy ludzie zaczną grać i zrozumieją podstawy:

- Srebrne i złote karty, ich zużywanie się i limit siły składu.
- Karty bonusowe na ławce: Słupek, Poprzeczka, Kapitan, Mur, Rezerwowy.
- Punkty za asysty, celne strzały i czyste konta obrońców.
- Więcej rodzajów typów (dokładny wynik, powyżej/poniżej) oraz kupon ze stawkami i kursami jako osobny tryb.
- Pomoc dla słabszych graczy i reset monet na koniec sezonu, jeśli najlepsi zaczną uciekać.
- Publiczne ligi z dywizjami, awansami i pucharem.
- Więcej formacji, autoskład, wersja w przeglądarce.

## Otwarte pytania

- [ ] Która liga: Premier League czy Ekstraklasa?
- [ ] Czy próg ryzykownego typu 3,00 jest dobry?
- [ ] Czy ta sama karta może być u kilku graczy w lidze, czy każdy piłkarz tylko u jednego?
- [ ] Tylko polski, czy też angielski?
