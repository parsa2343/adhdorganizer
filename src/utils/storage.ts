import { SCHEMA_VERSION, type AppState } from '../types';

const STORAGE_KEY = 'anchor_adhd_organizer_v1';
const IDB_NAME = 'anchor_organizer_db';
const IDB_STORE = 'snapshots';
const IDB_KEY = 'latest_state';

function openMirrorDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveToIndexedDb(state: AppState): Promise<void> {
  const db = await openMirrorDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(state, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadFromIndexedDb(): Promise<AppState | null> {
  const db = await openMirrorDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as AppState) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function migrateState(raw: unknown, fallback: AppState): AppState {
  if (!raw || typeof raw !== 'object') return fallback;
  const candidate = raw as Partial<AppState>;
  if (!Array.isArray(candidate.classes) || !Array.isArray(candidate.items)) {
    return fallback;
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    theme: candidate.theme === 'light' ? 'light' : 'dark',
    gentleMode: Boolean(candidate.gentleMode),
    activeFocusItemId:
      typeof candidate.activeFocusItemId === 'string'
        ? candidate.activeFocusItemId
        : null,
    semester: {
      name: candidate.semester?.name || fallback.semester.name,
      startDate: candidate.semester?.startDate || fallback.semester.startDate,
      totalWeeks:
        typeof candidate.semester?.totalWeeks === 'number' &&
        candidate.semester.totalWeeks >= 4 &&
        candidate.semester.totalWeeks <= 24
          ? candidate.semester.totalWeeks
          : fallback.semester.totalWeeks,
      dailyCapacityMinutes:
        typeof candidate.semester?.dailyCapacityMinutes === 'number' &&
        candidate.semester.dailyCapacityMinutes >= 60
          ? candidate.semester.dailyCapacityMinutes
          : fallback.semester.dailyCapacityMinutes,
    },
    classes: candidate.classes,
    items: candidate.items,
    brainDump: Array.isArray(candidate.brainDump) ? candidate.brainDump : [],
    lastBackupAt:
      typeof candidate.lastBackupAt === 'string' ? candidate.lastBackupAt : null,
    showBackupNudge: Boolean(candidate.showBackupNudge),
    isSampleData: Boolean(candidate.isSampleData),
  };
}

export function loadStateSync(fallback: AppState): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    return migrateState(JSON.parse(raw), fallback);
  } catch {
    return fallback;
  }
}

export function saveState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors; IndexedDB mirror still runs below
  }
  void saveToIndexedDb(state);
}

export type PersistenceStatus = 'persisted' | 'standard' | 'unsupported';

export async function requestPersistentStorage(): Promise<PersistenceStatus> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return 'unsupported';
  }
  try {
    const already = await navigator.storage.persisted();
    if (already) return 'persisted';
    const granted = await navigator.storage.persist();
    return granted ? 'persisted' : 'standard';
  } catch {
    return 'unsupported';
  }
}

export function exportStateBackup(state: AppState): void {
  const payload = {
    app: 'Anchor Study Organizer',
    exportedAt: new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
    data: {
      ...state,
      lastBackupAt: new Date().toISOString(),
      showBackupNudge: false,
    },
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `anchor-backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBackupFile(text: string, fallback: AppState): AppState {
  const parsed = JSON.parse(text) as { data?: unknown } | AppState;
  const candidate =
    parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data
      ? parsed.data
      : parsed;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    !Array.isArray((candidate as AppState).classes) ||
    !Array.isArray((candidate as AppState).items)
  ) {
    throw new Error('This file does not look like a valid Anchor backup.');
  }
  return migrateState(candidate, fallback);
}
