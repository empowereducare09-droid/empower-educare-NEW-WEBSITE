import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseEnv } from '../config/env.js';

interface DrizzleJournalEntry {
  idx: number;
  version: string;
  when: number;
  tag: string;
  breakpoints: boolean;
}

interface DrizzleJournal {
  version: string;
  dialect: string;
  entries: DrizzleJournalEntry[];
}

describe('Phase 2.1 / Phase 3.0 / Phase 4.0 / Phase 5.0 / Phase 6.0 / Phase 7.0 Runtime & Migration Readiness', () => {
  it('registers all 12 PostgreSQL migrations (0000–0011) with monotonic timestamps and matching SQL files on disk', () => {
    const migrationsDir = path.resolve(process.cwd(), 'server/db/migrations');
    const journalPath = path.join(migrationsDir, 'meta/_journal.json');
    expect(fs.existsSync(journalPath)).toBe(true);

    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as DrizzleJournal;
    expect(journal.dialect).toBe('postgresql');
    expect(journal.entries).toHaveLength(12);

    let prevWhen = -1;
    journal.entries.forEach((entry, index) => {
      expect(entry.idx).toBe(index);
      expect(entry.when).toBeGreaterThan(prevWhen);
      prevWhen = entry.when;

      const sqlFilePath = path.join(migrationsDir, `${entry.tag}.sql`);
      expect(fs.existsSync(sqlFilePath)).toBe(true);
      const sqlContent = fs.readFileSync(sqlFilePath, 'utf8');
      expect(sqlContent.trim().length).toBeGreaterThan(20);
    });

    expect(journal.entries[5]?.tag).toBe('0005_phase3_crm_admissions');
    expect(journal.entries[6]?.tag).toBe('0006_phase3_crm_rbac_role_grants');
    expect(journal.entries[7]?.tag).toBe('0007_phase4_students_finance');
    expect(journal.entries[8]?.tag).toBe('0008_phase5_academics_operations');
    expect(journal.entries[9]?.tag).toBe('0009_phase6_student_lms');
    expect(journal.entries[10]?.tag).toBe('0010_phase7_bank_ledger_and_safe_edits');
    expect(journal.entries[11]?.tag).toBe('0011_phase8_lms_drm_vault');
  });

  it('parses valid local runtime environment configuration cleanly for dev and preview', () => {
    const env = parseEnv({
      NODE_ENV: 'development',
      APP_ENV: 'local',
      API_PORT: '4000',
      API_HOST: '127.0.0.1',
      LOG_LEVEL: 'info',
      CORS_ADMIN_ORIGIN: 'http://localhost:3000',
      CORS_PUBLIC_ORIGIN: 'http://localhost:3000',
      FIREBASE_PROJECT_ID: 'empower-educare-dev',
      MFA_ENCRYPTION_KEY:
        '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    });

    expect(env.API_PORT).toBe(4000);
    expect(env.CORS_ADMIN_ORIGIN).toBe('http://localhost:3000');
    expect(env.CORS_PUBLIC_ORIGIN).toBe('http://localhost:3000');
  });
});
