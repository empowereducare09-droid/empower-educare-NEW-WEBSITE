/**
 * EMPOWER EDUCARE — DEVELOPMENT PREVIEW LOCALSTORAGE PERSISTENCE & JSON BACKUP
 *
 * Persists all mutable Development Preview Mode data (`devPreviewData`,
 * `devPreviewExamsStore`, and `courseService` storefront media overrides)
 * safely under a single versioned key so browser reloads preserve test/demo edits
 * while never affecting production builds.
 *
 * Also supports full JSON snapshot Export / Import so the owner can save a local
 * backup file to disk and restore it anytime without data loss.
 */

export const DEV_PREVIEW_STORAGE_KEY = 'empower_educare_dev_preview_v3';

export interface DevPreviewStorageBundle {
  readonly version: 3;
  readonly updatedAt: string;
  readonly app?: string;
  readonly courseMediaOverrides?: Record<string, unknown>;
  readonly examsStore?: unknown;
  readonly adminStore?: unknown;
}

export interface DevPreviewBackupSummary {
  readonly updatedAt: string;
  readonly studentsCount: number;
  readonly admissionsCount: number;
  readonly receiptsCount: number;
  readonly coursesCount: number;
  readonly certificatesCount: number;
}

const MAX_BACKUP_BYTES = 10 * 1024 * 1024; // 10 MB safety ceiling
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizePlainValue(value: unknown, depth = 0): unknown {
  if (depth > 25) return null;
  if (value === null || value === undefined) return value;
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizePlainValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(key)) continue;
      out[key] = sanitizePlainValue(val, depth + 1);
    }
    return out;
  }
  return null;
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return (globalThis as { localStorage?: Storage }).localStorage ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

export function readDevPreviewBundle(): DevPreviewStorageBundle | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(DEV_PREVIEW_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DevPreviewStorageBundle> | null;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 3) {
      return null;
    }
    return parsed as DevPreviewStorageBundle;
  } catch {
    return null;
  }
}

export function patchDevPreviewBundle(
  section: 'courseMediaOverrides' | 'examsStore' | 'adminStore',
  data: unknown
): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const existing = readDevPreviewBundle();
    const next: DevPreviewStorageBundle = {
      version: 3,
      updatedAt: new Date().toISOString(),
      app: 'empower-educare-preview',
      courseMediaOverrides:
        section === 'courseMediaOverrides'
          ? (data as Record<string, unknown>)
          : existing?.courseMediaOverrides,
      examsStore: section === 'examsStore' ? data : existing?.examsStore,
      adminStore: section === 'adminStore' ? data : existing?.adminStore,
    };
    storage.setItem(DEV_PREVIEW_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Gracefully ignore storage quota / privacy mode restrictions
  }
}

export function clearDevPreviewBundle(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(DEV_PREVIEW_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function summarizeDevPreviewBundle(
  bundle: DevPreviewStorageBundle
): DevPreviewBackupSummary {
  const admin =
    bundle.adminStore && typeof bundle.adminStore === 'object'
      ? (bundle.adminStore as Record<string, unknown>)
      : {};
  const exams =
    bundle.examsStore && typeof bundle.examsStore === 'object'
      ? (bundle.examsStore as Record<string, unknown>)
      : {};

  const studentMeta =
    admin.studentMeta && typeof admin.studentMeta === 'object'
      ? Object.keys(admin.studentMeta as Record<string, unknown>).length
      : 0;
  const admissionsCount = Array.isArray(admin.admissions)
    ? admin.admissions.length
    : 0;
  const receiptsCount = Array.isArray(admin.receipts)
    ? admin.receipts.length
    : 0;
  const coursesCount =
    admin.courseDetailsMap && typeof admin.courseDetailsMap === 'object'
      ? Object.keys(admin.courseDetailsMap as Record<string, unknown>).length
      : 0;
  const certificatesCount = Array.isArray(exams.certificates)
    ? exams.certificates.length
    : 0;

  return {
    updatedAt: bundle.updatedAt,
    studentsCount: studentMeta,
    admissionsCount,
    receiptsCount,
    coursesCount,
    certificatesCount,
  };
}

export function serializeDevPreviewBackup(): {
  readonly fileName: string;
  readonly json: string;
  readonly summary: DevPreviewBackupSummary;
} {
  const existing = readDevPreviewBundle();
  const nowIso = new Date().toISOString();
  const bundle: DevPreviewStorageBundle = {
    version: 3,
    updatedAt: nowIso,
    app: 'empower-educare-preview',
    courseMediaOverrides: existing?.courseMediaOverrides ?? {},
    examsStore: existing?.examsStore ?? {},
    adminStore: existing?.adminStore ?? {},
  };
  const dateStamp = nowIso.slice(0, 10);
  return {
    fileName: `empower-educare-backup-${dateStamp}.json`,
    json: JSON.stringify(bundle, null, 2),
    summary: summarizeDevPreviewBundle(bundle),
  };
}

export function importDevPreviewBackupFromJson(
  rawJson: string
): DevPreviewBackupSummary {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    throw new Error('Backup file is empty.');
  }
  if (rawJson.length > MAX_BACKUP_BYTES) {
    throw new Error('Backup file exceeds the 10 MB size limit.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file. Please choose a valid Empower Educare backup (.json).');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Backup file must contain a valid JSON object.');
  }

  const record = parsed as Record<string, unknown>;
  if (record.version !== 3) {
    throw new Error(
      'Unsupported backup format version. Export a fresh backup from this portal.'
    );
  }

  const hasValidPayload =
    (record.adminStore && typeof record.adminStore === 'object') ||
    (record.examsStore && typeof record.examsStore === 'object') ||
    (record.courseMediaOverrides && typeof record.courseMediaOverrides === 'object');

  if (!hasValidPayload) {
    throw new Error(
      'Backup file does not contain recognizable Empower Educare preview data.'
    );
  }

  const sanitized: DevPreviewStorageBundle = {
    version: 3,
    updatedAt:
      typeof record.updatedAt === 'string' && record.updatedAt.trim().length > 0
        ? record.updatedAt
        : new Date().toISOString(),
    app: 'empower-educare-preview',
    courseMediaOverrides:
      record.courseMediaOverrides && typeof record.courseMediaOverrides === 'object'
        ? (sanitizePlainValue(record.courseMediaOverrides) as Record<string, unknown>)
        : undefined,
    examsStore:
      record.examsStore && typeof record.examsStore === 'object'
        ? sanitizePlainValue(record.examsStore)
        : undefined,
    adminStore:
      record.adminStore && typeof record.adminStore === 'object'
        ? sanitizePlainValue(record.adminStore)
        : undefined,
  };

  const storage = getStorage();
  if (!storage) {
    throw new Error('Browser localStorage is unavailable in this environment.');
  }

  storage.setItem(DEV_PREVIEW_STORAGE_KEY, JSON.stringify(sanitized));
  return summarizeDevPreviewBundle(sanitized);
}
