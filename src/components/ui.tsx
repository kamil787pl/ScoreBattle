import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle, type TextStyle, type ColorValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { C, F, glow } from '../lib/theme';
import { Roll, buzz } from './fx';

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
/** Ikony z zestawu Material Community (darmowe, w @expo/vector-icons). */
export const Icon = ({ name, size = 18, color = C.fg, style }: { name: IconName; size?: number; color?: ColorValue; style?: TextStyle }) =>
  <MaterialCommunityIcons name={name} size={size} color={color as string} style={style} />;

/** Moneta: bursztynowy krążek jak dioda na tablicy. */
export const Coin = ({ size = 16 }: { size?: number }) => <Icon name="circle-multiple" size={size} color={C.accent} style={glow} />;

// Kropki diod tablicy LED w tle (tylko web; na telefonie zostaje czarne tło).
const LED = (Platform.OS === 'web' ? { backgroundImage: 'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1.3px)', backgroundSize: '7px 7px' } : null) as ViewStyle | null;

/** bare: bez paska z monetami (logowanie, zaproszenie przed logowaniem). */
/** footer: przyklejony pasek na dole (np. koszyk albo licznik minut), widoczny przy przewijaniu. */
/** back: strzałka powrotu przy logo (ekrany spoza zakładek: profil, zasady, mecz). */
export const Screen = ({ children, bare, footer, back }: { children: ReactNode; bare?: boolean; footer?: ReactNode; back?: boolean }) => (
  <SafeAreaView style={[s.screen, LED]} edges={['top']}>
    <ScrollView contentContainerStyle={s.content}>{bare ? null : <TopBar back={back} />}{children}</ScrollView>
    {footer ? <View style={s.footer}><View style={s.footerIn}>{footer}</View></View> : null}
  </SafeAreaView>
);

const coinListeners = new Set<() => void>();
/** Wołaj po zmianie monet (np. zakup), żeby pasek u góry się odświeżył. */
export const coinsChanged = () => coinListeners.forEach((f) => f());

/** Pasek u góry: (powrót), logo = Start, monety, zasady i profil. */
function TopBar({ back }: { back?: boolean }) {
  const [coins, setCoins] = useState<number | null>(null);
  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    const { data } = await supabase.from('profiles').select('coins').eq('id', u.user?.id ?? '').maybeSingle();
    setCoins(data?.coins ?? null);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { coinListeners.add(load); return () => { coinListeners.delete(load); }; }, [load]);
  return (
    <View style={s.top}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        {back && <Pressable accessibilityRole="button" accessibilityLabel="Wróć" hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))} style={[s.avatar, { borderColor: C.line }]}>
          <Icon name="arrow-left" size={18} color={C.fg} />
        </Pressable>}
        <Pressable accessibilityRole="link" accessibilityLabel="Start" onPress={() => router.navigate('/')}>
          <Text style={s.logo}>SCORE<Text style={[{ color: C.accent }, glow]}>BATTLE</Text></Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        {coins != null && <View style={s.pill} accessibilityLabel={`${coins} monet`}><Coin size={15} /><Roll style={s.pillText} value={coins} /></View>}
        <Pressable accessibilityRole="button" accessibilityLabel="Jak grać" onPress={() => router.navigate('/zasady')} style={[s.avatar, { borderColor: C.line }]}>
          <Icon name="help" size={18} color={C.fg} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Twój profil" onPress={() => router.navigate('/profil')} style={s.avatar}>
          <Text style={{ color: C.fg, fontFamily: F.display, fontSize: 16 }}>TY</Text>
        </Pressable>
      </View>
    </View>
  );
}

export const Eyebrow = ({ children, icon }: { children: ReactNode; icon?: IconName }) => icon
  ? <View style={s.iconRow}><Icon name={icon} size={14} color={C.muted} /><Text style={s.eyebrow}>{children}</Text></View>
  : <Text style={s.eyebrow}>{children}</Text>;
