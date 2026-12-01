import { useEffect, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { Box, Btn, Eyebrow, H1, Notice, P, Screen } from '../components/ui';
import { configured, errText, supabase } from '../lib/supabase';
import { C } from '../lib/theme';

// Kreator konta w 3 krokach: e-mail → kod z maila (bez haseł) → nick.
// Ten sam ekran loguje stałych graczy: kto ma już nick, po kodzie od razu wchodzi do gry.
// W Supabase szablon maila musi zawierać {{ .Token }}.
type Step = 'email' | 'code' | 'nick';

export default function Login() {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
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

  const run = async (fn: () => Promise<{ error: { message?: string } | null }>, next?: Step) => {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    setMsg(errText(error));
    if (!error && next) setStep(next);
  };

  const send = () => run(() => supabase.auth.signInWithOtp({ email: email.trim() }), 'code');
  const verify = () => run(async () => {
    const r = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    if (r.data.user && !r.data.user.user_metadata?.nick_ok) toNick(r.data.user.id);
    return r;
  });
  // nick_ok w metadanych konta = kreator skończony; _layout wtedy wpuszcza do gry.
  const saveNick = () => run(async () => {
    const r = await supabase.rpc('set_nick', { p_nick: nick.trim() });
    return r.error ? r : supabase.auth.updateUser({ data: { nick_ok: true } });
  });

  const nr = { email: 1, code: 2, nick: 3 }[step];

  return (
    <Screen>
      <Eyebrow>{`Krok ${nr}/3`}</Eyebrow>
      <H1>ScoreBattle</H1>
      {!configured && <Notice>Brak kluczy Supabase. Skopiuj .env.example do .env i uzupełnij (instrukcja w README).</Notice>}
      <Box>
        {step === 'email' && <>
          <P>Załóż konto albo zaloguj się</P>
          <P muted>Podaj e-mail, wyślemy Ci 6-cyfrowy kod. Bez haseł.</P>
          <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="e-mail" placeholderTextColor={C.muted}
            autoCapitalize="none" keyboardType="email-address" autoComplete="email" accessibilityLabel="E-mail" onSubmitEditing={send} />
          <Btn title="Wyślij kod" onPress={send} disabled={busy || !/^\S+@\S+\.\S+$/.test(email.trim())} />
        </>}

        {step === 'code' && <>
          <P>Sprawdź skrzynkę</P>
          <P muted>{`Kod wysłaliśmy na ${email.trim()}. Nie ma? Zajrzyj do spamu.`}</P>
          <TextInput style={[s.input, s.code]} value={code} onChangeText={t => setCode(t.replace(/\D/g, '').slice(0, 6))} placeholder="000000"
            placeholderTextColor={C.muted} keyboardType="number-pad" autoComplete="one-time-code" accessibilityLabel="Kod z maila" maxLength={6} />
          <Btn title="Dalej" onPress={verify} disabled={busy || code.length < 6} />
          <Btn ghost title="Zmień e-mail" onPress={() => { setStep('email'); setCode(''); setMsg(''); }} />
        </>}

        {step === 'nick' && <>
          <P>Jak mają Cię widzieć rywale?</P>
          <P muted>Nick zobaczą znajomi w lidze. Na start dostajesz 100 monet i 4 karty taktyczne.</P>
          <TextInput style={s.input} value={nick} onChangeText={setNick} placeholder="nick" placeholderTextColor={C.muted}
            autoCapitalize="none" autoComplete="username" maxLength={24} accessibilityLabel="Nick" onSubmitEditing={saveNick} />
          <Btn title="Gramy!" onPress={saveNick} disabled={busy || nick.trim().length < 2} />
        </>}

        {msg ? <P style={{ color: C.loss }}>{msg}</P> : null}
      </Box>
    </Screen>
  );
}

const s = StyleSheet.create({
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, color: C.fg, backgroundColor: C.surface2, fontSize: 16 },
  code: { fontSize: 28, letterSpacing: 8, textAlign: 'center', color: C.accent },
});
