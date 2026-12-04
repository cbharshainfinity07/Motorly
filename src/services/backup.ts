import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { categories, Reminder, Vehicle, VehicleRecord } from '../types';
import { outcomes, Recheck } from '../rechecks';
import { attachmentExtension, getAttachmentUri, persistAttachment, removeLocalAttachment, writeBackupAttachment } from './attachments';

type BackupAttachment = {
  recordId: number;
  extension: string;
  size: number;
  md5?: string;
  data: string;
};

export type BackupPayload = {
  version: 1;
  exportedAt: string;
  vehicles: Vehicle[];
  records: VehicleRecord[];
  reminders: Reminder[];
  rechecks?: Recheck[];
  attachments?: BackupAttachment[];
};

const maxAttachmentBytes = 32 * 1024 * 1024;
const maxBackupBytes = 48 * 1024 * 1024;
const jsonType = 'application/json';
const categoryKeys = new Set<string>(categories.map(category => category.key));

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isText = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isInteger = (value: unknown): value is number => isNumber(value) && Number.isSafeInteger(value);
const isId = (value: unknown): value is number => isInteger(value) && value > 0;
const isDate = (value: unknown): value is string => isText(value) && Number.isFinite(Date.parse(value));
const optionalText = (value: unknown) => value === null || isText(value);
const optionalDate = (value: unknown) => value === null || isDate(value);
const optionalNumber = (value: unknown) => value === null || isNumber(value);

function isVehicle(row: unknown): row is Vehicle {
  return isObject(row) && isId(row.id) && isText(row.name) && isText(row.make) && isText(row.model)
    && isInteger(row.year) && isText(row.registration) && isNumber(row.odometer) && isText(row.fuelType)
    && isDate(row.createdAt) && (row.photoRecordId == null || isId(row.photoRecordId));
}

function isRecord(row: unknown): row is VehicleRecord {
  return isObject(row) && isId(row.id) && isId(row.vehicleId) && isText(row.category) && categoryKeys.has(row.category)
    && isText(row.title) && isDate(row.date) && optionalNumber(row.odometer) && isNumber(row.cost)
    && optionalText(row.vendor) && optionalText(row.notes) && optionalText(row.attachmentUri) && isDate(row.createdAt);
}

function isReminder(row: unknown): row is Reminder {
  return isObject(row) && isId(row.id) && isId(row.vehicleId) && isText(row.title)
    && optionalDate(row.dueDate) && optionalNumber(row.dueOdometer) && (row.enabled === 0 || row.enabled === 1)
    && optionalText(row.notificationId);
}

function isRecheck(row: unknown): row is Recheck {
  return isObject(row) && isId(row.id) && isId(row.vehicleId) && isText(row.symptom) && isText(row.conditions)
    && (row.photoRecordId === undefined || isId(row.photoRecordId))
    && isDate(row.date) && isNumber(row.odometer) && row.odometer >= 0 && typeof row.closed === 'boolean'
    && Array.isArray(row.events) && row.events.every(event =>
      isObject(event) && isDate(event.date) && isNumber(event.odometer) && event.odometer >= 0
      && outcomes.some(outcome => outcome === event.outcome) && isText(event.note));
}

function validBase64(data: string, size: number) {
  if (data.length !== Math.ceil(size / 3) * 4) return false;
  const padding = (3 - size % 3) % 3;
  return data.endsWith('='.repeat(padding)) && !/[^A-Za-z0-9+/]/.test(data.slice(0, data.length - padding));
}

function isAttachment(row: unknown): row is BackupAttachment {
  return isObject(row) && isId(row.recordId) && isText(row.extension) && /^[a-z0-9]{1,12}$/.test(row.extension)
    && isInteger(row.size) && row.size >= 0 && row.size <= maxAttachmentBytes
    && (row.md5 === undefined || (isText(row.md5) && /^[a-f0-9]{32}$/i.test(row.md5)))
    && isText(row.data) && validBase64(row.data, row.size);
}

function uniqueIds(rows: { id: number }[]) {
  const ids = new Set(rows.map(row => row.id));
  if (ids.size !== rows.length) throw new Error('The backup has duplicate identifiers.');
  return ids;
}

export function validateBackup(value: unknown): BackupPayload {
  if (!isObject(value) || value.version !== 1 || !isDate(value.exportedAt)
    || !Array.isArray(value.vehicles) || !value.vehicles.every(isVehicle)
    || !Array.isArray(value.records) || !value.records.every(isRecord)
    || !Array.isArray(value.reminders) || !value.reminders.every(isReminder)) {
    throw new Error('This is not a valid Motorly backup.');
  }

  const vehicleIds = uniqueIds(value.vehicles);
  const recordIds = uniqueIds(value.records);
  uniqueIds(value.reminders);
  const rechecks = value.rechecks;
  if (rechecks !== undefined && (!Array.isArray(rechecks) || !rechecks.every(isRecheck))) {
    throw new Error('The backup contains an invalid drive recheck.');
  }
  uniqueIds(rechecks ?? []);
  if ([...value.records, ...value.reminders, ...(rechecks ?? [])].some(row => !vehicleIds.has(row.vehicleId))) {
    throw new Error('The backup contains entries for a missing vehicle.');
  }

  const attachments = value.attachments;
  if (attachments !== undefined) {
    if (!Array.isArray(attachments) || !attachments.every(isAttachment)) {
      throw new Error('The backup contains an invalid attachment.');
    }
    const attachmentIds = new Set(attachments.map(item => item.recordId));
    if (attachmentIds.size !== attachments.length || attachments.some(item => !recordIds.has(item.recordId))) {
      throw new Error('The backup contains attachments without a unique matching record.');
    }
    if (attachments.reduce((sum, item) => sum + item.size, 0) > maxAttachmentBytes) {
      throw new Error('This backup exceeds the 32 MB attachment limit.');
    }
  }

  return {
    version: 1,
    exportedAt: value.exportedAt,
    vehicles: value.vehicles,
    records: value.records,
    reminders: value.reminders,
    rechecks,
    attachments,
  };
}

