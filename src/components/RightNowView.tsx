import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CATEGORY_META,
  type BrainDumpNote,
  type CourseClass,
  type StudyItem,
} from '../types';
import { WORK_COLOR } from '../utils/colors';
import {
  addDays,
  formatCalmRelativeDate,
  formatDuration,
  todayIso,
} from '../utils/dates';

interface RightNowViewProps {
  items: StudyItem[];
  classes: CourseClass[];
  activeFocusItemId: string | null;
  gentleMode: boolean;
  brainDump: BrainDumpNote[];
  onSelectFocusItem: (id: string | null) => void;
  onToggleComplete: (id: string) => void;
  onMoveToTomorrow: (id: string) => void;
  onToggleMicroStep: (itemId: string, stepId: string) => void;
  onAddMicroStep: (itemId: string, text: string) => void;
  onDeleteMicroStep: (itemId: string, stepId: string) => void;
  onAddBrainDump: (text: string) => void;
  onDeleteBrainDump: (id: string) => void;
  onConvertBrainDumpToTask: (note: BrainDumpNote) => void;
  onGoToClasses: () => void;
  onDisableGentleMode: () => void;
}

const TIMER_PRESETS = [
  { label: '5m Just start', minutes: 5 },
  { label: '15m', minutes: 15 },
  { label: '25m', minutes: 25 },
  { label: '45m', minutes: 45 },
];

function playSoftChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.4);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.45);
  } catch {
    // Ignore audio context blocks
  }
}

