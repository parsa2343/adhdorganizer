import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { BackupModal } from './components/BackupModal';
import { ClassesView } from './components/ClassesView';
import { GlobalChartView } from './components/GlobalChartView';
import { OutlineImporterModal } from './components/OutlineImporterModal';
import { OverwhelmDrawer } from './components/OverwhelmDrawer';
import { RightNowView } from './components/RightNowView';
import { ScheduleView } from './components/ScheduleView';
import { TopNav } from './components/TopNav';
import { createEmptyState, createSampleState } from './data/seedData';
import type {
  AppState,
  BrainDumpNote,
  CourseClass,
  NavTab,
  SemesterConfig,
  StudyGuideTopic,
  StudyItem,
  StudyPlanSession,
} from './types';
import { createId } from './utils/colors';
import { addDays, todayIso } from './utils/dates';
import {
  exportStateBackup,
  loadFromIndexedDb,
  loadStateSync,
  migrateState,
  parseBackupFile,
  requestPersistentStorage,
  saveState,
  type PersistenceStatus,
} from './utils/storage';
import { generateWorkloadAwareStudyPlan } from './utils/studyPlanner';

export function App() {
  const [state, setState] = useState<AppState>(() => loadStateSync(createSampleState()));
  const [activeTab, setActiveTab] = useState<NavTab>('now');
  const [overwhelmOpen, setOverwhelmOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [importerOpen, setImporterOpen] = useState(false);
  const [importerTargetClassId, setImporterTargetClassId] = useState<string | null>(null);
  const [persistenceStatus, setPersistenceStatus] =
    useState<PersistenceStatus>('standard');

  // Apply theme attribute & meta theme-color
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', state.theme === 'dark' ? '#14171b' : '#f3f5f8');
    }
  }, [state.theme]);

  // Persist on every state change
  useEffect(() => {
    saveState(state);
  }, [state]);

  // Request persistent storage & check IndexedDB mirror if localStorage was empty
  useEffect(() => {
    void requestPersistentStorage().then(setPersistenceStatus);

    const hasLocal = Boolean(localStorage.getItem('anchor_adhd_organizer_v1'));
    if (!hasLocal) {
      void loadFromIndexedDb().then((recovered) => {
        if (recovered) {
          setState(migrateState(recovered, createEmptyState()));
        }
      });
    }
  }, []);

  const handleToggleTheme = () => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const handleToggleComplete = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId ? { ...item, completed: !item.completed } : item
      ),
    }));
  };

  const handleMoveToTomorrow = (itemId: string) => {
    const tomorrow = addDays(todayIso(), 1);
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              scheduledDate: tomorrow,
              dueDate: item.dueDate < tomorrow ? tomorrow : item.dueDate,
            }
          : item
      ),
      activeFocusItemId: prev.activeFocusItemId === itemId ? null : prev.activeFocusItemId,
    }));
  };

  const handleToggleMicroStep = (itemId: string, stepId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              microSteps: item.microSteps.map((s) =>
                s.id === stepId ? { ...s, done: !s.done } : s
              ),
            }
          : item
      ),
    }));
  };

  const handleAddMicroStep = (itemId: string, text: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              microSteps: [...item.microSteps, { id: createId('ms'), text, done: false }],
            }
          : item
      ),
    }));
  };

  const handleDeleteMicroStep = (itemId: string, stepId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              microSteps: item.microSteps.filter((s) => s.id !== stepId),
            }
          : item
      ),
    }));
  };

  const handleAddBrainDump = (text: string) => {
    setState((prev) => ({
      ...prev,
      brainDump: [
        { id: createId('dump'), text, createdAt: new Date().toISOString() },
        ...prev.brainDump,
      ],
    }));
  };

  const handleDeleteBrainDump = (id: string) => {
    setState((prev) => ({
      ...prev,
      brainDump: prev.brainDump.filter((n) => n.id !== id),
    }));
  };

  const handleConvertBrainDumpToTask = (note: BrainDumpNote) => {
    const today = todayIso();
    const newItem: StudyItem = {
      id: createId('item'),
      classId: null,
      category: 'work',
      title: note.text,
      dueDate: today,
      scheduledDate: today,
      durationMinutes: 15,
      energy: 'low',
      completed: false,
      microSteps: [],
    };
    setState((prev) => ({
      ...prev,
      items: [newItem, ...prev.items],
      brainDump: prev.brainDump.filter((n) => n.id !== note.id),
    }));
  };

  const handleAddClass = (cls: CourseClass) => {
    setState((prev) => ({
      ...prev,
      isSampleData: false,
      classes: [...prev.classes, cls],
    }));
  };

  const handleUpdateClass = (updated: CourseClass) => {
    setState((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleDeleteClass = (classId: string) => {
    setState((prev) => ({
      ...prev,
      classes: prev.classes.filter((c) => c.id !== classId),
      items: prev.items.filter((i) => i.classId !== classId),
    }));
  };

  const handleAddItem = (item: StudyItem) => {
    setState((prev) => ({
      ...prev,
      isSampleData: false,
      items: [...prev.items, item],
    }));
  };

  const handleDeleteItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== itemId),
      activeFocusItemId: prev.activeFocusItemId === itemId ? null : prev.activeFocusItemId,
    }));
  };

  const handleFocusItem = (itemId: string) => {
    setState((prev) => ({ ...prev, activeFocusItemId: itemId }));
    setActiveTab('now');
  };

  const handleCommitOutlineImport = (payload: {
    targetClassId: string | null;
    newClass?: CourseClass;
    topics: StudyGuideTopic[];
    items: StudyItem[];
    planSessions: StudyPlanSession[];
    rawOutline: string;
  }) => {
    setState((prev) => {
      const nextClasses = payload.newClass
        ? [...prev.classes, payload.newClass]
        : prev.classes.map((c) =>
            c.id === payload.targetClassId
              ? {
                  ...c,
                  rawOutline: payload.rawOutline,
                  studyGuide: [...c.studyGuide, ...payload.topics].sort(
                    (a, b) => a.week - b.week
                  ),
                  studyPlan: [...c.studyPlan, ...payload.planSessions].sort((a, b) =>
                    a.date.localeCompare(b.date)
                  ),
                }
              : c
          );

      return {
        ...prev,
        isSampleData: false,
        classes: nextClasses,
        items: [...prev.items, ...payload.items],
        showBackupNudge: true,
      };
    });
  };

  const handleUpdateSemester = (semester: SemesterConfig) => {
    setState((prev) => ({ ...prev, semester }));
  };

  const handleExportBackup = () => {
    exportStateBackup(state);
    setState((prev) => ({
      ...prev,
      lastBackupAt: new Date().toISOString(),
      showBackupNudge: false,
    }));
  };

  const handleImportBackup = async (file: File) => {
    const text = await file.text();
    const restored = parseBackupFile(text, createEmptyState());
    setState(restored);
  };

  const handleSmartPlanStudy = (targetClassId?: string | null): string => {
    const result = generateWorkloadAwareStudyPlan({
      classes: state.classes,
      items: state.items,
      semester: state.semester,
      targetClassId: targetClassId ?? null,
    });
    if (result.newItems.length > 0) {
      setState((prev) => ({
        ...prev,
        items: [...prev.items, ...result.newItems],
        classes: prev.classes.map((c) => {
          const addedSessions = result.newPlanSessionsByClass[c.id];
          if (!addedSessions || addedSessions.length === 0) return c;
          return {
            ...c,
            studyPlan: [...c.studyPlan, ...addedSessions].sort((a, b) =>
              a.date.localeCompare(b.date)
            ),
          };
        }),
      }));
    }
    return result.summary;
  };

  return (
    <div className="app-shell">
      <TopNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        theme={state.theme}
        onToggleTheme={handleToggleTheme}
        gentleMode={state.gentleMode}
        onOpenOverwhelm={() => setOverwhelmOpen(true)}
        onOpenBackup={() => setBackupOpen(true)}
        showBackupDot={state.showBackupNudge}
      />

      <main className={`main-container ${activeTab === 'now' ? 'narrow' : ''}`}>
        {state.isSampleData && (
          <div className="gentle-banner" style={{ marginBottom: 18 }}>
            <span>
              Exploring a <strong>sample semester</strong> so you can see how Anchor works.
            </span>
            <div className="banner-actions">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setState((prev) => ({
                    ...createEmptyState(),
                    theme: prev.theme,
                  }));
                }}
              >
                Clear sample
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setImporterTargetClassId(null);
                  setImporterOpen(true);
                }}
              >
                Import course outline
              </button>
            </div>
          </div>
        )}

        {state.showBackupNudge && (
          <div className="gentle-banner warm" style={{ marginBottom: 18 }}>
            <span>
              Course outline saved locally. Want to download a quick backup copy (.json) so it stays
              safe?
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="btn btn-sm" onClick={handleExportBackup}>
                <Download size={13} />
                Save backup
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setState((prev) => ({ ...prev, showBackupNudge: false }))}
                aria-label="Dismiss backup reminder"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {activeTab === 'now' && (
          <RightNowView
            items={state.items}
            classes={state.classes}
            activeFocusItemId={state.activeFocusItemId}
            gentleMode={state.gentleMode}
            brainDump={state.brainDump}
            onSelectFocusItem={(id) =>
              setState((prev) => ({ ...prev, activeFocusItemId: id }))
            }
            onToggleComplete={handleToggleComplete}
            onMoveToTomorrow={handleMoveToTomorrow}
            onToggleMicroStep={handleToggleMicroStep}
            onAddMicroStep={handleAddMicroStep}
            onDeleteMicroStep={handleDeleteMicroStep}
            onAddBrainDump={handleAddBrainDump}
            onDeleteBrainDump={handleDeleteBrainDump}
            onConvertBrainDumpToTask={handleConvertBrainDumpToTask}
            onGoToClasses={() => setActiveTab('classes')}
            onDisableGentleMode={() =>
              setState((prev) => ({ ...prev, gentleMode: false }))
            }
          />
        )}

        {activeTab === 'chart' && (
          <GlobalChartView
            semester={state.semester}
            classes={state.classes}
            items={state.items}
            onUpdateSemester={handleUpdateSemester}
            onFocusItem={handleFocusItem}
            onToggleItem={handleToggleComplete}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleView
            semester={state.semester}
            classes={state.classes}
            items={state.items}
            onAddItem={handleAddItem}
            onToggleItem={handleToggleComplete}
            onMoveToTomorrow={handleMoveToTomorrow}
            onDeleteItem={handleDeleteItem}
            onFocusItem={handleFocusItem}
            onSmartPlanAll={() => handleSmartPlanStudy(null)}
          />
        )}

        {activeTab === 'classes' && (
          <ClassesView
            classes={state.classes}
            items={state.items}
            semesterStartIso={state.semester.startDate}
            onAddClass={handleAddClass}
            onUpdateClass={handleUpdateClass}
            onDeleteClass={handleDeleteClass}
            onAddItem={handleAddItem}
            onToggleItem={handleToggleComplete}
            onDeleteItem={handleDeleteItem}
            onFocusItem={handleFocusItem}
            onOpenImporter={(classId) => {
              setImporterTargetClassId(classId);
              setImporterOpen(true);
            }}
            onSmartPlanClass={(classId) => handleSmartPlanStudy(classId)}
          />
        )}
      </main>

      <OverwhelmDrawer
        open={overwhelmOpen}
        gentleMode={state.gentleMode}
        onClose={() => setOverwhelmOpen(false)}
        onToggleGentleMode={() =>
          setState((prev) => ({ ...prev, gentleMode: !prev.gentleMode }))
        }
      />

      <OutlineImporterModal
        open={importerOpen}
        semesterStartIso={state.semester.startDate}
        existingClasses={state.classes}
        defaultClassId={importerTargetClassId}
        onClose={() => setImporterOpen(false)}
        onCommitImport={handleCommitOutlineImport}
      />

      <BackupModal
        open={backupOpen}
        appState={state}
        persistenceStatus={persistenceStatus}
        lastBackupAt={state.lastBackupAt}
        isSampleData={state.isSampleData}
        onClose={() => setBackupOpen(false)}
        onApplySyncedState={(merged) => setState(merged)}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onStartFreshEmpty={() =>
          setState((prev) => ({ ...createEmptyState(), theme: prev.theme }))
        }
        onLoadSampleData={() =>
          setState((prev) => ({ ...createSampleState(), theme: prev.theme }))
        }
      />
    </div>
  );
}

export default App;
