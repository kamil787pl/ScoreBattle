import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Box, Btn, Eyebrow, H1, Notice, P, Score, Screen } from '../../components/ui';
import { fmt, useDuel } from '../../lib/useDuel';
import { type DuelRow, RESULT, loadDuels, loadNicks, mySide, resultOf } from '../../lib/history';
import { C, F } from '../../lib/theme';
import { COINS, PICKS_PER_PLAYER } from '../../../supabase/functions/_shared/rules.ts';

/** "2 dni 6 h", "5 h 20 min", "12 min" */
const left = (ms: number) => {
  const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d} ${d === 1 ? 'dzień' : 'dni'} ${h} h` : h ? `${h} h ${m % 60} min` : `${m} min`;
};

/** Ostatni rozliczony mecz gracza (kafelek "Poprzednia kolejka"). */
function useLastDuel() {
  const [last, setLast] = useState<{ d: DuelRow; me: string; nick: string } | null>(null);
  useFocusEffect(useCallback(() => {
    loadDuels().then(async ({ me, duels }) => {
      const d = duels.filter((x) => x.settled_at && (x.home_user === me || x.away_user === me)).at(-1);
      if (!d) return setLast(null);
      const opp = mySide(d, me).oppId;
      setLast({ d, me, nick: (await loadNicks([opp])).get(opp) ?? 'Rywal' });
    });
  }, []));
  return last;
}

export default function Start() {
  const { view, matches, roundNo, oppNick, loading } = useDuel();
  const now = Date.now();
  const r = view?.round;
  const step = !r ? '' : now < Date.parse(r.bans_deadline) ? 'bans' : now < Date.parse(r.bans_reveal) ? 'wait' : now < Date.parse(r.picks_deadline) ? 'picks' : 'locked';
  const mine = view && view.duel.home_user !== view.opponent;
  const last = useLastDuel();
  const TL = r ? ([[r.bans_deadline, 'Skreślenia', 'Do końca skreśleń'], [r.bans_reveal, 'Odkrycie skreśleń', 'Do odkrycia skreśleń'],
    [r.picks_deadline, 'Typy i karty', 'Do zamknięcia typów i kart'], [r.reveal_at, 'Start meczu', 'Do odkrycia kart']] as const) : [];
  const nowAt = TL.findIndex(([t]) => now < Date.parse(t));

  return (
    <Screen>
      <Eyebrow>{roundNo ? `Kolejka ${roundNo}` : 'ScoreBattle'}</Eyebrow>
      <H1>Twój weekend</H1>
      {loading ? <P muted>Ładuję…</P> : !view ? (
        <>
        <Box>
          <P>Nie masz meczu w tej kolejce. Pojedynki są w kolejkach weekendowych ligi, która wystartowała. Załóż ligę albo dołącz kodem od znajomego.</P>
          <Btn title="Przejdź do ligi" onPress={() => router.push('/liga')} />
        </Box>
        {matches.length ? (
          <Box>
            <Eyebrow>Mecze Premier League · kolejka {roundNo}</Eyebrow>
            {matches.map((m) => (
              <P key={m.id}>{m.home} {m.home_goals ?? ''}{m.home_goals != null ? ':' : '–'}{m.away_goals ?? ''} {m.away} <P muted>· {fmt(m.kickoff)}</P></P>
            ))}
          </Box>
        ) : null}
        </>
      ) : (
        <>
          <Box>
            <View style={st.tl}>{TL.map(([t, label], i) => {
              const done = nowAt < 0 || i < nowAt, on = i === nowAt;
              return (
                <View key={label} style={st.tlStep}>
                  <View style={[st.dot, done && { backgroundColor: C.win, borderColor: C.win }, on && { backgroundColor: C.accent, borderColor: C.accent }]} />
                  <Text style={[st.tlWhen, on && { color: C.fg }]}>{fmt(t).split(',')[0]}</Text>
                  <Text style={[st.tlWhat, on && { color: C.fg }]}>{label}</Text>
                </View>);
            })}</View>
            <View style={st.cd}>
              <Text style={{ color: C.fg, fontSize: 13 }}>{nowAt >= 0 ? TL[nowAt][2] : 'Mecz trwa do ostatniego meczu kolejki'}</Text>
              {nowAt >= 0 && <Text style={st.cdNum}>{left(Date.parse(TL[nowAt][0]) - now)}</Text>}
            </View>
          </Box>
          <Box>
            <Eyebrow>Twój mecz w tej kolejce</Eyebrow>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <P style={{ fontWeight: '700' }}>Ty</P>
              <Score me={mine ? view.duel.home_score : view.duel.away_score} opp={mine ? view.duel.away_score : view.duel.home_score} />
              <P style={{ fontWeight: '700' }}>{oppNick}</P>
            </View>
          </Box>
          <Box>
            <P style={{ fontWeight: '700' }}>1. Skreśl i typuj</P>
            <P muted>
              {step === 'bans' ? `Skreśl rywalowi 2 mecze do ${fmt(r!.bans_deadline)}. ${view.my_bans.length}/2 gotowe.`
                : step === 'wait' ? `Skreślenia odkryjemy ${fmt(r!.bans_reveal)}.`
                : step === 'picks' ? `Wybierz ${PICKS_PER_PLAYER} z 8 meczów do ${fmt(r!.picks_deadline)}. ${view.my_picks.length}/${PICKS_PER_PLAYER} gotowe.`
                : 'Typy zamknięte.'}
            </P>
            <Btn title="Kupon" onPress={() => router.push('/kupon')} ghost />
            <P style={{ fontWeight: '700' }}>2. Zagraj karty</P>
            <P muted>{step !== 'locked' ? `Masz ${view.hand.length} kart na ręce i 90 minut. Karty odkryjecie ${fmt(r!.reveal_at)}.`
              : now < Date.parse(r!.reveal_at) ? `Zagrane karty: ${view.my_plays.length}. Odkrycie ${fmt(r!.reveal_at)}.`
              : `Karty odkryte. Zagrałeś ${view.my_plays.length}.`}</P>
            <Btn title="Ręka" onPress={() => router.push('/reka')} ghost />
            {step === 'locked' && <Btn title="Podsumowanie meczu" onPress={() => router.push(`/mecz/${view.duel.id}`)} />}
          </Box>
        </>
      )}
      {last && (() => {
        const s = mySide(last.d, last.me), res = resultOf(s.me, s.opp);
        return (
          <Box>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Eyebrow>Poprzednia kolejka</Eyebrow>
              <Text style={{ color: { w: C.win, d: C.draw, l: C.loss }[res], fontWeight: '800', fontSize: 12 }}>{RESULT[res]}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <P style={{ fontWeight: '700' }}>Ty</P><Score me={s.me} opp={s.opp} /><P style={{ fontWeight: '700' }}>{last.nick}</P>
            </View>
            <Btn ghost title="Zobacz podsumowanie meczu" onPress={() => router.push(`/mecz/${last.d.id}`)} />
          </Box>);
      })()}
      <Box>
        <P style={{ fontWeight: '700' }}>Rozbuduj talię</P>
        <P muted>Monety dostajesz tylko za mecze H2H: wygrana {COINS.win}, remis {COINS.draw}, porażka {COINS.loss}, plus {COINS.perGoal} za każdego swojego gola.</P>
        <Btn ghost title="Sklep i talia" onPress={() => router.push('/sklep')} />
      </Box>
      <Notice>Gole strzelasz trafionymi typami. Karty dokładają gole, podwajają typy albo kasują gole rywala. Monet nie da się kupić ani wypłacić.</Notice>
    </Screen>
  );
}

const st = StyleSheet.create({
  tl: { flexDirection: 'row' },
  tlStep: { flex: 1, alignItems: 'center', gap: 2 },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: C.line, backgroundColor: C.surface2 },
  tlWhen: { color: C.muted, fontSize: 11.5, fontWeight: '700' },
  tlWhat: { color: C.muted, fontSize: 11, textAlign: 'center' },
  cd: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: C.surface2, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  cdNum: { color: C.accent, fontFamily: F.display, fontSize: 22 },
});
