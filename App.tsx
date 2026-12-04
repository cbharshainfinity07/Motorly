import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, View } from 'react-native';
import { Text } from './src/components/Typography';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { enableScreens } from 'react-native-screens';
import { AddRecordModal } from './src/components/AddRecordModal';
import { AddVehicleModal } from './src/components/AddVehicleModal';
import { GarageSheet, ReminderSheet } from './src/components/GarageSheets';
import { DatabaseProvider, useDatabase } from './src/data/DatabaseProvider';
import { SecurityProvider, useSecurity } from './src/security';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { LockScreen } from './src/screens/LockScreen';
import { RecordsScreen } from './src/screens/RecordsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TimelineScreen } from './src/screens/TimelineScreen';
import { WelcomeScreen } from './src/screens/WelcomeScreen';
import { appFonts, navTheme, typeface } from './src/theme';
import { useThemeMode, ThemeModeProvider } from './src/themeContext';
import { Vehicle } from './src/types';

enableScreens();
const Tab = createBottomTabNavigator<{
  Home: undefined;
  Timeline: undefined;
  Log: undefined;
  Records: undefined;
  Settings: undefined;
}>();
const icons = {
  Home: 'car-outline',
  Timeline: 'calendar-clear-outline',
  Log: 'add',
  Records: 'reader-outline',
  Settings: 'options-outline'
} as const;
const Empty = () => null;
type SheetState = { type: 'garage' | 'reminders' | 'record' | 'reminder' } | { type: 'vehicle'; vehicle?: Vehicle; odometerOnly?: boolean };

function MainApp() {
  const { dark, colors } = useThemeMode();
  const { ready, needsWelcome, completeWelcome, initializationError, retryInitialization, selectedVehicleId } = useDatabase();
  const { loading, locked, lockNow } = useSecurity();
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [welcomeBusy, setWelcomeBusy] = useState(false);
  const [welcomeError, setWelcomeError] = useState(false);
  const nextSheet = useRef<SheetState | null>(null);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background') lockNow();
    });
    return () => subscription.remove();
  }, [lockNow]);

  function close() {
    setSheet(null);
  }

  function transition(to: SheetState) {
    if (Platform.OS === 'ios' && (sheet?.type === 'garage' || sheet?.type === 'reminders')) {
      nextSheet.current = to;
      close();
      return;
    }
    setSheet(to);
  }

  function showNext() {
    if (nextSheet.current) setSheet(nextSheet.current);
    nextSheet.current = null;
  }

  if (locked) return <><StatusBar style={dark ? 'light' : 'dark'} /><LockScreen /></>;
  if (!ready || loading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <Text style={[styles.loadingTitle, { color: colors.text }]}>Motorly</Text>
        {initializationError ? (
          <>
            <Text style={[styles.startupError, { color: colors.muted }]}>The local database couldn’t open.</Text>
            <Text accessibilityRole="button" onPress={retryInitialization} style={[styles.retry, { color: colors.accent }]}>Try again</Text>
          </>
        ) : <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} />}
      </View>
    );
  }

  if (needsWelcome) {
    return <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <WelcomeScreen busy={welcomeBusy} error={welcomeError} onStart={() => {
        setWelcomeBusy(true);
        setWelcomeError(false);
        void completeWelcome().catch(() => setWelcomeError(true)).finally(() => setWelcomeBusy(false));
      }} />
    </>;
  }

  return (
    <>
      <NavigationContainer theme={navTheme(dark)}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <Tab.Navigator screenOptions={({ route }) => ({
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.muted,
          tabBarLabelStyle: styles.tabLabel,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
          tabBarIcon: ({ color, focused }) => route.name === 'Log' ? (
            <View style={[styles.logIcon, { backgroundColor: colors.accent }]}>
              <Ionicons name="add" color={colors.onAccent} size={19} />
            </View>
          ) : (
            <View style={[styles.navIcon, focused && { backgroundColor: colors.surface2 }]}>
              <Ionicons name={icons[route.name]} color={color} size={20} />
            </View>
          )
        })}>
          <Tab.Screen name="Home" options={{ tabBarLabel: 'Garage' }}>
            {({ navigation }) => (
              <DashboardScreen
                onOpenGarage={() => setSheet({ type: 'garage' })}
                onAddVehicle={() => setSheet({ type: 'vehicle' })}
                onEditVehicle={vehicle => setSheet({ type: 'vehicle', vehicle, odometerOnly: true })}
                onEditPhoto={vehicle => setSheet({ type: 'vehicle', vehicle })}
                onReminders={() => setSheet({ type: 'reminders' })}
                onOpenRecords={() => navigation.navigate('Records')}
                onAddEntry={() => setSheet({ type: 'record' })}
              />
            )}
          </Tab.Screen>
          <Tab.Screen name="Timeline" component={TimelineScreen} />
          <Tab.Screen
            name="Log"
            component={Empty}
            listeners={{ tabPress: event => {
              event.preventDefault();
              setSheet({ type: selectedVehicleId === null ? 'vehicle' : 'record' });
            } }}
            options={{ tabBarAccessibilityLabel: 'Log a record or reminder' }}
          />
          <Tab.Screen name="Records" component={RecordsScreen} />
          <Tab.Screen name="Settings" component={SettingsScreen} />
        </Tab.Navigator>
      </NavigationContainer>
      <GarageSheet
        visible={sheet?.type === 'garage'}
        onClose={close}
        onDismiss={showNext}
        onAdd={() => transition({ type: 'vehicle' })}
        onEdit={vehicle => transition({ type: 'vehicle', vehicle })}
      />
      <ReminderSheet
        visible={sheet?.type === 'reminders'}
        onClose={close}
        onDismiss={showNext}
        onAdd={() => transition({ type: 'reminder' })}
      />
      <AddRecordModal visible={sheet?.type === 'record' || sheet?.type === 'reminder'} initialMode={sheet?.type === 'reminder' ? 'reminder' : 'record'} onClose={close} />
      <AddVehicleModal
        visible={sheet?.type === 'vehicle'}
        vehicle={sheet?.type === 'vehicle' ? sheet.vehicle : undefined}
        odometerOnly={sheet?.type === 'vehicle' && sheet.odometerOnly}
        onClose={close}
      />
    </>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts(appFonts);
  if (!fontsLoaded && !fontError) return <View style={[styles.loading, { backgroundColor: '#F1F0E8' }]} />;

  return (
    <SafeAreaProvider>
      <ThemeModeProvider>
        <SecurityProvider>
          <DatabaseProvider>
            <MainApp />
          </DatabaseProvider>
        </SecurityProvider>
      </ThemeModeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loadingTitle: { fontFamily: typeface.display, fontSize: 37 },
  startupError: { textAlign: 'center', fontSize: 15, marginTop: 12 },
  retry: { padding: 14, fontWeight: '700' },
  logIcon: { width: 35, height: 28, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  navIcon: { width: 35, height: 28, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  tabLabel: { fontSize: 11, fontFamily: typeface.bodyStrong, fontWeight: 'normal' }
});
