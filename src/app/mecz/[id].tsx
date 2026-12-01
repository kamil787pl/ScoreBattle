import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Box, Btn, Eyebrow, H1, Icon, type IconName, Notice, P, POS_ICON, Screen, TACTIC_ICON } from '../../components/ui';
import { CountUp, Flip, GoalBanner, Overlay, Rise, Roll, Ticker } from '../../components/fx';
import { markSeen, wasSeen } from '../../lib/seen';
import { supabase } from '../../lib/supabase';
import { C, F } from '../../lib/theme';
import type { DuelView, Match } from '../../lib/useDuel';
import { type DuelRow, RESULT, loadNicks, mySide, resultOf } from '../../lib/history';
import { COINS, coinsFor, goalValue, outcomeOf, type LogEntry } from '../../../supabase/functions/_shared/rules.ts';

const DONE = ['FT', 'AET', 'PEN'];
const golText = (n: number) => (n === 1 ? '1 gol' : n > 1 && n < 5 ? `${n} gole` : `${n} goli`);

/** Podsumowanie meczu H2H: wynik, skąd padły gole, typy, karty, nagrody i przebieg (duels.log z settle-round). */
export default function Mecz() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [d, setD] = useState<DuelRow | null>(null);
  const [view, setView] = useState<DuelView | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [me, setMe] = useState('');
  const [oppNick, setOppNick] = useState('Rywal');
  const [err, setErr] = useState('');
  const [show, setShow] = useState<'reveal' | 'summary' | null>(null); // jednorazowe: odsłona rąk / podsumowanie rundy
  const [goal, setGoal] = useState<{ line: string; sub: string } | null>(null);
  const [story, setStory] = useState(0);
  const seenGoals = useRef(new Map<number, number>());

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    setMe(u.user?.id ?? '');
    const { data: duel } = await supabase.from('duels').select('*').eq('id', id).maybeSingle();
    if (!duel) { setErr('Nie ma takiego meczu albo nie grasz w tej lidze.'); return; }
    setD(duel as DuelRow);
    const [{ data: v }, { data: ms }] = await Promise.all([
      supabase.rpc('my_duel', { p_duel: id }),
      supabase.from('matches').select('*').eq('round_id', duel.round_id).order('kickoff'),
    ]);
    setView(v as DuelView); setMatches((ms ?? []) as Match[]);
    if (duel.settled_at) { if (!(await wasSeen(`sum:${id}`))) { setStory(0); setShow('summary'); } }
    else if ((v as DuelView | null)?.opp_plays && !(await wasSeen(`rev:${id}`))) setShow('reveal');
    const codes = [...new Set(((duel.log ?? []) as LogEntry[]).map((e) => e.code).filter(Boolean))] as string[];
    if (codes.length) {
      const { data: cat } = await supabase.from('card_catalog').select('code,name').in('code', codes);
      setNames(new Map((cat ?? []).map((c) => [c.code as string, c.name as string])));
    }
    const nick = (await loadNicks([(v as DuelView).opponent])).get((v as DuelView).opponent);
    if (nick) setOppNick(nick);
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Na żywo: co minutę pobieramy wyniki meczów kolejki (serwer odświeża je z API co kilka minut).
  useFocusEffect(useCallback(() => {
    if (!d || d.settled_at) return;
    const t = setInterval(async () => {
      const { data } = await supabase.from('matches').select('*').eq('round_id', d.round_id).order('kickoff');
      if (data) setMatches(data as Match[]);
    }, 60_000);
    return () => clearInterval(t);
  }, [d]));

  // GOL!, gdy padnie bramka w meczu z Twojego kuponu albo w meczu drużyny Twojego zagranego piłkarza.
  useEffect(() => {
    if (!view) return;
    const picks = new Set(view.my_picks.map((p) => p.match_id));
    const teams = new Set(view.my_plays.map((p) => view.hand.find((h) => h.id === p.card_id)?.team_id).filter((x) => x != null));
    for (const x of matches) {
      const g = (x.home_goals ?? 0) + (x.away_goals ?? 0), was = seenGoals.current.get(x.id);
      seenGoals.current.set(x.id, g);
      if (was == null || g <= was) continue;
      const pick = picks.has(x.id), card = teams.has(x.home_team_id) || teams.has(x.away_team_id);
      if (pick || card) setGoal({ line: `${x.home} ${x.home_goals}:${x.away_goals} ${x.away}`, sub: pick ? 'Mecz z Twojego kuponu' : 'Gra tu Twój piłkarz z ręki' });
    }
  }, [matches, view]);
  const endGoal = useCallback(() => setGoal(null), []);

  const back = <Btn ghost icon="arrow-left" title="Wróć" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
  if (err) return <Screen>{back}<P muted>{err}</P></Screen>;
  if (!d || !view) return <Screen>{back}<P muted>Ładuję…</P></Screen>;

  const s = mySide(d, me), settled = !!d.settled_at, log = d.log ?? [];
  const mine = (e: LogEntry) => e.side === s.side;
  const sum = (f: (e: LogEntry) => boolean) => log.filter(f).reduce((a, e) => a + e.delta, 0);
  const res = resultOf(s.me, s.opp), rc = { w: C.win, d: C.draw, l: C.loss }[res];
  const m = (mid?: number) => matches.find((x) => x.id === mid);
  const mName = (mid?: number) => { const x = m(mid); return x ? `${x.home} – ${x.away}` : ''; };
  const cardName = (code?: string) => (code && names.get(code)) || code || '';

  // Skąd padły gole: z typów, z kart, skasowane rywalowi
  const rows: [string, number, number][] = [
    ['z typów', sum((e) => mine(e) && e.src === 'typ'), sum((e) => !mine(e) && e.src === 'typ')],
    ['z kart', sum((e) => mine(e) && e.src === 'card'), sum((e) => !mine(e) && e.src === 'card')],
    ['skasowane rywalowi', -sum((e) => mine(e) && e.src === 'cancel'), -sum((e) => !mine(e) && e.src === 'cancel')],
  ];
  const mx = Math.max(1, ...rows.flatMap(([, a, b]) => [a, b]));

  // Karta meczu: moja karta, która dała najwięcej (gole + skasowane gole rywala)
  const val = new Map<string, number>();
  log.filter((e) => mine(e) && e.code).forEach((e) => val.set(e.code!, (val.get(e.code!) ?? 0) + Math.abs(e.delta)));
  const best = [...val].sort((a, b) => b[1] - a[1])[0];

  const typs = view.my_picks.map((p) => {
    const x = m(p.match_id), done = x && DONE.includes(x.status) && x.home_goals != null;
    const odds = x ? Number([x.odds_home, x.odds_draw, x.odds_away][p.outcome]) || 0 : 0;
    const hit = done ? outcomeOf({ id: x.id, homeTeamId: 0, awayTeamId: 0, homeGoals: x.home_goals!, awayGoals: x.away_goals!, goals: [], bookedPlayerIds: [] }) === p.outcome : null;
    return { label: `${mName(p.match_id)}: ${p.outcome === 1 ? 'remis' : p.outcome === 0 ? x?.home : x?.away}`, hit, goals: goalValue(odds) };
  });

  const cards = view.my_plays.map((p) => {
    const c = view.hand.find((h) => h.id === p.card_id), es = log.filter((e) => mine(e) && e.code === c?.code);
    const g = es.filter((e) => e.delta > 0).reduce((a, e) => a + e.delta, 0), sh = es.filter((e) => e.delta < 0).length;
    return { name: c?.name ?? 'karta', where: mName(p.match_id ?? undefined), tag: !settled ? 'czeka' : g ? `+${golText(g)}` : sh ? `−${sh} rywalowi` : es.some((e) => e.code === 'pressing') ? 'wyłączyła taktyki' : 'nic nie dała', good: g > 0 || sh > 0 };
  });

  const coins = coinsFor(s.me, s.opp), base = coins - COINS.perGoal * s.me;
  const who = (e: LogEntry) => (mine(e) ? 'Ty' : oppNick);
  const what = (e: LogEntry) => e.src === 'typ' ? `typ trafiony · ${mName(e.matchId)}`
    : e.src === 'cancel' ? `${cardName(e.code)}: kasuje gola · ${mName(e.matchId)}`
    : `${cardName(e.code)}${e.code === 'pewniak' ? ' (typ ×2)' : ''} · ${mName(e.matchId)}`;
  const share = () => Share.share({ message: `ScoreBattle: ${RESULT[res].toLowerCase()} ${s.me}:${s.opp} z ${oppNick}. Typy ${typs.filter((t) => t.hit).length}/${typs.length}.` }).catch(() => {});

  // Odsłona rąk: Twoje zagrane karty i karty rywala (rywal: tylko nazwy).
  const mineCards = view.my_plays.map((p) => view.hand.find((h) => h.id === p.card_id)).filter((c) => c != null);
  const myTiles = mineCards.map((c) => ({ name: c.name, icon: TACTIC_ICON[c.code] ?? POS_ICON[c.position ?? ''] ?? 'account', mine: true }));
  const oppTiles = (view.opp_plays ?? []).map((p) => ({ name: p.name, icon: TACTIC_ICON[p.name.toLowerCase()] ?? 'account', mine: false }));
  const oppPress = oppTiles.some((t) => t.name.toLowerCase() === 'pressing'), myPress = mineCards.some((c) => c.code === 'pressing');
  const notes = [oppPress && 'Pressing rywala: Twoje taktyki w tej kolejce nie działają.', myPress && 'Twój Pressing: taktyki rywala w tej kolejce nie działają.'].filter((x) => !!x) as string[];
  const closeReveal = () => { markSeen(`rev:${id}`); setShow(null); };
  const closeSummary = () => { markSeen(`sum:${id}`); setShow(null); };
  const live = settled ? [] : matches.filter((x) => x.home_goals != null && x.status !== 'NS')
    .map((x) => `${x.home} ${x.home_goals}:${x.away_goals} ${x.away}${x.status === 'HT' ? ' (przerwa)' : DONE.includes(x.status) ? ' (koniec)' : ''}`);

  return (
    <Screen>
      {back}
      <Eyebrow icon="calendar-blank-outline">Kolejka {view.round.number}{settled ? ' · rozliczona' : ' · trwa'}</Eyebrow>
      <H1>Ty vs {oppNick}</H1>
      <View style={[st.hero, { borderColor: settled ? rc : C.line }]}>
        <Roll style={[st.big, { color: settled ? rc : C.muted }]} value={settled ? `${s.me}:${s.opp}` : 'VS'} />
        <Text style={[st.lbl, { color: settled ? rc : C.muted }]}>{settled ? `${RESULT[res]} · ${res === 'w' ? '+3' : res === 'd' ? '+1' : '0'} PKT` : 'WYNIK PO OSTATNIM MECZU KOLEJKI'}</Text>
      </View>
      {live.length > 0 && <Ticker text={live.join('   ·   ')} />}
      {goal && <GoalBanner line={goal.line} sub={goal.sub} onDone={endGoal} />}
      {show === 'reveal' && <Overlay onClose={closeReveal}>
        <Text style={st.ovH}>Karty odkryte</Text>
        <Text style={st.side}>{oppNick}</Text>
        <View style={st.tiles}>{oppTiles.length ? oppTiles.map((t, i) => <Flip key={i} delay={400 + i * 2 * 380} style={st.tileW}><Tile {...t} /></Flip>) : <P muted>Bez kart.</P>}</View>
        <Text style={[st.side, { color: C.accent }]}>Ty</Text>
        <View style={st.tiles}>{myTiles.length ? myTiles.map((t, i) => <Flip key={i} delay={400 + (i * 2 + 1) * 380} style={st.tileW}><Tile {...t} /></Flip>) : <P muted>Bez kart.</P>}</View>
        {notes.map((n, i) => <Rise key={n} delay={600 + (oppTiles.length + myTiles.length) * 380 + i * 200}><Text style={st.note}>{n}</Text></Rise>)}
        <Btn icon="check-bold" title="Do meczu" onPress={closeReveal} />
      </Overlay>}
      {show === 'summary' && <Overlay onClose={closeSummary}>
        <View style={st.bars}>{[0, 1, 2].map((i) => <View key={i} style={[st.barS, i <= story && { backgroundColor: C.accent }]} />)}</View>
        <Pressable accessibilityRole="button" accessibilityLabel="Dalej" onPress={() => setStory(Math.min(2, story + 1))} style={st.story}>
          <Rise key={story} style={{ alignItems: 'center', gap: 6 }}>
            {story === 0 ? <>
              <Text style={st.ovSub}>Kolejka {view.round.number} · Ty vs {oppNick}</Text>
              <Text style={[st.huge, { color: rc }]}>{s.me}:{s.opp}</Text>
              <Text style={[st.lbl, { color: rc }]}>{RESULT[res]} · {res === 'w' ? '+3' : res === 'd' ? '+1' : '0'} PKT</Text>
            </> : story === 1 ? <>
              <Text style={st.ovSub}>Monety za mecz</Text>
              <CountUp to={coins} prefix="+" style={[st.huge, { color: C.accent }]} />
              <Text style={st.ovSub}>{res === 'w' ? 'wygrana' : res === 'd' ? 'remis' : 'za udział'} {base} + gole {COINS.perGoal * s.me}</Text>
            </> : <>
              <Text style={st.ovSub}>{best ? 'Karta meczu' : 'Twoje typy'}</Text>
              <Text style={[st.huge, { fontSize: best ? 52 : 96, lineHeight: best ? 56 : 96 }]}>{best ? cardName(best[0]) : `${typs.filter((t) => t.hit).length}/${typs.length}`}</Text>
              <Text style={st.ovSub}>{best ? `dała Ci ${golText(best[1])} przewagi` : 'trafionych typów'}</Text>
            </>}
          </Rise>
          {story < 2 && <Text style={st.ovSub}>Stuknij, żeby dalej</Text>}
        </Pressable>
        {story === 2 && <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Btn ghost icon="share-variant-outline" title="Udostępnij" onPress={share} /></View>
          <View style={{ flex: 1 }}><Btn icon="check-bold" title="Gotowe" onPress={closeSummary} /></View>
        </View>}
      </Overlay>}

      {settled && <Box>
        <Eyebrow icon="soccer">Skąd padły gole</Eyebrow>
        <View style={st.cmp}><Text style={[st.n, { color: C.muted, fontSize: 12 }]}>Ty</Text><View style={{ flex: 1 }} /><Text style={st.l} /><View style={{ flex: 1 }} /><Text style={[st.n, { color: C.muted, fontSize: 12 }]} numberOfLines={1}>{oppNick}</Text></View>
        {rows.map(([l, a, b]) => (
          <View key={l} style={st.cmp}>
            <Text style={st.n}>{a}</Text>
            <View style={[st.bar, { alignItems: 'flex-end' }]}><View style={[st.fill, { width: `${(a / mx) * 100}%`, backgroundColor: C.accent }]} /></View>
            <Text style={st.l}>{l}</Text>
            <View style={st.bar}><View style={[st.fill, { width: `${(b / mx) * 100}%`, backgroundColor: C.loss }]} /></View>
            <Text style={st.n}>{b}</Text>
          </View>
        ))}
      </Box>}

      {settled && best && <Box>
        <Eyebrow icon="star-outline">Karta meczu</Eyebrow>
        <Text style={st.mvp}>{cardName(best[0])}</Text>
        <P>Dała Ci <Text style={{ color: C.accent, fontWeight: '700' }}>{golText(best[1])}</Text> przewagi.</P>
      </Box>}

      <Box>
        <Eyebrow icon="ticket-outline">Twoje typy · {typs.filter((t) => t.hit).length}/{typs.length} trafione</Eyebrow>
        <View style={st.tags}>{typs.map((t) => (
          <Text key={t.label} style={[st.tag, t.hit ? st.good : t.hit === false ? st.bad : st.neutral]}>
            {t.hit ? '✓' : t.hit === false ? '✕' : '·'} {t.label}{t.hit ? ` · +${t.goals}` : ''}
          </Text>))}
          {!typs.length && <P muted>Nie typowałeś w tej kolejce.</P>}
        </View>
      </Box>

      <Box>
        <Eyebrow icon="cards-outline">Twoje karty</Eyebrow>
        {cards.length ? cards.map((c, i) => (
          <View key={i} style={st.row}>
            <View style={{ flex: 1 }}><P style={{ fontWeight: '700' }}>{c.name}</P>{c.where ? <P muted style={{ fontSize: 12 }}>{c.where}</P> : null}</View>
            <Text style={[st.tag, c.good ? st.good : st.neutral]}>{c.tag}</Text>
          </View>)) : <P muted>Nie zagrałeś kart.</P>}
        {view.opp_plays && <P muted>Karty rywala ({oppNick}): {view.opp_plays.map((p) => p.name).join(', ') || 'bez kart'}.</P>}
      </Box>

      {settled && <Box>
        <Eyebrow icon="circle-multiple">Nagrody</Eyebrow>
        <View style={st.pay}><P>{res === 'w' ? 'Wygrana' : res === 'd' ? 'Remis' : 'Za udział'}</P><P>{base}</P></View>
        <View style={st.pay}><P>Gole · {COINS.perGoal} × {s.me}</P><P>{COINS.perGoal * s.me}</P></View>
        <View style={[st.pay, { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6 }]}><P style={{ fontWeight: '800', color: C.accent }}>Razem monet</P><P style={{ fontWeight: '800', color: C.accent }}>+{coins}</P></View>
      </Box>}

      {settled && log.length > 0 && <Box>
        <Eyebrow icon="format-list-bulleted">Przebieg</Eyebrow>
        {log.map((e, i) => (
          <View key={i} style={st.row}>
            <View style={{ flex: 1 }}><P style={{ fontWeight: '700' }}>{who(e)}</P><P muted style={{ fontSize: 12 }}>{what(e)}</P></View>
            <Text style={[st.eff, { color: mine(e) ? C.accent : C.loss }]}>{e.delta > 0 ? `+${e.delta}` : e.delta === 0 ? 'taktyki off' : mine(e) ? '−1 rywalowi' : '−1 Tobie'}</Text>
          </View>))}
      </Box>}

      {settled ? <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}><Btn ghost icon="share-variant-outline" title="Udostępnij wynik" onPress={share} /></View>
        <View style={{ flex: 1 }}><Btn icon="storefront-outline" title="Do sklepu" onPress={() => router.push('/sklep')} /></View>
      </View> : <Notice>Wynik, gole z kart i monety pojawią się, gdy serwer rozliczy kolejkę (ok. 4 h po ostatnim meczu).</Notice>}
    </Screen>
  );
}

