import { afterEach, describe, expect, it } from 'vitest';
import type { LmsDrmContentTokenDto } from '../../admin/types';
import {
  clearAllVaultEntries,
  inspectRawEncryptedRecordForDiagnostics,
  listEncryptedVaultEntries,
  purgeExpiredVaultEntries,
  readMaterialFromEncryptedVault,
  saveMaterialToEncryptedVault,
} from '../encryptedOfflineVault';

const BASE_NOW = new Date('2026-11-25T06:00:00.000Z');

function makeDrmPayload(overrides?: {
  materialId?: string;
  materialCode?: string;
  title?: string;
  allowOfflineVault?: boolean;
  vaultExpiresAt?: string;
}): LmsDrmContentTokenDto {
  const materialId = overrides?.materialId ?? 'mat-vault-test-001';
  const materialCode = overrides?.materialCode ?? 'MAT-2026-9001';
  const title = overrides?.title ?? 'Confidential GST & Accounting Playbook';
  return {
    contentToken: 'signed.token.example',
    streamRef: `drm://empower-educare.internal/stream/${materialCode}`,
    issuedAt: BASE_NOW.toISOString(),
    expiresAt: new Date(BASE_NOW.getTime() + 15 * 60 * 1000).toISOString(),
    licensePolicy: {
      licenseTier: 'STUDENT_INDIVIDUAL',
      allowOfflineVault: overrides?.allowOfflineVault ?? true,
      allowAuthorizedPrint: false,
      maxDevices: 2,
      activeDeviceCount: 1,
    },
    watermark: {
      licenseTier: 'STUDENT_INDIVIDUAL',
      holderName: 'Aarav Sharma',
      holderId: 'STU-2026-0001',
      maskedMobile: '+91-XXXXXX4510',
      partnerInstituteName: null,
      licensedTerritory: null,
      timestampIst: '25 Nov 2026, 11:30:00 am IST',
      noticeText: 'STRICTLY FOR PERSONAL USE — DO NOT FORWARD',
      watermarkLinePrimary: 'Aarav Sharma | STU-2026-0001 | +91-XXXXXX4510',
      watermarkLineSecondary:
        'STRICTLY FOR PERSONAL USE — DO NOT FORWARD • 25 Nov 2026, 11:30:00 am IST',
    },
    vaultWrapping: {
      algorithm: 'AES-GCM',
      keyLengthBits: 256,
      kdf: 'PBKDF2-SHA256',
      iterations: 10000, // lower iterations in unit test for fast CI runtime
      keyId: `key-${materialCode}`,
      saltBase64: 'ZW1wb3dlci1lZHVjYXJlLXZhdWx0LXNhbHQtMDAx',
      vaultExpiresAt:
        overrides?.vaultExpiresAt ??
        new Date(BASE_NOW.getTime() + 14 * 86400 * 1000).toISOString(),
    },
    protectedDocument: {
      materialId,
      materialCode,
      courseTitle: 'CAE',
      moduleTitle: 'Module 1: GST Compliance',
      title,
      resourceType: 'EBOOK',
      versionLabel: 'v1.0',
      totalPages: 1,
      pages: [
        {
          pageNumber: 1,
          heading: 'Proprietary Section Alpha',
          sections: [
            'SECRET_PROPRIETARY_SYLLABUS_TEXT_DO_NOT_LEAK_IN_PLAINTEXT',
          ],
          keyTakeaway: 'Protected by AES-GCM-256 Zero-Forward Offline Vault.',
        },
      ],
    },
  };
}

