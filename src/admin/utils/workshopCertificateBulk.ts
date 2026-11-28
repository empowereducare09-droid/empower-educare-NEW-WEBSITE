/**
 * Bulk Workshop Certificate Excel (.xlsx / .xls) & CSV Importer + Template Generator
 * Empower Educare India Pvt. Ltd. (Since 2003 · Nichibagh, Varanasi)
 *
 * Designed for college workshops such as SMS Varanasi (School of Management Sciences),
 * campus seminars, and corporate training batches.
 *
 * Required Columns:
 *   participant_name | workshop_title | institution_name | workshop_date
 * Optional Columns:
 *   duration_or_credits | remarks
 */

import * as XLSX from 'xlsx';
import type { BulkWorkshopCertificateRowPayload } from '../types';

export const WORKSHOP_CERT_TEMPLATE_COLUMNS = [
  'participant_name',
  'workshop_title',
  'institution_name',
  'workshop_date',
  'duration_or_credits',
  'remarks',
] as const;

export const MAX_WORKSHOP_BULK_ROWS = 500;
export const MAX_WORKSHOP_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

const SENSITIVE_GOVT_ID_REGEX =
  /\b(?:\d{4}[\s-]?\d{4}[\s-]?\d{4}|[A-Z]{5}\d{4}[A-Z])\b/i;

export interface ParsedWorkshopCertRow extends BulkWorkshopCertificateRowPayload {
  readonly rowNumber: number;
}

export interface WorkshopCertRowError {
  readonly rowNumber: number;
  readonly reason: string;
}

export interface ParsedWorkshopCertFileResult {
  readonly fileType: 'xlsx' | 'xls' | 'csv';
  readonly totalRows: number;
  readonly validRows: readonly ParsedWorkshopCertRow[];
  readonly errors: readonly WorkshopCertRowError[];
}

const HEADER_ALIASES: Record<string, (typeof WORKSHOP_CERT_TEMPLATE_COLUMNS)[number]> = {
  participant_name: 'participant_name',
  participantname: 'participant_name',
  participant: 'participant_name',
  student_name: 'participant_name',
  studentname: 'participant_name',
  name: 'participant_name',
  full_name: 'participant_name',
  attendee_name: 'participant_name',

  workshop_title: 'workshop_title',
  workshoptitle: 'workshop_title',
  workshop_name: 'workshop_title',
  workshop: 'workshop_title',
  topic: 'workshop_title',
  program_title: 'workshop_title',
  event_title: 'workshop_title',

  institution_name: 'institution_name',
  institutionname: 'institution_name',
  institution: 'institution_name',
  college_name: 'institution_name',
  collegename: 'institution_name',
  college: 'institution_name',
  university: 'institution_name',
  organization: 'institution_name',

  workshop_date: 'workshop_date',
  workshopdate: 'workshop_date',
  date: 'workshop_date',
  event_date: 'workshop_date',
  session_date: 'workshop_date',

  duration_or_credits: 'duration_or_credits',
  durationorcredits: 'duration_or_credits',
  duration: 'duration_or_credits',
  credits: 'duration_or_credits',
  hours: 'duration_or_credits',

  remarks: 'remarks',
  remark: 'remarks',
  notes: 'remarks',
  achievement: 'remarks',
  distinction: 'remarks',
};

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s\-/]+/g, '_')
    .replace(/[^a-z0-9_]/g, '');
}

function cellToString(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const yyyy = value.getFullYear();
    const mm = String(value.getMonth() + 1).padStart(2, '0');
    const dd = String(value.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return String(value).trim();
}

export function detectWorkshopFileType(
  fileName: string
): 'xlsx' | 'xls' | 'csv' | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.xls')) return 'xls';
  if (lower.endsWith('.csv')) return 'csv';
  return null;
}

/**
 * Parses an ArrayBuffer from an uploaded `.xlsx`, `.xls`, or `.csv` workshop roster.
 */
