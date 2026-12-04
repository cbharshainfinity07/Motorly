import { Ionicons } from '@expo/vector-icons';
import { DriveRecheck } from '../components/DriveRecheck';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RecordRow } from '../components/RecordRow';
import { RecordDetail } from '../components/RecordDetail';
import { PrimaryButton } from '../components/UI';
import { useDatabase } from '../data/DatabaseProvider';
import { getAttachmentUri } from '../services/attachments';
import { money, shortDate, typeface } from '../theme';
import { useThemeMode } from '../themeContext';
import { Reminder, Vehicle, VehicleRecord } from '../types';

const monthFormatter = new Intl.DateTimeFormat('en-IN', { month: 'short' });
const fullMonthFormatter = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' });
const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

function SectionHeading({ title, action, onPress }: { title: string; action?: string; onPress?: () => void }) {
  const { colors } = useThemeMode();
  return (
    <View style={styles.sectionHeading}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      {action && (
        <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.textAction, { opacity: pressed ? 0.55 : 1 }]}>
          <Text style={[styles.actionLabel, { color: colors.accent }]}>{action}</Text>
          <Ionicons name="arrow-forward" size={15} color={colors.accent} />
        </Pressable>
      )}
    </View>
  );
}

function useReadoutAnimation(value: number) {
  const enter = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let active = true;
    async function animateReading() {
      const reduced = Platform.OS === 'web'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : await AccessibilityInfo.isReduceMotionEnabled().catch(() => true);
      if (!active || reduced) return;
      enter.setValue(0);
      Animated.timing(enter, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web'
      }).start();
    }
    void animateReading();
    return () => { active = false; enter.stopAnimation(); };
  }, [enter, value]);
  return enter;
}

function Odometer({ value }: { value: number }) {
  const { colors } = useThemeMode();
  const enter = useReadoutAnimation(value);
  return (
    <View style={[styles.mileage, { borderColor: colors.border }]}>
      <View style={styles.mileageReading}>
        <Text style={[styles.vehicleMeta, { color: colors.muted }]}>Odometer</Text>
        <View style={styles.readoutWindow}>
          <Animated.View style={[styles.counter, {
            opacity: enter.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
            transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }]
          }]}>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.mileageNumber, { color: colors.text }]}>{number.format(value)}</Text>
            <Text style={[styles.vehicleMeta, { color: colors.accent }]}>km</Text>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

