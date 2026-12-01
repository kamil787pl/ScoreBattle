import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { supabase } from './supabase';

export interface Match {
  id: number; kickoff: string; home: string; away: string; home_team_id: number; away_team_id: number;
  odds_home: number | null; odds_draw: number | null; odds_away: number | null;
  home_goals: number | null; away_goals: number | null; status: string;
}
export interface HandCard { id: string; code: string; kind: string; name: string; cost: number; price: number | null; team_id: number | null; team_name: string | null; position: string | null; needs_match: boolean; description: string }
export interface DuelView {
  duel: { id: string; home_user: string; away_user: string; home_score: number | null; away_score: number | null; settled_at: string | null };
  round: { id: number; number: number; bans_deadline: string; bans_reveal: string; picks_deadline: string; reveal_at: string };
  opponent: string;
  my_bans: number[]; banned_for_me: number[] | null;
  my_picks: { match_id: number; outcome: 0 | 1 | 2 }[];
  hand: HandCard[]; my_plays: { card_id: string; match_id: number | null }[];
  spy_seen: string[] | null;
  swapped: boolean;
  opp_picks: { match_id: number; outcome: number }[] | null;
  opp_plays: { name: string; match_id: number | null }[] | null;
}

/** Bieżący pojedynek zalogowanego gracza (pierwsza nierozliczona kolejka) + mecze kolejki + nick rywala. */
export function useDuel() {
  const [view, setView] = useState<DuelView | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [oppNick, setOppNick] = useState('Rywal');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const { data: u } = await supabase.auth.getUser();
    const me = u.user?.id;
    const { data: round } = await supabase.from('rounds').select('id').is('settled_at', null).order('number').limit(1).maybeSingle();
    if (!me || !round) { setView(null); setLoading(false); return; }
    const { data: duel } = await supabase.from('duels').select('id').eq('round_id', round.id)
      .or(`home_user.eq.${me},away_user.eq.${me}`).limit(1).maybeSingle();
    const { data: ms } = await supabase.from('matches').select('*').eq('round_id', round.id).order('kickoff');
    setMatches(ms ?? []);
    if (!duel) { setView(null); setLoading(false); return; }
    await supabase.rpc('draw_hand', { p_duel: duel.id }); // ręka losuje się raz, potem zwraca tę samą
    const { data, error: e } = await supabase.rpc('my_duel', { p_duel: duel.id });
    if (e) setError(e.message);
    setView(data as DuelView);
    const { data: p } = await supabase.from('profiles').select('nick').eq('id', (data as DuelView).opponent).maybeSingle();
    if (p) setOppNick(p.nick);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { view, matches, oppNick, loading, error, reload: load };
}

export const fmt = (iso: string) =>
  new Date(iso).toLocaleString('pl-PL', { weekday: 'short', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' });
