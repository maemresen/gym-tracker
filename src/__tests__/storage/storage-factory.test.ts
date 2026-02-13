import { describe, it, expect, afterEach, vi } from 'vitest';
import { createStorageAdapter } from '../../storage/storage-factory';
import { DexieAdapter } from '../../storage/dexie-adapter';
import { LocalStorageAdapter } from '../../storage/local-storage-adapter';

describe('createStorageAdapter', () => {
  const originalIndexedDB = globalThis.indexedDB;

  afterEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: originalIndexedDB,
      writable: true,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it('should return LocalStorageAdapter when IndexedDB is undefined', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: undefined,
      writable: true,
      configurable: true,
    });

    const adapter = await createStorageAdapter();
    expect(adapter).toBeInstanceOf(LocalStorageAdapter);
  });

  it('should return LocalStorageAdapter when IndexedDB.open throws', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: {
        open: () => { throw new Error('IndexedDB blocked'); },
      },
      writable: true,
      configurable: true,
    });

    const adapter = await createStorageAdapter();
    expect(adapter).toBeInstanceOf(LocalStorageAdapter);
  });

  it('should return DexieAdapter when IndexedDB open succeeds', async () => {
    // Simulate a working IndexedDB by providing a mock that fires onsuccess
    const mockResult = { close: vi.fn() };
    const mockDeleteDatabase = vi.fn();
    Object.defineProperty(globalThis, 'indexedDB', {
      value: {
        open: () => {
          const request: Record<string, unknown> = {};
          // Fire onsuccess asynchronously
          setTimeout(() => {
            request.result = mockResult;
            (request.onsuccess as () => void)?.();
          }, 0);
          return request;
        },
        deleteDatabase: mockDeleteDatabase,
      },
      writable: true,
      configurable: true,
    });

    const adapter = await createStorageAdapter();
    expect(adapter).toBeInstanceOf(DexieAdapter);
    expect(mockResult.close).toHaveBeenCalled();
    expect(mockDeleteDatabase).toHaveBeenCalledWith('__gym_tracker_idb_test__');
  });

  it('should return LocalStorageAdapter when IndexedDB open fires onerror', async () => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: {
        open: () => {
          const request: Record<string, unknown> = {};
          setTimeout(() => {
            request.error = new Error('open failed');
            (request.onerror as () => void)?.();
          }, 0);
          return request;
        },
        deleteDatabase: vi.fn(),
      },
      writable: true,
      configurable: true,
    });

    const adapter = await createStorageAdapter();
    expect(adapter).toBeInstanceOf(LocalStorageAdapter);
  });
});