/** Nagłówek sekcji w pudełku: ikona + pogrubiony tekst. */
export const Title = ({ children, icon, color = C.accent }: { children: ReactNode; icon: IconName; color?: string }) => (
  <View style={s.iconRow}><Icon name={icon} size={20} color={color} /><Text style={[s.p, { fontWeight: '700', flex: 1 }]}>{children}</Text></View>
);
export const H1 = ({ children }: { children: ReactNode }) => <Text style={s.h1}>{children}</Text>;
export const P = ({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: TextStyle }) => (
  <Text style={[s.p, muted && { color: C.muted }, style]}>{children}</Text>
);
export const Box = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => <View style={[s.box, style]}>{children}</View>;

export const Btn = ({ title, onPress, disabled, ghost, icon }: { title: string; onPress: () => void; disabled?: boolean; ghost?: boolean; icon?: IconName }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => { buzz.hit(); onPress(); }} disabled={disabled}
    style={({ pressed }) => [s.btn, ghost && s.btnGhost, (disabled || pressed) && { opacity: disabled ? 0.4 : 0.8 }]}>
    {icon && <Icon name={icon} size={19} color={ghost ? C.accent : C.accentInk} />}
    <Text style={[s.btnText, ghost && { color: C.fg }]}>{title}</Text>
  </Pressable>
);

/** Wynik w stylu tablicy LED. */
export const Score = ({ me, opp }: { me?: number | null; opp?: number | null }) => (
  <Roll style={[s.score, glow]} value={me == null ? 'VS' : `${me}:${opp}`} />
);

export const Chip = ({ label, on, onPress, icon }: { label: string; on?: boolean; onPress: () => void; icon?: IconName }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { buzz.tap(); onPress(); }} style={[s.chip, on && s.chipOn]}>
    {icon && <Icon name={icon} size={15} color={on ? C.accentInk : C.muted} />}
    <Text style={[s.chipText, on && { color: C.accentInk }]}>{label}</Text>
  </Pressable>
);

// Kolor z ceny: cena w sklepie wynika z koloru (rules.ts: TIER_PRICE 15/40/80).
const tier = (price?: number | null) => ((price ?? 0) >= 80 ? 'gold' : (price ?? 0) >= 40 ? 'silver' : 'bronze');
// [jasny, ciemny, tusz] — brąz/srebro/złoto wg oceny, reszta wg rodzaju karty
const SKIN: Record<string, [string, string, string]> = {
  bronze: ['#f0c39b', '#8a5332', '#2b1408'], silver: ['#f2f5f8', '#8a94a2', '#1b2129'], gold: ['#fbe9a0', '#b8862b', '#2a1c00'],
  tactic: ['#7fdcff', '#1d4e9e', '#fff'], reaction: ['#8ff0d2', '#127566', '#fff'], special: ['#ff86a3', '#6e0a25', '#fff'],
};
const POS: Record<string, string> = { GK: 'BR', DEF: 'OBR', MID: 'POM', FWD: 'NAP' };
const KIND: Record<string, string> = { tactic: 'TAKTYKA', reaction: 'REAKCJA', special: 'SPECJALNA' };
// Symbole taktyk: własne zestawienie ikon, bez logo i herbów.
export const TACTIC_ICON: Record<string, IconName> = { pewniak: 'check-decagram', kontra: 'lightning-bolt', mur: 'wall', przechwyt: 'swap-horizontal-bold', faul: 'whistle', pressing: 'run-fast' };
export const POS_ICON: Record<string, IconName> = { FWD: 'soccer', MID: 'run', DEF: 'shield-half-full', GK: 'hand-back-left' };
const BADGE = { ok: '#1f9d55', warn: C.accent, bad: '#c62828', info: '#111' } as const;
export type Badge = { text: string; tone: keyof typeof BADGE };

