import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../components/Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RecordDetail } from '../components/RecordDetail';
import { LedgerColumns, RecordRow } from '../components/RecordRow';
import { useDatabase } from '../data/DatabaseProvider';
import { money, typeface } from '../theme';
import { useThemeMode } from '../themeContext';
import { categories, RecordCategory, VehicleRecord } from '../types';

type Filter = RecordCategory | 'all';
const filters: { key: Filter; label: string }[] = [{ key: 'all', label: 'All categories' }, ...categories];

export function RecordsScreen() {
  const { colors } = useThemeMode();
  const { vehicles, records, selectedVehicleId, removeRecord } = useDatabase();
  const vehicle = vehicles.find(item => item.id === selectedVehicleId);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [activeRecord, setActiveRecord] = useState<VehicleRecord | null>(null);
  const search = query.trim().toLowerCase();
  const items = useMemo(() => records.filter(item => {
    if (item.vehicleId !== selectedVehicleId || (filter !== 'all' && item.category !== filter)) return false;
    if (!search) return true;

    const category = categories.find(value => value.key === item.category)?.label;
    return [item.title, item.vendor, item.notes, category].filter(Boolean).join(' ').toLowerCase().includes(search);
  }), [records, selectedVehicleId, filter, search]);
  const total = items.reduce((sum, item) => sum + item.cost, 0);
  const filterLabel = filters.find(item => item.key === filter)?.label;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <FlatList
        contentContainerStyle={styles.page}
        data={items}
        keyExtractor={item => String(item.id)}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => <RecordRow item={item} onPress={() => setActiveRecord(item)} />}
        ListHeaderComponent={(
          <>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Records</Text>
              {vehicle ? (
                <Text style={[styles.vehicle, { color: colors.muted }]} numberOfLines={1}>
                  {vehicle.year} {vehicle.make} {vehicle.model}
                </Text>
              ) : null}
            </View>
            <View style={styles.tools}>
              <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                <Ionicons name="search-outline" size={19} color={colors.muted} />
                <TextInput
                  accessibilityLabel="Search records"
                  autoCapitalize="none"
                  autoCorrect={false}
                  clearButtonMode="never"
                  onChangeText={setQuery}
                  placeholder="Search records"
                  placeholderTextColor={colors.muted}
                  returnKeyType="search"
                  style={[styles.input, { color: colors.text }]}
                  value={query}
                />
                {query ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} style={styles.clear}>
                    <Ionicons name="close" size={19} color={colors.text} />
                  </Pressable>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Filter by category, ${filterLabel}`}
                accessibilityState={{ expanded: filterOpen }}
                onPress={() => setFilterOpen(value => !value)}
                style={({ pressed }) => [
                  styles.filterToggle,
                  {
                    borderColor: filterOpen || filter !== 'all' ? colors.accent : colors.border,
                    backgroundColor: pressed || filterOpen ? colors.surface2 : colors.surface,
                  },
                ]}
              >
                <Ionicons name="options-outline" size={20} color={filterOpen || filter !== 'all' ? colors.accent : colors.text} />
              </Pressable>
            </View>
            {filterOpen ? (
              <View style={[styles.filterItems, { borderColor: colors.border }]}>
                {filters.map(item => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityState={{ selected: filter === item.key }}
                    onPress={() => { setFilter(item.key); setFilterOpen(false); }}
                    style={({ pressed }) => [
                      styles.filterItem,
                      { borderColor: colors.border, backgroundColor: pressed ? colors.surface2 : undefined },
                    ]}
                  >
                    <Text style={[styles.filterLabel, { color: filter === item.key ? colors.accent : colors.text }]}>
                      {item.label}
                    </Text>
                    {filter === item.key ? <Ionicons name="checkmark" size={17} color={colors.accent} /> : null}
                  </Pressable>
                ))}
              </View>
            ) : null}
            <View style={styles.summary}>
              <Text style={[styles.summaryText, { color: colors.muted }]}>
                {items.length} {items.length === 1 ? 'entry' : 'entries'}{filter === 'all' ? '' : ` · ${filterLabel}`}
              </Text>
              <Text accessibilityLabel={`Total cost ${money(total)}`} style={[styles.total, { color: colors.text }]}>{money(total)}</Text>
            </View>
            <LedgerColumns />
          </>
        )}
        ListEmptyComponent={(
          <View style={[styles.empty, { borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {search || filter !== 'all' ? 'No matching entries' : 'No records yet'}
            </Text>
            <Text style={[styles.emptyBody, { color: colors.muted }]}>
              {search || filter !== 'all' ? 'Change your search or filter.' : 'Use Add to log an entry for this vehicle.'}
            </Text>
          </View>
        )}
      />
      {activeRecord ? (
        <RecordDetail item={activeRecord} onClose={() => setActiveRecord(null)} onDelete={() => removeRecord(activeRecord.id)} />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  page: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 13, paddingBottom: 112 },
  heading: { marginBottom: 25 },
  title: { fontFamily: typeface.display, fontSize: 48, letterSpacing: -1.15 },
  vehicle: { fontSize: 14, marginTop: 4 },
  tools: { flexDirection: 'row', gap: 8 },
  search: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 12,
    paddingRight: 3,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 4,
  },
  input: { flex: 1, paddingHorizontal: 0, paddingVertical: 10, fontSize: 16 },
  clear: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  filterToggle: {
    width: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 4,
  },
  filterItems: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
  },
  filterItem: {
    width: '50%',
    minHeight: 44,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  filterLabel: { fontSize: 14, fontWeight: '500' },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 28, marginBottom: 9, gap: 8 },
  summaryText: { fontSize: 14 },
  total: { fontFamily: typeface.data, fontSize: 15, fontVariant: ['tabular-nums'] },
  empty: { paddingVertical: 24, borderBottomWidth: StyleSheet.hairlineWidth, gap: 4 },
  emptyTitle: { fontSize: 16, fontWeight: '600' },
  emptyBody: { fontSize: 14, lineHeight: 20 },
});