export function parseWorkshopCertBuffer(
  buffer: ArrayBuffer,
  fileName: string
): ParsedWorkshopCertFileResult {
  const fileType = detectWorkshopFileType(fileName);
  if (!fileType) {
    throw new Error(
      'Unsupported file format. Please upload an Excel (.xlsx / .xls) or CSV (.csv) file.'
    );
  }

  if (buffer.byteLength > MAX_WORKSHOP_FILE_BYTES) {
    throw new Error(
      'File size exceeds 2 MB limit. Please split large workshop rosters into batches of up to 500 participants.'
    );
  }

  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded workbook contains no worksheets.');
  }
  const worksheet = workbook.Sheets[firstSheetName];
  if (!worksheet) {
    throw new Error('Unable to read the first worksheet.');
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    raw: false,
    defval: '',
    blankrows: false,
  });

  if (matrix.length < 2) {
    throw new Error(
      'The file must include a header row and at least one participant data row.'
    );
  }

  const headerRow = matrix[0] ?? [];
  const columnMap = new Map<
    (typeof WORKSHOP_CERT_TEMPLATE_COLUMNS)[number],
    number
  >();

  headerRow.forEach((cell, colIndex) => {
    const normalized = normalizeHeaderKey(cellToString(cell));
    const canonical = HEADER_ALIASES[normalized];
    if (canonical && !columnMap.has(canonical)) {
      columnMap.set(canonical, colIndex);
    }
  });

  const requiredCols: readonly (typeof WORKSHOP_CERT_TEMPLATE_COLUMNS)[number][] = [
    'participant_name',
    'workshop_title',
    'institution_name',
    'workshop_date',
  ];
  const missingHeaders = requiredCols.filter((col) => !columnMap.has(col));
  if (missingHeaders.length > 0) {
    throw new Error(
      `Missing required column(s): ${missingHeaders.join(', ')}. Download the sample template for the exact column headers.`
    );
  }

  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_WORKSHOP_BULK_ROWS) {
    throw new Error(
      `File contains ${dataRows.length} rows, exceeding the maximum ${MAX_WORKSHOP_BULK_ROWS} certificates per batch.`
    );
  }

  const validRows: ParsedWorkshopCertRow[] = [];
  const errors: WorkshopCertRowError[] = [];

  dataRows.forEach((rowCells, idx) => {
    const rowNumber = idx + 2; // 1-indexed spreadsheet row (row 1 is header)
    const getCol = (col: (typeof WORKSHOP_CERT_TEMPLATE_COLUMNS)[number]) => {
      const colIdx = columnMap.get(col);
      return colIdx === undefined ? '' : cellToString(rowCells[colIdx]);
    };

    const participantName = getCol('participant_name');
    const workshopTitle = getCol('workshop_title');
    const institutionName = getCol('institution_name');
    const workshopDate = getCol('workshop_date');
    const durationOrCredits = getCol('duration_or_credits') || '1 Day Workshop';
    const remarks = getCol('remarks');

    // Skip completely empty trailing rows
    if (
      !participantName &&
      !workshopTitle &&
      !institutionName &&
      !workshopDate &&
      !remarks
    ) {
      return;
    }

    const rowIssues: string[] = [];
    if (participantName.length < 2) {
      rowIssues.push('participant_name must be at least 2 characters');
    }
    if (workshopTitle.length < 3) {
      rowIssues.push('workshop_title must be at least 3 characters');
    }
    if (institutionName.length < 2) {
      rowIssues.push('institution_name must be at least 2 characters');
    }
    if (workshopDate.length < 4) {
      rowIssues.push('workshop_date is required (e.g. 2026-03-14)');
    }
    if (remarks && SENSITIVE_GOVT_ID_REGEX.test(remarks)) {
      rowIssues.push('remarks must not contain sensitive government ID numbers');
    }

    if (rowIssues.length > 0) {
      errors.push({
        rowNumber,
        reason: rowIssues.join('; '),
      });
      return;
    }

    validRows.push({
      rowNumber,
      participantName,
      workshopTitle,
      institutionName,
      workshopDate,
      durationOrCredits,
      remarks: remarks || undefined,
    });
  });

  return {
    fileType,
    totalRows: validRows.length + errors.length,
    validRows,
    errors,
  };
}

export async function parseWorkshopCertFile(
  file: File
): Promise<ParsedWorkshopCertFileResult> {
  const buffer = await file.arrayBuffer();
  return parseWorkshopCertBuffer(buffer, file.name);
}

export const SAMPLE_WORKSHOP_TEMPLATE_ROWS: readonly Record<
  (typeof WORKSHOP_CERT_TEMPLATE_COLUMNS)[number],
  string
>[] = [
  {
    participant_name: 'Aditi Singh',
    workshop_title: 'AI-Powered Accounting, GST & TallyPrime Career Workshop',
    institution_name: 'SMS Varanasi (School of Management Sciences)',
    workshop_date: '2026-03-14',
    duration_or_credits: '6 Hours · 1 Credit',
    remarks: 'Active participation and practical lab completion',
  },
  {
    participant_name: 'Prakhar Mishra',
    workshop_title: 'AI-Powered Accounting, GST & TallyPrime Career Workshop',
    institution_name: 'SMS Varanasi (School of Management Sciences)',
    workshop_date: '2026-03-14',
    duration_or_credits: '6 Hours · 1 Credit',
    remarks: 'Best Practical Case Study Presentation',
  },
  {
    participant_name: 'Shreya Gupta',
    workshop_title: 'Data Analytics with Advanced Excel & Power BI Campus BootCamp',
    institution_name: 'SMS Varanasi (School of Management Sciences)',
    workshop_date: '2026-03-15',
    duration_or_credits: '12 Hours · 2 Credits',
    remarks: 'Distinction in Dashboard Project',
  },
];

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Downloads a sample `.xlsx` or `.csv` workshop roster template pre-filled with
 * SMS Varanasi example rows so admins can drop participant lists directly into Excel.
 */
export function downloadSampleWorkshopTemplate(format: 'xlsx' | 'csv'): void {
  if (format === 'csv') {
    const header = WORKSHOP_CERT_TEMPLATE_COLUMNS.join(',');
    const lines = SAMPLE_WORKSHOP_TEMPLATE_ROWS.map((row) =>
      WORKSHOP_CERT_TEMPLATE_COLUMNS.map((col) =>
        escapeCsvCell(row[col])
      ).join(',')
    );
    const csvContent = [header, ...lines].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, 'empower_educare_workshop_certificates_template.csv');
    return;
  }

  const worksheet = XLSX.utils.json_to_sheet(
    SAMPLE_WORKSHOP_TEMPLATE_ROWS.map((r) => ({ ...r })),
    { header: [...WORKSHOP_CERT_TEMPLATE_COLUMNS] }
  );
  worksheet['!cols'] = [
    { wch: 24 },
    { wch: 48 },
    { wch: 42 },
    { wch: 15 },
    { wch: 20 },
    { wch: 40 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Workshop Participants');
  const xlsxArray = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([xlsxArray], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerDownload(blob, 'empower_educare_workshop_certificates_template.xlsx');
}

function triggerDownload(blob: Blob, fileName: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