async function prepareAttachments(records: VehicleRecord[]) {
  const files: { recordId: number; uri: string; size: number }[] = [];
  let bytes = 0;
  for (const record of records) {
    if (!record.attachmentUri) continue;
    const uri = getAttachmentUri(record.attachmentUri);
    const info = uri ? await FileSystem.getInfoAsync(uri) : null;
    if (!uri || !info?.exists || info.isDirectory) {
      throw new Error(`The attachment for “${record.title}” is missing. Export stopped to avoid an incomplete backup.`);
    }
    bytes += info.size;
    if (bytes > maxAttachmentBytes) throw new Error('This backup exceeds the 32 MB attachment limit.');
    files.push({ recordId: record.id, uri, size: info.size });
  }

  const attachments: BackupAttachment[] = [];
  for (const { recordId, uri, size } of files) {
    const info = await FileSystem.getInfoAsync(uri, { md5: true });
    const data = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    if (!info.exists || info.size !== size || !validBase64(data, size)) {
      throw new Error('An attachment changed while the backup was being prepared. Try again.');
    }
    attachments.push({ recordId, extension: attachmentExtension(uri), size, md5: info.md5, data });
  }
  return attachments;
}

export async function exportBackup(payload: BackupPayload) {
  const attachments = await prepareAttachments(payload.records);
  const json = JSON.stringify({
    ...payload,
    records: payload.records.map(record => ({ ...record, attachmentUri: null })),
    reminders: payload.reminders.map(reminder => ({ ...reminder, notificationId: null })),
    attachments,
  });
  if (json.length > maxBackupBytes) throw new Error('This backup exceeds the 48 MB file limit.');

  const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const name = `motorly-backup-${timestamp}`;
  if (Platform.OS === 'android') {
    const files = FileSystem.StorageAccessFramework;
    const choice = await files.requestDirectoryPermissionsAsync();
    if (!choice.granted) return;
    const target = await files.createFileAsync(choice.directoryUri, name, jsonType);
    try {
      await files.writeAsStringAsync(target, json);
    } catch (error) {
      await files.deleteAsync(target, { idempotent: true }).catch(() => undefined);
      throw error;
    }
    return;
  }

  if (!FileSystem.cacheDirectory || !(await Sharing.isAvailableAsync())) {
    throw new Error('The device file picker is unavailable.');
  }
  const target = `${FileSystem.cacheDirectory}${name}.json`;
  await FileSystem.writeAsStringAsync(target, json);
  await Sharing.shareAsync(target, { mimeType: jsonType, dialogTitle: 'Save Motorly backup' });
}

export async function pickBackup(): Promise<BackupPayload | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;

  try {
    const info = await FileSystem.getInfoAsync(asset.uri);
    if (!info.exists || info.isDirectory) throw new Error('Couldn’t read the selected file.');
    if (info.size > maxBackupBytes) throw new Error('This backup exceeds the 48 MB file limit.');
    const raw = await FileSystem.readAsStringAsync(asset.uri);
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('This file does not contain valid backup data.');
    }
    return validateBackup(data);
  } finally {
    const pickerCache = FileSystem.cacheDirectory ? `${FileSystem.cacheDirectory}DocumentPicker/` : null;
    if (pickerCache && asset.uri.startsWith(pickerCache)) {
      await FileSystem.deleteAsync(asset.uri, { idempotent: true }).catch(() => undefined);
    }
  }
}

export async function materializeBackup(payload: BackupPayload) {
  const backup = validateBackup(payload);
  const byRecord = new Map(backup.attachments?.map(item => [item.recordId, item]));
  const createdUris: string[] = [];
  let missingAttachments = 0;
  try {
    const records: VehicleRecord[] = [];
    for (const record of backup.records) {
      const attachment = byRecord.get(record.id);
      let path = null;
      if (attachment) {
        path = await writeBackupAttachment(attachment.extension, attachment.data, attachment.size, attachment.md5);
      } else if (!backup.attachments && record.attachmentUri?.startsWith('file://')) {
        // Version 1 manifests from earlier builds can only reuse current-device picker files.
        const legacyUri = getAttachmentUri(record.attachmentUri);
        const info = legacyUri ? await FileSystem.getInfoAsync(legacyUri) : null;
        if (legacyUri && info?.exists && !info.isDirectory) path = await persistAttachment(legacyUri);
      }
      if (path) createdUris.push(path);
      if (record.attachmentUri && !path) missingAttachments += 1;
      records.push({ ...record, attachmentUri: path });
    }
    return { records, createdUris, missingAttachments };
  } catch (error) {
    await Promise.allSettled(createdUris.map(path => removeLocalAttachment(path)));
    throw error;
  }
}
