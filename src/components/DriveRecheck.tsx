import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import { AppState, Image, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Text } from './Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDatabase } from '../data/DatabaseProvider';
import { outcomes, recheckDue } from '../rechecks';
import { getAttachmentUri } from '../services/attachments';
import { shortDate, typeface } from '../theme';
import { useThemeMode } from '../themeContext';
import type { Vehicle } from '../types';
import { Field, IconButton, PrimaryButton } from './UI';

export function DriveRecheck({ vehicle }: { vehicle: Vehicle }) {
  const { colors } = useThemeMode();
  const { records, rechecks, addRecheck, addRecheckPhoto, logRecheck, setRecheckClosed } = useDatabase();
  const [screen, setScreen] = useState<'list' | 'new' | number | null>(null);
  const [symptom, setSymptom] = useState('');
  const [conditions, setConditions] = useState('');
  const [note, setNote] = useState('');
  const [draftPhoto, setDraftPhoto] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const update = () => setNow(Date.now());
    const subscription = AppState.addEventListener('change', update);
    const timer = setInterval(update, 60000);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, []);

  const items = rechecks.filter(item => item.vehicleId === vehicle.id);
  const ready = items.filter(item => recheckDue(item, records, now));
  const current = ready[0] ?? items.find(item => !item.closed);
  const selected = items.find(item => item.id === screen);
  const photoRecord = records.find(record => record.id === selected?.photoRecordId && record.vehicleId === vehicle.id);
  const savedPhoto = getAttachmentUri(photoRecord?.attachmentUri ?? null);

  function open(next: typeof screen) {
    setMessage('');
    setNote('');
    setScreen(next);
  }

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      await action();
      setNow(Date.now());
    } catch {
      setMessage('Couldn’t complete that action. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function start() {
    setSymptom('');
    setConditions('');
    setDraftPhoto(undefined);
    open('new');
  }

  function choosePhoto(id?: number) {
    void run(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      const uri = result.assets?.[0]?.uri;
      if (!uri) return;
      if (id === undefined) setDraftPhoto(uri);
      else await addRecheckPhoto(id, uri);
    });
  }

  function renderPhoto(uri: string, label: string) {
    return <Image accessible accessibilityLabel={label} source={{ uri }} resizeMode="contain"
      style={[styles.photo, { backgroundColor: colors.surface2 }]} />;
  }

  const meta = (text: string, warning = false) => (
    <Text style={[styles.meta, { color: warning ? colors.warning : colors.muted }]}>{text}</Text>
  );
  const title = (text: string) => <Text style={[styles.title, { color: colors.text }]}>{text}</Text>;
  const condition = (text: string) => <Text style={[styles.body, { color: colors.text }]}>{text}</Text>;
  const line = { borderColor: colors.border };

  return (
    <View style={styles.section}>
      <View style={styles.heading}>
        {title('Drive Recheck')}
        {items.length > 0 && <IconButton icon="list-outline" label="View drive rechecks" onPress={() => open('list')} />}
      </View>
      <Pressable accessibilityRole="button" onPress={() => current ? open(current.id) : start()}
        style={({ pressed }) => [styles.ticket, line, { backgroundColor: pressed ? colors.surface2 : 'transparent' }]}>
        <Ionicons name={current ? 'repeat-outline' : 'add-outline'} size={22} color={colors.accent} />
        <View style={styles.grow}>
          {current && meta(ready.length ? 'READY TO RECHECK' : 'WATCHING', !!ready.length)}
          <Text style={[styles.ticketTitle, { color: colors.text }]}>{current?.symptom ?? 'Notice something on a drive?'}</Text>
          {meta(current ? current.conditions || 'Open observation' : 'Save it while it’s fresh.')}
        </View>
        <Ionicons name="chevron-forward" size={17} color={colors.muted} />
      </Pressable>

      <Modal visible={screen !== null} animationType="slide" onRequestClose={() => { if (!busy) open(null); }}>
        <SafeAreaView style={[styles.grow, { backgroundColor: colors.bg }]}>
          <View style={[styles.toolbar, line]}>
            {title(screen === 'new' ? 'New observation' : 'Drive Recheck')}
            <IconButton icon="close-outline" label="Close drive recheck" onPress={() => !busy && open(null)} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {screen === 'new' ? (
              <>
                <Field label="What did you notice?" placeholder="Dent on the left rear door" value={symptom} onChangeText={setSymptom} maxLength={100} />
                <Field label="Where or when did you notice it? (optional)" placeholder="Below the door handle" value={conditions} onChangeText={setConditions} maxLength={240} multiline />
                {draftPhoto ? (
                  <>
                    {renderPhoto(draftPhoto, 'Selected problem photo')}
                    <PrimaryButton label="Remove selected photo" icon="trash-outline" disabled={busy} onPress={() => setDraftPhoto(undefined)} />
                  </>
                ) : <PrimaryButton label="Add photo" icon="image-outline" disabled={busy} onPress={() => choosePhoto()} />}
                {meta('Motorly brings this back after your next logged fill-up or in seven days.')}
                <PrimaryButton label="Save observation" disabled={busy || !symptom.trim()} onPress={() => void run(async () => {
                  await addRecheck({ vehicleId: vehicle.id, symptom: symptom.trim(), conditions: conditions.trim(), date: new Date().toISOString(), odometer: vehicle.odometer }, draftPhoto);
                  setDraftPhoto(undefined);
                  open('list');
                })} />
              </>
            ) : selected ? (
              <>
                {meta(selected.closed ? 'CLOSED' : recheckDue(selected, records, now) ? 'READY TO RECHECK' : 'WATCHING')}
                {title(selected.symptom)}
                {!!selected.conditions && condition(selected.conditions)}
                {meta(`First noticed ${shortDate(selected.date)} · ${selected.odometer.toLocaleString()} km`)}
                {savedPhoto ? renderPhoto(savedPhoto, `Photo of ${selected.symptom}`) :
                  <PrimaryButton label="Add photo" icon="image-outline" disabled={busy} onPress={() => choosePhoto(selected.id)} />}
                {!selected.closed && (
                  <View style={[styles.outcomes, line]}>
                    {condition('What happened on your next drive?')}
                    <Field label="What changed? (optional)" value={note} onChangeText={setNote} maxLength={240} />
                    {outcomes.map(outcome => (
                      <PrimaryButton key={outcome} label={outcome} disabled={busy} onPress={() => void run(async () => {
                        await logRecheck(selected.id, { date: new Date().toISOString(), odometer: vehicle.odometer, outcome, note: note.trim() });
                        setNote('');
                      })} />
                    ))}
                  </View>
                )}
                {[...selected.events].reverse().map((event, index) => (
                  <View key={index} style={[styles.entry, line]}>
                    {meta(`${shortDate(event.date)} · ${event.odometer.toLocaleString()} km`)}
                    {condition(event.outcome)}
                    {!!event.note && meta(event.note)}
                  </View>
                ))}
                <PrimaryButton label={Platform.OS === 'web' ? 'Copy mechanic notes' : 'Share mechanic notes'} icon="share-outline" disabled={busy} onPress={() => void run(async () => {
                  const summary = [
                    `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
                    selected.symptom, ...(selected.conditions ? [`Where or when: ${selected.conditions}`] : []),
                    `First noticed: ${shortDate(selected.date)} at ${selected.odometer.toLocaleString()} km`,
                    ...selected.events.map(event => `${shortDate(event.date)} · ${event.odometer.toLocaleString()} km · ${event.outcome}${event.note ? ` · ${event.note}` : ''}`)
                  ].join('\n');
                  if (Platform.OS === 'web') {
                    await navigator.clipboard.writeText(summary);
                    setMessage('Mechanic notes copied.');
                  } else {
                    await Share.share({ message: summary });
                  }
                })} />
                <PrimaryButton label={selected.closed ? 'Reopen observation' : 'Close observation'} disabled={busy} onPress={() => void run(() => setRecheckClosed(selected.id, !selected.closed))} />
                <PrimaryButton label="All observations" disabled={busy} onPress={() => open('list')} />
              </>
            ) : (
              <>
                <PrimaryButton label="New observation" icon="add" onPress={start} />
                {[...items].sort((a, b) => Number(a.closed) - Number(b.closed) || Number(recheckDue(b, records, now)) - Number(recheckDue(a, records, now))).map(item => (
                  <Pressable key={item.id} accessibilityRole="button" onPress={() => open(item.id)} style={[styles.entry, line]}>
                    {condition(item.symptom)}
                    {meta(item.closed ? 'Closed' : recheckDue(item, records, now) ? 'Ready to recheck' : item.conditions || 'Watching')}
                  </Pressable>
                ))}
              </>
            )}
            {!!message && <Text accessibilityRole="alert" style={{ color: colors.text }}>{message}</Text>}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 9 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  title: { fontFamily: typeface.display, fontSize: 25 },
  grow: { flex: 1 },
  ticket: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1 },
  ticketTitle: { fontWeight: '700', fontSize: 16, marginVertical: 3 },
  meta: { fontSize: 13, lineHeight: 18 },
  body: { fontSize: 16, lineHeight: 22 },
  toolbar: { paddingHorizontal: 22, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  content: { padding: 22, gap: 14, paddingBottom: 40 },
  outcomes: { borderTopWidth: 1, paddingTop: 14, gap: 8 },
  entry: { paddingVertical: 12, gap: 3, borderBottomWidth: 1 },
  photo: { width: '100%', height: 240, borderRadius: 6 }
});
