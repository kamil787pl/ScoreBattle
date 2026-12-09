import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Btn, Card, Coin, H1, Icon, type IconName, P, Score, Screen, Title } from '../../components/ui';
import { MatchList, NextKickoff, Skeleton } from '../../components/states';
import { supabase } from '../../lib/supabase';
import { left } from '../../components/Phase';
import { fmt, useDuel } from '../../lib/useDuel';
import { type DuelRow, RESULT, loadDuels, loadNicks, mySide, resultOf } from '../../lib/history';
import { C, F, R, glow, tint } from '../../lib/theme';
import { BANS_PER_PLAYER, COINS, PICKS_PER_PLAYER } from '../../../supabase/functions/_shared/rules.ts';

/** Ostatni rozliczony mecz gracza (pasek "Poprzednia kolejka"). */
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

/** Liga gracza (czy wystartowała) i monety: do wyjaśnienia, czemu nie masz pojedynku, i paska monet. */
function useMe() {
  const [me, setMe] = useState<{ league: { name: string; started: boolean } | null; coins: number | null }>({ league: null, coins: null });
  useFocusEffect(useCallback(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const [{ data: lg }, { data: p }] = await Promise.all([
        supabase.from('leagues').select('name,started').maybeSingle(),
        supabase.from('profiles').select('coins').eq('id', u.user?.id ?? '').maybeSingle(),
      ]);
      setMe({ league: (lg as { name: string; started: boolean } | null) ?? null, coins: p?.coins ?? null });
    })();
  }, []));
  return me;
}

