import type { EnergyLevel, TaskCategory } from '../types';
import { addDays, toIsoDate } from './dates';

export interface ParsedAssessmentDraft {
  id: string;
  title: string;
  category: TaskCategory;
  dueDate: string;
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

function parseDateFromLine(line: string, semesterStartIso: string, weekHint?: number): string {
  const baseYear = Number(semesterStartIso.slice(0, 4)) || new Date().getFullYear();

  // ISO date: 2026-02-14
  const isoMatch = line.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // Month name + day: "Feb 14", "October 3, 2026", "Sep. 18"
  const monthRegex =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i;
  const monthMatch = line.match(monthRegex);
  if (monthMatch) {
    const monthIndex = MONTH_MAP[monthMatch[1].toLowerCase()];
    const day = Number(monthMatch[2]);
    const year = monthMatch[3] ? Number(monthMatch[3]) : baseYear;
    if (monthIndex !== undefined && day >= 1 && day <= 31) {
      let candidate = toIsoDate(new Date(year, monthIndex, day, 12, 0, 0));
      if (!monthMatch[3] && candidate < addDays(semesterStartIso, -30)) {
        candidate = toIsoDate(new Date(year + 1, monthIndex, day, 12, 0, 0));
      }
      return candidate;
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
      return candidate;
    }
  }

  // Fallback strictly to week offset from semester start if a week number was in the outline
  if (weekHint && weekHint >= 1) {
    return addDays(semesterStartIso, (weekHint - 1) * 7 + 4); // Friday of that week
  }

  return addDays(semesterStartIso, 11);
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
  const sample = text.slice(0, 1200);
  if (/\b(mon(?:day)?|m\/w|mwf|m-w)\b/i.test(sample)) found.add('Mon');
  if (/\b(tue(?:s|sday)?|t\/th|tth|tu\/th)\b/i.test(sample)) found.add('Tue');
  if (/\b(wed(?:nesday)?|m\/w|mwf|m-w)\b/i.test(sample)) found.add('Wed');
  if (/\b(thu(?:r|rs|rsday)?|t\/th|tth|tu\/th)\b/i.test(sample)) found.add('Thu');
  if (/\b(fri(?:day)?|mwf)\b/i.test(sample)) found.add('Fri');
  return Array.from(found);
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
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0);

  let detectedCode = '';
  let detectedName = '';

  // Look in first 8 lines for a course code like "PSYC 201: Cognitive Psychology"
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
  const assessments: ParsedAssessmentDraft[] = [];

  let currentWeek = 1;
  let topicCounter = 0;
  let assessCounter = 0;

  for (const line of lines) {
    // Check for Week / Module / Unit headings
    const weekMatch = line.match(
      /^(?:week|wk|module|unit)\s*(\d{1,2})\b[\s:–—-]*(.*)$/i
    );
    if (weekMatch) {
      currentWeek = Math.max(1, Math.min(20, Number(weekMatch[1])));
      const remainder = weekMatch[2].trim();

      // Extract explicit reading mentions (e.g., "Ch. 3", "Chapter 4", "pp. 12-30", "Readings: ...")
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

    // Check for graded assessments (Assignment, Test, Quiz, Lab)
    const category = detectCategory(line);
    const weightPercent = detectWeight(line);
    const hasDate =
      /\b(20\d{2}-\d{1,2}-\d{1,2}|\d{1,2}\/\d{1,2}|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(
        line
      );
    const hasItemNumber = /\b(assignment|lab|quiz|test|exam|midterm|paper|project|hw)\s*#?\d+\b/i.test(
      line
    );

    if (category && (weightPercent !== undefined || hasDate || hasItemNumber)) {
      // Avoid grabbing long policy sentences (e.g., "Late assignments will lose 10% per day")
      const isPolicySentence =
        line.length > 130 ||
        /\b(late|penalty|policy|academic\s+integrity|plagiarism|missed|accommodations?|excused)\b/i.test(
          line
        );

      if (!isPolicySentence) {
        assessCounter += 1;
        const dueDate = parseDateFromLine(line, semesterStartIso, currentWeek);
        const cleanTitle = line
          .replace(/\(?\d{1,2}(?:\.\d+)?\s*%\)?/g, '')
          .replace(/^(?:week|wk)\s*\d{1,2}[\s:–—-]*/i, '')
          .replace(/\s{2,}/g, ' ')
          .replace(/^[\s•\-–—*]+|[\s:–—-]+$/g, '')
          .trim()
          .slice(0, 90);

        assessments.push({
          id: `draft_item_${assessCounter}`,
          title: cleanTitle || `${category.toUpperCase()} ${assessCounter}`,
          category,
          dueDate,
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

  return {
    detectedCode,
    detectedName,
    detectedMeetingDays,
    topics,
    assessments,
    rawText,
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
    // Configure local bundled worker via Vite URL import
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
