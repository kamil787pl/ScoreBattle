import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Box, Btn, Eyebrow, H1, Notice, P, Screen } from '../../components/ui';
import { showTutorial } from '../../components/Tutorial';
import { Empty, Skeleton } from '../../components/states';
import { supabase } from '../../lib/supabase';
import { C, F, R } from '../../lib/theme';
import { type DuelRow, loadDuels, loadNicks, mySide, resultOf } from '../../lib/history';
import { DECK_SIZE, coinsFor } from '../../../supabase/functions/_shared/rules.ts';

interface Stats {
  since: string; picks: number; hits: number; risky: number; risky_hits: number; risky_round: number; streak: number;
  outcomes: [number, number, number]; plays: Record<string, number>; tactics: number; players_owned: number; earned: number; spent: number;
}
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
const MONTHS = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];

/** Profil: bilans sezonu, typy, skąd gole, najlepsze karty, bilans ze znajomymi, osiągnięcia, monety. Wszystko z rozliczonych pojedynków (my_stats + duels). */
export default function Profil() {
  const [me, setMe] = useState('');
  const [nick, setNick] = useState('');
  const [coins, setCoins] = useState(0);
  const [duels, setDuels] = useState<DuelRow[]>([]);
  const [nicks, setNicks] = useState<Map<string, string>>(new Map());
  const [cards, setCards] = useState<Map<string, string>>(new Map());
  const [stats, setStats] = useState<Stats | null>(null);
  const [league, setLeague] = useState('');
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(useCallback(() => {
    (async () => {
      const { me: id, duels: all } = await loadDuels();
      const mine = all.filter((d) => d.settled_at && (d.home_user === id || d.away_user === id));
      const { data: p } = await supabase.from('profiles').select('nick,coins').eq('id', id).maybeSingle();
      setMe(id); setNick(p?.nick ?? ''); setCoins(p?.coins ?? 0); setDuels(mine);
      setNicks(await loadNicks(mine.map((d) => mySide(d, id).oppId)));
      const [{ data: s }, { data: lg }] = await Promise.all([supabase.rpc('my_stats'), supabase.from('leagues').select('id,name').maybeSingle()]);
      setStats(s as Stats | null);
      if (lg) {
        const { data: t } = await supabase.rpc('league_table', { p_league: lg.id });
        const place = ((t ?? []) as { user_id: string }[]).findIndex((r) => r.user_id === id) + 1;
        setLeague(`Liga „${lg.name}”${place ? ` · ${place}. miejsce` : ''}`);
      }
      const codes = [...new Set([...mine.flatMap((d) => (d.log ?? []).map((e) => e.code)), ...Object.keys((s as Stats | null)?.plays ?? {})].filter(Boolean))] as string[];
      if (codes.length) {
        const { data: cat } = await supabase.from('card_catalog').select('code,name').in('code', codes);
        setCards(new Map((cat ?? []).map((c) => [c.code as string, c.name as string])));
      }
      setLoaded(true);
    })();
  }, []));

  const rows = duels.map((d) => ({ d, ...mySide(d, me) }));
  const res = rows.map((r) => resultOf(r.me, r.opp));
  const W = res.filter((x) => x === 'w').length, D = res.filter((x) => x === 'd').length, L = res.length - W - D;
  const gf = rows.reduce((a, r) => a + r.me, 0), ga = rows.reduce((a, r) => a + r.opp, 0);
  const myLog = rows.flatMap((r) => (r.d.log ?? []).filter((e) => e.side === r.side));
  const src: [string, number, string][] = [
    ['Z typów', myLog.filter((e) => e.src === 'typ').reduce((a, e) => a + e.delta, 0), C.accent],
    ['Z kart', myLog.filter((e) => e.src === 'card').reduce((a, e) => a + e.delta, 0), C.mid],
    ['Skasowane rywalom', myLog.filter((e) => e.src === 'cancel').length, C.def],
  ];
  const best = new Map<string, number>();
  myLog.filter((e) => e.code).forEach((e) => best.set(e.code!, (best.get(e.code!) ?? 0) + Math.abs(e.delta)));
  const h2h = new Map<string, [number, number, number]>();
  rows.forEach((r, i) => { const t = h2h.get(r.oppId) ?? [0, 0, 0]; t['wdl'.indexOf(res[i])]++; h2h.set(r.oppId, t); });
  const earned = stats?.earned ?? rows.reduce((a, r) => a + coinsFor(r.me, r.opp), 0);
  // Najlepsze karty: gole i skasowane gole z przebiegu + ile razy zagrana. Karty zagrane bez efektu też są na liście.
  Object.keys(stats?.plays ?? {}).forEach((c) => best.has(c) || best.set(c, 0));
  let run = 0, bestRun = 0;
  res.forEach((x) => { run = x === 'w' ? run + 1 : 0; bestRun = Math.max(bestRun, run); });
  const sniper = Math.max(0, ...myLog.filter((e) => e.src === 'card' && e.code?.startsWith('p:')).reduce((m, e) => m.set(e.code!, (m.get(e.code!) ?? 0) + e.delta), new Map<string, number>()).values());
  const ach: [string, string, boolean][] = stats ? [
    ['Snajper', `5 goli z jednej karty piłkarza (najlepsza: ${sniper})`, sniper >= 5],
    ['Ryzykant', `2 trafione typy z kursem 3.50+ w jednej kolejce`, stats.risky_round >= 2],
    ['Czyste konto', 'Pojedynek bez straconego gola', rows.some((r) => r.opp === 0)],
    ['Seria', `3 wygrane z rzędu (najlepsza: ${bestRun})`, bestRun >= 3],
    ['Pełny skład', `${DECK_SIZE} piłkarzy (masz ${stats.players_owned})`, stats.players_owned >= DECK_SIZE],
  ] : [];
  const o = stats?.outcomes ?? [0, 0, 0], top = o.indexOf(Math.max(...o));
  const since = stats ? new Date(stats.since) : null;
  const mx = Math.max(1, ...rows.flatMap((r) => [r.me, r.opp]));
  const tile = (v: string | number, l: string) => <View style={st.tile}><Text style={st.tileV}>{v}</Text><Text style={st.tileL}>{l}</Text></View>;

  if (!loaded) return <Screen back><Skeleton kind="list" /></Screen>;
  return (
    <Screen back>
      <Eyebrow icon="account-outline">Twój profil</Eyebrow>
      <H1>{nick || 'Ty'}</H1>
      {since && <P muted>{[league, `gra od ${since.getDate()} ${MONTHS[since.getMonth()]} ${since.getFullYear()}`].filter(Boolean).join(' · ')}</P>}
      {rows.length === 0 ? (
        <Empty icon="chart-bar" title="Statystyki po pierwszej kolejce" cta={{ title: 'Przejdź do kuponu', icon: 'ticket-outline', onPress: () => router.navigate('/kupon') }}>
          Mecze, bilans, punkty, skuteczność typów i najlepsze karty policzymy, gdy rozliczymy Twój pierwszy pojedynek. Rozliczenie przychodzi kilka godzin po ostatnim meczu kolejki.
        </Empty>
      ) : <View style={st.tiles}>{tile(rows.length, 'mecze')}{tile(`${W}-${D}-${L}`, 'bilans Z-R-P')}{tile(`${gf}:${ga}`, 'bramki')}{tile(W * 3 + D, 'punkty')}</View>}

      {rows.length > 0 && <Box>
        <Eyebrow icon="chart-bar">Gole w kolejkach · Ty i rywal</Eyebrow>
        <View style={st.bars}>{rows.map((r, i) => (
          <View key={r.d.id} style={st.col}>
            <View style={st.pair}>
              <View style={[st.barI, { height: `${(r.me / mx) * 100}%`, backgroundColor: C.accent }]} />
              <View style={[st.barI, { height: `${(r.opp / mx) * 100}%`, backgroundColor: C.draw }]} />
            </View>
            <Text style={{ fontSize: 10, fontWeight: '700', color: { w: C.win, d: C.draw, l: C.loss }[res[i]] }}>{r.me}:{r.opp}</Text>
          </View>))}</View>
      </Box>}

      {!!stats?.picks && <Box>
        <Eyebrow icon="ticket-outline">Typy</Eyebrow>
        <View style={st.tiles}>
          {tile(pct(stats.hits, stats.picks), `trafione (${stats.hits} z ${stats.picks})`)}
          {tile(pct(stats.risky_hits, stats.risky), `ryzykowne 3.50+ (${stats.risky_hits} z ${stats.risky})`)}
          {tile(stats.streak, 'najdłuższa seria trafień')}
          {tile(['1', 'X', '2'][top], `najczęstszy typ (${pct(o[top], stats.picks)})`)}
        </View>
      </Box>}

      {rows.length > 0 && <Box>
        <Eyebrow icon="soccer">Skąd Twoje gole</Eyebrow>
        {src.map(([l, v, c]) => (
          <View key={l} style={st.line}><View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><View style={[st.sw, { backgroundColor: c }]} /><P>{l}</P></View><P style={{ fontWeight: '700' }}>{v}</P></View>))}
      </Box>}

      {best.size > 0 && <Box>
        <Eyebrow icon="star-outline">Najlepsze karty</Eyebrow>
        {[...best].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([code, v]) => (
          <View key={code} style={st.line}><P><Text style={{ fontWeight: '700' }}>{cards.get(code) ?? code}</Text>{stats?.plays[code] ? <Text style={{ color: C.muted }}>  zagrana {stats.plays[code]}×</Text> : null}</P><P>{v} {v === 1 ? 'gol' : v > 1 && v < 5 ? 'gole' : 'goli'} przewagi</P></View>))}
        {!!stats && <View style={[st.line, st.sep]}><P muted>Zużyte taktyki</P><P muted>{stats.tactics}</P></View>}
      </Box>}

      {h2h.size > 0 && <Box>
        <Eyebrow icon="account-group-outline">Bilans ze znajomymi · Z-R-P</Eyebrow>
        {[...h2h].map(([id, [w, d, l]]) => (
          <View key={id} style={st.line}><P>{nicks.get(id) ?? 'gracz'}</P><P style={{ fontWeight: '700' }}>{w}-{d}-{l}</P></View>))}
      </Box>}

      {ach.length > 0 && <Box>
        <Eyebrow icon="trophy-outline">Osiągnięcia</Eyebrow>
        <View style={st.tiles}>{ach.map(([n, d, on]) => (
          <View key={n} style={[st.badge, on && st.badgeOn]}>
            <Text style={[st.badgeN, on && { color: C.accent }]}>{n}</Text><Text style={st.tileL}>{d}</Text>
          </View>))}</View>
      </Box>}

      <Box>
        <Eyebrow icon="circle-multiple">Monety</Eyebrow>
        <View style={st.line}><P>Masz teraz</P><P style={{ fontWeight: '700', color: C.accent }}>{coins}</P></View>
        <View style={st.line}><P>Zarobione w meczach</P><P style={{ fontWeight: '700' }}>{earned}</P></View>
        {!!stats && <View style={st.line}><P>Wydane w Sklepie</P><P style={{ fontWeight: '700' }}>{stats.spent}</P></View>}
      </Box>
      <Notice>Monet nie da się kupić ani wypłacić.</Notice>
      <Btn ghost icon="book-open-variant" title="Jak grać: zasady" onPress={() => router.push('/zasady')} />
      <Btn ghost icon="school-outline" title="Pokaż samouczek jeszcze raz" onPress={() => { showTutorial(); router.navigate('/'); }} />
      <Btn ghost icon="logout" title="Wyloguj" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}

const st = StyleSheet.create({
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '48%', flexGrow: 1, backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: R.card, paddingVertical: 10, paddingHorizontal: 12 },
  tileV: { color: C.accent, fontFamily: F.display, fontSize: 28, lineHeight: 30 },
  tileL: { color: C.muted, fontSize: 13 },
  bars: { flexDirection: 'row', gap: 4, height: 110, alignItems: 'flex-end' },
  col: { flex: 1, maxWidth: 40, height: '100%', alignItems: 'center', gap: 3 },
  pair: { flex: 1, width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2 },
  barI: { width: '40%', minHeight: 2, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sw: { width: 10, height: 10, borderRadius: 3 },
  sep: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 },
  badge: { width: '48%', flexGrow: 1, borderColor: C.line, borderWidth: 1, borderStyle: 'dashed', borderRadius: R.card, padding: 10, opacity: 0.55 },
  badgeOn: { borderStyle: 'solid', borderColor: C.accent, opacity: 1 },
  badgeN: { color: C.fg, fontFamily: F.display, fontSize: 20, lineHeight: 22 },
});
