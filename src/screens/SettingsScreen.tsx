import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text } from '../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Field, PrimaryButton } from '../components/UI';
import { useDatabase } from '../data/DatabaseProvider';
import { useSecurity } from '../security';
import { exportBackup, pickBackup } from '../services/backup';
import { typeface } from '../theme';
import { ThemePreference, useThemeMode } from '../themeContext';

const themeOptions: { key: ThemePreference; label: string }[] = [
  { key: 'system', label: 'System' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' }
];

function SettingRow({ title, subtitle, onPress, right, disabled }: {
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  disabled?: boolean;
}) {
  const { colors } = useThemeMode();
  const copy = (
    <View style={styles.rowCopy}>
      <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
      {subtitle ? <Text style={[styles.rowSub, { color: colors.muted }]}>{subtitle}</Text> : null}
    </View>
  );
  if (!onPress) {
    return <View style={[styles.row, { borderColor: colors.border }]}>{copy}{right}</View>;
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        { borderColor: colors.border, backgroundColor: pressed ? colors.surface2 : 'transparent', opacity: disabled ? 0.5 : 1 }
      ]}
    >
      {copy}
      {right ?? <Ionicons name="arrow-forward-outline" size={18} color={colors.accent} />}
    </Pressable>
  );
}

function SectionHeading({ children }: { children: string }) {
  const { colors } = useThemeMode();
  return (
    <View style={[styles.sectionHeading, { borderColor: colors.border }]}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.muted }]}>{children}</Text>
    </View>
  );
}

