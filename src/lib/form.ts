// Forma drużyny z tabeli matches (czysta funkcja, test: form.test.ts).
export type Result = 'w' | 'd' | 'l';
export interface Match { home: string; away: string; home_team_id: number; away_team_id: number; home_goals: number | null; away_goals: number | null; status: string; kickoff: string }

/** Ostatnie 5 zakończonych meczów drużyny (najstarszy pierwszy) i najbliższy rywal (pierwszy niezaczęty mecz). */
export function formOf(ms: Match[], teamId: number, now: number): { form: Result[]; next: string | null } {
  const form = ms.filter((m) => m.status === 'FT' && m.home_goals != null && m.away_goals != null).slice(-5).map((m): Result => {
    const [my, opp] = m.home_team_id === teamId ? [m.home_goals!, m.away_goals!] : [m.away_goals!, m.home_goals!];
    return my > opp ? 'w' : my === opp ? 'd' : 'l';
  });
  const n = ms.find((m) => m.status === 'NS' && new Date(m.kickoff).getTime() > now);
  return { form, next: n ? (n.home_team_id === teamId ? n.away : n.home) : null };
}

