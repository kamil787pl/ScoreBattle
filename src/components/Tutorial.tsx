import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';
import { C, F, glow } from '../lib/theme';
import { Btn, Card, Icon, type IconName } from './ui';
import { CountUp, Flip, GoalBanner, Rise, Roll, buzz } from './fx';
import { BANS_PER_PLAYER, COINS, MATCHES_PER_ROUND, MINUTES_PER_WEEKEND, PICKS_PER_PLAYER, RISKY_ODDS, TIER_PRICE } from '../../supabase/functions/_shared/rules.ts';

// Otwieranie z dowolnego miejsca (profil, ekran zasad). Flaga na wypadek, gdy zakładki jeszcze nie są zamontowane.
const openers = new Set<() => void>();
let pending = false;
export const showTutorial = () => { pending = true; openers.forEach((f) => f()); };

/**
 * Samouczek dla kogoś, kto nic nie wie: jeden przykładowy mecz "Ty kontra Ola" od celu gry, przez typy, skreślenia i karty,
 * po wynik i monety. Każdy krok ma coś do stuknięcia albo animację. Raz dla nowego konta, potem z profilu i ekranu zasad.
 */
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

  if (!open) return null;
  const close = (to?: '/' | '/liga' | '/zasady') => {
    setOpen(false);
    supabase.auth.updateUser({ data: { tutorial_ok: true } }).catch(() => {});
    if (to) router.navigate(to);
  };
  const step = STEPS[i], last = i === STEPS.length - 1;
  const go = (d: number) => { buzz.tap(); setI(i + d); };

  return (
    <SafeAreaView style={st.full} accessibilityViewIsModal>
      <View style={st.head}>
        <Text style={st.count}>{i + 1}/{STEPS.length}</Text>
        <View style={st.dots}>{STEPS.map((_, k) => <View key={k} style={[st.dot, k <= i && st.dotOn]} />)}</View>
        <Pressable onPress={() => close()} accessibilityRole="button" accessibilityLabel="Pomiń samouczek" hitSlop={10}><Text style={st.skip}>Pomiń</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={st.body}>
        <Rise key={i} from={20} style={{ gap: 14 }}>
          <Text style={st.eyebrow}>{step.eyebrow}</Text>
          <View style={st.titleRow}><Icon name={step.icon} size={30} color={C.accent} style={glow} /><Text style={st.title}>{step.title}</Text></View>
          {step.text.map((t, k) => <Text key={k} style={st.text}>{t}</Text>)}
          <step.Demo />
          {step.why && <View style={st.why}><Icon name="lightbulb-on-outline" size={18} color={C.accent} /><Text style={st.whyT}>{step.why}</Text></View>}
        </Rise>
      </ScrollView>
      <View style={st.nav}>
        {i > 0 && <View style={{ flex: 1 }}><Btn ghost icon="arrow-left" title="Wstecz" onPress={() => go(-1)} /></View>}
        <View style={{ flex: 2 }}>{last
          ? <Btn icon="trophy-outline" title="Do ligi" onPress={() => close('/liga')} />
          : <Btn icon="arrow-right" title={i === 0 ? 'Pokaż, jak to działa' : 'Dalej'} onPress={() => go(1)} />}</View>
      </View>
      {last && <Pressable onPress={() => close('/zasady')} accessibilityRole="link" style={{ alignSelf: 'center', paddingBottom: 12 }}><Text style={st.link}>Wszystkie zasady (przycisk ? u góry)</Text></Pressable>}
    </SafeAreaView>
  );
}

/** Wynik "Ty : Ola" jak na tablicy. */
const Board = ({ me, opp }: { me: number; opp: number }) => (
  <View style={st.board}>
    <Text style={st.side}>TY</Text>
    <Roll style={[st.led, glow]} value={`${me}:${opp}`} />
    <Text style={st.side}>OLA</Text>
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
  return { v: seq[k], k };
}

const Hint = ({ children, done }: { children: ReactNode; done?: boolean }) => <Text style={[st.hint, done && { color: C.fg }]}>{children}</Text>;

