import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';
import { C, F, glow } from '../lib/theme';
import { Btn, Card, Icon, type IconName } from './ui';
import { CountUp, Flip, GoalBanner, Rise, Roll, buzz } from './fx';
import { BANS_PER_PLAYER, COINS, MATCHES_PER_ROUND, MINUTES_PER_WEEKEND, PICKS_PER_PLAYER, RISKY_ODDS } from '../../supabase/functions/_shared/rules.ts';

// Otwieranie z dowolnego miejsca (profil, ekran zasad). Flaga na wypadek, gdy zakładki jeszcze nie są zamontowane.
const openers = new Set<() => void>();
let pending = false;
export const showTutorial = () => { pending = true; openers.forEach((f) => f()); };

/** Samouczek: 5 kroków na prawdziwych zakładkach, każdy z małą animacją do wypróbowania. Raz dla nowego konta, potem z profilu i z ekranu zasad. */
export function Tutorial() {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);

  useEffect(() => {
    const show = () => { pending = false; setI(0); setOpen(true); };
    openers.add(show);
    if (pending) show();
    // Konto bez znacznika = jeszcze nie widziało samouczka (znacznik w metadanych konta, więc działa też na innym urządzeniu).
    else supabase.auth.getSession().then(({ data }) => { if (data.session && !data.session.user.user_metadata?.tutorial_ok) show(); });
    return () => { openers.delete(show); };
  }, []);
  useEffect(() => { if (open) router.navigate(STEPS[i].route); }, [open, i]);

  if (!open) return null;
  const close = (to?: '/' | '/zasady') => {
    setOpen(false);
    supabase.auth.updateUser({ data: { tutorial_ok: true } }).catch(() => {});
    if (to) router.navigate(to);
  };
  const step = STEPS[i], last = i === STEPS.length - 1;
  const go = (d: number) => { buzz.tap(); setI(i + d); };

  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={st.dim} accessible={false} />
      <View style={st.sheet} accessibilityViewIsModal>
        <View style={st.head}>
          <Text style={st.count}>KROK {i + 1}/{STEPS.length}</Text>
          <View style={st.dots}>{STEPS.map((_, k) => <View key={k} style={[st.dot, k <= i && st.dotOn]} />)}</View>
          <Pressable onPress={() => close()} accessibilityRole="button" accessibilityLabel="Pomiń samouczek" hitSlop={10}><Text style={st.skip}>Pomiń</Text></Pressable>
        </View>
        <Rise key={i} from={16} style={{ gap: 10 }}>
          <View style={st.titleRow}><Icon name={step.icon} size={24} color={C.accent} style={glow} /><Text style={st.title}>{step.title}</Text></View>
          <Text style={st.text}>{step.text}</Text>
          <step.Demo />
        </Rise>
        <View style={st.nav}>
          {i > 0 && <View style={{ flex: 1 }}><Btn ghost icon="arrow-left" title="Wstecz" onPress={() => go(-1)} /></View>}
          <View style={{ flex: 2 }}>{last
            ? <Btn icon="check-bold" title="Gramy!" onPress={() => close('/')} />
            : <Btn icon="arrow-right" title="Dalej" onPress={() => go(1)} />}</View>
        </View>
        {last && <Pressable onPress={() => close('/zasady')} accessibilityRole="link" style={{ alignSelf: 'center' }}><Text style={st.link}>Pełne zasady: przycisk ? u góry ekranu</Text></Pressable>}
      </View>
    </View>
  );
}

/** Mały wynik "Ty : Rywal" jak na tablicy. */
const Board = ({ me, opp }: { me: number; opp: number }) => (
  <View style={st.board}>
    <Text style={st.side}>TY</Text>
    <Roll style={[st.led, glow]} value={`${me}:${opp}`} />
    <Text style={st.side}>RYWAL</Text>
  </View>
);

/** Odtwarza kolejne wartości co `ms` (jednorazowo). */
function useSeq<T>(seq: T[], ms: number) {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (k >= seq.length - 1) return;
    const t = setTimeout(() => setK(k + 1), ms);
    return () => clearTimeout(t);
  }, [k, seq.length, ms]);
  return seq[k];
}

function DemoDuel() {
  const [me, opp] = useSeq([[0, 0], [1, 0], [1, 1], [2, 1]], 900);
  return <Board me={me} opp={opp} />;
}

