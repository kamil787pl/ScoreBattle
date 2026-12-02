import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { C, F } from '../../lib/theme';
import { type Badge, Box, Btn, Card, CardSections, Chip, Eyebrow, H1, Icon, type IconName, Notice, P, POS_ICON, Screen, TACTIC_ICON, Title } from '../../components/ui';
import { Phase } from '../../components/Phase';
import { errText, supabase } from '../../lib/supabase';
import { type HandCard, useDuel } from '../../lib/useDuel';
import { DECK_MIN_GK, DECK_SIZE, HAND_SIZE, MINUTES_PER_WEEKEND, SPY_COST, SWAP_MAX, PICKS_PER_PLAYER, TACTIC_PRICE } from '../../../supabase/functions/_shared/rules.ts';

const STEPS: [string, IconName][] = [['Ręka', 'hand-back-right-outline'], ['Karty', 'cards-outline'], ['Mecze', 'soccer']];
const isPlayer = (c: { kind: string }) => c.kind === 'player' || c.kind === 'gk';
const kart = (n: number) => (n === 1 ? 'karta' : n > 1 && n < 5 ? 'karty' : 'kart');

/** Cała kolekcja piłkarzy + zapisana talia (null = nie ułożona, wtedy talią są wszyscy). */
function useCollection() {
  const [players, setPlayers] = useState<HandCard[]>([]);
  const [saved, setSaved] = useState<string[] | null>(null);
  const load = useCallback(async () => {
    const [{ data: cards }, { data: d }] = await Promise.all([
      supabase.from('user_cards').select('id,code,cat:card_catalog(kind,name,cost,price,rating,goals,assists,clean_sheets,team_id,team_name,position,needs_match,description)').eq('spent', false),
      supabase.from('decks').select('card_ids').maybeSingle(),
    ]);
    const all = ((cards ?? []) as unknown as { id: string; code: string; cat: Omit<HandCard, 'id' | 'code'> }[]).map((u) => ({ ...u.cat, id: u.id, code: u.code }));
    setPlayers(all.filter(isPlayer).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)));
    setSaved(d?.card_ids?.length ? d.card_ids : null);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { players, saved, reload: load };
}

