import type { EnergyLevel, TaskCategory } from '../types';
import { addDays, toIsoDate } from './dates';

export interface ParsedAssessmentDraft {
  id: string;
  title: string;
  category: TaskCategory;
  dueDate: string;
  hasExplicitDate?: boolean;
  weightPercent?: number;
  durationMinutes: number;
  energy: EnergyLevel;
  outlineSource: string;
  include: boolean;
}

export interface ParsedTopicDraft {
  id: string;
  week: number;
  title: string;
  readings: string[];
  outlineObjectives: string[];
  include: boolean;
}

export interface ParsedOutlineResult {
  detectedCode: string;
  detectedName: string;
  detectedMeetingDays: string[];
  topics: ParsedTopicDraft[];
  assessments: ParsedAssessmentDraft[];
  rawText: string;
}

export const STRICT_OUTLINE_AI_PROMPT = `Extract the course structure strictly from the course outline / syllabus I provide below.

STRICT RULES:
- Use ONLY information explicitly written in the course outline.
- Do NOT invent topics, readings, learning objectives, dates, or external study material.
- If a date is not stated, omit "dueDate" or leave it as "".
- Classify each graded item into one of: "exam", "test", "quiz", "assignment", "lab".
  (Use "exam" for midterms and final exams; "test" for unit/term tests.)
- Return ONLY valid JSON matching this exact structure (no extra commentary):

{
  "code": "PSYC 201",
  "name": "Cognitive Psychology",
  "meetingDays": ["Mon", "Wed"],
  "topics": [
    {
      "week": 1,
      "title": "Topic title strictly from outline",
      "readings": ["Ch. 1"],
      "outlineObjectives": ["Objective strictly from outline"]
    }
  ],
  "assessments": [
    {
      "title": "Midterm Exam",
      "category": "exam",
      "dueDate": "2026-10-16",
      "weightPercent": 25
    }
  ]
}

Here is my course outline:
`;

const MONTH_MAP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

function parseDateFromLine(
  line: string,
  semesterStartIso: string,
  weekHint?: number
): { date: string; explicit: boolean } {
  const baseYear = Number(semesterStartIso.slice(0, 4)) || new Date().getFullYear();

  // ISO date: 2026-02-14
  const isoMatch = line.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return { date: `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`, explicit: true };
  }

  // Month name + day: "Feb 14", "October 3, 2026", "Sep. 18"
  const monthFirstRegex =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i;
  const monthMatch = line.match(monthFirstRegex);
  if (monthMatch) {
    const monthIndex = MONTH_MAP[monthMatch[1].toLowerCase()];
    const day = Number(monthMatch[2]);
    const year = monthMatch[3] ? Number(monthMatch[3]) : baseYear;
    if (monthIndex !== undefined && day >= 1 && day <= 31) {
      let candidate = toIsoDate(new Date(year, monthIndex, day, 12, 0, 0));
      if (!monthMatch[3] && candidate < addDays(semesterStartIso, -30)) {
        candidate = toIsoDate(new Date(year + 1, monthIndex, day, 12, 0, 0));
      }
      return { date: candidate, explicit: true };
    }
  }

  // Day + month name: "14 Feb", "16 October 2026"
  const dayFirstRegex =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?(?:,?\s*(20\d{2}))?\b/i;
  const dayFirstMatch = line.match(dayFirstRegex);
  if (dayFirstMatch) {
    const day = Number(dayFirstMatch[1]);
    const monthIndex = MONTH_MAP[dayFirstMatch[2].toLowerCase()];
    const year = dayFirstMatch[3] ? Number(dayFirstMatch[3]) : baseYear;
    if (monthIndex !== undefined && day >= 1 && day <= 31) {
      let candidate = toIsoDate(new Date(year, monthIndex, day, 12, 0, 0));
      if (!dayFirstMatch[3] && candidate < addDays(semesterStartIso, -30)) {
        candidate = toIsoDate(new Date(year + 1, monthIndex, day, 12, 0, 0));
      }
      return { date: candidate, explicit: true };
    }
  }

  // Numeric MM/DD or MM/DD/YYYY
  const slashMatch = line.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/);
  if (slashMatch) {
    const m = Number(slashMatch[1]);
    const d = Number(slashMatch[2]);
    const y = slashMatch[3] ? Number(slashMatch[3]) : baseYear;
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      let candidate = toIsoDate(new Date(y, m - 1, d, 12, 0, 0));
      if (!slashMatch[3] && candidate < addDays(semesterStartIso, -30)) {
        candidate = toIsoDate(new Date(y + 1, m - 1, d, 12, 0, 0));
      }
      return { date: candidate, explicit: true };
    }
  }

  if (weekHint && weekHint >= 1) {
    return { date: addDays(semesterStartIso, (weekHint - 1) * 7 + 4), explicit: false };
  }

  return { date: addDays(semesterStartIso, 11), explicit: false };
}

