import React from 'react';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { ColorValue } from 'react-native';
import { Colors } from '@/components/theme';
import { LiveSessionProvider } from '@/features/live/LiveSessionContext';
import { BleProvider } from '@/sensors/ble/BleContext';
import {
  SettingsProvider,
  shouldBlockLeavingSettings,
  useSettings,
} from '@/features/settings/SettingsContext';
import { showFixMaxHrAlert } from '@/features/settings/fixMaxHrAlert';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

function makeTabIcon(name: IoniconsName, focusedName: IoniconsName) {
  const TabIcon = ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Ionicons
      name={focused ? focusedName : name}
      size={22}
      color={color as string}
    />
  );
  TabIcon.displayName = `TabIcon_${name}`;
  return TabIcon;
}

export default function TabLayout() {
  return (
    <SettingsProvider>
    <BleProvider>
    <LiveSessionProvider>
      <GuardedTabs />
    </LiveSessionProvider>
    </BleProvider>
    </SettingsProvider>
  );
}

function GuardedTabs() {
  const { maxHr, maxHrInputInvalid } = useSettings();
  return (
    <Tabs
      screenListeners={({ route }) => ({
        tabPress: e => {
          if (shouldBlockLeavingSettings(maxHrInputInvalid, route.name)) {
            e.preventDefault();
            showFixMaxHrAlert(maxHr);
          }
        },
      })}
      screenOptions={{
        headerStyle: { backgroundColor: Colors.background },
        headerTintColor: Colors.textPrimary,
        tabBarStyle: { backgroundColor: Colors.card, borderTopColor: Colors.border },
        tabBarActiveTintColor: Colors.accent,
        tabBarInactiveTintColor: Colors.textSecondary,
        headerShown: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Live', tabBarIcon: makeTabIcon('radio-outline', 'radio') }}
      />
      <Tabs.Screen
        name="analysis"
        options={{ title: 'Analysis', tabBarIcon: makeTabIcon('bar-chart-outline', 'bar-chart') }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: 'History', tabBarIcon: makeTabIcon('time-outline', 'time') }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: makeTabIcon('settings-outline', 'settings') }}
      />
    </Tabs>
  );
}
