// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { devPreviewExamsStore } from '../services/devPreviewExamsStore';
import { parseQuestionWorkbookBuffer } from '../utils/questionBulkImport';

function buildXlsxArrayBuffer(rows: Record<string, unknown>[]): ArrayBuffer {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'MCQs');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as Uint8Array | ArrayBuffer;
  return out instanceof ArrayBuffer ? out : new Uint8Array(out).slice().buffer;
}

describe('Admin Question Bank Excel / CSV Bulk Import', () => {
  it('parses valid .xlsx rows, flags invalid rows with row numbers, and persists into devPreviewExamsStore', () => {
    const buffer = buildXlsxArrayBuffer([
      {
        course_code: 'EE-MASTER-01',
        module_number: 1,
        question_text: 'Which shortcut opens the Print dialog in MS Word?',
        option_a: 'Ctrl + P',
        option_b: 'Ctrl + S',
        option_c: 'Ctrl + C',
        option_d: 'Ctrl + V',
        correct_option: 'A',
        marks: 2,
        difficulty: 'EASY',
        explanation: 'Ctrl + P triggers Print across Microsoft Office apps.',
      },
      {
        course_code: 'EE-MASTER-04',
        module_number: 2,
        question_text: 'Which shortcut creates a Payment Voucher in TallyPrime?',
        option_a: 'F4',
        option_b: 'F5',
        option_c: 'F8',
        option_d: 'F9',
        correct_option: 'B',
        marks: 3,
        difficulty: 'MEDIUM',
      },
      {
        course_code: 'EE-MASTER-01',
        module_number: 1,
        question_text: 'Short?', // Too short (<8 chars) -> flagged error
        option_a: 'A',
        option_b: 'B',
        option_c: 'C',
        option_d: 'D',
        correct_option: 'Z',
      },
    ]);

    const parsed = parseQuestionWorkbookBuffer(buffer, 'questions.xlsx');
    expect(parsed.fileType).toBe('xlsx');
    expect(parsed.totalRows).toBe(3);
    expect(parsed.validRows).toHaveLength(2);
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0]?.rowNumber).toBe(4);

    devPreviewExamsStore.reset();
    const beforeCount = devPreviewExamsStore.listQuestions().total;
    const imported = devPreviewExamsStore.bulkImportQuestions({
      sourceFileType: parsed.fileType,
      rows: [
        ...parsed.validRows,
        {
          courseCode: 'EE-INVALID-999',
          moduleNumber: 1,
          questionText: 'Valid question text referencing missing course code?',
          options: ['1', '2', '3', '4'],
          correctOptionIndex: 0,
          marks: 2,
          difficulty: 'EASY',
        },
      ],
    });

    expect(imported.importedCount).toBe(2);
    expect(imported.skippedCount).toBe(1);
    expect(imported.errors[0]?.message).toContain('EE-INVALID-999');
    expect(devPreviewExamsStore.listQuestions().total).toBe(beforeCount + 2);
  });

  it('parses CSV buffers and normalizes numeric correct_option values (0–3 and 1–4)', () => {
    const csv = [
      'course_code,module_number,question_text,option_a,option_b,option_c,option_d,correct_option,marks,difficulty',
      'ai-powered-adca,1,"What does CPU stand for in computer fundamentals?",Central Process Unit,Central Processing Unit,Control Processing Unit,Core Program Unit,1,2,EASY',
    ].join('\n');
    const encoded = new TextEncoder().encode(csv);
    const buffer = encoded.buffer.slice(
      encoded.byteOffset,
      encoded.byteOffset + encoded.byteLength
    );

    const parsed = parseQuestionWorkbookBuffer(buffer, 'questions.csv');
    expect(parsed.fileType).toBe('csv');
    expect(parsed.validRows).toHaveLength(1);
    expect(parsed.validRows[0]?.slug).toBe('ai-powered-adca');
    expect(parsed.validRows[0]?.correctOptionIndex).toBe(1);
  });
});