function hasDateToken(line: string): boolean {
  return /\b(20\d{2}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(
    line
  );
}

function detectCategory(line: string): TaskCategory | null {
  const lower = line.toLowerCase();
  if (/\b(midterm|final\s+exam|final|exam)\b/.test(lower)) return 'exam';
  if (/\b(test)\b/.test(lower)) return 'test';
  if (/\b(quiz|quizzes)\b/.test(lower)) return 'quiz';
  if (/\b(lab|laboratory|practicum)\b/.test(lower)) return 'lab';
  if (/\b(assignment|homework|hw|essay|paper|project|report|problem\s+set|pset)\b/.test(lower)) {
    return 'assignment';
  }
  return null;
}

function detectWeight(line: string): number | undefined {
  const match = line.match(/(\d{1,2}(?:\.\d+)?)\s*%/);
  if (!match) return undefined;
  const value = Number(match[1]);
  return value > 0 && value <= 100 ? value : undefined;
}

function detectMeetingDays(text: string): string[] {
  const found = new Set<string>();
  const sample = text.slice(0, 1400);
  if (/\b(mon(?:day)?|m\/w|mwf|m-w)\b/i.test(sample)) found.add('Mon');
  if (/\b(tue(?:s|sday)?|t\/th|tth|tu\/th)\b/i.test(sample)) found.add('Tue');
  if (/\b(wed(?:nesday)?|m\/w|mwf|m-w)\b/i.test(sample)) found.add('Wed');
  if (/\b(thu(?:r|rs|rsday)?|t\/th|tth|tu\/th)\b/i.test(sample)) found.add('Thu');
  if (/\b(fri(?:day)?|mwf)\b/i.test(sample)) found.add('Fri');
  return Array.from(found);
}

/**
 * Stitches multi-line PDF table rows where an assessment title is on one line
 * and its weight (%) or due date landed on the immediately following short line(s).
 */
function stitchMultiLineRows(rawLines: string[]): string[] {
  const stitched: string[] = [];
  let i = 0;

  while (i < rawLines.length) {
    let current = rawLines[i];
    const isAssessmentHeader =
      detectCategory(current) !== null &&
      !/^(?:week|wk|module|unit)\s*\d{1,2}\b/i.test(current) &&
      current.length <= 95;

    if (isAssessmentHeader) {
      let absorbed = 0;
      while (absorbed < 2 && i + 1 < rawLines.length) {
        const next = rawLines[i + 1];
        const nextIsShort = next.length <= 42;
        const nextIsNewItem =
          detectCategory(next) !== null || /^(?:week|wk|module|unit)\s*\d{1,2}\b/i.test(next);
        const nextIsMetaOnly =
          nextIsShort &&
          !nextIsNewItem &&
          (detectWeight(next) !== undefined || hasDateToken(next));

        if (!nextIsMetaOnly) break;
        current = `${current} — ${next}`;
        i += 1;
        absorbed += 1;
      }
    }

    stitched.push(current);
    i += 1;
  }

  return stitched;
}

/**
 * Builds a normalized key to merge duplicate mentions of the same assessment
 * across a syllabus (e.g. "Midterm Exam 25%" in grading table + "Oct 16: Midterm Exam" in schedule).
 */
function assessmentMergeKey(category: TaskCategory, title: string): string {
  const lower = title.toLowerCase();
  const numbered = lower.match(
    /\b(assignment|homework|hw|lab|quiz|test|midterm|final|exam|project|essay|paper)\s*#?\s*(\d+)\b/
  );
  if (numbered) {
    return `${category}:${numbered[1]}_${numbered[2]}`;
  }
  if (/\bfinal\b/.test(lower)) return `${category}:final`;
  if (/\bmidterm\b/.test(lower)) return `${category}:midterm`;

  // Strip dates and punctuation to compare core title words
  const core = lower
    .replace(/\b(20\d{2}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2})\b/g, '')
    .replace(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s*\d{1,2}(?:st|nd|rd|th)?\b/g,
      ''
    )
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return `${category}:${core}`;
}

/**
 * Deterministic, strictly local course outline parser.
 * Never adds external topics, readings, or assumptions — only extracts what appears
 * verbatim in the user's provided syllabus text.
 */