/** 1. Cel gry: liga znajomych i mecz z jednym z nich. */
function DemoGoal() {
  const rows: [string, number, boolean?][] = [['Kuba', 9], ['Ty', 7, true], ['Ola', 7], ['Marek', 4]];
  return (
    <View style={{ gap: 10 }}>
      <View style={st.table}>
        <Text style={st.tableH}>TWOJA LIGA · TABELA</Text>
        {rows.map(([n, p, me], k) => (
          <Rise key={n} delay={150 + k * 120} from={10} style={[st.tRow, me && { backgroundColor: 'rgba(255,176,0,0.12)' }]}>
            <Text style={st.tPos}>{k + 1}.</Text><Text style={[st.tName, me && { color: C.accent }]}>{n}</Text><Text style={st.tPts}>{p} pkt</Text>
          </Rise>))}
      </View>
      <Rise delay={800} from={10}><View style={st.vs}><Text style={st.vsT}>TY</Text><Icon name="sword-cross" size={22} color={C.accent} /><Text style={st.vsT}>OLA</Text><Text style={st.vsSub}>ten weekend</Text></View></Rise>
    </View>
  );
}

/** 2. Typ = gol: stuknij 1, X albo 2. */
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
      <View style={st.legend}><Text style={st.legT}><Text style={st.legB}>1</Text> wygra Arsenal</Text><Text style={st.legT}><Text style={st.legB}>X</Text> remis</Text><Text style={st.legT}><Text style={st.legB}>2</Text> wygra Chelsea</Text></View>
      <Hint done={pick != null}>{pick == null ? 'Spróbuj: stuknij, jak według Ciebie skończy się ten mecz.' : pick === 0 ? 'Trafione! Arsenal wygrał 2:1, więc masz 1 gola w meczu z Olą.' : 'Pudło: Arsenal wygrał 2:1. Nie masz gola, ale niczego nie tracisz. Spróbuj jeszcze raz.'}</Hint>
      {goal && <GoalBanner line="Arsenal 2:1 Chelsea" sub="+1 gol dla Ciebie w meczu z Olą" onDone={endGoal} />}
    </View>
  );
}

/** 3. Skreślenia: zabierz Oli 2 mecze. */
const PAIRS: [string, boolean][] = [['City–Brighton', true], ['Arsenal–Chelsea', false], ['Liverpool–Everton', true], ['Villa–Newcastle', false], ['Fulham–Brentford', false],
  ['Spurs–West Ham', false], ['Forest–Wolves', false], ['Palace–Hull', false], ['Bournem.–Coventry', false], ['United–Ipswich', true]];
