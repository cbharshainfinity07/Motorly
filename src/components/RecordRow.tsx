import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Typography';
import { money, shortDate, typeface } from '../theme';
import { useThemeMode } from '../themeContext';
import { categories, VehicleRecord } from '../types';

const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'short' });

export function LedgerColumns() {
  const { colors } = useThemeMode();
  return (
    <View style={[styles.columns, { borderColor: colors.border }]}>
      <Text style={[styles.column, styles.date, { color: colors.muted }]}>Date</Text>
      <Text style={[styles.column, styles.entry, { color: colors.muted }]}>Entry</Text>
      <Text style={[styles.column, styles.amount, { color: colors.muted }]}>Cost</Text>
    </View>
  );
}

export function RecordRow({ item, onPress }: { item: VehicleRecord; onPress?: () => void }) {
  const { colors } = useThemeMode();
  const date = new Date(item.date);
  const category = categories.find(value => value.key === item.category)?.label ?? 'Entry';
  const amount = item.cost ? money(item.cost) : '—';
  const subtitle = [category, item.odometer !== null ? `${item.odometer.toLocaleString('en-IN')} km` : item.vendor]
    .filter(Boolean)
    .join(' · ');

  const content = (
    <>
      <View style={styles.date}>
        <Text style={[styles.day, { color: colors.text }]}>{date.getDate().toString().padStart(2, '0')}</Text>
        <Text style={[styles.month, { color: colors.muted }]}>{monthFormat.format(date)}</Text>
      </View>
      <View style={styles.entry}>
        <Text numberOfLines={2} style={[styles.title, { color: colors.text }]}>{item.title}</Text>
        <Text numberOfLines={1} style={[styles.meta, { color: colors.muted }]}>{subtitle}</Text>
      </View>
      <View style={styles.amount}>
        <Text style={[styles.cost, { color: item.cost ? colors.text : colors.muted }]}>{amount}</Text>
        {item.attachmentUri ? <Ionicons name="attach-outline" size={15} color={colors.muted} /> : null}
      </View>
    </>
  );

  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, ${shortDate(item.date)}, ${subtitle}${item.cost ? `, ${amount}` : ''}`}
      accessibilityHint="Shows record details"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.border, backgroundColor: pressed ? colors.surface2 : undefined },
      ]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>{content}</View>
  );
}

const styles = StyleSheet.create({
  columns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  column: { fontSize: 12, fontWeight: '600', letterSpacing: 0.2 },
  row: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  date: { width: 42, alignItems: 'flex-start' },
  day: { fontFamily: typeface.data, fontSize: 17, lineHeight: 22, fontVariant: ['tabular-nums'] },
  month: { fontSize: 12, lineHeight: 15 },
  entry: { flex: 1 },
  title: { fontSize: 16, lineHeight: 21, fontWeight: '600', letterSpacing: -0.27 },
  meta: { fontSize: 12, lineHeight: 16, marginTop: 2 },
  amount: { minWidth: 58, alignItems: 'flex-end', textAlign: 'right', gap: 3 },
  cost: { fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