export function parseCourseOutlineText(
  rawText: string,
  semesterStartIso: string
): ParsedOutlineResult {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0);

  const lines = stitchMultiLineRows(rawLines);

  let detectedCode = '';
  let detectedName = '';

  for (const line of lines.slice(0, 8)) {
    const codeMatch = line.match(/\b([A-Z]{2,5}[\s-]?\d{3,4}[A-Z]?)\b/);
    if (codeMatch) {
      detectedCode = codeMatch[1].replace('-', ' ').trim();
      const rest = line
        .replace(codeMatch[0], '')
        .replace(/^[\s:–—-]+/, '')
        .trim();
      if (rest.length >= 3 && rest.length <= 80) {
        detectedName = rest;
      }
      break;
    }
  }

  const detectedMeetingDays = detectMeetingDays(rawText);
  const topics: ParsedTopicDraft[] = [];
  const assessmentByKey = new Map<string, ParsedAssessmentDraft>();

  let currentWeek = 1;
  let topicCounter = 0;
  let assessCounter = 0;

  for (const line of lines) {
    const weekMatch = line.match(
      /^(?:week|wk|module|unit)\s*(\d{1,2})\b[\s:–—-]*(.*)$/i
    );
    if (weekMatch) {
      currentWeek = Math.max(1, Math.min(20, Number(weekMatch[1])));
      const remainder = weekMatch[2].trim();

      const readings: string[] = [];
      const readingMatches = remainder.match(
        /(?:ch(?:apter)?\.?\s*\d+(?:\s*[-–]\s*\d+)?|pp?\.?\s*\d+\s*[-–]\s*\d+|reading[s]?:\s*[^|;]+)/gi
      );
      if (readingMatches) {
        readings.push(...readingMatches.map((r) => r.trim()));
      }

      const cleanTitle = remainder
        .replace(/\((?:ch(?:apter)?\.?|pp?\.?)[^)]*\)/gi, '')
        .replace(/reading[s]?:\s*[^|;]+/gi, '')
        .replace(/^[\s:–—-]+|[\s:–—-]+$/g, '')
        .trim();

      if (cleanTitle.length >= 2) {
        topicCounter += 1;
        topics.push({
          id: `draft_topic_${topicCounter}`,
          week: currentWeek,
          title: cleanTitle,
          readings,
          outlineObjectives: [],
          include: true,
        });
      }
    }

    const category = detectCategory(line);
    const weightPercent = detectWeight(line);
    const hasDate = hasDateToken(line);
    const hasItemNumber =
      /\b(assignment|lab|quiz|test|exam|midterm|final|paper|project|hw)\s*#?\d+\b/i.test(line);

    if (category && (weightPercent !== undefined || hasDate || hasItemNumber)) {
      const isPolicySentence =
        line.length > 140 ||
        /\b(late|penalty|policy|academic\s+integrity|plagiarism|missed|accommodations?|excused)\b/i.test(
          line
        );

      if (!isPolicySentence) {
        const parsedDate = parseDateFromLine(line, semesterStartIso, currentWeek);
        const cleanTitle = line
          .replace(/\(?\d{1,2}(?:\.\d+)?\s*%\)?/g, '')
          .replace(/^(?:week|wk)\s*\d{1,2}[\s:–—-]*/i, '')
          .replace(/\s{2,}/g, ' ')
          .replace(/^[\s•\-–—*]+|[\s:–—-]+$/g, '')
          .trim()
          .slice(0, 90);

        const title = cleanTitle || `${category.toUpperCase()} ${assessCounter + 1}`;
        const mergeKey = assessmentMergeKey(category, title);
        const existing = assessmentByKey.get(mergeKey);

        if (existing) {
          // Merge weight + explicit date from separate grading & schedule sections
          if (existing.weightPercent === undefined && weightPercent !== undefined) {
            existing.weightPercent = weightPercent;
          }
          if (!existing.hasExplicitDate && parsedDate.explicit) {
            existing.dueDate = parsedDate.date;
            existing.hasExplicitDate = true;
          }
          if (title.length > existing.title.length && title.length <= 75) {
            existing.title = title;
          }
        } else {
          assessCounter += 1;
          assessmentByKey.set(mergeKey, {
            id: `draft_item_${assessCounter}`,
            title,
            category,
            dueDate: parsedDate.date,
            hasExplicitDate: parsedDate.explicit,
            weightPercent,
            durationMinutes:
              category === 'exam' ? 90 : category === 'test' ? 60 : category === 'quiz' ? 30 : 45,
            energy: category === 'exam' || category === 'test' ? 'high' : 'medium',
            outlineSource: line,
            include: true,
          });
        }
      }
    }
  }

  return {
    detectedCode,
    detectedName,
    detectedMeetingDays,
    topics,
    assessments: Array.from(assessmentByKey.values()),
    rawText,
  };
}

