import { supabase } from './supabase';
import { loadDuels, mySide } from './history';
import { formOf, type Match, type Result } from './form.ts';

/** Dane z odwrotu karty piłkarza: forma drużyny i najbliższy rywal (tabela matches) oraz ile razy zagrałeś kartę i ile goli Ci dała (przebiegi pojedynków). */
export interface CardExtra { form: Result[]; next: string | null; plays: number; goals: number }

// shortcut: pamięć na 5 minut, żeby obracanie kilku kart nie pytało bazy za każdym razem; po rozliczeniu kolejki dane dojdą najpóźniej po 5 min.
const TTL = 5 * 60e3;
const cache = new Map<string, { at: number; p: Promise<unknown> }>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.p as Promise<T>;
  const p = load().catch((e) => { cache.delete(key); throw e; });
  cache.set(key, { at: Date.now(), p });
  return p;
}

export const teamForm = (teamId: number) => once(`t${teamId}`, async () => {
  const { data } = await supabase.from('matches').select('home,away,home_team_id,away_team_id,home_goals,away_goals,status,kickoff')
    .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`).order('kickoff');
  return formOf((data ?? []) as Match[], teamId, Date.now());
});

/** Moje zagrania (my_stats) i gole z każdej karty w rozliczonych pojedynkach (jak „Najlepsze karty” w Profilu). */
export const myCardStats = () => once('me', async () => {
  const [{ me, duels }, { data: s }] = await Promise.all([loadDuels(), supabase.rpc('my_stats')]);
  const goals = new Map<string, number>();
  for (const d of duels) {
    if (!d.settled_at || (d.home_user !== me && d.away_user !== me)) continue;
    const side = mySide(d, me).side;
    for (const e of d.log ?? []) if (e.side === side && e.code) goals.set(e.code, (goals.get(e.code) ?? 0) + Math.abs(e.delta));
  }
  return { plays: ((s as { plays?: Record<string, number> } | null)?.plays ?? {}), goals };
});