/** Odliczanie odświeżane co 30 s. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  return now;
}

const Avatar = ({ me }: { me?: boolean }) => (
  <View style={[st.av, me ? st.avMe : st.avOpp]}><Icon name="account-outline" size={30} color={me ? C.accent : C.fg} /></View>
);

export default function Start() {
  const { view, matches, roundNo, oppNick, loading } = useDuel();
  const now = useNow();
  const last = useLastDuel();
  const me = useMe();
  const r = view?.round;
  const step = !r ? '' : now < Date.parse(r.bans_deadline) ? 'bans' : now < Date.parse(r.bans_reveal) ? 'wait' : now < Date.parse(r.picks_deadline) ? 'picks' : 'locked';
  const mine = view && view.duel.home_user !== view.opponent;
  const kicked = r ? now >= Date.parse(r.reveal_at) : false;

  // Jeden główny przycisk = to, co masz zrobić teraz.
  const cta: { title: string; icon: IconName; go: () => void; hint: string } | null = !view || !r ? null
    : step === 'bans' ? { title: `Skreśl mecze: ${view.my_bans.length}/${BANS_PER_PLAYER}`, icon: 'close-circle-outline', go: () => router.navigate('/kupon'), hint: `Zabierz rywalowi ${BANS_PER_PLAYER} mecze z kuponu.` }
    : step === 'wait' ? { title: 'Kupon', icon: 'ticket-outline', go: () => router.navigate('/kupon'), hint: `Skreślenia odkryjemy ${fmt(r.bans_reveal)}.` }
    : step === 'picks' && view.my_picks.length < PICKS_PER_PLAYER ? { title: `Typuj mecze: ${view.my_picks.length}/${PICKS_PER_PLAYER}`, icon: 'ticket-outline', go: () => router.navigate('/kupon'), hint: `Wybierz ${PICKS_PER_PLAYER} z 8 meczów, potem zagraj karty.` }
    : step === 'picks' ? { title: 'Zagraj karty', icon: 'cards-outline', go: () => router.navigate('/reka'), hint: 'Typy gotowe. Masz 90 minut na karty.' }
    : { title: kicked ? 'Mecz na żywo' : 'Zobacz mecz', icon: 'scoreboard-outline', go: () => router.push(`/mecz/${view.duel.id}`), hint: kicked ? 'Gole wpadają z prawdziwych meczów.' : `Karty odkryjecie ${fmt(r.reveal_at)}.` };

  const deadline = !r ? null : step === 'bans' ? [r.bans_deadline, 'do końca skreśleń'] : step === 'wait' ? [r.bans_reveal, 'do odkrycia skreśleń'] : step === 'picks' ? [r.picks_deadline, 'do zamknięcia typów i kart'] : !kicked ? [r.reveal_at, 'do odkrycia kart'] : null;
  const tasks: [string, IconName, boolean, boolean][] = !view ? [] : [
    ['Skreślenia', 'close-circle-outline', step !== 'bans', step === 'bans'],
    ['Typy', 'ticket-outline', step === 'locked' || (step === 'picks' && view.my_picks.length >= PICKS_PER_PLAYER), step === 'picks' && view.my_picks.length < PICKS_PER_PLAYER],
    ['Karty', 'cards-outline', step === 'locked', step === 'picks' && view.my_picks.length >= PICKS_PER_PLAYER],
  ];
  const stars = (view?.hand ?? []).filter((c) => c.position).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

  const [allMatches, setAllMatches] = useState(false);
  const shownMatches = view && !allMatches ? matches.slice(0, 4) : matches;
  // Bez pojedynku: wyjaśnij dlaczego (brak ligi / liga przed startem / pauza w tej kolejce). Mecze PL i tak się odbywają.
  const why = !me.league
    ? { title: 'Nie masz jeszcze ligi', text: 'Pojedynki grasz ze znajomymi w lidze. Mecze Premier League niżej odbywają się normalnie, ale bez ligi nie masz w nich rywala.', cta: 'Załóż ligę albo dołącz' }
    : !me.league.started
      ? { title: 'Liga czeka na start', text: `Liga „${me.league.name}” jeszcze nie wystartowała. Pierwszego rywala dostaniesz w najbliższej kolejce po starcie, który robi admin w zakładce Liga.`, cta: 'Przejdź do ligi' }
      : { title: 'Pauzujesz w tej kolejce', text: `Mecze Premier League się odbywają, ale w tej kolejce nie masz rywala. Przy nieparzystej liczbie graczy jedna osoba pauzuje, a nowi gracze wchodzą od następnego cyklu.`, cta: 'Przejdź do ligi' };

  return (
    <Screen>
      {loading ? <Skeleton kind="start" /> : !view ? (
        <>
          <View style={st.hero}>
            <LinearGradient colors={[tint(0.1), 'transparent']} style={StyleSheet.absoluteFill} />
            <View style={st.line} /><View style={st.circle} />
            <Text style={st.round}>{roundNo ? `Kolejka ${roundNo} · bez Twojego pojedynku` : 'ScoreBattle'}</Text>
            <H1>{why.title}</H1>
            <P muted style={{ textAlign: 'center' }}>{why.text}</P>
            <NextKickoff matches={matches} now={now} />
            <View style={{ alignSelf: 'stretch' }}><Btn icon="trophy-outline" title={why.cta} onPress={() => router.navigate('/liga')} /></View>
          </View>
        </>
      ) : (
        <>
          <View style={st.hero}>
            <LinearGradient colors={[tint(0.12), 'transparent']} style={StyleSheet.absoluteFill} />
            <View style={st.line} /><View style={st.circle} />
            <Text style={st.round}>Kolejka {roundNo} · pojedynek</Text>
            <View style={st.vs}>
              <View style={st.side}><Avatar me /><Text style={st.nick}>Ty</Text></View>
              <Score me={mine ? view.duel.home_score : view.duel.away_score} opp={mine ? view.duel.away_score : view.duel.home_score} />
              <View style={st.side}><Avatar /><Text style={st.nick} numberOfLines={1}>{oppNick}</Text></View>
            </View>
            {deadline ? (
              <View style={st.cd} accessibilityLabel={`Zostało ${left(deadline[0], now)} ${deadline[1]}`}>
                <Text style={[st.led, glow]}>{left(deadline[0], now)}</Text>
                <Text style={st.cdT}>{deadline[1]} · {fmt(deadline[0])}</Text>
              </View>
            ) : <Text style={st.live}>● NA ŻYWO do ostatniego meczu kolejki</Text>}
            <View style={st.tasks}>{tasks.map(([t, icon, done, on]) => (
              <View key={t} style={[st.task, on && st.taskOn]}>
                <Icon name={done ? 'check-bold' : icon} size={15} color={on ? C.accentInk : done ? C.win : C.muted} />
                <Text style={[st.taskT, on && { color: C.accentInk }, done && { color: C.fg }]}>{t}</Text>
              </View>))}
            </View>
            {cta && <View style={{ alignSelf: 'stretch', gap: 8 }}>
              <Btn icon={cta.icon} title={cta.title} onPress={cta.go} />
              <P muted style={{ textAlign: 'center' }}>{cta.hint}</P>
            </View>}
          </View>
        </>
      )}

      {!loading && matches.length > 0 && (
        <View style={st.section}>
          <View style={st.rowHead}>
            <Title icon="soccer">Mecze Premier League</Title>
            {roundNo ? <Text style={st.meta}>kolejka {roundNo}</Text> : null}
          </View>
          <MatchList matches={shownMatches} now={now} />
          {view && matches.length > 4 && (
            <Pressable accessibilityRole="button" onPress={() => setAllMatches(!allMatches)} style={st.more} hitSlop={4}>
              <Text style={st.link}>{allMatches ? 'Zwiń' : `Pokaż wszystkie (${matches.length})`}</Text>
              <Icon name={allMatches ? 'chevron-up' : 'chevron-down'} size={16} color={C.accent} />
            </Pressable>
          )}
        </View>
      )}

      {!loading && stars.length ? (
        <View style={{ gap: 8 }}>
          <View style={st.rowHead}>
            <Title icon="cards-outline">Twój skład</Title>
            <Pressable accessibilityRole="link" onPress={() => router.navigate('/reka')} hitSlop={12}><Text style={st.link}>Wszyscy ({stars.length}) ›</Text></Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 6, paddingRight: 4 }}>
            {stars.map((c) => (
              <View key={c.id} style={{ width: 108 }}>
                <Card code={c.code} name={c.name} kind={c.kind} team={c.team_name} teamId={c.team_id} cost={c.cost} price={c.price} rating={c.rating} position={c.position}
                  goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets} effect={c.team_name ?? undefined} uses={c.uses_left} onPress={() => router.navigate('/reka')} />
              </View>))}
          </ScrollView>
        </View>
      ) : null}

      {!loading && last && (() => {
        const s = mySide(last.d, last.me), res = resultOf(s.me, s.opp), col = { w: C.win, d: C.draw, l: C.loss }[res];
        return (
          <Pressable accessibilityRole="button" accessibilityLabel={`Poprzednia kolejka: ${RESULT[res]} ${s.me}:${s.opp} z ${last.nick}`} onPress={() => router.push(`/mecz/${last.d.id}`)}
            style={({ pressed }) => [st.strip, pressed && { opacity: 0.8 }]}>
            <View style={[st.res, { backgroundColor: col }]}><Text style={st.resT}>{RESULT[res][0]}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={st.stripK}>Poprzednia kolejka</Text>
              <Text style={st.stripV}>Ty <Text style={{ color: col }}>{s.me}:{s.opp}</Text> {last.nick}</Text>
            </View>
            <Icon name="chevron-right" size={22} color={C.muted} />
          </Pressable>);
      })()}

      {!loading && <Pressable accessibilityRole="button" accessibilityLabel={`Monety: ${me.coins ?? 0}. Sklep: wzmocnij skład`} onPress={() => router.push('/sklep')} style={({ pressed }) => [st.strip, pressed && { opacity: 0.8 }]}>
        <View style={st.coinBox}><Coin size={18} /><Text style={st.coinN}>{me.coins ?? '–'}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={st.stripK}>Monety · wzmocnij skład</Text>
          <Text style={st.stripS}>Tylko z meczów: wygrana {COINS.win}, remis {COINS.draw}, porażka {COINS.loss}, +{COINS.perGoal} za gola</Text>
        </View>
        <Icon name="chevron-right" size={22} color={C.muted} />
      </Pressable>}
    </Screen>
  );
}

const st = StyleSheet.create({
  hero: { borderRadius: R.card + 2, borderWidth: 1, borderColor: tint(0.35), backgroundColor: C.surface, overflow: 'hidden', paddingVertical: 18, paddingHorizontal: 14, gap: 12, alignItems: 'center', boxShadow: `0 0 24px ${tint(0.12)}, 0 10px 24px rgba(0,0,0,0.45)` },
  line: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, backgroundColor: 'rgba(255,255,255,0.07)' },
  circle: { position: 'absolute', top: 42, left: '50%', marginLeft: -70, width: 140, height: 140, borderRadius: 70, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' },
  round: { color: C.accent, fontFamily: F.display, fontSize: 14, letterSpacing: 2, textTransform: 'uppercase' },
  vs: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  side: { width: 96, alignItems: 'center', gap: 6 },
  av: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: C.surface2 },
  avMe: { borderColor: C.accent, boxShadow: `0 0 16px ${tint(0.45)}` },
  avOpp: { borderColor: C.fg + '99' },
  nick: { color: C.fg, fontFamily: F.display, fontSize: 20, textTransform: 'uppercase', letterSpacing: 0.5 },
  cd: { alignItems: 'center', backgroundColor: 'rgba(4,11,8,0.6)', borderRadius: R.ctl, borderWidth: 1, borderColor: C.line, paddingVertical: 8, paddingHorizontal: 18 },
  led: { color: C.accent, fontFamily: F.num, fontSize: 34, lineHeight: 36 },
  cdT: { color: C.muted, fontSize: 13, fontWeight: '600' },
  live: { color: C.loss, fontFamily: F.display, fontSize: 15, letterSpacing: 1 },
  tasks: { flexDirection: 'row', gap: 6, alignSelf: 'stretch' },
  task: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingVertical: 5 },
  taskOn: { backgroundColor: C.accent, borderColor: C.accent },
  taskT: { color: C.muted, fontSize: 13, fontWeight: '700' },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { color: C.accent, fontWeight: '700', fontSize: 14 },
  meta: { color: C.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  section: { gap: 10, paddingTop: 4 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 44 },
  coinBox: { alignItems: 'center', minWidth: 44 },
  coinN: { color: C.accent, fontFamily: F.num, fontSize: 22, lineHeight: 24 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: R.card, padding: 12, minHeight: 60 },
  res: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  resT: { color: C.accentInk, fontFamily: F.heavy, fontSize: 20 },
  stripK: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '600' },
  stripV: { color: C.fg, fontFamily: F.display, fontSize: 20 },
  stripS: { color: C.fg, fontSize: 13, lineHeight: 18 },
});