/** Pionowa karta kolekcjonerska: własny kształt (ścięte przeciwległe rogi), bez zdjęć i herbów. */
export const Card = ({ code, name, kind, cost, price, rating, position, goals, assists, clean_sheets, effect, badge, on, off, onPress, onLongPress }: {
  code: string; name: string; kind: string; cost?: number; price?: number | null; rating?: number | null; position?: string | null;
  goals?: number | null; assists?: number | null; clean_sheets?: number | null;
  effect?: string; badge?: Badge; on?: boolean; off?: boolean; onPress?: () => void; onLongPress?: () => void;
}) => {
  const r = position ? rating ?? 60 : null; // ocena z formy (sync-fixtures), nie z ceny
  const [a, b, ink] = SKIN[r != null ? tier(price) : kind] ?? SKIN.tactic;
  const nm = r != null ? name.split(' ').slice(-1)[0] : name;
  const line = { borderColor: ink + '66' };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: on, disabled: off }} onPress={onPress && (() => { buzz.tap(); onPress(); })} onLongPress={onLongPress}
      style={[s.card, on && s.cardOn, off && { opacity: 0.45 }]}>
      <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['transparent', 'rgba(255,255,255,0.4)', 'transparent']} locations={[0.38, 0.47, 0.56]}
        start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={StyleSheet.absoluteFill} />
      <View style={[s.cardInner, line]} pointerEvents="none" />
      <View style={s.cardTop}>
        {r != null
          ? <View style={{ alignItems: 'center' }}><Text style={[s.rt, { color: ink }]}>{r}</Text><Text style={[s.rtPos, { color: ink }]}>{POS[position!]}</Text></View>
          : <Text style={[s.rtPos, { color: ink, fontSize: 8 }]}>{KIND[kind] ?? ''}</Text>}
        {cost != null && <Text style={s.cost}>{cost}'</Text>}
      </View>
      <View style={s.art}>
        {r != null
          ? <><View style={[s.head, { backgroundColor: ink + '4d' }]} /><View style={[s.body, { backgroundColor: ink + '4d' }]} /></>
          : TACTIC_ICON[code] ? <Icon name={TACTIC_ICON[code]} size={44} color={ink} style={s.sym} /> : <Text style={[s.sym, { color: ink }]}>{name[0]}</Text>}
      </View>
      {r != null && <Text style={[s.stats, { color: ink }]}>{position === 'GK' ? `${clean_sheets ?? 0} CK` : `${goals ?? 0} G · ${assists ?? 0} A`}</Text>}
      <Text style={[s.cardName, line, { color: ink, fontSize: nm.length > 9 ? 13 : 17 }]} numberOfLines={1}>{nm}</Text>
      {effect ? <Text style={[s.cardSub, { color: ink }]} numberOfLines={3}>{effect}</Text> : null}
      {badge && <Text style={[s.badge, { backgroundColor: BADGE[badge.tone], color: badge.tone === 'warn' ? C.accentInk : '#fff' }]}>{badge.text}</Text>}
    </Pressable>
  );
};

// Sekcje wg pozycji / rodzaju karty. Każda karta ma 1/3 szerokości, więc małe sekcje dzielą jeden rząd.
const GROUPS: [string, string, string, IconName][] = [['FWD', 'Napastnicy', C.fwd, POS_ICON.FWD], ['MID', 'Pomocnicy', C.mid, POS_ICON.MID], ['DEF', 'Obrońcy', C.def, POS_ICON.DEF],
  ['GK', 'Bramkarze', C.gk, POS_ICON.GK], ['tactic', 'Taktyka · jednorazowe', '#3ab0f0', 'strategy'], ['reaction', 'Reakcje', '#2fb8a0', 'flash'], ['special', 'Specjalne · max 1, jednorazowe', '#ff5c80', 'star-four-points']];
