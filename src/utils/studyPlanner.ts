import type {
  CourseClass,
  SemesterConfig,
  StudyItem,
  StudyPlanSession,
} from '../types';
import { createId } from './colors';
import { addDays, diffDays, getSemesterWeek, todayIso } from './dates';

export interface SmartPlanResult {
  newItems: StudyItem[];
  newPlanSessionsByClass: Record<string, StudyPlanSession[]>;
  summary: string;
}

/**
 * Deterministic, rule-based study planner (no AI, no external information).
 * Plans spaced study blocks strictly from the user's exam/test/quiz dates,
 * grade weights, course-outline topics, and daily study + work load.
 */
export function generateWorkloadAwareStudyPlan(params: {
  classes: CourseClass[];
  items: StudyItem[];
  semester: SemesterConfig;
  targetClassId?: string | null;
}): SmartPlanResult {
  const { classes, items, semester, targetClassId } = params;
  const today = todayIso();
  const capacity = Math.max(90, semester.dailyCapacityMinutes || 240);

  const classMap = new Map(classes.map((c) => [c.id, c]));

  // 1. Measure current daily load across ALL classes + work shifts
  const dayLoad = new Map<string, number>();
  for (const item of items) {
    if (item.completed) continue;
    const day = item.scheduledDate || item.dueDate;
    if (!day) continue;
    dayLoad.set(day, (dayLoad.get(day) || 0) + item.durationMinutes);
  }

  const existingTitles = new Set(
    items.map((i) => i.title.trim().toLowerCase())
  );

  // 2. Find upcoming exams, tests, and quizzes (sorted soonest first, highest weight first)
  const upcomingAssessments = items
    .filter((i) => {
      if (i.completed) return false;
      if (i.category !== 'exam' && i.category !== 'test' && i.category !== 'quiz') {
        return false;
      }
      if (targetClassId && i.classId !== targetClassId) return false;
      return diffDays(today, i.dueDate) >= 1;
    })
    .sort((a, b) => {
      const dateCmp = a.dueDate.localeCompare(b.dueDate);
      if (dateCmp !== 0) return dateCmp;
      return (b.weightPercent || 0) - (a.weightPercent || 0);
    });

  const newItems: StudyItem[] = [];
  const newPlanSessionsByClass: Record<string, StudyPlanSession[]> = {};
  let examCount = 0;

  // Helper: pick the lightest day near preferredOffset days before dueDate
  const pickLightestDay = (
    dueDate: string,
    preferredOffset: number,
    windowBack: number,
    sessionMinutes: number
  ): string => {
    const daysUntilDue = diffDays(today, dueDate);
    const idealDaysBefore = Math.min(preferredOffset, Math.max(1, daysUntilDue - 1));
    const idealDate = addDays(dueDate, -idealDaysBefore);

    // Search a small window around idealDate (never past day before exam, never before today)
    const candidates: string[] = [];
    for (let delta = 0; delta <= windowBack; delta += 1) {
      const d1 = addDays(idealDate, -delta);
      if (diffDays(today, d1) >= 0 && diffDays(d1, dueDate) >= 1) {
        candidates.push(d1);
      }
      if (delta > 0) {
        const d2 = addDays(idealDate, delta);
        if (diffDays(today, d2) >= 0 && diffDays(d2, dueDate) >= 1) {
          candidates.push(d2);
        }
      }
    }

    if (candidates.length === 0) return today;

    // Prefer the first candidate that stays under daily capacity; otherwise the lightest day
    let bestDay = candidates[0];
    let bestLoad = dayLoad.get(bestDay) || 0;

    for (const day of candidates) {
      const load = dayLoad.get(day) || 0;
      if (load + sessionMinutes <= capacity) {
        return day;
      }
      if (load < bestLoad) {
        bestDay = day;
        bestLoad = load;
      }
    }
    return bestDay;
  };

  for (const assessment of upcomingAssessments) {
    const cls = assessment.classId ? classMap.get(assessment.classId) : null;
    if (!cls) continue;
    examCount += 1;

    // Prioritize outline topics that are not-started or reviewing
    const prioritizedTopics = [...cls.studyGuide].sort((a, b) => {
      const rank = { 'not-started': 0, reviewing: 1, solid: 2 };
      return rank[a.confidence] - rank[b.confidence];
    });

    // Determine spaced prep schedule from category & grade weight
    const weight = assessment.weightPercent || 0;
    const blueprint =
      assessment.category === 'exam' || weight >= 20
        ? [
            { offset: 10, mins: 45, label: 'Outline concepts pass', energy: 'medium' as const },
            { offset: 7, mins: 45, label: 'Active recall & notes', energy: 'high' as const },
            { offset: 4, mins: 40, label: 'Practice weak topics', energy: 'high' as const },
            { offset: 1, mins: 25, label: 'Calm final light review', energy: 'low' as const },
          ]
        : assessment.category === 'test' || weight >= 12
          ? [
              { offset: 6, mins: 40, label: 'Outline concepts review', energy: 'medium' as const },
              { offset: 3, mins: 40, label: 'Self-check practice', energy: 'high' as const },
              { offset: 1, mins: 20, label: 'Calm light review', energy: 'low' as const },
            ]
          : [
              { offset: 3, mins: 25, label: 'Review outline objectives', energy: 'medium' as const },
              { offset: 1, mins: 15, label: 'Quick self-check', energy: 'low' as const },
            ];

    blueprint.forEach((slot, idx) => {
      const linkedTopic = prioritizedTopics[idx % Math.max(1, prioritizedTopics.length)];
      const topicSuffix = linkedTopic ? ` — ${linkedTopic.title}` : '';
      const title = `${cls.code} Prep (${assessment.title}): ${slot.label}${topicSuffix}`;

      if (existingTitles.has(title.toLowerCase())) return;
      existingTitles.add(title.toLowerCase());

      const chosenDay = pickLightestDay(assessment.dueDate, slot.offset, 2, slot.mins);
      dayLoad.set(chosenDay, (dayLoad.get(chosenDay) || 0) + slot.mins);

      newItems.push({
        id: createId('item'),
        classId: cls.id,
        category: 'catchup',
        title,
        dueDate: chosenDay,
        scheduledDate: chosenDay,
        durationMinutes: slot.mins,
        energy: slot.energy,
        completed: false,
        notes: `Spaced study block planned around your daily load leading up to ${assessment.title} (${assessment.dueDate}).`,
        microSteps: [
          { id: createId('ms'), text: 'Open your class Study Guide', done: false },
          {
            id: createId('ms'),
            text: linkedTopic
              ? `Review Week ${linkedTopic.week}: ${linkedTopic.title}`
              : 'Review key outline objectives',
            done: false,
          },
        ],
      });

      const planSession: StudyPlanSession = {
        id: createId('sp'),
        week: Math.max(1, getSemesterWeek(chosenDay, semester.startDate)),
        date: chosenDay,
        title: `${slot.label}${topicSuffix} (for ${assessment.title})`,
        durationMinutes: slot.mins,
        type: 'prep',
        linkedTopicId: linkedTopic?.id,
        completed: false,
      };
      if (!newPlanSessionsByClass[cls.id]) {
        newPlanSessionsByClass[cls.id] = [];
      }
      newPlanSessionsByClass[cls.id].push(planSession);
    });
  }

  if (newItems.length === 0) {
    return {
      newItems: [],
      newPlanSessionsByClass: {},
      summary:
        examCount === 0
          ? 'No upcoming exams, tests, or quizzes found to plan around yet.'
          : 'Your upcoming exams and quizzes already have spaced study blocks scheduled.',
    };
  }

  return {
    newItems,
    newPlanSessionsByClass,
    summary: `Planned ${newItems.length} spaced study block${
      newItems.length === 1 ? '' : 's'
    } across lighter days leading up to ${examCount} upcoming assessment${
      examCount === 1 ? '' : 's'
    }.`,
  };
}
