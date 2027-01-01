export interface SavedGameData {
  id: string;
  gameState: any;
  timestamp: number;
  version: string;
}

export type KeptId = 'characters' | 'records';

export class GameStorage {
  private dbName = 'ImageMatchDB';
  private storeName = 'gameState';
  private version = 1;
  private db: IDBDatabase | null = null;

  async open(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version);
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName, { keyPath: 'id' });
        }
      };
      request.onsuccess = (event) => {
        this.db = (event.target as IDBOpenDBRequest).result;
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  async save(gameState: any): Promise<void> {
    if (!this.db) await this.open();
    const data: SavedGameData = {
      id: 'current',
      gameState,
      timestamp: Date.now(),
      version: '1.0.0',
    };
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      const request = store.put(data);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async load(): Promise<any | null> {
    if (!this.db) await this.open();
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(this.storeName, 'readonly');
      const store = tx.objectStore(this.storeName);
      const request = store.get('current');
      request.onsuccess = () => {
        const data = request.result as SavedGameData | undefined;
        resolve(data ? data.gameState : null);
      };
      request.onerror = () => reject(request.error);
    });
  }

  /** Anything else worth keeping (the characters, the stars), in the same store under an id of its own. */
  async put(id: KeptId, value: unknown): Promise<void> {
    if (!this.db) await this.open();
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).put({ id, value, timestamp: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = tx.onabort = () => reject(tx.error); // the disk may be full
    });
  }

  async get(id: KeptId): Promise<unknown> {
    if (!this.db) await this.open();
    return new Promise((resolve, reject) => {
      const request = this.db!.transaction(this.storeName, 'readonly').objectStore(this.storeName).get(id);
      request.onsuccess = () => resolve(request.result?.value ?? null);
      request.onerror = () => reject(request.error);
    });
  }

  /** Copy the current record under another id, in one transaction. The original stays. */
  async backup(): Promise<void> {
    if (!this.db) await this.open();
    return new Promise((resolve, reject) => {
      const store = this.db!.transaction(this.storeName, 'readwrite').objectStore(this.storeName);
      const read = store.get('current');
      read.onerror = () => reject(read.error);
      read.onsuccess = () => {
        if (!read.result) { resolve(); return; }
        const write = store.put({ ...read.result, id: `backup-${Date.now()}` });
        write.onsuccess = () => resolve();
        write.onerror = () => reject(write.error);
      };
    });
  }

  async clear(): Promise<void> {
    if (!this.db) await this.open();
    return new Promise((resolve, reject) => {
      const tx = this.db!.transaction(this.storeName, 'readwrite');
      const store = tx.objectStore(this.storeName);
      const request = store.delete('current');
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async hasSavedGame(): Promise<boolean> {
    const data = await this.load();
    return data !== null;
  }
}
