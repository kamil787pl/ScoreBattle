# Karty specjalne

Stan na 28.11.2026: **wycofane z gry.**

kk zatwierdził odchudzenie kart razem z nowym cennikiem (przegląd i symulacja: `zasady-kontrola/2026-11-28-przeglad.md` i `2026-11-28-cennik.md` w plikach projektu):

- **Krycie** (zastępstwo Czerwonej kartki): usunięte, bo dawało średnio +0.18 gola za 30'.
- **Spalony**: usunięty, bo dublował Mur.
- **Doliczony czas**: usunięty, bo darmowe dane nie mają minut goli.
- **Czerwona kartka**: usunięta wcześniej, bo darmowe dane nie mają kartek.

1.12: wszystkie taktyki są jednorazowe i kupowane za monety. Karty nie-piłkarskie: Pewniak, Kontra, Mur, Faul, Przechwyt (zastąpił VAR) i Pressing. Pełna tabela: `docs/zasady.md`.

Kod nadal obsługuje rodzaj karty `special` (najwyżej 1 na weekend, jednorazowa, najwyżej 2 w talii), więc nowe karty specjalne można dodać bez zmian w bazie. Pomysły z wcześniejszej listy (np. Złota bramka, Kradzież) trzeba przeliczyć w symulacji przed wprowadzeniem.
