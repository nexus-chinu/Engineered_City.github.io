/**
 * Dependency-free IndexedDB persistence helper for ENGINEERED CITY workspaces.
 * Avoids the ~5 MB localStorage QuotaExceededError that caused saved cities (245+ entities
 * plus immutable CityVersion snapshots) to silently fail to persist or reload.
 */
const DB_NAME = "engineered_city_db_v1";
const DB_VERSION = 1;
const STORE_NAME = "workspace";
const RECORD_KEY = "active_workspace";

export interface StoredWorkspacePayload<TProject> {
  projects: TProject[];
  activeProjectId: string | null;
  savedAt: string;
  schemaVersion: number;
}

function isIndexedDBAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openWorkspaceDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
  });
}

export async function readWorkspaceFromIDB<TProject>(): Promise<StoredWorkspacePayload<TProject> | null> {
  if (!isIndexedDBAvailable()) return null;
  const db = await openWorkspaceDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve((req.result as StoredWorkspacePayload<TProject>) ?? null);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB read failed"));
    });
  } finally {
    db.close();
  }
}

export async function writeWorkspaceToIDB<TProject>(
  payload: StoredWorkspacePayload<TProject>
): Promise<boolean> {
  if (!isIndexedDBAvailable()) return false;
  const db = await openWorkspaceDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(payload, RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error("IndexedDB write failed"));
    });
    return true;
  } finally {
    db.close();
  }
}
