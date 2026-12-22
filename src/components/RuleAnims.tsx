import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName, TACTIC_ICON } from './ui';
import { Roll, Rise, run, still } from './fx';
import { C, F, glow, tint } from '../lib/theme';
import { BANS_BEFORE_KICKOFF_H, BANS_PER_PLAYER, MATCHES_PER_ROUND, MINUTES_PER_WEEKEND, PICKS_PER_PLAYER, RISKY_ODDS, cardCost, goalValue, type Position, type Tier } from '../../supabase/functions/_shared/rules.ts';

// Krótkie animacje do ekranu "Jak grać". Każda to pętla kilku kroków; przy "ogranicz ruch" od razu stoi na ostatnim kroku.

/** Licznik kroków 0..n-1 w kółko, co `ms` (ostatni krok trwa dłużej). */
function useLoop(n: number, ms: number) {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (still) return;
    const t = setTimeout(() => setK((k + 1) % n), k === n - 1 ? ms * 2 : ms);
    return () => clearTimeout(t);
  }, [k, n, ms]);
  return still ? n - 1 : k;
}

/** Pasek rosnący od lewej (kreska skreślenia, postęp kolejki). */
function Grow({ to = 1, style }: { to?: number; style: object }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { run(v, to, 420).start(); }, [to, v]);
  return <Animated.View style={[style, { transformOrigin: 'left center', transform: [{ scaleX: v }] }]} />;
}

/** Wskakuje z powiększenia (jak Stamp z fx, ale bez wibracji: animacje tu chodzą w kółko). */
function Pop({ children }: { children: ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { run(v, 1, 320).start(); }, [v]);
  return <Animated.View style={{ opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) }] }}>{children}</Animated.View>;
}

/** Ramka sceny + podpis, który zmienia się z krokiem (stała wysokość, żeby ekran nie skakał). */
const Scene = ({ children, caption, step }: { children: ReactNode; caption: string; step: number }) => (
  <View style={st.scene}>
    {children}
    <Rise key={step} from={6} style={st.capBox}><Text style={st.cap}>{caption}</Text></Rise>
  </View>
);

const Board = ({ me, opp }: { me: number; opp: number }) => (
  <View style={st.board}>
    <Text style={st.side}>TY</Text>
    <Roll style={[st.led, glow]} value={`${me}:${opp}`} />
    <Text style={st.side}>KUBA</Text>
  </View>
);

/** 1. Kolejka: skreślenia → odsłona → typy → karty → mecze → wynik. */
const STAGES: [IconName, string, string][] = [
  ['close-circle-outline', 'Skreślenia', `Do ${BANS_BEFORE_KICKOFF_H} h przed 1. meczem skreślasz rywalowi ${BANS_PER_PLAYER} z ${MATCHES_PER_ROUND} meczów, on Tobie też. Wtedy zamyka się skład.`],
  ['eye-outline', 'Odsłona', 'Skreślenia od razu się odkrywają: widzisz, które mecze Ci zabrano.'],
  ['ticket-outline', 'Typy', `Z meczów, które zostały, typujesz ${PICKS_PER_PLAYER}: 1, X albo 2.`],
  ['cards-outline', 'Karty', `Zagrywasz karty ze składu za ${MINUTES_PER_WEEKEND} minut. Typy i karty do pierwszego gwizdka.`],
  ['whistle', 'Mecze', 'Karty obu graczy się odkrywają, gole wpadają na żywo.'],
  ['trophy-outline', 'Wynik', 'Ok. 4 h po ostatnim meczu: wynik, punkty w tabeli i monety.'],
];
export function AnimRound() {
  const k = useLoop(STAGES.length, 1800);
  return (
    <Scene step={k} caption={STAGES[k][2]}>
      <View style={st.track}>
        <View style={st.rail} />
        <Grow key={k} to={k / (STAGES.length - 1)} style={st.railOn} />
        {STAGES.map(([icon, name], i) => (
          <View key={name} style={st.stage}>
            <View style={[st.dot, i < k && st.dotPast, i === k && st.dotOn]}>
              {i === k ? <Pop><Icon name={icon} size={18} color={C.accentInk} /></Pop>
                : <Icon name={icon} size={16} color={i < k ? C.accent : C.muted} />}
            </View>
            <Text style={[st.stageT, i === k && { color: C.accent }]}>{name}</Text>
          </View>))}
      </View>
    </Scene>
  );
}

