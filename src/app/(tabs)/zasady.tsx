import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Box, Btn, Eyebrow, H1, Icon, type IconName, Notice, P, Screen, TACTIC_ICON, Title } from '../../components/ui';
import { showTutorial } from '../../components/Tutorial';
import { AnimMinutes, AnimPick, AnimRound, AnimStrike, AnimTactics } from '../../components/RuleAnims';
import { supabase } from '../../lib/supabase';
import { C, F } from '../../lib/theme';
import { BANS_BEFORE_KICKOFF_H, BANS_PER_PLAYER, COINS, CONTRACT_GAMES, DECK_SIZE, MATCHES_PER_ROUND, MINUTES_PER_WEEKEND, PICKS_PER_PLAYER, RISKY_ODDS, SPY_COST, TACTIC_PRICE, TIER_PRICE, cardCost, sellPrice } from '../../../supabase/functions/_shared/rules.ts';

const COINS_START = 100; // profiles.coins default 100 w migracji init

/** Linia "ikona · co · ile". */
const Line = ({ icon, color = C.accent, what, val }: { icon: IconName; color?: string; what: ReactNode; val?: ReactNode }) => (
  <View style={st.line}>
    <Icon name={icon} size={18} color={color} />
    <Text style={st.what}>{what}</Text>
    {val != null && <Text style={st.val}>{val}</Text>}
  </View>
);

