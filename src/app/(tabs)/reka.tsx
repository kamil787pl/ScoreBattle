import { useEffect, useState } from 'react';
import { type Badge, Box, Btn, Card, CardSections, Chip, Eyebrow, H1, Notice, P, Screen } from '../../components/ui';
import { errText, supabase } from '../../lib/supabase';
import { fmt, type HandCard, useDuel } from '../../lib/useDuel';
import { HAND_SIZE, MINUTES_PER_WEEKEND, SPY_COST, SWAP_MAX } from '../../../supabase/functions/_shared/rules.ts';

export default function Reka() {
  const { view, matches, reload } = useDuel();
  const [played, setPlayed] = useState<Record<string, number | null>>({}); // card_id -> match_id
  const [choosing, setChoosing] = useState<string | null>(null);
  const [swapSel, setSwapSel] = useState<string[] | null>(null); // tryb wymiany: wybrane karty do oddania
  const [msg, setMsg] = useState('');

  // Zagrania z serwera tylko przy wejściu do pojedynku, żeby wymiana kart nie kasowała niezapisanych zagrań.
  useEffect(() => { if (view) setPlayed(Object.fromEntries(view.my_plays.map((p) => [p.card_id, p.match_id]))); }, [view?.duel.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!view) return <Screen><H1>Ręka</H1><P muted>Brak meczu w tej kolejce.</P></Screen>;
  const locked = Date.now() >= Date.parse(view.round.picks_deadline);
  const spy = view.spy_seen ? SPY_COST : 0;
  const used = view.hand.filter((c) => c.id in played).reduce((s, c) => s + c.cost, 0) + spy;
  const banned = view.banned_for_me ?? [];

  const tap = (id: string) => {
    if (locked) return;
    if (swapSel) { setSwapSel(swapSel.includes(id) ? swapSel.filter((x) => x !== id) : swapSel.length < SWAP_MAX ? [...swapSel, id] : swapSel); return; }
    const c = view.hand.find((h) => h.id === id)!;
    if (id in played) { const { [id]: _, ...rest } = played; setPlayed(rest); return; }
    if (used + c.cost > MINUTES_PER_WEEKEND) { setMsg(`Za mało minut: ta karta kosztuje ${c.cost}'.`); return; }
    if (c.kind === 'special' && view.hand.some((h) => h.kind === 'special' && h.id in played)) { setMsg('W weekendzie zagrasz tylko 1 kartę specjalną.'); return; }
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
  // Piłkarz liczy się tylko w typowanym meczu swojej drużyny: pokaż to na karcie
  const badgeOf = (c: HandCard): Badge | undefined => {
    if (c.kind === 'special') return { text: 'jednorazowa', tone: 'info' };
    const m = c.team_id == null ? null : matches.find((x) => x.home_team_id === c.team_id || x.away_team_id === c.team_id);
    if (!m) return c.team_id == null ? undefined : { text: 'nie gra', tone: 'bad' };
    if (banned.includes(m.id)) return { text: '✕ skreślony', tone: 'bad' };
    return view.my_picks.some((p) => p.match_id === m.id) ? { text: '✓ typujesz', tone: 'ok' } : { text: '! wytypuj mecz', tone: 'warn' };
  };
  const card = choosing ? view.hand.find((h) => h.id === choosing) : null;
  // Pewniak: mój typ. Kontra i Mur: mecz rywala (bez tych, które mu skreśliłem). Reszta: mój mecz.
  const options = card?.code === 'pewniak' ? matches.filter((m) => view.my_picks.some((p) => p.match_id === m.id))
    : card && ['kontra', 'mur'].includes(card.code) ? matches.filter((m) => !view.my_bans.includes(m.id))
    : matches.filter((m) => !banned.includes(m.id));

  return (
    <Screen>
      <Eyebrow>Odkrycie kart {fmt(view.round.reveal_at)}</Eyebrow>
      <H1>Twoja ręka</H1>
      <Box>
        <P style={{ fontWeight: '700' }}>Minuty: {MINUTES_PER_WEEKEND - used}' z {MINUTES_PER_WEEKEND}' zostało{spy ? ` (${SPY_COST}' na szpiega)` : ''}</P>
        <P muted>{locked ? `Termin minął ${fmt(view.round.picks_deadline)}: karty są zablokowane.`
          : `Masz ${view.hand.length} kart z talii. Stuknij kartę, żeby ją zagrać, a jeszcze raz, żeby cofnąć. Piłkarz liczy się tylko w meczu, który typujesz.`}</P>
      </Box>
      <CardSections items={view.hand} render={(c) => <Card key={c.id} code={c.code} name={c.name} kind={c.kind} cost={c.cost} price={c.price} rating={c.rating} position={c.position} goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets}
        effect={c.team_name ?? c.description} badge={badgeOf(c)} on={swapSel ? swapSel.includes(c.id) : c.id in played}
        off={!swapSel && !(c.id in played) && used + c.cost > MINUTES_PER_WEEKEND} onPress={() => tap(c.id)} />} />
      {card && (
        <Box>
          <P style={{ fontWeight: '700' }}>{card.name}: wybierz mecz</P>
          {options.length === 0 ? <P muted>Najpierw wytypuj mecze.</P> : options.map((m) =>
            <Chip key={m.id} label={`${m.home} – ${m.away}`} onPress={() => { setPlayed({ ...played, [card.id]: m.id }); setChoosing(null); }} />)}
          <Btn ghost title="Anuluj" onPress={() => setChoosing(null)} />
        </Box>
      )}
      {!locked && !view.swapped && view.hand.length >= HAND_SIZE && (swapSel
        ? <><Btn title={`Wymień ${swapSel.length} z ${SWAP_MAX}`} disabled={!swapSel.length} onPress={swap} /><Btn ghost title="Anuluj wymianę" onPress={() => setSwapSel(null)} /></>
        : <Btn ghost title={`Wymień do ${SWAP_MAX} kart (raz na kolejkę)`} onPress={() => setSwapSel([])} />)}
      {!locked && !swapSel && <Btn title="Zatwierdź karty" onPress={save} />}
      {view.opp_plays && <Box><Eyebrow>Karty rywala</Eyebrow><P>{view.opp_plays.map((p) => p.name).join(', ') || 'bez kart'}</P></Box>}
      {msg ? <Notice>{msg}</Notice> : null}
    </Screen>
  );
}
