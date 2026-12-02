import { type ColorValue, View } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { Icon, type IconName } from '../../components/ui';
import { C } from '../../lib/theme';
import { Tutorial } from '../../components/Tutorial';

const tab = (title: string, icon: IconName) => ({
  title, tabBarIcon: ({ color, focused }: { color: ColorValue; focused: boolean }) => <Icon name={icon} size={24} color={color} style={focused ? { textShadowColor: 'rgba(255,176,0,0.7)', textShadowRadius: 8 } : undefined} />,
});

export default function TabsLayout() {
  return (
    <View style={{ flex: 1 }}>
    {/* backBehavior history: "Wróć" wraca tam, skąd przyszedłeś, a nie zawsze na Start. */}
    <Tabs backBehavior="history" screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.line, height: 62, paddingTop: 6 },
      tabBarActiveTintColor: C.accent, tabBarInactiveTintColor: C.muted,
      tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
      sceneStyle: { backgroundColor: C.bg },
    }}>
      <Tabs.Screen name="index" options={tab('Start', 'home-variant')} />
      <Tabs.Screen name="kupon" options={tab('Kupon', 'ticket-outline')} />
      <Tabs.Screen name="reka" options={tab('Ręka', 'cards-outline')} />
      <Tabs.Screen name="sklep" options={tab('Sklep', 'storefront-outline')} />
      <Tabs.Screen name="liga" options={tab('Liga', 'trophy-outline')} />
      {/* Bez własnej zakładki, ale z paskiem zakładek na dole: z profilu, zasad i meczu jeden klik do kuponu czy ręki. */}
      {/* Nie href: null, bo w SDK 58 ukryta trasa przekierowuje na pierwszą zakładkę. */}
      {['profil', 'zasady', 'mecz/[id]'].map((name) => <Tabs.Screen key={name} name={name} options={{ tabBarButton: () => null, tabBarItemStyle: { display: 'none' } }} />)}
    </Tabs>
    <Tutorial />
    </View>
  );
}