function DemoBans() {
  const [out, setOut] = useState<number[]>([]);
  const full = out.length === BANS_PER_PLAYER;
  const easy = out.filter((k) => PAIRS[k][1]).length;
  return (
    <View style={{ gap: 8 }}>
      <View style={st.grid}>{PAIRS.slice(0, MATCHES_PER_ROUND).map(([p, fav], k) => {
        const on = out.includes(k);
        return (
          <Pressable key={p} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Skreśl ${p}`}
            onPress={() => { buzz.tap(); setOut(on ? out.filter((x) => x !== k) : full ? out : [...out, k]); }}
            style={[st.pair, on && { borderColor: C.loss, backgroundColor: 'rgba(255,71,71,0.12)' }, full && !on && { opacity: 0.5 }]}>
            <Text style={[st.pairT, on && { color: C.loss, textDecorationLine: 'line-through' }]} numberOfLines={1}>{p}</Text>
            {fav && <Text style={st.fav}>łatwy</Text>}
          </Pressable>);
      })}</View>
      <Hint done={full}>{!full ? `Stuknij ${BANS_PER_PLAYER - out.length} ${out.length ? 'mecz' : 'mecze'}, które zabierasz Oli.`
        : easy ? 'Dobrze: zabrałeś Oli łatwy mecz, w którym faworyt prawie na pewno wygra.' : 'Skreślone. Podpowiedź: najlepiej zabierać mecze „łatwe”, gdzie faworyt prawie na pewno wygra.'}</Hint>
    </View>
  );
}

/** 4. Karty piłkarzy i taktyki. */
const DEMO_CARDS = [
  { id: 'n', code: 'demo', name: 'Erling Haaland', kind: 'player', position: 'FWD', rating: 90, price: 80, goals: 12, assists: 2, cost: 30 },
  { id: 'm', code: 'mur', name: 'Mur', kind: 'tactic', cost: 10, effect: 'Kasuje 1. gola rywala' },
];
function DemoCards() {
  const [on, setOn] = useState<string[]>([]);
  const used = DEMO_CARDS.filter((c) => on.includes(c.id)).reduce((s, c) => s + c.cost, 0);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 12, justifyContent: 'center', alignItems: 'center' }}>
        {DEMO_CARDS.map((c, k) => (
          <Flip key={c.id} delay={200 + k * 250} style={{ width: 96 }}>
            <Card {...c} on={on.includes(c.id)} onPress={() => setOn(on.includes(c.id) ? on.filter((x) => x !== c.id) : [...on, c.id])} />
          </Flip>))}
        <View style={{ alignItems: 'center', minWidth: 70 }}>
          <Icon name="timer-outline" size={18} color={C.accent} />
          <Roll style={[st.led, { fontSize: 34, lineHeight: 36 }, glow]} value={`${MINUTES_PER_WEEKEND - used}'`} />
          <Text style={st.side}>ZOSTAŁO</Text>
        </View>
      </View>
      <Hint done={on.length > 0}>{on.length === 2 ? 'Obie zagrane. Ola zobaczy Twoje karty dopiero, gdy zaczną się mecze.' : on.length ? 'Zagrana! Liczba w kółku to koszt w minutach. Zagraj drugą.' : 'Stuknij kartę, żeby ją zagrać.'}</Hint>
    </View>
  );
}

/** 5. Weekend: przykładowy mecz Ty kontra Ola, zdarzenie po zdarzeniu. */
const EVENTS: [string, string, number, number][] = [
  ['Sob. · Liverpool 2:0 Everton', 'Twój typ „1” trafiony', 1, 0],
  ['Sob. · Man City 3:0 Brighton, Haaland strzela', 'Twoja karta Haalanda: +2', 3, 0],
  ['Sob. · Arsenal 1:1 Chelsea', 'Typ Oli „X” trafiony', 3, 1],
  ['Niedz. · Villa 2:0 Newcastle', 'Typ Oli „1” trafiony… ale Twój Mur kasuje tego gola', 3, 1],
  ['Niedz. · Spurs 0:1 West Ham', 'Twój typ „1” pudło, nic się nie dzieje', 3, 1],
];
function DemoMatch() {
  const { k } = useSeq(EVENTS.map((_, n) => n), 1500);
  useEffect(() => { if (EVENTS[k][2] + EVENTS[k][3] > (k ? EVENTS[k - 1][2] + EVENTS[k - 1][3] : 0)) buzz.hit(); }, [k]);
  return (
    <View style={{ gap: 8 }}>
      <Board me={EVENTS[k][2]} opp={EVENTS[k][3]} />
      {EVENTS.slice(0, k + 1).map(([what, eff], n) => (
        <Rise key={n} from={12} style={st.ev}>
          <Text style={st.evWhat}>{what}</Text>
          <Text style={[st.evEff, { color: eff.includes('Oli') && !eff.includes('Mur') ? C.loss : eff.includes('pudło') ? C.muted : C.win }]}>{eff}</Text>
        </Rise>))}
      {k === EVENTS.length - 1 && <Rise from={8}><Text style={[st.win, { textAlign: 'center' }]}>KONIEC: WYGRYWASZ 3:1</Text></Rise>}
    </View>
  );
}

/** 6. Nagroda: punkty w tabeli i monety. */
function DemoReward() {
  const coins = COINS.win + 3 * COINS.perGoal;
  return (
    <View style={{ gap: 10 }}>
      <View style={st.rewards}>
        <View style={st.tile}><Text style={st.tileV}>+3</Text><Text style={st.tileL}>punkty w tabeli</Text></View>
        <View style={st.tile}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="circle-multiple" size={20} color={C.accent} style={glow} /><CountUp to={coins} prefix="+" style={st.tileV} /></View><Text style={st.tileL}>monet ({COINS.win} za wygraną + {COINS.perGoal} za każdego z 3 goli)</Text></View>
      </View>
      <Hint done>Za {TIER_PRICE.silver} monet kupisz w Sklepie srebrnego piłkarza. Lepsi piłkarze = więcej goli w kolejnych kolejkach.</Hint>
    </View>
  );
}

/** 7. Co zrobić teraz. */
function DemoTodo() {
  const todo: [IconName, string, string][] = [
    ['trophy-outline', 'Liga', 'Załóż ligę i wyślij znajomym kod albo wpisz kod od nich.'],
    ['close-circle-outline', 'Skreślenia', `Zabierz rywalowi ${BANS_PER_PLAYER} mecze (do 24 h przed pierwszym meczem kolejki).`],
    ['ticket-outline', 'Kupon', `Wytypuj ${PICKS_PER_PLAYER} mecze (do pierwszego meczu kolejki).`],
    ['cards-outline', 'Ręka', 'Zagraj karty (też do pierwszego meczu). Potem już tylko kibicujesz.'],
  ];
  return <View style={{ gap: 8 }}>{todo.map(([icon, tab, t], k) => (
    <Rise key={tab} delay={100 + k * 120} from={10} style={st.todo}>
      <View style={st.num}><Text style={st.numT}>{k + 1}</Text></View>
      <View style={{ flex: 1 }}><View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name={icon} size={16} color={C.accent} /><Text style={st.team}>{tab}</Text></View><Text style={st.hint2}>{t}</Text></View>
    </Rise>))}</View>;
}

const STEPS: { eyebrow: string; icon: IconName; title: string; text: string[]; why?: string; Demo: () => ReactNode }[] = [
  { eyebrow: 'O co chodzi', icon: 'account-group-outline', title: 'Pokonaj znajomych w lidze',
    text: ['Zakładasz ligę ze znajomymi. W każdej kolejce Premier League grasz mecz z jednym z nich, na przykład z Olą.',
      'Nikt tu nie kopie piłki. Gole strzelasz, przewidując wyniki prawdziwych meczów. Kto ma więcej goli, wygrywa i rośnie w tabeli.'],
    why: 'Nic nie obstawiasz i nie płacisz. To gra o tabelę i o to, kto lepiej zna się na piłce.', Demo: DemoGoal },
  { eyebrow: 'Skąd gole · typy', icon: 'ticket-outline', title: 'Trafisz wynik = masz gola',
    text: [`Typ to Twoje przewidywanie, jak skończy się mecz. W każdej kolejce wybierasz ${PICKS_PER_PLAYER} mecze i dla każdego stukasz 1, X albo 2.`],
    why: `Płomień przy liczbie oznacza trudny typ (kurs ${RISKY_ODDS.toFixed(2)} lub więcej). Trafisz taki = 2 gole zamiast 1.`, Demo: DemoPick },
  { eyebrow: 'Zanim zaczniesz typować', icon: 'close-circle-outline', title: 'Zabierz rywalowi 2 mecze',
    text: [`Kolejka ma ${MATCHES_PER_ROUND} meczów. Na początku każde z Was skreśla drugiemu ${BANS_PER_PLAYER} z nich. Skreślonego meczu rywal nie może typować.`],
    why: 'Zabierasz Oli łatwe gole. Ona robi to samo Tobie, więc zostaje Ci 8 meczów do wyboru.', Demo: DemoBans },
  { eyebrow: 'Skąd gole · karty', icon: 'cards-outline', title: 'Karty dorzucają gole',
    text: ['Masz talię kart z prawdziwymi piłkarzami. Gdy Twój napastnik strzeli gola w swoim prawdziwym meczu, Ty dostajesz +2. Nie musisz typować jego meczu.',
      `Taktyki (np. Mur) psują plan rywalowi. Każda karta kosztuje minuty, a na kolejkę masz ${MINUTES_PER_WEEKEND}.`],
    why: 'Karty to druga droga do goli i sposób, żeby zatrzymać rywala.', Demo: DemoCards },
  { eyebrow: 'Weekend', icon: 'whistle', title: 'Mecz z Olą na żywo',
    text: ['Gdy zaczyna się pierwszy mecz kolejki, typy i karty są zamknięte, a karty obu stron się odsłaniają. Gole wpadają, gdy grają prawdziwe drużyny. Zobacz przykład:'],
    Demo: DemoMatch },
  { eyebrow: 'Po kolejce', icon: 'circle-multiple', title: 'Punkty i monety',
    text: [`Wygrana daje 3 punkty w tabeli ligi, remis 1. Za każdy mecz dostajesz też monety: ${COINS.win} za wygraną, ${COINS.draw} za remis, ${COINS.loss} za porażkę i ${COINS.perGoal} za każdego swojego gola.`],
    why: 'Monet nie da się kupić ani wypłacić. Zdobywasz je tylko grając.', Demo: DemoReward },
  { eyebrow: 'Twoja pierwsza kolejka', icon: 'flag-checkered', title: 'Co teraz zrobić',
    text: ['Tak wygląda każda kolejka. Zacznij od ligi:'], Demo: DemoTodo },
];

const st = StyleSheet.create({
  full: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  count: { color: C.accent, fontFamily: F.display, fontSize: 20 },
  dots: { flexDirection: 'row', gap: 5, flex: 1 },
  dot: { flex: 1, maxWidth: 34, height: 4, borderRadius: 2, backgroundColor: C.line },
  dotOn: { backgroundColor: C.accent },
  skip: { color: C.muted, fontWeight: '700', fontSize: 14 },
  body: { padding: 16, paddingTop: 4, maxWidth: 520, width: '100%', alignSelf: 'center' },
  eyebrow: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '700' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { color: C.fg, fontFamily: F.display, fontSize: 34, lineHeight: 36, textTransform: 'uppercase', flex: 1 },
  text: { color: C.fg, fontSize: 16, lineHeight: 23 },
  why: { flexDirection: 'row', gap: 8, backgroundColor: 'rgba(255,176,0,0.08)', borderLeftWidth: 3, borderLeftColor: C.accent, borderRadius: 8, padding: 10 },
  whyT: { color: C.fg, fontSize: 14, lineHeight: 20, flex: 1 },
  hint: { color: C.muted, fontSize: 14, lineHeight: 19, textAlign: 'center' },
  hint2: { color: C.muted, fontSize: 13.5, lineHeight: 18 },
  link: { color: C.muted, fontSize: 13, textDecorationLine: 'underline' },
  nav: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 12, maxWidth: 520, width: '100%', alignSelf: 'center', borderTopWidth: 1, borderTopColor: C.line },
  board: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18, backgroundColor: '#050505', borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingVertical: 4 },
  side: { color: C.muted, fontWeight: '800', fontSize: 12, letterSpacing: 1 },
  led: { color: C.accent, fontFamily: F.display, fontSize: 52, lineHeight: 56, textAlign: 'center' },
  table: { backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 10, gap: 4 },
  tableH: { color: C.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginBottom: 2 },
  tRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, paddingHorizontal: 6, borderRadius: 6 },
  tPos: { color: C.muted, fontFamily: F.display, fontSize: 18, width: 22 },
  tName: { color: C.fg, fontWeight: '700', fontSize: 15, flex: 1 },
  tPts: { color: C.accent, fontFamily: F.display, fontSize: 20 },
  vs: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: '#050505', borderRadius: 12, borderWidth: 1, borderColor: C.accent, paddingVertical: 8, flexWrap: 'wrap' },
  vsT: { color: C.accent, fontFamily: F.display, fontSize: 30, lineHeight: 32 },
  vsSub: { color: C.muted, fontSize: 12, width: '100%', textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  pair: { width: '48%', borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingVertical: 7, paddingHorizontal: 8, backgroundColor: C.surface2, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pairT: { color: C.fg, fontSize: 12.5, fontWeight: '700', flex: 1 },
  fav: { color: C.win, fontSize: 10, fontWeight: '800' },
  match: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface2, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: C.line },
  team: { color: C.fg, fontWeight: '700', fontSize: 15 },
  pick: { width: 50, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingVertical: 4, alignItems: 'center', backgroundColor: C.bg },
  pickL: { color: C.fg, fontFamily: F.display, fontSize: 24, lineHeight: 24 },
  pickO: { color: C.muted, fontSize: 11, fontWeight: '700' },
  legend: { flexDirection: 'row', justifyContent: 'space-around' },
  legT: { color: C.muted, fontSize: 12.5 },
  legB: { color: C.accent, fontFamily: F.display, fontSize: 17 },
  ev: { backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.line, paddingVertical: 7, paddingHorizontal: 10 },
  evWhat: { color: C.fg, fontWeight: '700', fontSize: 13.5 },
  evEff: { fontSize: 13, fontWeight: '700' },
  win: { color: C.win, fontFamily: F.display, fontSize: 28, letterSpacing: 1 },
  rewards: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 12, padding: 12, gap: 2 },
  tileV: { color: C.accent, fontFamily: F.display, fontSize: 40, lineHeight: 42 },
  tileL: { color: C.muted, fontSize: 12.5, lineHeight: 17 },
  todo: { flexDirection: 'row', gap: 10, backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.line, padding: 10 },
  num: { width: 28, height: 28, borderRadius: 14, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  numT: { color: C.accentInk, fontFamily: F.display, fontSize: 20, lineHeight: 24 },
});
