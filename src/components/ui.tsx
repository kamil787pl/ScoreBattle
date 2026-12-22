import { type ReactNode, useCallback, useEffect, useId, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { supabase } from '../lib/supabase';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle, type TextStyle, type ColorValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { FontAwesome6, MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Circle, ClipPath, Defs, Ellipse, G, LinearGradient as SvgGradient, Path, Pattern, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { kitFor, type Kit } from '../lib/kits';
import { C, F, R, glow, tint } from '../lib/theme';
import { Roll, Shine, buzz, useTurn } from './fx';
import { myCardStats, teamForm, type CardExtra } from '../lib/cardStats';
import { shortName } from '../../supabase/functions/_shared/sources.ts';
import { contractText } from '../../supabase/functions/_shared/rules.ts';

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
// Zestaw ikon aplikacji: Font Awesome 6 (pełne). Nazwy w kodzie zostają z Material Community, tu je tłumaczymy; brak w mapie = ikona MC.
const FA: Partial<Record<IconName, string>> = { 'account-group-outline': 'users', 'account-outline': 'user', 'account-plus-outline': 'user-plus', 'account-remove-outline': 'user-minus', 'account-star-outline': 'user-tie', 'arrow-left': 'arrow-left', 'arrow-right': 'arrow-right', 'book-open-variant': 'book-open', 'calendar-blank-outline': 'calendar', 'calendar-clock': 'calendar-day', 'cards-outline': 'clone', 'cards-playing-outline': 'layer-group', 'cart-check': 'cart-arrow-down', 'cart-outline': 'cart-shopping', 'cash': 'money-bill-wave', 'cash-refund': 'money-bill-transfer', 'chart-bar': 'chart-column', 'check-bold': 'check', 'check-circle': 'circle-check', 'check-circle-outline': 'circle-check', 'check-decagram': 'circle-check', 'chevron-down': 'chevron-down', 'chevron-up': 'chevron-up', 'circle-multiple': 'coins', 'close': 'xmark', 'close-circle': 'circle-xmark', 'close-circle-outline': 'circle-xmark', 'close-thick': 'xmark', 'cloud-download-outline': 'cloud-arrow-down', 'cog-outline': 'gear', 'content-save-outline': 'floppy-disk', 'crown': 'crown', 'crown-outline': 'crown', 'delete-outline': 'trash-can', 'email-outline': 'envelope', 'eye-outline': 'eye', 'fire': 'fire', 'flag-checkered': 'flag-checkered', 'flash': 'bolt', 'format-list-bulleted': 'list-ul', 'hand-back-left': 'hand', 'hand-back-right-outline': 'hand', 'help': 'question', 'history': 'clock-rotate-left', 'home-variant': 'house', 'incognito': 'user-secret', 'key-variant': 'key', 'lightbulb-on-outline': 'lightbulb', 'lightning-bolt': 'bolt', 'link-variant': 'link', 'lock-outline': 'lock', 'login': 'right-to-bracket', 'logout': 'right-from-bracket', 'magnify': 'magnifying-glass', 'menu-down': 'caret-down', 'menu-up': 'caret-up', 'pencil-outline': 'pen', 'play': 'play', 'plus': 'plus', 'plus-circle-outline': 'circle-plus', 'refresh': 'rotate', 'run': 'person-running', 'run-fast': 'gauge-high', 'school-outline': 'graduation-cap', 'scoreboard-outline': 'table-list', 'share': 'share', 'share-variant-outline': 'share-nodes', 'shield-half-full': 'shield-halved', 'soccer': 'futbol', 'star-four-points': 'star', 'star-outline': 'star', 'storefront-outline': 'store', 'strategy': 'chess-board', 'swap-horizontal-bold': 'right-left', 'sword-cross': 'people-arrows', 'ticket-outline': 'ticket', 'timer-outline': 'stopwatch', 'trophy': 'trophy', 'trophy-outline': 'trophy', 'tshirt-crew': 'shirt', 'wall': 'shield-halved', 'whistle': 'ban' };
/** Pełna czcionka Font Awesome (do useFonts w _layout). */
export const iconFonts = { ...FontAwesome6.StyledIconSet('solid').font, ...MaterialCommunityIcons.font };
export const Icon = ({ name, size = 18, color = C.fg, style }: { name: IconName; size?: number; color?: ColorValue; style?: TextStyle }) => FA[name]
  ? <FontAwesome6 solid name={FA[name] as never} size={size * 0.86} color={color as string} style={style} />
  : <MaterialCommunityIcons name={name} size={size} color={color as string} style={style} />;

/** Moneta: krążek w kolorze akcentu. */
export const Coin = ({ size = 16 }: { size?: number }) => <Icon name="circle-multiple" size={size} color={C.accent} style={glow} />;

// Murawa w pasy i dwa reflektory w górnych rogach, jak na kartach (tylko web; na telefonie zostaje gładkie tło).
const PITCH = (Platform.OS === 'web' ? { backgroundImage: 'radial-gradient(45% 28% at 4% -4%, rgba(255,251,230,0.13), transparent 70%), radial-gradient(45% 28% at 96% -4%, rgba(255,251,230,0.13), transparent 70%), radial-gradient(120% 40% at 50% -10%, rgba(235,255,220,0.08), transparent 60%), repeating-linear-gradient(90deg, rgba(255,255,255,0.022) 0 48px, transparent 48px 96px)' } : null) as ViewStyle | null;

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
          <Text style={[s.logo, back && { fontSize: 20 }]}>SCORE<Text style={[{ color: C.accent }, glow]}>BATTLE</Text></Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
        {coins != null && <View style={s.pill} accessibilityLabel={`${coins} monet`}><Coin size={15} /><Roll style={s.pillText} value={coins} /></View>}
        <Pressable accessibilityRole="button" accessibilityLabel="Jak grać" hitSlop={4} onPress={() => router.navigate('/zasady')} style={[s.avatar, { borderColor: C.line }]}>
          <Icon name="help" size={18} color={C.fg} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Twój profil" hitSlop={4} onPress={() => router.navigate('/profil')} style={s.avatar}>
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
  <View style={s.iconRow}><Icon name={icon} size={20} color={color} /><Text style={s.title}>{children}</Text></View>
);
export const H1 = ({ children }: { children: ReactNode }) => <Text style={s.h1}>{children}</Text>;
export const P = ({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: TextStyle }) => (
  <Text style={[s.p, muted && { color: C.muted }, style]}>{children}</Text>
);
export const Box = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => <View style={[s.box, style]}>{children}</View>;

export const Btn = ({ title, onPress, disabled, ghost, icon }: { title: string; onPress: () => void; disabled?: boolean; ghost?: boolean; icon?: IconName }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => { buzz.hit(); onPress(); }} disabled={disabled}
    style={({ pressed }) => [s.btn, ghost && s.btnGhost, disabled && { opacity: 0.4 }, pressed && s.pressed]}>
    {icon && <Icon name={icon} size={19} color={ghost ? C.accent : C.accentInk} />}
    <Text style={[s.btnText, ghost && { color: C.fg }]}>{title}</Text>
  </Pressable>
);

