import { generateRequestId } from '@/shared/infrastructure/requestId';
import * as FileSystem from 'expo-file-system/legacy';

const OFFLINE_IMAGE_DIR_NAME = 'offline-images';
const TO_SEND_PREFIX = 'img-';

function getOfflineImageDirUri(): string {
  return `${FileSystem.documentDirectory ?? ''}${OFFLINE_IMAGE_DIR_NAME}/`;
}

export async function persistOfflineImage(tempUri: string): Promise<string> {
  const dirUri = getOfflineImageDirUri();
  const dirInfo = await FileSystem.getInfoAsync(dirUri);
  if (!dirInfo.exists) {
    await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
  }

  const filename = `${TO_SEND_PREFIX}${generateRequestId()}.jpg`;
  const destination = `${dirUri}${filename}`;

  await FileSystem.copyAsync({ from: tempUri, to: destination });
  return destination;
}

export function isPersistedOfflineImage(uri: string): boolean {
  return uri.startsWith(getOfflineImageDirUri());
}

export async function cleanupOfflineImage(uri: string): Promise<void> {
  if (!isPersistedOfflineImage(uri)) return;
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
  } catch {}
}

export async function cleanupOfflineImages(uris: string[]): Promise<void> {
  await Promise.all(uris.map((uri) => cleanupOfflineImage(uri)));
}

export async function purgeViewedPhotos(): Promise<void> {
  const dirUri = getOfflineImageDirUri();
  try {
    const filenames = await FileSystem.readDirectoryAsync(dirUri);
    await Promise.all(
      filenames
        .filter((filename) => !filename.startsWith(TO_SEND_PREFIX))
        .map((filename) => FileSystem.deleteAsync(`${dirUri}${filename}`, { idempotent: true })),
    );
  } catch {}
}
