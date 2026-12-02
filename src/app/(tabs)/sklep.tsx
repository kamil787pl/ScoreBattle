import { useCallback, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Box, Btn, Card, CardSections, Chip, Coin, Eyebrow, H1, Icon, Notice, P, POS_ICON, Screen, Title, coinsChanged } from '../../components/ui';
import { Flip, Overlay, buzz } from '../../components/fx';
import { errText, supabase } from '../../lib/supabase';
import { C, F } from '../../lib/theme';
import { DECK_SIZE, DECK_MIN_GK, TACTIC_PRICE, TIER_PRICE } from '../../../supabase/functions/_shared/rules.ts';

interface Item { code: string; kind: string; name: string; price: number; rating: number | null; goals: number | null; assists: number | null; clean_sheets: number | null; cost: number; team_name: string | null; position: string | null; description: string }
const POSITIONS = [['FWD', 'Napastnicy'], ['MID', 'Pomocnicy'], ['DEF', 'Obrońcy'], ['GK', 'Bramkarze'], ['tactic', 'Taktyki']] as const;
const TIERS = [['gold', 'Złote'], ['silver', 'Srebrne'], ['bronze', 'Brązowe']] as const;
const PAGE = 12;
// Polskie znaki i wielkość liter bez znaczenia: "odegaard" znajdzie "Ødegaard", "city" znajdzie "Manchester City FC".
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').replace(/ł/gi, 'l').toLowerCase();

interface Owned { id: string; code: string; cat: { kind: string; name: string } }

