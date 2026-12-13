type MediaLibraryModule = typeof import('expo-media-library');

export type SaveImageResult = 'saved' | 'denied' | 'unavailable';

async function loadMediaLibrary(): Promise<MediaLibraryModule | null> {
  try {
    return await import('expo-media-library');
  } catch {
    return null;
  }
}

/**
 * Saves a local image file to the device media library when the native
 * `ExpoMediaLibrary` module is available (Production / Custom Dev Client).
 * Returns `'unavailable'` in Expo Go or environments without the native module
 * so callers can fall back to sharing without crashing.
 */
export async function saveImageToMediaLibrary(
  localUri: string,
): Promise<SaveImageResult> {
  const MediaLibrary = await loadMediaLibrary();
  if (!MediaLibrary?.requestPermissionsAsync || !MediaLibrary?.Asset?.create) {
    return 'unavailable';
  }

  try {
    const permission = await MediaLibrary.requestPermissionsAsync(true);
    if (!permission.granted) {
      return 'denied';
    }
    await MediaLibrary.Asset.create(localUri);
    return 'saved';
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err ?? '');
    if (
      message.includes('ExpoMediaLibrary') ||
      message.includes('native module')
    ) {
      return 'unavailable';
    }
    throw err;
  }
}
