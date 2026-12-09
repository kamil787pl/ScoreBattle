import { useCallback, useState } from 'react';
import { Platform, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { type DuelRow, loadDuels, mySide, resultOf } from '../../lib/history';
import * as Linking from 'expo-linking';
import { Box, Btn, Chip, Eyebrow, H1, Icon, Notice, P, Screen, Title } from '../../components/ui';
import { Rise } from '../../components/fx';
import { Skeleton } from '../../components/states';
import { errText, supabase } from '../../lib/supabase';
import { C, F, R, tint } from '../../lib/theme';

interface League { id: string; name: string; invite_code: string; owner_id: string; started: boolean; cycle: number }
interface Row { user_id: string; nick: string; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; pts: number }
interface Member { user_id: string; sitting_out: boolean }
const SEASON = 2026;

// shortcut: w aplikacji mobilnej link scorebattle://… działa tylko z zainstalowaną aplikacją; uniwersalne linki przy publikacji w sklepach.
const inviteLink = (code: string) =>
  Platform.OS === 'web' ? `${window.location.href.split('/liga')[0]}/dolacz/${code}` : Linking.createURL(`/dolacz/${code}`);

export default function Liga() {
  const [league, setLeague] = useState<League | null>(null);
  const [loaded, setLoaded] = useState(false);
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
    // Liga dopiero razem z tabelą i graczami, żeby nie mignęło "0/10 graczy" i pusta tabela.
    if (data) {
      const [t, m, c] = await Promise.all([
        supabase.rpc('league_table', { p_league: data.id }),
        supabase.from('league_members').select('user_id,sitting_out').eq('league_id', data.id).is('left_at', null),
        supabase.rpc('league_champions', { p_league: data.id }),
      ]);
      setDuels((await loadDuels()).duels.filter((d) => d.league_id === data.id));
      setRows((t.data ?? []) as Row[]); setMembers((m.data ?? []) as Member[]); setChamps((c.data ?? []) as { cycle: number; nick: string }[]);
    }
    setLeague(data as League | null); setLoaded(true);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (p: PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    const { error } = await p; setMsg(error ? errText(error) : ok); setConfirm(''); load();
  };
  /** Nieodwracalne akcje wymagają drugiego stuknięcia. */
  const twice = (key: string, action: () => void) => () => { if (confirm === key) action(); else { setConfirm(key); setMsg('Stuknij jeszcze raz, żeby potwierdzić.'); } };

  if (!loaded) return <Screen><Skeleton kind="table" /></Screen>;
  if (!league) return (
    <Screen>
      <H1>Liga</H1>
      <Box>
        <Title icon="trophy-outline">Załóż ligę znajomych</Title>
        <TextInput style={s.input} value={name} onChangeText={setName} placeholder="nazwa, np. Piątkowa Paka" placeholderTextColor={C.muted} accessibilityLabel="Nazwa ligi" />
        <Btn icon="plus" title="Załóż" disabled={name.trim().length < 2} onPress={() => run(supabase.rpc('create_league', { p_name: name, p_season: SEASON }), 'Liga założona. Zaproś znajomych.')} />
      </Box>
      <Box>
        <Title icon="key-variant">Mam kod od znajomego</Title>
        <TextInput style={s.input} value={code} onChangeText={setCode} placeholder="kod, np. A1B2C3" placeholderTextColor={C.muted} autoCapitalize="characters" accessibilityLabel="Kod ligi" />
        <Btn icon="login" title="Dołącz" disabled={code.trim().length < 6} onPress={() => run(supabase.rpc('join_league', { p_code: code }), 'Jesteś w lidze.')} />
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
  // Ruch w tabeli sezonu: miejsce teraz i przed ostatnią rozliczoną kolejką (ex aequo = to samo miejsce, jak w league_table: pkt, bilans, gole).
  const cyc = duels.filter((d) => d.settled_at), lastRound = Math.max(...cyc.map((d) => d.round_id));
  const rank = (ds: DuelRow[]) => {
    const t = new Map(rows.map((r) => [r.user_id, [0, 0, 0]]));
    ds.forEach((d) => [d.home_user, d.away_user].forEach((u) => { const x = mySide(d, u), v = t.get(u); if (v) { v[0] += { w: 3, d: 1, l: 0 }[resultOf(x.me, x.opp)]; v[1] += x.me - x.opp; v[2] += x.me; } }));
    const better = (a: number[], b: number[]) => a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2])));
    return (u: string) => 1 + [...t.values()].filter((v) => better(v, t.get(u)!)).length;
  };
  const now = rank(cyc), before = rank(cyc.filter((d) => d.round_id !== lastRound));
  const move = (u: string) => (cyc.some((d) => d.round_id !== lastRound) ? before(u) - now(u) : 0);
  // Seria: wygrane z rzędu (cała historia ligi).
  const streak = (id: string) => { const f = duels.filter((d) => d.settled_at && (d.home_user === id || d.away_user === id)).map((d) => { const x = mySide(d, id); return resultOf(x.me, x.opp); }); let n = 0; while (f.at(-1 - n) === 'w') n++; return n; };
  const myLast = duels.filter((d) => d.settled_at && (d.home_user === me || d.away_user === me)).at(-1);
  const invite = async () => {
    const link = inviteLink(league.invite_code);
    try { await Share.share({ message: `Gramy w ScoreBattle. Dołącz do ligi „${league.name}”: ${link}` }); }
    catch { setMsg(`Wyślij znajomym ten link: ${link}`); } // przeglądarka bez udostępniania
  };

  return (
    <Screen>
      <Eyebrow icon="account-group-outline">{league.started ? `Cykl ${league.cycle} · każdy z każdym raz` : 'Przed startem'} · {members.length}/10 graczy</Eyebrow>
      <H1>{league.name}</H1>
      {members.length < 10 && <View style={s.invite}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={s.codeK}>Kod ligi</Text>
            <Text style={s.code} selectable accessibilityLabel={`Kod ligi ${league.invite_code.split('').join(' ')}`}>{league.invite_code}</Text>
          </View>
          <Text style={s.seats}>{10 - members.length} {10 - members.length === 1 ? 'wolne miejsce' : 10 - members.length < 5 ? 'wolne miejsca' : 'wolnych miejsc'}</Text>
        </View>
        <Btn icon="account-plus-outline" title="Zaproś znajomych" onPress={invite} />
        <Text style={s.small}>Znajomy wpisuje kod w zakładce Liga albo otwiera link z zaproszenia.{league.started ? ' Nowi gracze wchodzą od następnego cyklu.' : ''}</Text>
      </View>}
      {members.length >= 10 && <P muted>Kod ligi: {league.invite_code}. Liga jest pełna (10/10).</P>}

      {members.find((m) => m.user_id === me)?.sitting_out && (
        <Box>
          <P>Pominąłeś 2 kolejki z rzędu, więc nie wejdziesz do następnego cyklu.</P>
          <Btn icon="play" title="Gram dalej" onPress={() => run(supabase.rpc('keep_playing', { p_league: league.id }), 'Wchodzisz do następnego cyklu.')} />
        </Box>
      )}

      <Box>
        <Eyebrow icon="table-large">Tabela sezonu · wszystkie kolejki</Eyebrow>
        {rows.length === 0 ? (
          <View style={s.empty}>
            <Icon name="table-large" size={28} color={C.accent} />
            <Text style={s.emptyT}>Tabela czeka na pierwszą kolejkę</Text>
            <Text style={[s.small, { textAlign: 'center' }]}>Zapełni się po pierwszej rozliczonej kolejce: za wygraną 3 pkt, za remis 1. Im więcej znajomych, tym ciekawszy sezon, więc zaproś ich kodem {league.invite_code}.</Text>
          </View>
        ) : <View style={s.row}>{['Gracz', 'M', 'Z', 'R', 'P', 'Bramki', 'Pkt', 'Forma'].map((h, i) => <Text key={h} style={[s.th, i === 0 && s.name, i === 7 && s.form]}>{h}</Text>)}</View>}
        {rows.length > 0 && rows.every((r) => r.played === 0) && <Text style={s.small}>Punkty pojawią się po pierwszej rozliczonej kolejce.</Text>}
        {rows.map((r, n) => { const mv = move(r.user_id), sr = streak(r.user_id); return (
          <Rise key={r.user_id} from={r.user_id === me && mv > 0 ? 30 : 0} delay={r.user_id === me ? 300 : 0} style={[s.row, r.user_id === me && { backgroundColor: tint(0.12) }]}>
            <View style={[s.name, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
              <Text style={s.pos}>{n + 1}</Text>
              <Icon name={mv > 0 ? 'menu-up' : mv < 0 ? 'menu-down' : 'minus'} size={mv ? 16 : 10} color={mv > 0 ? C.win : mv < 0 ? C.loss : C.line} />
              <Text style={[s.td, { flexGrow: 0, flexShrink: 1, flexBasis: 'auto', textAlign: 'left', minWidth: 44 }]} numberOfLines={1}>{r.nick}</Text>
              {r.user_id === league.owner_id && <Icon name="crown" size={13} color={C.accent} />}
            </View>
            {[r.played, r.won, r.drawn, r.lost, `${r.gf}:${r.ga}`].map((v, i) => <Text key={i} style={s.td}>{v}</Text>)}
            <Text style={[s.td, s.pts]}>{r.pts}</Text>
            <View style={[s.form, { flexDirection: 'row', gap: 2, justifyContent: 'center', alignItems: 'center' }]}>
              {sr >= 2 && <Text style={s.streak} accessibilityLabel={`${sr} wygrane z rzędu`}>{sr}W</Text>}
              {form(r.user_id).map((x, i) => <View key={i} style={[s.dot, { backgroundColor: { w: C.win, d: C.draw, l: C.loss }[x] }]} />)}
            </View>
          </Rise>); })}
      </Box>
      {pairs.length > 0 && <Box>
        <Eyebrow icon="sword-cross">Pary kolejki</Eyebrow>
        {pairs.map((d) => (
          <View key={d.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <P style={{ fontWeight: '700', color: d.home_user === me ? C.accent : C.fg }}>{nick(d.home_user)}</P>
            <P muted>vs</P>
            <P style={{ fontWeight: '700', color: d.away_user === me ? C.accent : C.fg }}>{nick(d.away_user)}</P>
          </View>))}
      </Box>}
      {myLast && <Btn ghost icon="scoreboard-outline" title={`Twój ostatni mecz: Ty ${mySide(myLast, me).me}:${mySide(myLast, me).opp} ${nick(mySide(myLast, me).oppId)}`}
        onPress={() => router.push(`/mecz/${myLast.id}`)} />}
      {champs.length > 0 && <Box><Eyebrow icon="trophy">Trofea</Eyebrow>{champs.map((c) => <Title key={c.cycle} icon="trophy">Cykl {c.cycle}: {c.nick}</Title>)}</Box>}

      {!league.started && isAdmin && (
        <Btn icon="whistle" title={`Startuj ligę (${members.length} graczy)`} disabled={members.length < 2}
          onPress={() => run(supabase.rpc('start_season', { p_league: league.id }), 'Start! Terminarz od najbliższej kolejki.')} />
      )}
      {!league.started && !isAdmin && <P muted>Czekamy, aż admin wystartuje ligę.</P>}

      {isAdmin && <Btn ghost icon="cog-outline" title={admin ? 'Zamknij ustawienia' : 'Zarządzaj ligą'} onPress={() => { setAdmin(!admin); setConfirm(''); }} />}
      {isAdmin && admin && (
        <Box>
          <P style={{ fontWeight: '700' }}>Nazwa</P>
          <TextInput style={s.input} value={name || league.name} onChangeText={setName} accessibilityLabel="Nowa nazwa ligi" />
          <Btn ghost icon="pencil-outline" title="Zmień nazwę" disabled={!name.trim() || name.trim() === league.name}
            onPress={() => run(supabase.rpc('rename_league', { p_league: league.id, p_name: name }), 'Nazwa zmieniona.')} />
          <Btn ghost icon="refresh" title="Nowy kod zaproszenia" onPress={twice('code', () => run(supabase.rpc('reset_code', { p_league: league.id }), 'Stary link i kod już nie działają.'))} />
          {others.length > 0 && <P style={{ fontWeight: '700' }}>Gracze</P>}
          {others.map((m) => (
            <View key={m.user_id} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <P>{nick(m.user_id)}</P>
              <Chip icon="crown-outline" label="Przekaż admina" on={confirm === `admin:${m.user_id}`}
                onPress={twice(`admin:${m.user_id}`, () => run(supabase.rpc('transfer_admin', { p_league: league.id, p_user: m.user_id }), `${nick(m.user_id)} jest teraz adminem.`))} />
              <Chip icon="account-remove-outline" label="Wyrzuć" on={confirm === `kick:${m.user_id}`}
                onPress={twice(`kick:${m.user_id}`, () => run(supabase.rpc('kick_member', { p_league: league.id, p_user: m.user_id }), `${nick(m.user_id)} wyrzucony. Jego mecze w tym cyklu zostają.`))} />
            </View>
          ))}
          <Btn ghost icon="delete-outline" title={confirm === 'delete' ? 'Na pewno usunąć ligę?' : 'Usuń ligę'}
            onPress={twice('delete', () => run(supabase.rpc('delete_league', { p_league: league.id }), 'Liga usunięta.'))} />
        </Box>
      )}
      <Btn ghost icon="logout" title={confirm === 'leave' ? 'Na pewno wyjść?' : 'Wyjdź z ligi'}
        onPress={twice('leave', () => run(supabase.rpc('leave_league', { p_league: league.id }), 'Wyszedłeś z ligi. Twoje mecze w tym cyklu kończą się wynikiem 0.'))} />
      {msg ? <Notice>{msg}</Notice> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  input: { borderWidth: 1, borderColor: C.line, borderRadius: R.ctl, padding: 12, minHeight: 48, color: C.fg, backgroundColor: C.surface2, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 36, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.line },
  th: { flex: 1, color: C.muted, fontSize: 12, textAlign: 'center', fontWeight: '700' },
  td: { flex: 1, color: C.fg, fontSize: 14, textAlign: 'center' },
  small: { color: C.muted, fontSize: 13, lineHeight: 18 },
  invite: { gap: 10, backgroundColor: C.surface, borderWidth: 1, borderColor: tint(0.45), borderRadius: R.card, padding: 14 },
  codeK: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  code: { color: C.accent, fontFamily: F.num, fontSize: 36, lineHeight: 40, letterSpacing: 4 },
  seats: { color: C.fg, fontSize: 13, fontWeight: '700', textAlign: 'right', maxWidth: 110 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 6 },
  emptyT: { color: C.fg, fontFamily: F.display, fontSize: 20, lineHeight: 23, textTransform: 'uppercase', textAlign: 'center' },
  name: { flex: 3, textAlign: 'left' },
  form: { flex: 2 },
  pos: { color: C.muted, fontFamily: F.display, fontSize: 16, width: 14 },
  pts: { color: C.accent, fontFamily: F.display, fontSize: 18, lineHeight: 19 },
  dot: { width: 7, height: 7, borderRadius: 2 },
  streak: { color: C.accentInk, fontSize: 9.5, fontWeight: '800', backgroundColor: C.accent, borderRadius: 999, paddingHorizontal: 4, overflow: 'hidden', flexShrink: 0 },
});
