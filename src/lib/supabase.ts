import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Tylko publiczne wartości (EXPO_PUBLIC_*). Klucza service_role nigdy nie dajemy do aplikacji.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const configured = Boolean(url && key);

export const supabase = createClient(url ?? 'http://localhost', key ?? 'brak-klucza', {
  auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

/** Komunikaty błędów z RPC (raise exception '<kod>') po polsku. */
const MSG: Record<string, string> = {
  deadline: 'Termin minął albo jeszcze się nie zaczął.',
  count: 'Zła liczba meczów.',
  pick: 'Tego meczu nie możesz typować.',
  minutes: 'Za mało minut na te karty.',
  early: 'Karty zagrasz po odkryciu skreśleń, razem z typami.',
  match: 'Ta karta potrzebuje meczu, który możesz typować.',
  coins: 'Za mało monet.',
  owned: 'Masz już tę kartę.',
  code: 'Nie ma ligi z takim kodem.',
  started: 'Liga już wystartowała.',
  one_league: 'Grasz już w innej lidze. Na razie można grać tylko w jednej.',
  self: 'Nie możesz wyrzucić siebie. Użyj „Wyjdź z ligi”.',
  member: 'Ten gracz nie jest w lidze.',
  full: 'Liga jest pełna.',
  used: 'Szpieg już był w tej kolejce.',
  banned: 'Mecz tego piłkarza jest Ci skreślony, karta by przepadła.',
  deck_full: 'Masz już 11 piłkarzy. Sprzedaj któregoś, żeby kupić nowego.',
  starter: 'Bramkarza startowego nie da się sprzedać: zostaje na zawsze.',
  contract: 'Ten piłkarz ma ostatni mecz kontraktu i gra już w innej kolejce.',
  locked: 'Ten piłkarz jest w ręce zamkniętej skreśleniami. Sprzedasz go po rozliczeniu kolejki.',
  dup: 'Każdą taktykę zagrasz w kolejce raz.',
  card: 'Tej karty nie masz w ręce ani w zapasie.',
  deck_gk: 'W składzie musi być co najmniej 1 bramkarz.',
  owner: 'To może zrobić tylko admin ligi.',
  players: 'Potrzeba co najmniej 2 graczy.',
  nick: 'Nick musi mieć od 2 do 24 znaków.',
  pass: 'Złe hasło do tego e-maila.',
};
export const errText = (e: { message?: string } | null) => (e ? MSG[e.message ?? ''] ?? e.message ?? 'Coś poszło nie tak.' : '');
