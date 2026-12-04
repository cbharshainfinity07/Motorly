import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text } from './Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDatabase } from '../data/DatabaseProvider';
import { reminderStatus } from '../screens/DashboardScreen';
import { hasWeeklyOdometerReminder, setWeeklyOdometerReminder } from '../services/notifications';
import { typeface } from '../theme';
import { useThemeMode } from '../themeContext';
import { Vehicle } from '../types';
import { IconButton, PrimaryButton } from './UI';

function Sheet({ visible, title, onClose, onDismiss, children }: React.PropsWithChildren<{
  visible: boolean;
  title: string;
  onClose: () => void;
  onDismiss: () => void;
}>) {
  const { colors } = useThemeMode();
  return (
    <Modal visible={visible} onRequestClose={onClose} onDismiss={onDismiss} animationType="slide" presentationStyle="pageSheet">
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={styles.container}>
          <View style={[styles.header, { borderColor: colors.border }]}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text>
            <IconButton icon="close" label={`Close ${title.toLowerCase()}`} onPress={onClose} />
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export function GarageSheet({ visible, onClose, onDismiss, onAdd, onEdit }: {
  visible: boolean;
  onClose: () => void;
  onDismiss: () => void;
  onAdd: () => void;
  onEdit: (vehicle: Vehicle) => void;
}) {
  const { colors } = useThemeMode();
  const { vehicles, selectedVehicleId, selectVehicle } = useDatabase();

  return (
    <Sheet visible={visible} title="Garage" onClose={onClose} onDismiss={onDismiss}>
      {vehicles.map(vehicle => {
        const selected = vehicle.id === selectedVehicleId;
        return (
          <View key={vehicle.id} style={[styles.row, { borderColor: colors.border }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${vehicle.year} ${vehicle.make} ${vehicle.model}, ${vehicle.name}`}
              onPress={() => { selectVehicle(vehicle.id); onClose(); }}
              style={({ pressed }) => [styles.vehicleChoice, { backgroundColor: pressed ? colors.surface2 : 'transparent' }]}
            >
              <View style={styles.selectedMark}>
                {selected && <Ionicons name="checkmark" size={20} color={colors.accent} />}
              </View>
              <View style={styles.rowBody}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>{vehicle.year} {vehicle.make} {vehicle.model}</Text>
                <Text style={[styles.sub, { color: colors.muted }]}>{vehicle.name}</Text>
              </View>
            </Pressable>
            <IconButton icon="pencil-outline" label={`Edit ${vehicle.make} ${vehicle.model}`} onPress={() => onEdit(vehicle)} />
          </View>
        );
      })}
      {!vehicles.length && <Text style={[styles.empty, { color: colors.muted }]}>Your garage is empty.</Text>}
      <View style={styles.action}><PrimaryButton label="Add a vehicle" icon="add" onPress={onAdd} /></View>
    </Sheet>
  );
}

export function ReminderSheet({ visible, onClose, onDismiss, onAdd }: {
  visible: boolean;
  onClose: () => void;
  onDismiss: () => void;
  onAdd: () => void;
}) {
  const { colors } = useThemeMode();
  const { vehicles, selectedVehicleId, reminders, toggleReminder } = useDatabase();
  const [pending, setPending] = useState<number | null>(null);
  const [weekly, setWeekly] = useState<boolean | null>(null);
  const [weeklyBusy, setWeeklyBusy] = useState(false);
  const [weeklyError, setWeeklyError] = useState('');
  const vehicle = vehicles.find(item => item.id === selectedVehicleId);
  const entries = reminders.filter(item => item.vehicleId === vehicle?.id);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    setWeekly(null);
    setWeeklyError('');
    void hasWeeklyOdometerReminder()
      .then(value => { if (active) setWeekly(value); })
      .catch(() => { if (active) setWeeklyError('Could not read the notification schedule. Reopen Reminders to retry.'); });
    return () => { active = false; };
  }, [visible]);

  async function changeWeekly(value: boolean) {
    if (weeklyBusy) return;
    setWeeklyBusy(true);
    setWeeklyError('');
    try {
      await setWeeklyOdometerReminder(value);
      setWeekly(value);
    } catch (error) {
      setWeeklyError(error instanceof Error ? error.message : 'Could not change the reminder. Try again.');
    } finally {
      setWeeklyBusy(false);
    }
  }

  return (
    <Sheet visible={visible} title="Reminders" onClose={onClose} onDismiss={onDismiss}>
      <View style={[styles.row, styles.reminderRow, { borderColor: colors.border }]}>
        <View style={styles.rowBody}>
          <Text style={[styles.rowTitle, { color: colors.text }]}>Weekly odometer reminder</Text>
          <Text style={[styles.sub, { color: colors.muted }]}>Sundays at 6 PM for your garage</Text>
          {Platform.OS === 'web' && <Text style={[styles.sub, { color: colors.muted }]}>Phone notifications require the native app.</Text>}
          {!!weeklyError && <Text accessibilityRole="alert" style={[styles.sub, { color: colors.warning }]}>{weeklyError}</Text>}
        </View>
        <Switch accessibilityLabel="Weekly odometer reminder" value={weekly ?? false}
          disabled={weekly === null || weeklyBusy} trackColor={{ true: colors.accent }}
          onValueChange={value => void changeWeekly(value)} />
      </View>
      {entries.map(reminder => {
        const status = reminderStatus(reminder, vehicle?.odometer ?? 0);
        return (
          <View key={reminder.id} style={[styles.row, styles.reminderRow, { borderColor: colors.border }]}>
            <View style={styles.rowBody}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{reminder.title}</Text>
              <Text style={[styles.sub, { color: status.due && reminder.enabled ? colors.warning : colors.muted }]}>{status.text}</Text>
            </View>
            <Switch
              accessibilityLabel={reminder.title}
              value={!!reminder.enabled}
              disabled={pending !== null}
              trackColor={{ true: colors.accent }}
              onValueChange={async () => {
                setPending(reminder.id);
                try {
                  await toggleReminder(reminder);
                } catch {
                  Alert.alert('Couldn’t update the reminder', 'Try again.');
                } finally {
                  setPending(null);
                }
              }}
            />
          </View>
        );
      })}
      {!entries.length && <Text style={[styles.empty, { color: colors.muted }]}>Set a date, a mileage target, or both.</Text>}
      <View style={styles.action}><PrimaryButton label="Add a reminder" icon="add" onPress={onAdd} /></View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { width: '100%', maxWidth: 600, alignSelf: 'center', flex: 1, paddingHorizontal: 22 },
  header: { minHeight: 66, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1 },
  title: { fontFamily: typeface.display, fontSize: 36, letterSpacing: -0.8 },
  content: { paddingBottom: 24 },
  row: { minHeight: 66, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  reminderRow: { paddingVertical: 12 },
  vehicleChoice: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, minHeight: 66 },
  selectedMark: { width: 23, alignItems: 'center' },
  rowBody: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  sub: { fontSize: 13, lineHeight: 18 },
  empty: { fontSize: 15, lineHeight: 22, paddingTop: 18 },
  action: { marginTop: 20 }
});
