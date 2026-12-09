import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { C, F, R, tint } from '../../lib/theme';
import { type Badge, Box, Btn, Card, Chip, Eyebrow, H1, Icon, type IconName, Notice, P, POS_ICON, Screen, TACTIC_ICON, Title } from '../../components/ui';
import { Phase } from '../../components/Phase';
import { CardSlots, Empty, Skeleton } from '../../components/states';
import { errText, supabase } from '../../lib/supabase';
import { type HandCard, useDuel } from '../../lib/useDuel';
import { CONTRACT_GAMES, DECK_SIZE, MINUTES_PER_WEEKEND, SPY_COST, PICKS_PER_PLAYER, TACTIC_PRICE, TIER_PRICE, contractText } from '../../../supabase/functions/_shared/rules.ts';
import { shortName } from '../../../supabase/functions/_shared/sources.ts';

const STEPS: [string, IconName][] = [['Skład', 'account-group-outline'], ['Karty', 'cards-outline'], ['Mecze', 'soccer']];
const isPlayer = (c: { kind: string }) => c.kind === 'player' || c.kind === 'gk';
// Pusty skład to nie błąd: bez kart grasz samymi typami.
const NO_CARDS = `Bez kart też grasz: gole dają Twoje typy na Kuponie, tylko bez bonusów. Brązowy piłkarz kosztuje ${TIER_PRICE.bronze} monet, taktyka ${TACTIC_PRICE}.`;
const SLOTS_HINT = (n: number) => (n >= DECK_SIZE ? 'Skład pełny. Żeby kogoś dokupić, sprzedaj piłkarza w Sklepie.' : `Wolne miejsca: ${DECK_SIZE - n} z ${DECK_SIZE}. Stuknij puste miejsce, żeby kupić piłkarza.`);
/** Taktyki osobno od składu: własny nagłówek i ramka, nie zajmują miejsc w 11. */
function Tactics({ cards, render }: { cards: HandCard[]; render: (c: HandCard) => ReactNode }) {
  const n = cards.reduce((a, c) => a + (c.copies ?? 1), 0);
  return (
    <View style={st.tac}>
      <View style={st.between}>
        <Title icon="strategy" color="#3ab0f0">Taktyki · {n}</Title>
        <Text style={st.tacTag}>poza składem</Text>
      </View>
      <P muted>{`Nie zajmują miejsc w ${DECK_SIZE}. Jednorazowe: grasz je z zapasu za minuty, po kolejce znikają.`}</P>
      {cards.length ? <View style={st.grid}>{cards.map((c) => <View key={c.id} style={st.third}>{render(c)}</View>)}</View>
        : <>
          <P muted>{`Nie masz taktyk. Każda kosztuje ${TACTIC_PRICE} monet w Sklepie.`}</P>
          <Btn ghost icon="storefront-outline" title="Kup taktykę" onPress={() => router.push('/sklep')} />
        </>}
    </View>
  );
}

const kart = (n: number) => (n === 1 ? 'karta' : n > 1 && n < 5 ? 'karty' : 'kart');

/** Wszyscy piłkarze gracza = skład (8.12: bez podziału na talię i rękę). */
function useCollection() {
  const [players, setPlayers] = useState<HandCard[]>([]);
  const [tactics, setTactics] = useState<HandCard[]>([]);
  const [loaded, setLoaded] = useState(false);
  const load = useCallback(async () => {
    const { data: cards } = await supabase.from('user_cards').select('id,code,uses_left,cat:card_catalog(kind,name,cost,price,rating,goals,assists,clean_sheets,team_id,team_name,position,needs_match,description)').eq('spent', false);
    const all = ((cards ?? []) as unknown as { id: string; code: string; uses_left: number | null; cat: Omit<HandCard, 'id' | 'code'> }[]).map((u) => ({ ...u.cat, id: u.id, code: u.code, uses_left: u.uses_left }));
    setPlayers(all.filter(isPlayer).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)));
    // Taktyki z zapasu: jedna karta na rodzaj, z liczbą sztuk (copies).
    const tac = all.filter((c) => !isPlayer(c));
    setTactics([...new Set(tac.map((c) => c.code))].map((code) => ({ ...tac.find((c) => c.code === code)!, copies: tac.filter((c) => c.code === code).length })));
    setLoaded(true);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { players, tactics, loaded, reload: load };
}

