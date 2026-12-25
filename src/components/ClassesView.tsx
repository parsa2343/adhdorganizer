import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Compass,
  FileUp,
  Palette,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CATEGORY_META,
  CLASS_CATEGORIES,
  type CourseClass,
  type EnergyLevel,
  type StudyGuideTopic,
  type StudyItem,
  type StudyPlanSession,
  type TaskCategory,
  type TopicConfidence,
} from '../types';
import { CALM_CLASS_COLORS, createId } from '../utils/colors';
import { addDays, formatCalmRelativeDate, formatDuration, todayIso } from '../utils/dates';

interface ClassesViewProps {
  classes: CourseClass[];
  items: StudyItem[];
  semesterStartIso: string;
  onAddClass: (cls: CourseClass) => void;
  onUpdateClass: (cls: CourseClass) => void;
  onDeleteClass: (classId: string) => void;
  onAddItem: (item: StudyItem) => void;
  onToggleItem: (itemId: string) => void;
  onDeleteItem: (itemId: string) => void;
  onFocusItem: (itemId: string) => void;
  onOpenImporter: (classId: string | null) => void;
  onSmartPlanClass: (classId: string) => string;
}

type ClassSubTab = 'categories' | 'guide' | 'plan' | 'settings';

export function ClassesView({
  classes,
  items,
  semesterStartIso,
  onAddClass,
  onUpdateClass,
  onDeleteClass,
  onAddItem,
  onToggleItem,
  onDeleteItem,
  onFocusItem,
  onOpenImporter,
  onSmartPlanClass,
}: ClassesViewProps) {
  const [selectedId, setSelectedId] = useState<string>(classes[0]?.id || '');
  const [subTab, setSubTab] = useState<ClassSubTab>('categories');
  const [categoryFilter, setCategoryFilter] = useState<TaskCategory | 'all'>('all');
  const [planBanner, setPlanBanner] = useState<string | null>(null);

  // New class quick form
  const [addingClass, setAddingClass] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(
    CALM_CLASS_COLORS[classes.length % CALM_CLASS_COLORS.length].hex
  );

  // Quick add item inside class
  const [itemTitle, setItemTitle] = useState('');
  const [itemCategory, setItemCategory] = useState<TaskCategory>('assignment');
  const [itemDue, setItemDue] = useState(todayIso());
  const [itemWeight, setItemWeight] = useState('');
  const [itemDuration, setItemDuration] = useState(45);
  const [itemEnergy, setItemEnergy] = useState<EnergyLevel>('medium');

  // Quick add study guide topic
  const [topicWeek, setTopicWeek] = useState(1);
  const [topicTitle, setTopicTitle] = useState('');
  const [topicReading, setTopicReading] = useState('');
  const [topicObjective, setTopicObjective] = useState('');
  const [newQuestionText, setNewQuestionText] = useState<Record<string, string>>({});

  // Quick add study plan session
  const [planTitle, setPlanTitle] = useState('');
  const [planDate, setPlanDate] = useState(todayIso());
  const [planType, setPlanType] = useState<'catchup' | 'prep' | 'review'>('catchup');
  const [planMinutes, setPlanMinutes] = useState(20);

  const activeClass = useMemo(
    () => classes.find((c) => c.id === selectedId) || classes[0] || null,
    [classes, selectedId]
  );

  const classItems = useMemo(() => {
    if (!activeClass) return [];
    return items
      .filter((i) => i.classId === activeClass.id)
      .filter((i) => categoryFilter === 'all' || i.category === categoryFilter)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [items, activeClass, categoryFilter]);

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() && !newName.trim()) return;
    const created: CourseClass = {
      id: createId('cls'),
      code: newCode.trim() || 'CLASS',
      name: newName.trim() || newCode.trim(),
      color: newColor,
      meetingDays: [],
      studyGuide: [],
      studyPlan: [],
    };
    onAddClass(created);
    setSelectedId(created.id);
    setNewCode('');
    setNewName('');
    setAddingClass(false);
  };

  const handleAddClassItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !itemTitle.trim()) return;
    onAddItem({
      id: createId('item'),
      classId: activeClass.id,
      category: itemCategory,
      title: itemTitle.trim(),
      dueDate: itemDue,
      scheduledDate: itemDue,
      durationMinutes: Number(itemDuration) || 30,
      weightPercent: itemWeight ? Number(itemWeight) : undefined,
      energy: itemEnergy,
      completed: false,
      microSteps: [],
    });
    setItemTitle('');
    setItemWeight('');
  };

  const handleAddGuideTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !topicTitle.trim()) return;
    const nextTopic: StudyGuideTopic = {
      id: createId('sg'),
      week: Number(topicWeek) || 1,
      title: topicTitle.trim(),
      readings: topicReading.trim() ? [topicReading.trim()] : [],
      outlineObjectives: topicObjective.trim() ? [topicObjective.trim()] : [],
      userNotes: '',
      selfCheckQuestions: [],
      confidence: 'not-started',
    };
    onUpdateClass({
      ...activeClass,
      studyGuide: [...activeClass.studyGuide, nextTopic].sort((a, b) => a.week - b.week),
    });
    setTopicTitle('');
    setTopicReading('');
    setTopicObjective('');
  };

  const updateTopic = (topicId: string, updater: (t: StudyGuideTopic) => StudyGuideTopic) => {
    if (!activeClass) return;
    onUpdateClass({
      ...activeClass,
      studyGuide: activeClass.studyGuide.map((t) => (t.id === topicId ? updater(t) : t)),
    });
  };

  const handleAddPlanSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClass || !planTitle.trim()) return;
    const session: StudyPlanSession = {
      id: createId('sp'),
      week: 1,
      date: planDate,
      title: planTitle.trim(),
      durationMinutes: Number(planMinutes) || 20,
      type: planType,
      completed: false,
    };
    onUpdateClass({
      ...activeClass,
      studyPlan: [...activeClass.studyPlan, session].sort((a, b) =>
        a.date.localeCompare(b.date)
      ),
    });
    if (planType === 'catchup') {
      onAddItem({
        id: createId('item'),
        classId: activeClass.id,
        category: 'catchup',
        title: `${activeClass.code} Catchup: ${planTitle.trim()}`,
        dueDate: planDate,
        scheduledDate: planDate,
        durationMinutes: Number(planMinutes) || 20,
        energy: 'low',
        completed: false,
        microSteps: [],
      });
    }
    setPlanTitle('');
  };

  const handleGeneratePlanFromOutline = () => {
    if (!activeClass) return;
    const existingTitles = new Set(activeClass.studyPlan.map((s) => s.title.toLowerCase()));
    const catchupSessions: StudyPlanSession[] = [];

    for (const topic of activeClass.studyGuide) {
      const title = `After-class catchup: ${topic.title}`;
      if (!existingTitles.has(title.toLowerCase())) {
        catchupSessions.push({
          id: createId('sp'),
          week: topic.week,
          date: addDays(semesterStartIso, (topic.week - 1) * 7 + 2),
          title,
          durationMinutes: 20,
          type: 'catchup',
          linkedTopicId: topic.id,
          completed: false,
        });
      }
    }

    if (catchupSessions.length > 0) {
      onUpdateClass({
        ...activeClass,
        studyPlan: [...activeClass.studyPlan, ...catchupSessions].sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
      });
    }

    const summary = onSmartPlanClass(activeClass.id);
    setPlanBanner(
      catchupSessions.length > 0
        ? `Added ${catchupSessions.length} after-class catchup session${
            catchupSessions.length === 1 ? '' : 's'
          }. ${summary}`
        : summary
    );
  };

  return (
    <section aria-label="Classes and Study Guides">
      <div className="page-header">
        <div>
          <h1 className="page-title">Classes</h1>
          <p className="page-subtitle">
            Each class has its own Study Guide, Study Plan, and category tracker—built strictly
            from your course outlines.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            id="btn-open-outline-importer"
            className="btn btn-primary"
            onClick={() => onOpenImporter(activeClass?.id ?? null)}
          >
            <FileUp size={15} />
            Import Course Outline
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setAddingClass((v) => !v)}
          >
            <Plus size={15} />
            Add Class
          </button>
        </div>
      </div>

      {addingClass && (
        <form
          className="surface surface-compact"
          style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 12 }}
          onSubmit={handleCreateClass}
        >
          <h2 style={{ fontSize: 16 }}>New Class</h2>
          <div className="form-grid-2">
            <div className="field">
              <label className="field-label" htmlFor="new-class-code">
                Course code
              </label>
              <input
                id="new-class-code"
                className="input"
                placeholder="e.g. BIO 102"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="new-class-name">
                Course name
              </label>
              <input
                id="new-class-name"
                className="input"
                placeholder="e.g. Cell Biology"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="field">
            <span className="field-label">Color</span>
            <div className="color-swatch-grid">
              {CALM_CLASS_COLORS.map((preset) => (
                <button
                  key={preset.hex}
                  type="button"
                  className={`color-swatch ${newColor === preset.hex ? 'selected' : ''}`}
                  style={{ backgroundColor: preset.hex }}
                  title={preset.name}
                  onClick={() => setNewColor(preset.hex)}
                />
              ))}
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                aria-label="Custom class color"
                style={{ width: 28, height: 28, border: 'none', background: 'transparent' }}
              />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn btn-ghost" onClick={() => setAddingClass(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Create Class
            </button>
          </div>
        </form>
      )}

      {classes.length === 0 ? (
        <div className="empty-state">
          <BookOpen size={26} strokeWidth={1.6} style={{ color: 'var(--accent)' }} />
          <h2>No classes added yet</h2>
          <p>
            Paste or upload a course outline (PDF, Markdown, or text) to automatically build your
            per-class Study Guide, Study Plan, and Global Semester Chart.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onOpenImporter(null)}
          >
            <FileUp size={15} />
            Import Your First Course Outline
          </button>
        </div>
      ) : (
        <div className="classes-layout">
          {/* Class Sidebar */}
          <div className="class-scroll-wrap">
            {classes.length > 1 && (
              <div className="class-scroll-hint">
                <span>Your classes ({classes.length})</span>
                <span>Swipe for more →</span>
              </div>
            )}
            <aside className="class-sidebar" aria-label="Your classes">
              {classes.map((cls) => {
                const openCount = items.filter(
                  (i) => i.classId === cls.id && !i.completed
                ).length;
                return (
                  <button
                    key={cls.id}
                    type="button"
                    className={`class-nav-btn ${activeClass?.id === cls.id ? 'active' : ''}`}
                    onClick={() => setSelectedId(cls.id)}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span
                        className="color-dot"
                        style={{ backgroundColor: cls.color }}
                        aria-hidden="true"
                      />
                      <span
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          minWidth: 0,
                        }}
                      >
                        <strong style={{ fontSize: 13.5, fontWeight: 600 }}>{cls.code}</strong>
                        <span
                          style={{
                            fontSize: 12.5,
                            color: 'var(--text-muted)',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {cls.name}
                        </span>
                      </span>
                    </span>
                    <span className="pill tabular">{openCount}</span>
                  </button>
                );
              })}
            </aside>
          </div>

          {/* Active Class Workspace */}
          {activeClass && (
            <div className="surface" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      backgroundColor: activeClass.color,
                      flexShrink: 0,
                    }}
                    aria-hidden="true"
                  />
                  <div>
                    <h2 style={{ fontSize: 20 }}>
                      {activeClass.code} — {activeClass.name}
                    </h2>
                    {activeClass.meetingDays.length > 0 && (
                      <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                        Meets {activeClass.meetingDays.join(', ')}
                        {activeClass.meetingTime ? ` · ${activeClass.meetingTime}` : ''}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onOpenImporter(activeClass.id)}
                >
                  <FileUp size={14} />
                  Import / Update Outline
                </button>
              </div>

              {/* Sub-tabs */}
              <div className="sub-tabs" role="tablist">
                {(
                  [
                    ['categories', 'Coursework & Catchup'],
                    ['guide', `Study Guide (${activeClass.studyGuide.length})`],
                    ['plan', `Study Plan (${activeClass.studyPlan.length})`],
                    ['settings', 'Color & Outline'],
                  ] as [ClassSubTab, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={subTab === id}
                    className={`sub-tab ${subTab === id ? 'active' : ''}`}
                    onClick={() => setSubTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* TAB 1: Categories (Assignments, Tests, Quizzes, Labs, After-Class Catchup) */}
              {subTab === 'categories' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="filter-row">
                    <button
                      type="button"
                      className={`filter-chip ${categoryFilter === 'all' ? 'active' : ''}`}
                      onClick={() => setCategoryFilter('all')}
                    >
                      All
                    </button>
                    {CLASS_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`filter-chip ${categoryFilter === cat ? 'active' : ''}`}
                        onClick={() => setCategoryFilter(cat)}
                      >
                        {CATEGORY_META[cat].label}
                      </button>
                    ))}
                  </div>

                  {/* Quick Add Item */}
                  <form
                    onSubmit={handleAddClassItem}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      padding: 14,
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="form-grid-2">
                      <div className="field">
                        <label className="field-label" htmlFor="class-item-title">
                          Add exam, test, quiz, assignment, lab, or catchup
                        </label>
                        <input
                          id="class-item-title"
                          className="input"
                          placeholder="e.g. Lab 3 or Midterm Exam"
                          value={itemTitle}
                          onChange={(e) => setItemTitle(e.target.value)}
                          required
                        />
                      </div>
                      <div className="field">
                        <label className="field-label" htmlFor="class-item-cat">
                          Category
                        </label>
                        <select
                          id="class-item-cat"
                          className="select"
                          value={itemCategory}
                          onChange={(e) => {
                            const cat = e.target.value as TaskCategory;
                            setItemCategory(cat);
                            setItemDuration(CATEGORY_META[cat].defaultMinutes);
                            setItemEnergy(CATEGORY_META[cat].defaultEnergy);
                          }}
                        >
                          {CLASS_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {CATEGORY_META[cat].shortLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(136px, 1fr))',
                        gap: 8,
                        alignItems: 'center',
                      }}
                    >
                      <input
                        type="date"
                        className="input mono"
                        value={itemDue}
                        onChange={(e) => setItemDue(e.target.value)}
                        aria-label="Due date"
                      />
                      <input
                        type="number"
                        className="input tabular"
                        placeholder="Weight %"
                        min={0}
                        max={100}
                        value={itemWeight}
                        onChange={(e) => setItemWeight(e.target.value)}
                      />
                      <input
                        type="number"
                        className="input tabular"
                        placeholder="Mins"
                        min={5}
                        max={300}
                        value={itemDuration}
                        onChange={(e) => setItemDuration(Number(e.target.value))}
                      />
                      <select
                        className="select"
                        value={itemEnergy}
                        onChange={(e) => setItemEnergy(e.target.value as EnergyLevel)}
                      >
                        <option value="low">Low energy</option>
                        <option value="medium">Medium energy</option>
                        <option value="high">High energy</option>
                      </select>
                      <button type="submit" className="btn btn-primary">
                        <Plus size={14} />
                        Add
                      </button>
                    </div>
                  </form>

                  {/* Items List */}
                  {classItems.length === 0 ? (
                    <p style={{ fontSize: 14, color: 'var(--text-muted)', padding: '12px 2px' }}>
                      No items in this category yet.
                    </p>
                  ) : (
                    <div className="task-list">
                      {classItems.map((item) => (
                        <div key={item.id} className={`task-row ${item.completed ? 'done' : ''}`}>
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
                                <span className="pill">
                                  {CATEGORY_META[item.category].shortLabel}
                                </span>
                                <span className="tabular">
                                  {formatCalmRelativeDate(item.dueDate)}
                                </span>
                                <span className="tabular">
                                  {formatDuration(item.durationMinutes)}
                                </span>
                                {item.weightPercent ? (
                                  <span className="tabular">{item.weightPercent}%</span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                          <div className="task-row-actions">
                            {!item.completed && (
                              <button
                                type="button"
                                className="btn btn-soft btn-sm"
                                onClick={() => onFocusItem(item.id)}
                                title="Focus on this in Right Now"
                              >
                                <Compass size={13} />
                                Focus
                              </button>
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
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Per-Class Study Guide (Strict Course Outline Only) */}
              {subTab === 'guide' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className="gentle-banner" style={{ marginBottom: 0 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <ShieldCheck size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                      <span>
                        <strong>Course Outline Only:</strong> This study guide holds only topics,
                        readings, objectives, and self-check questions from your syllabus and your
                        own notes.
                      </span>
                    </span>
                  </div>

                  {/* Add Topic from Outline */}
                  <form
                    onSubmit={handleAddGuideTopic}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      padding: 14,
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-canvas)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="topic-add-row">
                      <div className="field">
                        <label className="field-label" htmlFor="topic-week-input">
                          Week
                        </label>
                        <input
                          id="topic-week-input"
                          type="number"
                          min={1}
                          max={20}
                          className="input tabular"
                          value={topicWeek}
                          onChange={(e) => setTopicWeek(Number(e.target.value))}
                          placeholder="1"
                        />
                      </div>
                      <div className="field">
                        <label className="field-label" htmlFor="topic-title-input">
                          Outline topic title
                        </label>
                        <input
                          id="topic-title-input"
                          className="input"
                          placeholder="e.g. Memory Retrieval"
                          value={topicTitle}
                          onChange={(e) => setTopicTitle(e.target.value)}
                          required
                        />
                      </div>
                    </div>
                    <div className="form-grid-2">
                      <div className="field">
                        <label className="field-label" htmlFor="topic-reading-input">
                          Reading from outline (optional)
                        </label>
                        <input
                          id="topic-reading-input"
                          className="input"
                          placeholder="e.g. Ch. 4, pp. 82–104"
                          value={topicReading}
                          onChange={(e) => setTopicReading(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label className="field-label" htmlFor="topic-obj-input">
                          Learning objective from outline (optional)
                        </label>
                        <input
                          id="topic-obj-input"
                          className="input"
                          placeholder="e.g. Compare recall vs. recognition"
                          value={topicObjective}
                          onChange={(e) => setTopicObjective(e.target.value)}
                        />
                      </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="submit" className="btn btn-primary btn-sm">
                        <Plus size={14} />
                        Add Outline Topic
                      </button>
                    </div>
                  </form>

                  {activeClass.studyGuide.length === 0 ? (
                    <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>
                      No outline topics yet. Import your course outline or add a topic above.
                    </p>
                  ) : (
                    activeClass.studyGuide.map((topic) => (
                      <div key={topic.id} className="topic-block">
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span className="pill tabular">Week {topic.week}</span>
                            <h3 style={{ fontSize: 16 }}>{topic.title}</h3>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <select
                              className="select"
                              style={{ width: 'auto', padding: '5px 10px', fontSize: 12.5 }}
                              value={topic.confidence}
                              onChange={(e) =>
                                updateTopic(topic.id, (t) => ({
                                  ...t,
                                  confidence: e.target.value as TopicConfidence,
                                }))
                              }
                              aria-label="Confidence level"
                            >
                              <option value="not-started">Not started</option>
                              <option value="reviewing">Reviewing</option>
                              <option value="solid">Feels solid</option>
                            </select>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ padding: 6 }}
                              onClick={() =>
                                onUpdateClass({
                                  ...activeClass,
                                  studyGuide: activeClass.studyGuide.filter(
                                    (t) => t.id !== topic.id
                                  ),
                                })
                              }
                              aria-label={`Remove ${topic.title}`}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        {topic.readings.length > 0 && (
                          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                            <strong>Readings:</strong> {topic.readings.join(' · ')}
                          </div>
                        )}

                        {topic.outlineObjectives.length > 0 && (
                          <ul
                            style={{
                              margin: 0,
                              paddingLeft: 18,
                              fontSize: 13.5,
                              color: 'var(--text-secondary)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                            }}
                          >
                            {topic.outlineObjectives.map((obj, idx) => (
                              <li key={idx}>{obj}</li>
                            ))}
                          </ul>
                        )}

                        <div className="field">
                          <label className="field-label">Your notes & key takeaways</label>
                          <textarea
                            className="textarea"
                            style={{ minHeight: 68 }}
                            placeholder="Summarize what was covered in class in your own words..."
                            value={topic.userNotes}
                            onChange={(e) =>
                              updateTopic(topic.id, (t) => ({ ...t, userNotes: e.target.value }))
                            }
                          />
                        </div>

                        {/* Self-check questions */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <span className="field-label">Self-check questions</span>
                          {topic.selfCheckQuestions.map((q) => (
                            <div key={q.id} className={`step-row ${q.answered ? 'done' : ''}`}>
                              <button
                                type="button"
                                className={`check-btn ${q.answered ? 'checked' : ''}`}
                                onClick={() =>
                                  updateTopic(topic.id, (t) => ({
                                    ...t,
                                    selfCheckQuestions: t.selfCheckQuestions.map((item) =>
                                      item.id === q.id
                                        ? { ...item, answered: !item.answered }
                                        : item
                                    ),
                                  }))
                                }
                              >
                                {q.answered && <Check size={13} strokeWidth={2.5} />}
                              </button>
                              <span className="step-text">{q.question}</span>
                            </div>
                          ))}
                          <form
                            className="inline-add-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const q = (newQuestionText[topic.id] || '').trim();
                              if (!q) return;
                              updateTopic(topic.id, (t) => ({
                                ...t,
                                selfCheckQuestions: [
                                  ...t.selfCheckQuestions,
                                  { id: createId('sc'), question: q, answered: false },
                                ],
                              }));
                              setNewQuestionText((prev) => ({ ...prev, [topic.id]: '' }));
                            }}
                          >
                            <input
                              className="input"
                              placeholder="Write a self-quiz question..."
                              value={newQuestionText[topic.id] || ''}
                              onChange={(e) =>
                                setNewQuestionText((prev) => ({
                                  ...prev,
                                  [topic.id]: e.target.value,
                                }))
                              }
                            />
                            <button type="submit" className="btn btn-sm">
                              Add
                            </button>
                          </form>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB 3: Per-Class Study Plan & After-Class Catchup */}
              {subTab === 'plan' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: '56ch' }}>
                      Plans spaced prep blocks around your exam dates, grade weights, and daily
                      study + work load—plus short After-Class Catchup sessions.
                    </p>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={handleGeneratePlanFromOutline}
                    >
                      <Sparkles size={14} />
                      Plan Around Exams & Load
                    </button>
                  </div>

                  {planBanner && (
                    <div className="gentle-banner" style={{ marginBottom: 0 }}>
                      <span>{planBanner}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setPlanBanner(null)}
                      >
                        Dismiss
                      </button>
                    </div>
                  )}

                  <form onSubmit={handleAddPlanSession} className="plan-add-grid">
                    <input
                      className="input"
                      placeholder="Plan a catchup or study block..."
                      value={planTitle}
                      onChange={(e) => setPlanTitle(e.target.value)}
                      required
                    />
                    <select
                      className="select"
                      value={planType}
                      onChange={(e) =>
                        setPlanType(e.target.value as 'catchup' | 'prep' | 'review')
                      }
                    >
                      <option value="catchup">After-Class Catchup</option>
                      <option value="prep">Test/Quiz Prep</option>
                      <option value="review">Review</option>
                    </select>
                    <input
                      type="date"
                      className="input mono"
                      value={planDate}
                      onChange={(e) => setPlanDate(e.target.value)}
                    />
                    <input
                      type="number"
                      className="input tabular"
                      min={5}
                      max={180}
                      value={planMinutes}
                      onChange={(e) => setPlanMinutes(Number(e.target.value))}
                    />
                    <button type="submit" className="btn btn-primary">
                      Add
                    </button>
                  </form>

                  {activeClass.studyPlan.length === 0 ? (
                    <p style={{ fontSize: 14, color: 'var(--text-muted)' }}>
                      No study plan sessions yet. Click "Build Plan from Outline" or add one above.
                    </p>
                  ) : (
                    <div className="task-list">
                      {activeClass.studyPlan.map((session) => (
                        <div
                          key={session.id}
                          className={`task-row ${session.completed ? 'done' : ''}`}
                          style={{ background: 'var(--bg-canvas)' }}
                        >
                          <div className="task-row-main">
                            <button
                              type="button"
                              className={`check-btn ${session.completed ? 'checked' : ''}`}
                              onClick={() =>
                                onUpdateClass({
                                  ...activeClass,
                                  studyPlan: activeClass.studyPlan.map((s) =>
                                    s.id === session.id
                                      ? { ...s, completed: !s.completed }
                                      : s
                                  ),
                                })
                              }
                            >
                              {session.completed && <Check size={13} strokeWidth={2.5} />}
                            </button>
                            <div className="task-row-info">
                              <span className="task-row-title">{session.title}</span>
                              <div className="task-row-meta">
                                <span className="pill">
                                  {session.type === 'catchup'
                                    ? 'After-Class Catchup'
                                    : session.type === 'prep'
                                      ? 'Prep'
                                      : 'Review'}
                                </span>
                                <span className="tabular">
                                  {formatCalmRelativeDate(session.date)}
                                </span>
                                <span className="tabular">
                                  {formatDuration(session.durationMinutes)}
                                </span>
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: 6 }}
                            onClick={() =>
                              onUpdateClass({
                                ...activeClass,
                                studyPlan: activeClass.studyPlan.filter(
                                  (s) => s.id !== session.id
                                ),
                              })
                            }
                            aria-label="Delete study session"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: Color Coding & Saved Course Outline */}
              {subTab === 'settings' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <div className="field">
                    <span
                      className="field-label"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <Palette size={14} />
                      Class color coding
                    </span>
                    <div className="color-swatch-grid">
                      {CALM_CLASS_COLORS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          className={`color-swatch ${
                            activeClass.color.toLowerCase() === preset.hex.toLowerCase()
                              ? 'selected'
                              : ''
                          }`}
                          style={{ backgroundColor: preset.hex }}
                          title={preset.name}
                          aria-label={`Set color to ${preset.name}`}
                          onClick={() =>
                            onUpdateClass({ ...activeClass, color: preset.hex })
                          }
                        />
                      ))}
                      <label
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                          fontSize: 13,
                          color: 'var(--text-secondary)',
                        }}
                      >
                        Custom:
                        <input
                          type="color"
                          value={activeClass.color}
                          onChange={(e) =>
                            onUpdateClass({ ...activeClass, color: e.target.value })
                          }
                          aria-label="Custom class color"
                          style={{
                            width: 30,
                            height: 30,
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="form-grid-2">
                    <div className="field">
                      <label className="field-label">Course code</label>
                      <input
                        className="input"
                        value={activeClass.code}
                        onChange={(e) =>
                          onUpdateClass({ ...activeClass, code: e.target.value })
                        }
                      />
                    </div>
                    <div className="field">
                      <label className="field-label">Course name</label>
                      <input
                        className="input"
                        value={activeClass.name}
                        onChange={(e) =>
                          onUpdateClass({ ...activeClass, name: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="field">
                    <label className="field-label">Saved course outline (source of truth)</label>
                    <textarea
                      className="textarea mono"
                      style={{ minHeight: 140, fontSize: 12.5 }}
                      placeholder="No outline saved yet. Use Import Course Outline above."
                      value={activeClass.rawOutline || ''}
                      onChange={(e) =>
                        onUpdateClass({ ...activeClass, rawOutline: e.target.value })
                      }
                    />
                  </div>

                  <hr className="divider" />

                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-danger-soft btn-sm"
                      onClick={() => {
                        onDeleteClass(activeClass.id);
                        setSelectedId('');
                      }}
                    >
                      <Trash2 size={14} />
                      Remove this class
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