/** 2. Skreślenie: szpieg pokazał kartę rywala, skreślasz jej mecz, karta nic nie daje. */
const STRIKE_CAP = [
  'Szpieg pokazał: Kuba ma w składzie Sakę z Arsenalu.',
  'Skreślasz Kubie mecz Arsenalu.',
  'Kuba nie może go typować, a Saka nic mu w nim nie da.',
];
export function AnimStrike() {
  const k = useLoop(STRIKE_CAP.length, 1700);
  return (
    <Scene step={k} caption={STRIKE_CAP[k]}>
      <Text style={st.head}>MECZE KUBY</Text>
      <View style={st.row}>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Text style={[st.match, k >= 1 && { color: C.muted }]}>Arsenal – Chelsea</Text>
          {k >= 1 && <Grow key="x" style={st.strike} />}
        </View>
        <View style={[st.chip, k >= 2 && { opacity: 0.4 }]}>
          <Icon name="soccer" size={13} color={C.fwd} /><Text style={st.chipT}>Saka 88</Text>
        </View>
        <View style={{ width: 34, alignItems: 'center' }}>{k >= 2 && <Pop><Text style={st.zero}>0 pkt</Text></Pop>}</View>
      </View>
      <View style={st.row}><Text style={st.match}>Man City – Brighton</Text></View>
    </Scene>
  );
}

/** 3. Typ zamienia się w gola, gdy przyjdzie wynik. */
const PICKS: { m: string; pick: string; odds: number; res: string; hit: boolean }[] = [
  { m: 'Man City – Brighton', pick: '1', odds: 1.45, res: '3:0', hit: true },
  { m: 'Arsenal – Chelsea', pick: '1', odds: 2.05, res: '1:1', hit: false },
  { m: 'Villa – Newcastle', pick: '2', odds: 3.8, res: '1:2', hit: true },
];
const PICK_CAP = [
  `Typujesz ${PICKS_PER_PLAYER} mecze. Gole przyjdą dopiero z wynikami.`,
  'Trafiony typ = 1 gol.',
  'Pudło nic nie odejmuje.',
  `Trafiony typ z płomieniem (kurs ${RISKY_ODDS.toFixed(2)}+) = 2 gole.`,
];
export function AnimPick() {
  const k = useLoop(PICK_CAP.length, 1700);
  const me = PICKS.slice(0, k).reduce((s, p) => s + (p.hit ? goalValue(p.odds) : 0), 0);
  return (
    <Scene step={k} caption={PICK_CAP[k]}>
      {PICKS.map((p, i) => {
        const done = i < k;
        return (
          <View key={p.m} style={st.row}>
            <Text style={st.match}>{p.m}</Text>
            {p.odds >= RISKY_ODDS && <Icon name="fire" size={14} color={C.fwd} />}
            <View style={[st.pick, done && { backgroundColor: p.hit ? C.win : C.surface2, borderColor: p.hit ? C.win : C.line }]}>
              <Text style={[st.pickT, done && p.hit && { color: C.accentInk }]}>{p.pick}</Text>
            </View>
            <View style={st.res}>{done && <Rise from={8} style={st.resIn}><Text style={[st.resT, { color: C.muted }]}>{p.res}</Text><Text style={[st.gain, !p.hit && { color: C.muted, borderColor: C.line }]}>{p.hit ? `+${goalValue(p.odds)}` : '0'}</Text></Rise>}</View>
          </View>);
      })}
      <Board me={me} opp={0} />
    </Scene>
  );
}

