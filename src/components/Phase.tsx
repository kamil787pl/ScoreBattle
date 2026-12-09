import { StyleSheet, Text, View } from 'react-native';
import { H1, Icon, type IconName, P } from './ui';
import { fmt } from '../lib/useDuel';
import { C, F, glow } from '../lib/theme';

/** Ile zostało do terminu: "1 d 14 h", "3 h 05 min", "12 min". */
export function left(iso: string, now: number) {
  const min = Math.max(0, Math.floor((Date.parse(iso) - now) / 6e4)), h = Math.floor(min / 60), d = Math.floor(h / 24);
  return d ? `${d} d ${h % 24} h` : h ? `${h} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`;
}

/** Nagłówek fazy: kroki kolejki, odliczanie w cyfrach tablicy i jedno zdanie, co robić. step = liczba kroków → wszystkie zaliczone. */
export function Phase({ steps, step, round, deadline, now, title, hint }: { steps: [string, IconName][]; step: number; round: number; deadline?: string; now: number; title: string; hint: string }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={s.steps}>
        {steps.map(([t, icon], i) => {
          const on = i === step, past = i < step;
          return <View key={t} style={[s.step, on && s.stepOn]}>
            <Icon name={past ? 'check' : icon} size={14} color={on ? C.accentInk : past ? C.win : C.muted} />
            <Text style={[s.stepT, on && { color: C.accentInk }, past && { color: C.fg }]}>{i + 1}. {t}</Text>
          </View>;
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flex: 1 }}><Text style={s.eyebrow}>Kolejka {round}</Text><H1>{title}</H1></View>
        {deadline && <View style={{ alignItems: 'flex-end' }}>
          <Text style={s.eyebrow}>zostało</Text>
          <Text style={[s.led, glow]} accessibilityLabel={`Zostało ${left(deadline, now)}`}>{left(deadline, now)}</Text>
          <Text style={s.small}>do {fmt(deadline)}</Text>
        </View>}
      </View>
      <P muted>{hint}</P>
    </View>
  );
}

const s = StyleSheet.create({
  eyebrow: { color: C.muted, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', fontWeight: '700' },
  small: { color: C.muted, fontSize: 13 },
  led: { color: C.accent, fontFamily: F.display, fontSize: 30, lineHeight: 30 },
  steps: { flexDirection: 'row', gap: 6 },
  step: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingVertical: 5, minHeight: 32 },
  stepOn: { backgroundColor: C.accent, borderColor: C.accent },
  stepT: { color: C.muted, fontSize: 13, fontWeight: '700' },
});