export default function Reka() {
  const { view, matches, roundNo, reload, loading } = useDuel();
  const col = useCollection();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30e3); return () => clearInterval(t); }, []);
  const [played, setPlayed] = useState<Record<string, number | null>>({}); // card_id -> match_id
  const [choosing, setChoosing] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState<string | null>(null); // karta pokazana w szczegółach

  // Zagrania z serwera tylko przy wejściu do pojedynku, żeby wymiana kart nie kasowała niezapisanych zagrań.
  useEffect(() => { if (view) setPlayed(Object.fromEntries(view.my_plays.map((p) => [p.card_id, p.match_id]))); }, [view?.duel.id]); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect

  const hand = view?.hand ?? [];
  const handPlayers = hand.filter(isPlayer);
  const tactics = hand.filter((c) => !isPlayer(c));

  if ((loading && !view) || !col.loaded) return <Screen><Skeleton kind="cards" /></Screen>;

  // Bez meczu w tej kolejce: sam skład (wszyscy Twoi piłkarze).
  if (!view) {
    return (
      <Screen>
        <Eyebrow icon="cards-playing-outline">{roundNo ? `Kolejka ${roundNo} · bez Twojego pojedynku` : 'Twoje karty'}</Eyebrow>
        <H1>Skład · {col.players.length}/{DECK_SIZE}</H1>
        {col.players.length === 0 && <Empty icon="account-group-outline" title="Skład jest pusty"
          cta={{ title: 'Kup pierwszą kartę', icon: 'storefront-outline', onPress: () => router.push('/sklep') }}>
          {NO_CARDS}
        </Empty>}
        {col.players.length > 0 && <P muted>{`Wszyscy Twoi piłkarze grają w każdej kolejce (od 0 do ${DECK_SIZE}). Każdy ma kontrakt na ${CONTRACT_GAMES} meczów.`}</P>}
        <CardSlots max={DECK_SIZE} onEmpty={() => router.push('/sklep')} cards={col.players.map((c) => <Card key={c.id} code={c.code} name={c.name} kind={c.kind} team={c.team_name} teamId={c.team_id} cost={c.cost} price={c.price} rating={c.rating} position={c.position}
          goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets} effect={c.team_name ?? undefined} uses={c.uses_left} />)} />
        <P muted style={{ textAlign: 'center' }}>{SLOTS_HINT(col.players.length)}</P>
        {col.players.length > 0 && <>
          <Btn ghost icon="storefront-outline" title="Kup albo sprzedaj w Sklepie" onPress={() => router.push('/sklep')} />
        </>}
        <Tactics cards={col.tactics} render={(c) => <Card code={c.code} name={c.name} kind={c.kind} cost={c.cost} price={c.price} rating={c.rating} effect={c.description}
          badge={(c.copies ?? 1) > 1 ? { text: `×${c.copies}`, tone: 'info' } : undefined} />} />
        <Notice>W tej kolejce nie masz rywala, więc nie zagrywasz kart. Skład zostaje na kolejkę, w której go dostaniesz.</Notice>
      </Screen>
    );
  }

  // ——— Skład na kolejkę ———
  const r = view.round;
  const locked = now >= Date.parse(r.picks_deadline);
  // Karty dopiero po odkryciu skreśleń, razem z typami: wcześniej nie wiesz, czy mecz piłkarza nie jest Ci skreślony, a Pewniak potrzebuje typu.
  const early = now < Date.parse(r.bans_reveal);
  // Skład zamyka się ze skreśleniami: rywal nie dokupi piłkarzy z meczów, które mu skreślisz.
  const handOpen = now < Date.parse(r.bans_deadline);
  const closed = locked || early;
  const spy = view.spy_seen ? SPY_COST : 0;
  const used = hand.filter((c) => c.id in played).reduce((s, c) => s + c.cost, 0) + spy;
  const banned = view.banned_for_me ?? [];

  const tap = (id: string) => {
    if (closed) { setOpen(id); return; }
    toggle(id); // stuknięcie zaznacza kartę do zagrania, przytrzymanie pokazuje szczegóły
  };
  const toggle = (id: string) => {
    setOpen(null);
    if (closed) return;
    const c = hand.find((h) => h.id === id)!;
    if (id in played) { const { [id]: _, ...rest } = played; setPlayed(rest); return; }
    if (used + c.cost > MINUTES_PER_WEEKEND) { setMsg(`Za mało minut: ta karta kosztuje ${c.cost}'.`); return; }
    if (c.uses_left === 0) { setMsg('Kontrakt tego piłkarza się skończył.'); return; }
    if (badgeOf(c)?.text === '✕ skreślony') { setMsg('Mecz tego piłkarza jest Ci skreślony, karta by przepadła.'); return; }
    if (c.needs_match) { setChoosing(id); return; }
    setPlayed({ ...played, [id]: null }); setMsg('');
  };
  const save = async () => {
    const { error } = await supabase.rpc('play_cards', { p_duel: view.duel.id, p_plays: Object.entries(played).map(([card_id, match_id]) => ({ card_id, match_id })) });
    setMsg(error ? errText(error) : 'Karty zapisane.'); reload();
  };
  // Piłkarz liczy się w meczu swojej drużyny, chyba że mecz jest Ci skreślony
  const badgeOf = (c: HandCard): Badge | undefined => {
    if (!isPlayer(c)) return (c.copies ?? 1) > 1 ? { text: `×${c.copies}`, tone: 'info' } : undefined;
    if (c.uses_left === 0) return { text: 'koniec kontraktu', tone: 'bad' };
    const m = c.team_id == null ? null : matches.find((x) => x.home_team_id === c.team_id || x.away_team_id === c.team_id);
    if (!m) return c.team_id == null ? undefined : { text: 'nie gra', tone: 'bad' };
    if (banned.includes(m.id)) return { text: '✕ skreślony', tone: 'bad' };
    return { text: '✓ gra', tone: 'ok' };
  };
  const detail = open ? hand.find((h) => h.id === open) : null;
  const playedCards = hand.filter((c) => c.id in played);
  const card = choosing ? hand.find((h) => h.id === choosing) : null;
  // Pewniak: mój typ. Kontra i Mur: mecz rywala (bez tych, które mu skreśliłem). Reszta: mój mecz.
  const options = card?.code === 'pewniak' ? matches.filter((m) => view.my_picks.some((p) => p.match_id === m.id))
    : card && ['kontra', 'mur'].includes(card.code) ? matches.filter((m) => !view.my_bans.includes(m.id))
    : matches.filter((m) => !banned.includes(m.id));
  const render = (c: HandCard) => <Card key={c.id} code={c.code} name={c.name} kind={c.kind} team={c.team_name} teamId={c.team_id} cost={c.cost} price={c.price} rating={c.rating} position={c.position} goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets}
    effect={c.team_name ?? c.description} badge={badgeOf(c)} on={c.id in played} uses={isPlayer(c) ? c.uses_left : undefined}
    off={!(c.id in played) && (locked || c.uses_left === 0 || (!closed && used + c.cost > MINUTES_PER_WEEKEND))} onPress={() => tap(c.id)} onLongPress={() => setOpen(c.id)} />;

  const phase = handOpen
    ? { step: 0, deadline: r.bans_deadline, title: 'Skład otwarty', hint: `Do końca skreśleń możesz kupić i sprzedać piłkarzy w Sklepie. Potem skład się zamyka, a karty zagrasz po odkryciu skreśleń.` }
    : early ? { step: 1, deadline: r.bans_reveal, title: 'Skład zamknięty', hint: 'Skład na tę kolejkę jest ustalony. Karty zagrasz po odkryciu skreśleń, razem z typami.' }
    : !locked ? { step: 1, deadline: r.picks_deadline, title: 'Zagraj karty', hint: view.my_picks.length < PICKS_PER_PLAYER
      ? `Najpierw ${PICKS_PER_PLAYER} typy na Kuponie: Pewniak działa tylko na Twój typ.`
      : `Stuknij karty, które grasz. Masz ${MINUTES_PER_WEEKEND} minut. Przytrzymaj kartę, żeby zobaczyć szczegóły.` }
    : { step: 2, deadline: undefined, title: 'Karty zagrane', hint: 'Termin minął, karty są odkryte. Wynik po meczach.' };

  const n = playedCards.length;
  const bar = <>
    <View style={st.between}>
      <View style={st.row}><Icon name="timer-outline" size={18} color={C.accent} /><Text style={st.minsNum}>{used}'</Text><P muted>z {MINUTES_PER_WEEKEND}' · zostało {MINUTES_PER_WEEKEND - used}'</P></View>
      <P muted>{n} {kart(n)}</P>
    </View>
    <View style={st.mbar}><View style={[st.mfill, { width: `${(used / MINUTES_PER_WEEKEND) * 100}%` }]} /></View>
    {msg ? <P muted>{msg}</P> : null}
    {card && <>
      <P style={{ fontWeight: '700' }}>{card.name}: wybierz mecz</P>
      <View style={st.chips}>{options.length === 0 ? <P muted>Najpierw wytypuj mecze.</P> : options.map((m) =>
        <Chip key={m.id} label={`${m.home} – ${m.away}`} onPress={() => { setPlayed({ ...played, [card.id]: m.id }); setChoosing(null); }} />)}</View>
      <Btn ghost icon="close" title="Anuluj" onPress={() => setChoosing(null)} />
    </>}
    {!closed && !card && <Btn icon="check-bold" title={n ? `Zagraj ${n} · ${used - spy}'` : 'Zatwierdź: bez kart'} onPress={save} />}
  </>;

  return (
    <Screen footer={bar}>
      <Phase steps={STEPS} step={phase.step} round={r.number} deadline={phase.deadline} now={now} title={phase.title} hint={phase.hint} />
      {(n > 0 || view.opp_plays) && <Box style={{ borderColor: C.accent }}>
        <Eyebrow icon="cards-outline">{locked ? 'Twoje karty w tej kolejce' : 'Zagrywasz'}</Eyebrow>
        {n ? <View style={st.chips}>{playedCards.map((c) => {
          const m = matches.find((x) => x.id === played[c.id]);
          return <Chip key={c.id} on icon={TACTIC_ICON[c.code] ?? POS_ICON[c.position ?? ''] ?? 'account'} label={`${shortName(c.name)} · ${c.cost}'${m ? ` · ${m.home}` : ''}`} onPress={() => setOpen(c.id)} />;
        })}</View> : <P muted>bez kart</P>}
        {spy > 0 && <P muted>{SPY_COST}' poszło na szpiega.</P>}
        {view.opp_plays && <><Eyebrow icon="account-outline">Karty rywala</Eyebrow><P>{view.opp_plays.map((p) => p.name).join(', ') || 'bez kart'}</P></>}
      </Box>}

      <View style={st.between}>
        <Title icon="account-group-outline">Twój skład · {handPlayers.length}/{DECK_SIZE}</Title>
        {!handOpen && <View style={st.row}><Icon name="lock-outline" size={15} color={C.muted} /><Text style={st.small}>zamknięty</Text></View>}
      </View>
      <P muted>{`Grają wszyscy Twoi piłkarze. Kogo wystawisz, decyduje ${MINUTES_PER_WEEKEND} minut. Kontrakt: ${CONTRACT_GAMES} meczów, liczy się tylko zagrana karta.`}</P>
      {!handPlayers.length && <P muted>{NO_CARDS}</P>}
      <CardSlots max={DECK_SIZE} cards={[...handPlayers].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)).map(render)} onEmpty={handOpen ? () => router.push('/sklep') : undefined} />

      <Tactics cards={tactics} render={render} />

      <Modal visible={!!detail} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <Pressable style={st.scrim} onPress={() => setOpen(null)} accessibilityLabel="Zamknij">
          {detail && <Pressable style={st.sheet} onPress={() => {}}>
            <View style={{ width: 170, alignSelf: 'center' }}>
              <Card code={detail.code} name={detail.name} kind={detail.kind} team={detail.team_name} teamId={detail.team_id} cost={detail.cost} price={detail.price} rating={detail.rating} position={detail.position}
                goals={detail.goals} assists={detail.assists} clean_sheets={detail.clean_sheets} effect={detail.team_name ?? undefined} badge={badgeOf(detail)} uses={isPlayer(detail) ? detail.uses_left : undefined} />
            </View>
            <P style={{ fontWeight: '700', fontSize: 18 }}>{detail.name}</P>
            {isPlayer(detail) && detail.uses_left != null && <P muted>{`Kontrakt: ${contractText(detail.uses_left)}.`}</P>}
            <P>{detail.description}</P>
            {detail.id in played && played[detail.id] != null && <P muted>Zagrana na: {matches.find((m) => m.id === played[detail.id])?.home} – {matches.find((m) => m.id === played[detail.id])?.away}</P>}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Btn ghost icon="close" title="Zamknij" onPress={() => setOpen(null)} /></View>
              <View style={{ flex: 2 }}><Btn icon={closed ? 'lock-outline' : detail.id in played ? 'undo' : 'play'} title={early ? 'Po odkryciu skreśleń' : locked ? 'Karty zamknięte' : detail.id in played ? 'Cofnij kartę' : `Zagraj za ${detail.cost}'`} disabled={closed} onPress={() => toggle(detail.id)} /></View>
            </View>
          </Pressable>}
        </Pressable>
      </Modal>
    </Screen>
  );
}

const st = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  small: { color: C.muted, fontSize: 13 },
  minsNum: { color: C.accent, fontFamily: F.display, fontSize: 24, lineHeight: 26, textShadowColor: tint(0.7), textShadowRadius: 8 },
  mbar: { height: 8, borderRadius: 4, backgroundColor: C.surface2, overflow: 'hidden' },
  mfill: { height: '100%', backgroundColor: C.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tac: { gap: 10, borderWidth: 1, borderColor: 'rgba(58,176,240,0.45)', backgroundColor: 'rgba(58,176,240,0.06)', borderRadius: R.card, padding: 12, marginTop: 6 },
  tacTag: { color: '#7fc8ff', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  third: { width: '33.33%', padding: 3 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, backgroundColor: C.surface, borderTopLeftRadius: R.card + 4, borderTopRightRadius: R.card + 4, padding: 16, paddingBottom: 28, gap: 10 },
});
