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
    <Tabs screenOptions={{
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
    </Tabs>
    <Tutorial />
    </View>
  );
}
