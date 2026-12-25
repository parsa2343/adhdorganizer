import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Trash2,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import type { AppState } from '../types';
import {
  generateSyncCode,
  loadLastSyncedAt,
  loadSavedSyncCode,
  normalizeSyncCode,
  saveSyncCode,
  startCodeBasedP2PSync,
  type SyncStatusUpdate,
} from '../utils/p2pSync';
import type { PersistenceStatus } from '../utils/storage';

interface BackupModalProps {
  open: boolean;
  appState: AppState;
  persistenceStatus: PersistenceStatus;
  lastBackupAt: string | null;
  isSampleData: boolean;
  onClose: () => void;
  onApplySyncedState: (merged: AppState) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  onStartFreshEmpty: () => void;
  onLoadSampleData: () => void;
}

export function BackupModal({
  open,
  appState,
  persistenceStatus,
  lastBackupAt,
  isSampleData,
  onClose,
  onApplySyncedState,
  onExportBackup,
  onImportBackup,
  onStartFreshEmpty,
  onLoadSampleData,
}: BackupModalProps) {
  const [syncCode, setSyncCode] = useState<string>(() => {
    const saved = loadSavedSyncCode();
    if (saved) return saved;
    const fresh = generateSyncCode();
    saveSyncCode(fresh);
    return fresh;
  });
  const [copiedCode, setCopiedCode] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => loadLastSyncedAt());
  const [syncStatus, setSyncStatus] = useState<SyncStatusUpdate>({
    phase: 'idle',
    message: '',
  });
  const activeSyncRef = useRef<{ cancel: () => void } | null>(null);

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open && activeSyncRef.current) {
      activeSyncRef.current.cancel();
      activeSyncRef.current = null;
    }
  }, [open]);

  useEffect(() => {
    return () => {
      activeSyncRef.current?.cancel();
    };
  }, []);

  if (!open) return null;

  const isSyncBusy =
    syncStatus.phase === 'waiting' ||
    syncStatus.phase === 'connecting' ||
    syncStatus.phase === 'syncing';

  const handleCodeChange = (raw: string) => {
    const normalized = normalizeSyncCode(raw).slice(0, 16);
    setSyncCode(normalized);
    saveSyncCode(normalized);
  };

  const handleGenerateNewCode = () => {
    const fresh = generateSyncCode();
    setSyncCode(fresh);
    saveSyncCode(fresh);
    setSyncStatus({ phase: 'idle', message: '' });
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(syncCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleStartSync = () => {
    if (isSyncBusy) {
      activeSyncRef.current?.cancel();
      activeSyncRef.current = null;
      return;
    }
    saveSyncCode(syncCode);
    activeSyncRef.current = startCodeBasedP2PSync({
      code: syncCode,
      localState: appState,
      onStatus: setSyncStatus,
      onMerged: (merged, syncedIso) => {
        onApplySyncedState(merged);
        setLastSyncedAt(syncedIso);
        activeSyncRef.current = null;
      },
    });
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await onImportBackup(file);
      setStatusMsg('Backup restored cleanly.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not import that backup file.');
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Device sync and backup settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 540 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <HardDrive size={18} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: 18 }}>Sync & Backups</h2>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onClose}
            aria-label="Close sync and backup modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Peer-to-Peer Device Sync with Code */}
        <div
          className="surface surface-compact"
          style={{
            background: 'var(--bg-canvas)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 15 }}>
              <Wifi size={16} style={{ color: 'var(--accent)' }} />
              Device-to-Device Sync
            </span>
            <span className="pill">No cloud needed</span>
          </div>

          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Use the same Sync Code on your phone and PC, then tap <strong>Sync Now</strong> on both
            devices together. Changes made at school stay safe offline and merge when you sync at
            home.
          </p>

          <div className="field">
            <label className="field-label" htmlFor="sync-code-input">
              Your Sync Code (saved on this device)
            </label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                id="sync-code-input"
                className="input mono"
                style={{ flex: '1 1 140px', letterSpacing: '0.06em', fontWeight: 600 }}
                value={syncCode}
                onChange={(e) => handleCodeChange(e.target.value)}
                disabled={isSyncBusy}
                placeholder="e.g. BLUE-4829"
              />
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void handleCopyCode()}
                disabled={!syncCode}
                title="Copy sync code"
              >
                {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                {copiedCode ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleGenerateNewCode}
                disabled={isSyncBusy}
                title="Generate a new sync code"
              >
                <RefreshCw size={14} />
                New
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              id="btn-p2p-sync-now"
              className={`btn ${isSyncBusy ? 'btn-danger-soft' : 'btn-primary'}`}
              onClick={handleStartSync}
            >
              <Wifi size={15} />
              {isSyncBusy ? 'Cancel Sync' : 'Sync Now'}
            </button>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Last synced: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString() : 'Not synced yet'}
            </span>
          </div>

          {syncStatus.message && (
            <div
              className={syncStatus.phase === 'error' ? '' : 'gentle-banner'}
              style={
                syncStatus.phase === 'error'
                  ? {
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--warm-soft)',
                      color: 'var(--text-primary)',
                      fontSize: 13,
                    }
                  : { marginBottom: 0, fontSize: 13 }
              }
              aria-live="polite"
            >
              {syncStatus.message}
            </div>
          )}
        </div>

        {/* Local Storage Protection */}
        <div
          className="surface surface-compact"
          style={{ background: 'var(--bg-canvas)', display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ fontSize: 13.5, fontWeight: 500 }}>Browser Storage Protection</span>
            <span className="pill">
              <CheckCircle2 size={13} style={{ color: 'var(--accent)' }} />
              {persistenceStatus === 'persisted'
                ? 'Persistent (Protected)'
                : persistenceStatus === 'standard'
                  ? 'Standard Local'
                  : 'Local Storage'}
            </span>
          </div>
          <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            Last file backup:{' '}
            {lastBackupAt ? new Date(lastBackupAt).toLocaleString() : 'Not backed up yet'}
          </p>
        </div>

        {statusMsg && (
          <div className="gentle-banner" style={{ marginBottom: 0 }}>
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--gentle-alert-soft)',
              color: 'var(--gentle-alert)',
              fontSize: 13.5,
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* Export / Import */}
        <div className="form-grid-2">
          <button
            type="button"
            id="btn-export-json"
            className="btn"
            onClick={() => {
              onExportBackup();
              setStatusMsg('Backup downloaded as .json.');
            }}
          >
            <Download size={15} />
            Export Backup (.json)
          </button>

          <label className="btn" style={{ cursor: 'pointer' }}>
            <Upload size={15} />
            Restore Backup (.json)
            <input
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={(e) => void handleImport(e.target.files?.[0])}
            />
          </label>
        </div>

        {/* Safari / Mobile PWA Tip */}
        <div
          style={{
            display: 'flex',
            gap: 10,
            padding: '12px 14px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-subtle)',
            fontSize: 13,
            color: 'var(--text-secondary)',
          }}
        >
          <Smartphone size={16} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 2 }} />
          <span>
            <strong>Using iPhone or Safari?</strong> Tap Share → <em>Add to Home Screen</em> so
            Anchor behaves like an app and avoids Safari’s 7-day inactivity storage cleanup.
          </span>
        </div>

        <hr className="divider" />

        {/* Sample / Reset */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
          {!isSampleData && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                onLoadSampleData();
                setStatusMsg('Sample semester loaded.');
              }}
            >
              <RotateCcw size={14} />
              Load Sample Semester
            </button>
          )}
          <button
            type="button"
            className="btn btn-danger-soft btn-sm"
            onClick={() => {
              onStartFreshEmpty();
              setStatusMsg('Cleared! You now have a clean blank workspace.');
            }}
          >
            <Trash2 size={14} />
            Clear All & Start Fresh
          </button>
        </div>
      </div>
    </div>
  );
}