export function SettingsScreen() {
  const { colors, preference, setPreference } = useThemeMode();
  const { enabled, biometricAvailable, setLock, lockNow } = useSecurity();
  const { backup, restore } = useDatabase();
  const [settingPin, setSettingPin] = useState(false);
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [savingLock, setSavingLock] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [backupBusy, setBackupBusy] = useState<'export' | 'restore' | null>(null);

  const resetPinSetup = () => {
    setPin('');
    setConfirmation('');
    setPinError(null);
    setSettingPin(false);
  };

  const saveLock = async (enable: boolean) => {
    if (savingLock) return;
    setPinError(null);
    if (enable && (!/^\d{4}$/.test(pin) || pin !== confirmation)) {
      setPinError('Enter the same four-digit PIN in both fields.');
      return;
    }
    setSavingLock(true);
    try {
      await setLock(enable, enable ? pin : undefined);
      resetPinSetup();
    } catch {
      setPinError('Could not change app lock. Try again.');
    } finally {
      setSavingLock(false);
    }
  };

  const doExport = async () => {
    if (backupBusy) return;
    setBackupBusy('export');
    try {
      await exportBackup(await backup());
    } catch (error) {
      Alert.alert('Export failed', error instanceof Error ? error.message : 'Try again.');
    } finally {
      setBackupBusy(null);
    }
  };

  const restoreFromFile = async () => {
    if (backupBusy) return;
    setBackupBusy('restore');
    try {
      const data = await pickBackup();
      if (!data) return;
      Alert.alert('Restore this backup?', 'This replaces your current vehicles, records, files and reminders.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace and restore',
          style: 'destructive',
          onPress: () => {
            setBackupBusy('restore');
            void restore(data)
              .then(missing => Alert.alert(
                'Backup restored',
                missing ? `${missing} attachment${missing === 1 ? ' was' : 's were'} unavailable in this older backup.` : undefined
              ))
              .catch((error: unknown) => {
                Alert.alert('Restore failed', error instanceof Error ? error.message : 'Try a different backup file.');
              })
              .finally(() => setBackupBusy(null));
          }
        }
      ]);
    } catch (error) {
      Alert.alert('Restore failed', error instanceof Error ? error.message : 'Try a different backup file.');
    } finally {
      setBackupBusy(null);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.page}>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>Settings</Text>
          <SectionHeading>Appearance</SectionHeading>
          <View accessibilityRole="radiogroup" accessibilityLabel="Colour theme" style={[styles.appearance, { borderColor: colors.border }]}>
            {themeOptions.map(option => {
              const selected = preference === option.key;
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setPreference(option.key)}
                  style={({ pressed }) => [
                    styles.appearanceOption,
                    { backgroundColor: selected || pressed ? colors.surface2 : 'transparent', borderColor: selected ? colors.accent : 'transparent' }
                  ]}
                >
                  <Text style={[styles.optionText, { color: selected ? colors.accent : colors.text }]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <SectionHeading>App access</SectionHeading>
          <SettingRow
            title="App lock"
            subtitle={biometricAvailable ? 'Device biometrics or a PIN' : 'Require a PIN on this device'}
            disabled={savingLock}
            onPress={enabled ? undefined : () => {
              if (settingPin) resetPinSetup();
              else setSettingPin(true);
            }}
            right={enabled ? (
              <Switch
                accessibilityLabel="App lock"
                value={enabled}
                disabled={savingLock}
                onValueChange={() => void saveLock(false)}
                trackColor={{ true: colors.accent, false: colors.border }}
              />
            ) : (
              <Text style={[styles.optionText, { color: colors.accent }]}>{settingPin ? 'Cancel' : 'Set up'}</Text>
            )}
          />
          {settingPin ? (
            <View style={[styles.pinForm, { borderColor: colors.border }]}>
              <View style={styles.pinInputs}>
                <View style={styles.column}>
                  <Field label="Set a four-digit PIN" value={pin} onChangeText={value => setPin(value.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" secureTextEntry placeholder="••••" />
                </View>
                <View style={styles.column}>
                  <Field label="Confirm PIN" value={confirmation} onChangeText={value => setConfirmation(value.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" secureTextEntry placeholder="••••" />
                </View>
              </View>
              <PrimaryButton label={savingLock ? 'Saving…' : 'Enable app lock'} onPress={() => void saveLock(true)} disabled={savingLock} />
            </View>
          ) : null}
          {pinError ? <Text accessibilityLiveRegion="polite" style={[styles.feedback, { color: colors.warning }]}>{pinError}</Text> : null}
          {enabled ? <SettingRow title="Lock now" onPress={lockNow} /> : null}

          <SectionHeading>Backups</SectionHeading>
          <SettingRow
            title={backupBusy === 'export' ? 'Preparing backup…' : 'Export backup'}
            subtitle="Choose where to save a copy of your records and files"
            onPress={() => void doExport()}
            disabled={!!backupBusy}
          />
          <SettingRow
            title={backupBusy === 'restore' ? 'Opening backup…' : 'Restore from file'}
            subtitle="Replace the current log with a saved copy"
            onPress={() => void restoreFromFile()}
            disabled={!!backupBusy}
          />

          <View style={styles.about}>
            <Text style={[styles.appName, { color: colors.text }]}>Motorly</Text>
            <Text style={[styles.version, { color: colors.muted }]}>v1.0</Text>
          </View>
          <Text style={[styles.aboutText, { color: colors.muted }]}>Motorly stores your records on this device. You choose where exported copies go.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { paddingBottom: 100 },
  page: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 24 },
  heading: { fontFamily: typeface.display, fontSize: 44, fontWeight: '700', letterSpacing: -1.5, paddingTop: 12 },
  sectionHeading: { paddingBottom: 9, marginTop: 28, borderBottomWidth: StyleSheet.hairlineWidth },
  sectionTitle: { fontFamily: typeface.data, fontSize: 12, letterSpacing: 0.35 },
  row: { minHeight: 63, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  rowCopy: { flex: 1 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowSub: { fontSize: 13, lineHeight: 18, marginTop: 4 },
  appearance: { flexDirection: 'row', gap: 8, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  appearanceOption: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2 },
  optionText: { fontSize: 14, fontWeight: '600' },
  pinForm: { gap: 12, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  pinInputs: { gap: 12, flexDirection: 'row' },
  column: { flex: 1, minWidth: 0 },
  feedback: { fontSize: 14, fontWeight: '600', marginTop: 8, lineHeight: 19 },
  about: { marginTop: 32, flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  appName: { fontFamily: typeface.display, fontSize: 21, fontWeight: '700' },
  version: { fontFamily: typeface.data, fontSize: 11 },
  aboutText: { marginTop: 5, fontSize: 13, lineHeight: 19 }
});
