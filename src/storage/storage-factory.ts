import type { StorageAdapter } from './storage-adapter';
import { DexieAdapter } from './dexie-adapter';
import { LocalStorageAdapter } from './local-storage-adapter';

/**
 * Checks whether IndexedDB is available and functional in the current environment.
 * Opens a temporary test database and immediately deletes it.
 */
async function isIndexedDBAvailable(): Promise<boolean> {
  if (typeof indexedDB === 'undefined') {
    return false;
  }

  try {
    const testDBName = '__gym_tracker_idb_test__';
    const request = indexedDB.open(testDBName);

    await new Promise<void>((resolve, reject) => {
      request.onsuccess = () => {
        request.result.close();
        indexedDB.deleteDatabase(testDBName);
        resolve();
      };
      request.onerror = () => reject(request.error);
    });

    return true;
  } catch {
    return false;
  }
}

/**
 * Creates the appropriate StorageAdapter based on browser capabilities.
 * Uses IndexedDB (via Dexie) when available, falls back to LocalStorage.
 */
export async function createStorageAdapter(): Promise<StorageAdapter> {
  if (await isIndexedDBAvailable()) {
    return new DexieAdapter();
  }
  return new LocalStorageAdapter();
}
