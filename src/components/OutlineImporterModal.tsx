import { useState } from 'react';
import { Check, FileText, ShieldCheck, Upload, X } from 'lucide-react';
import {
  CATEGORY_META,
  CLASS_CATEGORIES,
  type CourseClass,
  type StudyGuideTopic,
  type StudyItem,
  type StudyPlanSession,
  type TaskCategory,
} from '../types';
import { CALM_CLASS_COLORS, createId } from '../utils/colors';
import { addDays } from '../utils/dates';
import {
  extractTextFromOutlineFile,
  parseCourseOutlineText,
  type ParsedAssessmentDraft,
  type ParsedTopicDraft,
} from '../utils/syllabusParser';

interface OutlineImporterModalProps {
  open: boolean;
  semesterStartIso: string;
  existingClasses: CourseClass[];
  defaultClassId?: string | null;
  onClose: () => void;
  onCommitImport: (payload: {
    targetClassId: string | null;
    newClass?: CourseClass;
    topics: StudyGuideTopic[];
    items: StudyItem[];
    planSessions: StudyPlanSession[];
    rawOutline: string;
  }) => void;
}

export function OutlineImporterModal({
  open,
  semesterStartIso,
  existingClasses,
  defaultClassId,
  onClose,
  onCommitImport,
}: OutlineImporterModalProps) {
  const [step, setStep] = useState<'input' | 'review'>('input');
  const [rawText, setRawText] = useState('');
  const [loadingFile, setLoadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Review state
  const [targetMode, setTargetMode] = useState<'new' | 'existing'>(
    defaultClassId ? 'existing' : 'new'
  );
  const [selectedClassId, setSelectedClassId] = useState<string>(
    defaultClassId || existingClasses[0]?.id || ''
  );
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseColor, setCourseColor] = useState(
    CALM_CLASS_COLORS[existingClasses.length % CALM_CLASS_COLORS.length].hex
  );
  const [meetingDays, setMeetingDays] = useState<string[]>([]);
  const [topics, setTopics] = useState<ParsedTopicDraft[]>([]);
  const [assessments, setAssessments] = useState<ParsedAssessmentDraft[]>([]);
  const [autoCatchup, setAutoCatchup] = useState(true);

  if (!open) return null;

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setLoadingFile(true);
    try {
      const extracted = await extractTextFromOutlineFile(file);
      if (!extracted.trim()) {
        setError('No readable text was found in that file. Try pasting the outline text instead.');
      } else {
        setRawText(extracted);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that file.');
    } finally {
      setLoadingFile(false);
    }
  };

  const handleParse = () => {
    setError(null);
    if (!rawText.trim()) {
      setError('Paste your course outline text or upload a .pdf, .md, or .txt file first.');
      return;
    }
    const parsed = parseCourseOutlineText(rawText, semesterStartIso);
    setCourseCode(parsed.detectedCode || 'COURSE 101');
    setCourseName(parsed.detectedName || 'Untitled Course');
    setMeetingDays(parsed.detectedMeetingDays);
    setTopics(parsed.topics);
    setAssessments(parsed.assessments);
    setStep('review');
  };

  const handleCommit = () => {
    const isCreatingNew = targetMode === 'new' || !selectedClassId;
    const classId = isCreatingNew ? createId('cls') : selectedClassId;

    const committedTopics: StudyGuideTopic[] = topics
      .filter((t) => t.include && t.title.trim())
      .map((t) => ({
        id: createId('sg'),
        week: t.week,
        title: t.title.trim(),
        outlineObjectives: t.outlineObjectives,
        readings: t.readings,
        userNotes: '',
        selfCheckQuestions: [],
        confidence: 'not-started',
      }));

    const committedItems: StudyItem[] = assessments
      .filter((a) => a.include && a.title.trim())
      .map((a) => ({
        id: createId('item'),
        classId,
        category: a.category,
        title: a.title.trim(),
        dueDate: a.dueDate,
        scheduledDate:
          a.category === 'exam' || a.category === 'test' || a.category === 'quiz'
            ? a.dueDate
            : addDays(a.dueDate, -1),
        durationMinutes: a.durationMinutes,
        weightPercent: a.weightPercent,
        energy: a.energy,
        completed: false,
        microSteps: [],
        outlineSource: a.outlineSource,
      }));

    const planSessions: StudyPlanSession[] = [];
    if (autoCatchup && committedTopics.length > 0) {
      for (const topic of committedTopics) {
        const sessionDate = addDays(semesterStartIso, (topic.week - 1) * 7 + 2);
        planSessions.push({
          id: createId('sp'),
          week: topic.week,
          date: sessionDate,
          title: `After-class catchup: ${topic.title}`,
          durationMinutes: 20,
          type: 'catchup',
          linkedTopicId: topic.id,
          completed: false,
        });
        committedItems.push({
          id: createId('item'),
          classId,
          category: 'catchup',
          title: `${isCreatingNew ? courseCode : ''} After-Class Catchup: ${topic.title}`.trim(),
          dueDate: sessionDate,
          scheduledDate: sessionDate,
          durationMinutes: 20,
          energy: 'low',
          completed: false,
          microSteps: [
            { id: createId('ms'), text: 'Review lecture notes for 5 minutes', done: false },
            { id: createId('ms'), text: 'Write 2-3 takeaways in Study Guide', done: false },
          ],
          outlineSource: `Week ${topic.week}: ${topic.title}`,
        });
      }
    }

    const newClass: CourseClass | undefined = isCreatingNew
      ? {
          id: classId,
          code: courseCode.trim() || 'COURSE',
          name: courseName.trim() || 'Untitled Course',
          color: courseColor,
          meetingDays,
          rawOutline: rawText,
          studyGuide: committedTopics,
          studyPlan: planSessions,
        }
      : undefined;

    onCommitImport({
      targetClassId: isCreatingNew ? null : classId,
      newClass,
      topics: committedTopics,
      items: committedItems,
      planSessions,
      rawOutline: rawText,
    });
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Import course outline"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FileText size={18} style={{ color: 'var(--accent)' }} />
            <h2 style={{ fontSize: 18 }}>Import Course Outline</h2>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onClose}
            aria-label="Close importer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="gentle-banner" style={{ marginBottom: 0 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span>
              <strong>Course outline only · No external information.</strong> Everything extracted
              runs locally in your browser directly from your syllabus text.
            </span>
          </span>
        </div>

        {error && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--gentle-alert-soft)',
              color: 'var(--gentle-alert)',
              fontSize: 13.5,
            }}
          >
            {error}
          </div>
        )}

        {step === 'input' ? (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <label className="btn" style={{ cursor: 'pointer' }}>
                <Upload size={15} />
                {loadingFile ? 'Reading file...' : 'Upload .pdf, .md, or .txt'}
                <input
                  type="file"
                  accept=".pdf,.md,.txt,text/plain,text/markdown,application/pdf"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleFileChange(e.target.files?.[0])}
                />
              </label>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                or paste your syllabus below
              </span>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="outline-textarea">
                Course outline text
              </label>
              <textarea
                id="outline-textarea"
                className="textarea"
                style={{ minHeight: 200 }}
                placeholder={`Example:\nBIO 102: Cell Biology (Mon/Wed)\nWeek 1: Cell Membranes (Ch. 1)\nWeek 2: Cellular Respiration (Ch. 2)\nLab 1 - Microscopy - Sep 18 (5%)\nQuiz 1 - Ch. 1-2 - Sep 25 (10%)\nMidterm Test - Oct 16 (25%)`}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button
                type="button"
                id="btn-parse-outline"
                className="btn btn-primary"
                onClick={handleParse}
                disabled={loadingFile}
              >
                Extract from Outline
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Target Class */}
            {existingClasses.length > 0 && (
              <div className="filter-row">
                <button
                  type="button"
                  className={`filter-chip ${targetMode === 'new' ? 'active' : ''}`}
                  onClick={() => setTargetMode('new')}
                >
                  Create new class
                </button>
                <button
                  type="button"
                  className={`filter-chip ${targetMode === 'existing' ? 'active' : ''}`}
                  onClick={() => setTargetMode('existing')}
                >
                  Add to existing class
                </button>
              </div>
            )}

            {targetMode === 'existing' && existingClasses.length > 0 ? (
              <div className="field">
                <label className="field-label" htmlFor="import-target-class">
                  Select class
                </label>
                <select
                  id="import-target-class"
                  className="select"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                >
                  {existingClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label" htmlFor="import-course-code">
                    Course code
                  </label>
                  <input
                    id="import-course-code"
                    className="input"
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="import-course-name">
                    Course name
                  </label>
                  <input
                    id="import-course-name"
                    className="input"
                    value={courseName}
                    onChange={(e) => setCourseName(e.target.value)}
                  />
                </div>
                <div className="field" style={{ gridColumn: '1 / -1' }}>
                  <span className="field-label">Class color</span>
                  <div className="color-swatch-grid">
                    {CALM_CLASS_COLORS.map((preset) => (
                      <button
                        key={preset.hex}
                        type="button"
                        className={`color-swatch ${courseColor === preset.hex ? 'selected' : ''}`}
                        style={{ backgroundColor: preset.hex }}
                        title={preset.name}
                        aria-label={`Select ${preset.name}`}
                        onClick={() => setCourseColor(preset.hex)}
                      />
                    ))}
                    <input
                      type="color"
                      value={courseColor}
                      onChange={(e) => setCourseColor(e.target.value)}
                      aria-label="Custom class color"
                      style={{
                        width: 28,
                        height: 28,
                        border: 'none',
                        background: 'transparent',
                        cursor: 'pointer',
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Review Extracted Assessments */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h3 style={{ fontSize: 15 }}>
                Assessments found ({assessments.filter((a) => a.include).length})
              </h3>
              {assessments.length === 0 ? (
                <p style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
                  No dated or weighted assessments matched automatically. You can still import the
                  outline and add items manually inside the class.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {assessments.map((item, idx) => (
                    <div
                      key={item.id}
                      className="surface surface-compact"
                      style={{
                        background: 'var(--bg-canvas)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        opacity: item.include ? 1 : 0.5,
                      }}
                    >
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <button
                          type="button"
                          className={`check-btn ${item.include ? 'checked' : ''}`}
                          onClick={() =>
                            setAssessments((prev) =>
                              prev.map((a, i) =>
                                i === idx ? { ...a, include: !a.include } : a
                              )
                            )
                          }
                          aria-label="Include item"
                        >
                          {item.include && <Check size={13} strokeWidth={2.5} />}
                        </button>
                        <input
                          className="input"
                          value={item.title}
                          onChange={(e) =>
                            setAssessments((prev) =>
                              prev.map((a, i) =>
                                i === idx ? { ...a, title: e.target.value } : a
                              )
                            )
                          }
                        />
                      </div>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr 96px',
                          gap: 8,
                        }}
                      >
                        <select
                          className="select"
                          value={item.category}
                          onChange={(e) =>
                            setAssessments((prev) =>
                              prev.map((a, i) =>
                                i === idx
                                  ? { ...a, category: e.target.value as TaskCategory }
                                  : a
                              )
                            )
                          }
                        >
                          {CLASS_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {CATEGORY_META[cat].shortLabel}
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          className="input mono"
                          value={item.dueDate}
                          onChange={(e) =>
                            setAssessments((prev) =>
                              prev.map((a, i) =>
                                i === idx ? { ...a, dueDate: e.target.value } : a
                              )
                            )
                          }
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          className="input tabular"
                          placeholder="Weight %"
                          aria-label="Weight percentage"
                          value={item.weightPercent ?? ''}
                          onChange={(e) =>
                            setAssessments((prev) =>
                              prev.map((a, i) =>
                                i === idx
                                  ? {
                                      ...a,
                                      weightPercent: e.target.value
                                        ? Number(e.target.value)
                                        : undefined,
                                    }
                                  : a
                              )
                            )
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Review Extracted Weekly Topics */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h3 style={{ fontSize: 15 }}>
                Weekly study guide topics found ({topics.filter((t) => t.include).length})
              </h3>
              {topics.length === 0 ? (
                <p style={{ fontSize: 13.5, color: 'var(--text-muted)' }}>
                  No "Week 1 / Module 1" lines were detected. You can add outline topics directly in
                  the class Study Guide tab.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {topics.map((topic, idx) => (
                    <div
                      key={topic.id}
                      className="step-row"
                      style={{ opacity: topic.include ? 1 : 0.5, flexWrap: 'wrap' }}
                    >
                      <button
                        type="button"
                        className={`check-btn ${topic.include ? 'checked' : ''}`}
                        onClick={() =>
                          setTopics((prev) =>
                            prev.map((t, i) =>
                              i === idx ? { ...t, include: !t.include } : t
                            )
                          )
                        }
                        aria-label="Include topic"
                      >
                        {topic.include && <Check size={13} strokeWidth={2.5} />}
                      </button>
                      <span className="pill tabular">Week {topic.week}</span>
                      <input
                        className="input"
                        style={{ flex: '1 1 200px' }}
                        value={topic.title}
                        onChange={(e) =>
                          setTopics((prev) =>
                            prev.map((t, i) =>
                              i === idx ? { ...t, title: e.target.value } : t
                            )
                          )
                        }
                      />
                      {topic.readings.length > 0 && (
                        <span className="pill" title="Reading extracted from outline">
                          {topic.readings.join(', ')}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {topics.length > 0 && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: 13.5,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={autoCatchup}
                  onChange={(e) => setAutoCatchup(e.target.checked)}
                />
                Automatically schedule a 20-minute After-Class Catchup session for each imported week
              </label>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button type="button" className="btn" onClick={() => setStep('input')}>
                Back to outline
              </button>
              <button
                type="button"
                id="btn-confirm-outline-import"
                className="btn btn-primary"
                onClick={handleCommit}
              >
                Save to Class & Semester Chart
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
