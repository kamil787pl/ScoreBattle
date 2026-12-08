import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { supabase } from '../lib/supabase';
import { C, F, glow, tint } from '../lib/theme';
import { Btn, Card, Icon, type IconName, TACTIC_ICON } from './ui';
import { CountUp, Flip, GoalBanner, Rise, Roll, buzz } from './fx';
import { BANS_PER_PLAYER, COINS, DECK_SIZE, sellPrice, HAND_SIZE, TACTIC_PRICE, cardCost, coinsFor, goalValue, MATCHES_PER_ROUND, MINUTES_PER_WEEKEND, PICKS_PER_PLAYER, RISKY_ODDS, SPY_COST, TIER_PRICE } from '../../supabase/functions/_shared/rules.ts';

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
    const show = () => { pending = false; Object.assign(demo, { bans: [], picks: {}, cards: [], auto: false, me: 0, opp: 0 }); setI(0); setOpen(true); };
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
        <Text style={st.tableH}>TWOJA LIGA · TABELA SEZONU</Text>
        {rows.map(([n, p, me], k) => (
          <Rise key={n} delay={150 + k * 120} from={10} style={[st.tRow, me && { backgroundColor: tint(0.12) }]}>
            <Text style={st.tPos}>{k + 1}.</Text><Text style={[st.tName, me && { color: C.accent }]}>{n}</Text><Text style={st.tPts}>{p} pkt</Text>
          </Rise>))}
      </View>
      <Rise delay={800} from={10}><View style={st.vs}><Text style={st.vsT}>TY</Text><Icon name="sword-cross" size={22} color={C.accent} /><Text style={st.vsT}>OLA</Text><Text style={st.vsSub}>ten weekend</Text></View></Rise>
    </View>
  );
}

// Wspólny stan przykładu: to, co gracz zrobi w krokach (skreślenia, typy, karty), rozliczamy w kroku "po meczach".
const demo = { bans: [] as string[], picks: {} as Record<string, number>, cards: [] as string[], auto: false, me: 0, opp: 0 };
const L = ['1', 'X', '2'];
const START_COINS = 100; // profiles.coins default 100 w migracji init
const outOf = ([h, a]: [number, number]) => (h > a ? 0 : h === a ? 1 : 2);

/** 2. Skreślenia: zabierz Oli 2 mecze. */
const PAIRS: [string, boolean][] = [['City–Brighton', true], ['Arsenal–Chelsea', false], ['Liverpool–Everton', true], ['Villa–Newcastle', false], ['Fulham–Brentford', false],
  ['Spurs–West Ham', false], ['Forest–Wolves', false], ['Palace–Hull', false], ['Bournem.–Coventry', false], ['United–Ipswich', true]];
