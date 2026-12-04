import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View
} from 'react-native';
import { Text } from './Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDatabase } from '../data/DatabaseProvider';
import { typeface } from '../theme';
import { useThemeMode } from '../themeContext';
import { categories, RecordCategory } from '../types';
import { Field, PrimaryButton } from './UI';

type EntryMode = 'record' | 'reminder';
type Attachment = { uri: string; name: string };

function localDateString(date: Date) {
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}`;
}

function parseEntryDate(value: string, hours: string) {
  const date = new Date(`${value}T${hours}:00:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || localDateString(date) !== value) {
    return null;
  }
  return date.toISOString();
}

function readNumber(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return NaN;
  const number = Number(trimmed);
  return number <= Number.MAX_SAFE_INTEGER ? number : NaN;
}

export function AddRecordModal({
  visible, onClose, initialMode = 'record'
}: {
  visible: boolean;
  onClose: () => void;
  initialMode?: EntryMode;
}) {
  const { colors } = useThemeMode();
  const { vehicles, selectedVehicleId, addRecord, addReminder } = useDatabase();
  const vehicle = vehicles.find(item => item.id === selectedVehicleId);
  const [mode, setMode] = useState<EntryMode>(initialMode);
  const [category, setCategory] = useState<RecordCategory>('service');
  const [choosingCategory, setChoosingCategory] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => localDateString(new Date()));
  const [odometer, setOdometer] = useState('');
  const [cost, setCost] = useState('');
  const [vendor, setVendor] = useState('');
  const [notes, setNotes] = useState('');
  const [reminderTitle, setReminderTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueOdometer, setDueOdometer] = useState('');
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isRecord = mode === 'record';
  const categoryLabel = categories.find(item => item.key === category)?.label ?? 'Service';

  useEffect(() => {
    if (visible) {
      setMode(initialMode);
      return;
    }
    setCategory('service');
    setChoosingCategory(false);
    setTitle('');
    setDate(localDateString(new Date()));
    setOdometer('');
    setCost('');
    setVendor('');
    setNotes('');
    setReminderTitle('');
    setDueDate('');
    setDueOdometer('');
    setAttachment(null);
    setError(null);
  }, [visible, initialMode]);

  const close = () => {
    if (!saving) onClose();
  };

  const chooseAttachment = async (kind: 'photo' | 'file') => {
    setError(null);
    try {
      if (kind === 'photo') {
        const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
        const asset = result.assets?.[0];
        if (asset) setAttachment({ uri: asset.uri, name: asset.fileName || 'Vehicle photo' });
        return;
      }
      const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
      const asset = result.assets?.[0];
      if (asset) setAttachment({ uri: asset.uri, name: asset.name });
    } catch {
      setError('Could not open the file picker. Try again.');
    }
  };

  const save = async () => {
    if (saving) return;
    setError(null);
    const entryTitle = (isRecord ? title : reminderTitle).trim();
    if (selectedVehicleId === null) {
      setError('Add a vehicle to the garage first.');
      return;
    }
    if (!entryTitle) {
      setError(isRecord ? 'Enter a description.' : 'Enter a reminder name.');
      return;
    }

    const enteredDate = (isRecord ? date : dueDate).trim();
    const entryDate = enteredDate ? parseEntryDate(enteredDate, isRecord ? '12' : '09') : null;
    if ((isRecord || enteredDate) && !entryDate) {
      setError('Enter a valid date in YYYY-MM-DD format.');
      return;
    }

    const mileage = readNumber(isRecord ? odometer : dueOdometer);
    if (Number.isNaN(mileage) || (!isRecord && mileage === 0)) {
      setError(isRecord ? 'Enter a valid odometer reading in kilometres.' : 'Enter a due mileage greater than zero.');
      return;
    }
    if (!isRecord && !entryDate && mileage === null) {
      setError('Set a due date, a due mileage, or both.');
      return;
    }
    const amount = isRecord ? readNumber(cost) : null;
    if (Number.isNaN(amount)) {
      setError('Enter a valid amount with up to two decimal places.');
      return;
    }

    setSaving(true);
    try {
      if (isRecord && entryDate) {
        await addRecord({
          vehicleId: selectedVehicleId,
          category,
          title: entryTitle,
          date: entryDate,
          odometer: mileage,
          cost: amount ?? 0,
          vendor: vendor.trim() || null,
          notes: notes.trim() || null,
          attachmentUri: attachment?.uri ?? null
        });
      } else {
        await addReminder({
          vehicleId: selectedVehicleId,
          title: entryTitle,
          dueDate: entryDate,
          dueOdometer: mileage,
          enabled: 1
        });
      }
      onClose();
    } catch {
      setError('Could not save this entry. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.page}>
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>New entry</Text>
                {vehicle ? <Text style={[styles.vehicle, { color: colors.muted }]}>{vehicle.year} {vehicle.make} {vehicle.model}</Text> : null}
              </View>
              <Pressable accessibilityRole="button" onPress={close} disabled={saving} style={styles.cancel}>
                <Text style={[styles.cancelText, { color: colors.accent }]}>Cancel</Text>
              </Pressable>
            </View>
            <View style={[styles.tabs, { borderBottomColor: colors.border }]} accessibilityRole="tablist">
              {(['record', 'reminder'] as const).map(value => (
                <Pressable
                  key={value}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === value }}
                  disabled={saving}
                  onPress={() => {
                    setMode(value);
                    setChoosingCategory(false);
                    setError(null);
                  }}
                  style={[styles.tab, { borderBottomColor: mode === value ? colors.accent : 'transparent' }]}
                >
                  <Text style={[styles.tabText, { color: mode === value ? colors.accent : colors.muted }]}>
                    {value === 'record' ? 'Record' : 'Reminder'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
              {isRecord ? (
                <>
                  <View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Category, ${categoryLabel}`}
                      accessibilityState={{ expanded: choosingCategory }}
                      onPress={() => setChoosingCategory(value => !value)}
                      style={({ pressed }) => [styles.ruleRow, { borderColor: colors.border, backgroundColor: pressed ? colors.surface2 : 'transparent' }]}
                    >
                      <Text style={[styles.rowLabel, { color: colors.muted }]}>Category</Text>
                      <Text style={[styles.rowValue, { color: colors.text }]}>{categoryLabel}</Text>
                      <Ionicons name={choosingCategory ? 'chevron-up-outline' : 'chevron-down-outline'} size={17} color={colors.muted} />
                    </Pressable>
                    {choosingCategory ? categories.map(item => (
                      <Pressable
                        key={item.key}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: item.key === category }}
                        onPress={() => {
                          setCategory(item.key);
                          setChoosingCategory(false);
                        }}
                        style={[styles.category, { borderColor: colors.border, backgroundColor: colors.surface }]}
                      >
                        <Text style={[styles.categoryName, { color: colors.text }]}>{item.label}</Text>
                        {item.key === category ? <Ionicons name="checkmark" size={19} color={colors.accent} /> : null}
                      </Pressable>
                    )) : null}
                  </View>
                  <Field label="Description" value={title} onChangeText={setTitle} placeholder="Oil and filter change" maxLength={120} />
                  <View style={styles.pair}>
                    <View style={styles.column}>
                      <Field label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" autoCapitalize="none" maxLength={10} />
                    </View>
                    <View style={styles.column}>
                      <Field label="Odometer (km)" value={odometer} onChangeText={setOdometer} keyboardType="decimal-pad" placeholder="Optional" />
                    </View>
                  </View>
                  <View style={styles.pair}>
                    <View style={styles.column}>
                      <Field label="Cost (₹)" value={cost} onChangeText={setCost} keyboardType="decimal-pad" placeholder="0.00" />
                    </View>
                    <View style={styles.column}>
                      <Field label="Vendor" value={vendor} onChangeText={setVendor} placeholder="Optional" maxLength={100} />
                    </View>
                  </View>
                  <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Parts, warranty, or follow-up" maxLength={2000} multiline style={styles.notes} />
                  {attachment ? (
                    <View style={[styles.ruleRow, { borderColor: colors.border }]}>
                      <Ionicons name="attach-outline" size={19} color={colors.muted} />
                      <Text numberOfLines={1} style={[styles.attachmentName, { color: colors.text }]}>{attachment.name}</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel="Remove attachment" onPress={() => setAttachment(null)} style={styles.attachmentButton}>
                        <Text style={[styles.actionText, { color: colors.accent }]}>Remove</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={[styles.ruleRow, { borderColor: colors.border }]}>
                      <Pressable accessibilityRole="button" onPress={() => void chooseAttachment('photo')} style={styles.attachmentButton}>
                        <Text style={[styles.actionText, { color: colors.accent }]}>Add bill photo</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" onPress={() => void chooseAttachment('file')} style={styles.attachmentButton}>
                        <Text style={[styles.actionText, { color: colors.accent }]}>Add file</Text>
                      </Pressable>
                    </View>
                  )}
                </>
              ) : (
                <>
                  <Field label="Reminder name" value={reminderTitle} onChangeText={setReminderTitle} placeholder="Insurance renewal" maxLength={120} />
                  <View style={styles.pair}>
                    <View style={styles.column}>
                      <Field label="Due date" value={dueDate} onChangeText={setDueDate} placeholder="YYYY-MM-DD" autoCapitalize="none" maxLength={10} />
                    </View>
                    <View style={styles.column}>
                      <Field label="Due at (km)" value={dueOdometer} onChangeText={setDueOdometer} keyboardType="decimal-pad" placeholder="e.g. 50000" />
                    </View>
                  </View>
                  <Text style={[styles.help, { color: colors.muted }]}>
                    Set either field or both. Mileage is checked against readings you log.
                  </Text>
                </>
              )}
            </ScrollView>
            <View style={[styles.footer, { borderColor: colors.border }]}>
              {error ? <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.warning }]}>{error}</Text> : null}
              <PrimaryButton
                label={saving ? 'Saving…' : isRecord ? 'Save record' : 'Save reminder'}
                onPress={() => void save()}
                disabled={saving}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  page: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: 640, paddingHorizontal: 24 },
  header: { paddingTop: 12, paddingBottom: 15, flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  headerCopy: { flex: 1 },
  heading: { fontFamily: typeface.display, fontSize: 37, fontWeight: '700', letterSpacing: -1.2 },
  vehicle: { fontSize: 14, marginTop: 6 },
  cancel: { minHeight: 44, justifyContent: 'center' },
  cancelText: { fontSize: 15, fontWeight: '600' },
  tabs: { flexDirection: 'row', gap: 28, borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { minHeight: 45, justifyContent: 'center', borderBottomWidth: 2, paddingHorizontal: 2 },
  tabText: { fontSize: 15, fontWeight: '600' },
  form: { gap: 19, paddingTop: 18, paddingBottom: 24 },
  pair: { flexDirection: 'row', gap: 16 },
  column: { flex: 1, minWidth: 0 },
  ruleRow: { minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  rowLabel: { fontSize: 14, fontWeight: '500' },
  rowValue: { flex: 1, textAlign: 'right', fontSize: 15, fontWeight: '600' },
  category: { minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  categoryName: { fontSize: 15 },
  notes: { minHeight: 74, paddingTop: 10, textAlignVertical: 'top' },
  attachmentName: { flex: 1, fontSize: 14 },
  attachmentButton: { minHeight: 44, justifyContent: 'center' },
  actionText: { fontSize: 14, fontWeight: '600' },
  help: { fontSize: 14, lineHeight: 21 },
  footer: { paddingTop: 12, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 9 },
  error: { fontSize: 14, lineHeight: 19, fontWeight: '600' }
});