const Tile = ({ name, icon, mine }: { name: string; icon: IconName; mine: boolean }) => (
  <View style={[st.tile, { borderColor: mine ? C.accent : C.loss }]}>
    <Icon name={icon} size={24} color={mine ? C.accent : C.loss} />
    <Text style={st.tileT} numberOfLines={2}>{name}</Text>
  </View>
);

const st = StyleSheet.create({
  ovH: { color: C.accent, fontFamily: F.display, fontSize: 40, lineHeight: 42, textAlign: 'center', textTransform: 'uppercase', textShadowColor: 'rgba(255,176,0,0.7)', textShadowRadius: 12 },
  ovSub: { color: C.muted, fontSize: 13, textAlign: 'center' },
  side: { color: C.loss, fontFamily: F.display, fontSize: 22, lineHeight: 24, textTransform: 'uppercase' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tileW: { width: '30%', minHeight: 74 },
  tile: { minHeight: 74, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6, backgroundColor: C.surface, borderWidth: 2,
    borderTopLeftRadius: 16, borderBottomRightRadius: 16, borderTopRightRadius: 4, borderBottomLeftRadius: 4 },
  tileT: { color: C.fg, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  note: { color: C.accent, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  bars: { flexDirection: 'row', gap: 4 },
  barS: { flex: 1, height: 3, borderRadius: 2, backgroundColor: C.line },
  story: { minHeight: 300, justifyContent: 'center', alignItems: 'center', gap: 16, backgroundColor: C.surface, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 20 },
  huge: { color: C.fg, fontFamily: F.display, fontSize: 110, lineHeight: 110, textAlign: 'center', textTransform: 'uppercase' },
  hero: { alignItems: 'center', gap: 4, padding: 16, borderRadius: 14, borderWidth: 2, backgroundColor: C.surface },
  big: { fontFamily: F.display, fontSize: 64, lineHeight: 66 },
  lbl: { fontFamily: F.display, fontSize: 24, letterSpacing: 1.5 },
  cmp: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  n: { width: 34, textAlign: 'center', color: C.fg, fontFamily: F.display, fontSize: 22 },
  l: { width: 96, textAlign: 'center', color: C.muted, fontSize: 12 },
  bar: { flex: 1, height: 8, borderRadius: 4, backgroundColor: C.surface2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  mvp: { color: C.fg, fontFamily: F.display, fontSize: 30, lineHeight: 32, textTransform: 'uppercase' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { fontSize: 12, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  good: { color: C.win, backgroundColor: 'rgba(62,224,106,0.18)' },
  bad: { color: C.loss, backgroundColor: 'rgba(255,71,71,0.18)' },
  neutral: { color: C.muted, backgroundColor: C.surface2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.line },
  eff: { fontFamily: F.display, fontSize: 18 },
  pay: { flexDirection: 'row', justifyContent: 'space-between' },
});