const BANNED_FOR_ME = ['Liverpool–Everton', 'United–Ipswich'];
// Najmocniejsze karty w ręce Oli (pokazuje je szpieg): [piłkarz, drużyna, mecz]
const OLA_CARDS: [string, string, string][] = [['Mohamed Salah', 'Liverpool', 'Liverpool–Everton'], ['Bukayo Saka', 'Arsenal', 'Arsenal–Chelsea']];
function DemoBans() {
  const [out, setOut] = useState<string[]>(demo.bans);
  useEffect(() => { demo.bans = out; }, [out]);
  const full = out.length === BANS_PER_PLAYER;
  const easy = out.filter((p) => PAIRS.find((x) => x[0] === p)?.[1]).length;
  const [spy, setSpy] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {!spy ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Wyślij szpiega" onPress={() => { buzz.hit(); setSpy(true); }} style={st.spyBtn}>
          <Icon name="incognito" size={20} color={C.accent} />
          <Text style={st.spyT}>Wyślij szpiega ({SPY_COST}'): podejrzyj 2 najmocniejsze karty Oli</Text>
        </Pressable>
      ) : (
        <View style={st.spyBox}>
          <Text style={st.revealH}>SZPIEG: W RĘCE OLI SĄ</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>{OLA_CARDS.map(([n, team], k) => (
            <Flip key={n} delay={150 + k * 300} style={{ flex: 1 }}>
              <View style={[st.pair, { width: '100%', borderColor: C.accent }]}>
                <View style={{ flex: 1 }}><Text style={st.pairT}>{n}</Text><Text style={st.hint2}>{team}</Text></View>
              </View>
            </Flip>))}</View>
          <Text style={st.hint2}>Skreśl ich mecze, a te karty Oli nie zapunktują.</Text>
        </View>
      )}
      <View style={st.grid}>{PAIRS.slice(0, MATCHES_PER_ROUND).map(([p, fav]) => {
        const on = out.includes(p);
        return (
          <Pressable key={p} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Skreśl ${p}`}
            onPress={() => { buzz.tap(); setOut(on ? out.filter((x) => x !== p) : full ? out : [...out, p]); }}
            style={[st.pair, on && { borderColor: C.loss, backgroundColor: 'rgba(255,71,71,0.12)' }, full && !on && { opacity: 0.5 }]}>
            <Text style={[st.pairT, on && { color: C.loss, textDecorationLine: 'line-through' }]} numberOfLines={1}>{p}</Text>
            {spy && OLA_CARDS.some((c) => c[2] === p) ? <Icon name="incognito" size={13} color={C.accent} /> : fav && <Text style={st.fav}>łatwy</Text>}
          </Pressable>);
      })}</View>
      <Hint done={full}>{!full ? `Stuknij ${BANS_PER_PLAYER - out.length} ${out.length ? 'mecz' : 'mecze'}, które zabierasz Oli. Ola w tym samym czasie, też w ciemno, skreśla 2 mecze Tobie.`
        : easy ? 'Dobrze, zabrałeś Oli łatwy mecz.' : 'Skreślone. Najlepiej zabierać mecze „łatwe”, gdzie faworyt prawie na pewno wygra.'}</Hint>
      {full && <Rise delay={500} from={16} style={st.reveal}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name="eye-outline" size={18} color={C.accent} /><Text style={st.revealH}>ODKRYCIE: OLA SKREŚLIŁA TOBIE</Text></View>
        <View style={{ flexDirection: 'row', gap: 8 }}>{BANNED_FOR_ME.map((p, k) => (
          <Flip key={p} delay={900 + k * 350} style={{ flex: 1 }}>
            <View style={[st.pair, { width: '100%', borderColor: C.loss, backgroundColor: 'rgba(255,71,71,0.12)' }]}>
              <Text style={[st.pairT, { color: C.loss, textDecorationLine: 'line-through' }]} numberOfLines={1}>{p}</Text>
            </View>
          </Flip>))}</View>
        <Text style={st.hint2}>Tych 2 meczów nie wytypujesz. Twoi piłkarze z tych drużyn (Liverpool, Everton, Man United, Ipswich) też nie zdobędą w tej kolejce punktów. Zostaje Ci 8 meczów.</Text>
      </Rise>}
    </View>
  );
}

/** 3. Typy: 3 z 8 meczów, jak w grze. Wynik dopiero po meczach (krok 5). */
const MATCHES: { key: string; h: string; a: string; odds: [number, number, number]; res: [number, number] }[] = [
  { key: 'City–Brighton', h: 'Man City', a: 'Brighton', odds: [1.45, 4.8, 6.5], res: [3, 0] },
  { key: 'Arsenal–Chelsea', h: 'Arsenal', a: 'Chelsea', odds: [2.05, 3.4, 3.6], res: [1, 1] },
  { key: 'Villa–Newcastle', h: 'Aston Villa', a: 'Newcastle', odds: [2.4, 3.4, 2.9], res: [2, 0] },
  { key: 'Fulham–Brentford', h: 'Fulham', a: 'Brentford', odds: [2.2, 3.3, 3.6], res: [0, 2] },
  { key: 'Spurs–West Ham', h: 'Tottenham', a: 'West Ham', odds: [1.9, 3.7, 3.9], res: [0, 1] },
  { key: 'Forest–Wolves', h: 'Forest', a: 'Wolves', odds: [2.1, 3.3, 3.5], res: [1, 1] },
  { key: 'Palace–Hull', h: 'Palace', a: 'Hull', odds: [1.75, 3.6, 4.6], res: [2, 0] },
  { key: 'Bournem.–Coventry', h: 'Bournemouth', a: 'Coventry', odds: [1.95, 3.6, 3.8], res: [3, 1] },
];
function DemoPick() {
  const [picks, setPicks] = useState<Record<string, number>>(demo.picks);
  const [msg, setMsg] = useState('');
  useEffect(() => { demo.picks = picks; }, [picks]);
  const n = Object.keys(picks).length;
  const tap = (key: string, k: number) => {
    if (picks[key] === k) { const { [key]: _, ...rest } = picks; setPicks(rest); setMsg(''); return; }
    if (!(key in picks) && n >= PICKS_PER_PLAYER) { setMsg(`Masz już ${PICKS_PER_PLAYER} typy. Stuknij wybrany, żeby go zdjąć.`); return; }
    buzz.tap(); setPicks({ ...picks, [key]: k }); setMsg('');
  };
  return (
    <View style={{ gap: 6 }}>
      <View style={st.legend}><Text style={st.legT}><Text style={st.legB}>1</Text> wygra gospodarz</Text><Text style={st.legT}><Text style={st.legB}>X</Text> remis</Text><Text style={st.legT}><Text style={st.legB}>2</Text> wygra gość</Text></View>
      {MATCHES.map((m) => (
        <View key={m.key} style={[st.mRow, m.key in picks && { borderColor: C.accent }]}>
          <View style={{ flex: 1 }}><Text style={st.mTeam} numberOfLines={1}>{m.h}</Text><Text style={st.mTeam} numberOfLines={1}>{m.a}</Text></View>
          {m.odds.map((o, k) => {
            const on = picks[m.key] === k;
            return (
              <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${m.h} ${m.a} typ ${L[k]}`} onPress={() => tap(m.key, k)}
                style={[st.pick, on && { backgroundColor: C.accent, borderColor: C.accent }]}>
                <Text style={[st.pickL, on && { color: C.accentInk }]}>{L[k]}</Text>
                <Text style={[st.pickO, on && { color: C.accentInk }]}>{o >= RISKY_ODDS ? <Icon name="fire" size={11} color={on ? C.accentInk : C.accent} /> : null}{o.toFixed(2)}</Text>
              </Pressable>);
          })}
        </View>))}
      {BANNED_FOR_ME.map((p) => (
        <View key={p} style={[st.mRow, { opacity: 0.55, borderColor: C.loss }]} accessibilityLabel={`${p}: skreślony przez Olę`}>
          <Text style={[st.mTeam, { flex: 1, textDecorationLine: 'line-through' }]}>{p}</Text>
          <Icon name="close-circle-outline" size={16} color={C.loss} /><Text style={[st.fav, { color: C.loss, flexShrink: 0, paddingRight: 4 }]}>skreśliła Ola</Text>
        </View>))}
      <Text style={[st.count, { textAlign: 'center' }]}>WYBRANE {n}/{PICKS_PER_PLAYER}</Text>
      <Hint done={n === PICKS_PER_PLAYER}>{msg || (n === PICKS_PER_PLAYER ? 'Typy zapisane. Wynik poznasz dopiero po meczach. Teraz karty.' : `Wybierz ${PICKS_PER_PLAYER - n} ${PICKS_PER_PLAYER - n === 1 ? 'mecz' : 'mecze'}: stuknij 1, X albo 2.`)}</Hint>
    </View>
  );
}

