import { type ReactNode, useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type DimensionValue, type ViewStyle } from 'react-native';
import { Btn, Icon, type IconName } from './ui';
import { left } from './Phase';
import type { Match } from '../lib/useDuel';
import { C, F, R, tint } from '../lib/theme';

/** Pusty stan: ikona w kółku, tytuł, wyjaśnienie i (opcjonalnie) przyciski. Zamiast suchego "brak", żeby nie wyglądało jak błąd. */
export function Empty({ icon, title, children, cta, extra }: {
  icon: IconName; title: string; children: ReactNode;
  cta?: { title: string; icon: IconName; onPress: () => void }; extra?: ReactNode;
}) {
  return (
    <View style={s.empty}>
      <View style={s.ring}><Icon name={icon} size={30} color={C.accent} /></View>
      <Text style={s.title}>{title}</Text>
      <Text style={s.text}>{children}</Text>
      {extra}
      {cta && <View style={{ alignSelf: 'stretch' }}><Btn icon={cta.icon} title={cta.title} onPress={cta.onPress} /></View>}
    </View>
  );
}

/** Pulsujący prostokąt szkieletu. */
function Bone({ w = '100%', h = 14, r = 6, style }: { w?: DimensionValue; h?: number; r?: number; style?: ViewStyle }) {
  return <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: C.surface2 }, style]} />;
}

/** Szkielet ładowania dopasowany do zakładki zamiast "Ładuję…". */
export function Skeleton({ kind }: { kind: 'start' | 'matches' | 'cards' | 'table' | 'list' }) {
  const [a] = useState(() => new Animated.Value(0.45));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(a, { toValue: 0.45, duration: 700, useNativeDriver: true }),
    ]));
    loop.start(); return () => loop.stop();
  }, [a]);
  const rows = (n: number, render: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => render(i));
  const match = (i: number) => (
    <View key={i} style={s.skRow}>
      <Bone w={46} h={22} />
      <View style={{ flex: 1, gap: 6 }}><Bone w="70%" /><Bone w="55%" /></View>
    </View>
  );
  return (
    <Animated.View style={{ opacity: a, gap: 12 }} accessibilityLabel="Ładowanie" accessibilityRole="progressbar">
      {kind === 'start' && <>
        <View style={[s.skBox, { alignItems: 'center', paddingVertical: 22 }]}>
          <Bone w={120} h={12} /><Bone w="60%" h={34} r={8} /><Bone w="80%" /><Bone h={48} r={R.ctl} />
        </View>
        <View style={s.skBox}>{rows(5, match)}</View>
      </>}
      {kind === 'matches' && <>
        <Bone w={140} h={12} /><Bone w="60%" h={32} r={8} />
        {rows(5, (i) => <View key={i} style={s.skBox}>{match(i)}<Bone h={34} r={R.ctl} /></View>)}
      </>}
      {kind === 'cards' && <>
        <Bone w={140} h={12} /><Bone w="55%" h={32} r={8} /><Bone h={44} r={R.ctl} />
        <View style={s.skGrid}>{rows(6, (i) => <View key={i} style={s.skCard}><Bone r={R.ctl} style={{ height: '100%' }} /></View>)}</View>
      </>}
      {kind === 'table' && <>
        <Bone w={160} h={12} /><Bone w="60%" h={32} r={8} /><Bone h={48} r={R.ctl} />
        <View style={s.skBox}>{rows(6, (i) => <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><Bone w={18} /><Bone w="40%" /><View style={{ flex: 1 }} /><Bone w={60} /></View>)}</View>
      </>}
      {kind === 'list' && <>
        <Bone w={140} h={12} /><Bone w="50%" h={32} r={8} />
        <View style={s.skGrid}>{rows(4, (i) => <View key={i} style={[s.skBox, { width: '48%', flexGrow: 1 }]}><Bone w="50%" h={26} /><Bone w="70%" h={10} /></View>)}</View>
      </>}
    </Animated.View>
  );
}

/** Album składu: karty piłkarzy w siatce po 3, dopełnione pustymi miejscami w kształcie karty do `max`. */
export function CardSlots({ cards, max, onEmpty }: { cards: ReactNode[]; max: number; onEmpty?: () => void }) {
  return (
    <View style={s.album}>
      {cards.map((c, i) => <View key={i} style={s.cell}>{c}</View>)}
      {Array.from({ length: Math.max(0, max - cards.length) }, (_, i) => (
        <View key={`e${i}`} style={s.cell}>
          <Pressable style={s.slot} disabled={!onEmpty} onPress={onEmpty} accessibilityRole={onEmpty ? 'button' : undefined} accessibilityLabel="Wolne miejsce: kup piłkarza">
            <Icon name="plus" size={22} color={tint(0.7)} />
            <Text style={s.slotT}>Wolne</Text>
          </Pressable>
        </View>))}
    </View>
  );
}

