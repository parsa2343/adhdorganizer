import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  List,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ALL_CATEGORIES,
  CATEGORY_META,
  type CourseClass,
  type EnergyLevel,
  type SemesterConfig,
  type StudyItem,
  type TaskCategory,
} from '../types';
import { WORK_COLOR, createId } from '../utils/colors';
import {
  addDays,
  formatCalmRelativeDate,
  formatDuration,
  formatWeekdayShort,
  parseIsoDate,
  toIsoDate,
  todayIso,
} from '../utils/dates';

interface ScheduleViewProps {
  semester: SemesterConfig;
  classes: CourseClass[];
  items: StudyItem[];
  onAddItem: (item: StudyItem) => void;
  onToggleItem: (itemId: string) => void;
  onMoveToTomorrow: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onFocusItem: (itemId: string) => void;
  onSmartPlanAll: () => string;
}

type ScheduleMode = 'list' | 'calendar';

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function buildCalendarMonthGrid(year: number, monthIndex: number): { iso: string; inMonth: boolean }[] {
  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0);
  const startDow = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = startDow === 0 ? -6 : 1 - startDow;
  const gridStart = new Date(year, monthIndex, 1 + offsetToMonday, 12, 0, 0);

  const cells: { iso: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i += 1) {
    const dt = new Date(gridStart);
    dt.setDate(gridStart.getDate() + i);
    cells.push({
      iso: toIsoDate(dt),
      inMonth: dt.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function ScheduleView({
  semester,
  classes,
  items,
  onAddItem,
  onToggleItem,
  onMoveToTomorrow,
  onDeleteItem,
  onFocusItem,
  onSmartPlanAll,
}: ScheduleViewProps) {
  const today = todayIso();
  const todayDate = parseIsoDate(today);

  const [viewMode, setViewMode] = useState<ScheduleMode>('list');
  const [energyFilter, setEnergyFilter] = useState<EnergyLevel | 'all'>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'school' | 'work'>('all');
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'all'>('all');
  const [planFeedback, setPlanFeedback] = useState<string | null>(null);

  // Calendar state
  const [calYear, setCalYear] = useState(todayDate.getFullYear());
  const [calMonth, setCalMonth] = useState(todayDate.getMonth());
  const [selectedDay, setSelectedDay] = useState(today);

  // Quick add form
  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState<string>('work');
  const [category, setCategory] = useState<TaskCategory>('work');
  const [scheduledDate, setScheduledDate] = useState(today);
  const [scheduledTime, setScheduledTime] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [energy, setEnergy] = useState<EnergyLevel>('medium');

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes]
  );

  const upcomingDays = useMemo(() => {
    const days: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      days.push(addDays(today, i));
    }
    return days;
  }, [today]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (energyFilter !== 'all' && item.energy !== energyFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (scopeFilter === 'work' && item.classId !== null && item.category !== 'work') {
        return false;
      }
      if (scopeFilter === 'school' && (item.classId === null || item.category === 'work')) {
        return false;
      }
      return true;
    });
  }, [items, energyFilter, scopeFilter, categoryFilter]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, StudyItem[]>();
    for (const item of filteredItems) {
      const dateKey = item.category === 'exam' ? item.dueDate : item.scheduledDate || item.dueDate;
      if (!dateKey) continue;
      const list = map.get(dateKey) || [];
      list.push(item);
      map.set(dateKey, list);
    }
    return map;
  }, [filteredItems]);

  const todayMinutes = useMemo(() => {
    return items
      .filter((i) => !i.completed && (i.scheduledDate || i.dueDate) === today)
      .reduce((sum, i) => sum + i.durationMinutes, 0);
  }, [items, today]);

  const overCapacity = todayMinutes > semester.dailyCapacityMinutes;

  const groupedByDay = useMemo(() => {
    const earlier = filteredItems.filter(
      (i) => !i.completed && (i.scheduledDate || i.dueDate) < today
    );
    const byDate = upcomingDays.map((dayIso) => ({
      date: dayIso,
      items: filteredItems
        .filter((i) => (i.category === 'exam' ? i.dueDate : i.scheduledDate || i.dueDate) === dayIso)
        .sort((a, b) => (a.scheduledTime || '23:59').localeCompare(b.scheduledTime || '23:59')),
    }));
    const later = filteredItems
      .filter(
        (i) =>
          (i.category === 'exam' ? i.dueDate : i.scheduledDate || i.dueDate) >
          upcomingDays[upcomingDays.length - 1]
      )
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
      .slice(0, 10);
    return { earlier, byDate, later };
  }, [filteredItems, upcomingDays, today]);

  const calendarCells = useMemo(
    () => buildCalendarMonthGrid(calYear, calMonth),
    [calYear, calMonth]
  );

  const monthHeading = new Date(calYear, calMonth, 1, 12, 0, 0).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const selectedDayItems = itemsByDate.get(selectedDay) || [];

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const isWork = classId === 'work';
    onAddItem({
      id: createId('item'),
      classId: isWork ? null : classId,
      category: isWork ? 'work' : category,
      title: title.trim(),
      dueDate: scheduledDate,
      scheduledDate,
      scheduledTime: scheduledTime || undefined,
      durationMinutes: Number(durationMinutes) || 30,
      energy,
      completed: false,
      microSteps: [],
    });
    setTitle('');
    setScheduledTime('');
  };

  const renderTaskRow = (item: StudyItem) => {
    const cls = item.classId ? classMap.get(item.classId) : null;
    const color = cls ? cls.color : WORK_COLOR;
    const isExam = item.category === 'exam';
    return (
      <div
        key={item.id}
        className={`task-row ${item.completed ? 'done' : ''} ${isExam ? 'is-exam' : ''}`}
      >
        <div className="task-row-main">
          <button
            type="button"
            className={`check-btn ${item.completed ? 'checked' : ''}`}
            onClick={() => onToggleItem(item.id)}
            aria-label={`Toggle ${item.title}`}
            style={{ marginTop: 2 }}
          >
            {item.completed && <Check size={13} strokeWidth={2.5} />}
          </button>
          <div className="task-row-info">
            <span className="task-row-title">{item.title}</span>
            <div className="task-row-meta">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span className="color-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                {cls ? cls.code : 'Work'}
              </span>
              <span className={isExam ? 'pill exam-pill' : ''}>
                {CATEGORY_META[item.category].shortLabel}
              </span>
              {item.scheduledTime && <span className="mono">{item.scheduledTime}</span>}
              <span className="tabular">{formatDuration(item.durationMinutes)}</span>
              <span>{item.energy} energy</span>
            </div>
          </div>
        </div>
        <div className="task-row-actions">
          {!item.completed && (
            <>
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => onFocusItem(item.id)}
                title="Focus on this in Right Now"
              >
                <Compass size={13} />
                Focus
              </button>
              {!isExam && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: 6 }}
                  onClick={() => onMoveToTomorrow(item.id)}
                  title="Move to tomorrow"
                  aria-label={`Move ${item.title} to tomorrow`}
                >
                  <CalendarPlus size={14} />
                </button>
              )}
            </>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ padding: 6 }}
            onClick={() => onDeleteItem(item.id)}
            aria-label={`Delete ${item.title}`}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    );
  };

  return (
    <section aria-label="School and Work Schedule">
      <div className="page-header">
        <div>
          <h1 className="page-title">Schedule</h1>
          <p className="page-subtitle">
            Switch between a calm day list and a monthly calendar with exam dates highlighted.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <div className="segmented-toggle" role="group" aria-label="Schedule view mode">
            <button
              type="button"
              id="btn-schedule-list"
              className={`segmented-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              <List size={14} />
              List
            </button>
            <button
              type="button"
              id="btn-schedule-calendar"
              className={`segmented-btn ${viewMode === 'calendar' ? 'active' : ''}`}
              onClick={() => setViewMode('calendar')}
            >
              <CalendarDays size={14} />
              Calendar
            </button>
          </div>
          <button
            type="button"
            id="btn-smart-plan-schedule"
            className="btn btn-soft btn-sm"
            onClick={() => setPlanFeedback(onSmartPlanAll())}
            title="Automatically spread spaced study blocks onto lighter days before each exam"
          >
            <Sparkles size={14} />
            Plan Around Exams & Load
          </button>
        </div>
      </div>

      {planFeedback && (
        <div className="gentle-banner">
          <span>{planFeedback}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setPlanFeedback(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {overCapacity && (
        <div className="gentle-banner warm">
          <span>
            <strong>Heads up — today looks a little full ({formatDuration(todayMinutes)}).</strong>{' '}
            Consider moving one non-urgent block to tomorrow to protect your energy.
          </span>
        </div>
      )}

      {/* Filters (including separate Exams category filter) */}
      <div className="chart-controls">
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
              id={`sched-filter-cat-${cat}`}
              className={`filter-chip ${categoryFilter === cat ? 'active' : ''}`}
              style={
                cat === 'exam' && categoryFilter !== 'exam'
                  ? { borderColor: 'color-mix(in srgb, var(--exam) 45%, transparent)', color: 'var(--exam)' }
                  : undefined
              }
              onClick={() => setCategoryFilter(cat)}
            >
              {CATEGORY_META[cat].label}
            </button>
          ))}
        </div>

        <div className="filter-row">
          {(
            [
              ['all', 'School + Work'],
              ['school', 'School only'],
              ['work', 'Work only'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`filter-chip ${scopeFilter === id ? 'active' : ''}`}
              onClick={() => setScopeFilter(id)}
            >
              {label}
            </button>
          ))}

          <span style={{ width: 8 }} aria-hidden="true" />

          {(
            [
              ['all', 'Any energy'],
              ['low', 'Low energy'],
              ['medium', 'Medium'],
              ['high', 'High'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`filter-chip ${energyFilter === id ? 'active' : ''}`}
              onClick={() => setEnergyFilter(id)}
            >
              {label}
            </button>
          ))}

          <span className="pill tabular" style={{ marginLeft: 'auto' }}>
            Today: {formatDuration(todayMinutes)} / {formatDuration(semester.dailyCapacityMinutes)}
          </span>
        </div>
      </div>

      <div className="schedule-layout">
        {/* Left: List View OR Monthly Calendar View */}
        <div>
          {viewMode === 'calendar' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div className="calendar-shell">
                <div className="calendar-header">
                  <h2 style={{ fontSize: 18 }}>{monthHeading}</h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      onClick={handlePrevMonth}
                      aria-label="Previous month"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setCalYear(todayDate.getFullYear());
                        setCalMonth(todayDate.getMonth());
                        setSelectedDay(today);
                        setScheduledDate(today);
                      }}
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      onClick={handleNextMonth}
                      aria-label="Next month"
                    >
                      <ChevronRight size={15} />
                    </button>
                  </div>
                </div>

                <div className="calendar-weekdays" aria-hidden="true">
                  {WEEKDAY_LABELS.map((wd) => (
                    <span key={wd}>{wd}</span>
                  ))}
                </div>

                <div className="calendar-grid" role="grid" aria-label={monthHeading}>
                  {calendarCells.map((cell) => {
                    const dayItems = itemsByDate.get(cell.iso) || [];
                    const hasExam = dayItems.some((i) => i.category === 'exam');
                    const dayNum = Number(cell.iso.slice(8, 10));
                    const isSelected = cell.iso === selectedDay;
                    const isToday = cell.iso === today;

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        className={`calendar-day ${cell.inMonth ? '' : 'outside'} ${
                          isToday ? 'is-today' : ''
                        } ${isSelected ? 'selected' : ''} ${hasExam ? 'has-exam' : ''}`}
                        onClick={() => {
                          setSelectedDay(cell.iso);
                          setScheduledDate(cell.iso);
                        }}
                      >
                        <div className="calendar-day-top">
                          <span className="tabular">{dayNum}</span>
                          {hasExam && <span className="calendar-exam-dot">Exam</span>}
                        </div>

                        {dayItems.slice(0, 3).map((item) => {
                          const cls = item.classId ? classMap.get(item.classId) : null;
                          const color = cls ? cls.color : WORK_COLOR;
                          return (
                            <span
                              key={item.id}
                              className={`calendar-event-chip ${
                                item.category === 'exam' ? 'exam' : ''
                              }`}
                              title={item.title}
                            >
                              <span
                                className="color-dot"
                                style={{ backgroundColor: color, width: 7, height: 7 }}
                              />
                              <span>{item.title}</span>
                            </span>
                          );
                        })}

                        {dayItems.length > 3 && (
                          <span
                            className="calendar-more-label"
                            style={{ fontSize: 11, color: 'var(--text-muted)' }}
                          >
                            +{dayItems.length - 3} more
                          </span>
                        )}

                        <span className="calendar-dots-mobile" aria-hidden="true">
                          {dayItems.slice(0, 3).map((item) => {
                            const cls = item.classId ? classMap.get(item.classId) : null;
                            const color =
                              item.category === 'exam'
                                ? 'var(--exam)'
                                : cls
                                  ? cls.color
                                  : WORK_COLOR;
                            return (
                              <span
                                key={item.id}
                                className="color-dot"
                                style={{
                                  backgroundColor: color,
                                  width: item.category === 'exam' ? 7 : 5,
                                  height: item.category === 'exam' ? 7 : 5,
                                }}
                              />
                            );
                          })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Day Detail */}
              <div className="day-group">
                <div className="day-group-header">
                  <h2 className="day-group-title">
                    {selectedDay === today
                      ? `Today · ${formatWeekdayShort(selectedDay)}`
                      : formatWeekdayShort(selectedDay)}
                  </h2>
                  <span className="tabular" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    {selectedDayItems.length} item{selectedDayItems.length === 1 ? '' : 's'}
                  </span>
                </div>
                {selectedDayItems.length === 0 ? (
                  <p style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
                    Nothing scheduled on this day. Use the form on the right to add a block here.
                  </p>
                ) : (
                  <div className="task-list">{selectedDayItems.map(renderTaskRow)}</div>
                )}
              </div>
            </div>
          ) : (
            <>
              {groupedByDay.earlier.length > 0 && (
                <div className="day-group">
                  <div className="day-group-header">
                    <h2 className="day-group-title">Carried over from earlier</h2>
                    <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      No stress — focus or move to tomorrow
                    </span>
                  </div>
                  <div className="task-list">{groupedByDay.earlier.map(renderTaskRow)}</div>
                </div>
              )}

              {groupedByDay.byDate.map((group) => {
                const totalMin = group.items
                  .filter((i) => !i.completed)
                  .reduce((s, i) => s + i.durationMinutes, 0);
                return (
                  <div key={group.date} className="day-group">
                    <div className="day-group-header">
                      <h2 className="day-group-title">
                        {group.date === today
                          ? `Today · ${formatWeekdayShort(group.date)}`
                          : formatWeekdayShort(group.date)}
                      </h2>
                      {totalMin > 0 && (
                        <span className="tabular" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                          {formatDuration(totalMin)}
                        </span>
                      )}
                    </div>
                    {group.items.length === 0 ? (
                      <p style={{ fontSize: 13.5, color: 'var(--text-muted)', padding: '4px 2px' }}>
                        Nothing scheduled — open breathing room.
                      </p>
                    ) : (
                      <div className="task-list">{group.items.map(renderTaskRow)}</div>
                    )}
                  </div>
                );
              })}

              {groupedByDay.later.length > 0 && (
                <div className="day-group">
                  <div className="day-group-header">
                    <h2 className="day-group-title">Coming up later</h2>
                    <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      Next {groupedByDay.later.length} items
                    </span>
                  </div>
                  <div className="task-list">
                    {groupedByDay.later.map((item) => (
                      <div
                        key={item.id}
                        className={`task-row ${item.category === 'exam' ? 'is-exam' : ''}`}
                      >
                        <div className="task-row-info">
                          <span className="task-row-title">{item.title}</span>
                          <span className="task-row-meta tabular">
                            {item.category === 'exam' && (
                              <span className="pill exam-pill">Exam</span>
                            )}
                            {formatCalmRelativeDate(item.dueDate, today)} ·{' '}
                            {formatDuration(item.durationMinutes)}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          onClick={() => onFocusItem(item.id)}
                        >
                          Focus
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right: Quick Add School / Work Block */}
        <aside className="surface surface-compact" aria-label="Add scheduled block">
          <form
            onSubmit={handleQuickAdd}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <h2 style={{ fontSize: 16 }}>Add School or Work Block</h2>

            <div className="field">
              <label className="field-label" htmlFor="sched-title">
                What do you want to do?
              </label>
              <input
                id="sched-title"
                className="input"
                placeholder="e.g. Work shift, Final Exam, Catchup..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="sched-class">
                Context
              </label>
              <select
                id="sched-class"
                className="select"
                value={classId}
                onChange={(e) => {
                  const val = e.target.value;
                  setClassId(val);
                  if (val === 'work') setCategory('work');
                  else if (category === 'work') setCategory('catchup');
                }}
              >
                <option value="work">Work</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            {classId !== 'work' && (
              <div className="field">
                <label className="field-label" htmlFor="sched-cat">
                  Category
                </label>
                <select
                  id="sched-cat"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TaskCategory)}
                >
                  {ALL_CATEGORIES.filter((c) => c !== 'work').map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_META[cat].shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="form-grid-2">
              <div className="field">
                <label className="field-label" htmlFor="sched-date">
                  Date
                </label>
                <input
                  id="sched-date"
                  type="date"
                  className="input mono"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sched-time">
                  Time (optional)
                </label>
                <input
                  id="sched-time"
                  type="time"
                  className="input mono"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <label className="field-label" htmlFor="sched-dur">
                  Minutes
                </label>
                <input
                  id="sched-dur"
                  type="number"
                  min={5}
                  max={480}
                  className="input tabular"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="sched-energy">
                  Energy needed
                </label>
                <select
                  id="sched-energy"
                  className="select"
                  value={energy}
                  onChange={(e) => setEnergy(e.target.value as EnergyLevel)}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>

            <button type="submit" className="btn btn-primary" style={{ marginTop: 4 }}>
              <Plus size={15} />
              Add to Schedule
            </button>
          </form>
        </aside>
      </div>
    </section>
  );
}
