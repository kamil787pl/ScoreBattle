import { supabase } from './supabase';
import type { LogEntry } from '../../supabase/functions/_shared/rules.ts';

export interface DuelRow {
  id: string; league_id: string; round_id: number; home_user: string; away_user: string;
  home_score: number | null; away_score: number | null; log: LogEntry[] | null; settled_at: string | null; cycle: number;
}

/** Pojedynek z mojej strony: mój wynik, rywala, moja strona w przebiegu ('a' = gospodarz). */
export const mySide = (d: DuelRow, me: string) => {
  const home = d.home_user === me;
  return { me: (home ? d.home_score : d.away_score) ?? 0, opp: (home ? d.away_score : d.home_score) ?? 0, side: home ? 'a' : 'b', oppId: home ? d.away_user : d.home_user } as const;
};
export const resultOf = (me: number, opp: number) => (me > opp ? 'w' : me === opp ? 'd' : 'l');
export const RESULT = { w: 'WYGRANA', d: 'REMIS', l: 'PORAŻKA' } as const;

/** Wszystkie pojedynki mojej ligi (RLS: tylko członkowie ligi) i mój id. */
export async function loadDuels() {
  const { data: u } = await supabase.auth.getUser();
  const { data } = await supabase.from('duels').select('*').order('round_id');
  return { me: u.user?.id ?? '', duels: (data ?? []) as DuelRow[] };
}

export async function loadNicks(ids: string[]) {
  const { data } = await supabase.from('profiles').select('id,nick').in('id', [...new Set(ids)]);
  return new Map((data ?? []).map((p) => [p.id as string, p.nick as string]));
}
