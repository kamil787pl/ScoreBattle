import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { Box, Btn, Eyebrow, H1, Notice, P, Screen } from '../components/ui';
import { configured, errText, supabase } from '../lib/supabase';
import { C } from '../lib/theme';

// Logowanie kodem z maila (bez haseł). W Supabase szablon maila musi zawierać {{ .Token }}.
export default function Login() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState('');

  const send = async () => {
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim() });
    if (error) setMsg(errText(error)); else { setSent(true); setMsg(''); }
  };
  const verify = async () => {
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    if (error) setMsg(errText(error));
  };

  return (
    <Screen>
      <Eyebrow>Liga menadżerów</Eyebrow>
      <H1>ScoreBattle</H1>
      {!configured && <Notice>Brak kluczy Supabase. Skopiuj .env.example do .env i uzupełnij (instrukcja w README).</Notice>}
      <Box>
        <P muted>Podaj e-mail, wyślemy Ci 6-cyfrowy kod.</P>
        <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="e-mail" placeholderTextColor={C.muted}
          autoCapitalize="none" keyboardType="email-address" autoComplete="email" accessibilityLabel="E-mail" />
        {sent && <TextInput style={s.input} value={code} onChangeText={setCode} placeholder="kod z maila" placeholderTextColor={C.muted}
          keyboardType="number-pad" autoComplete="one-time-code" accessibilityLabel="Kod z maila" />}
        <Btn title={sent ? 'Zaloguj' : 'Wyślij kod'} onPress={sent ? verify : send} disabled={!email.includes('@') || (sent && code.length < 6)} />
        {msg ? <P style={{ color: C.loss }}>{msg}</P> : null}
      </Box>
    </Screen>
  );
}

const s = StyleSheet.create({
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, color: C.fg, backgroundColor: C.surface2, fontSize: 16 },
});