/** Wynik meczu dużymi cyframi. */
export const Score = ({ me, opp }: { me?: number | null; opp?: number | null }) => (
  <Roll style={[s.score, glow]} value={me == null ? 'VS' : `${me}:${opp}`} />
);

export const Chip = ({ label, on, onPress, icon }: { label: string; on?: boolean; onPress: () => void; icon?: IconName }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={4} onPress={() => { buzz.tap(); onPress(); }} style={[s.chip, on && s.chipOn]}>
    {icon && <Icon name={icon} size={15} color={on ? C.accentInk : C.muted} />}
    <Text style={[s.chipText, on && { color: C.accentInk }]}>{label}</Text>
  </Pressable>
);

// Kolor z ceny: cena w sklepie wynika z koloru (rules.ts: TIER_PRICE 15/40/80).
const tier = (price?: number | null) => ((price ?? 0) >= 80 ? 'gold' : (price ?? 0) >= 40 ? 'silver' : 'bronze');
// [jasny, środek, ciemny metal] i kolor poświaty: brąz/srebro/złoto wg ceny, reszta wg rodzaju karty
const SKIN: Record<string, [string, string, string, string]> = {
  gold: ['#fff3b0', '#e0a92c', '#8c5d0c', '#e8b844'], silver: ['#ffffff', '#b9c3cf', '#5d6774', '#cfd8e3'], bronze: ['#ffd0a6', '#c27a43', '#6a3716', '#d88a52'],
  tactic: ['#e6f6ff', '#7fc8ff', '#2d5f8a', '#7fc8ff'], reaction: ['#d6fff3', '#4fd6b3', '#1d6b58', '#4fd6b3'], special: ['#ffe0e8', '#ff7a9c', '#8a2040', '#ff7a9c'],
};
// Złote karty błyskają co kilka sekund; przesunięcie z kodu, żeby kilka złotych w rzędzie nie błyskało naraz.
const shineDelay = (code: string) => 800 + ([...code].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 7) * 600;
const POS: Record<string, string> = { GK: 'BR', DEF: 'OBR', MID: 'POM', FWD: 'NAP' };
const KIND: Record<string, string> = { tactic: 'TAKTYKA', reaction: 'REAKCJA', special: 'SPECJALNA' };
// Symbole taktyk: własne zestawienie ikon, bez logo i herbów.
export const TACTIC_ICON: Record<string, IconName> = { pewniak: 'check-decagram', kontra: 'lightning-bolt', mur: 'wall', przechwyt: 'swap-horizontal-bold', faul: 'whistle', pressing: 'run-fast' };
export const POS_ICON: Record<string, IconName> = { FWD: 'soccer', MID: 'run', DEF: 'shield-half-full', GK: 'hand-back-left' };
const BADGE = { ok: '#1f9d55', warn: C.accent, bad: '#c62828', info: '#111' } as const;
export type Badge = { text: string; tone: keyof typeof BADGE; coins?: number }; // coins: cena w monetach, rysowana dużą metką
const PriceTag = ({ badge: { text, tone, coins }, style }: { badge: Badge; style?: ViewStyle }) => {
  const bad = tone === 'bad', ink = bad ? '#fff' : C.accentInk;
  return <View style={[s.tag, { backgroundColor: bad ? BADGE.bad : C.accent }, style]}>
    {text ? <Text style={[s.tagSub, { color: ink }]}>{text}</Text> : null}
    <Icon name="circle-multiple" size={12} color={ink} /><Text style={[s.tagN, { color: ink }]}>{coins}</Text>
  </View>;
};