const PAIRS = ['MCI–BHA', 'ARS–CHE', 'LIV–EVE', 'AVL–NEW', 'FUL–BRE', 'TOT–WHU', 'NFO–WOL', 'CRY–HUL', 'BOU–COV', 'MUN–IPS'].slice(0, MATCHES_PER_ROUND);
function DemoBans() {
  const [out, setOut] = useState<number[]>([]);
  const full = out.length === BANS_PER_PLAYER;
  return (
    <View style={{ gap: 8 }}>
      <View style={st.grid}>{PAIRS.map((p, k) => {
        const on = out.includes(k);
        return (
          <Pressable key={p} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Skreśl ${p}`}
            onPress={() => { buzz.tap(); setOut(on ? out.filter((x) => x !== k) : full ? out : [...out, k]); }}
            style={[st.pair, on && { borderColor: C.loss, backgroundColor: 'rgba(255,71,71,0.12)' }, full && !on && { opacity: 0.55 }]}>
            <Text style={[st.pairT, on && { color: C.loss, textDecorationLine: 'line-through' }]}>{p}</Text>
          </Pressable>);
      })}</View>
      <Text style={[st.hint, full && { color: C.fg }]}>{full ? 'Gotowe. Rywal nie zagra tych meczów. Tobie też skreśli 2, więc zostanie Ci 8.' : `Stuknij ${BANS_PER_PLAYER - out.length} ${out.length ? 'mecz' : 'mecze'}, żeby skreślić.`}</Text>
    </View>
  );
}

const ODDS = [2.05, 3.4, 3.6];
function DemoPick() {
  const [pick, setPick] = useState<number | null>(null);
  const [goal, setGoal] = useState(false);
  const endGoal = useCallback(() => setGoal(false), []); // stała funkcja, inaczej baner startuje od nowa przy każdym odświeżeniu
  return (
    <View style={{ gap: 8 }}>
      <View style={st.match}>
        <View style={{ flex: 1 }}><Text style={st.team}>Arsenal</Text><Text style={st.team}>Chelsea</Text></View>
        {pick != null && <Text style={[st.led, { fontSize: 30, lineHeight: 32 }]}>2:1</Text>}
        {ODDS.map((o, k) => {
          const on = pick === k, two = o >= RISKY_ODDS;
          return (
            <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Typ ${['1', 'X', '2'][k]}`} onPress={() => { setPick(k); if (k === 0) setGoal(true); else buzz.tap(); }}
              style={[st.pick, on && { backgroundColor: k === 0 ? C.win : C.surface2, borderColor: k === 0 ? C.win : C.loss }]}>
              <Text style={[st.pickL, on && k === 0 && { color: C.accentInk }]}>{['1', 'X', '2'][k]}</Text>
              <Text style={[st.pickO, on && k === 0 && { color: C.accentInk }]}>{two ? <Icon name="fire" size={11} color={on && k === 0 ? C.accentInk : C.accent} /> : null}{o.toFixed(2)}</Text>
            </Pressable>);
        })}
      </View>
      <Text style={[st.hint, pick != null && { color: C.fg }]}>{pick == null ? 'Spróbuj: jak skończy się ten mecz?' : pick === 0 ? 'Trafione: Arsenal wygrał 2:1, masz 1 gola.' : 'Pudło: Arsenal wygrał 2:1. Zero goli, ale nic nie tracisz. Spróbuj jeszcze raz.'}</Text>
      {goal && <GoalBanner line="Arsenal 2:1 Chelsea" sub="+1 gol w meczu z rywalem" onDone={endGoal} />}
    </View>
  );
}

const DEMO_CARDS = [
  { id: 'n', code: 'demo', name: 'Twój Napastnik', kind: 'player', position: 'FWD', rating: 84, price: 80, goals: 9, assists: 3, cost: 30 },
  { id: 'm', code: 'mur', name: 'Mur', kind: 'tactic', cost: 10, effect: 'Kasuje 1. gola rywala' },
];
function DemoCards() {
  const [on, setOn] = useState<string[]>([]);
  const used = DEMO_CARDS.filter((c) => on.includes(c.id)).reduce((s, c) => s + c.cost, 0);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'center', alignItems: 'center' }}>
        {DEMO_CARDS.map((c, k) => (
          <Flip key={c.id} delay={200 + k * 250} style={{ width: 92 }}>
            <Card {...c} on={on.includes(c.id)} onPress={() => setOn(on.includes(c.id) ? on.filter((x) => x !== c.id) : [...on, c.id])} />
          </Flip>))}
        <View style={{ alignItems: 'center', minWidth: 70 }}>
          <Icon name="timer-outline" size={18} color={C.accent} />
          <Roll style={[st.led, { fontSize: 34, lineHeight: 36 }, glow]} value={`${MINUTES_PER_WEEKEND - used}'`} />
          <Text style={st.side}>ZOSTAŁO</Text>
        </View>
      </View>
      <Text style={[st.hint, on.length > 0 && { color: C.fg }]}>{on.length ? 'Zagrane. Rywal zobaczy Twoje karty dopiero z pierwszym gwizdkiem.' : 'Stuknij kartę, żeby ją zagrać.'}</Text>
    </View>
  );
}

