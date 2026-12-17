import { InjectionToken, inject, Injectable } from '@angular/core';

export interface LocalItemRecord {
  readonly id: string;
  readonly itemType: string;
  readonly revision: number;
  readonly syncSeq: number;
  readonly envelopeJson: string;
  readonly deletedAt: string | null;
  readonly updatedAt: string;
  readonly dirty: boolean;
}

export interface OutboxMutation {
  readonly id: string;
  readonly itemType: string;
  readonly expectedRevision: number;
  readonly envelopeJson: string;
  readonly deleted: boolean;
  readonly queuedAt: string;
}

export interface LocalStore {
  listItems(userId: string): Promise<LocalItemRecord[]>;
  getItem(userId: string, id: string): Promise<LocalItemRecord | null>;
  putItem(userId: string, item: LocalItemRecord): Promise<void>;
  deleteItem(userId: string, id: string): Promise<void>;
  listOutbox(userId: string): Promise<OutboxMutation[]>;
  putOutbox(userId: string, mutation: OutboxMutation): Promise<void>;
  removeOutbox(userId: string, id: string): Promise<void>;
  getMeta(userId: string, key: string): Promise<string | null>;
  setMeta(userId: string, key: string, value: string): Promise<void>;
}

interface MetaRecord {
  readonly key: string;
  readonly value: string;
}

const DATABASE_VERSION = 1;

@Injectable({ providedIn: 'root' })
export class LocalStoreService implements LocalStore {
  private readonly databases = new Map<string, Promise<IDBDatabase>>();

  listItems(userId: string): Promise<LocalItemRecord[]> {
    return this.withStore(userId, 'items', 'readonly', async (store) => {
      const request = store.getAll() as IDBRequest<LocalItemRecord[]>;
      return requestToPromise(request);
    });
  }

  getItem(userId: string, id: string): Promise<LocalItemRecord | null> {
    return this.withStore(userId, 'items', 'readonly', async (store) => {
      const request = store.get(id) as IDBRequest<LocalItemRecord | undefined>;
      const result = await requestToPromise(request);
      return result ?? null;
    });
  }

  putItem(userId: string, item: LocalItemRecord): Promise<void> {
    return this.withTransaction(userId, 'items', 'readwrite', (store) => {
      store.put(item);
    });
  }

  deleteItem(userId: string, id: string): Promise<void> {
    return this.withTransaction(userId, 'items', 'readwrite', (store) => {
      store.delete(id);
    });
  }

  listOutbox(userId: string): Promise<OutboxMutation[]> {
    return this.withStore(userId, 'outbox', 'readonly', async (store) => {
      const request = store.getAll() as IDBRequest<OutboxMutation[]>;
      return requestToPromise(request);
    });
  }

  putOutbox(userId: string, mutation: OutboxMutation): Promise<void> {
    return this.withTransaction(userId, 'outbox', 'readwrite', (store) => {
      store.put(mutation);
    });
  }

  removeOutbox(userId: string, id: string): Promise<void> {
    return this.withTransaction(userId, 'outbox', 'readwrite', (store) => {
      store.delete(id);
    });
  }

  getMeta(userId: string, key: string): Promise<string | null> {
    return this.withStore(userId, 'meta', 'readonly', async (store) => {
      const request = store.get(key) as IDBRequest<MetaRecord | undefined>;
      const result = await requestToPromise(request);
      return result?.value ?? null;
    });
  }

  setMeta(userId: string, key: string, value: string): Promise<void> {
    return this.withTransaction(userId, 'meta', 'readwrite', (store) => {
      store.put({ key, value } satisfies MetaRecord);
    });
  }

  private async withStore<T>(
    userId: string,
    storeName: 'items' | 'outbox' | 'meta',
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => Promise<T>,
  ): Promise<T> {
    const database = await this.openDatabase(userId);
    const transaction = database.transaction(storeName, mode);
    return operation(transaction.objectStore(storeName));
  }

  private async withTransaction(
    userId: string,
    storeName: 'items' | 'outbox' | 'meta',
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => void,
  ): Promise<void> {
    const database = await this.openDatabase(userId);
    const transaction = database.transaction(storeName, mode);
    operation(transaction.objectStore(storeName));
    await transactionDone(transaction);
  }

  private openDatabase(userId: string): Promise<IDBDatabase> {
    const existing = this.databases.get(userId);
    if (existing !== undefined) return existing;

    const promise = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is not available in this environment.'));
        return;
      }
      const request = indexedDB.open(`workdesk-${userId}`, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains('items')) {
          database.createObjectStore('items', { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains('outbox')) {
          database.createObjectStore('outbox', { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains('meta')) {
          database.createObjectStore('meta', { keyPath: 'key' });
        }
      };
      request.onsuccess = () => {
        resolve(request.result);
      };
      request.onerror = () => {
        reject(request.error ?? new Error('Unable to open the local IndexedDB database.'));
      };
    });
    promise.catch(() => {
      this.databases.delete(userId);
    });
    this.databases.set(userId, promise);
    return promise;
  }
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('IndexedDB request failed.'));
    };
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => {
      resolve();
    };
    transaction.onerror = () => {
      reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('IndexedDB transaction aborted.'));
    };
  });
}

export const LOCAL_STORE = new InjectionToken<LocalStore>('LOCAL_STORE', {
  providedIn: 'root',
  factory: () => inject(LocalStoreService),
});
