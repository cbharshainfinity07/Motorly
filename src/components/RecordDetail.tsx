import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import React, { useState } from 'react';
import { Alert, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDatabase } from '../data/DatabaseProvider';
import { attachmentExtension, getAttachmentUri } from '../services/attachments';
import { money, shortDate, typeface } from '../theme';
import { useThemeMode } from '../themeContext';
import { categories, VehicleRecord } from '../types';

type RecordDetailProps = {
  item: VehicleRecord;
  onClose: () => void;
  onDelete?: () => Promise<void>;
};

const fileTypes: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  gif: 'image/gif',
  txt: 'text/plain',
  csv: 'text/csv',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export function RecordDetail({ item: initialItem, onClose, onDelete }: RecordDetailProps) {
  const { colors, dark } = useThemeMode();
  const { records, attachRecordPhoto } = useDatabase();
  const item = records.find(record => record.id === initialItem.id) ?? initialItem;
  const [deleting, setDeleting] = useState(false);
  const [addingPhoto, setAddingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [previewError, setPreviewError] = useState(false);
  const category = categories.find(value => value.key === item.category)?.label ?? 'Entry';
  const attachment = getAttachmentUri(item.attachmentUri);
  const mimeType = attachment ? fileTypes[attachmentExtension(attachment)] : undefined;
  const isPhoto = mimeType?.startsWith('image/') || attachment?.startsWith('data:image/');
  const facts = [
    ['Date', shortDate(item.date)],
    ['Odometer', item.odometer === null ? '—' : `${item.odometer.toLocaleString('en-IN')} km`],
    ['Cost', money(item.cost)],
    ...(item.vendor ? [['Vendor', item.vendor]] : []),
  ];

  const openAttachment = async () => {
    try {
      const info = attachment ? await FileSystem.getInfoAsync(attachment) : null;
      if (!attachment || !info?.exists || info.isDirectory) {
        throw new Error('The original file is unavailable on this device.');
      }
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error('This device cannot open the file in another app.');
      }
      await Sharing.shareAsync(attachment, {
        dialogTitle: isPhoto ? 'Open photo' : 'Open attachment',
        mimeType: Platform.OS === 'android' ? mimeType ?? '*/*' : undefined,
      });
    } catch (error) {
      Alert.alert('Can’t open attachment', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const addBillPhoto = async () => {
    if (addingPhoto || deleting) return;
    setAddingPhoto(true);
    setPhotoError('');
    try {
      const choice = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      const uri = choice.assets?.[0]?.uri;
      if (uri) await attachRecordPhoto(item.id, uri);
    } catch {
      setPhotoError('Could not attach the bill photo. Try again.');
    } finally {
      setAddingPhoto(false);
    }
  };

  const confirmDelete = () => {
    if (!onDelete || deleting || addingPhoto) return;
    Alert.alert('Delete record?', item.title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await onDelete();
            onClose();
          } catch {
            setDeleting(false);
            Alert.alert('Can’t delete record', 'Please try again.');
          }
        },
      },
    ]);
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
        <ScrollView contentContainerStyle={styles.page}>
          <View style={[styles.toolbar, { borderBottomColor: colors.border }]}>
            <Text style={[styles.category, { color: colors.accent }]}>{category}</Text>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
              <Text style={[styles.action, { color: colors.text }]}>Done</Text>
            </Pressable>
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{item.title}</Text>
          <View style={[styles.facts, { borderTopColor: colors.border }]}>
            {facts.map(([label, value]) => (
              <View key={label} style={[styles.fact, { borderBottomColor: colors.border }]}>
                <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
                <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
              </View>
            ))}
          </View>
          {item.notes ? (
            <View style={styles.section}>
              <Text style={[styles.label, { color: colors.muted }]}>Notes</Text>
              <Text selectable style={[styles.notes, { color: colors.text }]}>{item.notes}</Text>
            </View>
          ) : null}
          {item.attachmentUri ? (
            <View style={styles.section}>
              <Text style={[styles.label, { color: colors.muted }]}>Attachment</Text>
              {attachment && isPhoto && !previewError ? (
                <Image
                  accessibilityLabel="Attached photo"
                  onError={() => setPreviewError(true)}
                  resizeMode="contain"
                  source={{ uri: attachment }}
                  style={[styles.photo, { backgroundColor: colors.surface2 }]}
                />
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={() => void openAttachment()}
                style={({ pressed }) => [
                  styles.attachment,
                  { borderColor: colors.border, backgroundColor: pressed ? colors.surface2 : colors.surface },
                ]}
              >
                <Ionicons name={isPhoto ? 'image-outline' : 'document-outline'} size={20} color={colors.accent} />
                <Text style={[styles.attachmentLabel, { color: colors.text }]}>
                  {isPhoto ? 'Open photo' : 'Open file'}
                </Text>
                <Ionicons name="open-outline" size={18} color={colors.muted} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.section}>
              <Pressable accessibilityRole="button" disabled={addingPhoto || deleting} onPress={() => void addBillPhoto()}
                style={[styles.attachment, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                <Ionicons name="image-outline" size={20} color={colors.accent} />
                <Text style={[styles.attachmentLabel, { color: colors.text }]}>
                  {addingPhoto ? 'Adding photo…' : 'Add bill photo'}
                </Text>
              </Pressable>
              {!!photoError && <Text accessibilityRole="alert" style={{ color: colors.warning }}>{photoError}</Text>}
            </View>
          )}
          {onDelete ? (
            <Pressable accessibilityRole="button" disabled={deleting || addingPhoto} onPress={confirmDelete} style={styles.delete}>
              <Text style={[styles.action, { color: dark ? '#F3A59A' : '#9F382B' }]}>
                {deleting ? 'Deleting…' : 'Delete record'}
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  page: { paddingHorizontal: 22, paddingBottom: 40, width: '100%', maxWidth: 620, alignSelf: 'center' },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  category: { fontFamily: typeface.data, fontSize: 12 },
  close: { minHeight: 48, justifyContent: 'center', paddingLeft: 14 },
  action: { fontSize: 15, fontWeight: '600' },
  title: { marginTop: 24, marginBottom: 23, fontFamily: typeface.display, fontSize: 36, letterSpacing: -0.65 },
  facts: { borderTopWidth: StyleSheet.hairlineWidth },
  fact: {
    minHeight: 49,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { fontSize: 13, fontWeight: '500' },
  value: { flexShrink: 1, textAlign: 'right', fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  section: { marginTop: 27, gap: 10 },
  notes: { fontSize: 16, lineHeight: 24 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 3 },
  attachment: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 3,
  },
  attachmentLabel: { flex: 1, fontSize: 15, fontWeight: '500' },
  delete: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: 24 },
});
