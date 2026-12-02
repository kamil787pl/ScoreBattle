import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { C, F } from '../../lib/theme';
import { type Badge, Box, Btn, Card, CardSections, Chip, Eyebrow, H1, Icon, P, POS_ICON, Screen, TACTIC_ICON } from '../../components/ui';
import { errText, supabase } from '../../lib/supabase';
import { fmt, type HandCard, useDuel } from '../../lib/useDuel';
import { HAND_SIZE, MINUTES_PER_WEEKEND, SPY_COST, SWAP_MAX, PICKS_PER_PLAYER } from '../../../supabase/functions/_shared/rules.ts';

export default function Reka() {
  const { view, matches, reload } = useDuel();
  const [played, setPlayed] = useState<Record<string, number | null>>({}); // card_id -> match_id
  const [choosing, setChoosing] = useState<string | null>(null);
  const [swapSel, setSwapSel] = useState<string[] | null>(null); // tryb wymiany: wybrane karty do oddania
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState<string | null>(null); // karta pokazana w szczegółach
  const [deck, setDeck] = useState<HandCard[] | null>(null); // podgląd całej talii

  // Zagrania z serwera tylko przy wejściu do pojedynku, żeby wymiana kart nie kasowała niezapisanych zagrań.
  useEffect(() => { if (view) setPlayed(Object.fromEntries(view.my_plays.map((p) => [p.card_id, p.match_id]))); }, [view?.duel.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!view) return <Screen><H1>Ręka</H1><P muted>Brak meczu w tej kolejce.</P></Screen>;
  const locked = Date.now() >= Date.parse(view.round.picks_deadline);
  // Karty dopiero po odkryciu skreśleń, razem z typami: wcześniej nie wiesz, czy mecz piłkarza nie jest Ci skreślony, a Pewniak potrzebuje typu.
  const early = Date.now() < Date.parse(view.round.bans_reveal);
  // Ręka zamyka się ze skreśleniami: rywal nie wymieni piłkarzy z meczów, które mu skreślisz.
  const handOpen = Date.now() < Date.parse(view.round.bans_deadline);
  const closed = locked || early;
  const spy = view.spy_seen ? SPY_COST : 0;
  const used = view.hand.filter((c) => c.id in played).reduce((s, c) => s + c.cost, 0) + spy;
  const banned = view.banned_for_me ?? [];

  const isPlayer = (c: HandCard) => c.kind === 'player' || c.kind === 'gk';
  const tap = (id: string) => {
    if (swapSel && !locked && isPlayer(view.hand.find((h) => h.id === id)!)) { setSwapSel(swapSel.includes(id) ? swapSel.filter((x) => x !== id) : swapSel.length < SWAP_MAX ? [...swapSel, id] : swapSel); return; }
    if (swapSel) return;
    if (closed) { setOpen(id); return; }
    toggle(id); // stuknięcie zaznacza kartę do zagrania, przytrzymanie pokazuje szczegóły
  };
  const toggle = (id: string) => {
    setOpen(null);
    if (closed) return;
    const c = view.hand.find((h) => h.id === id)!;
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
    if (!isPlayer(c)) return { text: `zapas ×${c.copies ?? 1}`, tone: 'info' };
    const m = c.team_id == null ? null : matches.find((x) => x.home_team_id === c.team_id || x.away_team_id === c.team_id);
    if (!m) return c.team_id == null ? undefined : { text: 'nie gra', tone: 'bad' };
    if (banned.includes(m.id)) return { text: '✕ skreślony', tone: 'bad' };
    return view.my_picks.some((p) => p.match_id === m.id) ? { text: '✓ gra · combo możliwe', tone: 'ok' } : { text: '✓ gra', tone: 'ok' };
  };
  const showDeck = async () => {
    const [{ data: cards }, { data: d }] = await Promise.all([
      supabase.from('user_cards').select('id,code,cat:card_catalog(kind,name,cost,price,rating,goals,assists,clean_sheets,team_id,team_name,position,needs_match,description)').eq('spent', false),
      supabase.from('decks').select('card_ids').maybeSingle(),
    ]);
    const all = ((cards ?? []) as unknown as { id: string; code: string; cat: Omit<HandCard, 'id' | 'code'> }[]).map((u) => ({ ...u.cat, id: u.id, code: u.code }));
    const players = all.filter(isPlayer);
    setDeck(d?.card_ids?.length ? players.filter((c) => d.card_ids.includes(c.id)) : players); // bez zapisanej talii talią jest cała kolekcja
  };
  const detail = open ? view.hand.find((h) => h.id === open) : null;
  const playedCards = view.hand.filter((c) => c.id in played);
  const card = choosing ? view.hand.find((h) => h.id === choosing) : null;
  // Pewniak: mój typ. Kontra i Mur: mecz rywala (bez tych, które mu skreśliłem). Reszta: mój mecz.
  const options = card?.code === 'pewniak' ? matches.filter((m) => view.my_picks.some((p) => p.match_id === m.id))
    : card && ['kontra', 'mur'].includes(card.code) ? matches.filter((m) => !view.my_bans.includes(m.id))
    : matches.filter((m) => !banned.includes(m.id));

  const n = playedCards.length;
  const bar = <>
    <View style={st.between}>
      <View style={st.mins}><Icon name="timer-outline" size={18} color={C.accent} /><Text style={st.minsNum}>{used}'</Text><P muted>z {MINUTES_PER_WEEKEND}' · zostało {MINUTES_PER_WEEKEND - used}'</P></View>
      <P muted>{n} {n === 1 ? 'karta' : n > 1 && n < 5 ? 'karty' : 'kart'}</P>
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
      <Eyebrow icon="eye-outline">Odkrycie kart {fmt(view.round.reveal_at)}</Eyebrow>
      <H1>Twoja ręka</H1>
      <Box style={playedCards.length ? { borderColor: C.accent } : undefined}>
        <Eyebrow icon="cards-outline">Zagrane karty</Eyebrow>
        {playedCards.length ? <View style={st.chips}>{playedCards.map((c) => {
          const m = matches.find((x) => x.id === played[c.id]);
          return <Chip key={c.id} on icon={TACTIC_ICON[c.code] ?? POS_ICON[c.position ?? ''] ?? 'account'} label={`${c.name.split(' ').slice(-1)[0]} · ${c.cost}'${m ? ` · ${m.home}` : ''}`} onPress={() => setOpen(c.id)} />;
        })}</View> : null}
        <P muted>{locked ? `Termin minął ${fmt(view.round.picks_deadline)}: karty są zablokowane.`
          : early ? `Karty zagrasz po odkryciu skreśleń (${fmt(view.round.bans_reveal)}), razem z typami. ${handOpen ? 'Do końca skreśleń możesz jeszcze wymienić karty, potem ręka się zamyka.' : 'Ręka jest już zamknięta.'}`
          : view.my_picks.length < PICKS_PER_PLAYER ? 'Najpierw typy na Kuponie: Pewniak działa tylko na Twój typ, a typ na wygraną drużyny piłkarza daje combo +1.'
          : playedCards.length ? `${spy ? `${SPY_COST}' poszło na szpiega. ` : ''}Zapisz je przyciskiem na dole ekranu.` : 'Stuknij karty, które chcesz zagrać: licznik minut liczy się od razu. Przytrzymaj kartę, żeby zobaczyć szczegóły. Piłkarz punktuje w meczu swojej drużyny, a typ na jej wygraną daje combo +1. Taktyki są jednorazowe: po kolejce znikają, nowe kupisz w sklepie.'}</P>
      </Box>
      <View style={st.between}><Eyebrow icon="hand-back-right-outline">W ręce · {view.hand.filter(isPlayer).length} z {HAND_SIZE} piłkarzy</Eyebrow><Chip icon="cards-playing-outline" label="Talia" onPress={showDeck} /></View>
      {handOpen && view.hand.filter(isPlayer).length < HAND_SIZE && <P muted>Masz w talii za mało piłkarzy na pełną rękę. Dokup ich w Sklepie: do końca skreśleń nowi piłkarze dochodzą do ręki od razu.</P>}
      <CardSections items={view.hand} render={(c) => <Card key={c.id} code={c.code} name={c.name} kind={c.kind} cost={c.cost} price={c.price} rating={c.rating} position={c.position} goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets}
        effect={c.team_name ?? c.description} badge={badgeOf(c)} on={swapSel ? swapSel.includes(c.id) : c.id in played}
        off={swapSel ? !isPlayer(c) : !(c.id in played) && used + c.cost > MINUTES_PER_WEEKEND} onPress={() => tap(c.id)} onLongPress={() => setOpen(c.id)} />} />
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
      <Modal visible={!!deck} transparent animationType="slide" onRequestClose={() => setDeck(null)}>
        <View style={st.scrim}>
          <View style={[st.sheet, { maxHeight: '85%' }]}>
            <View style={st.between}><P style={{ fontWeight: '700', fontSize: 18 }}>Twoja talia · {deck?.length ?? 0} kart</P><Chip icon="close" label="Zamknij" onPress={() => setDeck(null)} /></View>
            <P muted>Co kolejkę losujesz {HAND_SIZE} piłkarzy. Wyszarzeni są teraz w talii, nie w ręce. Do końca skreśleń kupiony piłkarz dochodzi do niepełnej ręki od razu, potem od następnej kolejki. Talię ułożysz w zakładce Sklep, taktyki grasz z zapasu.</P>
            <ScrollView>
              <CardSections items={deck ?? []} render={(c) => <Card key={c.id} code={c.code} name={c.name} kind={c.kind} cost={c.cost} price={c.price} rating={c.rating} position={c.position}
                goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets} effect={c.team_name ?? c.description} off={!view.hand.some((h) => h.id === c.id)} />} />
            </ScrollView>
          </View>
        </View>
      </Modal>
      {handOpen && !view.swapped && view.hand.filter(isPlayer).length >= HAND_SIZE && (swapSel
        ? <><Btn icon="swap-horizontal-bold" title={`Wymień ${swapSel.length} z ${SWAP_MAX}`} disabled={!swapSel.length} onPress={swap} /><Btn ghost icon="close" title="Anuluj wymianę" onPress={() => setSwapSel(null)} /></>
        : <Btn ghost icon="swap-horizontal-bold" title={`Wymień do ${SWAP_MAX} kart (raz na kolejkę)`} onPress={() => setSwapSel([])} />)}
      {view.opp_plays && <Box><Eyebrow icon="account-outline">Karty rywala</Eyebrow><P>{view.opp_plays.map((p) => p.name).join(', ') || 'bez kart'}</P></Box>}
    </Screen>
  );
}

const st = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  mins: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  minsNum: { color: C.accent, fontFamily: F.display, fontSize: 24, lineHeight: 26, textShadowColor: 'rgba(255,176,0,0.7)', textShadowRadius: 8 },
  mbar: { height: 8, borderRadius: 4, backgroundColor: C.surface2, overflow: 'hidden' },
  mfill: { height: '100%', backgroundColor: C.accent },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 520, backgroundColor: C.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, paddingBottom: 28, gap: 10 },
});
