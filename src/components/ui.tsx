import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle, type TextStyle, type ColorValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { C, F, glow, tint } from '../lib/theme';
import { Roll, buzz } from './fx';
import { shortName } from '../../supabase/functions/_shared/sources.ts';

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
/** Ikony z zestawu Material Community (darmowe, w @expo/vector-icons). */
export const Icon = ({ name, size = 18, color = C.fg, style }: { name: IconName; size?: number; color?: ColorValue; style?: TextStyle }) =>
  <MaterialCommunityIcons name={name} size={size} color={color as string} style={style} />;

/** Moneta: krążek w kolorze akcentu. */
export const Coin = ({ size = 16 }: { size?: number }) => <Icon name="circle-multiple" size={size} color={C.accent} style={glow} />;

// Murawa w pasy i światło reflektorów z góry (tylko web; na telefonie zostaje gładkie tło).
const PITCH = (Platform.OS === 'web' ? { backgroundImage: 'radial-gradient(120% 40% at 50% -10%, rgba(235,255,220,0.13), transparent 60%), repeating-linear-gradient(90deg, rgba(255,255,255,0.022) 0 48px, transparent 48px 96px)' } : null) as ViewStyle | null;

/** bare: bez paska z monetami (logowanie, zaproszenie przed logowaniem). */
/** footer: przyklejony pasek na dole (np. koszyk albo licznik minut), widoczny przy przewijaniu. */
/** back: strzałka powrotu przy logo (ekrany spoza zakładek: profil, zasady, mecz). */
export const Screen = ({ children, bare, footer, back }: { children: ReactNode; bare?: boolean; footer?: ReactNode; back?: boolean }) => (
  <SafeAreaView style={[s.screen, PITCH]} edges={['top']}>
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

/** Wynik meczu dużymi cyframi. */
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
// [jasny, ciemny, tusz] — ramka i pasek z nazwą: brąz/srebro/złoto wg ceny, reszta wg rodzaju karty
const SKIN: Record<string, [string, string, string]> = {
  bronze: ['#f4bd8d', '#8a4a22', '#2b1206'], silver: ['#ffffff', '#7d8794', '#141b24'], gold: ['#fff0a6', '#b8801a', '#2a1a00'],
  tactic: ['#e8f5ff', '#5f86aa', '#0c1a2a'], reaction: ['#c9fff0', '#2f8f7a', '#062019'], special: ['#ffd0dc', '#a2304f', '#2a0710'],
};
// Kolor koszulki (środek metalu) i tło karty bez piłkarza.
const SHIRT: Record<string, string> = { bronze: '#c47c48', silver: '#cdd4dd', gold: '#e2b23c' };
const FIELD: Record<string, string> = { tactic: '#10263b', reaction: '#0d2b25', special: '#2b0d17' };
const POS: Record<string, string> = { GK: 'BR', DEF: 'OBR', MID: 'POM', FWD: 'NAP' };
const KIND: Record<string, string> = { tactic: 'TAKTYKA', reaction: 'REAKCJA', special: 'SPECJALNA' };
// Symbole taktyk: własne zestawienie ikon, bez logo i herbów.
export const TACTIC_ICON: Record<string, IconName> = { pewniak: 'check-decagram', kontra: 'lightning-bolt', mur: 'wall', przechwyt: 'swap-horizontal-bold', faul: 'whistle', pressing: 'run-fast' };
export const POS_ICON: Record<string, IconName> = { FWD: 'soccer', MID: 'run', DEF: 'shield-half-full', GK: 'hand-back-left' };
const BADGE = { ok: '#1f9d55', warn: C.accent, bad: '#c62828', info: '#111' } as const;
export type Badge = { text: string; tone: keyof typeof BADGE };

/** Karta-koszulka: ocena to numer na koszulce w kolorze brązu/srebra/złota, tło to murawa. Bez zdjęć i herbów. */
export const Card = ({ code, name, kind, cost, price, rating, position, goals, assists, clean_sheets, effect, badge, on, off, onPress, onLongPress }: {
  code: string; name: string; kind: string; cost?: number; price?: number | null; rating?: number | null; position?: string | null;
  goals?: number | null; assists?: number | null; clean_sheets?: number | null;
  effect?: string; badge?: Badge; on?: boolean; off?: boolean; onPress?: () => void; onLongPress?: () => void;
}) => {
  const r = position ? rating ?? 60 : null; // ocena z formy (sync-fixtures), nie z ceny
  const skin = r != null ? tier(price) : kind;
  const [a, b, ink] = SKIN[skin] ?? SKIN.tactic;
  const nm = r != null ? shortName(name) : name;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: on, disabled: off }} onPress={onPress && (() => { buzz.tap(); onPress(); })} onLongPress={onLongPress}
      style={[s.card, on && s.cardOn, off && { opacity: 0.45 }]}>
      <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[s.field, r == null && { backgroundColor: FIELD[kind] ?? FIELD.tactic }]}>
        {r != null && <View style={s.stripes} pointerEvents="none">{[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={[s.stripe, i % 2 ? null : { backgroundColor: 'rgba(255,255,255,0.05)' }]} />)}</View>}
        <LinearGradient colors={['rgba(255,255,255,0.2)', 'transparent']} end={{ x: 0.5, y: 0.45 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
        <View style={s.cardTop}>
          <Text style={s.pos}>{r != null ? POS[position!] : KIND[kind] ?? ''}</Text>
          {cost != null && <Text style={s.cost}>{cost}'</Text>}
        </View>
        <View style={s.art}>
          {r != null
            ? <View style={s.shirt}><Icon name="tshirt-crew" size={70} color={SHIRT[skin]} style={s.shirtIcon} /><Text style={[s.num, { color: ink }]}>{r}</Text></View>
            : <Icon name={TACTIC_ICON[code] ?? 'star-four-points'} size={42} color={a} />}
        </View>
        <LinearGradient colors={[a, b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.band, badge && { paddingBottom: 15 }]}>
          <Text style={[s.cardName, { color: ink, fontSize: nm.length > 9 ? 14 : 17 }]} numberOfLines={1}>{nm}</Text>
          {r != null && <Text style={[s.stats, { color: ink }]}>{position === 'GK' ? `${clean_sheets ?? 0} CK` : `${goals ?? 0} G · ${assists ?? 0} A`}</Text>}
          {effect ? <Text style={[s.cardSub, { color: ink }]} numberOfLines={2}>{effect}</Text> : null}
        </LinearGradient>
      </View>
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
  logo: { color: C.fg, fontFamily: F.heavy, fontSize: 24, letterSpacing: 0.5 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.surface2, borderColor: C.line, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  pillText: { color: C.accent, fontFamily: F.display, fontSize: 19, lineHeight: 22 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: C.accent, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  footer: { borderTopWidth: 1, borderTopColor: C.accent, backgroundColor: C.surface, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  footerIn: { maxWidth: 520, width: '100%', alignSelf: 'center', gap: 8 },
  content: { padding: 16, gap: 14, paddingBottom: 40, maxWidth: 520, width: '100%', alignSelf: 'center' },
  eyebrow: { color: C.muted, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '600' },
  h1: { color: C.fg, fontFamily: F.heavy, fontSize: 32, lineHeight: 36, textTransform: 'uppercase', letterSpacing: 1 },
  p: { color: C.fg, fontSize: 14, lineHeight: 20 },
  box: { backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  btn: { backgroundColor: C.accent, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.line },
  btnText: { color: C.accentInk, fontWeight: '700', fontSize: 15 },
  score: { color: C.accent, fontFamily: F.display, fontSize: 56, lineHeight: 60, textAlign: 'center' },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  chipText: { color: C.fg, fontWeight: '600', fontSize: 13 },
  card: { width: '100%', aspectRatio: 0.72, padding: 3, borderRadius: 10, overflow: 'hidden', boxShadow: '0 4px 12px rgba(0,0,0,0.45)' },
  cardOn: { borderWidth: 3, borderColor: C.accent, padding: 0, transform: [{ translateY: -4 }], boxShadow: `0 0 14px ${tint(0.7)}` },
  field: { flex: 1, borderRadius: 7, overflow: 'hidden', backgroundColor: '#12402e' },
  stripes: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  stripe: { flex: 1 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 6, paddingTop: 6 },
  pos: { color: '#fff', fontFamily: F.display, fontSize: 12, lineHeight: 15, letterSpacing: 0.5, backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 4, borderRadius: 3, overflow: 'hidden' },
  cost: { color: C.accent, fontFamily: F.display, fontSize: 15, lineHeight: 17 },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  shirt: { alignItems: 'center', justifyContent: 'center' },
  shirtIcon: { textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 } },
  num: { position: 'absolute', top: 22, fontFamily: F.display, fontSize: 26, lineHeight: 28 },
  band: { paddingHorizontal: 4, paddingTop: 3, paddingBottom: 5, alignItems: 'center' },
  cardName: { alignSelf: 'stretch', textAlign: 'center', fontFamily: F.heavy, lineHeight: 19, textTransform: 'uppercase' },
  stats: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },
  cardSub: { fontSize: 9, lineHeight: 11, fontWeight: '600', textAlign: 'center', opacity: 0.85 },
  badge: { position: 'absolute', bottom: 3, alignSelf: 'center', fontSize: 9, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  secs: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  secH: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 3 },
  notice: { color: C.muted, fontSize: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line, borderRadius: 10, padding: 10 },
});
