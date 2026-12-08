import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { C, F, glow, tint } from '../lib/theme';

/** Wibracje: stuk przy wyborze, mocniej przy zagraniu, "sukces" przy nagrodzie, najmocniej przy golu. */
export const buzz = {
  tap: () => { Haptics.selectionAsync().catch(() => {}); },
  hit: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); },
  win: () => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); },
  goal: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {}); },
};

// Ustawienie systemowe "ogranicz ruch": animacje kończą się od razu.
export let still = false;
AccessibilityInfo.isReduceMotionEnabled?.().then((v) => { still = v; }).catch(() => {});
AccessibilityInfo.addEventListener?.('reduceMotionChanged', (v) => { still = v; });
const ND = Platform.OS !== 'web';
export const run = (v: Animated.Value, toValue: number, duration: number, delay = 0, easing = Easing.out(Easing.cubic)) =>
  Animated.timing(v, { toValue, duration: still ? 0 : duration, delay: still ? 0 : delay, easing, useNativeDriver: ND });

/** Liczba jak na tablicy wyników: przy zmianie nowa wartość wjeżdża od dołu. */
export function Roll({ value, style }: { value: string | number; style?: StyleProp<TextStyle> }) {
  const y = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  const [h, setH] = useState(30);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    y.setValue(1);
    run(y, 0, 450, 0, Easing.out(Easing.back(1.6))).start();
  }, [value, y]);
  return (
    <View style={{ overflow: 'hidden' }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
      <Animated.Text style={[style, { transform: [{ translateY: Animated.multiply(y, h) }] }]}>{value}</Animated.Text>
    </View>
  );
}

/** Nabija od 0 do `to` (monety w podsumowaniu). */
export function CountUp({ to, style, prefix = '' }: { to: number; style?: StyleProp<TextStyle>; prefix?: string }) {
  const v = useRef(new Animated.Value(0)).current;
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = v.addListener(({ value }) => setN(Math.round(value)));
    Animated.timing(v, { toValue: to, duration: still ? 0 : 900, delay: still ? 0 : 250, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(() => buzz.win());
    return () => v.removeListener(id);
  }, [to, v]);
  return <Text style={style}>{prefix}{n}</Text>;
}

/** Błysk światła przechodzący ukosem przez kartę (złote karty). `every` = co ile ms powtarzać; bez tego jeden przebieg po `delay`. */
export function Shine({ delay = 0, every }: { delay?: number; every?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!w || still) return;
    const sweep = Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: ND })]);
    const a = every ? Animated.loop(Animated.sequence([sweep, Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: ND }), Animated.delay(every)])) : sweep;
    a.start();
    return () => a.stop();
  }, [w, v, delay, every]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: 12 }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && !still && <Animated.View style={[fx.shine, { width: w * 0.55, transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-w * 1.2, w * 1.6] }) }, { rotate: '18deg' }] }]}>
        <LinearGradient colors={['rgba(255,250,220,0)', 'rgba(255,250,220,0.6)', 'rgba(255,250,220,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
      </Animated.View>}
    </View>
  );
}

/** Rewers karty: nocna murawa, linia środkowa, koło i znak SB. Ten sam dla każdej rzadkości, żeby nie zdradzał, co jest pod spodem. */
export const CardBack = () => (
  <View style={[StyleSheet.absoluteFill, fx.back]}>
    <LinearGradient colors={['#0d3324', '#071a12', '#0d3324']} style={StyleSheet.absoluteFill} />
    {[0, 1, 2, 3, 4, 5].map((i) => <View key={i} style={[fx.stripe, { top: `${i * 18 + 4}%` }]} />)}
    <View style={fx.half} />
    <View style={fx.circle}><Text style={fx.backT}>SB</Text></View>
    <View style={fx.backIn} />
  </View>
);

/** Karta odkrywana z rewersu: unosi się, obraca wokół osi pionowej i opada. Stuk w połowie obrotu.
 *  `rare`: złota karta – błysk przy odsłonie, światło przechodzi po karcie i mocniejsza wibracja. */
export function Flip({ children, delay = 0, rare, style }: { children: ReactNode; delay?: number; rare?: boolean; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const t = setTimeout(rare ? buzz.win : buzz.hit, still ? 0 : delay + 330);
    run(v, 1, 660, delay, Easing.inOut(Easing.cubic)).start();
    return () => clearTimeout(t);
  }, [delay, rare, v]);
  const rotateY = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['0deg', '90deg', '0deg'] });
  const scale = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.08, 1] });
  const front = v.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [0, 0, 1, 1] });
  const back = v.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [1, 1, 0, 0] });
  const flash = v.interpolate({ inputRange: [0, 0.5, 0.501, 1], outputRange: [0, 0, 0.7, 0] });
  return (
    <Animated.View style={[style, { transform: [{ perspective: 800 }, { rotateY }, { scale }] }]}>
      <Animated.View style={{ opacity: front }}>{children}</Animated.View>
      {rare && <><Shine delay={still ? 0 : delay + 700} /><Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fx.flash, { opacity: flash }]} /></>}
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: back }]}><CardBack /></Animated.View>
    </Animated.View>
  );
}

