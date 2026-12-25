import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  RotateCcw,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { PersistenceStatus } from '../utils/storage';

interface BackupModalProps {
  open: boolean;
  persistenceStatus: PersistenceStatus;
  lastBackupAt: string | null;
  isSampleData: boolean;
  onClose: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => Promise<void>;
  onStartFreshEmpty: () => void;
  onLoadSampleData: () => void;
}

export function BackupModal({
  open,
  persistenceStatus,
  lastBackupAt,
  isSampleData,
  onClose,
  onExportBackup,
  onImportBackup,
  onStartFreshEmpty,
  onLoadSampleData,
}: BackupModalProps) {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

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
      aria-label="Local storage and backup settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel" style={{ maxWidth: 540 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <HardDrive size={18} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: 18 }}>Your Data & Backups</h2>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onClose}
            aria-label="Close backup modal"
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Everything stays privately in your own browser on this device (mirrored across
          localStorage and IndexedDB). Nothing is sent to any server.
        </p>

        {/* Storage status */}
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
            Last backup:{' '}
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
            className="btn btn-primary"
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