/** 4. Karty piłkarzy i taktyki. */
const DEMO_CARDS = [
  { id: 'n', code: 'demo', name: 'Erling Haaland', kind: 'player', team: 'Man City', position: 'FWD', rating: 90, price: 80, goals: 12, assists: 2, cost: 30 },
  { id: 'm', code: 'mur', name: 'Mur', kind: 'tactic', cost: 10, effect: 'Kasuje 1. gola rywala' },
];
function DemoCards() {
  const [on, setOn] = useState<string[]>(demo.cards);
  useEffect(() => { demo.cards = on; }, [on]);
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
      <Hint done={on.length > 0}>{on.length === 2 ? 'Obie zagrane. Ola zobaczy Twoje karty dopiero, gdy zaczną się mecze.' : on.length ? 'Zagrana! Liczba w rogu karty (np. 30\') to koszt w minutach. Zagraj drugą.' : 'Stuknij kartę, żeby ją zagrać.'}</Hint>
    </View>
  );
}

/** 5. Po meczach: pobieramy wyniki, sprawdzamy typy i karty obu stron, liczymy wynik. */
type Ev = { sec: string; what: string; eff: string; me: number; opp: number };
function settleDemo(): Ev[] {
  // brakujące typy uzupełniamy, żeby przykład zawsze się rozliczył
  const picks = { ...demo.picks };
  demo.auto = Object.keys(picks).length < PICKS_PER_PLAYER;
  for (const m of MATCHES) if (Object.keys(picks).length < PICKS_PER_PLAYER && !(m.key in picks)) picks[m.key] = 0;
  const res = (m: (typeof MATCHES)[number]) => `${m.h} ${m.res[0]}:${m.res[1]} ${m.a}`;
  const ev: Ev[] = MATCHES.filter((m) => m.key in picks).map((m) => {
    const p = picks[m.key], hit = outOf(m.res) === p, g = hit ? goalValue(m.odds[p]) : 0;
    return { sec: 'Twoje typy', what: res(m), eff: hit ? `Twój typ „${L[p]}”: trafiony, +${g}` : `Twój typ „${L[p]}”: pudło, 0`, me: g, opp: 0 };
  });
  if (demo.cards.includes('n')) {
    ev.push({ sec: 'Twoje karty', what: 'Haaland strzelił gola dla City', eff: 'Twoja karta Haalanda: +2', me: 2, opp: 0 });
    if (picks['City–Brighton'] === 0) ev.push({ sec: 'Twoje karty', what: 'Combo: typowałeś wygraną City', eff: 'Karta dała punkty i typ trafiony: +1', me: 1, opp: 0 });
  }
  // Ola typuje mecze, których jej nie skreśliłeś
  const ola: [string, number][] = ([['Arsenal–Chelsea', 1], ['Villa–Newcastle', 0], ['Spurs–West Ham', 0], ['Palace–Hull', 0], ['Fulham–Brentford', 0]] as [string, number][])
    .filter(([k]) => !demo.bans.includes(k)).slice(0, PICKS_PER_PLAYER);
  let mur = demo.cards.includes('m');
  for (const [k, p] of ola) {
    const m = MATCHES.find((x) => x.key === k)!, hit = outOf(m.res) === p, g = hit ? goalValue(m.odds[p]) : 0;
    if (hit && mur) { mur = false; ev.push({ sec: 'Typy Oli', what: res(m), eff: `Typ Oli „${L[p]}”: trafiony, ale Twój Mur kasuje tego gola`, me: 0, opp: g - 1 }); continue; }
    ev.push({ sec: 'Typy Oli', what: res(m), eff: hit ? `Typ Oli „${L[p]}”: trafiony, +${g} dla Oli` : `Typ Oli „${L[p]}”: pudło, 0`, me: 0, opp: g });
  }
  // karta Oli: Salah strzela w meczu Liverpoolu, chyba że skreśliłeś jej ten mecz
  ev.push(demo.bans.includes('Liverpool–Everton')
    ? { sec: 'Karty Oli', what: 'Liverpool 2:0 Everton, Salah strzelił', eff: 'Karta Oli: Salah 0, bo skreśliłeś jej ten mecz', me: 0, opp: 0 }
    : { sec: 'Karty Oli', what: 'Liverpool 2:0 Everton, Salah strzelił', eff: 'Karta Oli: Salah +2 dla Oli', me: 0, opp: 2 });
  return ev;
}
function DemoSettle() {
  const [ev] = useState(settleDemo);
  const fetch = useSeq([0, 1, 2, 3, 4, 5, 6, 7, 8], 260);
  const fetched = fetch.k === 8;
  const [k, setK] = useState(-1);
  useEffect(() => {
    if (!fetched || k >= ev.length) return;
    const t = setTimeout(() => { setK(k + 1); if (k + 1 < ev.length && ev[k + 1].me + ev[k + 1].opp > 0) buzz.hit(); }, k < 0 ? 500 : 1000);
    return () => clearTimeout(t);
  }, [fetched, k, ev]);
  const shown = ev.slice(0, Math.max(0, k + 1));
  const me = shown.reduce((s, e) => s + e.me, 0), opp = shown.reduce((s, e) => s + e.opp, 0);
  const done = k >= ev.length;
  useEffect(() => { if (done) { demo.me = me; demo.opp = opp; buzz.win(); } }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ gap: 8 }}>
      <View style={st.fetch}>
        <Icon name={fetched ? 'check-circle' : 'cloud-download-outline'} size={18} color={fetched ? C.win : C.accent} />
        <Text style={st.fetchT}>{fetched ? 'Wyniki pobrane: 8/8 meczów i gole piłkarzy' : `Pobieramy wyniki meczów… ${fetch.v}/8`}</Text>
      </View>
      {fetched && <Board me={me} opp={opp} />}
      {shown.map((e, n) => (<View key={n} style={{ gap: 6 }}>
        {(n === 0 || shown[n - 1].sec !== e.sec) && <Text style={st.secH}>{e.sec.toUpperCase()}</Text>}
        <Rise from={12} style={st.ev}>
          <Text style={st.evWhat}>{e.what}</Text>
          <Text style={[st.evEff, { color: e.opp > 0 ? C.loss : e.me > 0 || /Mur|skreśliłeś/.test(e.eff) ? C.win : C.muted }]}>{e.eff}</Text>
        </Rise></View>))}
      {done && <View style={st.sum}>
        <Text style={st.sumT}>Ty: {ev.filter((e) => e.sec === 'Twoje typy').reduce((s, e) => s + e.me, 0)} z typów + {ev.filter((e) => e.sec === 'Twoje karty').reduce((s, e) => s + e.me, 0)} z kart = <Text style={{ color: C.accent }}>{me}</Text></Text>
        <Text style={st.sumT}>Ola: {ev.filter((e) => e.sec === 'Typy Oli').reduce((s, e) => s + e.opp, 0)} z typów{ev.some((e) => e.eff.includes('Mur')) ? ' (po Murze)' : ''} + {ev.filter((e) => e.sec === 'Karty Oli').reduce((s, e) => s + e.opp, 0)} z kart = <Text style={{ color: C.accent }}>{opp}</Text></Text>
      </View>}
      {done && <Rise from={8}><Text style={[st.win, { textAlign: 'center', color: me > opp ? C.win : me === opp ? C.draw : C.loss }]}>
        KONIEC: {me > opp ? 'WYGRYWASZ' : me === opp ? 'REMIS' : 'PRZEGRYWASZ'} {me}:{opp}</Text></Rise>}
      {done && demo.auto && <Hint>Brakujące typy uzupełniliśmy za Ciebie, żeby pokazać rozliczenie.</Hint>}
    </View>
  );
}