const INK = '#040b08';
// Karta piłkarza „Mapa boiska”: metalowa ramka i medal z oceną w kolorze rzadkości, w okienku boisko z podświetloną strefą, w której gra piłkarz (żeton w barwach klubu). Układ 100x139.
const METAL: Record<string, [string, string, string]> = { gold: ['#fff3b0', '#e8b844', '#8c5d0c'], silver: ['#ffffff', '#cfd8e3', '#5d6774'], bronze: ['#ffd0a6', '#d88a52', '#6a3716'] };
const shade = (hex: string, f: number) => { const n = parseInt(hex.slice(1), 16); return `rgb(${((n >> 16) * f) | 0},${(((n >> 8) & 255) * f) | 0},${((n & 255) * f) | 0})`; };
// strefa na boisku 186x150 (atak u góry): [y, wysokość]
const ZONE: Record<string, [number, number]> = { FWD: [8, 48], MID: [52, 48], DEF: [92, 48], GK: [124, 22] };
function PitchArt({ kit, t, name, rating, pos, cost, team }: { kit: Kit; t: string; name: string; rating: number; pos: string; cost?: number; team?: string | null }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''); // id gradientów są globalne na web
  const m = METAL[t] ?? METAL.bronze, { shirt, trim, text } = kit, gk = pos === 'GK';
  const [zy, zh] = ZONE[pos] ?? ZONE.MID, zx = gk ? 48 : 8, zw = gk ? 90 : 170, tr = gk ? 15 : 20;
  const fs = Math.min(15, 53 / (Math.max(name.length, 1) * 0.47)); // dłuższe nazwisko = mniejsze litery; z prawej są przyciski
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 139" preserveAspectRatio="xMidYMid slice" pointerEvents="none">
      <Defs>
        <SvgGradient id={`m${id}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={m[0]} /><Stop offset="0.4" stopColor={m[1]} /><Stop offset="0.75" stopColor={m[2]} /><Stop offset="1" stopColor={m[1]} /></SvgGradient>
        <SvgGradient id={`p${id}`} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={shade(shirt, 0.7)} /><Stop offset="1" stopColor={shirt} /></SvgGradient>
        <Pattern id={`s${id}`} width="186" height="36" patternUnits="userSpaceOnUse"><Rect width="186" height="18" fill="#0f3a29" /><Rect y="18" width="186" height="18" fill="#0c3122" /></Pattern>
        <ClipPath id={`c${id}`}><Rect x="3" y="3" width="94" height="133" rx="6.6" /></ClipPath>
      </Defs>
      <Rect width="100" height="139" rx="8" fill={`url(#m${id})`} />
      <G clipPath={`url(#c${id})`}>
        <Rect width="100" height="139" fill="#06130e" />
        <Rect x="0" y="0" width="100" height="20.7" fill={`url(#p${id})`} />
      </G>
      <SvgText x="29" y="16" fontFamily={F.num} fontSize="11.5" fill={text}>{POS[pos] ?? ''}</SvgText>
      {cost != null && <SvgText x="93" y="16" textAnchor="end" fontFamily={F.num} fontSize="11.5" fill={text}>{`${cost}'`}</SvgText>}
      <G transform="translate(7.4 22.5) scale(0.458 0.4427)">
        <Rect width="186" height="150" rx="8" fill={`url(#s${id})`} stroke="#1d5a40" strokeWidth={2} />
        <G fill="none" stroke="#fff" strokeOpacity={0.25} strokeWidth={1.5}><Rect x="4" y="4" width="178" height="142" /><Path d="M4 75 H182" /><Circle cx="93" cy="75" r="18" /><Rect x="48" y="4" width="90" height="26" /><Rect x="48" y="120" width="90" height="26" /></G>
        <Rect x={zx} y={zy} width={zw} height={zh} rx="6" fill={shirt} fillOpacity={0.35} stroke={shirt} strokeWidth={2} />
        <Circle cx="93" cy={zy + zh / 2} r={tr} fill={shirt} stroke={trim} strokeWidth={4} /><Circle cx="93" cy={zy + zh / 2} r={tr + 2} fill="none" stroke="#050806" strokeWidth={1.5} />
      </G>
      <Path d="M14.6 3.3 L25.3 9.5 V21.9 L14.6 28.1 L3.9 21.9 V9.5Z" fill={`url(#m${id})`} stroke="#050806" strokeWidth={0.6} />
      <SvgText x="14.6" y="20.4" textAnchor="middle" fontFamily={F.num} fontSize="13.3" fill="#14100a">{rating}</SvgText>
      <SvgText x="8" y="105" fontFamily={F.num} fontSize={fs} fill="#ffffff">{name.toUpperCase()}</SvgText>
      {team ? <SvgText x="8" y="128" fontFamily={F.displayMed} fontSize="8" fill={C.muted}>{team}</SvgText> : null}
    </Svg>
  );
}

// Ilustracje taktyk rysowane kodem: pokazują, co taktyka robi. Układ 80x70, kontur jak na koszulce.
const OL = '#050806';
const BallSvg = ({ x, y, r = 5 }: { x: number; y: number; r?: number }) => <G>
  <Circle cx={x} cy={y} r={r} fill="#f4f7f5" stroke={OL} strokeWidth={1} />
  <Path d={`M${x} ${y - r * 0.42} l${r * 0.4} ${r * 0.3} -${r * 0.16} ${r * 0.46} h-${r * 0.48} l-${r * 0.16} -${r * 0.46}z`} fill={OL} />