/** 4. Taktyki: przed i po zagraniu. Stuknięcie w taktykę zatrzymuje się na niej. */
const TAG: Record<string, string> = { pewniak: '×2', kontra: '+1', mur: '−1', faul: '0' };
const TACTICS: [code: string, name: string, before: string, after: string, from: [number, number], to: [number, number]][] = [
  ['pewniak', 'Pewniak', 'Twój typ City – Brighton wchodzi: 1 gol.', 'Pewniak na tym meczu: typ liczy się podwójnie.', [1, 0], [2, 0]],
  ['kontra', 'Kontra', 'Kuba typuje 1 w Arsenal – Chelsea, a jest 1:1.', 'Twoja Kontra na tym meczu: jego pudło to Twój gol.', [0, 0], [1, 0]],
  ['mur', 'Mur', 'Kuba trafia typ w Villa – Newcastle: 1 gol.', 'Twój Mur na tym meczu kasuje jego pierwszego gola.', [0, 1], [0, 0]],
  ['faul', 'Faul', 'Napastnik Kuby strzela gola: +2.', 'Faul: jego najlepsza karta piłkarza daje 0.', [0, 2], [0, 0]],
];
export function AnimTactics() {
  const [pin, setPin] = useState<number | null>(null);
  const k = useLoop(TACTICS.length * 2, 1600);
  const t = pin ?? Math.floor(k / 2);
  const after = k % 2 === 1;
  const [code, , before, effect, from, to] = TACTICS[t];
  const [me, opp] = after ? to : from;
  return (
    <Scene step={t * 2 + (after ? 1 : 0)} caption={after ? effect : before}>
      <View style={st.tabs}>
        {TACTICS.map(([code, name], i) => (
          <Pressable key={code} onPress={() => setPin(pin === i ? null : i)} accessibilityRole="button" accessibilityLabel={`Pokaż ${name}`}
            style={[st.tab, i === t && st.tabOn]}>
            <Icon name={TACTIC_ICON[code] ?? 'strategy'} size={15} color={i === t ? C.accentInk : '#7fdcff'} />
            <Text style={[st.tabT, i === t && { color: C.accentInk }]}>{name}</Text>
          </Pressable>))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'stretch' }}>
        <View style={{ flex: 1 }}><Board me={me} opp={opp} /></View>
        <View style={st.tag}>{after && <Pop key={code}><Icon name={TACTIC_ICON[code] ?? 'strategy'} size={16} color="#7fdcff" /><Text style={st.tagT}>{TAG[code]}</Text></Pop>}</View>
      </View>
    </Scene>
  );
}

