export const SCHEMA_VERSION = 1;

export type ThemeMode = 'dark' | 'light';

export type NavTab = 'now' | 'chart' | 'schedule' | 'classes';

export type TaskCategory =
  | 'exam'
  | 'test'
  | 'quiz'
  | 'assignment'
  | 'lab'
  | 'catchup'
  | 'work';

export type EnergyLevel = 'low' | 'medium' | 'high';

export type TopicConfidence = 'not-started' | 'reviewing' | 'solid';

export interface MicroStep {
  id: string;
  text: string;
  done: boolean;
}

export interface StudyItem {
  id: string;
  classId: string | null; // null for Work or general tasks
  category: TaskCategory;
  title: string;
  dueDate: string; // YYYY-MM-DD
  scheduledDate?: string; // YYYY-MM-DD
  scheduledTime?: string; // HH:MM (24h)
  durationMinutes: number;
  weightPercent?: number;
  energy: EnergyLevel;
  completed: boolean;
  notes?: string;
  microSteps: MicroStep[];
  outlineSource?: string; // Verbatim line from user's course outline
}

export interface SelfCheckQuestion {
  id: string;
  question: string;
  answered: boolean;
}

export interface StudyGuideTopic {
  id: string;
  week: number;
  title: string;
  outlineObjectives: string[];
  readings: string[];
  userNotes: string;
  selfCheckQuestions: SelfCheckQuestion[];
  confidence: TopicConfidence;
}

export interface StudyPlanSession {
  id: string;
  week: number;
  date: string; // YYYY-MM-DD
  title: string;
  durationMinutes: number;
  type: 'catchup' | 'prep' | 'review';
  linkedTopicId?: string;
  completed: boolean;
}

export interface CourseClass {
  id: string;
  code: string;
  name: string;
  color: string; // Hex color customizable by user
  meetingDays: string[]; // e.g., ['Mon', 'Wed']
  meetingTime?: string;
  rawOutline?: string;
  studyGuide: StudyGuideTopic[];
  studyPlan: StudyPlanSession[];
}

export interface BrainDumpNote {
  id: string;
  text: string;
  createdAt: string;
}

export interface SemesterConfig {
  name: string;
  startDate: string; // YYYY-MM-DD (Monday of Week 1)
  totalWeeks: number;
  dailyCapacityMinutes: number;
}

export interface AppState {
  schemaVersion: number;
  theme: ThemeMode;
  gentleMode: boolean;
  activeFocusItemId: string | null;
  semester: SemesterConfig;
  classes: CourseClass[];
  items: StudyItem[];
  brainDump: BrainDumpNote[];
  lastBackupAt: string | null;
  showBackupNudge: boolean;
  isSampleData: boolean;
}

export const CATEGORY_META: Record<
  TaskCategory,
  { label: string; shortLabel: string; defaultMinutes: number; defaultEnergy: EnergyLevel }
> = {
  exam: {
    label: 'Exams',
    shortLabel: 'Exam',
    defaultMinutes: 90,
    defaultEnergy: 'high',
  },
  assignment: {
    label: 'Assignments',
    shortLabel: 'Assignment',
    defaultMinutes: 45,
    defaultEnergy: 'medium',
  },
  test: {
    label: 'Tests',
    shortLabel: 'Test',
    defaultMinutes: 60,
    defaultEnergy: 'high',
  },
  quiz: {
    label: 'Quizzes',
    shortLabel: 'Quiz',
    defaultMinutes: 30,
    defaultEnergy: 'medium',
  },
  lab: {
    label: 'Labs',
    shortLabel: 'Lab',
    defaultMinutes: 45,
    defaultEnergy: 'medium',
  },
  catchup: {
    label: 'After-Class Catchup',
    shortLabel: 'Catchup',
    defaultMinutes: 20,
    defaultEnergy: 'low',
  },
  work: {
    label: 'Work',
    shortLabel: 'Work',
    defaultMinutes: 60,
    defaultEnergy: 'medium',
  },
};

export const CLASS_CATEGORIES: TaskCategory[] = [
  'exam',
  'test',
  'quiz',
  'assignment',
  'lab',
  'catchup',
];

export const ALL_CATEGORIES: TaskCategory[] = [
  'exam',
  'test',
  'quiz',
  'assignment',
  'lab',
  'catchup',
  'work',
];
