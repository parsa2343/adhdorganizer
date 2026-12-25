import { useMemo, useState } from 'react';
import { Calendar, Check, Compass, SlidersHorizontal } from 'lucide-react';
import {
  ALL_CATEGORIES,
  CATEGORY_META,
  type CourseClass,
  type SemesterConfig,
  type StudyItem,
  type TaskCategory,
} from '../types';
import { WORK_COLOR, hexToRgba } from '../utils/colors';
import {
  addDays,
  formatShortDate,
  getSemesterWeek,
  todayIso,
} from '../utils/dates';

interface GlobalChartViewProps {
  semester: SemesterConfig;
  classes: CourseClass[];
  items: StudyItem[];
  onUpdateSemester: (next: SemesterConfig) => void;
  onFocusItem: (itemId: string) => void;
  onToggleItem: (itemId: string) => void;
}

export function GlobalChartView({
  semester,
  classes,
  items,
  onUpdateSemester,
  onFocusItem,
  onToggleItem,
}: GlobalChartViewProps) {
  const today = todayIso();
  const currentWeek = getSemesterWeek(today, semester.startDate);

  const [classFilter, setClassFilter] = useState<string>('all'); // 'all' | 'work' | classId
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'all'>('all');
  const [showCompleted, setShowCompleted] = useState(true);
  const [editingSemester, setEditingSemester] = useState(false);

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes]
  );

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (!showCompleted && item.completed) return false;
      if (classFilter === 'work' && item.classId !== null) return false;
      if (classFilter !== 'all' && classFilter !== 'work' && item.classId !== classFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [items, classFilter, categoryFilter, showCompleted]);

  const weeks = useMemo(() => {
    const arr = [];
    for (let w = 1; w <= semester.totalWeeks; w += 1) {
      const startIso = addDays(semester.startDate, (w - 1) * 7);
      const endIso = addDays(startIso, 6);
      const weekItems = filteredItems
        .filter((item) => {
          const itemWeek = getSemesterWeek(item.dueDate, semester.startDate);
          if (w === 1 && itemWeek < 1) return true;
          if (w === semester.totalWeeks && itemWeek > semester.totalWeeks) return true;
          return itemWeek === w;
        })
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

      const openLoad = weekItems
        .filter((i) => !i.completed)
        .reduce(
          (acc, i) =>
            acc +
            (i.category === 'exam'
              ? 4
              : i.category === 'test'
                ? 3
                : i.category === 'assignment'
                  ? 2
                  : 1),
          0
        );

      arr.push({
        week: w,
        startIso,
        endIso,
        items: weekItems,
        openLoad,
      });
    }
    return arr;
  }, [semester, filteredItems]);

  return (
    <section aria-label="Global Semester Chart">
      <div className="page-header">
        <div>
          <h1 className="page-title">Global Semester Chart</h1>
          <p className="page-subtitle">
            Every class, assignment, test, quiz, lab, catchup session, and work item in one calm
            semester map.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setEditingSemester((v) => !v)}
        >
          <SlidersHorizontal size={14} />
          Term dates ({semester.totalWeeks} wks)
        </button>
      </div>

      {editingSemester && (
        <div
          className="surface surface-compact"
          style={{ marginBottom: 18, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}
        >
          <div className="field">
            <label className="field-label">Term name</label>
            <input
              className="input"
              value={semester.name}
              onChange={(e) => onUpdateSemester({ ...semester, name: e.target.value })}
            />
          </div>
          <div className="field">
            <label className="field-label">Week 1 start (Monday)</label>
            <input
              type="date"
              className="input mono"
              value={semester.startDate}
              onChange={(e) => onUpdateSemester({ ...semester, startDate: e.target.value })}
            />
          </div>
          <div className="field">
            <label className="field-label">Total weeks</label>
            <input
              type="number"
              min={4}
              max={20}
              className="input tabular"
              value={semester.totalWeeks}
              onChange={(e) =>
                onUpdateSemester({
                  ...semester,
                  totalWeeks: Math.max(4, Math.min(20, Number(e.target.value) || 12)),
                })
              }
            />
          </div>
        </div>
      )}

      {/* Calm Filters */}
      <div className="chart-controls">
        <div className="filter-row" role="group" aria-label="Filter by class">
          <button
            type="button"
            className={`filter-chip ${classFilter === 'all' ? 'active' : ''}`}
            onClick={() => setClassFilter('all')}
          >
            All Classes + Work
          </button>
          {classes.map((cls) => (
            <button
              key={cls.id}
              type="button"
              className={`filter-chip ${classFilter === cls.id ? 'active' : ''}`}
              onClick={() => setClassFilter(cls.id)}
            >
              <span
                className="color-dot"
                style={{ backgroundColor: cls.color }}
                aria-hidden="true"
              />
              {cls.code}
            </button>
          ))}
          <button
            type="button"
            className={`filter-chip ${classFilter === 'work' ? 'active' : ''}`}
            onClick={() => setClassFilter('work')}
          >
            <span
              className="color-dot"
              style={{ backgroundColor: WORK_COLOR }}
              aria-hidden="true"
            />
            Work
          </button>
        </div>

        <div className="filter-row" role="group" aria-label="Filter by category">
          <button
            type="button"
            className={`filter-chip ${categoryFilter === 'all' ? 'active' : ''}`}
            onClick={() => setCategoryFilter('all')}
          >
            All Categories
          </button>
          {ALL_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`filter-chip ${categoryFilter === cat ? 'active' : ''}`}
              onClick={() => setCategoryFilter(cat)}
            >
              {CATEGORY_META[cat].label}
            </button>
          ))}
          <label
            style={{
              marginLeft: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              color: 'var(--text-secondary)',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
            />
            Show completed
          </label>
        </div>
      </div>

      {/* Unified Horizontal Semester Timeline */}
      <div className="semester-grid-scroll">
        <div className="semester-grid">
          {weeks.map((wk) => {
            const isCurrent = wk.week === currentWeek;
            const loadPct = Math.min(100, (wk.openLoad / 7) * 100);
            const isHeavy = wk.openLoad >= 5;

            return (
              <div
                key={wk.week}
                className={`week-column ${isCurrent ? 'current-week' : ''}`}
              >
                <div className="week-col-header">
                  <span className="week-label tabular">
                    Week {wk.week}
                    {isCurrent && (
                      <span
                        style={{
                          marginLeft: 6,
                          fontSize: 11.5,
                          color: 'var(--accent)',
                          fontWeight: 500,
                        }}
                      >
                        Now
                      </span>
                    )}
                  </span>
                  <span className="week-range tabular">
                    {formatShortDate(wk.startIso)} – {formatShortDate(wk.endIso)}
                  </span>
                </div>

                {/* Gentle Workload Radar */}
                <div className="workload-meter" title="Estimated workload for this week">
                  <div className="workload-bar" aria-hidden="true">
                    <div
                      className={`workload-fill ${isHeavy ? 'heavy' : ''}`}
                      style={{ width: `${loadPct}%` }}
                    />
                  </div>
                  <span className="tabular">
                    {isHeavy ? 'Busy week' : `${wk.items.length} item${wk.items.length === 1 ? '' : 's'}`}
                  </span>
                </div>

                {wk.items.length === 0 ? (
                  <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 8 }}>
                    Clear week
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {wk.items.map((item) => {
                      const cls = item.classId ? classMap.get(item.classId) : null;
                      const color = cls ? cls.color : WORK_COLOR;
                      const isExam = item.category === 'exam';
                      return (
                        <div
                          key={item.id}
                          className={`chart-item ${item.completed ? 'done' : ''}`}
                          style={{
                            backgroundColor: isExam
                              ? 'var(--exam-soft)'
                              : hexToRgba(color, 0.08),
                            borderColor: isExam
                              ? 'var(--exam)'
                              : hexToRgba(color, 0.28),
                          }}
                        >
                          <div className="chart-item-top">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                              <span
                                className="color-dot"
                                style={{ backgroundColor: color }}
                                aria-hidden="true"
                              />
                              <span>
                                {cls ? cls.code : 'Work'} · {CATEGORY_META[item.category].shortLabel}
                              </span>
                            </span>
                            <span className="tabular">{formatShortDate(item.dueDate)}</span>
                          </div>

                          <div className="chart-item-title">{item.title}</div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 6,
                              marginTop: 4,
                            }}
                          >
                            <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                              {item.weightPercent ? `${item.weightPercent}%` : `${item.durationMinutes}m`}
                            </span>
                            <div style={{ display: 'flex', gap: 4 }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                style={{ padding: '3px 6px', fontSize: 11.5 }}
                                onClick={() => onToggleItem(item.id)}
                                title={item.completed ? 'Mark incomplete' : 'Mark complete'}
                              >
                                <Check size={12} />
                              </button>
                              {!item.completed && (
                                <button
                                  type="button"
                                  className="btn btn-soft btn-sm"
                                  style={{ padding: '3px 7px', fontSize: 11.5 }}
                                  onClick={() => onFocusItem(item.id)}
                                  title="Focus on this in Right Now"
                                >
                                  <Compass size={12} />
                                  Focus
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <p
        style={{
          marginTop: 14,
          fontSize: 13,
          color: 'var(--text-muted)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Calendar size={14} />
        Tip: Spot amber "Busy week" bars early and pull one task into the week before.
      </p>
    </section>
  );
}
