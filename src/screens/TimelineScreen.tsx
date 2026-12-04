import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RecordDetail } from '../components/RecordDetail';
import { LedgerColumns, RecordRow } from '../components/RecordRow';
import { useDatabase } from '../data/DatabaseProvider';
import { typeface } from '../theme';
import { useThemeMode } from '../themeContext';
import { VehicleRecord } from '../types';

const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'long' });
const calendarDateFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
const selectedDateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long' });
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const monthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const sameMonth = (first: Date, second: Date) =>
  first.getFullYear() === second.getFullYear() && first.getMonth() === second.getMonth();

function calendarWeeks(month: Date) {
  const year = month.getFullYear();
  const index = month.getMonth();
  const offset = (new Date(year, index, 1).getDay() + 6) % 7;
  const days = new Date(year, index + 1, 0).getDate();
  return Array.from({ length: Math.ceil((offset + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, column) => {
      const day = week * 7 + column - offset + 1;
      return day >= 1 && day <= days ? new Date(year, index, day) : null;
    }),
  );
}

export function TimelineScreen() {
  const { colors } = useThemeMode();
  const { vehicles, records, selectedVehicleId } = useDatabase();
  const vehicle = vehicles.find(item => item.id === selectedVehicleId);
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [activeRecord, setActiveRecord] = useState<VehicleRecord | null>(null);
  const today = new Date();
  const isCurrentMonth = sameMonth(month, today);
  const weeks = useMemo(() => calendarWeeks(month), [month]);
  const { monthRecords, dayRecords } = useMemo(() => {
    const monthRecords: VehicleRecord[] = [];
    const dayRecords = new Map<number, VehicleRecord[]>();
    for (const record of records) {
      if (record.vehicleId !== selectedVehicleId) continue;
      const date = new Date(record.date);
      if (!sameMonth(date, month)) continue;

      monthRecords.push(record);
      const day = date.getDate();
      const existing = dayRecords.get(day);
      if (existing) existing.push(record);
      else dayRecords.set(day, [record]);
    }
    return { monthRecords, dayRecords };
  }, [records, selectedVehicleId, month]);
  const displayed = selectedDay === null ? monthRecords : dayRecords.get(selectedDay) ?? [];
  const sectionTitle = selectedDay === null
    ? 'Monthly log'
    : selectedDateFormat.format(new Date(month.getFullYear(), month.getMonth(), selectedDay));

  const shift = (offset: number) => {
    setMonth(current => new Date(current.getFullYear(), current.getMonth() + offset, 1));
    setSelectedDay(null);
  };
  const goToToday = () => {
    setMonth(monthStart(today));
    setSelectedDay(today.getDate());
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View style={styles.pageHeading}>
          <View style={styles.headingGroup}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Timeline</Text>
            {vehicle ? (
              <Text style={[styles.vehicle, { color: colors.muted }]} numberOfLines={1}>
                {vehicle.year} {vehicle.make} {vehicle.model}
              </Text>
            ) : null}
          </View>
          <Pressable accessibilityRole="button" onPress={goToToday} style={({ pressed }) => [
            styles.todayButton,
            { borderColor: colors.border, backgroundColor: pressed ? colors.surface2 : undefined },
          ]}>
            <Text style={[styles.controlText, { color: colors.accent }]}>Today</Text>
          </Pressable>
        </View>
        <View style={[styles.calendar, { borderColor: colors.border }]}>
          <View style={[styles.monthHeader, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.monthTitle}>
              <Text style={[styles.month, { color: colors.text }]}>{monthFormat.format(month)}</Text>
              <Text style={[styles.year, { color: colors.muted }]}>{month.getFullYear()}</Text>
            </View>
            <View style={styles.arrows}>
              {[-1, 1].map(offset => (
                <Pressable
                  key={offset}
                  accessibilityRole="button"
                  accessibilityLabel={offset < 0 ? 'Previous month' : 'Next month'}
                  onPress={() => shift(offset)}
                  style={({ pressed }) => [
                    styles.arrow,
                    { borderColor: colors.border, backgroundColor: pressed ? colors.surface2 : undefined },
                  ]}
                >
                  <Ionicons name={offset < 0 ? 'chevron-back' : 'chevron-forward'} size={19} color={colors.text} />
                </Pressable>
              ))}
            </View>
          </View>
          <View style={[styles.week, { borderColor: colors.border }]}>
            {weekdays.map(day => <Text key={day} style={[styles.weekday, { color: colors.muted }]}>{day}</Text>)}
          </View>
          {weeks.map((week, row) => (
            <View key={row} style={[styles.week, { borderColor: colors.border }]}>
              {week.map((date, column) => {
                const division = { borderColor: colors.border, borderRightWidth: column === 6 ? 0 : StyleSheet.hairlineWidth };
                if (!date) {
                  return <View key={column} style={[styles.cell, division, { backgroundColor: colors.surface }]} />;
                }
                const day = date.getDate();
                const count = dayRecords.get(day)?.length ?? 0;
                const selected = selectedDay === day;
                const current = isCurrentMonth && today.getDate() === day;
                return (
                  <Pressable
                    key={column}
                    accessibilityRole="button"
                    accessibilityLabel={`${calendarDateFormat.format(date)}${count ? `, ${count} ${count === 1 ? 'entry' : 'entries'}` : ''}${current ? ', today' : ''}`}
                    accessibilityState={{ selected }}
                    onPress={() => setSelectedDay(value => value === day ? null : day)}
                    style={({ pressed }) => [
                      styles.cell,
                      division,
                      { backgroundColor: selected ? colors.accent : pressed ? colors.surface2 : colors.bg },
                    ]}
                  >
                    <Text style={[
                      styles.day,
                      { color: selected ? colors.onAccent : current ? colors.accent : colors.text },
                      current && styles.currentDay,
                    ]}>{day}</Text>
                    {count ? (
                      <View style={[styles.mark, { backgroundColor: selected ? colors.onAccent : colors.accent }]} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <View style={styles.logHeading}>
          <View style={styles.headingGroup}>
            <Text accessibilityRole="header" style={[styles.logTitle, { color: colors.text }]}>{sectionTitle}</Text>
            <Text style={[styles.count, { color: colors.muted }]}>
              {displayed.length} {displayed.length === 1 ? 'entry' : 'entries'}
            </Text>
          </View>
          {selectedDay !== null ? (
            <Pressable accessibilityRole="button" onPress={() => setSelectedDay(null)} hitSlop={6} style={styles.reset}>
              <Text style={[styles.controlText, { color: colors.accent }]}>Show month</Text>
            </Pressable>
          ) : null}
        </View>
        <LedgerColumns />
        {displayed.map(item => <RecordRow key={item.id} item={item} onPress={() => setActiveRecord(item)} />)}
        {displayed.length === 0 ? (
          <Text style={[styles.empty, { color: colors.muted, borderColor: colors.border }]}>
            {selectedDay === null ? 'No entries this month.' : 'No entries on this date.'}
          </Text>
        ) : null}
      </ScrollView>
      {activeRecord ? <RecordDetail item={activeRecord} onClose={() => setActiveRecord(null)} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  page: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 13, paddingBottom: 112 },
  pageHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 25 },
  headingGroup: { flex: 1 },
  title: { fontFamily: typeface.display, fontSize: 48, letterSpacing: -1.15 },
  vehicle: { fontSize: 14, marginTop: 4 },
  todayButton: {
    minHeight: 44,
    minWidth: 69,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 4,
  },
  controlText: { fontSize: 13, fontWeight: '700' },
  calendar: { borderWidth: StyleSheet.hairlineWidth, borderTopWidth: 1, borderBottomWidth: 0 },
  monthHeader: {
    minHeight: 63,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monthTitle: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 },
  month: { fontFamily: typeface.display, fontSize: 25, letterSpacing: -0.45 },
  year: { fontFamily: typeface.data, fontSize: 12 },
  arrows: { flexDirection: 'row' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderLeftWidth: StyleSheet.hairlineWidth },
  week: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  weekday: { flex: 1, paddingVertical: 9, textAlign: 'center', fontSize: 11, fontWeight: '600' },
  cell: { flex: 1, minHeight: 43, justifyContent: 'center', alignItems: 'center' },
  day: { fontFamily: typeface.data, fontSize: 14, fontVariant: ['tabular-nums'] },
  currentDay: { fontWeight: '700', textDecorationLine: 'underline' },
  mark: { position: 'absolute', bottom: 5, width: 11, height: 2 },
  logHeading: { flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'space-between', marginTop: 26, marginBottom: 11 },
  logTitle: { fontFamily: typeface.display, fontSize: 25, letterSpacing: -0.4 },
  count: { fontSize: 13, marginTop: 2 },
  reset: { minHeight: 44, justifyContent: 'center' },
  empty: { fontSize: 14, paddingVertical: 20, borderBottomWidth: StyleSheet.hairlineWidth },
});