describe('Zero-Forward AES-GCM-256 Encrypted Offline Vault', () => {
  afterEach(async () => {
    await clearAllVaultEntries();
  });

  it('encrypts materials with AES-GCM-256 (zero plaintext at rest) and decrypts only for the bound student + device', async () => {
    const payload = makeDrmPayload();
    const summary = await saveMaterialToEncryptedVault({
      studentId: 'stu-001',
      courseId: 'crs-cae',
      deviceFingerprint: 'device-fp-primary-001',
      drmPayload: payload,
      now: BASE_NOW,
    });

    expect(summary.materialCode).toBe('MAT-2026-9001');
    expect(summary.isExpired).toBe(false);
    expect(summary.byteSize).toBeGreaterThan(32);

    // Inspect raw stored record: must NOT contain plaintext document content
    const raw = await inspectRawEncryptedRecordForDiagnostics('mat-vault-test-001');
    expect(raw).not.toBeNull();
    expect(raw?.ciphertextBase64).not.toContain('SECRET_PROPRIETARY_SYLLABUS_TEXT');
    expect(raw?.ciphertextBase64).not.toContain('Aarav Sharma');

    // Bound student + bound device decrypts cleanly
    const decrypted = await readMaterialFromEncryptedVault({
      materialId: 'mat-vault-test-001',
      studentId: 'stu-001',
      deviceFingerprint: 'device-fp-primary-001',
      now: BASE_NOW,
    });
    expect(decrypted).not.toBeNull();
    expect(decrypted?.protectedDocument.pages[0]?.sections[0]).toBe(
      'SECRET_PROPRIETARY_SYLLABUS_TEXT_DO_NOT_LEAK_IN_PLAINTEXT'
    );

    // Copied ciphertext on a different device fails AES-GCM authentication
    const wrongDevice = await readMaterialFromEncryptedVault({
      materialId: 'mat-vault-test-001',
      studentId: 'stu-001',
      deviceFingerprint: 'device-fp-copied-to-attacker-999',
      now: BASE_NOW,
    });
    expect(wrongDevice).toBeNull();

    // Different student cannot read the record
    const wrongStudent = await readMaterialFromEncryptedVault({
      materialId: 'mat-vault-test-001',
      studentId: 'stu-002',
      deviceFingerprint: 'device-fp-primary-001',
      now: BASE_NOW,
    });
    expect(wrongStudent).toBeNull();
  });

  it('automatically purges expired entries and revoked course materials', async () => {
    await saveMaterialToEncryptedVault({
      studentId: 'stu-001',
      courseId: 'crs-active',
      deviceFingerprint: 'device-fp-001',
      drmPayload: makeDrmPayload({
        materialId: 'mat-active',
        materialCode: 'MAT-2026-9010',
        vaultExpiresAt: new Date(
          BASE_NOW.getTime() + 10 * 86400 * 1000
        ).toISOString(),
      }),
      now: BASE_NOW,
    });

    await saveMaterialToEncryptedVault({
      studentId: 'stu-001',
      courseId: 'crs-revoked',
      deviceFingerprint: 'device-fp-001',
      drmPayload: makeDrmPayload({
        materialId: 'mat-revoked',
        materialCode: 'MAT-2026-9011',
        vaultExpiresAt: new Date(
          BASE_NOW.getTime() + 10 * 86400 * 1000
        ).toISOString(),
      }),
      now: BASE_NOW,
    });

    // Revoking crs-revoked purges mat-revoked while retaining mat-active
    const purgedRevoked = await purgeExpiredVaultEntries({
      studentId: 'stu-001',
      activeCourseIds: new Set(['crs-active']),
      now: BASE_NOW,
    });
    expect(purgedRevoked).toBe(1);

    const remaining = await listEncryptedVaultEntries({
      studentId: 'stu-001',
      activeCourseIds: new Set(['crs-active']),
      now: BASE_NOW,
    });
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.materialId).toBe('mat-active');

    // Advancing clock past 14 days auto-expires and purges mat-active
    const afterExpiry = new Date(BASE_NOW.getTime() + 20 * 86400 * 1000);
    const readExpired = await readMaterialFromEncryptedVault({
      materialId: 'mat-active',
      studentId: 'stu-001',
      deviceFingerprint: 'device-fp-001',
      now: afterExpiry,
    });
    expect(readExpired).toBeNull();

    const afterPurge = await listEncryptedVaultEntries({
      studentId: 'stu-001',
      now: afterExpiry,
    });
    expect(afterPurge).toHaveLength(0);
  });
});
