import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Box, Btn, Eyebrow, H1, Notice, P, Screen } from '../../components/ui';
import { errText, supabase } from '../../lib/supabase';

interface Preview { name: string; players: number; full: boolean; started: boolean; admin: string; member: boolean; other_league: boolean }

/** Ekran z linku zaproszenia: podgląd ligi i jeden przycisk Dołącz. */
export default function Dolacz() {
  const { kod } = useLocalSearchParams<{ kod: string }>();
  const [p, setP] = useState<Preview | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    supabase.rpc('league_preview', { p_code: kod }).then(({ data, error }) => (error ? setMsg(errText(error)) : setP(data as Preview)));
  }, [kod]);

  const join = async () => {
    const { error } = await supabase.rpc('join_league', { p_code: kod });
    if (error) setMsg(errText(error)); else router.replace('/liga');
  };

  return (
    <Screen bare>
      <Eyebrow icon="email-outline">Zaproszenie do ligi</Eyebrow>
      <H1>{p?.name ?? 'Liga'}</H1>
      {p && (
        <Box>
          <P>{p.players}/10 graczy · admin: {p.admin}</P>
          {p.started && !p.member && <P muted>Liga już gra. Wejdziesz do terminarza od następnego cyklu.</P>}
          {p.member ? <><P muted>Już jesteś w tej lidze.</P><Btn icon="trophy-outline" title="Przejdź do ligi" onPress={() => router.replace('/liga')} /></>
            : p.other_league ? <P muted>Grasz już w innej lidze. Na razie można grać tylko w jednej.</P>
            : p.full ? <P muted>Liga jest pełna (10 graczy).</P>
            : <Btn icon="login" title="Dołącz" onPress={join} />}
        </Box>
      )}
      {msg ? <Notice>{msg}</Notice> : null}
      <Btn ghost icon="home-variant" title="Do aplikacji" onPress={() => router.replace('/')} />
    </Screen>
  );
}
