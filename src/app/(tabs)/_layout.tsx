import { Animated, type ColorValue, Easing, View } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { Icon, type IconName } from '../../components/ui';
import { C, tint } from '../../lib/theme';
import { Tutorial } from '../../components/Tutorial';
import { still } from '../../components/fx';

// Przejście między zakładkami: krótki fade + przesuw o 24 px w stronę zgodną z kolejnością zakładek.
// progress: -1 zakładka na lewo od aktywnej, 0 aktywna, 1 na prawo. Stara znika w pierwszej części ruchu,
// nowa pojawia się w drugiej, więc ekrany prawie się nie nakładają (bez "podwójnego" nagłówka).
const slide = ({ current }: { current: { progress: Animated.Value } }) => ({
  sceneStyle: {
    opacity: current.progress.interpolate({ inputRange: [-1, -0.6, 0, 0.6, 1], outputRange: [0, 0, 1, 0, 0] }),
    transform: [{ translateX: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [-24, 0, 24] }) }],
  },
});
const slideSpec = { animation: 'timing' as const, config: { duration: 200, easing: Easing.out(Easing.cubic) } };

// Aktywna zakładka: pigułka wypełniona akcentem z poświatą; nieaktywne przygaszone, bez obwódki.
const tab = (title: string, icon: IconName) => ({
  title, tabBarIcon: ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <View style={{ width: 46, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? C.accent : 'transparent', boxShadow: focused ? `0 0 12px ${tint(0.45)}` : undefined }}>
      <Icon name={icon} size={17} color={focused ? C.accentInk : color} />
    </View>),
});

// Web: obwódka fokusu (klawiatura) w kolorze akcentu zamiast domyślnej jasnej ramki przeglądarki.
if (typeof document !== 'undefined') {
  const css = document.createElement('style');
  css.textContent = `a:focus-visible,[role="button"]:focus-visible,[role="tab"]:focus-visible{outline:2px solid ${tint(0.7)};outline-offset:-3px;border-radius:12px}`;
  document.head.appendChild(css);
}

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
    {/* backBehavior history: "Wróć" wraca tam, skąd przyszedłeś, a nie zawsze na Start. */}
    <Tabs backBehavior="history" screenOptions={() => ({
      headerShown: false,
      // Funkcja, a nie obiekt: "ogranicz ruch" (still) sprawdzane przy każdej zmianie zakładki.
      animation: still ? 'none' : 'shift', sceneStyleInterpolator: slide, transitionSpec: slideSpec,
      tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.line, height: 64, paddingTop: 6 },
      tabBarActiveTintColor: C.accent, tabBarInactiveTintColor: 'rgba(168,200,186,0.6)',
      // Na szerokim ekranie (web, tablet) zakładki domyślnie kładą podpis obok ikony; u nas zawsze pod ikoną.
      tabBarLabelPosition: 'below-icon',
      tabBarLabelStyle: { fontSize: 12, fontWeight: '800', marginTop: 2 },
      sceneStyle: { backgroundColor: C.bg },
    })}>
      <Tabs.Screen name="index" options={tab('Start', 'home-variant')} />
      <Tabs.Screen name="kupon" options={tab('Kupon', 'ticket-outline')} />
      <Tabs.Screen name="reka" options={tab('Skład', 'cards-outline')} />
      <Tabs.Screen name="sklep" options={tab('Sklep', 'storefront-outline')} />
      <Tabs.Screen name="liga" options={tab('Liga', 'trophy-outline')} />
      {/* Bez własnej zakładki, ale z paskiem zakładek na dole: z profilu, zasad i meczu jeden klik do kuponu czy składu. */}
      {/* Nie href: null, bo w SDK 58 ukryta trasa przekierowuje na pierwszą zakładkę. */}
      {['profil', 'zasady', 'mecz/[id]'].map((name) => <Tabs.Screen key={name} name={name} options={{ tabBarButton: () => null, tabBarItemStyle: { display: 'none' } }} />)}
    </Tabs>
    <Tutorial />
    </View>
  );
}