</G>;
const Arrow = ({ d, head, c, w = 3.2 }: { d: string; head: [number, number, number]; c: string; w?: number }) => { // head: x, y, kąt w stopniach
  const [x, y, a] = head;
  return <G>
    <Path d={d} fill="none" stroke={OL} strokeWidth={w + 2} strokeLinecap="round" /><Path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" />
    <Path d="M0 -5 L7 0 L0 5Z" transform={`translate(${x} ${y}) rotate(${a})`} fill={c} stroke={OL} strokeWidth={1} strokeLinejoin="round" />
  </G>;
};
const Speed = ({ x, y, c }: { x: number; y: number; c: string }) => <Path d={`M${x} ${y} h-9 M${x - 2} ${y + 4} h-11 M${x} ${y + 8} h-8`} stroke={c} strokeWidth={1.4} strokeLinecap="round" opacity={0.7} />;
const Mini = ({ x, y, c, skin }: { x: number; y: number; c: string; skin: string }) => <G>
  <Path d={`M${x - 3} ${y + 30} v12 M${x + 3} ${y + 30} v12`} stroke={OL} strokeWidth={4.6} strokeLinecap="round" />
  <Path d={`M${x - 3} ${y + 30} v12 M${x + 3} ${y + 30} v12`} stroke="#e9eef0" strokeWidth={2.8} strokeLinecap="round" />
  <Rect x={x - 7.5} y={y + 7} width="15" height="18" rx="5" fill={c} stroke={OL} strokeWidth={1} />
  <Rect x={x - 6.5} y={y + 23} width="13" height="8" rx="2" fill="#16241e" stroke={OL} strokeWidth={1} />
  <Path d={`M${x - 7} ${y + 16} Q${x} ${y + 21} ${x + 7} ${y + 16}`} fill="none" stroke={OL} strokeWidth={4.4} strokeLinecap="round" />
  <Path d={`M${x - 7} ${y + 16} Q${x} ${y + 21} ${x + 7} ${y + 16}`} fill="none" stroke={skin} strokeWidth={2.6} strokeLinecap="round" />
  <Circle cx={x} cy={y + 1.5} r="5.6" fill={skin} stroke={OL} strokeWidth={1} />
  <Path d={`M${x - 5.4} ${y + 0.5} Q${x} ${y - 6.5} ${x + 5.4} ${y + 0.5} Q${x} ${y - 2} ${x - 5.4} ${y + 0.5}Z`} fill="#2b1d14" />
</G>;
const TACTIC_ART: Record<string, (c: string) => ReactNode> = {
  pewniak: (c) => <G>
    <G transform="rotate(-8 34 34)">
      <Rect x="12" y="6" width="42" height="56" rx="3" fill="#f2f2ea" stroke={OL} strokeWidth={1.1} />
      <Path d="M12 16 H54" stroke={OL} strokeWidth={0.6} strokeDasharray="1.4 1.2" />
      <SvgText x="33" y="13.6" textAnchor="middle" fontFamily={F.num} fontSize="5" fill="#16241e" letterSpacing={0.6}>KUPON</SvgText>
      {[0, 1, 2, 3].map((r) => <G key={r}>
        <Rect x="16" y={21 + r * 9.5} width="18" height="2.4" rx="1" fill="#9aa6a0" />
        {[0, 1, 2].map((k) => <Rect key={k} x={38 + k * 5.4} y={19.4 + r * 9.5} width="4.4" height="5" rx="0.8" fill={(r + k) % 3 === 1 ? c : 'none'} stroke="#16241e" strokeWidth={0.6} />)}
      </G>)}
    </G>
    <G transform="rotate(14 56 48)">
      <Circle cx="56" cy="48" r="15" fill={c} fillOpacity={0.18} stroke={c} strokeWidth={2.6} />
      <Circle cx="56" cy="48" r="11.6" fill="none" stroke={c} strokeWidth={0.8} />
      <Path d="M49 48 L54 53.5 L63.5 41.5" fill="none" stroke={OL} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M49 48 L54 53.5 L63.5 41.5" fill="none" stroke={c} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />
    </G>
  </G>,
  kontra: (c) => <G>
    <Path d="M46 2 L22 38 H37 L28 68 L62 24 H45 L55 2Z" fill={c} stroke={OL} strokeWidth={1.3} strokeLinejoin="round" />
    <Path d="M46 6 L28 34 H34" fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={1.2} strokeLinecap="round" />
    <BallSvg x={14} y={58} r={6} /><Speed x={6} y={53} c={c} />
    <Path d="M62 56 l8 -8 M64 63 l10 -10" stroke={c} strokeWidth={1.6} strokeLinecap="round" opacity={0.7} />
  </G>,
  mur: (c) => <G>
    {[[9, '#e9b48f'], [26, '#8d5a3b'], [43, '#f6d2b5'], [60, '#c98b62']].map(([x, sk], i) => <Mini key={i} x={(x as number) + 6} y={14} c={c} skin={sk as string} />)}
    <BallSvg x={71} y={7} r={4.6} /><Path d="M64 4 l-7 -2 M64 9 l-8 0" stroke="#fff" strokeWidth={1.2} strokeLinecap="round" opacity={0.6} />
  </G>,
  przechwyt: (c) => <G>
    <Path d="M10 58 L68 14" stroke="#ff5a4f" strokeWidth={1.6} strokeDasharray="3 2.4" />
    <Circle cx="10" cy="58" r="5" fill="#ff5a4f" stroke={OL} strokeWidth={1} /><Circle cx="68" cy="14" r="5" fill="#ff5a4f" stroke={OL} strokeWidth={1} />
    <Circle cx="39" cy="36" r="11" fill={c} fillOpacity={0.2} stroke={c} strokeWidth={2} />
    <BallSvg x={39} y={36} r={5.4} />
    <Arrow d="M46 44 Q58 60 70 60" head={[70, 60, 0]} c={c} />
  </G>,
  faul: (c) => <G>
    <Rect x="42" y="4" width="22" height="31" rx="2.5" fill="#e5322d" stroke={OL} strokeWidth={1.1} transform="rotate(22 53 20)" />
    <Rect x="38" y="6" width="22" height="31" rx="2.5" fill="#f5c518" stroke={OL} strokeWidth={1.1} transform="rotate(6 49 22)" />
    <Path d="M14 30 Q8 14 24 10 Q40 8 44 22" fill="none" stroke={c} strokeWidth={1.4} />
    <Rect x="30" y="38" width="28" height="9" rx="3" fill="#cfd8e3" stroke={OL} strokeWidth={1.1} transform="rotate(-14 44 42)" />
    <Circle cx="27" cy="50" r="14" fill="#cfd8e3" stroke={OL} strokeWidth={1.2} />
    <Circle cx="27" cy="50" r="9" fill="#9aa6b2" stroke={OL} strokeWidth={0.8} /><Circle cx="23" cy="45" r="3.4" fill="#fff" opacity={0.6} />
    <Path d="M60 50 q5 -3 10 0 M62 57 q5 -2 9 1" stroke="#fff" strokeWidth={1.3} fill="none" strokeLinecap="round" opacity={0.7} />
  </G>,
  pressing: (c) => <G>
    <Circle cx="40" cy="38" r="17" fill="none" stroke="#ff5a4f" strokeWidth={1.2} strokeDasharray="2.6 2" />
    <BallSvg x={40} y={38} r={6} />
    <Arrow d="M4 46 L18 42" head={[18, 42, -16]} c={c} />
    <Arrow d="M70 6 L56 20" head={[56, 20, 135]} c={c} />
    <Arrow d="M74 62 L59 52" head={[59, 52, 214]} c={c} />
    <Arrow d="M30 4 L35 16" head={[35, 16, 68]} c={c} />
  </G>,
};