/** Obrót karty w miejscu (awers ↔ odwrót ze statystykami): pół obrotu, zmiana strony, druga połowa. */
export function useTurn() {
  const v = useRef(new Animated.Value(0)).current;
  const [back, setBack] = useState(false);
  const turn = () => {
    buzz.tap();
    run(v, 1, 150, 0, Easing.in(Easing.cubic)).start(() => { setBack((b) => !b); run(v, 0, 190).start(); });
  };
  const style = { transform: [{ perspective: 800 }, { rotateY: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }] };
  return { back, turn, style };
}

/** Wynik wbity jak pieczątka: spada z powiększenia i ląduje ze stukiem. */
export function Stamp({ children, delay = 150, win }: { children: ReactNode; delay?: number; win?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const t = setTimeout(win ? buzz.win : buzz.hit, still ? 0 : delay + 260);
    run(v, 1, 320, delay, Easing.bezier(0.23, 1, 0.32, 1)).start();
    return () => clearTimeout(t);
  }, [delay, win, v]);
  return <Animated.View style={{ alignItems: 'center', opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) }] }}>{children}</Animated.View>;
}

/** Element wjeżdżający od dołu (awans w tabeli, kafelki). */
export function Rise({ children, delay = 0, from = 24, style }: { children: ReactNode; delay?: number; from?: number; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { run(v, 1, 600, delay, Easing.out(Easing.back(1.4))).start(); }, [delay, v]);
  return <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

/** Pełnoekranowa nakładka na ciemnym tle. Stuknięcie w tło zamyka (o ile podano onClose). */
export const Overlay = ({ children, onClose }: { children: ReactNode; onClose?: () => void }) => (
  <Modal transparent animationType="fade" onRequestClose={onClose} visible>
    <Pressable style={fx.dim} onPress={onClose} accessibilityLabel="Zamknij" accessibilityRole="button" />
    <View style={fx.center} pointerEvents="box-none"><View style={fx.sheet}>{children}</View></View>
  </Modal>
);

/** GOL! jak w telewizji: błysk tablicy, napis wjeżdża z powiększeniem, potem znika sam. */
export function GoalBanner({ line, sub, onDone }: { line: string; sub: string; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    buzz.goal();
    Animated.sequence([
      run(v, 1, 380, 0, Easing.out(Easing.back(2.2))),
      Animated.delay(still ? 1500 : 1900),
      run(v, 0, 300),
    ]).start(onDone);
  }, [v, onDone]);
  return (
    <Modal transparent visible animationType="none" onRequestClose={onDone}>
      <Animated.View style={[fx.goalBg, { opacity: v }]} pointerEvents="none">
        <Animated.Text style={[fx.goal, glow, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>GOL!</Animated.Text>
        <Text style={fx.goalLine}>{line}</Text>
        <Text style={fx.goalSub}>{sub}</Text>
      </Animated.View>
    </Modal>
  );
}

/** Pasek wyników na dole jak w telewizji: tekst przesuwa się w kółko. */
export function Ticker({ text }: { text: string }) {
  const x = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!w || still) return;
    x.setValue(0);
    const loop = Animated.loop(Animated.timing(x, { toValue: -w, duration: w * 28, easing: Easing.linear, useNativeDriver: ND }));
    loop.start();
    return () => loop.stop();
  }, [w, x]);
  const item = <Text style={fx.tick} numberOfLines={1} onLayout={(e) => setW(e.nativeEvent.layout.width)}>{text}   ·   </Text>;
  return (
    <View style={fx.tickBox} accessibilityLabel={text}>
      <View style={fx.live}><Text style={fx.liveT}>NA ŻYWO</Text></View>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <Animated.View style={{ flexDirection: 'row', width: still ? undefined : 99999, transform: [{ translateX: x }] }}>{item}<Text style={fx.tick} numberOfLines={1}>{text}   ·   </Text></Animated.View>
      </View>
    </View>
  );
}

const fx = StyleSheet.create({
  back: { borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: tint(0.55), alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  backIn: { position: 'absolute', top: 5, left: 5, right: 5, bottom: 5, borderWidth: 1, borderColor: tint(0.25), borderRadius: 8 },
  stripe: { position: 'absolute', left: 0, right: 0, height: '9%', backgroundColor: 'rgba(255,255,255,0.025)' },
  half: { position: 'absolute', left: 0, right: 0, top: '50%', height: 1, backgroundColor: tint(0.3) },
  circle: { width: '56%', aspectRatio: 1, borderRadius: 999, borderWidth: 1.5, borderColor: tint(0.45), alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  backT: { color: C.accent, fontFamily: F.heavy, fontSize: 30, lineHeight: 34, letterSpacing: 1, ...glow },
  shine: { position: 'absolute', top: '-30%', bottom: '-30%', left: 0 },
  flash: { borderRadius: 12, backgroundColor: '#fff6d0' },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.86)' },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 440, gap: 14 },
  goalBg: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(40,26,0,0.9)', gap: 6, padding: 16 },
  goal: { color: C.accent, fontFamily: F.display, fontSize: 120, lineHeight: 120, letterSpacing: 4 },
  goalLine: { color: C.fg, fontFamily: F.display, fontSize: 32, lineHeight: 34, textAlign: 'center', textTransform: 'uppercase' },
  goalSub: { color: C.accent, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  tickBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.surface2, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: C.line },
  live: { backgroundColor: C.loss, paddingHorizontal: 8, paddingVertical: 6 },
  liveT: { color: '#fff', fontWeight: '800', fontSize: 11, letterSpacing: 1 },
  tick: { color: C.fg, fontSize: 13, fontWeight: '600', paddingVertical: 6, paddingLeft: 10 },
});