function GarageAction({ label, icon, onPress, primary = false }: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  primary?: boolean;
}) {
  const { colors } = useThemeMode();
  const foreground = primary ? colors.onAccent : colors.accent;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.shortcut, {
        borderColor: primary ? colors.accent : colors.border,
        backgroundColor: primary ? colors.accent : pressed ? colors.surface2 : colors.surface,
        opacity: primary && pressed ? 0.8 : 1
      }]}>
      <Ionicons name={icon} size={22} color={foreground} />
      <Text style={[styles.shortcutText, { color: primary ? foreground : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export function reminderStatus(reminder: Reminder, odometer: number) {
  const date = reminder.dueDate ? new Date(reminder.dueDate) : null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const remaining = reminder.dueOdometer === null ? null : reminder.dueOdometer - odometer;
  const due = (remaining !== null && remaining <= 0) || (date !== null && date < today);
  const pieces = [];
  if (remaining !== null) {
    pieces.push(remaining > 0 ? `${number.format(remaining)} km left` : remaining === 0 ? 'Mileage reached' : `${number.format(-remaining)} km overdue`);
  }
  if (reminder.dueDate) pieces.push(shortDate(reminder.dueDate));
  return { due, remaining, text: pieces.join('  ·  ') };
}

function Spending({ records }: { records: VehicleRecord[] }) {
  const { colors } = useThemeMode();
  const now = new Date();
  const [selected, setSelected] = useState(5);
  const chartSelection = useReadoutAnimation(selected);
  const months = Array.from({ length: 6 }, (_, index) => ({
    date: new Date(now.getFullYear(), now.getMonth() - 5 + index, 1),
    sum: 0
  }));
  let total = 0;
  for (const entry of records) {
    const date = new Date(entry.date);
    const offset = (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth();
    const month = months[5 - offset];
    if (month) month.sum += entry.cost;
    total += entry.cost;
  }
  const period = months[selected]!;
  const max = Math.max(1, ...months.map(month => month.sum));

  return (
    <View style={styles.section}>
      <SectionHeading title="Running costs" />
      <View style={[styles.spending, { borderColor: colors.border }]}>
        <Animated.View style={[styles.spendTotals, {
          opacity: chartSelection.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
          transform: [{ translateY: chartSelection.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }) }]
        }]}>
          <Text style={[styles.metricLabel, { color: colors.muted }]}>{selected === 5 ? 'This month' : fullMonthFormatter.format(period.date)}</Text>
          <Text style={[styles.spendAmount, { color: colors.text }]}>{money(period.sum)}</Text>
        </Animated.View>
        <View style={styles.chart} accessibilityRole="tablist" accessibilityLabel="Monthly spending">
          {months.map((month, index) => (
            <Pressable
              key={month.date.toISOString()}
              accessibilityRole="tab"
              accessibilityState={{ selected: selected === index }}
              accessibilityLabel={`${fullMonthFormatter.format(month.date)}, ${money(month.sum)}`}
              onPress={() => setSelected(index)}
              style={({ pressed }) => [styles.chartColumn, { opacity: pressed ? 0.6 : 1 }]}
            >
              <View style={[styles.barArea, { borderColor: colors.border }]}>
                <View style={[styles.bar, {
                  height: Math.max(2, 70 * month.sum / max),
                  backgroundColor: selected === index ? colors.accent : colors.border
                }]} />
              </View>
              <Text maxFontSizeMultiplier={1.25} style={[styles.chartMonth, { color: selected === index ? colors.accent : colors.muted }]}>{monthFormatter.format(month.date)}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={[styles.totalLine, { borderColor: colors.border }]}>
        <Text style={[styles.metricLabel, { color: colors.muted }]}>Total logged cost</Text>
        <Text style={[styles.total, { color: colors.text }]}>{money(total)}</Text>
      </View>
    </View>
  );
}

type DashboardProps = {
  onOpenGarage: () => void;
  onAddVehicle: () => void;
  onEditVehicle: (vehicle: Vehicle) => void;
  onEditPhoto: (vehicle: Vehicle) => void;
  onReminders: () => void;
  onOpenRecords: () => void;
  onAddEntry: () => void;
};

export function DashboardScreen({ onOpenGarage, onAddVehicle, onEditVehicle, onEditPhoto, onReminders, onOpenRecords, onAddEntry }: DashboardProps) {
  const { colors } = useThemeMode();
  const [activity, setActivity] = useState(false);
  const viewTransition = useReadoutAnimation(Number(activity));
  const { vehicles, records, reminders, selectedVehicleId, loadSampleGarage } = useDatabase();
  const vehicle = vehicles.find(item => item.id === selectedVehicleId) ?? vehicles[0];
  const scoped = records.filter(item => item.vehicleId === vehicle?.id);
  const photo = getAttachmentUri(scoped.find(item => item.id === vehicle?.photoRecordId)?.attachmentUri ?? null);
  const sampleVehicle = vehicle?.name === 'Sample vehicle' && vehicle.make === 'BMW' && vehicle.model === 'M4';
  const activeReminders = reminders.filter(item => item.vehicleId === vehicle?.id && item.enabled);
  const next = activeReminders.find(item => reminderStatus(item, vehicle?.odometer ?? 0).due) ?? activeReminders[0];
  const due = vehicle && next ? reminderStatus(next, vehicle.odometer) : null;
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState(false);
  const [activeRecord, setActiveRecord] = useState<VehicleRecord | null>(null);

  async function openSample() {
    setSampleError(false);
    setLoadingSample(true);
    try {
      await loadSampleGarage();
    } catch {
      setSampleError(true);
    } finally {
      setLoadingSample(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.page}>
          <View style={[styles.masthead, { borderColor: colors.border }]}>
            <View style={styles.brand}>
              <Image accessible={false} source={require('../../assets/motorly-mark.png')} style={styles.brandMark} />
              <Text style={[styles.brandName, { color: colors.text }]}>Motorly</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Garage, ${vehicles.length} ${vehicles.length === 1 ? 'vehicle' : 'vehicles'}`} onPress={onOpenGarage}
              style={({ pressed }) => [styles.garage, { opacity: pressed ? 0.55 : 1 }]}>
              <Text style={[styles.garageLabel, { color: colors.text }]}>{vehicles.length} {vehicles.length === 1 ? 'vehicle' : 'vehicles'}</Text>
              <Ionicons name="chevron-down" size={15} color={colors.accent} />
            </Pressable>
          </View>

          {vehicle ? (
            <>
              <View style={styles.vehiclePanel}>
                <View style={styles.vehicleSummary}>
                <View style={styles.vehicleIdentity}>
                  <Text style={[styles.vehicleMeta, { color: colors.accent }]}>
                      {vehicle.year} / {vehicle.fuelType}{sampleVehicle ? ' / Sample' : ''}
                  </Text>
                  <Text accessibilityRole="header" style={[styles.vehicleName, { color: colors.text }]}>{vehicle.make} {vehicle.model}</Text>
                  {!!vehicle.registration && <Text style={[styles.plateText, { color: colors.muted }]}>{vehicle.registration}</Text>}
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={photo ? 'Edit car photo' : 'Add car photo'} onPress={() => onEditPhoto(vehicle)}
                  style={({ pressed }) => [styles.photoAction, { borderColor: colors.border, opacity: pressed ? 0.65 : 1 }]}>
                  {photo ? <Image source={{ uri: photo }} style={styles.photoImage} /> : <Ionicons name="camera-outline" size={20} color={colors.accent} />}
                </Pressable>
                </View>
                <Odometer key={vehicle.id} value={vehicle.odometer} />
              </View>
              <View style={styles.shortcuts}>
                <GarageAction label="Log entry" icon="add" primary onPress={onAddEntry} />
                <GarageAction label="Update mileage" icon="speedometer-outline" onPress={() => onEditVehicle(vehicle)} />
                <GarageAction label="Reminders" icon="notifications-outline" onPress={onReminders} />
              </View>
              <View accessibilityRole="tablist" accessibilityLabel="Garage views" style={[styles.viewTabs, { borderColor: colors.border }]}>
                {(['Overview', 'Activity'] as const).map((label, index) => {
                  const selected = activity === Boolean(index);
                  return (
                    <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected }}
                      onPress={() => setActivity(Boolean(index))}
                      style={({ pressed }) => [styles.viewTab, { borderColor: selected ? colors.accent : 'transparent', backgroundColor: pressed ? colors.surface2 : 'transparent' }]}>
                      <Text style={[styles.viewTabText, { color: selected ? colors.text : colors.muted }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Animated.View style={{
                opacity: viewTransition.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
                transform: [{ translateY: viewTransition.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }]
              }}>
              {!activity ? <>
              <View style={styles.section}>
                <SectionHeading title="Coming up" />
                <Pressable accessibilityRole="button" onPress={onReminders}
                  style={({ pressed }) => [styles.dueRow, {
                    borderColor: colors.border,
                    backgroundColor: pressed ? colors.surface : colors.surface2
                  }]}>
                  <View style={styles.dueBody}>
                    <Text style={[styles.dueTitle, { color: colors.text }]}>{next?.title ?? 'No active reminders'}</Text>
                    <Text style={[styles.dueMeta, { color: due?.due ? colors.warning : colors.muted }]}>
                      {due && due.remaining !== null && due.remaining > 0
                        ? next?.dueDate ? shortDate(next.dueDate) : 'Mileage reminder'
                        : due?.text ?? 'Set a date or a mileage target.'}
                    </Text>
                  </View>
                  {due && due.remaining !== null && due.remaining > 0 && (
                    <View style={styles.dueDistance}>
                      <Text style={[styles.distanceValue, { color: colors.accent }]}>{number.format(due.remaining)}</Text>
                      <Text style={[styles.dueMeta, { color: colors.muted }]}>km left</Text>
                    </View>
                  )}
                  <Ionicons name="chevron-forward" size={17} color={colors.muted} />
                </Pressable>
              </View>
              <View style={styles.section}><DriveRecheck key={vehicle.id} vehicle={vehicle} /></View>
              </> : <>
              <View style={styles.section}>
                <SectionHeading title="Recent entries" action="All records" onPress={onOpenRecords} />
                <View style={{ borderTopWidth: 1, borderColor: colors.border }}>
                  {scoped.slice(0, 3).map(item => <RecordRow key={item.id} item={item} onPress={() => setActiveRecord(item)} />)}
                  {!scoped.length && <Text style={[styles.emptyCopy, { color: colors.muted }]}>Use Log to add a service, fill-up, expense or document.</Text>}
                </View>
              </View>
              <Spending key={vehicle.id} records={scoped} />
              </>}
              </Animated.View>
            </>
          ) : (
            <View style={styles.empty}>
              <Text accessibilityRole="header" style={[styles.vehicleName, { color: colors.text }]}>Your garage</Text>
              <Text style={[styles.emptyCopy, { color: colors.muted }]}>Add a vehicle to start tracking service, mileage and running costs.</Text>
              <PrimaryButton label="Add a vehicle" icon="add" onPress={onAddVehicle} />
              <Pressable accessibilityRole="button" disabled={loadingSample} onPress={() => void openSample()} style={styles.sample}>
                <Text style={[styles.actionLabel, { color: colors.accent }]}>{loadingSample ? 'Loading sample…' : 'Try a sample garage'}</Text>
              </Pressable>
              {sampleError && <Text accessibilityRole="alert" style={{ color: colors.warning }}>Couldn’t load the sample. Try again.</Text>}
            </View>
          )}
        </View>
      </ScrollView>
      {activeRecord && <RecordDetail key={activeRecord.id} item={activeRecord} onClose={() => setActiveRecord(null)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { paddingHorizontal: 22, paddingBottom: 30 },
  page: { width: '100%', maxWidth: 556, alignSelf: 'center' },
  masthead: { minHeight: 57, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandMark: { width: 26, height: 26, borderRadius: 4, backgroundColor: '#23221F' },
  brandName: { fontFamily: typeface.display, fontSize: 23, letterSpacing: -0.5 },
  garage: { minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center' },
  garageLabel: { fontSize: 14, fontWeight: '600' },
  vehiclePanel: { marginTop: 26, gap: 22 },
  vehicleSummary: { width: '100%', flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  vehicleIdentity: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  photoAction: { width: 46, height: 46, borderWidth: 1, borderRadius: 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  photoImage: { width: '100%', height: '100%' },
  vehicleMeta: { fontFamily: typeface.bodyStrong, fontSize: 12, letterSpacing: 0.15 },
  vehicleName: { fontFamily: typeface.display, fontSize: 48, lineHeight: 52, letterSpacing: -2.6 },
  plateText: { fontFamily: typeface.data, fontSize: 12, letterSpacing: 0.5, marginTop: 7 },
  mileage: { minHeight: 102, borderTopWidth: 1, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 12 },
  mileageReading: { flex: 1, gap: 1 },
  mileageNumber: { flexShrink: 1, fontFamily: typeface.data, fontVariant: ['tabular-nums'], fontSize: 55, letterSpacing: -3.4 },
  shortcuts: { flexDirection: 'row', gap: 8, marginTop: 13 },
  shortcut: { flex: 1, minWidth: 0, minHeight: 68, gap: 5, paddingHorizontal: 5, paddingVertical: 9, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: 7 },
  shortcutText: { textAlign: 'center', fontSize: 12, lineHeight: 16, fontWeight: '700' },
  viewTabs: { flexDirection: 'row', gap: 22, borderBottomWidth: 1, marginTop: 14 },
  viewTab: { minHeight: 48, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2 },
  viewTabText: { fontSize: 15, fontWeight: '700' },
  counter: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  readoutWindow: { overflow: 'hidden' },
  section: { marginTop: 19 },
  sectionHeading: { minHeight: 43, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  sectionTitle: { flexShrink: 1, fontFamily: typeface.display, fontSize: 23, lineHeight: 29, letterSpacing: -0.7 },
  textAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionLabel: { fontSize: 13, fontWeight: '700' },
  dueRow: { minHeight: 72, borderWidth: 1, borderRadius: 5, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dueBody: { flex: 1, gap: 3 },
  dueDistance: { alignItems: 'flex-end' },
  distanceValue: { fontFamily: typeface.data, fontVariant: ['tabular-nums'], fontSize: 25, letterSpacing: -0.6 },
  dueTitle: { fontSize: 16, fontWeight: '600' },
  dueMeta: { fontSize: 13, lineHeight: 18 },
  spending: { borderTopWidth: 1, paddingTop: 12, paddingBottom: 10, gap: 12 },
  spendTotals: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 4 },
  metricLabel: { fontSize: 13, fontWeight: '500' },
  spendAmount: { fontFamily: typeface.display, fontVariant: ['tabular-nums'], fontSize: 33, letterSpacing: -0.8, marginTop: 1 },
  chart: { flexGrow: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  chartColumn: { alignItems: 'center', minWidth: 29, flex: 1 },
  barArea: { height: 70, borderBottomWidth: 1, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '48%', maxWidth: 23, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  chartMonth: { fontSize: 10, fontWeight: '600', marginTop: 5 },
  totalLine: { minHeight: 41, paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  total: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  empty: { marginTop: 20, gap: 14 },
  emptyCopy: { fontSize: 15, lineHeight: 22, paddingVertical: 9 },
  sample: { minHeight: 44, alignSelf: 'center', justifyContent: 'center' }
});