/** Tło karty taktyki: stadion nocą (maszty, snopy, trybuny z kibicami, banda, murawa), a na nim ilustracja. Inne karty: sam snop światła. */
function CardArt({ mm, code }: { mm: string; code: string }) {
  const art = TACTIC_ART[code];
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''); // id gradientów są globalne na web
  const lamps = (x: number) => <G key={x}>
    <Rect x={x - 0.9} y="22" width="1.8" height="34" fill="#0e1d17" /><Rect x={x - 7} y="15" width="14" height="8" rx="1" fill="#16241e" />
    {[0, 1, 2, 3].flatMap((i) => [0, 1].map((j) => <Circle key={`${i}${j}`} cx={x - 5.2 + i * 3.4} cy={17 + j * 3.6} r="1.2" fill="#fffbe6" />))}
    <Ellipse cx={x} cy="19" rx="12" ry="7" fill="#fffbe6" opacity={0.16} />
  </G>;
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 139" preserveAspectRatio="xMidYMid slice" pointerEvents="none">
      <Defs>
        <SvgGradient id={`k${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#020806" /><Stop offset="0.55" stopColor="#071a12" /><Stop offset="1" stopColor="#0d3324" /></SvgGradient>
        <SvgGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#fffbe6" stopOpacity={0.38} /><Stop offset="1" stopColor="#fffbe6" stopOpacity={0} /></SvgGradient>
        <RadialGradient id={`f${id}`}><Stop offset="0" stopColor={mm} stopOpacity={0.55} /><Stop offset="1" stopColor={mm} stopOpacity={0} /></RadialGradient>
        <Pattern id={`c${id}`} width="6" height="7.2" patternUnits="userSpaceOnUse">
          <Circle cx="1" cy="1.5" r="0.75" fill={mm} /><Circle cx="4" cy="1.8" r="0.75" fill="#3f5a4f" /><Circle cx="2.5" cy="5.1" r="0.75" fill="#26392f" /><Circle cx="5.5" cy="5.4" r="0.75" fill="#3f5a4f" />
        </Pattern>
      </Defs>
      <Rect width="100" height="139" fill={`url(#k${id})`} />
      {art ? <>
        <Path d="M0 50 H100 V82 H0Z" fill="#0b1712" /><Path d="M0 50 H100 V52 H0Z" fill="#132a20" /><Rect x="0" y="53" width="100" height="27" fill={`url(#c${id})`} opacity={0.85} />
        {lamps(9)}{lamps(91)}
        <Path d="M5 21 L13 21 L64 112 L40 112Z" fill={`url(#b${id})`} /><Path d="M95 21 L87 21 L36 112 L60 112Z" fill={`url(#b${id})`} />
        <Rect x="0" y="80" width="100" height="4.5" fill="#050d09" />
        <SvgText x="50" y="83.6" textAnchor="middle" fontFamily={F.num} fontSize="3.6" letterSpacing={2.4} fill={mm} opacity={0.85}>SCOREBATTLE · SCOREBATTLE · SCOREBATTLE</SvgText>
        <Path d="M0 84.5 H100 V139 H0Z" fill="#0f3a29" /><Path d="M8 139 L28 92 H72 L92 139" fill="none" stroke="#fff" strokeOpacity={0.12} strokeWidth={0.6} />
        <Ellipse cx="50" cy="86" rx="26" ry="3.5" fill={`url(#f${id})`} />
        <G transform="translate(16 17) scale(0.85)">{art(mm)}</G>
        <Path d="M0 89 H100 V139 H0Z" fill="#030907" opacity={0.85} /><Path d="M0 89 H100" stroke={mm} strokeWidth={0.8} />
      </> : <>
        <Path d="M43 0 L57 0 L88 106 L12 106 Z" fill={`url(#b${id})`} />
        <Ellipse cx="50" cy="104" rx="30" ry="4.5" fill={`url(#f${id})`} />
      </>}
    </Svg>
  );
}

