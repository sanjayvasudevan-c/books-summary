import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export interface PackStore {
  read(name: string, v: number): Promise<string | null>;
  write(name: string, v: number, text: string): Promise<void>;
  versions(name: string): Promise<number[]>;
  remove(name: string, v: number): Promise<void>;
}

export function memoryPackStore(): PackStore & { files: Map<string, string> } {
  const files = new Map<string, string>();
  const key = (n: string, v: number) => `${n}.v${v}`;
  return {
    files,
    async read(n, v) {
      return files.get(key(n, v)) ?? null;
    },
    async write(n, v, t) {
      files.set(key(n, v), t);
    },
    async versions(n) {
      return [...files.keys()]
        .filter((k) => k.startsWith(`${n}.v`))
        .map((k) => parseInt(k.slice(n.length + 2), 10))
        .sort((a, b) => a - b);
    },
    async remove(n, v) {
      files.delete(key(n, v));
    }
  };
}

const AS_PREFIX = 'pack:';

/** Web (no native file system) and last-resort store. */
export function asyncStoragePackStore(): PackStore {
  const key = (n: string, v: number) => `${AS_PREFIX}${n}.v${v}`;
  return {
    read: (n, v) => AsyncStorage.getItem(key(n, v)),
    write: (n, v, t) => AsyncStorage.setItem(key(n, v), t),
    async versions(n) {
      const keys = await AsyncStorage.getAllKeys();
      return keys
        .filter((k) => k.startsWith(`${AS_PREFIX}${n}.v`))
        .map((k) => parseInt(k.slice(AS_PREFIX.length + n.length + 2), 10))
        .sort((a, b) => a - b);
    },
    remove: (n, v) => AsyncStorage.removeItem(key(n, v))
  };
}

/** Native: packs/<name>.v<n>.json in the app's document directory. */
export function fileSystemPackStore(): PackStore {
  const { Directory, File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const dir = () => {
    const d = new Directory(Paths.document, 'packs');
    if (!d.exists) d.create();
    return d;
  };
  const file = (n: string, v: number) => new File(dir(), `${n}.v${v}.json`);
  return {
    async read(n, v) {
      const f = file(n, v);
      return f.exists ? await f.text() : null;
    },
    async write(n, v, t) {
      const f = file(n, v);
      if (!f.exists) f.create();
      f.write(t);
    },
    async versions(n) {
      const re = new RegExp(`^${n}\\.v(\\d+)\\.json$`);
      return dir()
        .list()
        .map((e) => re.exec(e.name))
        .filter((m): m is RegExpExecArray => !!m)
        .map((m) => parseInt(m[1], 10))
        .sort((a, b) => a - b);
    },
    async remove(n, v) {
      const f = file(n, v);
      if (f.exists) f.delete();
    }
  };
}

export function defaultPackStore(): PackStore {
  if (Platform.OS === 'web') return asyncStoragePackStore();
  try {
    return fileSystemPackStore();
  } catch {
    return asyncStoragePackStore();
  }
}
