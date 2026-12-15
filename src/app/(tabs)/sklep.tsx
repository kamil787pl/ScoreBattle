import { useCallback, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Box, Btn, Card, CardSections, Chip, Coin, H1, Icon, Notice, P, POS_ICON, Screen, Title, coinsChanged } from '../../components/ui';
import { Flip, Overlay, buzz } from '../../components/fx';
import { Card3D } from '../../components/Card3D';
import { Empty, Skeleton } from '../../components/states';
import { errText, supabase } from '../../lib/supabase';
import { C, F, R, tint } from '../../lib/theme';
import { CONTRACT_GAMES, DECK_SIZE, TACTIC_PRICE, TIER_PRICE, contractText, sellPrice } from '../../../supabase/functions/_shared/rules.ts';

interface Item { code: string; kind: string; name: string; price: number; rating: number | null; goals: number | null; assists: number | null; clean_sheets: number | null; cost: number; team_id: number | null; team_name: string | null; position: string | null; description: string }
const POSITIONS = [['FWD', 'Napastnicy'], ['MID', 'Pomocnicy'], ['DEF', 'Obrońcy'], ['GK', 'Bramkarze'], ['tactic', 'Taktyki']] as const;
const TIERS = [['gold', 'Złote'], ['silver', 'Srebrne'], ['bronze', 'Brązowe']] as const;
const PAGE = 12;
// Polskie znaki i wielkość liter bez znaczenia: "odegaard" znajdzie "Ødegaard", "city" znajdzie "Manchester City FC".
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').replace(/ł/gi, 'l').toLowerCase();

interface Owned { id: string; code: string; uses_left: number | null; cat: { kind: string; name: string } }