/** 6. Nagroda: punkty w tabeli i monety z wyniku przykładu. */
function DemoReward() {
  const { me, opp } = demo, coins = coinsFor(me, opp), base = coins - COINS.perGoal * me;
  const pts = me > opp ? 3 : me === opp ? 1 : 0;
  return (
    <View style={{ gap: 10 }}>
      <Text style={[st.count, { textAlign: 'center' }]}>TWÓJ MECZ Z OLĄ: {me}:{opp}</Text>
      <View style={st.rewards}>
        <View style={st.tile}><Text style={st.tileV}>+{pts}</Text><Text style={st.tileL}>{pts === 1 ? 'punkt' : 'punkty'} w tabeli</Text></View>
        <View style={st.tile}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Icon name="circle-multiple" size={20} color={C.accent} style={glow} /><CountUp to={coins} prefix="+" style={st.tileV} /></View>
          <Text style={st.tileL}>monet ({base} za {me > opp ? 'wygraną' : me === opp ? 'remis' : 'porażkę'} + {COINS.perGoal} × {me} {me === 1 ? 'gol' : 'gole'})</Text></View>
      </View>
      <Hint done>Za {TIER_PRICE.silver} monet kupisz w Sklepie srebrnego piłkarza. Lepsi piłkarze = więcej goli w kolejnych kolejkach.</Hint>
    </View>
  );
}

