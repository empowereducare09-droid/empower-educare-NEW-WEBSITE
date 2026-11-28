import * as XLSX from 'xlsx';
import type { BulkImportQuestionRowPayload, ExamDifficulty } from '../types';

export interface ParsedBulkQuestionRow extends BulkImportQuestionRowPayload {
  readonly rowNumber: number;
  readonly courseRef: string;
}

export interface ParsedBulkQuestionError {
  readonly rowNumber: number;
  readonly message: string;
}

export interface ParsedQuestionImportFileResult {
  readonly fileType: 'xlsx' | 'xls' | 'csv';
  readonly totalRows: number;
  readonly validRows: readonly ParsedBulkQuestionRow[];
  readonly errors: readonly ParsedBulkQuestionError[];
}

export const BULK_IMPORT_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const BULK_IMPORT_MAX_ROWS = 500;

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function pickCell(
  record: Record<string, unknown>,
  aliases: readonly string[]
): string {
  for (const key of aliases) {
    const val = record[key];
    if (val !== undefined && val !== null) {
      const str = String(val).trim();
      if (str.length > 0) return str;
    }
  }
  return '';
}

export function normalizeBulkCorrectOption(
  raw: string
): { valid: true; index: number } | { valid: false; error: string } {
  const normalized = raw.trim().toUpperCase();
  if (normalized === 'A' || normalized === 'OPTION A' || normalized === 'OPTION_A') {
    return { valid: true, index: 0 };
  }
  if (normalized === 'B' || normalized === 'OPTION B' || normalized === 'OPTION_B') {
    return { valid: true, index: 1 };
  }
  if (normalized === 'C' || normalized === 'OPTION C' || normalized === 'OPTION_C') {
    return { valid: true, index: 2 };
  }
  if (normalized === 'D' || normalized === 'OPTION D' || normalized === 'OPTION_D') {
    return { valid: true, index: 3 };
  }
  if (/^[0-3]$/.test(normalized)) {
    return { valid: true, index: Number.parseInt(normalized, 10) };
  }
  if (normalized === '4') {
    return { valid: true, index: 3 };
  }
  return {
    valid: false,
    error: `Invalid correct_option "${raw}". Expected A, B, C, D, or 0–3.`,
  };
}

function normalizeDifficulty(raw: string): ExamDifficulty | null {
  if (!raw.trim()) return 'MEDIUM';
  const upper = raw.trim().toUpperCase();
  if (upper === 'EASY' || upper === 'MEDIUM' || upper === 'HARD') {
    return upper;
  }
  return null;
}

export function detectQuestionImportFileType(
  fileName: string
): 'xlsx' | 'xls' | 'csv' | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.xls')) return 'xls';
  if (lower.endsWith('.csv')) return 'csv';
  return null;
}

export function parseQuestionWorkbookBuffer(
  buffer: ArrayBuffer,
  fileName: string
): ParsedQuestionImportFileResult {
  const fileType = detectQuestionImportFileType(fileName);
  if (!fileType) {
    throw new Error('Unsupported file format. Upload .xlsx, .xls, or .csv.');
  }
  if (buffer.byteLength > BULK_IMPORT_MAX_BYTES) {
    throw new Error('File exceeds the maximum allowed size of 2 MB.');
  }

  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded workbook contains no worksheets.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  if (rawObjects.length === 0) {
    throw new Error(
      'No data rows found in the uploaded file. Ensure row 1 contains headers and row 2+ contains questions.'
    );
  }
  if (rawObjects.length > BULK_IMPORT_MAX_ROWS) {
    throw new Error(
      `File contains ${rawObjects.length} rows, exceeding the maximum batch size of ${BULK_IMPORT_MAX_ROWS} rows.`
    );
  }

  const validRows: ParsedBulkQuestionRow[] = [];
  const errors: ParsedBulkQuestionError[] = [];

  rawObjects.forEach((rawRow, idx) => {
    const rowNumber = idx + 2; // Header is row 1
    const normalizedRecord: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(rawRow)) {
      normalizedRecord[normalizeHeaderKey(key)] = val;
    }

    const courseRef = pickCell(normalizedRecord, [
      'course_code',
      'coursecode',
      'course_id',
      'courseid',
      'course_slug',
      'slug',
      'course',
    ]);
    const moduleStr = pickCell(normalizedRecord, [
      'module_number',
      'modulenumber',
      'module_no',
      'module',
    ]);
    const questionText = pickCell(normalizedRecord, [
      'question_text',
      'questiontext',
      'question',
      'mcq_question',
    ]);
    const optA = pickCell(normalizedRecord, ['option_a', 'optiona', 'a', 'opt_a']);
    const optB = pickCell(normalizedRecord, ['option_b', 'optionb', 'b', 'opt_b']);
    const optC = pickCell(normalizedRecord, ['option_c', 'optionc', 'c', 'opt_c']);
    const optD = pickCell(normalizedRecord, ['option_d', 'optiond', 'd', 'opt_d']);
    const correctRaw = pickCell(normalizedRecord, [
      'correct_option',
      'correctoption',
      'correct_option_index',
      'correctoptionindex',
      'answer',
      'correct_answer',
    ]);
    const marksStr = pickCell(normalizedRecord, ['marks', 'score', 'points']);
    const difficultyRaw = pickCell(normalizedRecord, ['difficulty', 'level']);
    const explanation = pickCell(normalizedRecord, [
      'explanation',
      'answer_explanation',
      'note',
    ]);

    // Skip completely blank trailing lines
    if (
      !courseRef &&
      !questionText &&
      !optA &&
      !optB &&
      !optC &&
      !optD &&
      !correctRaw
    ) {
      return;
    }

    if (!courseRef) {
      errors.push({
        rowNumber,
        message: 'Missing course_code (e.g., EE-MASTER-01 or ai-powered-adca).',
      });
      return;
    }
    if (questionText.length < 8) {
      errors.push({
        rowNumber,
        message: 'question_text must be at least 8 characters long.',
      });
      return;
    }
    if (!optA || !optB || !optC || !optD) {
      errors.push({
        rowNumber,
        message: 'All four options (option_a, option_b, option_c, option_d) are required.',
      });
      return;
    }

    const moduleNumber = moduleStr ? Number.parseInt(moduleStr, 10) : 1;
    if (!Number.isInteger(moduleNumber) || moduleNumber < 1 || moduleNumber > 50) {
      errors.push({
        rowNumber,
        message: `Invalid module_number "${moduleStr}". Must be an integer between 1 and 50.`,
      });
      return;
    }

    const correctCheck = normalizeBulkCorrectOption(correctRaw);
    if (correctCheck.valid === false) {
      errors.push({ rowNumber, message: correctCheck.error });
      return;
    }

    const marks = marksStr ? Number.parseInt(marksStr, 10) : 2;
    if (!Number.isInteger(marks) || marks < 1 || marks > 20) {
      errors.push({
        rowNumber,
        message: `Invalid marks "${marksStr}". Must be an integer between 1 and 20.`,
      });
      return;
    }

    const difficulty = normalizeDifficulty(difficultyRaw);
    if (!difficulty) {
      errors.push({
        rowNumber,
        message: `Invalid difficulty "${difficultyRaw}". Allowed values: EASY, MEDIUM, HARD.`,
      });
      return;
    }

    const looksLikeUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        courseRef
      );
    const looksLikeCode = /^EE-(?:MASTER|CRS)-\d+$/i.test(courseRef);

    validRows.push({
      rowNumber,
      courseRef,
      ...(looksLikeUuid
        ? { courseId: courseRef }
        : looksLikeCode
          ? { courseCode: courseRef.toUpperCase() }
          : { slug: courseRef }),
      moduleNumber,
      questionText,
      options: [optA, optB, optC, optD],
      correctOptionIndex: correctCheck.index,
      marks,
      difficulty,
      explanation: explanation || null,
      isActive: true,
    });
  });

  if (validRows.length === 0 && errors.length === 0) {
    throw new Error('The uploaded file contains only blank rows.');
  }

  return {
    fileType,
    totalRows: validRows.length + errors.length,
    validRows,
    errors,
  };
}

