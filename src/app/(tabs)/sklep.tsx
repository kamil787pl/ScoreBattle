import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Box, Btn, Card, CardSections, Chip, Eyebrow, H1, Notice, P, Screen } from '../../components/ui';
import { errText, supabase } from '../../lib/supabase';
import { DECK_SIZE, DECK_MAX_SPECIAL, DECK_MIN_GK } from '../../../supabase/functions/_shared/rules.ts';

interface Item { code: string; kind: string; name: string; price: number; cost: number; team_name: string | null; position: string | null; description: string }
interface Owned { id: string; code: string; cat: { kind: string; name: string } }

export default function Sklep() {
  const [items, setItems] = useState<Item[]>([]);
  const [owned, setOwned] = useState<Owned[]>([]);
  const [deck, setDeck] = useState<string[]>([]);
  const [coins, setCoins] = useState(0);
  const [sel, setSel] = useState<Item | null>(null);
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    const [{ data: cat }, { data: mine }, { data: me }, { data: d }] = await Promise.all([
      supabase.from('card_catalog').select('code,kind,name,price,cost,team_name,position,description').not('price', 'is', null).order('price', { ascending: false }),
      supabase.from('user_cards').select('id,code,cat:card_catalog(kind,name)').eq('spent', false),
      supabase.from('profiles').select('coins').eq('id', u.user?.id ?? '').maybeSingle(),
      supabase.from('decks').select('card_ids').maybeSingle(),
    ]);
    setItems((cat ?? []) as Item[]); setOwned((mine ?? []) as unknown as Owned[]); setCoins(me?.coins ?? 0);
    setDeck(d?.card_ids ?? []);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const buy = async () => {
    if (!sel) return;
    const { error } = await supabase.rpc('buy_card', { p_code: sel.code });
    setMsg(error ? errText(error) : `Masz kartę: ${sel.name}`); setSel(null); load();
  };
  const saveDeck = async () => {
    const { error } = await supabase.rpc('set_deck', { p_cards: deck });
    setMsg(error ? errText(error) : 'Talia zapisana.'); load();
  };
  const ownedCodes = new Set(owned.map((o) => o.code));
  const inDeck = owned.filter((o) => deck.includes(o.id));
  const specials = inDeck.filter((o) => o.cat.kind === 'special').length, gks = inDeck.filter((o) => o.cat.kind === 'gk').length;

  return (
    <Screen>
      <Eyebrow>Masz {coins} monet · zarabiasz je tylko meczami H2H</Eyebrow>
      <H1>Sklep kart</H1>
      {items.length === 0 && <P muted>Sklep jest pusty, dopóki serwer nie pobierze piłkarzy z API.</P>}
      <CardSections items={items} render={(c) => <Card key={c.code} code={c.code} name={c.name} kind={c.kind} cost={c.cost} price={c.price} position={c.position}
        effect={c.team_name ?? c.description} on={sel?.code === c.code}
        badge={ownedCodes.has(c.code) ? { text: '✓ masz', tone: 'ok' } : { text: `${c.price} mon.`, tone: coins < c.price ? 'bad' : 'info' }}
        onPress={() => !ownedCodes.has(c.code) && setSel(c)} />} />
      {sel && <Btn title={`Kup ${sel.name} · ${sel.price}`} disabled={coins < sel.price} onPress={buy} />}

      <Box>
        <P style={{ fontWeight: '700' }}>Twoja talia: {inDeck.length}/{DECK_SIZE} · bramkarze {gks} (min. {DECK_MIN_GK})</P>
        <P muted>Co kolejkę losujesz z talii 8 kart. Dopóki masz mniej niż {DECK_SIZE} kart, talią jest cała kolekcja.</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {owned.map((o) => <Chip key={o.id} label={o.cat.name} on={deck.includes(o.id)}
            onPress={() => setDeck(deck.includes(o.id) ? deck.filter((x) => x !== o.id) : deck.length < DECK_SIZE ? [...deck, o.id] : deck)} />)}
        </View>
        <Btn title="Zapisz talię" disabled={inDeck.length !== DECK_SIZE || specials > DECK_MAX_SPECIAL || gks < DECK_MIN_GK} onPress={saveDeck} />
      </Box>
      {msg ? <Notice>{msg}</Notice> : null}
      <Notice>Karty taktyki (Pewniak, Kontra, Mur, VAR) masz od startu. Kolor piłkarza zależy od formy w sezonie: brąz 15, srebro 40, złoto 80 monet. Monet nie da się kupić ani wypłacić.</Notice>
    </Screen>
  );
}
