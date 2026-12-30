import type { ServerHistories } from "../types";
import {
  deserializeHistories,
  serializeHistories,
  type CompactPointTuple,
} from "./chartHistoryUtils";

const DB_NAME = "adsun-metrics-db";
const DB_VERSION = 1;
const STORE_NAME = "histories";
const STORAGE_KEY = "serverHistories";

interface PersistedRecord {
  updatedAt: number;
  data: Record<string, CompactPointTuple[]>;
}

let dbPromise: Promise<IDBDatabase> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingHistories: ServerHistories | null = null;

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined" && indexedDB !== null;
}

function openHistoryDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error("Failed to open IndexedDB"));
    };
  });

  return dbPromise;
}

export async function loadPersistedHistories(): Promise<ServerHistories> {
  if (!isIndexedDbAvailable()) return {};

  try {
    const db = await openHistoryDb();
    return await new Promise<ServerHistories>((resolve) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STORAGE_KEY);

      req.onsuccess = () => {
        const record = req.result as PersistedRecord | undefined;
        resolve(deserializeHistories(record?.data));
      };

      req.onerror = () => {
        resolve({});
      };
    });
  } catch (error) {
    console.warn("[HistoryStorage] Failed to load histories:", error);
    return {};
  }
}

export async function savePersistedHistories(
  histories: ServerHistories,
): Promise<void> {
  if (!isIndexedDbAvailable()) return;

  try {
    const db = await openHistoryDb();
    const record: PersistedRecord = {
      updatedAt: Date.now(),
      data: serializeHistories(histories),
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(record, STORAGE_KEY);

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("Failed to persist histories"));
      tx.onabort = () =>
        reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  } catch (error) {
    console.warn("[HistoryStorage] Failed to save histories:", error);
  }
}

export async function clearPersistedHistories(): Promise<void> {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  pendingHistories = null;

  if (!isIndexedDbAvailable()) return;

  try {
    const db = await openHistoryDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.delete(STORAGE_KEY);

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("Failed to clear histories"));
    });
  } catch (error) {
    console.warn("[HistoryStorage] Failed to clear histories:", error);
  }
}

export function scheduleHistoryPersist(
  histories: ServerHistories,
  delayMs = 20000,
): void {
  pendingHistories = histories;
  if (persistTimer) return;

  persistTimer = setTimeout(() => {
    persistTimer = null;
    if (pendingHistories) {
      const snapshot = pendingHistories;
      pendingHistories = null;
      void savePersistedHistories(snapshot);
    }
  }, delayMs);
}

export function flushHistoryPersist(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (pendingHistories) {
    const snapshot = pendingHistories;
    pendingHistories = null;
    void savePersistedHistories(snapshot);
  }
}