/** Talia → ręka → zagrane → wymiana: 15 kart na przykładzie, krok po kroku. */
const FLOW_HAND = new Set([0, 2, 4, 5, 7, 9, 11, 13].slice(0, HAND_SIZE));
const FLOW_PLAYED: Record<number, number> = { 2: 30, 5: 20, 9: 10 }; // karta → minuty
const FLOW_SOLD = 14; // w kroku "Wymiana" ten piłkarz idzie do sprzedaży, a na jego miejsce wchodzi nowy
const FLOW: [string, string, string][] = [
  ['Talia', `${DECK_SIZE} piłkarzy`, `Talia to wszyscy Twoi piłkarze, najwyżej ${DECK_SIZE}, w tym co najmniej 1 bramkarz. Nic nie układasz: każdy kupiony piłkarz od razu do niej trafia.`],
  ['Ręka', `${HAND_SIZE} z ${DECK_SIZE}`, `Przed każdą kolejką gra losuje Ci z talii ${HAND_SIZE} piłkarzy. Tylko nimi grasz w tej kolejce.`],
  ['Zagrane', `60' z ${MINUTES_PER_WEEKEND}'`, `Z ręki zagrywasz tylu piłkarzy, ilu zmieścisz w ${MINUTES_PER_WEEKEND} minutach. Tu: złoty napastnik 30', srebrny pomocnik 20', brązowy obrońca 10'.`],
  ['Wymiana', `+${sellPrice(TIER_PRICE.bronze)} monet`, `Talia pełna, a chcesz nowego piłkarza? Najpierw sprzedajesz któregoś (w Sklepie albo w zakładce Ręka → Talia) za połowę ceny (brąz ${sellPrice(TIER_PRICE.bronze)}, srebro ${sellPrice(TIER_PRICE.silver)}, złoto ${sellPrice(TIER_PRICE.gold)} monet), potem kupujesz nowego.`],
];
function DemoFlow() {
  const [ph, setPh] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || ph >= FLOW.length - 1) return;
    const t = setTimeout(() => { buzz.tap(); setPh(ph + 1); }, ph === 0 ? 2200 : 2600);
    return () => clearTimeout(t);
  }, [ph, auto]);
  const look = (k: number) => {
    if (ph === 3) return [st.mini, st.miniDeck, k === FLOW_SOLD && st.miniSold];
    if (ph >= 2 && FLOW_PLAYED[k]) return [st.mini, st.miniPlay];
    if (ph >= 1 && FLOW_HAND.has(k)) return [st.mini, st.miniHand];
    return [st.mini, st.miniDeck];
  };
  return (
    <View style={{ gap: 10 }}>
      <View style={st.chips}>{FLOW.map(([n], k) => (
        <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: ph === k }} onPress={() => { buzz.tap(); setAuto(false); setPh(k); }} style={[st.chip, ph === k && st.chipOn]}>
          <Text style={[st.chipT, ph === k && { color: C.accentInk }]}>{k + 1}. {n}</Text>
        </Pressable>))}</View>
      <View style={st.minis} accessibilityLabel={`${FLOW[ph][0]}: ${FLOW[ph][1]}`}>
        {[...Array(DECK_SIZE).keys()].map((k) => (
          <View key={k} style={look(k)}>
            {k === 0 && <Text style={st.miniT}>BR</Text>}
            {ph === 2 && FLOW_PLAYED[k] ? <Text style={[st.miniT, { color: C.accentInk }]}>{FLOW_PLAYED[k]}'</Text> : null}
            {ph === 3 && k === FLOW_SOLD ? <Text style={[st.miniT, { color: C.loss }]}>+{sellPrice(TIER_PRICE.bronze)}</Text> : null}
          </View>))}
        {ph === 3 && <Rise delay={700} from={10}><View style={[st.mini, st.miniNew]}><Icon name="plus" size={16} color={C.accentInk} /></View></Rise>}
      </View>
      <Rise key={ph} from={8} style={st.flowBox}>
        <Text style={st.flowH}>{FLOW[ph][0].toUpperCase()} <Text style={{ color: C.fg }}>· {FLOW[ph][1]}</Text></Text>
        <Text style={st.whyT}>{FLOW[ph][2]}</Text>
      </Rise>
      <View style={st.legendRow}>
        <View style={[st.dotL, { borderColor: C.accent }]} /><Text style={st.hint2}>talia</Text>
        <View style={[st.dotL, { backgroundColor: tint(0.45), borderColor: C.accent }]} /><Text style={st.hint2}>ręka</Text>
        <View style={[st.dotL, { backgroundColor: C.win, borderColor: C.win }]} /><Text style={st.hint2}>zagrane</Text>
      </View>
      {ph === FLOW.length - 1 && <Pressable onPress={() => { setAuto(true); setPh(0); }} accessibilityRole="button" style={{ alignSelf: 'center' }}><Text style={st.link}>Pokaż jeszcze raz</Text></Pressable>}
    </View>
  );
}

/** Karty piłkarzy: wybór pozycji i koloru, żeby zobaczyć, jak karta punktuje. */
type Pos = 'FWD' | 'MID' | 'DEF' | 'GK';
type Tier = 'bronze' | 'silver' | 'gold';
const POS_INFO: Record<Pos, [string, string, string, string]> = { // nazwa, przykład, drużyna, jak punktuje
  FWD: ['Napastnik', 'Erling Haaland', 'Man City', 'Strzeli gola w meczu swojej drużyny: +2.'],
  MID: ['Pomocnik', 'Declan Rice', 'Arsenal', 'W meczu swojej drużyny: +1 za gola i +1 za asystę.'],
  DEF: ['Obrońca', 'Virgil van Dijk', 'Liverpool', 'W meczu swojej drużyny: +1 za czyste konto i +1 za gola.'],
  GK: ['Bramkarz', 'David Raya', 'Arsenal', 'Czyste konto jego drużyny kasuje rywalowi 1 gola.'],
};
const TIER_INFO: Record<Tier, [string, number, string]> = { bronze: ['Brąz', 66, '60–71'], silver: ['Srebro', 77, '72–81'], gold: ['Złoto', 88, '82–92'] };
function DemoPlayers() {
  const [pos, setPos] = useState<Pos>('FWD');
  const [tier, setTier] = useState<Tier>('gold');
  const [name, ex, team, how] = POS_INFO[pos];
  const t = pos === 'GK' ? 'bronze' : tier; // bramkarze są na razie brązowi (forma = gole i asysty)
  return (
    <View style={{ gap: 10 }}>
      <Text style={st.secH}>STUKNIJ, ŻEBY ZOBACZYĆ, JAK PUNKTUJE KARTA</Text>
      <View style={st.chips}>{(Object.keys(POS_INFO) as Pos[]).map((p) => (
        <Pressable key={p} accessibilityRole="button" accessibilityState={{ selected: pos === p }} onPress={() => { buzz.tap(); setPos(p); }} style={[st.chip, pos === p && st.chipOn]}>
          <Text style={[st.chipT, pos === p && { color: C.accentInk }]}>{POS_INFO[p][0]}</Text>
        </Pressable>))}</View>
      {pos !== 'GK' && <View style={st.chips}>{(Object.keys(TIER_INFO) as Tier[]).map((x) => (
        <Pressable key={x} accessibilityRole="button" accessibilityState={{ selected: tier === x }} onPress={() => { buzz.tap(); setTier(x); }} style={[st.chip, tier === x && st.chipOn]}>
          <Text style={[st.chipT, tier === x && { color: C.accentInk }]}>{TIER_INFO[x][0]}</Text>
        </Pressable>))}</View>}
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Flip key={pos + t} style={{ width: 116 }}>
          <Card code="demo" name={ex} team={team} kind={pos === 'GK' ? 'gk' : 'player'} position={pos} rating={TIER_INFO[t][1]} price={TIER_PRICE[t]} goals={6} assists={4} clean_sheets={7} cost={cardCost(t, pos)}
            extra={{ form: ['w', 'w', 'd', 'l', 'w'], next: 'Arsenal', plays: 3, goals: pos === 'GK' ? 2 : 4 }} />
        </Flip>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={st.mTeam}>{name} · {team}</Text>
          <Text style={st.whyT}>{how}</Text>
          <Text style={st.hint2}>{TIER_INFO[t][0]}: ocena {TIER_INFO[t][2]}, w Sklepie {TIER_PRICE[t]} monet, zagranie {cardCost(t, pos)}'.</Text>
          {pos !== 'GK' && <Text style={st.hint2}>Combo +1: karta coś dała, a Ty trafiłeś typ „wygra {team}”.</Text>}
        </View>
      </View>
      <Hint>Kolor ramki (brąz, srebro, złoto) i numer na koszulce to forma piłkarza w tym sezonie, a koszulka ma barwy jego klubu. Lepsza forma = częściej punktuje, ale drożej kosztuje.</Hint>
      <Hint>Stuknij kółko ze strzałką na karcie, żeby ją obrócić. Na odwrocie: gole i asysty w sezonie (bramkarz: czyste konta drużyny), forma drużyny z 5 ostatnich meczów (W/R/P), najbliższy rywal i ile razy zagrałeś kartę oraz ile goli Ci dała.</Hint>
    </View>
  );
}

