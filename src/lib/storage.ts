import type { BulkImportSession, WardrobeState } from '../types/wardrobe';
import { createInitialWardrobeState } from './sampleData';
import { estimateBytes } from './imageUtils';

const DB_NAME = 'my-virtual-closet-db';
const DB_VERSION = 2;
const STORE_NAME = 'wardrobe_state';
const BULK_STORE_NAME = 'bulk_import_session';
const STATE_KEY = 'current_state';
const BULK_SESSION_KEY = 'active_session';
const FALLBACK_LS_KEY = 'my_virtual_closet_fallback_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(BULK_STORE_NAME)) {
        db.createObjectStore(BULK_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open local wardrobe database.'));
  });
}

function normalizeState(raw: Partial<WardrobeState> | null | undefined): WardrobeState {
  const initial = createInitialWardrobeState();
  if (!raw || typeof raw !== 'object') {
    return initial;
  }
  return {
    version: 1,
    items: Array.isArray(raw.items) ? raw.items : [],
    outfits: Array.isArray(raw.outfits) ? raw.outfits : [],
    collections: Array.isArray(raw.collections) ? raw.collections : [],
    calendarEntries: Array.isArray(raw.calendarEntries) ? raw.calendarEntries : [],
    styleProfile: {
      ...initial.styleProfile,
      ...(raw.styleProfile || {}),
      favoriteColors: Array.isArray(raw.styleProfile?.favoriteColors)
        ? raw.styleProfile.favoriteColors
        : initial.styleProfile.favoriteColors,
      preferredStyles: Array.isArray(raw.styleProfile?.preferredStyles)
        ? raw.styleProfile.preferredStyles
        : initial.styleProfile.preferredStyles,
      preferredFits: Array.isArray(raw.styleProfile?.preferredFits)
        ? raw.styleProfile.preferredFits
        : initial.styleProfile.preferredFits,
    },
    stylistHistory: Array.isArray(raw.stylistHistory) ? raw.stylistHistory : [],
    samplesDismissed: Boolean(raw.samplesDismissed),
  };
}

export async function loadWardrobeState(): Promise<WardrobeState> {
  try {
    const db = await openDatabase();
    return await new Promise<WardrobeState>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => {
        if (req.result) {
          resolve(normalizeState(req.result as Partial<WardrobeState>));
        } else {
          // First visit — seed starter lookbook
          resolve(createInitialWardrobeState());
        }
      };
      req.onerror = () => reject(req.error || new Error('Failed to load wardrobe data.'));
    });
  } catch {
    try {
      const raw = window.localStorage.getItem(FALLBACK_LS_KEY);
      if (raw) return normalizeState(JSON.parse(raw) as Partial<WardrobeState>);
    } catch {
      // ignore storage errors
    }
    return createInitialWardrobeState();
  }
}

export async function saveWardrobeState(state: WardrobeState): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, STATE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error('Failed to save wardrobe data.'));
    });
  } catch {
    try {
      window.localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(state));
    } catch {
      // Storage quota exceeded — caller can display warning
      throw new Error(
        'Your browser storage is full. Please export a backup and remove unused items or older large photos.'
      );
    }
  }
}

export interface StorageStats {
  dataBytes: number;
  quotaBytes: number | null;
  usageBytes: number | null;
  storageType: 'IndexedDB' | 'localStorage fallback';
}

export async function getStorageStats(state: WardrobeState): Promise<StorageStats> {
  const dataBytes = estimateBytes(state);
  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;
  let storageType: StorageStats['storageType'] = 'IndexedDB';

  try {
    await openDatabase();
  } catch {
    storageType = 'localStorage fallback';
  }

  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      if (typeof est.quota === 'number') quotaBytes = est.quota;
      if (typeof est.usage === 'number') usageBytes = est.usage;
    }
  } catch {
    // ignore
  }

  return { dataBytes, quotaBytes, usageBytes, storageType };
}

export function exportWardrobeBackup(state: WardrobeState): void {
  const payload = {
    app: 'My Virtual Closet',
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `my-virtual-closet-backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBackupFile(text: string): WardrobeState {
  const parsed = JSON.parse(text) as { app?: string; data?: Partial<WardrobeState> } & Partial<WardrobeState>;
  const candidate = parsed && parsed.data && Array.isArray(parsed.data.items) ? parsed.data : parsed;
  if (!candidate || !Array.isArray(candidate.items)) {
    throw new Error('This file does not appear to be a valid My Virtual Closet backup.');
  }
  return normalizeState(candidate);
}

export function mergeWardrobeStates(current: WardrobeState, incoming: WardrobeState): WardrobeState {
  const mergeById = <T extends { id: string }>(existing: T[], added: T[]): T[] => {
    const map = new Map(existing.map((e) => [e.id, e]));
    for (const item of added) {
      map.set(item.id, item);
    }
    return Array.from(map.values());
  };

  return {
    version: 1,
    items: mergeById(current.items, incoming.items),
    outfits: mergeById(current.outfits, incoming.outfits),
    collections: mergeById(current.collections, incoming.collections),
    calendarEntries: mergeById(current.calendarEntries, incoming.calendarEntries),
    styleProfile: {
      ...current.styleProfile,
      ...incoming.styleProfile,
    },
    stylistHistory: current.stylistHistory.length > 0 ? current.stylistHistory : incoming.stylistHistory,
    samplesDismissed: current.samplesDismissed || incoming.samplesDismissed,
  };
}

/**
 * Persists an in-progress bulk import session inside the EXISTING IndexedDB database.
 * Note: Never stores CLOSET_ACCESS_TOKEN — only drafts, optimization metadata, and tags.
 */
export async function loadBulkImportSession(): Promise<BulkImportSession | null> {
  try {
    const db = await openDatabase();
    return await new Promise<BulkImportSession | null>((resolve) => {
      const tx = db.transaction(BULK_STORE_NAME, 'readonly');
      const store = tx.objectStore(BULK_STORE_NAME);
      const req = store.get(BULK_SESSION_KEY);
      req.onsuccess = () => {
        const res = req.result as BulkImportSession | undefined;
        if (!res || !Array.isArray(res.drafts) || res.drafts.length === 0) {
          resolve(null);
          return;
        }
        // Any photo left mid-flight when the browser closed resets safely to pending
        const normalizedDrafts = res.drafts.map((d) =>
          d.status === 'processing' ? { ...d, status: 'pending' as const } : d
        );
        resolve({ ...res, drafts: normalizedDrafts });
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveBulkImportSession(session: BulkImportSession): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(BULK_STORE_NAME, 'readwrite');
      const store = tx.objectStore(BULK_STORE_NAME);
      const req = store.put(session, BULK_SESSION_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error || new Error('Failed to save import progress.'));
    });
  } catch {
    // Non-fatal: in-memory session continues even if browser blocks storage
  }
}

export async function clearBulkImportSession(): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(BULK_STORE_NAME, 'readwrite');
      const store = tx.objectStore(BULK_STORE_NAME);
      const req = store.delete(BULK_SESSION_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