/** 5. Minuty jako budżet: karty zapełniają 90', ta, która się nie mieści, zostaje w składzie. */
const POS_NAME: Record<Position | 'GK', [string, string]> = { FWD: ['Napastnik', C.fwd], MID: ['Pomocnik', C.mid], DEF: ['Obrońca', C.def], GK: ['Bramkarz', C.gk] };
const TIER_NAME: Record<Tier, string> = { bronze: 'brąz', silver: 'srebro', gold: 'złoto' };
const TRY: [Tier, Position | 'GK'][] = [['gold', 'FWD'], ['silver', 'MID'], ['bronze', 'GK'], ['gold', 'DEF'], ['silver', 'FWD']];
const PLAYS = TRY.map(([tier, pos]) => ({ tier, pos, cost: cardCost(tier, pos) }));
export function AnimMinutes() {
  const k = useLoop(PLAYS.length + 1, 1500);
  const placed: typeof PLAYS = [];
  let used = 0, missed: (typeof PLAYS)[number] | null = null;
  for (const p of PLAYS.slice(0, k)) {
    if (used + p.cost <= MINUTES_PER_WEEKEND) { placed.push(p); used += p.cost; } else missed = p;
  }
  const last = PLAYS[k - 1];
  const left = MINUTES_PER_WEEKEND - used;
  const caption = k === 0 ? `Na kolejkę masz ${MINUTES_PER_WEEKEND} minut. Każda karta kosztuje ich kilka.`
    : last === missed ? `${POS_NAME[last.pos][0]} (${TIER_NAME[last.tier]}) za ${last.cost}' się nie mieści: zostało ${left}'. Zostaje w składzie.`
    : `${POS_NAME[last.pos][0]} (${TIER_NAME[last.tier]}): ${last.cost}'. Zostało ${left}'.`;
  return (
    <Scene step={k} caption={caption}>
      <View style={st.barHead}><Text style={st.head}>MINUTY NA KARTY</Text><Roll style={st.left} value={`${left}'`} /></View>
      <View style={[st.bar, last === missed && { borderColor: C.loss }]}>
        {placed.map((p, i) => (
          <Rise key={i} from={-10} style={[st.seg, { flex: p.cost, backgroundColor: POS_NAME[p.pos][1] }]}><Text style={st.segT}>{p.cost}'</Text></Rise>))}
        {left > 0 && <View style={{ flex: left }} />}
      </View>
    </Scene>
  );
}

const st = StyleSheet.create({
  scene: { backgroundColor: '#050d0a', borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 12, gap: 8 },
  capBox: { minHeight: 40, justifyContent: 'center' },
  cap: { color: C.fg, fontSize: 14, lineHeight: 19, textAlign: 'center' },
  head: { color: C.muted, fontWeight: '800', fontSize: 11, letterSpacing: 1 },
  board: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: '#050505', borderRadius: 10, borderWidth: 1, borderColor: C.line },
  side: { color: C.muted, fontWeight: '800', fontSize: 12, letterSpacing: 1 },
  led: { color: C.accent, fontFamily: F.display, fontSize: 38, lineHeight: 42, textAlign: 'center' },
  track: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4 },
  rail: { position: 'absolute', left: '8%', right: '8%', top: 20, height: 2, backgroundColor: C.line },
  railOn: { position: 'absolute', left: '8%', right: '8%', top: 20, height: 2, backgroundColor: C.accent },
  stage: { flex: 1, alignItems: 'center', gap: 4 },
  dot: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: C.line, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  dotPast: { borderColor: C.accent },
  dotOn: { borderColor: C.accent, backgroundColor: C.accent, shadowColor: C.accent, shadowRadius: 10, shadowOpacity: 0.7 },
  stageT: { color: C.muted, fontFamily: F.displayMed, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34, paddingHorizontal: 8, borderRadius: 8, backgroundColor: C.surface2 },
  match: { color: C.fg, fontSize: 14, fontWeight: '700', flex: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: C.fwd, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  chipT: { color: C.fg, fontSize: 12, fontWeight: '800' },
  zero: { color: C.loss, fontFamily: F.display, fontSize: 16, lineHeight: 18 },
  strike: { position: 'absolute', left: -2, right: 6, top: '50%', marginTop: -1, height: 3, borderRadius: 2, backgroundColor: C.loss },
  pick: { width: 28, height: 24, borderRadius: 6, borderWidth: 1, borderColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  pickT: { color: C.accent, fontFamily: F.display, fontSize: 16, lineHeight: 18 },
  res: { width: 72, alignItems: 'flex-end' },
  resIn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gain: { color: C.win, fontFamily: F.display, fontSize: 15, lineHeight: 18, borderWidth: 1, borderColor: C.win, borderRadius: 5, paddingHorizontal: 4, minWidth: 26, textAlign: 'center' },
  resT: { fontFamily: F.display, fontSize: 16, lineHeight: 18 },
  tabs: { flexDirection: 'row', gap: 6 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 6, borderRadius: 8, backgroundColor: '#1d4e9e' },
  tabOn: { backgroundColor: '#7fdcff' },
  tabT: { color: '#7fdcff', fontSize: 12, fontWeight: '800' },
  tag: { width: 54, borderRadius: 10, borderWidth: 1, borderColor: '#1d4e9e', alignItems: 'center', justifyContent: 'center' },
  tagT: { color: '#7fdcff', fontFamily: F.display, fontSize: 22, lineHeight: 24, textAlign: 'center' },
  barHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  left: { color: C.accent, fontFamily: F.display, fontSize: 22, lineHeight: 26 },
  bar: { flexDirection: 'row', height: 34, borderRadius: 8, borderWidth: 2, borderColor: C.line, backgroundColor: tint(0.05), overflow: 'hidden', gap: 2, padding: 2 },
  seg: { borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  segT: { color: '#06140e', fontFamily: F.display, fontSize: 15, lineHeight: 18 },
});
