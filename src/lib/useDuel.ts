import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { supabase } from './supabase';

export interface Match {
  id: number; kickoff: string; home: string; away: string; home_team_id: number; away_team_id: number;
  odds_home: number | null; odds_draw: number | null; odds_away: number | null;
  home_goals: number | null; away_goals: number | null; status: string;
}
export interface HandCard { id: string; code: string; kind: string; name: string; cost: number; price: number | null; rating: number | null; goals: number | null; assists: number | null; clean_sheets: number | null; team_id: number | null; team_name: string | null; position: string | null; needs_match: boolean; description: string; copies?: number | null; uses_left?: number | null }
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

/** Bieżący pojedynek zalogowanego gracza (najbliższa nierozliczona kolejka z jego meczem, inaczej najbliższa kolejka) + mecze + nick rywala. */
export function useDuel() {
  const [view, setView] = useState<DuelView | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [oppNick, setOppNick] = useState('Rywal');
  const [roundNo, setRoundNo] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const { data: u } = await supabase.auth.getUser();
    const me = u.user?.id;
    const { data: rounds } = await supabase.from('rounds').select('id, number, picks_deadline').is('settled_at', null).order('number');
    if (!me || !rounds?.length) { setView(null); setLoading(false); return; }
    const { data: mine } = await supabase.from('duels').select('id, round_id').is('settled_at', null).or(`home_user.eq.${me},away_user.eq.${me}`);
    // Kolejki mogą na siebie zachodzić: najpierw ta, w której jeszcze coś robisz (typy i karty otwarte), potem najstarsza nierozliczona.
    const mineByRound = rounds.map((r) => ({ r, d: mine?.find((d) => d.round_id === r.id) })).filter((x) => x.d);
    const duel = (mineByRound.find((x) => Date.parse(x.r.picks_deadline) > Date.now()) ?? mineByRound[0])?.d;
    const round = rounds.find((r) => r.id === duel?.round_id) ?? rounds[0];
    setRoundNo(round.number);
    const { data: ms } = await supabase.from('matches').select('*').eq('round_id', round.id).order('kickoff');
    setMatches(ms ?? []);
    if (!duel) { setView(null); setLoading(false); return; }
    await supabase.rpc('draw_hand', { p_duel: duel.id }); // skład na kolejkę: cały, zamyka się z końcem skreśleń
    const { data, error: e } = await supabase.rpc('my_duel', { p_duel: duel.id });
    if (e) setError(e.message);
    setView(data as DuelView);
    const { data: p } = await supabase.from('profiles').select('nick').eq('id', (data as DuelView).opponent).maybeSingle();
    if (p) setOppNick(p.nick);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { view, matches, roundNo, oppNick, loading, error, reload: load };
}

export const fmt = (iso: string) =>
  new Date(iso).toLocaleString('pl-PL', { weekday: 'short', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' });
