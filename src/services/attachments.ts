import * as FileSystem from 'expo-file-system/legacy';

const folder = 'attachments/';
const storedPath = /^attachments\/[a-z0-9-]+\.[a-z0-9]{1,12}$/;
const extensionPattern = /^[a-z0-9]{1,12}$/;
const pickerPath = /^(DocumentPicker|ImagePicker)\/[a-z0-9_().-]+$/i;
let sequence = 0;
let directoryReady: Promise<void> | null = null;

export function getAttachmentUri(path: string | null): string | null {
  if (!path) return null;
  if (storedPath.test(path) && FileSystem.documentDirectory) return FileSystem.documentDirectory + path;

  // Earlier builds stored the picker cache URL directly.
  const cache = FileSystem.cacheDirectory;
  if (cache && path.startsWith(cache) && pickerPath.test(path.slice(cache.length)) && !path.endsWith('/..')) {
    return path;
  }
  return null;
}

export function attachmentExtension(uri: string) {
  return uri.split(/[?#]/, 1)[0]?.match(/\.([a-z0-9]{1,12})$/i)?.[1]?.toLowerCase() ?? 'bin';
}

async function allocateAttachment(extension: string) {
  const directory = FileSystem.documentDirectory;
  if (!directory) throw new Error('Device file storage is unavailable.');
  if (!extensionPattern.test(extension)) throw new Error('The attachment filename is invalid.');
  directoryReady ??= FileSystem.makeDirectoryAsync(directory + folder, { intermediates: true }).catch(error => {
    directoryReady = null;
    throw error;
  });
  await directoryReady;

  const id = `${Date.now().toString(36)}-${(sequence++).toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const path = `${folder}${id}.${extension}`;
  return { path, uri: directory + path };
}

export async function persistAttachment(sourceUri: string) {
  if (!sourceUri.startsWith('file://') && !sourceUri.startsWith('content://')) {
    throw new Error('Select a local file or photo.');
  }
  const { path, uri } = await allocateAttachment(attachmentExtension(sourceUri));
  try {
    await FileSystem.copyAsync({ from: sourceUri, to: uri });
    return path;
  } catch (error) {
    await removeLocalAttachment(path).catch(() => undefined);
    throw error;
  }
}

export async function writeBackupAttachment(extension: string, bytes: string, size: number, md5?: string) {
  const { path, uri } = await allocateAttachment(extension);
  try {
    await FileSystem.writeAsStringAsync(uri, bytes, { encoding: FileSystem.EncodingType.Base64 });
    const info = await FileSystem.getInfoAsync(uri, { md5: Boolean(md5) });
    if (!info.exists || info.isDirectory || info.size !== size || (md5 && info.md5?.toLowerCase() !== md5.toLowerCase())) {
      throw new Error('An attachment failed its integrity check.');
    }
    return path;
  } catch (error) {
    await removeLocalAttachment(path).catch(() => undefined);
    throw error;
  }
}

export async function removeLocalAttachment(path: string | null) {
  if (!path || !storedPath.test(path) || !FileSystem.documentDirectory) return;
  await FileSystem.deleteAsync(FileSystem.documentDirectory + path, { idempotent: true });
}
