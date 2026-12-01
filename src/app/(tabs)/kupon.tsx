import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Box, Btn, Chip, Eyebrow, H1, Icon, Notice, P, Screen } from '../../components/ui';
import { errText, supabase } from '../../lib/supabase';
import { fmt, useDuel } from '../../lib/useDuel';
import { BANS_PER_PLAYER, PICKS_PER_PLAYER, RISKY_ODDS, goalValue, maxGoals, outcomeOf } from '../../../supabase/functions/_shared/rules.ts';
import { C } from '../../lib/theme';

const LBL = ['1', 'X', '2'];
const DONE = ['FT', 'AET', 'PEN'];

/** Etykiety "Twoja karta: Haaland" przy meczu drużyny piłkarza z ręki. */
function MyCards({ names }: { names: string[] }) {
  return names.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
    {names.map((n) => <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.accent, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
      <Icon name="cards-outline" size={13} color={C.accentInk} /><Text style={{ fontSize: 11.5, fontWeight: '700', color: C.accentInk }}>{n}</Text></View>)}
  </View> : null;
}

export default function Kupon() {
  const { view, matches, oppNick, reload } = useDuel();
  const [bans, setBans] = useState<number[]>([]);
  const [picks, setPicks] = useState<Record<number, 0 | 1 | 2>>({});
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!view) return;
    setBans(view.my_bans);
    setPicks(Object.fromEntries(view.my_picks.map((p) => [p.match_id, p.outcome])));
  }, [view]);

  if (!view) return <Screen><H1>Kupon</H1><P muted>Brak meczu w tej kolejce.</P></Screen>;
  const r = view.round, now = Date.now();
  const odds = (m: (typeof matches)[number]) => [m.odds_home, m.odds_draw, m.odds_away].map((o) => Number(o) || 0);
  const bannedForMe = view.banned_for_me ?? [];
  const cardsIn = (m: (typeof matches)[number]) => view.hand.filter((c) => c.team_id != null && (c.team_id === m.home_team_id || c.team_id === m.away_team_id))
    .map((c) => c.name.split(' ').slice(-1)[0]);

  if (now < Date.parse(r.bans_deadline)) {
    const toggle = (id: number) => setBans((b) => (b.includes(id) ? b.filter((x) => x !== id) : b.length < BANS_PER_PLAYER ? [...b, id] : b));
    const save = async () => { const { error } = await supabase.rpc('submit_bans', { p_duel: view.duel.id, p_matches: bans }); setMsg(error ? errText(error) : 'Skreślenia zapisane.'); reload(); };
    const spy = async () => { const { error } = await supabase.rpc('send_spy', { p_duel: view.duel.id }); setMsg(error ? errText(error) : 'Szpieg wrócił z treningu.'); reload(); };
    return (
      <Screen>
        <Eyebrow icon="timer-outline">Kolejka {r.number} · krok 1 · do {fmt(r.bans_deadline)}</Eyebrow>
        <H1>Skreśl rywalowi 2 mecze</H1>
        <P muted>{oppNick} nie będzie mógł ich typować. Skreślasz w ciemno, a on w tym samym czasie skreśla Tobie. Jego karty piłkarzy z tych meczów też nie zagrają.</P>
        <Box>
          <Eyebrow icon="incognito">Talia rywala</Eyebrow>
          {view.spy_seen ? <P>Szpieg widział: {view.spy_seen.join(', ') || 'nic'}.</P>
            : <><P muted>Ukryta. Szpieg podejrzy 2 losowe karty za 15 minut z Twojej puli.</P><Btn ghost icon="incognito" title="Wyślij szpiega · 15'" onPress={spy} /></>}
        </Box>
        {matches.map((m) => (
          <Box key={m.id} style={bans.includes(m.id) ? { borderColor: C.loss, opacity: 0.7 } : undefined}>
            <P style={{ fontWeight: '700' }}>{m.home} – {m.away}</P>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <P muted>{fmt(m.kickoff)} · {odds(m).map((o, i) => `${LBL[i]} ${o.toFixed(2)}`).join(' · ')}</P>
              <Chip icon={bans.includes(m.id) ? 'close-circle' : 'close-circle-outline'} label={bans.includes(m.id) ? 'SKREŚLONY' : 'skreśl'} on={bans.includes(m.id)} onPress={() => toggle(m.id)} />
            </View>
            <MyCards names={cardsIn(m)} />
          </Box>
        ))}
        <Btn icon="check-bold" title={`Zatwierdź ${bans.length}/${BANS_PER_PLAYER}`} disabled={bans.length !== BANS_PER_PLAYER} onPress={save} />
        {msg ? <Notice>{msg}</Notice> : null}
      </Screen>
    );
  }

  if (now < Date.parse(r.bans_reveal)) return <Screen><H1>Kupon</H1><P muted>Skreślenia odkryjemy {fmt(r.bans_reveal)}. Potem typujesz {PICKS_PER_PLAYER} z 8 meczów.</P></Screen>;

  const locked = now >= Date.parse(r.picks_deadline);
  const chosen = Object.entries(picks).map(([id, o]) => ({ matchId: +id, outcome: o, odds: odds(matches.find((m) => m.id === +id)!)[o] }));
  const pick = (id: number, o: 0 | 1 | 2) => setPicks((p) => {
    if (p[id] === o) { const { [id]: _, ...rest } = p; return rest; }
    if (p[id] === undefined && Object.keys(p).length >= PICKS_PER_PLAYER) return p;
    return { ...p, [id]: o };
  });
  const save = async () => {
    const { error } = await supabase.rpc('submit_picks', { p_duel: view.duel.id, p_picks: chosen.map((c) => ({ match_id: c.matchId, outcome: c.outcome })) });
    setMsg(error ? errText(error) : 'Typy zapisane.'); reload();
  };

  return (
    <Screen>
      <Eyebrow icon="timer-outline">Kolejka {r.number} · krok 2 · do {fmt(r.picks_deadline)}</Eyebrow>
      <H1>Typy = gole</H1>
      <P muted>Wybierz {PICKS_PER_PLAYER} z 8 meczów. Trafiony typ to gol w Twoim meczu z {oppNick}. Ryzykowny typ (kurs {RISKY_ODDS.toFixed(2)} lub wyższy) daje 2 gole. Złote etykiety pokazują, gdzie grają Twoje karty piłkarzy: typ na wygraną ich drużyny daje combo +1.</P>
      {bannedForMe.length > 0 && <Box style={{ borderColor: C.loss }}>
        <Eyebrow icon="close-circle-outline">Skreślone przez rywala ({oppNick})</Eyebrow>
        {matches.filter((m) => bannedForMe.includes(m.id)).map((m) => <P key={m.id} style={{ fontWeight: '700' }}>{m.home} – {m.away}</P>)}
        <P muted>Twoje karty piłkarzy z tych meczów nic nie dadzą. Ty skreśliłeś: {matches.filter((m) => view.my_bans.includes(m.id)).map((m) => `${m.home} – ${m.away}`).join(', ') || 'nic'}.</P>
      </Box>}
      {locked && <Btn icon="scoreboard-outline" title="Podsumowanie meczu" onPress={() => router.push(`/mecz/${view.duel.id}`)} />}
      {matches.map((m) => {
        const x = bannedForMe.includes(m.id);
        const mine = picks[m.id], done = DONE.includes(m.status) && m.home_goals != null;
        const hit = mine !== undefined && done ? outcomeOf({ id: m.id, homeTeamId: 0, awayTeamId: 0, homeGoals: m.home_goals!, awayGoals: m.away_goals!, goals: [], bookedPlayerIds: [] }) === mine : null;
        return (
          <Box key={m.id} style={x ? { opacity: 0.5, borderColor: C.loss } : undefined}>
            <P style={{ fontWeight: '700', textDecorationLine: x ? 'line-through' : 'none' }}>{m.home} – {m.away}</P>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <P muted>{x ? 'skreślony przez rywala' : done ? `wynik ${m.home_goals}:${m.away_goals}` : fmt(m.kickoff)}</P>
              {hit != null && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Icon name={hit ? 'check-circle' : 'close-circle'} size={14} color={hit ? C.win : C.loss} />
                <Text style={{ fontWeight: '800', fontSize: 12, color: hit ? C.win : C.loss }}>{hit ? 'TRAFIONY' : 'PUDŁO'}</Text></View>}
            </View>
            {!x && <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {odds(m).map((o, i) => <Chip key={i} label={`${LBL[i]} · ${o.toFixed(2)} · ${goalValue(o)} gol${goalValue(o) > 1 ? 'e' : ''}`}
                on={picks[m.id] === i} onPress={() => !locked && pick(m.id, i as 0 | 1 | 2)} />)}
            </View>}
            {!x && <MyCards names={cardsIn(m)} />}
          </Box>
        );
      })}
      {!locked && <Btn icon="content-save-outline" title={`Zapisz ${chosen.length}/${PICKS_PER_PLAYER} · do ${maxGoals(chosen)} goli`} disabled={chosen.length !== PICKS_PER_PLAYER} onPress={save} />}
      {msg ? <Notice>{msg}</Notice> : null}
    </Screen>
  );
}
