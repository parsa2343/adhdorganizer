import type {
  AppState,
  BrainDumpNote,
  CourseClass,
  MicroStep,
  SelfCheckQuestion,
  StudyGuideTopic,
  StudyItem,
  StudyPlanSession,
  TopicConfidence,
} from '../types';

const CONFIDENCE_RANK: Record<TopicConfidence, number> = {
  'not-started': 0,
  reviewing: 1,
  solid: 2,
};

function mergeMicroSteps(a: MicroStep[], b: MicroStep[]): MicroStep[] {
  const map = new Map<string, MicroStep>();
  for (const step of a) map.set(step.id, step);
  for (const step of b) {
    const existing = map.get(step.id);
    if (!existing) {
      map.set(step.id, step);
    } else {
      map.set(step.id, {
        ...existing,
        text: step.text || existing.text,
        done: existing.done || step.done,
      });
    }
  }
  return Array.from(map.values());
}

function mergeSelfCheckQuestions(
  a: SelfCheckQuestion[],
  b: SelfCheckQuestion[]
): SelfCheckQuestion[] {
  const map = new Map<string, SelfCheckQuestion>();
  for (const q of a) map.set(q.id, q);
  for (const q of b) {
    const existing = map.get(q.id);
    if (!existing) {
      map.set(q.id, q);
    } else {
      map.set(q.id, {
        ...existing,
        question: q.question || existing.question,
        answered: existing.answered || q.answered,
      });
    }
  }
  return Array.from(map.values());
}

function mergeStudyGuide(a: StudyGuideTopic[], b: StudyGuideTopic[]): StudyGuideTopic[] {
  const map = new Map<string, StudyGuideTopic>();
  for (const t of a) map.set(t.id, t);
  for (const t of b) {
    const existing = map.get(t.id);
    if (!existing) {
      map.set(t.id, t);
    } else {
      const confidence =
        CONFIDENCE_RANK[t.confidence] > CONFIDENCE_RANK[existing.confidence]
          ? t.confidence
          : existing.confidence;
      const userNotes =
        t.userNotes.length > existing.userNotes.length ? t.userNotes : existing.userNotes;
      map.set(t.id, {
        ...existing,
        title: t.title || existing.title,
        week: t.week || existing.week,
        readings: Array.from(new Set([...existing.readings, ...t.readings])),
        outlineObjectives: Array.from(
          new Set([...existing.outlineObjectives, ...t.outlineObjectives])
        ),
        userNotes,
        confidence,
        selfCheckQuestions: mergeSelfCheckQuestions(
          existing.selfCheckQuestions,
          t.selfCheckQuestions
        ),
      });
    }
  }
  return Array.from(map.values()).sort((x, y) => x.week - y.week);
}

function mergeStudyPlan(a: StudyPlanSession[], b: StudyPlanSession[]): StudyPlanSession[] {
  const map = new Map<string, StudyPlanSession>();
  for (const s of a) map.set(s.id, s);
  for (const s of b) {
    const existing = map.get(s.id);
    if (!existing) {
      map.set(s.id, s);
    } else {
      map.set(s.id, {
        ...existing,
        completed: existing.completed || s.completed,
      });
    }
  }
  return Array.from(map.values()).sort((x, y) => x.date.localeCompare(y.date));
}

function mergeClasses(a: CourseClass[], b: CourseClass[]): CourseClass[] {
  const map = new Map<string, CourseClass>();
  for (const c of a) map.set(c.id, c);
  for (const c of b) {
    const existing = map.get(c.id);
    if (!existing) {
      map.set(c.id, c);
    } else {
      map.set(c.id, {
        ...existing,
        code: c.code || existing.code,
        name: c.name || existing.name,
        color: existing.color || c.color,
        meetingDays: Array.from(new Set([...existing.meetingDays, ...c.meetingDays])),
        meetingTime: existing.meetingTime || c.meetingTime,
        rawOutline:
          (c.rawOutline?.length || 0) > (existing.rawOutline?.length || 0)
            ? c.rawOutline
            : existing.rawOutline,
        studyGuide: mergeStudyGuide(existing.studyGuide, c.studyGuide),
        studyPlan: mergeStudyPlan(existing.studyPlan, c.studyPlan),
      });
    }
  }
  return Array.from(map.values());
}

function mergeItems(a: StudyItem[], b: StudyItem[]): StudyItem[] {
  const map = new Map<string, StudyItem>();
  for (const item of a) map.set(item.id, item);
  for (const item of b) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else {
      map.set(item.id, {
        ...existing,
        completed: existing.completed || item.completed,
        notes:
          (item.notes?.length || 0) > (existing.notes?.length || 0)
            ? item.notes
            : existing.notes,
        scheduledTime: existing.scheduledTime || item.scheduledTime,
        weightPercent: existing.weightPercent ?? item.weightPercent,
        microSteps: mergeMicroSteps(existing.microSteps, item.microSteps),
      });
    }
  }
  return Array.from(map.values());
}

function mergeBrainDump(a: BrainDumpNote[], b: BrainDumpNote[]): BrainDumpNote[] {
  const map = new Map<string, BrainDumpNote>();
  for (const n of a) map.set(n.id, n);
  for (const n of b) {
    if (!map.has(n.id)) map.set(n.id, n);
  }
  return Array.from(map.values()).sort((x, y) => y.createdAt.localeCompare(x.createdAt));
}

/**
 * Deterministic 2-way merge between two devices.
 * Preserves local theme/Gentle Mode preferences, avoids mixing untouched sample data
 * into a real semester, and never loses completed checkmarks or notes from either device.
 */
export function mergeAppStates(local: AppState, remote: AppState): AppState {
  // If local is still untouched sample data and remote has real user data, adopt remote data
  if (local.isSampleData && !remote.isSampleData) {
    return {
      ...remote,
      theme: local.theme,
      gentleMode: local.gentleMode,
      isSampleData: false,
    };
  }
  // If remote is still untouched sample data and local has real user data, keep local data
  if (!local.isSampleData && remote.isSampleData) {
    return {
      ...local,
      isSampleData: false,
    };
  }

  return {
    ...local,
    isSampleData: local.isSampleData && remote.isSampleData,
    semester:
      local.semester.name !== 'Current Term' && local.semester.name !== 'Sample Semester'
        ? local.semester
        : remote.semester,
    classes: mergeClasses(local.classes, remote.classes),
    items: mergeItems(local.items, remote.items),
    brainDump: mergeBrainDump(local.brainDump, remote.brainDump),
  };
}
