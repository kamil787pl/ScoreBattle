import { useEffect, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { Box, Btn, Eyebrow, H1, Notice, P, Screen } from '../components/ui';
import { configured, errText, supabase } from '../lib/supabase';
import { C } from '../lib/theme';

// Kreator konta w 2 krokach: e-mail + hasło → nick. Bez maili (w Supabase wyłączone „Confirm email”,
// bo nie mamy jeszcze własnej skrzynki SMTP). Ten sam ekran loguje stałych graczy.
type Step = 'email' | 'nick';

export default function Login() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [nick, setNick] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Krok 3 z nickiem z profilu (domyślnie początek e-maila, ustawia go baza przy zakładaniu konta).
  const toNick = async (id: string) => {
    setStep('nick');
    const { data } = await supabase.from('profiles').select('nick').eq('id', id).maybeSingle();
    if (data?.nick) setNick(data.nick);
  };
  // Zalogowany bez nicku (zamknął aplikację w kroku 3): _layout odsyła tu, wracamy do kroku 3.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { if (data.session) toNick(data.session.user.id); });
  }, []);

  const run = async (fn: () => Promise<{ error: { message?: string } | null }>) => {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    setMsg(errText(error));
  };

  // Najpierw logowanie; nie wyszło = zakładamy konto. Konto już jest = złe hasło.
  const enter = () => run(async () => {
    const creds = { email: email.trim(), password: pass };
    let r = await supabase.auth.signInWithPassword(creds);
    if (r.error?.code === 'invalid_credentials') {
      const up = await supabase.auth.signUp(creds);
      if (up.error?.code === 'user_already_exists') return { error: { message: 'pass' } };
      r = up as typeof r;
    }
    if (r.data.user && !r.data.user.user_metadata?.nick_ok) toNick(r.data.user.id);
    return r;
  });
  // nick_ok w metadanych konta = kreator skończony; _layout wtedy wpuszcza do gry.
  const saveNick = () => run(async () => {
    const r = await supabase.rpc('set_nick', { p_nick: nick.trim() });
    return r.error ? r : supabase.auth.updateUser({ data: { nick_ok: true } });
  });

  const nr = step === 'email' ? 1 : 2;

  return (
    <Screen bare>
      <Eyebrow>{`Krok ${nr}/2`}</Eyebrow>
      <H1>ScoreBattle</H1>
      {!configured && <Notice>Brak kluczy Supabase. Skopiuj .env.example do .env i uzupełnij (instrukcja w README).</Notice>}
      <Box>
        {step === 'email' && <>
          <P>Załóż konto albo zaloguj się</P>
          <P muted>Nowy e-mail = nowe konto. Hasło co najmniej 6 znaków.</P>
          <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="e-mail" placeholderTextColor={C.muted}
            autoCapitalize="none" keyboardType="email-address" autoComplete="email" accessibilityLabel="E-mail" />
          <TextInput style={s.input} value={pass} onChangeText={setPass} placeholder="hasło" placeholderTextColor={C.muted}
            secureTextEntry autoCapitalize="none" autoComplete="password" accessibilityLabel="Hasło" onSubmitEditing={enter} />
          <Btn icon="arrow-right" title="Dalej" onPress={enter} disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim()) || pass.length < 6} />
        </>}

        {step === 'nick' && <>
          <P>Jak mają Cię widzieć rywale?</P>
          <P muted>Nick zobaczą znajomi w lidze. Na start dostajesz 100 monet, losowego bramkarza i 4 taktyki.</P>
          <TextInput style={s.input} value={nick} onChangeText={setNick} placeholder="nick" placeholderTextColor={C.muted}
            autoCapitalize="none" autoComplete="username" maxLength={24} accessibilityLabel="Nick" onSubmitEditing={saveNick} />
          <Btn icon="soccer" title="Gramy!" onPress={saveNick} disabled={busy || nick.trim().length < 2} />
        </>}

        {msg ? <P style={{ color: C.loss }}>{msg}</P> : null}
      </Box>
    </Screen>
  );
}

const s = StyleSheet.create({
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, color: C.fg, backgroundColor: C.surface2, fontSize: 16 },
});