export default function Reka() {
  const { view, matches, roundNo, reload } = useDuel();
  const col = useCollection();
  const { widok } = useLocalSearchParams<{ widok?: string }>();
  const [tab, setTab] = useState<'reka' | 'talia'>(widok === 'talia' ? 'talia' : 'reka');
  useEffect(() => { if (widok === 'talia') setTab('talia'); }, [widok]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30e3); return () => clearInterval(t); }, []);
  const [played, setPlayed] = useState<Record<string, number | null>>({}); // card_id -> match_id
  const [choosing, setChoosing] = useState<string | null>(null);
  const [swapSel, setSwapSel] = useState<string[] | null>(null); // tryb wymiany: wybrane karty do oddania
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState<string | null>(null); // karta pokazana w szczegółach
  const [draft, setDraft] = useState<string[] | null>(null); // edytowana talia, null = bez zmian

  // Zagrania z serwera tylko przy wejściu do pojedynku, żeby wymiana kart nie kasowała niezapisanych zagrań.
  useEffect(() => { if (view) setPlayed(Object.fromEntries(view.my_plays.map((p) => [p.card_id, p.match_id]))); }, [view?.duel.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const hand = view?.hand ?? [];
  const handPlayers = hand.filter(isPlayer);
  const tactics = hand.filter((c) => !isPlayer(c));
  const deckIds = draft ?? col.saved ?? col.players.map((c) => c.id);
  const inDeck = col.players.filter((c) => deckIds.includes(c.id));
  const outDeck = col.players.filter((c) => !deckIds.includes(c.id));

  // Przełącznik: co jest w ręce, a co w talii. Liczby od razu na przyciskach.
  const tabs = (
    <View style={st.tabs}>
      {([['reka', 'hand-back-right-outline', 'Ręka', `${handPlayers.length}/${HAND_SIZE}`, tactics.length ? `+ ${tactics.length} ${tactics.length === 1 ? 'taktyka' : tactics.length < 5 ? 'taktyki' : 'taktyk'}` : 'piłkarzy na kolejkę'],
        ['talia', 'cards-playing-outline', 'Talia', `${inDeck.length}/${DECK_SIZE}`, `kolekcja: ${col.players.length}`]] as const).map(([k, icon, label, num, sub]) =>
        <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} accessibilityLabel={`${label} ${num}`} onPress={() => setTab(k)} style={[st.tab, tab === k && st.tabOn]}>
          <View style={st.row}><Icon name={icon} size={16} color={tab === k ? C.accent : C.muted} /><Text style={[st.tabT, tab === k && { color: C.fg }]}>{label}</Text></View>
          <Text style={[st.tabN, tab !== k && { color: C.muted }]}>{num}</Text>
          <Text style={st.small}>{sub}</Text>
        </Pressable>)}
    </View>
  );

  // ——— Talia ———
  if (tab === 'talia' || !view) {
    const gks = inDeck.filter((c) => c.kind === 'gk').length;
    const canEdit = col.players.length > DECK_SIZE;
    const valid = inDeck.length === DECK_SIZE && gks >= DECK_MIN_GK;
    const flip = (id: string) => { if (canEdit) setDraft(deckIds.includes(id) ? deckIds.filter((x) => x !== id) : [...deckIds, id]); };
    const saveDeck = async () => {
      const { error } = await supabase.rpc('set_deck', { p_cards: deckIds });
      setMsg(error ? errText(error) : 'Talia zapisana. Zadziała przy wymianie i od następnej kolejki.');
      if (!error) { setDraft(null); col.reload(); }
    };
    const why = inDeck.length > DECK_SIZE ? `Wyjmij ${inDeck.length - DECK_SIZE}: talia ma dokładnie ${DECK_SIZE} piłkarzy.`
      : inDeck.length < DECK_SIZE ? `Dołóż ${DECK_SIZE - inDeck.length}: talia ma dokładnie ${DECK_SIZE} piłkarzy.`
      : gks < DECK_MIN_GK ? `Potrzebny min. ${DECK_MIN_GK} bramkarz.` : '';
    const footer = draft ? <>
      <P muted style={why ? { color: C.loss } : undefined}>{why || `Talia ${DECK_SIZE}/${DECK_SIZE} · bramkarze ${gks}. Gotowa do zapisu.`}</P>
      <View style={st.row}>
        <View style={{ flex: 1 }}><Btn ghost icon="undo" title="Cofnij" onPress={() => setDraft(null)} /></View>
        <View style={{ flex: 2 }}><Btn icon="content-save-outline" title="Zapisz talię" disabled={!valid} onPress={saveDeck} /></View>
      </View>
    </> : msg ? <P muted>{msg}</P> : undefined;
    const card = (c: HandCard, inside: boolean) => <Card key={c.id} code={c.code} name={c.name} kind={c.kind} cost={c.cost} price={c.price} rating={c.rating} position={c.position}
      goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets} effect={c.team_name ?? undefined} off={!inside}
      badge={hand.some((h) => h.id === c.id) ? { text: '✋ w ręce', tone: 'ok' } : undefined} onPress={canEdit ? () => flip(c.id) : undefined} />;
    return (
      <Screen footer={footer}>
        <Eyebrow icon="cards-playing-outline">{roundNo ? `Kolejka ${roundNo}` : 'Twoje karty'}</Eyebrow>
        <H1>Talia</H1>
        {tabs}
        <Box>
          <P muted>{canEdit
            ? `Z talii co kolejkę dobierasz rękę ${HAND_SIZE} piłkarzy. Stuknij kartę, żeby przełożyć ją między talią a resztą kolekcji. ${col.saved ? 'Zmiana zadziała przy wymianie i od następnej kolejki.' : `Talia nie jest ułożona: na razie losujesz ze wszystkich ${col.players.length}.`}`
            : `Masz ${col.players.length} piłkarzy, więc wszyscy są w talii. Gdy kupisz więcej niż ${DECK_SIZE}, tu wybierzesz ${DECK_SIZE}, z których losujesz rękę.`}</P>
        </Box>
        <Eyebrow icon="cards-playing-outline">W talii · {inDeck.length}/{DECK_SIZE} · bramkarze {gks} (min. {DECK_MIN_GK})</Eyebrow>
        <CardSections items={inDeck} render={(c) => card(c, true)} />
        {canEdit && <>
          <Eyebrow icon="bookshelf">Tylko w kolekcji · {outDeck.length}</Eyebrow>
          {outDeck.length ? <CardSections items={outDeck} render={(c) => card(c, false)} />
            : <P muted>Wszyscy Twoi piłkarze są w talii.</P>}
        </>}
        <Btn ghost icon="storefront-outline" title="Kup piłkarzy w Sklepie" onPress={() => router.push('/sklep')} />
        {!view && <Notice>Brak meczu w tej kolejce: ręka pojawi się, gdy dostaniesz rywala.</Notice>}
      </Screen>
    );
  }

  // ——— Ręka ———
  const r = view.round;
  const locked = now >= Date.parse(r.picks_deadline);
  // Karty dopiero po odkryciu skreśleń, razem z typami: wcześniej nie wiesz, czy mecz piłkarza nie jest Ci skreślony, a Pewniak potrzebuje typu.
  const early = now < Date.parse(r.bans_reveal);
  // Ręka zamyka się ze skreśleniami: rywal nie wymieni piłkarzy z meczów, które mu skreślisz.
  const handOpen = now < Date.parse(r.bans_deadline);
  const closed = locked || early;
  const spy = view.spy_seen ? SPY_COST : 0;
  const used = hand.filter((c) => c.id in played).reduce((s, c) => s + c.cost, 0) + spy;
  const banned = view.banned_for_me ?? [];

  const tap = (id: string) => {
    if (swapSel && !locked && isPlayer(hand.find((h) => h.id === id)!)) { setSwapSel(swapSel.includes(id) ? swapSel.filter((x) => x !== id) : swapSel.length < SWAP_MAX ? [...swapSel, id] : swapSel); return; }
    if (swapSel) return;
    if (closed) { setOpen(id); return; }
    toggle(id); // stuknięcie zaznacza kartę do zagrania, przytrzymanie pokazuje szczegóły
  };
  const toggle = (id: string) => {
    setOpen(null);
    if (closed) return;
    const c = hand.find((h) => h.id === id)!;
    if (id in played) { const { [id]: _, ...rest } = played; setPlayed(rest); return; }
    if (used + c.cost > MINUTES_PER_WEEKEND) { setMsg(`Za mało minut: ta karta kosztuje ${c.cost}'.`); return; }
    if (badgeOf(c)?.text === '✕ skreślony') { setMsg('Mecz tego piłkarza jest Ci skreślony, karta by przepadła.'); return; }
    if (c.needs_match) { setChoosing(id); return; }
    setPlayed({ ...played, [id]: null }); setMsg('');
  };
  const swap = async () => {
    const { error } = await supabase.rpc('swap_cards', { p_duel: view.duel.id, p_out: swapSel });
    setMsg(error ? errText(error) : 'Nowe karty dobrane z talii.');
    if (!error) setPlayed(Object.fromEntries(Object.entries(played).filter(([id]) => !swapSel?.includes(id))));
    setSwapSel(null); reload();
  };
  const save = async () => {
    const { error } = await supabase.rpc('play_cards', { p_duel: view.duel.id, p_plays: Object.entries(played).map(([card_id, match_id]) => ({ card_id, match_id })) });
    setMsg(error ? errText(error) : 'Karty zapisane.'); reload();
  };
  // Piłkarz liczy się w meczu swojej drużyny, chyba że mecz jest Ci skreślony; typ na wygraną jego drużyny daje combo
  const badgeOf = (c: HandCard): Badge | undefined => {
    if (!isPlayer(c)) return (c.copies ?? 1) > 1 ? { text: `×${c.copies}`, tone: 'info' } : undefined;
    const m = c.team_id == null ? null : matches.find((x) => x.home_team_id === c.team_id || x.away_team_id === c.team_id);
    if (!m) return c.team_id == null ? undefined : { text: 'nie gra', tone: 'bad' };
    if (banned.includes(m.id)) return { text: '✕ skreślony', tone: 'bad' };
    return view.my_picks.some((p) => p.match_id === m.id) ? { text: '✓ gra · combo', tone: 'ok' } : { text: '✓ gra', tone: 'ok' };
  };
  const detail = open ? hand.find((h) => h.id === open) : null;
  const playedCards = hand.filter((c) => c.id in played);
  const card = choosing ? hand.find((h) => h.id === choosing) : null;
  // Pewniak: mój typ. Kontra i Mur: mecz rywala (bez tych, które mu skreśliłem). Reszta: mój mecz.
  const options = card?.code === 'pewniak' ? matches.filter((m) => view.my_picks.some((p) => p.match_id === m.id))
    : card && ['kontra', 'mur'].includes(card.code) ? matches.filter((m) => !view.my_bans.includes(m.id))
    : matches.filter((m) => !banned.includes(m.id));
  const render = (c: HandCard) => <Card key={c.id} code={c.code} name={c.name} kind={c.kind} cost={c.cost} price={c.price} rating={c.rating} position={c.position} goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets}
    effect={c.team_name ?? c.description} badge={badgeOf(c)} on={swapSel ? swapSel.includes(c.id) : c.id in played}
    off={swapSel ? !isPlayer(c) : !(c.id in played) && (locked || (!closed && used + c.cost > MINUTES_PER_WEEKEND))} onPress={() => tap(c.id)} onLongPress={() => setOpen(c.id)} />;

  const phase = handOpen
    ? { step: 0, deadline: r.bans_deadline, title: 'Ręka otwarta', hint: `Do końca skreśleń możesz raz wymienić do ${SWAP_MAX} piłkarzy i dokupić brakujących. Potem ręka się zamyka, a karty zagrasz po odkryciu skreśleń.` }
    : early ? { step: 1, deadline: r.bans_reveal, title: 'Ręka zamknięta', hint: 'Skład na tę kolejkę jest ustalony. Karty zagrasz po odkryciu skreśleń, razem z typami.' }
    : !locked ? { step: 1, deadline: r.picks_deadline, title: 'Zagraj karty', hint: view.my_picks.length < PICKS_PER_PLAYER
      ? `Najpierw ${PICKS_PER_PLAYER} typy na Kuponie: Pewniak działa tylko na Twój typ, a typ na wygraną drużyny piłkarza daje combo +1.`
      : `Stuknij karty, które grasz. Masz ${MINUTES_PER_WEEKEND} minut, przytrzymaj kartę, żeby zobaczyć szczegóły.` }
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
    {!closed && !swapSel && !card && <Btn icon="check-bold" title={n ? `Zagraj ${n} · ${used - spy}'` : 'Zatwierdź: bez kart'} onPress={save} />}
  </>;

  return (
    <Screen footer={bar}>
      <Phase steps={STEPS} step={phase.step} round={r.number} deadline={phase.deadline} now={now} title={phase.title} hint={phase.hint} />
      {tabs}
      {(n > 0 || view.opp_plays) && <Box style={{ borderColor: C.accent }}>
        <Eyebrow icon="cards-outline">{locked ? 'Twoje karty w tej kolejce' : 'Zagrywasz'}</Eyebrow>
        {n ? <View style={st.chips}>{playedCards.map((c) => {
          const m = matches.find((x) => x.id === played[c.id]);
          return <Chip key={c.id} on icon={TACTIC_ICON[c.code] ?? POS_ICON[c.position ?? ''] ?? 'account'} label={`${c.name.split(' ').slice(-1)[0]} · ${c.cost}'${m ? ` · ${m.home}` : ''}`} onPress={() => setOpen(c.id)} />;
        })}</View> : <P muted>bez kart</P>}
        {spy > 0 && <P muted>{SPY_COST}' poszło na szpiega.</P>}
        {view.opp_plays && <><Eyebrow icon="account-outline">Karty rywala</Eyebrow><P>{view.opp_plays.map((p) => p.name).join(', ') || 'bez kart'}</P></>}
      </Box>}

      <View style={st.between}>
        <Title icon="hand-back-right-outline">Piłkarze w ręce · {handPlayers.length}/{HAND_SIZE}</Title>
        {handOpen && !view.swapped && !swapSel && handPlayers.length >= HAND_SIZE && <Chip icon="swap-horizontal-bold" label={`Wymień do ${SWAP_MAX}`} onPress={() => setSwapSel([])} />}
        {!handOpen && <View style={st.row}><Icon name="lock-outline" size={15} color={C.muted} /><Text style={st.small}>zamknięta</Text></View>}
      </View>
      {swapSel && <Box style={{ borderColor: C.accent }}>
        <P>Stuknij do {SWAP_MAX} piłkarzy, których oddajesz. Dostaniesz tylu losowych z talii. Wymiana jest raz na kolejkę.</P>
        <View style={st.row}>
          <View style={{ flex: 1 }}><Btn ghost icon="close" title="Anuluj" onPress={() => setSwapSel(null)} /></View>
          <View style={{ flex: 2 }}><Btn icon="swap-horizontal-bold" title={`Wymień ${swapSel.length}`} disabled={!swapSel.length} onPress={swap} /></View>
        </View>
      </Box>}
      {handOpen && handPlayers.length < HAND_SIZE && <Notice>W talii brakuje piłkarzy na pełną rękę. Dokup ich w Sklepie: do końca skreśleń dochodzą do ręki od razu.</Notice>}
      <CardSections items={handPlayers} render={render} />

      <Title icon="strategy" color="#3ab0f0">Taktyki z zapasu · {tactics.length}</Title>
      {tactics.length ? <View style={st.grid}>{tactics.map((c) => <View key={c.id} style={st.third}>{render(c)}</View>)}</View>
        : <P muted>{`Nie masz taktyk. Każda kosztuje ${TACTIC_PRICE} monet w Sklepie i jest jednorazowa.`}</P>}

      <Modal visible={!!detail} transparent animationType="slide" onRequestClose={() => setOpen(null)}>
        <Pressable style={st.scrim} onPress={() => setOpen(null)} accessibilityLabel="Zamknij">
          {detail && <Pressable style={st.sheet} onPress={() => {}}>
            <View style={{ width: 170, alignSelf: 'center' }}>
              <Card code={detail.code} name={detail.name} kind={detail.kind} cost={detail.cost} price={detail.price} rating={detail.rating} position={detail.position}
                goals={detail.goals} assists={detail.assists} clean_sheets={detail.clean_sheets} effect={detail.team_name ?? undefined} badge={badgeOf(detail)} />
            </View>
            <P style={{ fontWeight: '700', fontSize: 18 }}>{detail.name}</P>
            <P>{detail.description}{['FWD', 'MID', 'DEF'].includes(detail.position ?? '') ? ' Combo: +1, jeśli trafisz typ "wygra jego drużyna".' : ''}</P>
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
  small: { color: C.muted, fontSize: 12 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: C.surface },
  tabOn: { borderColor: C.accent, borderWidth: 2, backgroundColor: C.surface2 },
  tabT: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '700' },
  tabN: { color: C.accent, fontFamily: F.display, fontSize: 30, lineHeight: 32 },
  minsNum: { color: C.accent, fontFamily: F.display, fontSize: 24, lineHeight: 26, textShadowColor: 'rgba(255,176,0,0.7)', textShadowRadius: 8 },
  mbar: { height: 8, borderRadius: 4, backgroundColor: C.surface2, overflow: 'hidden' },
  mfill: { height: '100%', backgroundColor: C.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  third: { width: '33.33%', padding: 3 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, backgroundColor: C.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, paddingBottom: 28, gap: 10 },
});