/** Jak grać: wszystkie zasady na jednym ekranie, od najważniejszych. Liczby z rules.ts, taktyki z katalogu kart. */
export default function Zasady() {
  const [tactics, setTactics] = useState<{ code: string; name: string; cost: number; description: string }[]>([]);
  useEffect(() => {
    supabase.from('card_catalog').select('code,name,cost,description').eq('kind', 'tactic').not('price', 'is', null).order('cost')
      .then(({ data }: { data: typeof tactics | null }) => setTactics(data ?? []));
  }, []);
  const steps: [IconName, string, string, string][] = [
    ['close-circle-outline', 'Skreślenia', `do ${BANS_BEFORE_KICKOFF_H} h przed 1. meczem`, `Skreślasz rywalowi ${BANS_PER_PLAYER} z ${MATCHES_PER_ROUND} meczów, on Tobie też. Skreślonego meczu nie typuje, a jego piłkarze z tego meczu nie zagrają. Wcześniej możesz wysłać szpiega (${SPY_COST}'): pokaże 2 najmocniejsze karty rywala z drużyną, więc wiesz, co skreślić. Z końcem skreśleń zamyka się Twój skład: zakupy i sprzedaż na tę kolejkę działają tylko do tej chwili.`],
    ['ticket-outline', 'Typy', 'do pierwszego gwizdka', `Z 8 meczów, które Ci zostały, wybierasz ${PICKS_PER_PLAYER}: 1, X albo 2.`],
    ['cards-outline', 'Karty', 'do pierwszego gwizdka', `Dopiero po typach zagrywasz karty ze składu za ${MINUTES_PER_WEEKEND} minut.`],
    ['whistle', 'Mecze', 'od pierwszego gwizdka', 'Karty obu graczy się odkrywają, gole wpadają na żywo. Wynik i monety są ok. 4 h po ostatnim meczu kolejki.'],
  ];

  return (
    <Screen back>
      <Eyebrow icon="book-open-variant">Zasady</Eyebrow>
      <H1>Jak grać</H1>

      <Box style={{ borderColor: C.accent }}>
        <Eyebrow>W 30 sekund</Eyebrow>
        <Line icon="sword-cross" what="Co kolejkę Premier League grasz mecz 1 na 1 z kimś z ligi znajomych." />
        <Line icon="ticket-outline" what="Gole strzelasz trafionymi typami na prawdziwe mecze." />
        <Line icon="cards-outline" what="Karty dokładają Ci gole albo odbierają je rywalowi." />
        <Line icon="trophy-outline" what="Więcej goli = wygrana: 3 pkt w tabeli i monety na nowych piłkarzy." />
        <Btn ghost icon="school-outline" title="Samouczek krok po kroku" onPress={() => { showTutorial(); router.navigate('/'); }} />
      </Box>

      <Box>
        <Title icon="calendar-clock">Kolejka krok po kroku</Title>
        <AnimRound />
        {steps.map(([icon, name, when, text], k) => (
          <View key={name} style={st.step}>
            <View style={st.num}><Text style={st.numT}>{k + 1}</Text></View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Icon name={icon} size={16} color={C.accent} /><Text style={st.stepName}>{name}</Text><Text style={st.when}>{when}</Text>
              </View>
              <P muted>{text}</P>
            </View>
          </View>))}
        <AnimStrike />
        <P muted>Kolejki mogą na siebie zachodzić: skreślenia następnej robisz, gdy poprzednia jeszcze trwa.</P>
      </Box>

      <Box>
        <Title icon="soccer">Skąd gole</Title>
        <AnimPick />
        <Line icon="check-circle-outline" what="Trafiony typ" val="1 gol" />
        <Line icon="fire" what={`Trafiony typ z płomieniem (kurs ${RISKY_ODDS.toFixed(2)}+)`} val="2 gole" />
        <Line icon="soccer" color={C.fwd} what="Napastnik strzeli w meczu swojej drużyny" val="+2" />
        <Line icon="run" color={C.mid} what="Pomocnik: za gola i za asystę" val="+1 / +1" />
        <Line icon="shield-half-full" color={C.def} what="Obrońca: za czyste konto i za gola" val="+1 / +1" />
        <Line icon="hand-back-left" color={C.gk} what="Bramkarz: czyste konto jego drużyny kasuje rywalowi" val="−1" />
        <P muted>Pudło nie odejmuje goli (chyba że rywal zagrał na ten mecz Kontrę: wtedy on dostaje +1). Karty piłkarzy liczą się w meczu ich drużyny, nawet gdy go nie typujesz. Wynik nie spada poniżej 0.</P>
      </Box>

      <Box>
        <Title icon="cards-outline">Karty</Title>
        <Line icon="account-group-outline" what={`Skład: wszyscy Twoi piłkarze, najwyżej ${DECK_SIZE} (min. 1 bramkarz). Grają w każdej kolejce`} />
        <Line icon="timer-outline" what={`Wystawiasz ze składu, ile zmieścisz w ${MINUTES_PER_WEEKEND}' na kolejkę`} />
        <Line icon="file-sign" what={`Kontrakt: ${CONTRACT_GAMES} meczów, liczy się tylko zagrana karta. Potem karta znika (bramkarz startowy bez limitu)`} />
        <P muted>Minuty to tylko budżet na karty, jak punkty do wydania. Nie mają nic wspólnego z minutą meczu: karta działa przez cały mecz.</P>
        <AnimMinutes />
        <P muted>Koszulka na karcie ma barwy klubu piłkarza (bramkarz gra w zielonej), a numer na plecach to jego ocena. Kolor ramki i gwiazdki to forma w sezonie na jego pozycji: złoto (ocena 82–92) to najlepsze 10%, srebro (72–81) następne 30%, reszta brąz (60–71). Na karcie są też gole (G) i asysty (A), a u bramkarza czyste konta (CK). Kółko ze strzałką obraca kartę: na odwrocie forma drużyny z 5 ostatnich meczów, najbliższy rywal oraz ile razy zagrałeś kartę i ile goli Ci dała. Na start masz {COINS_START} monet, losowego brązowego bramkarza oraz Pewniaka, Kontrę, Mur i Faul.</P>
        <Eyebrow>Koszt zagrania w minutach</Eyebrow>
        <Line icon="soccer" color={C.fwd} what="Napastnik: brąz / srebro / złoto" val={`${cardCost('bronze', 'FWD')}' / ${cardCost('silver', 'FWD')}' / ${cardCost('gold', 'FWD')}'`} />
        <Line icon="run" color={C.mid} what="Pomocnik, obrońca: brąz / srebro i złoto" val={`${cardCost('bronze', 'MID')}' / ${cardCost('gold', 'MID')}'`} />
        <Line icon="hand-back-left" color={C.gk} what="Bramkarz" val={`${cardCost('bronze', 'GK')}'`} />
        <Eyebrow>Taktyki · jednorazowe, {TACTIC_PRICE} monet za sztukę</Eyebrow>
        <AnimTactics />
        {tactics.map((t) => (
          <View key={t.code} style={st.tactic}>
            <View style={st.tIcon}><Icon name={TACTIC_ICON[t.code] ?? 'strategy'} size={20} color="#7fdcff" /></View>
            <View style={{ flex: 1 }}><Text style={st.stepName}>{t.name} <Text style={st.when}>{t.cost}'</Text></Text><P muted>{t.description}</P></View>
          </View>))}
        <P muted>Każda taktyka jest jednorazowa: zagrasz ją raz, a po rozliczeniu znika. Szpieg ({SPY_COST}') przed skreśleniami pokaże 2 najmocniejsze karty ze składu rywala i ich drużyny: skreśl ich mecze, a te karty nie zapunktują.</P>
      </Box>

      <Box>
        <Title icon="lightbulb-on-outline">Przykład</Title>
        <P>Trafiasz 2 typy, jeden z płomieniem: <Text style={st.val}>3 gole</Text>. Twój napastnik strzela: <Text style={st.val}>+2</Text>. Razem 5.</P>
        <P>Rywal trafia 3 zwykłe typy (3 gole), ale Twój Mur kasuje mu pierwszego: <Text style={st.val}>2</Text>.</P>
        <P>Wynik <Text style={st.val}>5:2</Text>, wygrywasz.</P>
      </Box>

      <Box>
        <Title icon="help-circle-outline">Częste pytania</Title>
        {([
          ['Czy muszę typować mecz, w którym gra mój piłkarz?', 'Nie. Karta piłkarza liczy się w meczu jego drużyny zawsze, chyba że rywal skreślił Ci ten mecz.'],
          ['Co jeśli zapomnę o kolejce?', 'Bez typów i kart masz 0 goli, a rywal zwykle wygrywa. Po 2 takich kolejkach z rzędu pauzujesz, aż wrócisz.'],
          ['Mecz przełożono. Co z moim typem i kartą?', 'Przepadają. Mecz przełożony się nie liczy.'],
          ['Czemu nie mogę zagrać taktyki, którą mam?', 'Jest już zagrana w innej, jeszcze nierozliczonej kolejce (kolejki mogą na siebie zachodzić). Kup drugą sztukę w Sklepie.'],
          ['Po co kontrakt?', `Każdy kupiony piłkarz gra ${CONTRACT_GAMES} meczów, a liczą się tylko kolejki, w których go zagrasz. Gwiazdę możesz więc oszczędzać na trudną kolejkę. Po ostatnim meczu karta znika, a bramkarz startowy zostaje na zawsze, więc nikt nie zostanie bez składu.`],
          ['Kiedy zobaczę karty rywala?', 'Z pierwszym gwizdkiem kolejki. Wcześniej widzisz tylko jego skreślenia (i to, co pokazał szpieg).'],
        ] as const).map(([q, a]) => <View key={q} style={{ gap: 2 }}><Text style={st.stepName}>{q}</Text><P muted>{a}</P></View>)}
      </Box>

      <Box>
        <Title icon="circle-multiple">Tabela, monety i sklep</Title>
        <Line icon="trophy-outline" what="Wygrana / remis / porażka" val="3 / 1 / 0 pkt" />
        <Line icon="circle-multiple" what="Monety za mecz" val={`${COINS.win} / ${COINS.draw} / ${COINS.loss}`} />
        <Line icon="plus-circle-outline" what="Do tego za każdego swojego gola" val={`+${COINS.perGoal}`} />
        <Line icon="storefront-outline" what="Piłkarz w Sklepie: brąz / srebro / złoto" val={`${TIER_PRICE.bronze} / ${TIER_PRICE.silver} / ${TIER_PRICE.gold}`} />
        <Line icon="strategy" what="Taktyka w Sklepie, za sztukę" val={`${TACTIC_PRICE}`} />
        <Line icon="cash-refund" what="Sprzedaż piłkarza: połowa obecnej ceny" val={`${sellPrice(TIER_PRICE.bronze)} / ${sellPrice(TIER_PRICE.silver)} / ${sellPrice(TIER_PRICE.gold)}`} />
        <P muted>Przy pełnym składzie ({DECK_SIZE}) najpierw sprzedaj piłkarza, potem kup nowego. Kupiony przed końcem skreśleń gra już w tej kolejce, później od następnej. Piłkarza ze składu zamkniętego skreśleniami sprzedasz po rozliczeniu kolejki. Bramkarza startowego nie sprzedasz.</P>
        <P muted>Liga to do 10 znajomych. Tabela liczy punkty z całego sezonu. W cyklu gra każdy z każdym raz, zwycięzca cyklu dostaje trofeum. Przy nieparzystej liczbie ktoś pauzuje.</P>
      </Box>
      <Notice>Monet nie da się kupić ani wypłacić. Kursy służą tylko do oznaczenia ryzykownych typów.</Notice>
    </Screen>
  );
}

const st = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  what: { color: C.fg, fontSize: 14, lineHeight: 20, flex: 1 },
  val: { color: C.accent, fontFamily: F.display, fontSize: 20, lineHeight: 22 },
  step: { flexDirection: 'row', gap: 10 },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  numT: { color: C.accentInk, fontFamily: F.display, fontSize: 20, lineHeight: 24 },
  stepName: { color: C.fg, fontWeight: '800', fontSize: 15 },
  when: { color: C.accent, fontSize: 12, fontWeight: '700' },
  tactic: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  tIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#1d4e9e', alignItems: 'center', justifyContent: 'center' },
});
