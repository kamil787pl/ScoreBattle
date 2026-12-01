import { Tabs } from 'expo-router/js-tabs';
import { C } from '../../lib/theme';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.line },
      tabBarActiveTintColor: C.accent, tabBarInactiveTintColor: C.muted,
      tabBarIconStyle: { display: 'none' }, tabBarLabelStyle: { fontSize: 14, fontWeight: '700' },
      sceneStyle: { backgroundColor: C.bg },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Start' }} />
      <Tabs.Screen name="kupon" options={{ title: 'Kupon' }} />
      <Tabs.Screen name="reka" options={{ title: 'Ręka' }} />
      <Tabs.Screen name="sklep" options={{ title: 'Sklep' }} />
      <Tabs.Screen name="liga" options={{ title: 'Liga' }} />
    </Tabs>
  );
}
