export function base64ToUint8Array(base64: string): Uint8Array {
  const g = globalThis as any;
  if (typeof g.Buffer !== 'undefined') {
    return new Uint8Array(g.Buffer.from(base64, 'base64'));
  }
  const binaryString = typeof atob === 'function' ? atob(base64) : '';
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export interface FormDataPartWithBytes {
  uri: string;
  name: string;
  type: string;
  bytes: () => Promise<Uint8Array>;
  [key: string]: any;
}

function isWebEnvironment(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { Platform } = require('react-native');
    return Platform?.OS === 'web';
  } catch {
    return typeof window !== 'undefined' && typeof window.document !== 'undefined';
  }
}

export function extractFilenameFromUri(uri: string): string | undefined {
  if (!uri || typeof uri !== 'string') return undefined;
  try {
    const cleanUri = uri.split('?')[0].split('#')[0];
    const rawName = cleanUri.split('/').pop();
    if (rawName && rawName.trim().length > 0) {
      const decoded = decodeURIComponent(rawName);
      return decoded.replace(/[/\\?%*:|"<>]/g, '_');
    }
  } catch {
    const cleanUri = uri.split('?')[0].split('#')[0];
    const rawName = cleanUri.split('/').pop();
    if (rawName && rawName.trim().length > 0) {
      return rawName.replace(/[/\\?%*:|"<>]/g, '_');
    }
  }
  return undefined;
}

export function inferExtensionFromMimeType(mimeType?: string): string | undefined {
  if (!mimeType) return undefined;
  const lower = mimeType.toLowerCase();
  if (lower.includes('jpeg') || lower.includes('jpg')) return '.jpg';
  if (lower.includes('png')) return '.png';
  if (lower.includes('webp')) return '.webp';
  if (lower.includes('gif')) return '.gif';
  if (lower.includes('pdf')) return '.pdf';
  if (lower.includes('mp4')) return '.mp4';
  if (lower.includes('mpeg') || lower.includes('mp3')) return '.mp3';
  return undefined;
}

export function resolvePartFilename(
  rawName?: string,
  fallbackName?: string,
  uri?: string,
  mimeType?: string,
): string {
  let name = rawName && rawName.trim().length > 0 ? rawName.trim() : undefined;

  // If rawName is missing, check if fallbackName looks like an actual filename (contains an extension)
  if (!name && fallbackName && fallbackName.includes('.')) {
    name = fallbackName.trim();
  }

  // Extract from URI
  if (!name && uri) {
    const fromUri = extractFilenameFromUri(uri);
    if (fromUri && fromUri.length > 0) {
      name = fromUri;
    }
  }

  // If still no name, use fallbackName if present, otherwise generate upload-timestamp
  if (!name) {
    name = fallbackName && fallbackName.trim().length > 0 ? fallbackName.trim() : `upload-${Date.now()}`;
  }

  // Ensure file extension is present
  if (!name.includes('.')) {
    const ext = inferExtensionFromMimeType(mimeType) || '.jpg';
    name = `${name}${ext}`;
  }

  return name;
}

/**
 * Normalizes an object with `{ uri, name, type }` so that it works seamlessly
 * across all fetch implementations:
 * 1. React Native's native fetch / XMLHttpRequest (expects `uri`, `name`, `type`)
 * 2. Expo's WinterCG fetch (convertFormDataAsync expects `name`, `type`, and a `bytes()` method)
 * 3. Web browsers / standard fetch
 */
export function normalizeFormDataPart<T = any>(
  value: T,
  fallbackName?: string,
): T | FormDataPartWithBytes {
  if (
    value &&
    typeof value === 'object' &&
    'uri' in value &&
    typeof (value as any).uri === 'string' &&
    typeof (value as any).bytes !== 'function'
  ) {
    const raw = value as Record<string, any>;
    const uri = raw.uri;
    const type = raw.type || 'image/jpeg';
    const name = resolvePartFilename(raw.name, fallbackName, uri, type);

    const part: FormDataPartWithBytes = {
      ...raw,
      uri,
      name,
      type,
      bytes: async (): Promise<Uint8Array> => {
        // Direct handling for data: and blob: and http: URIs
        if (
          uri.startsWith('data:') ||
          uri.startsWith('blob:') ||
          uri.startsWith('http:') ||
          uri.startsWith('https:')
        ) {
          try {
            const res = await fetch(uri);
            const buf = await res.arrayBuffer();
            return new Uint8Array(buf);
          } catch {
            // Fall through to other methods
          }
        }

        // Method 1: expo-file-system File class (native iOS / Android)
        if (!isWebEnvironment()) {
          try {
            const { File: ExpoFile } = require('expo-file-system');
            const file = new ExpoFile(uri);
            if (typeof file.bytes === 'function') {
              const res = await file.bytes();
              if (res instanceof Uint8Array) {
                return res;
              }
            }
          } catch {
            // Fall through to next method
          }
        }

        // Method 2: global fetch (works for file: on Expo native & web)
        try {
          const res = await fetch(uri);
          const buf = await res.arrayBuffer();
          return new Uint8Array(buf);
        } catch {
          // Fall through to next method
        }

        // Method 3: expo-file-system legacy readAsStringAsync (base64 fallback)
        try {
          const FileSystem = require('expo-file-system/legacy');
          if (typeof FileSystem.readAsStringAsync === 'function') {
            const b64 = await FileSystem.readAsStringAsync(uri, {
              encoding: FileSystem.EncodingType.Base64,
            });
            return base64ToUint8Array(b64);
          }
        } catch {
          // Fall through
        }

        throw new Error(`Unable to read binary data for URI: ${uri}`);
      },
    };

    return part;
  }

  return value;
}

/**
 * Normalizes all parts in a FormData instance in place if possible.
 */
export function normalizeFormData(formData: FormData): FormData {
  if (!formData) return formData;
  const parts = (formData as any)._parts;
  if (Array.isArray(parts)) {
    for (let i = 0; i < parts.length; i++) {
      const entry = parts[i];
      if (Array.isArray(entry) && entry.length >= 2) {
        // entry[0] is the form field key (e.g. 'file', 'photo').
        // We do NOT pass entry[0] as fallbackName so that the filename is
        // extracted properly from entry[1].uri rather than named after the form field.
        entry[1] = normalizeFormDataPart(entry[1]);
      }
    }
  }
  return formData;
}

// Global installation: patch FormData.prototype.append, set, and entries
if (typeof FormData !== 'undefined' && FormData.prototype) {
  const proto = FormData.prototype as any;
  if (!proto.__gobaadi_patched) {
    const originalAppend = proto.append;
    if (typeof originalAppend === 'function') {
      proto.append = function (this: FormData, name: string, value: any, ...rest: any[]) {
        const fallbackFileName = typeof rest[0] === 'string' ? rest[0] : undefined;
        const normalized = normalizeFormDataPart(value, fallbackFileName);
        return originalAppend.call(this, name, normalized, ...rest);
      };
    }

    const originalSet = proto.set;
    if (typeof originalSet === 'function') {
      proto.set = function (this: FormData, name: string, value: any, ...rest: any[]) {
        const fallbackFileName = typeof rest[0] === 'string' ? rest[0] : undefined;
        const normalized = normalizeFormDataPart(value, fallbackFileName);
        return originalSet.call(this, name, normalized, ...rest);
      };
    }

    const originalEntries = proto.entries;
    if (typeof originalEntries === 'function') {
      proto.entries = function* (this: any) {
        for (const [name, value] of originalEntries.call(this)) {
          yield [name, normalizeFormDataPart(value)];
        }
      };
      if (typeof Symbol !== 'undefined' && Symbol.iterator) {
        proto[Symbol.iterator] = proto.entries;
      }
    }

    proto.__gobaadi_patched = true;
  }
}