function DemoEnd() {
  const [me, opp] = useSeq([[0, 0], [1, 0], [2, 0], [2, 1], [3, 1]], 700);
  const done = me === 3;
  return (
    <View style={{ gap: 6 }}>
      <Board me={me} opp={opp} />
      {done && <Rise from={12} style={st.reward}>
        <Text style={[st.win]}>WYGRANA +3 PKT</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="circle-multiple" size={18} color={C.accent} style={glow} />
          <CountUp to={COINS.win + 3 * COINS.perGoal} prefix="+" style={[st.led, { fontSize: 28, lineHeight: 30 }]} />
        </View>
      </Rise>}
    </View>
  );
}

const STEPS: { route: '/' | '/kupon' | '/reka' | '/liga'; icon: IconName; title: string; text: string; Demo: () => ReactNode }[] = [
  { route: '/', icon: 'sword-cross', title: 'Mecz 1 na 1 co kolejkę',
    text: 'W każdej kolejce Premier League grasz mecz z jednym znajomym z ligi. Kto strzeli więcej goli, wygrywa. Gole zdobywasz typami i kartami.', Demo: DemoDuel },
  { route: '/kupon', icon: 'close-circle-outline', title: '1. Skreśl rywalowi 2 mecze',
    text: `Najpierw, do 24 h przed pierwszym meczem, skreślasz rywalowi w ciemno ${BANS_PER_PLAYER} z ${MATCHES_PER_ROUND} meczów. Nie będzie mógł ich typować.`, Demo: DemoBans },
  { route: '/kupon', icon: 'ticket-outline', title: `2. Wytypuj ${PICKS_PER_PLAYER} mecze`,
    text: `Z 8 meczów, które Ci zostały, wybierasz ${PICKS_PER_PLAYER}: 1 (gospodarz), X (remis) albo 2 (gość). Trafiony typ = 1 gol. Z płomieniem (kurs ${RISKY_ODDS.toFixed(2)}+) = 2 gole.`, Demo: DemoPick },
  { route: '/reka', icon: 'cards-outline', title: '3. Zagraj karty',
    text: `Masz ${MINUTES_PER_WEEKEND} minut na kolejkę. Piłkarz zdobywa punkty w meczu swojej drużyny (napastnik: +2, gdy strzeli). Taktyka, np. Mur, psuje plan rywalowi i znika po kolejce.`, Demo: DemoCards },
  { route: '/liga', icon: 'trophy-outline', title: 'Pierwszy gwizdek i wynik',
    text: `Typy i karty zamykają się z pierwszym meczem kolejki. Gole wpadają na żywo. Za wygraną masz 3 pkt w tabeli i monety (${COINS.win}, remis ${COINS.draw}, porażka ${COINS.loss}, plus ${COINS.perGoal} za gola) na nowych piłkarzy w Sklepie.`, Demo: DemoEnd },
];

const st = StyleSheet.create({
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.62)' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, alignSelf: 'center', maxWidth: 520, width: '100%', marginHorizontal: 'auto', backgroundColor: C.surface,
    borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 2, borderColor: C.accent, padding: 16, paddingBottom: 22, gap: 14, boxShadow: '0 -8px 30px rgba(255,176,0,0.18)' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  count: { color: C.accent, fontFamily: F.display, fontSize: 18, letterSpacing: 1 },
  dots: { flexDirection: 'row', gap: 5, flex: 1 },
  dot: { width: 18, height: 4, borderRadius: 2, backgroundColor: C.line },
  dotOn: { backgroundColor: C.accent },
  skip: { color: C.muted, fontWeight: '700', fontSize: 14 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: C.fg, fontFamily: F.display, fontSize: 28, lineHeight: 30, textTransform: 'uppercase', flex: 1 },
  text: { color: C.fg, fontSize: 15, lineHeight: 21 },
  hint: { color: C.muted, fontSize: 13, textAlign: 'center' },
  link: { color: C.muted, fontSize: 13, textDecorationLine: 'underline' },
  nav: { flexDirection: 'row', gap: 10 },
  board: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#050505', borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingVertical: 4 },
  side: { color: C.muted, fontWeight: '800', fontSize: 12, letterSpacing: 1 },
  led: { color: C.accent, fontFamily: F.display, fontSize: 52, lineHeight: 56, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  pair: { width: '18%', minWidth: 58, borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingVertical: 7, alignItems: 'center', backgroundColor: C.surface2 },
  pairT: { color: C.fg, fontSize: 11, fontWeight: '800' },
  match: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface2, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: C.line },
  team: { color: C.fg, fontWeight: '700', fontSize: 15 },
  pick: { width: 50, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingVertical: 4, alignItems: 'center', backgroundColor: C.bg },
  pickL: { color: C.fg, fontFamily: F.display, fontSize: 24, lineHeight: 24 },
  pickO: { color: C.muted, fontSize: 11, fontWeight: '700' },
  reward: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16 },
  win: { color: C.win, fontFamily: F.display, fontSize: 26, letterSpacing: 1 },
});
