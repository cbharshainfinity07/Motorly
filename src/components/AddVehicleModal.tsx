import React, { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Typography';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDatabase } from '../data/DatabaseProvider';
import { getAttachmentUri } from '../services/attachments';
import { typeface } from '../theme';
import { useThemeMode } from '../themeContext';
import { NewVehicle, Vehicle } from '../types';
import { Field, PrimaryButton } from './UI';

type VehicleFields = Record<keyof NewVehicle, string>;

const emptyFields: VehicleFields = {
  name: '', make: '', model: '', year: '', registration: '', odometer: '', fuelType: ''
};

function toFields(vehicle?: Vehicle): VehicleFields {
  if (!vehicle) return emptyFields;
  return {
    name: vehicle.name,
    make: vehicle.make,
    model: vehicle.model,
    year: String(vehicle.year),
    registration: vehicle.registration,
    odometer: String(vehicle.odometer),
    fuelType: vehicle.fuelType
  };
}

export function AddVehicleModal({ visible, onClose, vehicle, odometerOnly = false }: {
  visible: boolean;
  onClose: () => void;
  vehicle?: Vehicle;
  odometerOnly?: boolean;
}) {
  const { colors } = useThemeMode();
  const { addVehicle, updateVehicle, removeVehicle, records } = useDatabase();
  const [fields, setFields] = useState(() => toFields(vehicle));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>();
  const [picking, setPicking] = useState(false);
  const savedPhoto = records.find(record => record.id === vehicle?.photoRecordId && record.vehicleId === vehicle?.id);
  const photoPreview = photo === undefined ? getAttachmentUri(savedPhoto?.attachmentUri ?? null) : photo;

  useEffect(() => {
    if (visible) setFields(toFields(vehicle));
    setPhoto(undefined);
    setError(null);
  }, [visible, vehicle]);

  const setField = (name: keyof VehicleFields) => (value: string) => {
    setFields(current => ({ ...current, [name]: value }));
  };

  const close = () => {
    if (!saving && !picking) onClose();
  };

  const choosePhoto = async () => {
    setPicking(true);
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      const uri = result.assets?.[0]?.uri;
      if (uri) setPhoto(uri);
    } catch {
      setError('Could not open your photos. Try again.');
    } finally {
      setPicking(false);
    }
  };

  const save = async () => {
    if (saving || picking) return;
    setError(null);
    const make = fields.make.trim();
    const model = fields.model.trim();
    if (!make || !model) {
      setError('Enter the make and model.');
      return;
    }
    const year = Number(fields.year.trim());
    const latestYear = new Date().getFullYear() + 1;
    if (!/^\d{4}$/.test(fields.year.trim()) || year < 1800 || year > latestYear) {
      setError('Enter a valid four-digit model year.');
      return;
    }
    const enteredOdometer = fields.odometer.trim();
    const odometer = Number(enteredOdometer);
    if ((odometerOnly && !enteredOdometer) || (enteredOdometer && !/^\d+(?:\.\d{1,2})?$/.test(enteredOdometer)) || odometer > Number.MAX_SAFE_INTEGER) {
      setError('Enter a valid odometer reading in kilometres.');
      return;
    }
    const data = {
      name: fields.name.trim() || `${make} ${model}`,
      make,
      model,
      year,
      registration: fields.registration.trim().toUpperCase(),
      odometer: enteredOdometer ? odometer : vehicle?.odometer ?? 0,
      fuelType: fields.fuelType.trim() || 'Unknown'
    };

    setSaving(true);
    try {
      if (vehicle) {
        await updateVehicle(vehicle.id, data, odometerOnly ? undefined : photo);
      } else {
        await addVehicle(data, photo ?? undefined);
      }
      onClose();
    } catch {
      setError('Could not save the vehicle. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const confirmRemoval = () => {
    if (!vehicle || saving) return;
    Alert.alert('Delete this vehicle?', 'Its entries, reminders, and attachments will be deleted from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete vehicle',
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          try {
            await removeVehicle(vehicle.id);
            onClose();
          } catch {
            setError('Could not delete the vehicle. Try again.');
          } finally {
            setSaving(false);
          }
        }
      }
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top', 'bottom', 'left', 'right']}>
        <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.page}>
            <View style={[styles.header, { borderColor: colors.border }]}>
              <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>{odometerOnly ? 'Update mileage' : vehicle ? 'Edit vehicle' : 'Add vehicle'}</Text>
              <Pressable accessibilityRole="button" onPress={close} disabled={saving} style={styles.cancel}>
                <Text style={[styles.cancelText, { color: colors.accent }]}>Cancel</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {!odometerOnly && <>
              <View style={styles.photoRow}>
                <Pressable accessibilityRole="button" accessibilityLabel={photoPreview ? 'Change car photo' : 'Add car photo'}
                  disabled={saving || picking} onPress={() => void choosePhoto()} style={[styles.photoButton, { borderColor: colors.border, backgroundColor: colors.surface }]}>
                  {photoPreview ? <Image source={{ uri: photoPreview }} style={styles.photo} /> :
                    <Ionicons name="camera-outline" size={26} color={colors.accent} />}
                </Pressable>
                <View style={styles.column}>
                  <Pressable accessibilityRole="button" disabled={saving || picking} onPress={() => void choosePhoto()} style={styles.cancel}>
                    <Text style={[styles.cancelText, { color: colors.accent }]}>{photoPreview ? 'Change photo' : 'Add car photo'}</Text>
                  </Pressable>
                  {photoPreview && <Pressable accessibilityRole="button" disabled={saving || picking} onPress={() => setPhoto(null)} style={styles.cancel}>
                    <Text style={[styles.cancelText, { color: colors.warning }]}>Remove photo</Text>
                  </Pressable>}
                </View>
              </View>
              <View style={styles.pair}>
                <View style={styles.column}>
                  <Field label="Make" value={fields.make} onChangeText={setField('make')} placeholder="e.g. Toyota" maxLength={40} />
                </View>
                <View style={styles.column}>
                  <Field label="Model" value={fields.model} onChangeText={setField('model')} placeholder="e.g. Corolla" maxLength={60} />
                </View>
              </View>
              <View style={styles.pair}>
                <View style={styles.column}>
                  <Field label="Model year" value={fields.year} onChangeText={setField('year')} keyboardType="number-pad" placeholder="YYYY" maxLength={4} />
                </View>
                <View style={styles.column}>
                  <Field label="Fuel type" value={fields.fuelType} onChangeText={setField('fuelType')} placeholder="Petrol, diesel, electric…" maxLength={32} />
                </View>
              </View>
              <Field label="Garage name" value={fields.name} onChangeText={setField('name')} placeholder="Optional nickname" maxLength={60} />
              <View style={[styles.section, { borderColor: colors.border }]}>
                <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.text }]}>Registration & mileage</Text>
              </View>
              <Field label="Registration plate" value={fields.registration} onChangeText={setField('registration')} autoCapitalize="characters" autoCorrect={false} placeholder="Optional" maxLength={24} />
              </>}
              <Field label="Current odometer (km)" value={fields.odometer} onChangeText={setField('odometer')} keyboardType="decimal-pad" placeholder="0" selectTextOnFocus={odometerOnly} />
              {vehicle && !odometerOnly && (
                <Pressable accessibilityRole="button" disabled={saving} onPress={confirmRemoval} style={styles.cancel}>
                  <Text style={[styles.cancelText, { color: colors.warning }]}>Delete vehicle</Text>
                </Pressable>
              )}
            </ScrollView>
            <View style={[styles.footer, { borderColor: colors.border }]}>
              {error ? <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.warning }]}>{error}</Text> : null}
              <PrimaryButton label={saving ? 'Saving…' : vehicle ? 'Save changes' : 'Add vehicle'} onPress={() => void save()} disabled={saving || picking} />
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
  header: { paddingTop: 12, paddingBottom: 17, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 16 },
  heading: { flex: 1, fontFamily: typeface.display, fontSize: 37, fontWeight: '700', letterSpacing: -1.2 },
  cancel: { minHeight: 44, justifyContent: 'center' },
  cancelText: { fontSize: 15, fontWeight: '600' },
  form: { paddingTop: 24, paddingBottom: 24, gap: 19 },
  pair: { flexDirection: 'row', gap: 16 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photoButton: { width: 104, height: 84, borderWidth: 1, borderRadius: 6, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  photo: { width: '100%', height: '100%' },
  column: { flex: 1, minWidth: 0 },
  section: { marginTop: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
  sectionTitle: { fontSize: 17, fontWeight: '600' },
  footer: { paddingTop: 12, paddingBottom: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 9 },
  error: { fontSize: 14, lineHeight: 19, fontWeight: '600' }
});