export default function Sklep() {
  const [items, setItems] = useState<Item[]>([]);
  const [owned, setOwned] = useState<Owned[]>([]);
  const [deck, setDeck] = useState<string[]>([]);
  const [coins, setCoins] = useState(0);
  const [sel, setSel] = useState<Item[]>([]); // koszyk: kilka kart naraz
  const [msg, setMsg] = useState('');
  const [bought, setBought] = useState<Item[]>([]); // odsłona kart po zakupie
  const [pos, setPos] = useState<string>('FWD');
  const [tier, setTier] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const filter = (f: () => void) => { f(); setLimit(PAGE); };

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    const [{ data: cat }, { data: mine }, { data: me }, { data: d }] = await Promise.all([
      supabase.from('card_catalog').select('code,kind,name,price,rating,goals,assists,clean_sheets,cost,team_name,position,description').not('price', 'is', null).order('price', { ascending: false }).order('rating', { ascending: false, nullsFirst: false }),
      supabase.from('user_cards').select('id,code,cat:card_catalog(kind,name)').eq('spent', false),
      supabase.from('profiles').select('coins').eq('id', u.user?.id ?? '').maybeSingle(),
      supabase.from('decks').select('card_ids').maybeSingle(),
    ]);
    setItems((cat ?? []) as Item[]); setOwned((mine ?? []) as unknown as Owned[]); setCoins(me?.coins ?? 0);
    setDeck(d?.card_ids ?? []);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const total = sel.reduce((s, c) => s + c.price, 0);
  const left = coins - total;
  const picked = (c: Item) => sel.some((x) => x.code === c.code);
  const pick = (c: Item) => setSel(picked(c) ? sel.filter((x) => x.code !== c.code) : [...sel, c]);
  const buy = async () => {
    const { error } = await supabase.rpc('buy_cards', { p_codes: sel.map((c) => c.code) });
    setMsg(error ? errText(error) : `Kupione: ${sel.map((c) => c.name).join(', ')}.${deck.length && sel.some((c) => !isTactic(c)) ? ' Nowi piłkarze są poza zapisaną talią: dodaj ich niżej.' : ''}`); if (!error) { setBought(sel); setSel([]); buzz.win(); } load(); coinsChanged();
  };
  const saveDeck = async () => {
    const { error } = await supabase.rpc('set_deck', { p_cards: deck });
    setMsg(error ? errText(error) : 'Talia zapisana.'); load();
  };
  const nq = norm(q.trim());
  // Szukanie przeszukuje wszystkie pozycje, żeby "Arsenal" pokazał cały klub.
  const shown = items.filter((c) => (nq ? norm(`${c.name} ${c.team_name ?? ''}`).includes(nq) : (c.position ?? c.kind) === pos)
    && (!tier || c.kind === 'tactic' || c.price === TIER_PRICE[tier as keyof typeof TIER_PRICE]));
  const isTactic = (c: { kind: string }) => c.kind === 'tactic';
  const ownedCodes = new Set(owned.map((o) => o.code));
  const copies = (code: string) => owned.filter((o) => o.code === code).length;
  const players = owned.filter((o) => !isTactic(o.cat));
  const inDeck = players.filter((o) => deck.includes(o.id));
  const gks = inDeck.filter((o) => o.cat.kind === 'gk').length;

  const cart = sel.length > 0 && <>
    <View style={st.between}>
      <View style={st.row}><Icon name="cart-outline" size={18} color={C.accent} /><Text style={st.sum}>{total}</Text><P muted>z {coins} · {sel.length} {sel.length === 1 ? 'karta' : sel.length < 5 ? 'karty' : 'kart'}</P></View>
      <Chip icon="close" label="Wyczyść" onPress={() => setSel([])} />
    </View>
    <P muted style={left < 0 ? { color: '#ff6b6b' } : undefined}>{left < 0 ? `Brakuje ${-left} monet. Odznacz coś.` : `Po zakupie zostanie ${left} monet. Stuknij kolejną kartę, żeby dodać.`}</P>
    <Btn icon="cart-check" title={`Kup ${sel.length} · ${total} monet`} disabled={left < 0} onPress={buy} />
  </>;

  return (
    <Screen footer={cart}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Coin size={14} /><Eyebrow>Masz {coins} monet · zarabiasz je tylko meczami H2H</Eyebrow></View>
      <H1>Sklep kart</H1>
      {items.length === 0 && <P muted>Sklep jest pusty, dopóki serwer nie pobierze piłkarzy z API.</P>}
      {items.length > 0 && <Box style={{ gap: 8 }}>
        <View style={st.search}><Icon name="magnify" size={20} color={C.muted} /><TextInput style={st.input} value={q} onChangeText={(t) => filter(() => setQ(t))} placeholder="Szukaj: nazwisko albo klub"
          placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Szukaj piłkarza" /></View>
        {!nq && <View style={st.row}>{POSITIONS.map(([k, label]) =>
          <Chip key={k} icon={POS_ICON[k] ?? 'strategy'} label={`${label} ${items.filter((c) => (c.position ?? c.kind) === k).length}`} on={pos === k} onPress={() => filter(() => setPos(k))} />)}</View>}
        <View style={st.row}>{TIERS.map(([k, label]) =>
          <Chip key={k} label={`${label} · ${TIER_PRICE[k]}`} on={tier === k} onPress={() => filter(() => setTier(tier === k ? null : k))} />)}</View>
      </Box>}
      {items.length > 0 && <P muted>{shown.length === 0 ? 'Nic nie pasuje. Zmień filtr albo wpisz inne nazwisko.' : `Pokazuję ${Math.min(limit, shown.length)} z ${shown.length} · od najdroższych`}</P>}
      <CardSections items={shown.slice(0, limit)} render={(c) => <Card key={c.code} code={c.code} name={c.name} kind={c.kind} cost={c.cost} price={c.price} rating={c.rating} position={c.position} goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets}
        effect={c.team_name ?? c.description} on={picked(c)}
        badge={isTactic(c) ? { text: `${copies(c.code) ? `×${copies(c.code)} · ` : ''}${c.price} mon.`, tone: !picked(c) && left < c.price ? 'bad' : 'info' }
          : ownedCodes.has(c.code) ? { text: '✓ masz', tone: 'ok' } : { text: `${c.price} mon.`, tone: !picked(c) && left < c.price ? 'bad' : 'info' }}
        off={!picked(c) && left < c.price} onPress={() => (isTactic(c) || !ownedCodes.has(c.code)) && pick(c)} />} />
      {shown.length > limit && <Btn ghost icon="chevron-down" title={`Pokaż więcej (${shown.length - limit})`} onPress={() => setLimit(limit + PAGE)} />}

      <Box>
        <Title icon="cards-playing-outline">Twoja talia: {inDeck.length}/{DECK_SIZE} · bramkarze {gks} (min. {DECK_MIN_GK})</Title>
        <P muted>Co kolejkę losujesz z talii 8 piłkarzy do ręki. Dopóki nie zapiszesz talii, talią są wszyscy Twoi piłkarze, a kupiony piłkarz do końca skreśleń dochodzi do niepełnej ręki (później od następnej kolejki). Taktyki są poza talią: grasz je z zapasu.</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {players.map((o) => <Chip key={o.id} label={o.cat.name} on={deck.includes(o.id)}
            onPress={() => setDeck(deck.includes(o.id) ? deck.filter((x) => x !== o.id) : deck.length < DECK_SIZE ? [...deck, o.id] : deck)} />)}
        </View>
        <Btn icon="content-save-outline" title="Zapisz talię" disabled={inDeck.length !== DECK_SIZE || gks < DECK_MIN_GK} onPress={saveDeck} />
      </Box>
      {msg ? <Notice>{msg}</Notice> : null}
      {bought.length > 0 && <Overlay onClose={() => setBought([])}>
        <Text style={st.new}>{bought.length === 1 ? 'Nowa karta' : `Nowe karty · ${bought.length}`}</Text>
        <View style={st.reveal}>{bought.map((c, i) => (
          <Flip key={c.code} delay={300 + i * 350} style={[st.slot, { width: bought.length > 4 ? '30%' : bought.length > 1 ? '45%' : '55%' }]}>
            <Card code={c.code} name={c.name} kind={c.kind} cost={c.cost} price={c.price} rating={c.rating} position={c.position} goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets} effect={c.team_name ?? c.description} />
          </Flip>))}</View>
        <Btn icon="check-bold" title="Gotowe" onPress={() => setBought([])} />
      </Overlay>}
      <Notice>Taktyki są jednorazowe: po kolejce znikają. Każda kosztuje {TACTIC_PRICE} monet, możesz mieć ich kilka. Kolor piłkarza zależy od formy w sezonie: brąz 15, srebro 40, złoto 80 monet. Monet nie da się kupić ani wypłacić.</Notice>
    </Screen>
  );
}

const st = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: C.line, borderRadius: 10, paddingLeft: 10, backgroundColor: C.bg },
  input: { flex: 1, paddingHorizontal: 4, paddingVertical: 9, color: C.fg, fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  new: { color: C.accent, fontFamily: F.display, fontSize: 36, lineHeight: 38, textAlign: 'center', textTransform: 'uppercase', textShadowColor: 'rgba(255,176,0,0.7)', textShadowRadius: 12 },
  reveal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  slot: { borderTopLeftRadius: 16, borderBottomRightRadius: 16, boxShadow: '0 0 26px rgba(255,176,0,0.45)' },
  sum: { color: C.accent, fontFamily: F.display, fontSize: 24, lineHeight: 26 },
});