export async function parseQuestionImportFile(
  file: File
): Promise<ParsedQuestionImportFileResult> {
  if (file.size > BULK_IMPORT_MAX_BYTES) {
    throw new Error('File exceeds the maximum allowed size of 2 MB.');
  }
  const buffer = await file.arrayBuffer();
  return parseQuestionWorkbookBuffer(buffer, file.name);
}

const SAMPLE_TEMPLATE_ROWS: readonly Record<string, string | number>[] = [
  {
    course_code: 'EE-MASTER-01',
    module_number: 1,
    question_text:
      'Which keyboard shortcut creates a new workbook in Microsoft Excel?',
    option_a: 'Ctrl + N',
    option_b: 'Ctrl + W',
    option_c: 'Ctrl + P',
    option_d: 'Alt + F4',
    correct_option: 'A',
    marks: 2,
    difficulty: 'EASY',
    explanation: 'Ctrl + N opens a new blank workbook across Excel versions.',
  },
  {
    course_code: 'EE-MASTER-04',
    module_number: 2,
    question_text:
      'Under GST rules in TallyPrime, which voucher records interstate taxable sales?',
    option_a: 'Purchase Voucher (F9)',
    option_b: 'Sales Voucher (F8) with IGST ledger',
    option_c: 'Contra Voucher (F4)',
    option_d: 'Payment Voucher (F5)',
    correct_option: 'B',
    marks: 2,
    difficulty: 'MEDIUM',
    explanation: 'Interstate outward supply uses Sales Voucher (F8) with IGST.',
  },
  {
    course_code: 'EE-MASTER-12',
    module_number: 1,
    question_text:
      'In prompt engineering, specifying output format and role constraints primarily improves:',
    option_a: 'Disk fragmentation',
    option_b: 'Response consistency and accuracy',
    option_c: 'Monitor refresh rate',
    option_d: 'RAM clock frequency',
    correct_option: 'B',
    marks: 2,
    difficulty: 'MEDIUM',
    explanation:
      'Structured role and format instructions reduce ambiguity in model outputs.',
  },
];

export function downloadSampleQuestionsTemplate(format: 'xlsx' | 'csv'): void {
  const worksheet = XLSX.utils.json_to_sheet([...SAMPLE_TEMPLATE_ROWS]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'MCQ_Template');

  const blob =
    format === 'csv'
      ? new Blob([XLSX.utils.sheet_to_csv(worksheet)], {
          type: 'text/csv;charset=utf-8;',
        })
      : new Blob(
          [
            XLSX.write(workbook, {
              bookType: 'xlsx',
              type: 'array',
            }) as ArrayBuffer,
          ],
          {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }
        );

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download =
    format === 'csv'
      ? 'empower_educare_mcq_template.csv'
      : 'empower_educare_mcq_template.xlsx';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