/** Taktyki: stuknij, żeby zobaczyć przykład z Olą. */
const TACTICS: [string, string, number, string, string][] = [
  ['pewniak', 'Pewniak', 30, 'Wybrany Twój typ liczy się podwójnie.', 'Trafiasz typ z Pewniakiem: 2 gole zamiast 1.'],
  ['kontra', 'Kontra', 10, 'Wskazujesz mecz. Jeśli typ Oli w nim nie wejdzie, masz +1.', 'Ola typuje wygraną Arsenalu, jest remis: Ty +1.'],
  ['mur', 'Mur', 10, 'Kasuje pierwszego gola Oli w wybranym meczu.', 'Ola trafia typ na Villę, ale Mur kasuje tego gola.'],
  ['przechwyt', 'Przechwyt', 20, 'Pierwszy punkt z karty piłkarza Oli przechodzi na Ciebie.', 'Salah daje Oli +2, z Przechwytem: Ola +1, Ty +1.'],
  ['faul', 'Faul', 20, 'Najlepsza karta piłkarza Oli w tej kolejce daje 0.', 'Salah strzela, ale po Faulu Ola nic za niego nie dostaje.'],
  ['pressing', 'Pressing', 30, 'Taktyki Oli w tej kolejce nie działają.', 'Ola zagrała Mur i Kontrę: obie przepadają. Dwa Pressingi kasują się nawzajem.'],
];
function DemoTactics() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={{ gap: 6 }}>
      {TACTICS.map(([code, name, cost, what, ex]) => (
        <Pressable key={code} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ expanded: open === code }} onPress={() => { buzz.tap(); setOpen(open === code ? null : code); }}
          style={[st.tac, open === code && { borderColor: C.accent }]}>
          <View style={st.tIcon}><Icon name={TACTIC_ICON[code]} size={20} color="#7fdcff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.mTeam}>{name} <Text style={{ color: C.accent }}>{cost}'</Text></Text>
            <Text style={st.hint2}>{what}</Text>
            {open === code && <Rise from={6}><Text style={[st.hint2, { color: C.fg, marginTop: 4 }]}>Przykład: {ex}</Text></Rise>}
          </View>
          <Icon name={open === code ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
        </Pressable>))}
      <Hint>Stuknij taktykę, żeby zobaczyć przykład.</Hint>
    </View>
  );
}