export default function Sklep() {
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [owned, setOwned] = useState<Owned[]>([]);
  const [sell, setSell] = useState<Item | null>(null); // piłkarz do sprzedania (czeka na potwierdzenie)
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
    const [{ data: cat }, { data: mine }, { data: me }] = await Promise.all([
      supabase.from('card_catalog').select('code,kind,name,price,rating,goals,assists,clean_sheets,cost,team_id,team_name,position,description').not('price', 'is', null).order('price', { ascending: false }).order('rating', { ascending: false, nullsFirst: false }),
      supabase.from('user_cards').select('id,code,uses_left,cat:card_catalog(kind,name)').eq('spent', false),
      supabase.from('profiles').select('coins').eq('id', u.user?.id ?? '').maybeSingle(),
    ]);
    setItems((cat ?? []) as Item[]); setOwned((mine ?? []) as unknown as Owned[]); setCoins(me?.coins ?? 0); setLoaded(true);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const total = sel.reduce((s, c) => s + c.price, 0);
  const left = coins - total;
  const picked = (c: Item) => sel.some((x) => x.code === c.code);
  const pick = (c: Item) => { setSell(null); setSel(picked(c) ? sel.filter((x) => x.code !== c.code) : [...sel, c]); };
  const buy = async () => {
    const { error } = await supabase.rpc('buy_cards', { p_codes: sel.map((c) => c.code) });
    setMsg(error ? errText(error) : `Kupione: ${sel.map((c) => c.name).join(', ')}.`); if (!error) { setBought(sel); setSel([]); buzz.win(); } load(); coinsChanged();
  };
  const nq = norm(q.trim());
  // Szukanie przeszukuje wszystkie pozycje, żeby "Arsenal" pokazał cały klub.
  const shown = items.filter((c) => (nq ? norm(`${c.name} ${c.team_name ?? ''}`).includes(nq) : (c.position ?? c.kind) === pos)
    && (!tier || c.kind === 'tactic' || c.price === TIER_PRICE[tier as keyof typeof TIER_PRICE]));
  const isTactic = (c: { kind: string }) => c.kind === 'tactic';
  const ownedCodes = new Set(owned.map((o) => o.code));
  const copies = (code: string) => owned.filter((o) => o.code === code).length;
  const players = owned.filter((o) => !isTactic(o.cat));
  // Skład = wszyscy piłkarze, najwyżej DECK_SIZE. Przy pełnym najpierw sprzedajesz.
  const full = players.length + sel.filter((c) => !isTactic(c)).length >= DECK_SIZE;
  const doSell = async () => {
    const id = owned.find((o) => o.code === sell?.code)?.id;
    const { error } = await supabase.rpc('sell_card', { p_card: id });
    setMsg(error ? errText(error) : `Sprzedane: ${sell?.name} za ${sellPrice(sell?.price ?? 0)} monet.`); setSell(null); load(); coinsChanged();
  };

  const selling = sell && <>
    <P>Sprzedać <Text style={{ fontWeight: '700' }}>{sell.name}</Text> ({contractText(owned.find((o) => o.code === sell.code)?.uses_left ?? 0)}) za {sellPrice(sell.price)} monet (połowa ceny)? Zwolnisz miejsce w składzie.</P>
    <View style={st.row}><View style={{ flex: 2 }}><Btn icon="cash-refund" title={`Sprzedaj · +${sellPrice(sell.price)}`} onPress={doSell} /></View>
      <View style={{ flex: 1 }}><Btn ghost icon="close" title="Anuluj" onPress={() => setSell(null)} /></View></View>
  </>;

  const cart = sel.length > 0 && <>
    <View style={st.between}>
      <View style={st.row}><Icon name="cart-outline" size={18} color={C.accent} /><Text style={st.sum}>{total}</Text><P muted>z {coins} · {sel.length} {sel.length === 1 ? 'karta' : sel.length < 5 ? 'karty' : 'kart'}</P></View>
      <Chip icon="close" label="Wyczyść" onPress={() => setSel([])} />
    </View>
    <P muted style={left < 0 ? { color: '#ff6b6b' } : undefined}>{left < 0 ? `Brakuje ${-left} monet. Odznacz coś.` : `Po zakupie zostanie ${left} monet. Stuknij kolejną kartę, żeby dodać.`}</P>
    <Btn icon="cart-check" title={`Kup ${sel.length} · ${total} monet`} disabled={left < 0} onPress={buy} />
  </>;

  return (
    <Screen footer={selling || cart}>
      {!loaded ? <Skeleton kind="cards" /> : <>
      <View style={{ gap: 4 }}>
        <View style={st.row}><Coin size={15} /><Text style={st.coinsT}>Masz {coins} monet</Text><Text style={st.small}>· tylko z pojedynków</Text></View>
        <H1>Sklep kart</H1>
      </View>
      {items.length === 0 && <Empty icon="cloud-download-outline" title="Piłkarze jeszcze się ładują"
        cta={{ title: 'Sprawdź ponownie', icon: 'refresh', onPress: () => { setLoaded(false); load(); } }}
        extra={<View style={st.prices}>{([['Złoci', TIER_PRICE.gold, '#e8b844'], ['Srebrni', TIER_PRICE.silver, '#cfd8e3'], ['Brązowi', TIER_PRICE.bronze, '#d88a52'], ['Taktyki', TACTIC_PRICE, '#7fc8ff']] as const).map(([l, p, c]) => (
          <View key={l} style={[st.price, { borderColor: c }]}><Text style={[st.priceN, { color: c }]}>{p}</Text><Text style={st.priceL}>{l}</Text></View>))}</View>}>
        Karty piłkarzy pobieramy automatycznie z danych Premier League. Wróć za kilka minut albo sprawdź ponownie. Kupisz tu piłkarzy w trzech kolorach i taktyki: Pewniak, Kontra, Mur i Faul.
      </Empty>}
      {items.length > 0 && <Box style={{ gap: 8 }}>
        <View style={st.search}><Icon name="magnify" size={20} color={C.muted} /><TextInput style={st.input} value={q} onChangeText={(t) => filter(() => setQ(t))} placeholder="Szukaj: nazwisko albo klub"
          placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Szukaj piłkarza" /></View>
        {!nq && <View style={st.row}>{POSITIONS.map(([k, label]) =>
          <Chip key={k} icon={POS_ICON[k] ?? 'strategy'} label={`${label} ${items.filter((c) => (c.position ?? c.kind) === k).length}`} on={pos === k} onPress={() => filter(() => setPos(k))} />)}</View>}
        <View style={st.row}>{TIERS.map(([k, label]) =>
          <Chip key={k} label={`${label} · ${TIER_PRICE[k]}`} on={tier === k} onPress={() => filter(() => setTier(tier === k ? null : k))} />)}</View>
      </Box>}
      {items.length > 0 && <P muted>{shown.length === 0 ? 'Nic nie pasuje. Zmień filtr albo wpisz inne nazwisko.' : `Pokazuję ${Math.min(limit, shown.length)} z ${shown.length} · od najdroższych`}</P>}
      <CardSections items={shown.slice(0, limit)} render={(c) => <Card key={c.code} code={c.code} name={c.name} kind={c.kind} team={c.team_name} teamId={c.team_id} cost={c.cost} price={c.price} rating={c.rating} position={c.position} goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets}
        effect={c.team_name ?? c.description}
        badge={isTactic(c) ? { text: `${copies(c.code) ? `×${copies(c.code)} · ` : ''}${c.price} mon.`, tone: !picked(c) && left < c.price ? 'bad' : 'info' }
          : ownedCodes.has(c.code) ? { text: '✓ masz', tone: 'ok' } : { text: `${c.price} mon.`, tone: !picked(c) && (left < c.price || full) ? 'bad' : 'info' }}
        off={!picked(c) && !(ownedCodes.has(c.code) && !isTactic(c)) && (left < c.price || (full && !isTactic(c)))} on={picked(c) || sell?.code === c.code}
        onPress={() => (ownedCodes.has(c.code) && !isTactic(c) ? (setSel([]), setSell(c)) : pick(c))}
        uses={!isTactic(c) && ownedCodes.has(c.code) ? owned.find((o) => o.code === c.code)?.uses_left ?? null : undefined} />} />
      {shown.length > limit && <Btn ghost icon="chevron-down" title={`Pokaż więcej (${shown.length - limit})`} onPress={() => setLimit(limit + PAGE)} />}

      <Box>
        <Title icon="cards-playing-outline">Twój skład: {players.length}/{DECK_SIZE}</Title>
        <P muted>Grają wszyscy Twoi piłkarze, a kogo wystawisz, decyduje 90 minut. Kupiony piłkarz ma kontrakt na {CONTRACT_GAMES} meczów: liczy się tylko zagrana karta, po ostatnim meczu karta znika. {players.length >= DECK_SIZE ? 'Skład jest pełny: stuknij swojego piłkarza (✓ masz), żeby go sprzedać za połowę ceny i zrobić miejsce.' : `Zmieścisz jeszcze ${DECK_SIZE - players.length}.`} Taktyki są poza składem: grasz je z zapasu.</P>
      </Box>
      {msg ? <Notice>{msg}</Notice> : null}
      {bought.length > 0 && <Overlay onClose={() => setBought([])}>
        <Text style={st.new}>{bought.length === 1 ? 'Nowa karta' : `Nowe karty · ${bought.length}`}</Text>
        <View style={st.reveal}>{[...bought].sort((a, b) => a.price - b.price).map((c, i, all) => {
          const Reveal = all.length <= 6 ? Card3D : Flip; // każda karta 3D to osobny kontekst WebGL
          return <Reveal key={c.code} delay={300 + i * 350} rare={!!c.position && c.price >= 80} style={[st.slot, { width: bought.length > 4 ? '30%' : bought.length > 1 ? '45%' : '55%' }]}>
            <Card code={c.code} name={c.name} kind={c.kind} team={c.team_name} teamId={c.team_id} cost={c.cost} price={c.price} rating={c.rating} position={c.position} goals={c.goals} assists={c.assists} clean_sheets={c.clean_sheets} effect={c.team_name ?? c.description} />
          </Reveal>; })}</View>
        <Btn icon="check-bold" title="Gotowe" onPress={() => setBought([])} />
      </Overlay>}
      <Notice>Taktyki są jednorazowe: po kolejce znikają. Każda kosztuje {TACTIC_PRICE} monet, możesz mieć ich kilka. Kolor ramki piłkarza zależy od formy w sezonie: brąz {TIER_PRICE.bronze}, srebro {TIER_PRICE.silver}, złoto {TIER_PRICE.gold} monet. Monet nie da się kupić ani wypłacić.</Notice>
      </>}
    </Screen>
  );
}

const st = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: C.line, borderRadius: R.ctl, paddingLeft: 10, backgroundColor: C.bg, minHeight: 44 },
  input: { flex: 1, paddingHorizontal: 4, paddingVertical: 10, color: C.fg, fontSize: 15 },
  coinsT: { color: C.accent, fontFamily: F.num, fontSize: 20, lineHeight: 22 },
  small: { color: C.muted, fontSize: 13 },
  prices: { flexDirection: 'row', gap: 6, alignSelf: 'stretch' },
  price: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: R.ctl, paddingVertical: 6, backgroundColor: 'rgba(0,0,0,0.25)' },
  priceN: { fontFamily: F.num, fontSize: 22, lineHeight: 24 },
  priceL: { color: C.muted, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  new: { color: C.accent, fontFamily: F.display, fontSize: 36, lineHeight: 38, textAlign: 'center', textTransform: 'uppercase', textShadowColor: tint(0.7), textShadowRadius: 12 },
  reveal: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  slot: { borderRadius: 10, boxShadow: `0 0 26px ${tint(0.45)}` },
  sum: { color: C.accent, fontFamily: F.display, fontSize: 24, lineHeight: 26 },
});
