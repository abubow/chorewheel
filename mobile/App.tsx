import 'react-native-gesture-handler';
import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DarkTheme as NavDarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ActivityIndicator, View, Text, Platform } from 'react-native';
import * as Device from 'expo-device';

import { AuthProvider, useAuth } from './src/auth';
import { theme } from './src/theme';
import { api } from './src/api';

import LoginScreen from './src/screens/LoginScreen';
import AdminSetupScreen from './src/screens/AdminSetupScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import MyTasksScreen from './src/screens/MyTasksScreen';
import ShoppingScreen from './src/screens/ShoppingScreen';
import BalancesScreen from './src/screens/BalancesScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import VoteScreen from './src/screens/VoteScreen';

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

// Notifications are optional — Expo Go SDK 53+ removed remote push support.
// We wrap everything so a failure here never prevents the app from loading.
async function setupNotifications() {
  try {
    const Notifications = await import('expo-notifications');
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // silently ignore — notifications not available in this environment
  }
}
setupNotifications();

async function registerForPush(): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;
    const Notifications = await import('expo-notifications');

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: theme.colors.accent,
      });
    }

    const { status: existing } = await Notifications.getPermissionsAsync();
    let final = existing;
    if (existing !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      final = status;
    }
    if (final !== 'granted') return null;

    const t = await Notifications.getExpoPushTokenAsync();
    return t.data;
  } catch {
    // Expo Go or permissions denied — just skip push registration
    return null;
  }
}

function TabIcon({ label, focused }: { label: string; focused: boolean }) {
  return (
    <Text style={{ fontSize: 18, opacity: focused ? 1 : 0.5 }}>{label}</Text>
  );
}

function MainTabs() {
  return (
    <Tabs.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.colors.bgElevated,
          borderTopColor: theme.colors.border,
          height: 64,
          paddingBottom: 10,
          paddingTop: 8,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textDim,
      }}
    >
      <Tabs.Screen name="Home" component={DashboardScreen}
        options={{ tabBarIcon: ({ focused }) => <TabIcon label="🏠" focused={focused} /> }} />
      <Tabs.Screen name="Tasks" component={MyTasksScreen}
        options={{ tabBarIcon: ({ focused }) => <TabIcon label="🧹" focused={focused} /> }} />
      <Tabs.Screen name="Shop" component={ShoppingScreen}
        options={{ tabBarIcon: ({ focused }) => <TabIcon label="🛒" focused={focused} /> }} />
      <Tabs.Screen name="Money" component={BalancesScreen}
        options={{ tabBarIcon: ({ focused }) => <TabIcon label="💸" focused={focused} /> }} />
      <Tabs.Screen name="Me" component={ProfileScreen}
        options={{ tabBarIcon: ({ focused }) => <TabIcon label="👤" focused={focused} /> }} />
    </Tabs.Navigator>
  );
}

function Gate() {
  const { me, loading, needsSetup } = useAuth();

  useEffect(() => {
    if (!me) return;
    registerForPush().then((token) => {
      if (token) api('/users/me/push-token', { method: 'PATCH', body: { token } }).catch(() => {});
    });
  }, [me?.user.id]);

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.bg }}>
        <ActivityIndicator color={theme.colors.accent} />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.bg } }}>
      {needsSetup ? (
        <Stack.Screen name="AdminSetup" component={AdminSetupScreen} />
      ) : !me ? (
        <Stack.Screen name="Login" component={LoginScreen} />
      ) : (
        <>
          <Stack.Screen name="Main" component={MainTabs} />
          <Stack.Screen name="History" component={HistoryScreen}
            options={{ headerShown: true, title: 'History', headerStyle: { backgroundColor: theme.colors.bgElevated }, headerTintColor: theme.colors.text }} />
          <Stack.Screen name="Vote" component={VoteScreen}
            options={{ headerShown: true, title: 'Voting', headerStyle: { backgroundColor: theme.colors.bgElevated }, headerTintColor: theme.colors.text }} />
        </>
      )}
    </Stack.Navigator>
  );
}

const navTheme = {
  ...NavDarkTheme,
  colors: {
    ...NavDarkTheme.colors,
    background: theme.colors.bg,
    card: theme.colors.bgElevated,
    border: theme.colors.border,
    text: theme.colors.text,
    primary: theme.colors.accent,
  },
};

export default function App() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <NavigationContainer theme={navTheme}>
        <Gate />
      </NavigationContainer>
    </AuthProvider>
  );
}