export function CardSections<T extends { kind: string; position?: string | null }>({ items, render }: { items: T[]; render: (c: T) => ReactNode }) {
  return <View style={s.secs}>{GROUPS.map(([k, label, col, icon]) => {
    const list = items.filter((c) => (c.position ?? c.kind) === k), n = Math.min(3, list.length);
    return n ? (
      <View key={k} style={{ width: `${(n * 100) / 3}%`, gap: 6 }}>
        <View style={s.secH}><Icon name={icon} size={16} color={col} /><Text style={s.eyebrow} numberOfLines={1}>{n < 3 ? label.split(' · ')[0] : label}</Text>
          {n > 1 && <Text style={[s.eyebrow, { marginLeft: 'auto' }]}>{list.length}</Text>}</View>
        <View style={s.grid}>{list.map((c, i) => <View key={i} style={{ width: `${100 / n}%`, padding: 3 }}>{render(c)}</View>)}</View>
      </View>) : null;
  })}</View>;
}

export const Notice = ({ children }: { children: ReactNode }) => <Text style={s.notice}>{children}</Text>;

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  logo: { color: C.fg, fontFamily: F.display, fontSize: 24, letterSpacing: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.surface2, borderColor: C.line, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { color: C.accent, fontFamily: F.display, fontSize: 19, lineHeight: 22 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: C.accent, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  footer: { borderTopWidth: 1, borderTopColor: C.accent, backgroundColor: C.surface, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  footerIn: { maxWidth: 520, width: '100%', alignSelf: 'center', gap: 8 },
  content: { padding: 16, gap: 14, paddingBottom: 40, maxWidth: 520, width: '100%', alignSelf: 'center' },
  eyebrow: { color: C.muted, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '600' },
  h1: { color: C.fg, fontFamily: F.display, fontSize: 34, lineHeight: 36, textTransform: 'uppercase', letterSpacing: 1 },
  p: { color: C.fg, fontSize: 14, lineHeight: 20 },
  box: { backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  btn: { backgroundColor: C.accent, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.line },
  btnText: { color: C.accentInk, fontWeight: '700', fontSize: 15 },
  score: { color: C.accent, fontFamily: F.display, fontSize: 56, lineHeight: 60, textAlign: 'center' },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  chipText: { color: C.fg, fontWeight: '600', fontSize: 13 },
  card: { width: '100%', aspectRatio: 0.72, padding: 7, paddingBottom: 16, overflow: 'hidden', alignItems: 'center',
    borderTopLeftRadius: 16, borderBottomRightRadius: 16, borderTopRightRadius: 4, borderBottomLeftRadius: 4 },
  cardOn: { borderWidth: 3, borderColor: C.accent, transform: [{ translateY: -4 }], boxShadow: '0 0 14px rgba(255,176,0,0.7)' },
  cardInner: { position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderWidth: 1.5, borderTopLeftRadius: 13, borderBottomRightRadius: 13, borderTopRightRadius: 2, borderBottomLeftRadius: 2 },
  cardTop: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingHorizontal: 3, minHeight: 30 },
  rt: { fontFamily: F.display, fontSize: 27, lineHeight: 24 },
  rtPos: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6, marginTop: 2 },
  cost: { width: 26, height: 26, borderRadius: 13, textAlign: 'center', lineHeight: 28, backgroundColor: 'rgba(0,0,0,0.72)', color: C.accent, fontFamily: F.display, fontSize: 15, overflow: 'hidden' },
  art: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  head: { width: '30%', aspectRatio: 1, borderRadius: 999, marginBottom: 2 },
  body: { width: '62%', height: '38%', borderTopLeftRadius: 999, borderTopRightRadius: 999 },
  sym: { fontFamily: F.display, fontSize: 38, lineHeight: 46, alignSelf: 'center', marginBottom: 'auto', marginTop: 'auto' },
  cardName: { alignSelf: 'stretch', textAlign: 'center', fontFamily: F.display, lineHeight: 19, textTransform: 'uppercase', borderTopWidth: 1.5, paddingTop: 3 },
  stats: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5, marginBottom: 2 },
  cardSub: { fontSize: 9.5, lineHeight: 11.5, fontWeight: '700', textAlign: 'center', marginTop: 1 },
  badge: { position: 'absolute', bottom: 3, alignSelf: 'center', fontSize: 9, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  secs: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  secH: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 3 },
  notice: { color: C.muted, fontSize: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line, borderRadius: 10, padding: 10 },
});
