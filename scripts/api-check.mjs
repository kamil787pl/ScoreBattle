// Sprawdza klucze źródeł danych: football-data.org (mecze, wyniki, składy) i The Odds API (kursy).
// Uruchom: npm run api:check   (czyta klucze z pliku .env; zużywa 4 zapytania football-data i 1 kredyt The Odds API)
// Kluczy nigdy nie wypisujemy.
import { readFileSync } from 'node:fs';

let envText = '';
try {
  const raw = readFileSync('.env'); // Notatnik potrafi zapisać BOM albo UTF-16
  envText = (raw[0] === 0xff && raw[1] === 0xfe ? raw.toString('utf16le') : raw.toString('utf8')).replace(/^﻿/, '');
} catch { console.error('Nie ma pliku .env w tym folderze. Skopiuj .env.example jako .env.'); process.exit(1); }

function readKey(name) {
  if (process.env[name]) return process.env[name];
  for (const line of envText.split(/\r?\n/)) {
    const m = line.match(new RegExp(`^\\s*(#)?\\s*(?:export\\s+)?${name}\\s*=\\s*(.*)$`));
    if (!m) continue;
    const val = m[2].trim().replace(/^["']|["']$/g, '').trim();
    if (m[1] && val) { console.log(`✗ ${name}: klucz jest w linii z # (komentarz). Usuń # na początku tej linii.`); return null; }
    if (!val) { console.log(`✗ ${name}: linia jest pusta. Wklej klucz zaraz po znaku =.`); return null; }
    if (!/^[A-Za-z0-9]{16,64}$/.test(val)) { console.log(`✗ ${name}: klucz wygląda podejrzanie (${val.length} znaków). Sprawdź spacje i znaki.`); return null; }
    return val;
  }
  console.log(`✗ ${name}: brak tej linii w .env. Skopiuj ją z .env.example.`);
  return null;
}

async function get(url, headers = {}) {
  try {
    const r = await fetch(url, { headers });
    return { status: r.status, headers: r.headers, body: await r.json().catch(() => null) };
  } catch (e) { return { status: 0, body: { message: e.cause?.code ?? e.message }, headers: new Headers() }; }
}

// ===== football-data.org =====
const fd = readKey('FOOTBALL_DATA_KEY');
if (fd) {
  const H = { 'X-Auth-Token': fd };
  const comp = await get('https://api.football-data.org/v4/competitions/PL', H);
  if (comp.status !== 200) console.log(`✗ football-data.org: ${comp.status} ${comp.body?.message ?? ''}`);
  else {
    const cs = comp.body.currentSeason;
    console.log(`✓ football-data.org działa. Sezon ${cs.startDate} – ${cs.endDate}, bieżąca kolejka ${cs.currentMatchday}. Zostało zapytań w tej minucie: ${comp.headers.get('x-requests-available-minute') ?? '?'}`);
    const next = await get(`https://api.football-data.org/v4/competitions/PL/matches?matchday=${cs.currentMatchday}`, H);
    for (const m of next.body?.matches ?? []) console.log(`   ${m.utcDate}  ${m.homeTeam.shortName} – ${m.awayTeam.shortName}  ${m.status}  ${m.score.fullTime.home ?? '-'}:${m.score.fullTime.away ?? '-'}`);
    // Czy darmowy plan daje gole z minutą i kartki w szczegółach meczu?
    const done = await get(`https://api.football-data.org/v4/competitions/PL/matches?status=FINISHED&matchday=${Math.max(1, cs.currentMatchday - 1)}`, H);
    const id = done.body?.matches?.[0]?.id;
    if (id) {
      const d = await get(`https://api.football-data.org/v4/matches/${id}`, H);
      const g = d.body?.goals, b = d.body?.bookings;
      console.log(`   Szczegóły meczu: gole ${Array.isArray(g) ? `TAK (${g.length}, np. minuta ${g[0]?.minute ?? '-'}, asysta ${g[0]?.assist ? 'tak' : 'brak'})` : 'BRAK'}, kartki ${Array.isArray(b) ? `TAK (${b.length})` : 'BRAK'}`);
    }
    const team = next.body?.matches?.[0]?.homeTeam?.id;
    if (team) {
      const t = await get(`https://api.football-data.org/v4/teams/${team}`, H);
      const sq = t.body?.squad ?? [];
      const pos = {}; for (const p of sq) pos[p.position ?? 'brak'] = (pos[p.position ?? 'brak'] ?? 0) + 1;
      console.log(`   Skład ${t.body?.shortName ?? team}: ${sq.length} piłkarzy, pozycje: ${JSON.stringify(pos)}`);
    }
    // Zapas, gdy brak goli w meczu: lista strzelców sezonu (gole i asysty), liczona różnicą między kolejkami
    const sc = await get('https://api.football-data.org/v4/competitions/PL/scorers?limit=100', H);
    const s = sc.body?.scorers ?? [];
    console.log(`   Strzelcy: ${s.length} na liście, asysty ${s.some((x) => x.assists != null) ? 'TAK' : 'BRAK'}, np. ${s.slice(0, 3).map((x) => `${x.player.name} ${x.goals}g/${x.assists ?? '-'}a`).join(', ')}`);
  }
}

// ===== The Odds API =====
const odds = readKey('ODDS_API_KEY');
if (odds) {
  const r = await get(`https://api.the-odds-api.com/v4/sports/soccer_epl/odds?regions=uk&markets=h2h&oddsFormat=decimal&apiKey=${odds}`);
  if (r.status !== 200) console.log(`✗ The Odds API: ${r.status} ${r.body?.message ?? ''}`);
  else {
    console.log(`✓ The Odds API działa. Mecze z kursami: ${r.body.length}. Kredyty: zużyte ${r.headers.get('x-requests-used')}, zostało ${r.headers.get('x-requests-remaining')}`);
    for (const e of r.body.slice(0, 3)) {
      const o = e.bookmakers?.[0]?.markets?.[0]?.outcomes ?? [];
      console.log(`   ${e.commence_time}  ${e.home_team} – ${e.away_team}  ${o.map((x) => `${x.name} ${x.price}`).join(' · ')}`);
    }
  }
}
