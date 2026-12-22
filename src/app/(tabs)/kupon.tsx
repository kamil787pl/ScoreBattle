import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Box, Btn, Icon, type IconName, Notice, P, Screen, Title } from '../../components/ui';
import { Empty, MatchList, Skeleton, nextMatch } from '../../components/states';
import { buzz } from '../../components/fx';
import { Phase, left } from '../../components/Phase';
import { errText, supabase } from '../../lib/supabase';
import { fmt, type Match, useDuel } from '../../lib/useDuel';
import { BANS_BEFORE_KICKOFF_H, BANS_PER_PLAYER, PICKS_PER_PLAYER, RISKY_ODDS, SPY_COST, goalValue, maxGoals, outcomeOf } from '../../../supabase/functions/_shared/rules.ts';
import { shortName } from '../../../supabase/functions/_shared/sources.ts';
import { C, F, R, glow, tint } from '../../lib/theme';

const LBL = ['1', 'X', '2'];
const DONE = ['FT', 'AET', 'PEN'];
const golText = (n: number) => (n === 1 ? '1 gol' : n > 1 && n < 5 ? `${n} gole` : `${n} goli`);
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'numeric' });
const oddsOf = (m: Match) => [m.odds_home, m.odds_draw, m.odds_away].map((o) => Number(o) || 0);

const STEPS: [string, IconName][] = [['Skreślenia', 'close-circle-outline'], ['Typy', 'ticket-outline'], ['Mecze', 'soccer']];

function ByDay({ list, render }: { list: Match[]; render: (m: Match) => ReactNode }) {
  const days = [...new Set(list.map((m) => dayOf(m.kickoff)))];
  return <>{days.map((d) => (
    <View key={d} style={{ gap: 8 }}>
      <View style={s.day}><Icon name="calendar-blank-outline" size={14} color={C.accent} /><Text style={[s.eyebrow, { color: C.fg }]}>{d}</Text><View style={s.dayLine} /></View>
      {list.filter((m) => dayOf(m.kickoff) === d).map(render)}
    </View>
  ))}</>;
}

