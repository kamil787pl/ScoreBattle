import { useCallback, useState } from 'react';
import { Platform, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { type DuelRow, loadDuels, mySide, resultOf } from '../../lib/history';
import * as Linking from 'expo-linking';
import { Box, Btn, Chip, Eyebrow, H1, Notice, P, Screen } from '../../components/ui';
import { errText, supabase } from '../../lib/supabase';
import { C } from '../../lib/theme';

interface League { id: string; name: string; invite_code: string; owner_id: string; started: boolean; cycle: number }
interface Row { user_id: string; nick: string; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; pts: number }
interface Member { user_id: string; sitting_out: boolean }
const SEASON = 2026;

// shortcut: w aplikacji mobilnej link scorebattle://… działa tylko z zainstalowaną aplikacją; uniwersalne linki przy publikacji w sklepach.
const inviteLink = (code: string) =>
  Platform.OS === 'web' ? `${window.location.href.split('/liga')[0]}/dolacz/${code}` : Linking.createURL(`/dolacz/${code}`);

export default function Liga() {
  const [league, setLeague] = useState<League | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [champs, setChamps] = useState<{ cycle: number; nick: string }[]>([]);
  const [me, setMe] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [admin, setAdmin] = useState(false);
  const [confirm, setConfirm] = useState(''); // akcja czekająca na drugie stuknięcie
  const [duels, setDuels] = useState<DuelRow[]>([]);

  const load = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    setMe(u.user?.id ?? '');
    const { data } = await supabase.from('leagues').select('*').maybeSingle();
    setLeague(data as League | null);
    if (data) {
      const [t, m, c] = await Promise.all([
        supabase.rpc('league_table', { p_league: data.id }),
        supabase.from('league_members').select('user_id,sitting_out').eq('league_id', data.id).is('left_at', null),
        supabase.rpc('league_champions', { p_league: data.id }),
      ]);
      setDuels((await loadDuels()).duels.filter((d) => d.league_id === data.id));
      setRows((t.data ?? []) as Row[]); setMembers((m.data ?? []) as Member[]); setChamps((c.data ?? []) as { cycle: number; nick: string }[]);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    const { error } = await p; setMsg(error ? errText(error) : ok); setConfirm(''); load();
  };
  /** Nieodwracalne akcje wymagają drugiego stuknięcia. */
  const twice = (key: string, action: () => void) => () => { if (confirm === key) action(); else { setConfirm(key); setMsg('Stuknij jeszcze raz, żeby potwierdzić.'); } };

  if (!league) return (
    <Screen>
      <H1>Liga</H1>
      <Box>
        <P style={{ fontWeight: '700' }}>Załóż ligę znajomych</P>
        <TextInput style={s.input} value={name} onChangeText={setName} placeholder="nazwa, np. Piątkowa Paka" placeholderTextColor={C.muted} accessibilityLabel="Nazwa ligi" />
        <Btn title="Załóż" disabled={name.trim().length < 2} onPress={() => run(supabase.rpc('create_league', { p_name: name, p_season: SEASON }), 'Liga założona. Zaproś znajomych.')} />
      </Box>
      <Box>
        <P style={{ fontWeight: '700' }}>Mam kod od znajomego</P>
        <TextInput style={s.input} value={code} onChangeText={setCode} placeholder="kod, np. A1B2C3" placeholderTextColor={C.muted} autoCapitalize="characters" accessibilityLabel="Kod ligi" />
        <Btn title="Dołącz" disabled={code.trim().length < 6} onPress={() => run(supabase.rpc('join_league', { p_code: code }), 'Jesteś w lidze.')} />
      </Box>
      {msg ? <Notice>{msg}</Notice> : null}
    </Screen>
  );

  const isAdmin = league.owner_id === me;
  const nick = (id: string) => rows.find((r) => r.user_id === id)?.nick ?? 'gracz';
  const others = members.filter((m) => m.user_id !== me);
  // Forma: 5 ostatnich rozliczonych meczów gracza. Pary: najbliższa nierozliczona kolejka.
  const form = (id: string) => duels.filter((d) => d.settled_at && (d.home_user === id || d.away_user === id)).slice(-5)
    .map((d) => { const x = mySide(d, id); return resultOf(x.me, x.opp); });
  const next = duels.filter((d) => !d.settled_at), nextRound = Math.min(...next.map((d) => d.round_id));
  const pairs = next.filter((d) => d.round_id === nextRound);
  const myLast = duels.filter((d) => d.settled_at && (d.home_user === me || d.away_user === me)).at(-1);
  const invite = async () => {
    const link = inviteLink(league.invite_code);
    try { await Share.share({ message: `Gramy w ScoreBattle. Dołącz do ligi „${league.name}”: ${link}` }); }
    catch { setMsg(`Wyślij znajomym ten link: ${link}`); } // przeglądarka bez udostępniania
  };

  return (
    <Screen>
      <Eyebrow>{league.started ? `Cykl ${league.cycle} · każdy z każdym raz` : 'Przed startem'} · {members.length}/10 graczy</Eyebrow>
      <H1>{league.name}</H1>
      {members.length < 10 && <Btn title="Zaproś znajomych" onPress={invite} />}
      <P muted>Kod ligi: {league.invite_code}{league.started ? '. Nowi gracze wchodzą od następnego cyklu.' : ''}</P>

      {members.find((m) => m.user_id === me)?.sitting_out && (
        <Box>
          <P>Pominąłeś 2 kolejki z rzędu, więc nie wejdziesz do następnego cyklu.</P>
          <Btn title="Gram dalej" onPress={() => run(supabase.rpc('keep_playing', { p_league: league.id }), 'Wchodzisz do następnego cyklu.')} />
        </Box>
      )}

      <Box>
        <View style={s.row}>{['Gracz', 'M', 'Z', 'R', 'P', 'Bramki', 'Pkt', 'Forma'].map((h, i) => <Text key={h} style={[s.th, i === 0 && s.name, i === 7 && s.form]}>{h}</Text>)}</View>
        {rows.map((r) => (
          <View key={r.user_id} style={[s.row, r.user_id === me && { backgroundColor: 'rgba(255,176,0,0.12)' }]}>
            {[r.nick + (r.user_id === league.owner_id ? ' (admin)' : ''), r.played, r.won, r.drawn, r.lost, `${r.gf}:${r.ga}`, r.pts]
              .map((v, i) => <Text key={i} style={[s.td, i === 0 && s.name]}>{v}</Text>)}
            <View style={[s.form, { flexDirection: 'row', gap: 2, justifyContent: 'center', alignItems: 'center' }]}>
              {form(r.user_id).map((x, i) => <View key={i} style={[s.dot, { backgroundColor: { w: C.win, d: C.draw, l: C.loss }[x] }]} />)}
            </View>
          </View>
        ))}
      </Box>
      {pairs.length > 0 && <Box>
        <Eyebrow>Pary kolejki</Eyebrow>
        {pairs.map((d) => (
          <View key={d.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <P style={{ fontWeight: '700', color: d.home_user === me ? C.accent : C.fg }}>{nick(d.home_user)}</P>
            <P muted>vs</P>
            <P style={{ fontWeight: '700', color: d.away_user === me ? C.accent : C.fg }}>{nick(d.away_user)}</P>
          </View>))}
      </Box>}
      {myLast && <Btn ghost title={`Twój ostatni mecz: Ty ${mySide(myLast, me).me}:${mySide(myLast, me).opp} ${nick(mySide(myLast, me).oppId)}`}
        onPress={() => router.push(`/mecz/${myLast.id}`)} />}
      {champs.length > 0 && <Box><Eyebrow>Trofea</Eyebrow>{champs.map((c) => <P key={c.cycle}>Cykl {c.cycle}: {c.nick}</P>)}</Box>}

      {!league.started && isAdmin && (
        <Btn title={`Startuj ligę (${members.length} graczy)`} disabled={members.length < 2}
          onPress={() => run(supabase.rpc('start_season', { p_league: league.id }), 'Start! Terminarz od najbliższej kolejki.')} />
      )}
      {!league.started && !isAdmin && <P muted>Czekamy, aż admin wystartuje ligę.</P>}

      {isAdmin && <Btn ghost title={admin ? 'Zamknij ustawienia' : 'Zarządzaj ligą'} onPress={() => { setAdmin(!admin); setConfirm(''); }} />}
      {isAdmin && admin && (
        <Box>
          <P style={{ fontWeight: '700' }}>Nazwa</P>
          <TextInput style={s.input} value={name || league.name} onChangeText={setName} accessibilityLabel="Nowa nazwa ligi" />
          <Btn ghost title="Zmień nazwę" disabled={!name.trim() || name.trim() === league.name}
            onPress={() => run(supabase.rpc('rename_league', { p_league: league.id, p_name: name }), 'Nazwa zmieniona.')} />
          <Btn ghost title="Nowy kod zaproszenia" onPress={twice('code', () => run(supabase.rpc('reset_code', { p_league: league.id }), 'Stary link i kod już nie działają.'))} />
          {others.length > 0 && <P style={{ fontWeight: '700' }}>Gracze</P>}
          {others.map((m) => (
            <View key={m.user_id} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <P>{nick(m.user_id)}</P>
              <Chip label="Przekaż admina" on={confirm === `admin:${m.user_id}`}
                onPress={twice(`admin:${m.user_id}`, () => run(supabase.rpc('transfer_admin', { p_league: league.id, p_user: m.user_id }), `${nick(m.user_id)} jest teraz adminem.`))} />
              <Chip label="Wyrzuć" on={confirm === `kick:${m.user_id}`}
                onPress={twice(`kick:${m.user_id}`, () => run(supabase.rpc('kick_member', { p_league: league.id, p_user: m.user_id }), `${nick(m.user_id)} wyrzucony. Jego mecze w tym cyklu zostają.`))} />
            </View>
          ))}
          <Btn ghost title={confirm === 'delete' ? 'Na pewno usunąć ligę?' : 'Usuń ligę'}
            onPress={twice('delete', () => run(supabase.rpc('delete_league', { p_league: league.id }), 'Liga usunięta.'))} />
        </Box>
      )}
      <Btn ghost title={confirm === 'leave' ? 'Na pewno wyjść?' : 'Wyjdź z ligi'}
        onPress={twice('leave', () => run(supabase.rpc('leave_league', { p_league: league.id }), 'Wyszedłeś z ligi. Twoje mecze w tym cyklu kończą się wynikiem 0.'))} />
      {msg ? <Notice>{msg}</Notice> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 10, padding: 12, color: C.fg, backgroundColor: C.surface2, fontSize: 16 },
  row: { flexDirection: 'row', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line },
  th: { flex: 1, color: C.muted, fontSize: 11, textAlign: 'center', fontWeight: '600' },
  td: { flex: 1, color: C.fg, fontSize: 13, textAlign: 'center' },
  name: { flex: 3, textAlign: 'left' },
  form: { flex: 2 },
  dot: { width: 7, height: 7, borderRadius: 2 },
});