export function RightNowView({
  items,
  classes,
  activeFocusItemId,
  gentleMode,
  brainDump,
  onSelectFocusItem,
  onToggleComplete,
  onMoveToTomorrow,
  onToggleMicroStep,
  onAddMicroStep,
  onDeleteMicroStep,
  onAddBrainDump,
  onDeleteBrainDump,
  onConvertBrainDumpToTask,
  onGoToClasses,
  onDisableGentleMode,
}: RightNowViewProps) {
  const today = todayIso();

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes]
  );

  const openItems = useMemo(() => {
    const list = items.filter((item) => !item.completed);
    return [...list].sort((a, b) => {
      const aDate = a.scheduledDate || a.dueDate;
      const bDate = b.scheduledDate || b.dueDate;
      if (aDate !== bDate) return aDate.localeCompare(bDate);
      return a.durationMinutes - b.durationMinutes;
    });
  }, [items]);

  const currentItem = useMemo(() => {
    if (openItems.length === 0) return null;
    if (gentleMode) {
      // In Gentle Mode, surface the shortest low-energy win first
      const lowEnergy = openItems.filter((i) => i.energy === 'low');
      if (lowEnergy.length > 0) {
        return [...lowEnergy].sort((a, b) => a.durationMinutes - b.durationMinutes)[0];
      }
      return [...openItems].sort((a, b) => a.durationMinutes - b.durationMinutes)[0];
    }
    if (activeFocusItemId) {
      const found = openItems.find((i) => i.id === activeFocusItemId);
      if (found) return found;
    }
    return openItems[0];
  }, [openItems, activeFocusItemId, gentleMode]);

  // Focus timer state
  const [presetMinutes, setPresetMinutes] = useState(15);
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [timerDoneMessage, setTimerDoneMessage] = useState(false);

  const [stepInput, setStepInput] = useState('');
  const [dumpOpen, setDumpOpen] = useState(false);
  const [dumpInput, setDumpInput] = useState('');
  const [showPicker, setShowPicker] = useState(false);

  const soundRef = useRef(soundEnabled);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (!isRunning) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setIsRunning(false);
          setTimerDoneMessage(true);
          if (soundRef.current) playSoftChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRunning]);

  const handleSelectPreset = (minutes: number) => {
    setIsRunning(false);
    setTimerDoneMessage(false);
    setPresetMinutes(minutes);
    setSecondsLeft(minutes * 60);
  };

  const handleResetTimer = () => {
    setIsRunning(false);
    setTimerDoneMessage(false);
    setSecondsLeft(presetMinutes * 60);
  };

  const formattedTime = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(
    secondsLeft % 60
  ).padStart(2, '0')}`;
  const totalSeconds = presetMinutes * 60;
  const progressPct =
    totalSeconds > 0 ? Math.min(100, ((totalSeconds - secondsLeft) / totalSeconds) * 100) : 0;

  const activeClass = currentItem?.classId ? classMap.get(currentItem.classId) : null;
  const accentColor = activeClass ? activeClass.color : WORK_COLOR;

  const completedTodayCount = items.filter(
    (i) => i.completed && (i.scheduledDate === today || i.dueDate === today)
  ).length;

  return (
    <section aria-label="Right Now Focus">
      <div className="page-header">
        <div>
          <h1 className="page-title">Right Now</h1>
          <p className="page-subtitle">
            Focus on one steady thing at a time. Everything else can wait safely in the background.
          </p>
        </div>
        {completedTodayCount > 0 && (
          <span className="pill tabular">
            <Check size={13} strokeWidth={2.2} />
            {completedTodayCount} finished today
          </span>
        )}
      </div>

      {gentleMode && (
        <div className="gentle-banner">
          <span>
            <strong>Gentle Mode is on.</strong> Showing just one low-effort win so today feels
            lighter.
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onDisableGentleMode}
          >
            Return to normal view
          </button>
        </div>
      )}

      {!currentItem ? (
        <div className="empty-state">
          <Sparkles size={24} strokeWidth={1.6} style={{ color: 'var(--accent)' }} />
          <h2>All clear for now</h2>
          <p>
            You have no open study or work tasks right now. Import a course outline or add a quick
            session whenever you are ready.
          </p>
          <button type="button" className="btn btn-primary" onClick={onGoToClasses}>
            Go to Classes & Outline Importer
            <ArrowRight size={15} />
          </button>
        </div>
      ) : (
        <article className="surface focus-card" aria-label="Current focus task">
          <div className="focus-meta-row">
            <span className="pill">
              <span
                className="color-dot"
                style={{ backgroundColor: accentColor }}
                aria-hidden="true"
              />
              {activeClass ? `${activeClass.code}` : 'Work'}
            </span>
            <span className="pill">{CATEGORY_META[currentItem.category].shortLabel}</span>
            <span className="pill tabular">
              {formatCalmRelativeDate(currentItem.dueDate, today)}
            </span>
            <span className="pill tabular">{formatDuration(currentItem.durationMinutes)}</span>
            <span className="pill">
              {currentItem.energy === 'low'
                ? 'Low energy'
                : currentItem.energy === 'medium'
                  ? 'Medium energy'
                  : 'High energy'}
            </span>
            {currentItem.weightPercent ? (
              <span className="pill tabular">{currentItem.weightPercent}% of grade</span>
            ) : null}
          </div>

          <div>
            <h2 className="focus-title">{currentItem.title}</h2>
            {currentItem.notes && <p className="focus-notes" style={{ marginTop: 8 }}>{currentItem.notes}</p>}
          </div>

          {/* Gentle Visual Timer */}
          <div className="timer-strip">
            <div style={{ flex: '1 1 220px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span className="timer-readout mono" aria-live="polite">
                  {formattedTime}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    id="btn-timer-toggle"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setTimerDoneMessage(false);
                      setIsRunning((r) => !r);
                    }}
                  >
                    {isRunning ? <Pause size={14} /> : <Play size={14} />}
                    {isRunning ? 'Pause' : 'Start'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-icon btn-sm"
                    onClick={handleResetTimer}
                    title="Reset timer"
                    aria-label="Reset timer"
                  >
                    <RotateCcw size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-icon btn-sm"
                    onClick={() => setSoundEnabled((s) => !s)}
                    title={soundEnabled ? 'Mute soft chime' : 'Enable soft chime'}
                    aria-label={soundEnabled ? 'Mute soft chime' : 'Enable soft chime'}
                  >
                    {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                  </button>
                </div>
              </div>
              <div className="timer-progress-track" aria-hidden="true">
                <div className="timer-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              {timerDoneMessage && (
                <p style={{ marginTop: 8, fontSize: 13, color: 'var(--accent)' }}>
                  Nice work showing up. Take a breath, stop here, or start another short block.
                </p>
              )}
            </div>

            <div className="preset-group" role="group" aria-label="Timer length presets">
              {TIMER_PRESETS.map((preset) => (
                <button
                  key={preset.minutes}
                  type="button"
                  className={`filter-chip ${presetMinutes === preset.minutes ? 'active' : ''}`}
                  onClick={() => handleSelectPreset(preset.minutes)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Micro-steps for low-friction starts */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: 14, color: 'var(--text-secondary)', fontWeight: 500 }}>
                Tiny starter steps
              </h3>
              {currentItem.microSteps.length > 0 && (
                <span className="tabular" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  {currentItem.microSteps.filter((s) => s.done).length} /{' '}
                  {currentItem.microSteps.length} done
                </span>
              )}
            </div>

            {currentItem.microSteps.length > 0 && (
              <div className="steps-list">
                {currentItem.microSteps.map((step) => (
                  <div key={step.id} className={`step-row ${step.done ? 'done' : ''}`}>
                    <button
                      type="button"
                      className={`check-btn ${step.done ? 'checked' : ''}`}
                      onClick={() => onToggleMicroStep(currentItem.id, step.id)}
                      aria-label={step.done ? `Uncheck ${step.text}` : `Complete ${step.text}`}
                    >
                      {step.done && <Check size={13} strokeWidth={2.5} />}
                    </button>
                    <span className="step-text">{step.text}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: 4 }}
                      onClick={() => onDeleteMicroStep(currentItem.id, step.id)}
                      aria-label={`Remove step ${step.text}`}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form
              className="inline-add-form"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = stepInput.trim();
                if (!trimmed) return;
                onAddMicroStep(currentItem.id, trimmed);
                setStepInput('');
              }}
            >
              <input
                type="text"
                className="input"
                placeholder="Add a tiny 2-minute step (e.g. Open notes and read prompt)..."
                value={stepInput}
                onChange={(e) => setStepInput(e.target.value)}
              />
              <button type="submit" className="btn">
                <Plus size={15} />
                Add
              </button>
            </form>
          </div>

          {/* Compassionate Actions */}
          <div className="focus-actions">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                id="btn-mark-focus-done"
                className="btn btn-primary"
                onClick={() => {
                  setIsRunning(false);
                  onToggleComplete(currentItem.id);
                }}
              >
                <Check size={15} strokeWidth={2.2} />
                Mark complete
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setIsRunning(false);
                  onMoveToTomorrow(currentItem.id);
                }}
                title={`Move scheduled date to ${addDays(today, 1)} with zero guilt`}
              >
                <CalendarPlus size={15} />
                Move to tomorrow
              </button>
            </div>

            {!gentleMode && openItems.length > 1 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowPicker((v) => !v)}
              >
                Switch focus task ({openItems.length - 1} more)
                {showPicker ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            )}
          </div>

          {showPicker && !gentleMode && (
            <div className="task-list" style={{ paddingTop: 4 }}>
              {openItems
                .filter((i) => i.id !== currentItem.id)
                .slice(0, 8)
                .map((item) => {
                  const cls = item.classId ? classMap.get(item.classId) : null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className="step-row"
                      style={{
                        border: '1px solid var(--border-subtle)',
                        textAlign: 'left',
                        justifyContent: 'space-between',
                      }}
                      onClick={() => {
                        onSelectFocusItem(item.id);
                        setShowPicker(false);
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                        <span
                          className="color-dot"
                          style={{ backgroundColor: cls ? cls.color : WORK_COLOR }}
                        />
                        <span>{item.title}</span>
                      </span>
                      <span className="tabular" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                        {formatCalmRelativeDate(item.dueDate, today)} ·{' '}
                        {formatDuration(item.durationMinutes)}
                      </span>
                    </button>
                  );
                })}
            </div>
          )}
        </article>
      )}

      {/* Collapsible Brain Dump Scratchpad */}
      <div className="brain-dump-panel">
        <button
          type="button"
          id="btn-brain-dump-toggle"
          className="brain-dump-toggle"
          onClick={() => setDumpOpen((v) => !v)}
          aria-expanded={dumpOpen}
        >
          <span>
            Brain Dump{' '}
            <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
              — park distracting thoughts here so you can stay focused ({brainDump.length})
            </span>
          </span>
          {dumpOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {dumpOpen && (
          <div className="brain-dump-body">
            <form
              className="inline-add-form"
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = dumpInput.trim();
                if (!trimmed) return;
                onAddBrainDump(trimmed);
                setDumpInput('');
              }}
            >
              <input
                type="text"
                className="input"
                placeholder="Write down a thought, reminder, or worry and let it go..."
                value={dumpInput}
                onChange={(e) => setDumpInput(e.target.value)}
              />
              <button type="submit" className="btn">
                Park it
              </button>
            </form>

            {brainDump.length === 0 ? (
              <p style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
                Your scratchpad is clear. Anything that pops into your head can live here until
                later.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {brainDump.map((note) => (
                  <div key={note.id} className="dump-item">
                    <span>{note.text}</span>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onConvertBrainDumpToTask(note)}
                        title="Turn into a scheduled task"
                      >
                        Make task
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: 6 }}
                        onClick={() => onDeleteBrainDump(note.id)}
                        aria-label="Delete brain dump note"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