/** Karta piłkarza „Mapa boiska”: medal z oceną, boisko ze strefą piłkarza w barwach klubu. Rzadkość (brąz/srebro/złoto) = metalowa ramka i medal. Bez zdjęć i herbów. */
export const Card = ({ code, name, kind, team, teamId, cost, price, rating, position, goals, assists, clean_sheets, effect, badge, on, off, onPress, onLongPress, extra, uses }: {
  code: string; name: string; kind: string; team?: string | null; teamId?: number | null; cost?: number; price?: number | null; rating?: number | null; position?: string | null;
  goals?: number | null; assists?: number | null; clean_sheets?: number | null;
  effect?: string; badge?: Badge; on?: boolean; off?: boolean; onPress?: () => void; onLongPress?: () => void;
  extra?: CardExtra; // dane odwrotu podane z góry (samouczek), zamiast z bazy
  uses?: number | null; // kontrakt: ile meczów zostało (null/undefined = nie pokazuj)
}) => {
  const r = position ? rating ?? 60 : null; // ocena z formy (sync-fixtures), nie z ceny
  const t = r != null ? tier(price) : kind;
  const skin = SKIN[t] ?? SKIN.tactic, mm = skin[3];
  const nm = r != null ? shortName(name) : name;
  const { back, turn, style: turnStyle } = useTurn();
  const frame = { borderColor: r != null ? 'transparent' : mm + 'a6', borderWidth: r != null ? 0 : 1, boxShadow: `0 0 12px ${mm}38, 0 5px 12px rgba(0,0,0,0.5)` };
  if (back && r != null) return (
    <Animated.View style={[s.turnWrap, turnStyle]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${name}: statystyki. Stuknij, żeby obrócić z powrotem`} onPress={turn}
        style={({ pressed }) => [s.card, frame, { borderColor: mm, borderWidth: 2 }, pressed && s.pressed]}>
        <CardStats name={nm} position={position!} team={team} teamId={teamId} code={code} rating={r} goals={goals} assists={assists} clean_sheets={clean_sheets} mm={mm} extra={extra} />
      </Pressable>
    </Animated.View>
  );
  return (
    <Animated.View style={[s.turnWrap, turnStyle]}>
    <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: on, disabled: off }} onPress={onPress && (() => { buzz.tap(); onPress(); })} onLongPress={onLongPress}
      style={({ pressed }) => [s.card, frame, on && s.cardOn, pressed && onPress && (on ? s.cardOnPressed : s.pressed)]}>
      {r != null ? <>
        <PitchArt kit={kitFor(team)} t={t} name={nm} rating={r} pos={position!} cost={cost} team={team} />
        {off && <View style={s.veil} pointerEvents="none" />}
        {badge?.coins != null && <PriceTag badge={badge} style={{ ...s.tagP, bottom: position === 'GK' ? '47%' : '37.5%' }} />}
        <View style={[s.foot, off && (!badge || badge.coins != null) && { opacity: 0.4 }]}>
          {badge && badge.coins == null ? <Text style={[s.footBadge, { backgroundColor: BADGE[badge.tone], color: badge.tone === 'warn' ? C.accentInk : '#fff' }]} numberOfLines={1}>{badge.text}</Text>
          : <View style={s.stats}>{position === 'GK' ? <View style={s.stat}><Icon name="shield-half-full" size={11} color={mm} /><Text style={[s.statT, { color: mm }]}>{clean_sheets ?? 0} CK</Text></View>
            : <><View style={s.stat}><Icon name="soccer" size={11} color={mm} /><Text style={[s.statT, { color: mm }]}>{goals ?? 0}</Text></View>
              <View style={s.stat}><Icon name="share" size={11} color={mm} /><Text style={[s.statT, { color: mm }]}>{assists ?? 0}</Text></View></>}</View>}
        </View>
      </> : <>
      <CardArt mm={mm} code={code} />
      <View style={[s.cardInner, { borderColor: mm + '38' }]} pointerEvents="none" />
      <View style={s.cardTop}>
        <View style={s.iconRow}><Icon name={TACTIC_ICON[code] ?? 'star-four-points'} size={12} color={mm} />
          <Text style={[s.pos, { color: mm }]}>{KIND[kind] ?? ''}</Text></View>
        {cost != null ? <Text style={s.cost}>{cost}'</Text> : <View />}
      </View>
      {!TACTIC_ART[code] && <View style={s.art}><Icon name={TACTIC_ICON[code] ?? 'star-four-points'} size={46} color={mm} style={{ textShadowColor: mm, textShadowRadius: 14 }} /></View>}
      <View style={[s.cardBottom, badge && { paddingBottom: badge.coins != null ? 21 : 18 }]}>
        <Text style={[s.cardName, { fontSize: nm.length > 9 ? 14 : 17 }]} numberOfLines={1}>{nm}</Text>
        {effect ? <Text style={s.cardSub} numberOfLines={4}>{effect}</Text> : null}
      </View>
      {off && <View style={s.veil} pointerEvents="none" />}
      </>}
      {t === 'gold' && !off && <Shine delay={shineDelay(code)} every={6000} />}
      {badge && r == null && (badge.coins != null ? <PriceTag badge={badge} style={s.tagT} /> : <Text style={[s.badge, { backgroundColor: BADGE[badge.tone], color: badge.tone === 'warn' ? C.accentInk : '#fff' }]}>{badge.text}</Text>)}
      {r != null && uses != null && <View style={[s.uses, s.usesP, { borderColor: uses === 1 ? C.loss : mm }]} accessibilityLabel={`Kontrakt: ${contractText(uses)}`}>
        <Icon name="file-sign" size={11} color={uses === 1 ? C.loss : mm} /><Text style={[s.usesT, uses === 1 && { color: C.loss }]}>{uses}</Text></View>}
      {r != null && <Pressable accessibilityRole="button" accessibilityLabel={`Obróć kartę: statystyki ${name}`} hitSlop={8} onPress={turn} style={[s.turnBtn, s.turnP, { borderColor: mm }]}>
        <Icon name="rotate-3d-variant" size={13} color={mm} /></Pressable>}
    </Pressable>
    </Animated.View>
  );
};

const RES = { w: ['W', '#1f9d55'], d: ['R', '#6b7a72'], l: ['P', '#c62828'] } as const;
const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <View style={s.bRow}><Text style={s.bLabel}>{label}</Text><View style={s.bVal}>{children}</View></View>
);
/** Odwrót karty piłkarza: sezon w Premier League, forma drużyny, najbliższy rywal i co karta dała Ci w ScoreBattle. Tylko dane, które naprawdę mamy. */
function CardStats({ name, position, team, teamId, code, rating, goals, assists, clean_sheets, mm, extra }: {
  name: string; position: string; team?: string | null; teamId?: number | null; code: string; rating: number;
  goals?: number | null; assists?: number | null; clean_sheets?: number | null; mm: string; extra?: CardExtra;
}) {
  const [x, setX] = useState<CardExtra | null>(extra ?? null);
  useEffect(() => {
    if (extra) return;
    let live = true;
    Promise.all([teamId ? teamForm(teamId) : Promise.resolve({ form: [], next: null }), myCardStats()])
      .then(([f, m]) => { if (live) setX({ ...f, plays: m.plays[code] ?? 0, goals: m.goals.get(code) ?? 0 }); })
      .catch(() => { if (live) setX({ form: [], next: null, plays: 0, goals: 0 }); });
    return () => { live = false; };
  }, [extra, teamId, code]);
  const gk = position === 'GK';
  const v = (n: number | null | undefined) => <Text style={[s.bNum, { color: mm }]}>{n ?? 0}</Text>;
  return (
    <View style={s.bBox}>
      <LinearGradient colors={['#0d3324', '#071a12', '#030907']} style={StyleSheet.absoluteFill} />
      <View style={[s.cardInner, { borderColor: mm + '38' }]} pointerEvents="none" />
      <View style={s.bHead}>
        <Icon name={POS_ICON[position] ?? 'soccer'} size={11} color={mm} />
        <Text style={[s.bName, { fontSize: name.length > 9 ? 12 : 14 }]} numberOfLines={1}>{name}</Text>
        <Text style={[s.bNum, { color: mm }]}>{rating}</Text>
      </View>
      {team ? <Text style={s.bTeam} numberOfLines={1}>{team}</Text> : null}
      <View style={[s.bLine, { backgroundColor: mm + '55' }]} />
      {gk ? <Row label="Czyste konta">{v(clean_sheets)}</Row>
        : <><Row label="Gole">{v(goals)}</Row><Row label="Asysty">{v(assists)}</Row></>}
      <Row label="Forma">{x == null ? <Text style={s.bDim}>…</Text> : x.form.length
        ? <View style={s.bForm}>{x.form.map((f, i) => <Text key={i} style={[s.bRes, { backgroundColor: RES[f][1] }]}>{RES[f][0]}</Text>)}</View>
        : <Text style={s.bDim}>brak</Text>}</Row>
      <Row label="Rywal">{x?.next ? <Text style={s.bTxt} numberOfLines={1}>{x.next}</Text> : <Text style={s.bDim}>{x ? '—' : '…'}</Text>}</Row>
      <View style={[s.bLine, { backgroundColor: mm + '55' }]} />
      <Row label="Zagrana">{x ? <Text style={[s.bNum, { color: C.fg }]}>{x.plays}×</Text> : <Text style={s.bDim}>…</Text>}</Row>
      <Row label={gk ? 'Skasował' : 'Twoje gole'}>{x ? <Text style={[s.bNum, { color: C.accent }]}>{x.goals}</Text> : <Text style={s.bDim}>…</Text>}</Row>
    </View>
  );
}

// Sekcje wg pozycji / rodzaju karty. Każda karta ma 1/3 szerokości, więc małe sekcje dzielą jeden rząd.
const GROUPS: [string, string, string, IconName][] = [['FWD', 'Napastnicy', C.fwd, POS_ICON.FWD], ['MID', 'Pomocnicy', C.mid, POS_ICON.MID], ['DEF', 'Obrońcy', C.def, POS_ICON.DEF],
  ['GK', 'Bramkarze', C.gk, POS_ICON.GK], ['tactic', 'Taktyka · jednorazowe', '#3ab0f0', 'strategy'], ['reaction', 'Reakcje', '#2fb8a0', 'flash'], ['special', 'Specjalne · max 1, jednorazowe', '#ff5c80', 'star-four-points']];
export function CardSections<T extends { kind: string; position?: string | null }>({ items, render }: { items: T[]; render: (c: T) => ReactNode }) {
  return <View style={s.secs}>{GROUPS.map(([k, label, col, icon]) => {
    const list = items.filter((c) => (c.position ?? c.kind) === k), n = Math.min(3, list.length);
    return n ? (
      <View key={k} style={{ width: `${(n * 100) / 3}%`, gap: 6 }}>
        <View style={s.secH}><Icon name={icon} size={16} color={col} /><Text style={[s.eyebrow, { flexShrink: 1 }]}>{n < 3 ? label.split(' · ')[0] : label}</Text>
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
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.surface2, borderColor: tint(0.35), borderWidth: 1, borderRadius: R.pill, paddingHorizontal: 10, minHeight: 38 },
  pillText: { color: C.accent, fontFamily: F.num, fontSize: 22, lineHeight: 24 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: C.accent, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  footer: { borderTopWidth: 1, borderTopColor: C.accent, backgroundColor: C.surface, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14 },
  footerIn: { maxWidth: 520, width: '100%', alignSelf: 'center', gap: 8 },
  content: { padding: 16, gap: 14, paddingBottom: 40, maxWidth: 520, width: '100%', alignSelf: 'center' },
  eyebrow: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '700' },
  h1: { color: C.fg, fontFamily: F.heavy, fontSize: 34, lineHeight: 38, textTransform: 'uppercase', letterSpacing: 1 },
  p: { color: C.fg, fontSize: 15, lineHeight: 21 },
  box: { backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: R.card, padding: 14, gap: 10, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 6px 16px rgba(0,0,0,0.35)' },
  btn: { backgroundColor: C.accent, borderRadius: R.ctl, minHeight: 48, paddingVertical: 12, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, boxShadow: `0 0 14px ${tint(0.3)}` },
  title: { flex: 1, color: C.fg, fontFamily: F.display, fontSize: 20, lineHeight: 23, letterSpacing: 0.5, textTransform: 'uppercase' },
  btnGhost: { backgroundColor: 'rgba(4,11,8,0.55)', borderWidth: 1, borderColor: C.line, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)' },
  btnText: { color: C.accentInk, fontFamily: F.display, fontSize: 18, lineHeight: 21, letterSpacing: 0.6, textTransform: 'uppercase' },
  score: { color: C.accent, fontFamily: F.display, fontSize: 56, lineHeight: 60, textAlign: 'center' },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: R.pill, minHeight: 38, paddingVertical: 6, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 5 },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  chipText: { color: C.fg, fontWeight: '700', fontSize: 14 },
  card: { width: '100%', aspectRatio: 0.72, borderRadius: 12, borderWidth: 1, overflow: 'hidden', backgroundColor: INK },
  pressed: { transform: [{ scale: 0.97 }] },
  cardOnPressed: { transform: [{ translateY: -4 }, { scale: 0.97 }] },
  cardOn: { borderWidth: 3, borderColor: C.accent, transform: [{ translateY: -4 }], boxShadow: `0 0 14px ${tint(0.7)}` },
  cardInner: { position: 'absolute', top: 3, left: 3, right: 3, bottom: 3, borderWidth: 1, borderRadius: 9 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 7, paddingTop: 6 },
  pos: { fontFamily: F.display, fontSize: 12, lineHeight: 14, letterSpacing: 0.6 },
  stars: { flexDirection: 'row', gap: 1 },
  cost: { color: C.accent, fontFamily: F.display, fontSize: 13, lineHeight: 15 },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cardBottom: { marginTop: 'auto', alignItems: 'center', paddingHorizontal: 4, paddingBottom: 7 },
  cardName: { alignSelf: 'stretch', textAlign: 'center', color: '#fff', fontFamily: F.num, lineHeight: 19, textTransform: 'uppercase', textShadowColor: '#000', textShadowRadius: 6 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 1 },
  foot: { position: 'absolute', left: 6, right: 32, bottom: '13%', height: 16, flexDirection: 'row', alignItems: 'center' }, // statystyki pod nazwiskiem; z prawej kontrakt i obrót
  usesP: { left: 'auto', right: 5, top: 'auto', bottom: '20%' },
  turnP: { top: 'auto', bottom: '5%' },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  statT: { fontFamily: F.display, fontSize: 12, lineHeight: 14 },
  cardSub: { color: C.muted, fontSize: 9, lineHeight: 11, fontWeight: '600', textAlign: 'center', marginTop: 1 },
  badge: { position: 'absolute', bottom: 3, alignSelf: 'center', fontSize: 9, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999, overflow: 'hidden' },
  footBadge: { flex: 1, textAlign: 'center', fontSize: 9, lineHeight: 13, fontWeight: '800', paddingHorizontal: 4, borderRadius: 999, overflow: 'hidden' },
  veil: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(7,24,18,0.6)' }, // przygasza kartę, ale nie cenę ani plakietkę
  tag: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3, height: 18, paddingHorizontal: 6, borderRadius: 999 },
  tagP: { position: 'absolute', right: '8%', height: 22, boxShadow: '0 1px 4px rgba(0,0,0,0.6)' }, // wolny róg boiska; u bramkarza wyżej, bo na dole stoi jego żeton
  tagT: { position: 'absolute', bottom: 3, alignSelf: 'center' },
  tagN: { fontFamily: F.num, fontSize: 18, lineHeight: 20 },
  tagSub: { fontFamily: F.num, fontSize: 13, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  secs: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  secH: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 3 },
  turnWrap: { width: '100%' },
  uses: { position: 'absolute', left: 5, top: '47%', height: 22, flexDirection: 'row', alignItems: 'center', gap: 2, borderWidth: 1, borderRadius: 11, paddingHorizontal: 5, backgroundColor: 'rgba(3,9,7,0.75)' },
  usesT: { color: '#fff', fontFamily: F.display, fontSize: 13, lineHeight: 15 },
  turnBtn: { position: 'absolute', right: 5, top: '47%', width: 22, height: 22, borderRadius: 11, borderWidth: 1, backgroundColor: 'rgba(3,9,7,0.75)', alignItems: 'center', justifyContent: 'center' },
  bBox: { flex: 1, paddingHorizontal: 8, paddingTop: 6, paddingBottom: 5, gap: 1 },
  bHead: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 18 },
  bName: { flex: 1, color: '#fff', fontFamily: F.num, lineHeight: 16, textTransform: 'uppercase' },
  bTeam: { color: C.muted, fontSize: 9, lineHeight: 12, fontWeight: '600', flexShrink: 0 },
  bLine: { height: 1, marginVertical: 1.5 },
  bRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, minHeight: 14 },
  bLabel: { color: C.muted, fontSize: 9, lineHeight: 11, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' },
  bVal: { flexShrink: 1, alignItems: 'flex-end' },
  bNum: { fontFamily: F.display, fontSize: 13, lineHeight: 15 },
  bTxt: { color: C.fg, fontSize: 10, lineHeight: 12, fontWeight: '700' },
  bDim: { color: C.muted, fontSize: 10, lineHeight: 12 },
  bForm: { flexDirection: 'row', gap: 1.5 },
  bRes: { color: '#fff', fontSize: 8, lineHeight: 11, fontWeight: '800', width: 10, textAlign: 'center', borderRadius: 2, overflow: 'hidden' },
  notice: { color: C.muted, fontSize: 13, lineHeight: 18, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line, borderRadius: R.ctl, padding: 12 },
});
