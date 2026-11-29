import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { colors } from '../../theme';

export default function TabLayout() {
  return <Tabs screenOptions={{
    headerShown: false, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.line },
    tabBarLabelStyle: { fontSize: 13, fontWeight: '600' }, tabBarItemStyle: { paddingVertical: 4 },
  }}>
    <Tabs.Screen name="index" options={{ title: '홈', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 24 }}>⌂</Text> }} />
    <Tabs.Screen name="record" options={{ title: '기록', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 23 }}>▤</Text> }} />
    <Tabs.Screen name="report" options={{ title: '리포트', tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 23 }}>▥</Text> }} />
  </Tabs>;
}