/** Sklep: wydaj monety z meczu z Olą. */
const SHOP: [string, string, number, string][] = [
  ['bronze', 'Piłkarz brązowy', TIER_PRICE.bronze, `ocena ${TIER_INFO.bronze[2]}`],
  ['silver', 'Piłkarz srebrny', TIER_PRICE.silver, `ocena ${TIER_INFO.silver[2]}`],
  ['gold', 'Piłkarz złoty', TIER_PRICE.gold, `ocena ${TIER_INFO.gold[2]}`],
  ['tactic', 'Taktyka (dowolna)', TACTIC_PRICE, 'jednorazowa'],
];
function DemoShop() {
  const start = START_COINS + coinsFor(demo.me, demo.opp);
  const [bought, setBought] = useState<string[]>([]);
  const [sold, setSold] = useState(0);
  const [msg, setMsg] = useState('');
  const deck = DECK_SIZE - 1 + bought.filter((b) => b !== 'tactic').length - sold; // przykład: w talii 14 piłkarzy
  const left = start + sold * sellPrice(TIER_PRICE.bronze) - bought.reduce((s, b) => s + SHOP.find((x) => x[0] === b)![2], 0);
  return (
    <View style={{ gap: 8 }}>
      <View style={st.wallet}><Icon name="circle-multiple" size={20} color={C.accent} style={glow} /><Roll style={[st.led, { fontSize: 36, lineHeight: 38 }, glow]} value={left} />
        <Text style={[st.hint2, { flex: 1 }]}>{START_COINS} na start + {coinsFor(demo.me, demo.opp)} z meczu z Olą{sold ? ` + ${sold * sellPrice(TIER_PRICE.bronze)} ze sprzedaży` : ''}</Text>
        <Text style={[st.count, { fontSize: 16 }, deck >= DECK_SIZE && { color: C.loss }]}>TALIA {deck}/{DECK_SIZE}</Text></View>
      <View style={st.grid}>{SHOP.map(([k, name, price, sub]) => (
        <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Kup: ${name}`} onPress={() => {
          if (price > left) { setMsg(`Za mało monet: ${name.toLowerCase()} kosztuje ${price}.`); return; }
          if (k !== 'tactic' && deck >= DECK_SIZE) { setMsg(`Talia pełna (${DECK_SIZE}/${DECK_SIZE}). Najpierw sprzedaj któregoś piłkarza.`); return; }
          buzz.win(); setBought([...bought, k]); setMsg('');
        }} style={[st.shopT, price > left && { opacity: 0.45 }]}>
          <Text style={st.mTeam}>{name}</Text><Text style={st.hint2}>{sub}</Text>
          <Text style={[st.pickL, { color: C.accent }]}>{price}</Text>
        </Pressable>))}</View>
      {deck >= DECK_SIZE && <Pressable accessibilityRole="button" accessibilityLabel="Sprzedaj brązowego piłkarza" onPress={() => { buzz.hit(); setSold(sold + 1); setMsg(`Sprzedane za ${sellPrice(TIER_PRICE.bronze)} monet (połowa ceny). Jest miejsce w talii.`); }} style={st.spyBtn}>
        <Icon name="cash-refund" size={20} color={C.accent} /><Text style={st.spyT}>Sprzedaj brązowego piłkarza za {sellPrice(TIER_PRICE.bronze)} monet</Text>
      </Pressable>}
      {bought.length > 0 && <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>{bought.map((b, n) => (
        <Flip key={n} style={{ width: 80 }}>
          {b === 'tactic' ? <Card code="mur" name="Mur" kind="tactic" cost={10} />
            : <Card code="demo" name={['Jarrod Bowen', 'Ollie Watkins', 'Cole Palmer'][['bronze', 'silver', 'gold'].indexOf(b)]} team={['', 'Aston Villa', 'Chelsea'][['bronze', 'silver', 'gold'].indexOf(b)]} kind="player" position="FWD" rating={TIER_INFO[b as Tier][1]} price={TIER_PRICE[b as Tier]} goals={5} assists={3} />}
        </Flip>))}</View>}
      <Hint done={bought.length > 0}>{msg || (bought.length ? 'Kupione! Piłkarz od razu jest w talii. Kupiony przed końcem skreśleń może trafić do ręki jeszcze w tej kolejce, później gra od następnej.' : `Stuknij, żeby kupić. W talii masz ${deck} piłkarzy, więc zmieści się jeszcze ${DECK_SIZE - deck}.`)}</Hint>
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
    why: 'Nic nie obstawiasz i nie płacisz. To gra o tabelę i o to, kto lepiej zna się na piłce. Przejdźmy razem jedną kolejkę.', Demo: DemoGoal },
  { eyebrow: 'Zanim zagrasz · karty', icon: 'cards-playing-outline', title: 'Talia i ręka',
    text: ['Drugie źródło goli to karty prawdziwych piłkarzy Premier League. Zobacz na przykładzie, jak piłkarz trafia z talii na mecz:'],
    Demo: DemoFlow },
  { eyebrow: 'Zanim zagrasz · karty', icon: 'account-star-outline', title: 'Jak punktuje karta',
    text: ['Karta piłkarza punktuje, gdy piłkarz coś zrobi w swoim prawdziwym meczu, nawet jeśli tego meczu nie typujesz. Ile dostaniesz, zależy od pozycji.'],
    why: `Na start dostajesz ${START_COINS} monet, losowego bramkarza i 4 taktyki. Resztę kart kupujesz w Sklepie.`, Demo: DemoPlayers },
  { eyebrow: 'Zanim zagrasz · taktyki', icon: 'strategy', title: 'Taktyki',
    text: [`Taktyki nie strzelają goli same. Wzmacniają Twoje typy albo psują plan rywalowi. Leżą w zapasie poza talią, kosztują po ${TACTIC_PRICE} monet, każdą zagrasz tylko raz, a po kolejce znika.`],
    Demo: DemoTactics },
  { eyebrow: 'Krok 1 · do 24 h przed meczami', icon: 'close-circle-outline', title: 'Zabierz rywalowi 2 mecze',
    text: [`Kolejka ma ${MATCHES_PER_ROUND} meczów. Najpierw każde z Was skreśla drugiemu ${BANS_PER_PLAYER} z nich. Skreślonego meczu rywal nie może typować, a jego piłkarze z tego meczu nie punktują.`,
      'Do końca skreśleń możesz jeszcze kupić piłkarzy i wymienić karty w ręce. Potem ręka się zamyka, a nowy piłkarz zagra od następnej kolejki.'],
    why: 'Zabierasz Oli łatwe gole. Ona robi to samo Tobie. Skreślenia obu stron odkrywają się zaraz po terminie, przed typowaniem.', Demo: DemoBans },
  { eyebrow: 'Krok 2 · do pierwszego meczu', icon: 'ticket-outline', title: `Wytypuj ${PICKS_PER_PLAYER} mecze`,
    text: [`Typ to Twoje przewidywanie wyniku. Z 8 meczów, które Ci zostały, wybierz ${PICKS_PER_PLAYER} i przy każdym stuknij 1, X albo 2. Trafiony typ = 1 gol, z płomieniem (kurs ${RISKY_ODDS.toFixed(2)}+) = 2 gole.`],
    why: 'Wyniku nie poznasz od razu. Typy sprawdzimy dopiero po prawdziwych meczach.', Demo: DemoPick },
  { eyebrow: 'Krok 3 · do pierwszego meczu', icon: 'cards-outline', title: 'Zagraj karty',
    text: [`Z ręki zagrywasz karty, ile zmieścisz w ${MINUTES_PER_WEEKEND} minutach. Haaland gra w City, a City nie jest Ci skreślone, więc jego karta może zapunktować. Mur postawisz na mecz, który typuje Ola.`],
    why: 'Ola zagrywa swoje karty w tym samym czasie. Zobaczycie je dopiero z pierwszym meczem kolejki.', Demo: DemoCards },
  { eyebrow: 'Krok 4 · po meczach', icon: 'cloud-download-outline', title: 'Wyniki i rozliczenie',
    text: ['Z pierwszym meczem kolejki typy i karty się zamykają i odsłaniają obu stronom. Po meczach aplikacja pobiera prawdziwe wyniki i gole piłkarzy, sprawdza typy i karty Twoje i Oli, i liczy wynik.'],
    why: 'W trakcie meczów widzisz wyniki na żywo. Ostateczne rozliczenie przychodzi ok. 4 h po ostatnim meczu kolejki.', Demo: DemoSettle },
  { eyebrow: 'Po kolejce', icon: 'circle-multiple', title: 'Punkty i monety',
    text: [`Wygrana daje 3 punkty w tabeli ligi, remis 1. Za każdy mecz dostajesz też monety: ${COINS.win} za wygraną, ${COINS.draw} za remis, ${COINS.loss} za porażkę i ${COINS.perGoal} za każdego swojego gola.`],
    why: 'Monet nie da się kupić ani wypłacić. Zdobywasz je tylko grając.', Demo: DemoReward },
  { eyebrow: 'Sklep', icon: 'storefront-outline', title: 'Wydaj monety',
    text: ['W Sklepie kupujesz piłkarzy (brąz, srebro, złoto) i taktyki. Spróbuj z monetami z meczu z Olą:'],
    why: `Złota karta to ok. 2 kolejki oszczędzania. Sprzedajesz za połowę ceny, więc wymiana piłkarza zawsze kosztuje. Taktyk się nie sprzedaje.`, Demo: DemoShop },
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
  why: { flexDirection: 'row', gap: 8, backgroundColor: tint(0.08), borderLeftWidth: 3, borderLeftColor: C.accent, borderRadius: 8, padding: 10 },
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
  mRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.surface2, borderRadius: 10, padding: 6, paddingLeft: 10, borderWidth: 1, borderColor: C.line },
  mTeam: { color: C.fg, fontWeight: '700', fontSize: 13.5, lineHeight: 17 },
  fetch: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surface2, borderRadius: 10, padding: 10 },
  fetchT: { color: C.fg, fontSize: 14, fontWeight: '700', flex: 1 },
  secH: { color: C.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 4 },
  sum: { backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.accent, padding: 10, gap: 2 },
  sumT: { color: C.fg, fontSize: 14, fontWeight: '700' },
  minis: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  mini: { width: 28, height: 38, borderRadius: 5, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
  miniDeck: { borderColor: C.accent },
  miniHand: { borderColor: C.accent, backgroundColor: tint(0.45), transform: [{ translateY: -4 }] },
  miniPlay: { borderColor: C.win, backgroundColor: C.win, transform: [{ translateY: -6 }] },
  miniSold: { borderColor: C.loss, backgroundColor: 'rgba(255,71,71,0.15)', opacity: 0.6 },
  miniNew: { borderColor: C.accent, backgroundColor: C.accent },
  miniT: { color: C.fg, fontSize: 9, fontWeight: '800' },
  flowH: { color: C.accent, fontFamily: F.display, fontSize: 22, lineHeight: 24 },
  flowBox: { gap: 4, backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.accent, padding: 10 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 5, justifyContent: 'center', flexWrap: 'wrap' },
  dotL: { width: 12, height: 16, borderRadius: 3, borderWidth: 1.5, marginLeft: 6 },
  fun: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.line, paddingVertical: 6, paddingHorizontal: 10 },
  funH: { color: C.accent, fontFamily: F.display, fontSize: 20, lineHeight: 22, width: 84 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  chipOn: { backgroundColor: C.accent, borderColor: C.accent },
  chipT: { color: C.fg, fontWeight: '700', fontSize: 13 },
  tac: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.line, padding: 8 },
  tIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#1d4e9e', alignItems: 'center', justifyContent: 'center' },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#050505', borderRadius: 12, borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, paddingVertical: 2 },
  shopT: { width: '48%', backgroundColor: C.surface2, borderRadius: 10, borderWidth: 1, borderColor: C.line, padding: 10, gap: 2 },
  spyBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: C.accent, borderRadius: 10, padding: 10 },
  spyT: { color: C.fg, fontSize: 13.5, fontWeight: '700', flex: 1 },
  spyBox: { gap: 8, backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.accent, padding: 10 },
  reveal: { gap: 8, backgroundColor: C.surface, borderRadius: 12, borderWidth: 1, borderColor: C.loss, padding: 10 },
  revealH: { color: C.fg, fontSize: 12, fontWeight: '800', letterSpacing: 1 },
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