/** Wiersz meczu: godzina (albo wynik) w cyfrach tablicy, drużyny jedna pod drugą, po prawej akcja. */
function Row({ m, now, side, tags, children, dim, strike }: { m: Match; now: number; side?: ReactNode; tags?: ReactNode; children?: ReactNode; dim?: boolean; strike?: boolean }) {
  const done = DONE.includes(m.status) && m.home_goals != null, live = !done && m.home_goals != null && Date.parse(m.kickoff) <= now;
  const team = [s.team, strike && { textDecorationLine: 'line-through' as const }];
  return (
    <View style={[s.row, dim && { opacity: 0.5 }, strike && { borderColor: C.loss }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={s.time}>
          {done || live
            ? <><Text style={[s.led, { fontSize: 24, lineHeight: 26 }, live && glow]}>{m.home_goals}:{m.away_goals}</Text><Text style={[s.small, live && { color: C.win }]}>{live ? 'NA ŻYWO' : 'koniec'}</Text></>
            : <Text style={[s.led, { fontSize: 24, lineHeight: 26 }]}>{hhmm(m.kickoff)}</Text>}
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={team} numberOfLines={1}>{m.home}</Text>
          <Text style={team} numberOfLines={1}>{m.away}</Text>
        </View>
        {side}
      </View>
      {children}
      {tags}
    </View>
  );
}

/** Kursy 1 / X / 2 jako trzy duże przyciski (readOnly: niska wersja do podglądu). Kurs 3.50+ ma płomień = 2 gole. */
function Odds({ m, chosen, onPick, off, readOnly }: { m: Match; chosen?: number; onPick?: (i: 0 | 1 | 2) => void; off?: boolean; readOnly?: boolean }) {
  const desc = [`wygra ${m.home}`, 'remis', `wygra ${m.away}`];
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {oddsOf(m).map((o, i) => {
        const on = chosen === i, two = goalValue(o) > 1;
        return (
          <Pressable key={i} disabled={readOnly || !onPick} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }}
            accessibilityLabel={`${m.home} – ${m.away}: ${desc[i]}, kurs ${o.toFixed(2)}, ${golText(goalValue(o))}`}
            onPress={() => { buzz.tap(); onPick?.(i as 0 | 1 | 2); }}
            style={[s.odd, readOnly && s.oddRO, on && s.oddOn, off && !on && { opacity: 0.35 }]}>
            <Text style={[s.oddL, readOnly && { fontSize: 18, lineHeight: 20 }, on && { color: C.accentInk }]}>{LBL[i]}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
              <Text style={[s.oddO, on && { color: C.accentInk }]}>{o.toFixed(2)}</Text>
              {two && <Icon name="fire" size={13} color={on ? C.accentInk : C.accent} />}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Etykiety przy meczu: Twoje karty piłkarzy z tych drużyn i inne znaczniki. */
function Tags({ cards, extra }: { cards: string[]; extra?: [string, IconName, string][] }) {
  const all = [...(extra ?? []), ...cards.map((n): [string, IconName, string] => [n, 'cards-outline', C.accent])];
  return all.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
    {all.map(([t, icon, col]) => <View key={t} style={[s.tag, { borderColor: col }]}><Icon name={icon} size={12} color={col} /><Text style={[s.tagT, { color: col }]}>{t}</Text></View>)}
  </View> : null;
}

/** Licznik w stopce: "2/3" dużymi cyframi + podpis. */
const Counter = ({ n, of, label, sub }: { n: number; of: number; label: string; sub?: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <Text style={[s.led, { fontSize: 32, lineHeight: 32 }, n === of && glow]}>{n}/{of}</Text>
    <View style={{ flex: 1 }}><Text style={[s.eyebrow, { color: C.fg }]}>{label}</Text>{sub ? <Text style={s.small}>{sub}</Text> : null}</View>
  </View>
);

export default function Kupon() {
  const { view, matches, oppNick, reload, loading, roundNo } = useDuel();
  const [bans, setBans] = useState<number[]>([]);
  const [picks, setPicks] = useState<Record<number, 0 | 1 | 2>>({});
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [edit, setEdit] = useState(false); // po zapisie skreśleń: ekran "co dalej", chyba że gracz chce je zmienić
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30e3); return () => clearInterval(t); }, []);

  useEffect(() => {
    if (!view) return;
    // Kopia z serwera do edycji na ekranie (zamierzone).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBans(view.my_bans);
    setPicks(Object.fromEntries(view.my_picks.map((p) => [p.match_id, p.outcome])));
  }, [view]);

  if (loading && !view) return <Screen><Skeleton kind="matches" /></Screen>;
  if (!view) {
    const nm = nextMatch(matches, now);
    return (
      <Screen>
        <Empty icon="ticket-outline" title="Kupon otworzy się z pojedynkiem"
          cta={{ title: 'Przejdź do ligi', icon: 'trophy-outline', onPress: () => router.navigate('/liga') }}>
          {`Typujesz tylko wtedy, gdy masz rywala w kolejce${roundNo ? ` (teraz kolejka ${roundNo})` : ''}. Najpierw skreślasz mu ${BANS_PER_PLAYER} mecze (do ${BANS_BEFORE_KICKOFF_H} h przed pierwszym meczem), potem typujesz ${PICKS_PER_PLAYER} z pozostałych. Rywala dostajesz w lidze, która wystartowała.`}
        </Empty>
        {matches.length > 0 && <View style={{ gap: 10 }}>
          <View style={s.head}><Title icon="soccer">Mecze kolejki</Title>{nm ? <Text style={s.small}>pierwszy za {left(nm.kickoff, now)}</Text> : null}</View>
          <MatchList matches={matches} now={now} />
        </View>}
      </Screen>
    );
  }
  const r = view.round;
  const bannedForMe = view.banned_for_me ?? [];
  const cardsIn = (m: Match) => view.hand.filter((c) => c.team_id != null && (c.team_id === m.home_team_id || c.team_id === m.away_team_id))
    .map((c) => shortName(c.name));

  // Krok 1: skreślenia
  if (now < Date.parse(r.bans_deadline)) {
    const toggle = (id: number) => setBans((b) => (b.includes(id) ? b.filter((x) => x !== id) : b.length < BANS_PER_PLAYER ? [...b, id] : b));
    const save = async () => { const { error } = await supabase.rpc('submit_bans', { p_duel: view.duel.id, p_matches: bans }); setMsg(error ? errText(error) : ''); if (!error) { buzz.win(); setEdit(false); } reload(); };
    const spy = async () => { const { error } = await supabase.rpc('send_spy', { p_duel: view.duel.id }); setMsg(error ? errText(error) : 'Szpieg wrócił z treningu.'); reload(); };
    const full = bans.length >= BANS_PER_PLAYER;
    // Karty rywala, które widział szpieg ("Imię Nazwisko (Drużyna)"), przy meczu tej drużyny.
    const spied = (m: Match) => (view.spy_seen ?? []).map((x) => x.match(/^(.*) \((.*)\)$/)).filter((x) => x && [m.home, m.away].includes(x[2]))
      .map((x): [string, IconName, string] => [shortName(x![1]), 'incognito', C.loss]);
    if (!edit && view.my_bans.length === BANS_PER_PLAYER) return (
      <Screen footer={<>
        <Btn icon="pencil-outline" title="Zmień skreślenia" onPress={() => setEdit(true)} />
        <Btn ghost icon="hand-back-right-outline" title="Podejrzyj skład" onPress={() => router.push('/reka')} />
      </>}>
        <Phase steps={STEPS} step={0} round={r.number} deadline={r.bans_deadline} now={now} title="Skreślenia zapisane"
          hint={`Możesz je zmienić do ${fmt(r.bans_deadline)}. Potem zobaczysz, co skreślił Ci ${oppNick}.`} />
        <Box style={{ borderColor: C.loss, gap: 6 }}>
          <View style={s.day}><Icon name="close-circle" size={14} color={C.loss} /><Text style={[s.eyebrow, { color: C.loss }]}>Skreśliłeś rywalowi</Text></View>
          {matches.filter((m) => view.my_bans.includes(m.id)).map((m) => <Text key={m.id} style={[s.team, { textDecorationLine: 'line-through' }]}>{m.home} – {m.away}</Text>)}
        </Box>
        <Box style={{ gap: 12 }}>
          <Text style={s.eyebrow}>Co dalej</Text>
          {([['ticket-outline', fmt(r.bans_reveal), `Odkrywamy skreślenia. Najpierw typujesz ${PICKS_PER_PLAYER} z 8 meczów, które Ci zostały.`],
            ['cards-outline', 'Po typach', 'Zagrywasz karty: piłkarzy i taktyki (Pewniak na swój typ).'],
            ['whistle', fmt(r.picks_deadline), 'Pierwszy gwizdek: typy i karty się zamykają.']] as [IconName, string, string][]).map(([icon, when, what]) => (
            <View key={icon} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <Icon name={icon} size={20} color={C.accent} />
              <View style={{ flex: 1 }}><Text style={[s.eyebrow, { color: C.fg }]}>{when}</Text><P muted>{what}</P></View>
            </View>))}
        </Box>
      </Screen>
    );
    return (
      <Screen footer={<>
        <Counter n={bans.length} of={BANS_PER_PLAYER} label="skreślone mecze" sub={full ? 'Gotowe, zatwierdź.' : `Stuknij krzyżyk przy ${BANS_PER_PLAYER - bans.length === 1 ? 'jeszcze jednym meczu' : 'dwóch meczach'}.`} />
        <Btn icon="check-bold" title="Zatwierdź skreślenia" disabled={!full} onPress={save} />
        {msg ? <Notice>{msg}</Notice> : null}
      </>}>
        <Phase steps={STEPS} step={0} round={r.number} deadline={r.bans_deadline} now={now} title={`Skreśl ${BANS_PER_PLAYER} mecze`}
          hint={`${oppNick} nie będzie mógł ich typować, a jego karty piłkarzy z tych meczów nie zagrają. On w tym samym czasie skreśla Tobie.`} />
        <View style={s.spy}>
          <Icon name="incognito" size={22} color={C.muted} />
          {view.spy_seen
            ? <P style={{ flex: 1 }}>Szpieg widział w składzie rywala: <Text style={{ fontWeight: '700' }}>{view.spy_seen.join(', ') || 'nic'}</Text></P>
            : <><P muted style={{ flex: 1 }}>Szpieg pokaże 2 najmocniejsze karty ze składu rywala i ich drużyny. Skreśl ich mecze, a te karty nie zapunktują.</P><Btn ghost icon="incognito" title={`${SPY_COST}'`} onPress={spy} /></>}
        </View>
        <ByDay list={matches} render={(m) => {
          const on = bans.includes(m.id);
          return <Row key={m.id} m={m} now={now} strike={on} dim={full && !on}
            side={<Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${on ? 'Cofnij skreślenie' : 'Skreśl'}: ${m.home} – ${m.away}`}
              onPress={() => { buzz.tap(); toggle(m.id); }} style={[s.x, on && s.xOn]}>
              <Icon name="close-thick" size={20} color={on ? '#fff' : C.loss} />
            </Pressable>}
            tags={<Tags cards={cardsIn(m)} extra={spied(m)} />}>
            <Odds m={m} readOnly />
          </Row>;
        }} />
      </Screen>
    );
  }

  // Między skreśleniami a ich odsłoną (gdy odsłona nie jest natychmiastowa)
  if (now < Date.parse(r.bans_reveal)) return (
    <Screen>
      <Phase steps={STEPS} step={1} round={r.number} deadline={r.bans_reveal} now={now} title="Czekamy na skreślenia" hint={`Potem typujesz ${PICKS_PER_PLAYER} z 8 meczów.`} />
    </Screen>
  );

  // Krok 2: typy, krok 3: mecze
  const locked = now >= Date.parse(r.picks_deadline);
  const chosen = Object.entries(picks).map(([id, o]) => ({ matchId: +id, outcome: o, odds: oddsOf(matches.find((m) => m.id === +id)!)[o] }));
  const full = chosen.length >= PICKS_PER_PLAYER;
  const pick = (id: number, o: 0 | 1 | 2) => setPicks((p) => {
    if (p[id] === o) { const { [id]: _, ...rest } = p; return rest; }
    if (p[id] === undefined && Object.keys(p).length >= PICKS_PER_PLAYER) return p;
    return { ...p, [id]: o };
  });
  const save = async () => {
    const { error } = await supabase.rpc('submit_picks', { p_duel: view.duel.id, p_picks: chosen.map((c) => ({ match_id: c.matchId, outcome: c.outcome })) });
    setMsg(error ? errText(error) : 'Typy zapisane.'); reload();
  };
  // Po terminie najpierw Twoje typy, reszta meczów kolejki jako krótka lista wyników.
  const open = matches.filter((m) => !bannedForMe.includes(m.id) && (!locked || picks[m.id] !== undefined));
  const rest = locked ? matches.filter((m) => !bannedForMe.includes(m.id) && picks[m.id] === undefined) : [];
  const gone = matches.filter((m) => bannedForMe.includes(m.id));

  return (
    <Screen footer={locked
      ? <Btn icon="scoreboard-outline" title="Podsumowanie meczu" onPress={() => router.push(`/mecz/${view.duel.id}`)} />
      : <>
        <Counter n={chosen.length} of={PICKS_PER_PLAYER} label="typy" sub={chosen.length ? `Trafione wszystkie = ${golText(maxGoals(chosen))}` : 'Stuknij 1, X albo 2 przy meczu.'} />
        <Btn icon="content-save-outline" title="Zapisz typy" disabled={chosen.length !== PICKS_PER_PLAYER} onPress={save} />
        {view.my_picks.length === PICKS_PER_PLAYER && <Btn ghost icon="cards-outline" title="Dalej: zagraj karty" onPress={() => router.push('/reka')} />}
        {msg ? <Notice>{msg}</Notice> : null}
      </>}>
      <Phase steps={STEPS} step={locked ? 2 : 1} round={r.number} deadline={locked ? undefined : r.picks_deadline} now={now}
        title={locked ? 'Twój kupon' : `Wybierz ${PICKS_PER_PLAYER} typy`}
        hint={locked ? `Trafiony typ to gol w meczu z rywalem (${oppNick}).` : `Trafiony typ = gol w meczu z rywalem (${oppNick}).`} />
      <View style={s.legend}>
        {[['1', 'gospodarz'], ['X', 'remis'], ['2', 'gość']].map(([k, t]) => <Text key={k} style={s.small}><Text style={{ color: C.fg, fontWeight: '800' }}>{k}</Text> {t}</Text>)}
        <Text style={s.small}><Icon name="fire" size={13} color={C.accent} /> kurs {RISKY_ODDS.toFixed(2)}+ = <Text style={{ color: C.accent, fontWeight: '800' }}>2 gole</Text></Text>
      </View>
      <ByDay list={open} render={(m) => {
        const mine = picks[m.id], done = DONE.includes(m.status) && m.home_goals != null;
        const hit = mine !== undefined && done ? outcomeOf({ id: m.id, homeTeamId: 0, awayTeamId: 0, homeGoals: m.home_goals!, awayGoals: m.away_goals!, goals: [], bookedPlayerIds: [] }) === mine : null;
        const extra: [string, IconName, string][] = view.my_bans.includes(m.id) ? [['skreślony rywalowi', 'close-circle-outline', C.muted]] : [];
        return <Row key={m.id} m={m} now={now}
          side={hit != null && <View style={[s.res, { borderColor: hit ? C.win : C.loss }]}>
            <Icon name={hit ? 'check-circle' : 'close-circle'} size={14} color={hit ? C.win : C.loss} />
            <Text style={[s.resT, { color: hit ? C.win : C.loss }]}>{hit ? 'TRAFIONY' : 'PUDŁO'}</Text></View>}
          tags={<Tags cards={cardsIn(m)} extra={extra} />}>
          <Odds m={m} chosen={mine} off={!locked && full && mine === undefined} readOnly={locked} onPick={(o) => pick(m.id, o)} />
        </Row>;
      }} />
      {rest.length > 0 && <Box style={{ gap: 6 }}>
        <View style={s.day}><Icon name="soccer" size={14} color={C.muted} /><Text style={s.eyebrow}>Pozostałe mecze kolejki</Text></View>
        {rest.map((m) => <Text key={m.id} style={[s.small, { fontSize: 14 }]}><Text style={{ color: C.accent, fontFamily: F.display, fontSize: 18 }}>{m.home_goals != null ? `${m.home_goals}:${m.away_goals}` : hhmm(m.kickoff)}</Text>  {m.home} – {m.away}</Text>)}
      </Box>}
      {gone.length > 0 && <Box style={{ borderColor: C.loss, gap: 6 }}>
        <View style={s.day}><Icon name="close-circle-outline" size={14} color={C.loss} /><Text style={[s.eyebrow, { color: C.loss }]}>Skreślone Ci przez rywala ({oppNick})</Text></View>
        {gone.map((m) => <Text key={m.id} style={[s.small, { textDecorationLine: 'line-through', fontSize: 14 }]}>{hhmm(m.kickoff)}  {m.home} – {m.away}</Text>)}
        <Text style={s.small}>Nie typujesz ich, a Twoje karty piłkarzy z tych meczów nic nie dadzą.</Text>
      </Box>}
    </Screen>
  );
}

const s = StyleSheet.create({
  eyebrow: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '700' },
  small: { color: C.muted, fontSize: 13 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  led: { color: C.accent, fontFamily: F.display, fontSize: 30, lineHeight: 30 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  dayLine: { flex: 1, height: 1, backgroundColor: C.line },
  row: { backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: R.card, padding: 12, gap: 10 },
  time: { width: 58, alignItems: 'center' },
  team: { color: C.fg, fontSize: 15.5, fontWeight: '700', lineHeight: 20 },
  odd: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: C.surface2, borderRadius: R.ctl, paddingTop: 4, paddingBottom: 6, minHeight: 52, justifyContent: 'center' },
  oddRO: { backgroundColor: 'transparent', minHeight: 0, flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 3 },
  oddOn: { backgroundColor: C.accent, borderColor: C.accent, boxShadow: `0 0 10px ${tint(0.5)}` },
  oddL: { color: C.fg, fontFamily: F.display, fontSize: 24, lineHeight: 26 },
  oddO: { color: C.muted, fontSize: 13, fontWeight: '700' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  tagT: { fontSize: 11.5, fontWeight: '700' },
  x: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: C.loss, alignItems: 'center', justifyContent: 'center' },
  xOn: { backgroundColor: C.loss },
  spy: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line, borderRadius: R.card, padding: 10 },
  legend: { flexDirection: 'row', gap: 14, alignItems: 'center', flexWrap: 'wrap' },
  res: { flexDirection: 'row', alignItems: 'center', gap: 3, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  resT: { fontWeight: '800', fontSize: 12 },
});
