import { useEffect, useState } from 'react';
import { Pause, Play, Wind, X } from 'lucide-react';

interface OverwhelmDrawerProps {
  open: boolean;
  gentleMode: boolean;
  onClose: () => void;
  onToggleGentleMode: () => void;
}

type BreathPhase = 'inhale' | 'hold' | 'exhale';

const PHASE_CONFIG: { phase: BreathPhase; label: string; seconds: number }[] = [
  { phase: 'inhale', label: 'Breathe in', seconds: 4 },
  { phase: 'hold', label: 'Hold gently', seconds: 4 },
  { phase: 'exhale', label: 'Breathe out', seconds: 6 },
];

export function OverwhelmDrawer({
  open,
  gentleMode,
  onClose,
  onToggleGentleMode,
}: OverwhelmDrawerProps) {
  const [breathing, setBreathing] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [phaseSecLeft, setPhaseSecLeft] = useState(PHASE_CONFIG[0].seconds);
  const [cyclesDone, setCyclesDone] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setBreathing(false);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !breathing) return;
    const timer = window.setInterval(() => {
      setPhaseSecLeft((prev) => {
        if (prev > 1) return prev - 1;
        const nextIdx = (phaseIdx + 1) % PHASE_CONFIG.length;
        setPhaseIdx(nextIdx);
        if (nextIdx === 0) setCyclesDone((c) => c + 1);
        return PHASE_CONFIG[nextIdx].seconds;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, breathing, phaseIdx]);

  if (!open) return null;

  const current = PHASE_CONFIG[phaseIdx];

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Calm reset tools"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Wind size={18} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: 18 }}>Take a breath</h2>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onClose}
            aria-label="Close calm reset drawer"
          >
            <X size={18} />
          </button>
        </div>

        <p style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
          Feeling overwhelmed is a signal that too much is on screen at once—not a personal
          failure. Slow down for a minute, then pick one small step.
        </p>

        {/* Paced Breathing */}
        <div className="breath-stage">
          <div
            className={`breath-circle ${breathing ? current.phase : ''}`}
            aria-live="polite"
          >
            {breathing ? current.label : '4 · 4 · 6'}
          </div>
          <p className="tabular" style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            {breathing
              ? `${current.label} · ${phaseSecLeft}s (Cycle ${cyclesDone + 1})`
              : 'Inhale 4s · Hold 4s · Exhale 6s'}
          </p>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => {
              if (!breathing) {
                setPhaseIdx(0);
                setPhaseSecLeft(PHASE_CONFIG[0].seconds);
                setCyclesDone(0);
              }
              setBreathing((b) => !b);
            }}
          >
            {breathing ? <Pause size={14} /> : <Play size={14} />}
            {breathing ? 'Pause breathing' : 'Start 1-minute breathing'}
          </button>
        </div>

        {/* Simplify Today (Gentle Mode) */}
        <div
          className="surface surface-compact"
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <h3 style={{ fontSize: 15 }}>Simplify Today (Gentle Mode)</h3>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Hides the rest of your backlog on the Right Now screen and surfaces only one short,
            low-energy task so you can build momentum gently.
          </p>
          <button
            type="button"
            id="btn-toggle-gentle-mode"
            className={`btn ${gentleMode ? 'btn-primary' : ''}`}
            onClick={onToggleGentleMode}
          >
            {gentleMode ? 'Gentle Mode is Active (Turn off)' : 'Turn on Gentle Mode'}
          </button>
        </div>

        {/* Grounding reminders */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h3 style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Quick grounding</h3>
          <ul
            style={{
              margin: 0,
              paddingLeft: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              fontSize: 13.5,
              color: 'var(--text-secondary)',
            }}
          >
            <li>You only need to start for 5 minutes—stopping after 5 minutes still counts.</li>
            <li>Moving a task to tomorrow is planning, not failing.</li>
            <li>Drop your shoulders and unclench your jaw.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
