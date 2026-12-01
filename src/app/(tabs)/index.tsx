import { View } from 'react-native';
import { router } from 'expo-router';
import { Box, Btn, Eyebrow, H1, Notice, P, Score, Screen } from '../../components/ui';
import { fmt, useDuel } from '../../lib/useDuel';
import { supabase } from '../../lib/supabase';

export default function Start() {
  const { view, matches, roundNo, oppNick, loading } = useDuel();
  const now = Date.now();
  const r = view?.round;
  const step = !r ? '' : now < Date.parse(r.bans_deadline) ? 'bans' : now < Date.parse(r.bans_reveal) ? 'wait' : now < Date.parse(r.picks_deadline) ? 'picks' : 'locked';
  const mine = view && view.duel.home_user !== view.opponent;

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
                : step === 'picks' ? `Wybierz 5 z 8 meczów do ${fmt(r!.picks_deadline)}. ${view.my_picks.length}/5 gotowe.`
                : 'Typy zamknięte.'}
            </P>
            <Btn title="Kupon" onPress={() => router.push('/kupon')} ghost />
            <P style={{ fontWeight: '700' }}>2. Zagraj karty</P>
            <P muted>{step !== 'locked' ? `Masz ${view.hand.length} kart na ręce i 90 minut. Karty odkryjecie ${fmt(r!.reveal_at)}.`
              : now < Date.parse(r!.reveal_at) ? `Zagrane karty: ${view.my_plays.length}. Odkrycie ${fmt(r!.reveal_at)}.`
              : `Karty odkryte. Zagrałeś ${view.my_plays.length}.`}</P>
            <Btn title="Ręka" onPress={() => router.push('/reka')} ghost />
          </Box>
        </>
      )}
      <Notice>Gole strzelasz trafionymi typami. Karty dokładają gole, podwajają typy albo kasują gole rywala. Monet nie da się kupić ani wypłacić.</Notice>
      <Btn title="Wyloguj" ghost onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