const VALID_AI_CATEGORIES = new Set<TaskCategory>([
  'exam',
  'test',
  'quiz',
  'assignment',
  'lab',
  'catchup',
]);

/**
 * Parses structured JSON produced by the user's preferred AI assistant using STRICT_OUTLINE_AI_PROMPT.
 * Safely strips markdown code fences and validates every field before loading into the Review screen.
 */
export function parseStructuredOutlineJson(
  rawInput: string,
  semesterStartIso: string
): ParsedOutlineResult {
  const cleaned = rawInput
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const startIdx = cleaned.indexOf('{');
  const endIdx = cleaned.lastIndexOf('}');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    throw new Error('Could not find a JSON object. Paste the full JSON block starting with { and ending with }.');
  }

  const parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as {
    code?: unknown;
    name?: unknown;
    meetingDays?: unknown;
    topics?: unknown;
    assessments?: unknown;
  };

  const detectedCode = typeof parsed.code === 'string' ? parsed.code.trim() : '';
  const detectedName = typeof parsed.name === 'string' ? parsed.name.trim() : '';
  const detectedMeetingDays = Array.isArray(parsed.meetingDays)
    ? parsed.meetingDays.filter((d): d is string => typeof d === 'string').slice(0, 7)
    : [];

  const rawTopics = Array.isArray(parsed.topics) ? parsed.topics : [];
  const topics: ParsedTopicDraft[] = rawTopics
    .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
    .map((t, idx) => ({
      id: `json_topic_${idx + 1}`,
      week:
        typeof t.week === 'number' && t.week >= 1 && t.week <= 20
          ? Math.round(t.week)
          : idx + 1,
      title: typeof t.title === 'string' ? t.title.trim() : `Topic ${idx + 1}`,
      readings: Array.isArray(t.readings)
        ? t.readings.filter((r): r is string => typeof r === 'string' && r.trim().length > 0)
        : [],
      outlineObjectives: Array.isArray(t.outlineObjectives)
        ? t.outlineObjectives.filter(
            (o): o is string => typeof o === 'string' && o.trim().length > 0
          )
        : [],
      include: true,
    }))
    .filter((t) => t.title.length > 0);

  const rawAssessments = Array.isArray(parsed.assessments) ? parsed.assessments : [];
  const assessments: ParsedAssessmentDraft[] = rawAssessments
    .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
    .map((a, idx) => {
      const catRaw = typeof a.category === 'string' ? a.category.toLowerCase().trim() : 'assignment';
      const category: TaskCategory = VALID_AI_CATEGORIES.has(catRaw as TaskCategory)
        ? (catRaw as TaskCategory)
        : 'assignment';
      const title =
        typeof a.title === 'string' && a.title.trim()
          ? a.title.trim()
          : `${category.toUpperCase()} ${idx + 1}`;
      const rawDate = typeof a.dueDate === 'string' ? a.dueDate.trim() : '';
      const dateInfo = rawDate
        ? parseDateFromLine(rawDate, semesterStartIso)
        : { date: addDays(semesterStartIso, 14), explicit: false };
      const weightPercent =
        typeof a.weightPercent === 'number' && a.weightPercent > 0 && a.weightPercent <= 100
          ? a.weightPercent
          : undefined;

      return {
        id: `json_item_${idx + 1}`,
        title,
        category,
        dueDate: dateInfo.date,
        hasExplicitDate: dateInfo.explicit,
        weightPercent,
        durationMinutes:
          category === 'exam' ? 90 : category === 'test' ? 60 : category === 'quiz' ? 30 : 45,
        energy: category === 'exam' || category === 'test' ? 'high' : 'medium',
        outlineSource: `${title}${weightPercent ? ` (${weightPercent}%)` : ''}`,
        include: true,
      };
    });

  return {
    detectedCode,
    detectedName,
    detectedMeetingDays,
    topics,
    assessments,
    rawText: cleaned,
  };
}

/**
 * Extracts text locally from a .txt, .md, or .pdf file in the browser.
 */
export async function extractTextFromOutlineFile(file: File): Promise<string> {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.txt') || lowerName.endsWith('.md') || file.type.startsWith('text/')) {
    return file.text();
  }

  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    const pdfjs = await import('pdfjs-dist');
    const workerUrl = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    const pages: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let lastY: number | null = null;
      let currentLine = '';

      for (const item of content.items) {
        if (!('str' in item)) continue;
        const y = Array.isArray(item.transform) ? Math.round(item.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = item.str;
        } else {
          currentLine += (currentLine ? ' ' : '') + item.str;
        }
        lastY = y;
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pages.push(lines.join('\n'));
    }

    return pages.join('\n\n');
  }

  throw new Error('Please upload a .pdf, .md, or .txt course outline file.');
}
