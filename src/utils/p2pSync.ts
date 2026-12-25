import Peer, { type DataConnection } from 'peerjs';
import type { AppState } from '../types';
import { mergeAppStates } from './syncMerge';

const SYNC_CODE_STORAGE_KEY = 'anchor_sync_code_v1';
const LAST_SYNCED_STORAGE_KEY = 'anchor_last_synced_v1';

const CALM_WORDS = [
  'BLUE',
  'CALM',
  'WAVE',
  'TIDE',
  'COVE',
  'MIST',
  'PEAK',
  'DAWN',
  'ECHO',
  'STAR',
  'WIND',
  'LAKE',
];

export type SyncPhase = 'idle' | 'waiting' | 'connecting' | 'syncing' | 'success' | 'error';

export interface SyncStatusUpdate {
  phase: SyncPhase;
  message: string;
}

export function generateSyncCode(): string {
  const word = CALM_WORDS[Math.floor(Math.random() * CALM_WORDS.length)];
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `${word}-${digits}`;
}

export function normalizeSyncCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .trim();
}

export function loadSavedSyncCode(): string {
  try {
    return localStorage.getItem(SYNC_CODE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveSyncCode(code: string): void {
  try {
    const cleaned = normalizeSyncCode(code);
    if (cleaned) {
      localStorage.setItem(SYNC_CODE_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(SYNC_CODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadLastSyncedAt(): string | null {
  try {
    return localStorage.getItem(LAST_SYNCED_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveLastSyncedAt(iso: string): void {
  try {
    localStorage.setItem(LAST_SYNCED_STORAGE_KEY, iso);
  } catch {
    // Ignore storage errors
  }
}

interface SyncPacket {
  type: 'anchor-sync-offer' | 'anchor-sync-merged';
  state: AppState;
}

function isSyncPacket(data: unknown): data is SyncPacket {
  return Boolean(
    data &&
      typeof data === 'object' &&
      'type' in data &&
      'state' in data &&
      ((data as SyncPacket).type === 'anchor-sync-offer' ||
        (data as SyncPacket).type === 'anchor-sync-merged')
  );
}

/**
 * Starts a single code-based 2-way peer-to-peer sync session.
 * Either device can tap "Sync Now" first — the first device waits on the room ID,
 * and the second device automatically joins, exchanges state, merges both sides,
 * and disconnects cleanly.
 */
export function startCodeBasedP2PSync(params: {
  code: string;
  localState: AppState;
  onStatus: (update: SyncStatusUpdate) => void;
  onMerged: (mergedState: AppState, syncedAtIso: string) => void;
}): { cancel: () => void } {
  const normalized = normalizeSyncCode(params.code);
  const peerKey = normalized.replace(/[^A-Z0-9]/g, '').toLowerCase();

  if (peerKey.length < 4) {
    params.onStatus({
      phase: 'error',
      message: 'Enter a Sync Code (at least 4 characters), or tap Generate Code.',
    });
    return { cancel: () => undefined };
  }

  const hostPeerId = `anchor-sync-v1-${peerKey}`;
  let activePeer: Peer | null = null;
  let activeConn: DataConnection | null = null;
  let finished = false;
  let timeoutHandle: number | null = null;

  const cleanup = () => {
    if (timeoutHandle !== null) {
      window.clearTimeout(timeoutHandle);
      timeoutHandle = null;
    }
    try {
      activeConn?.close();
    } catch {
      // Ignore close errors
    }
    try {
      activePeer?.destroy();
    } catch {
      // Ignore destroy errors
    }
    activeConn = null;
    activePeer = null;
  };

  const failCalmly = (reason?: string) => {
    if (finished) return;
    finished = true;
    cleanup();
    params.onStatus({
      phase: 'error',
      message:
        reason ||
        'Could not connect right now (campus or work Wi-Fi sometimes blocks direct device sync). Your data is saved safely here—just tap Sync Now again when both devices are on home Wi-Fi.',
    });
  };

  const completeSync = (merged: AppState) => {
    if (finished) return;
    finished = true;
    const nowIso = new Date().toISOString();
    saveLastSyncedAt(nowIso);
    params.onMerged(merged, nowIso);
    params.onStatus({
      phase: 'success',
      message: 'Synced! Both devices now have your latest merged classes, tasks, and notes.',
    });
    // Small delay so the final packet flushes cleanly before closing socket
    window.setTimeout(cleanup, 400);
  };

  const startJoiner = () => {
    if (finished) return;
    cleanup();
    params.onStatus({
      phase: 'connecting',
      message: `Found your other device (${normalized}). Connecting directly...`,
    });

    const joinPeer = new Peer();
    activePeer = joinPeer;

    timeoutHandle = window.setTimeout(() => failCalmly(), 25000);

    joinPeer.on('open', () => {
      if (finished) return;
      const conn = joinPeer.connect(hostPeerId, { reliable: true });
      activeConn = conn;

      conn.on('open', () => {
        if (finished) return;
        params.onStatus({
          phase: 'syncing',
          message: 'Connected! Merging changes from both devices...',
        });
        const packet: SyncPacket = {
          type: 'anchor-sync-offer',
          state: params.localState,
        };
        conn.send(packet);
      });

      conn.on('data', (data) => {
        if (finished || !isSyncPacket(data)) return;
        if (data.type === 'anchor-sync-merged') {
          const finalState = mergeAppStates(params.localState, data.state);
          completeSync(finalState);
        }
      });

      conn.on('error', () => failCalmly());
    });

    joinPeer.on('error', () => failCalmly());
  };

  // First try acting as the waiting host for this Sync Code
  params.onStatus({
    phase: 'connecting',
    message: `Preparing direct sync for code ${normalized}...`,
  });

  const hostPeer = new Peer(hostPeerId);
  activePeer = hostPeer;

  timeoutHandle = window.setTimeout(() => {
    failCalmly(
      `No second device joined with code ${normalized} within 60 seconds. Make sure both devices are open and tap Sync Now together.`
    );
  }, 60000);

  hostPeer.on('open', () => {
    if (finished) return;
    params.onStatus({
      phase: 'waiting',
      message: `Waiting for your other device... Open Anchor there, enter ${normalized}, and tap Sync Now.`,
    });
  });

  hostPeer.on('connection', (conn) => {
    if (finished) return;
    activeConn = conn;
    params.onStatus({
      phase: 'syncing',
      message: 'Device connected! Merging changes from both sides...',
    });

    conn.on('data', (data) => {
      if (finished || !isSyncPacket(data)) return;
      if (data.type === 'anchor-sync-offer') {
        const merged = mergeAppStates(params.localState, data.state);
        const reply: SyncPacket = {
          type: 'anchor-sync-merged',
          state: merged,
        };
        conn.send(reply);
        completeSync(merged);
      }
    });

    conn.on('error', () => failCalmly());
  });

  hostPeer.on('error', (err) => {
    if (finished) return;
    // If another device already claimed this Sync Code, join it as the second device!
    if (err && typeof err === 'object' && 'type' in err && err.type === 'unavailable-id') {
      startJoiner();
      return;
    }
    failCalmly();
  });

  return {
    cancel: () => {
      if (finished) return;
      finished = true;
      cleanup();
      params.onStatus({ phase: 'idle', message: '' });
    },
  };
}