const DONE = ['FT', 'AET', 'PEN'];
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });

/** Status meczu do listy: wynik końcowy, na żywo albo godzina. */
export function matchStatus(m: Match, now: number) {
  const done = DONE.includes(m.status) && m.home_goals != null;
  const live = !done && Date.parse(m.kickoff) <= now;
  return { done, live, label: done ? 'koniec' : live ? 'na żywo' : 'przed meczem' }; // przed meczem: sama godzina, bez etykiety
}

/** Najbliższy mecz kolejki, który jeszcze się nie zaczął. */
export const nextMatch = (matches: Match[], now: number) => matches.filter((m) => Date.parse(m.kickoff) > now).sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff))[0];

/** Odliczanie do najbliższego meczu kolejki. */
export function NextKickoff({ matches, now }: { matches: Match[]; now: number }) {
  const m = nextMatch(matches, now);
  if (!m) return null;
  return (
    <View style={s.cd} accessibilityLabel={`Najbliższy mecz za ${left(m.kickoff, now)}: ${m.home} – ${m.away}`}>
      <Text style={s.cdK}>Najbliższy mecz za</Text>
      <Text style={s.led}>{left(m.kickoff, now)}</Text>
      <Text style={s.cdT}>{m.home} – {m.away} · {dayOf(m.kickoff)}, {hhmm(m.kickoff)}</Text>
    </View>
  );
}

/** Lista meczów Premier League: dzień, godzina albo wynik, drużyny i status. Lekka, bez osobnej karty na każdy mecz. */
export function MatchList({ matches, now }: { matches: Match[]; now: number }) {
  const days = [...new Set(matches.map((m) => dayOf(m.kickoff)))];
  return (
    <View style={{ gap: 12 }}>
      {days.map((d) => (
        <View key={d} style={{ gap: 2 }}>
          <View style={s.day}><Icon name="calendar-blank-outline" size={13} color={C.accent} /><Text style={s.dayT}>{d}</Text><View style={s.dayLine} /></View>
          {matches.filter((m) => dayOf(m.kickoff) === d).map((m) => {
            const st = matchStatus(m, now);
            return (
              <View key={m.id} style={s.mRow} accessibilityLabel={`${m.home} – ${m.away}, ${st.done || (st.live && m.home_goals != null) ? `${m.home_goals}:${m.away_goals}` : hhmm(m.kickoff)}, ${st.label}`}>
                <Text style={[s.mTime, st.live && { color: C.win }]}>{(st.done || st.live) && m.home_goals != null ? `${m.home_goals}:${m.away_goals}` : hhmm(m.kickoff)}</Text>
                <Text style={s.mTeams}>{m.home} <Text style={{ color: C.muted }}>–</Text> {m.away}</Text>
                {st.done || st.live ? <Text style={[s.mSt, st.live && { color: C.win, borderColor: C.win }]}>{st.live ? '● ' : ''}{st.label}</Text> : null}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  album: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '33.33%', padding: 3 },
  slot: { width: '100%', aspectRatio: 0.72, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: tint(0.45), backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center', gap: 4 },
  slotT: { color: C.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  empty: { alignItems: 'center', gap: 10, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: R.card, paddingVertical: 22, paddingHorizontal: 16 },
  ring: { width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderColor: tint(0.5), backgroundColor: tint(0.08), alignItems: 'center', justifyContent: 'center' },
  title: { color: C.fg, fontFamily: F.display, fontSize: 24, lineHeight: 27, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.5 },
  text: { color: C.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  skBox: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: R.card, padding: 14, gap: 12 },
  skRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  skGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skCard: { width: '31%', flexGrow: 1, aspectRatio: 0.72 },
  cd: { alignItems: 'center', alignSelf: 'stretch', backgroundColor: 'rgba(4,11,8,0.6)', borderRadius: R.ctl, borderWidth: 1, borderColor: C.line, paddingVertical: 8, paddingHorizontal: 12 },
  cdK: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  led: { color: C.accent, fontFamily: F.num, fontSize: 32, lineHeight: 34, textShadowColor: tint(0.55), textShadowRadius: 10 },
  cdT: { color: C.fg, fontSize: 13, textAlign: 'center' },
  day: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  dayT: { color: C.fg, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  dayLine: { flex: 1, height: 1, backgroundColor: C.line },
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  mTime: { width: 44, color: C.accent, fontFamily: F.display, fontSize: 18, lineHeight: 20 },
  mTeams: { flex: 1, color: C.fg, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  mSt: { color: C.muted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
});
