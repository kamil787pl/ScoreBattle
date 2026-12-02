import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, usePathname, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts, BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold, BarlowCondensed_800ExtraBold_Italic } from '@expo-google-fonts/barlow-condensed';
import { iconFonts } from '../components/ui';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { C } from '../lib/theme';

// Link z zaproszeniem otwarty przed zalogowaniem: wracamy do niego po logowaniu.
let pending: string | null = null;

export default function Root() {
  const [fonts] = useFonts({ BarlowCondensed_600SemiBold, BarlowCondensed_700Bold, BarlowCondensed_800ExtraBold, BarlowCondensed_800ExtraBold_Italic, ...iconFonts });
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const segments = useSegments();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    const onLogin = segments[0] === 'login';
    const ready = Boolean(session?.user.user_metadata?.nick_ok); // kreator konta skończony (nick wybrany)
    if (!ready && !onLogin) { if (segments[0] === 'dolacz') pending = path; router.replace('/login'); }
    if (ready && onLogin) { router.replace((pending ?? '/') as '/'); pending = null; }
  }, [session, segments, router, path]);

  if (!fonts || session === undefined)
    return <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center' }}><ActivityIndicator color={C.accent} /></View>;

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
    </>
  );
}
