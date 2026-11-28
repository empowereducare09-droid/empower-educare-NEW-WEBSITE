/**
 * Server-side Workshop Certificate Store (Bulk College / Institutional Workshops)
 *
 * Stores workshop participation/excellence certificates generated via bulk
 * Excel/CSV import (e.g., SMS Varanasi college workshops) and exposes a
 * strictly zero-PII public verification projection for `/api/v1/public/verify/:code`.
 *
 * Security & Compliance:
 *  - Uses only verified institutional accreditations (ISO 9001:2015, IAF, MCA, MSME).
 *  - Never stores or projects sensitive government ID numbers or private contact PII.
 */

import crypto from 'node:crypto';

export type ServerCertificateStatus = 'VALID' | 'REVOKED';

export interface ServerWorkshopCertificate {
  readonly id: string;
  readonly certificateNumber: string;
  readonly batchId: string;
  readonly participantName: string;
  readonly workshopTitle: string;
  readonly institutionName: string;
  readonly workshopDate: string;
  readonly durationOrCredits: string;
  readonly remarks: string | null;
  readonly issuedAt: string;
  readonly issuedBy: string | null;
  readonly issuedByLabel: string | null;
  readonly status: ServerCertificateStatus;
  readonly revocationReason: string | null;
  readonly revokedAt: string | null;
}

export interface ServerPublicVerifiedWorkshopCertificate {
  readonly certificateNumber: string;
  readonly studentName: string;
  readonly courseName: string;
  readonly issuedAt: string;
  readonly grade: 'A';
  readonly result: 'PASS';
  readonly status: ServerCertificateStatus;
  readonly revokedAt?: string | null;
  readonly revocationReason?: string | null;
  readonly certificateKind: 'WORKSHOP';
  readonly institutionName: string;
  readonly workshopDate: string;
  readonly durationOrCredits: string;
  readonly remarks: string | null;
}

export interface BulkWorkshopRowInput {
  readonly participantName: string;
  readonly workshopTitle: string;
  readonly institutionName: string;
  readonly workshopDate: string;
  readonly durationOrCredits?: string;
  readonly remarks?: string;
}

class WorkshopCertificatesStore {
  private records: ServerWorkshopCertificate[] = [];
  private seq = 0;

  constructor() {
    this.seedDefaults();
  }

  private seedDefaults(): void {
    this.records = [
      {
        id: 'ws-cert-sms-001',
        certificateNumber: 'EE-WS-2026-00001',
        batchId: 'WS-BATCH-2026-SMS01',
        participantName: 'Ananya Srivastava',
        workshopTitle: 'AI-Powered Accounting, GST & TallyPrime Career Workshop',
        institutionName: 'SMS Varanasi (School of Management Sciences)',
        workshopDate: '2026-02-18',
        durationOrCredits: '6 Hours · 1 Credit',
        remarks: 'Active participation and practical lab completion',
        issuedAt: '2026-02-18T11:30:00.000Z',
        issuedBy: 'system-seed',
        issuedByLabel: 'Ashish Verma (Founder & Director)',
        status: 'VALID',
        revocationReason: null,
        revokedAt: null,
      },
      {
        id: 'ws-cert-sms-002',
        certificateNumber: 'EE-WS-2026-00002',
        batchId: 'WS-BATCH-2026-SMS01',
        participantName: 'Rohan Tiwari',
        workshopTitle: 'AI-Powered Accounting, GST & TallyPrime Career Workshop',
        institutionName: 'SMS Varanasi (School of Management Sciences)',
        workshopDate: '2026-02-18',
        durationOrCredits: '6 Hours · 1 Credit',
        remarks: 'Outstanding practical performance',
        issuedAt: '2026-02-18T11:30:00.000Z',
        issuedBy: 'system-seed',
        issuedByLabel: 'Ashish Verma (Founder & Director)',
        status: 'VALID',
        revocationReason: null,
        revokedAt: null,
      },
    ];
    this.seq = 2;
  }

  list(filters: {
    institution?: string;
    batchId?: string;
    status?: 'VALID' | 'REVOKED' | '';
    search?: string;
  } = {}): { readonly certificates: readonly ServerWorkshopCertificate[]; readonly total: number } {
    const q = (filters.search ?? '').trim().toLowerCase();
    const inst = (filters.institution ?? '').trim().toLowerCase();
    const batch = (filters.batchId ?? '').trim().toLowerCase();

    const filtered = this.records.filter((item) => {
      if (filters.status && item.status !== filters.status) return false;
      if (inst && !item.institutionName.toLowerCase().includes(inst)) return false;
      if (batch && item.batchId.toLowerCase() !== batch) return false;
      if (q) {
        const hay =
          `${item.certificateNumber} ${item.participantName} ${item.workshopTitle} ${item.institutionName} ${item.batchId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return {
      certificates: filtered.map((item) => ({ ...item })),
      total: filtered.length,
    };
  }

  bulkGenerate(input: {
    batchLabel?: string;
    rows: readonly BulkWorkshopRowInput[];
    issuedBy: string | null;
    issuedByLabel: string | null;
  }): {
    readonly batchId: string;
    readonly generatedCount: number;
    readonly certificates: readonly ServerWorkshopCertificate[];
    readonly skippedRows: readonly { readonly rowIndex: number; readonly reason: string }[];
  } {
    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    const batchSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();
    const cleanBatchTag = (input.batchLabel ?? '')
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 8)
      .toUpperCase();
    const batchId = cleanBatchTag
      ? `WS-${year}-${cleanBatchTag}-${batchSuffix}`
      : `WS-BATCH-${year}-${batchSuffix}`;

    const generated: ServerWorkshopCertificate[] = [];
    const skippedRows: { rowIndex: number; reason: string }[] = [];

    input.rows.forEach((row, idx) => {
      const participantName = row.participantName.trim();
      const workshopTitle = row.workshopTitle.trim();
      const institutionName = row.institutionName.trim();
      const workshopDate = row.workshopDate.trim();
      if (!participantName || !workshopTitle || !institutionName || !workshopDate) {
        skippedRows.push({
          rowIndex: idx + 1,
          reason: 'Missing required participant, workshop, institution, or date value.',
        });
        return;
      }

      this.seq += 1;
      const certNum = `EE-WS-${year}-${String(this.seq).padStart(5, '0')}`;
      const record: ServerWorkshopCertificate = {
        id: `ws-cert-${crypto.randomUUID()}`,
        certificateNumber: certNum,
        batchId,
        participantName,
        workshopTitle,
        institutionName,
        workshopDate,
        durationOrCredits: (row.durationOrCredits ?? '').trim() || '1 Day Workshop',
        remarks: (row.remarks ?? '').trim() || null,
        issuedAt: nowIso,
        issuedBy: input.issuedBy,
        issuedByLabel: input.issuedByLabel,
        status: 'VALID',
        revocationReason: null,
        revokedAt: null,
      };
      this.records = [record, ...this.records];
      generated.push(record);
    });

    return {
      batchId,
      generatedCount: generated.length,
      certificates: generated,
      skippedRows,
    };
  }

  revoke(
    id: string,
    revocationReason: string
  ): ServerWorkshopCertificate | null {
    const idx = this.records.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const existing = this.records[idx]!;
    if (existing.status === 'REVOKED') {
      return { ...existing };
    }
    const updated: ServerWorkshopCertificate = {
      ...existing,
      status: 'REVOKED',
      revocationReason: revocationReason.trim(),
      revokedAt: new Date().toISOString(),
    };
    this.records[idx] = updated;
    return { ...updated };
  }

  /**
   * Public zero-PII verification lookup by certificate number (case-insensitive).
   */
  verifyPublic(certificateNumber: string): {
    readonly found: boolean;
    readonly status: 'VALID' | 'REVOKED' | 'NOT_FOUND';
    readonly certificate: ServerPublicVerifiedWorkshopCertificate | null;
  } {
    const normalized = certificateNumber.trim().toUpperCase();
    const match = this.records.find(
      (item) => item.certificateNumber.toUpperCase() === normalized
    );
    if (!match) {
      return { found: false, status: 'NOT_FOUND', certificate: null };
    }
    return {
      found: true,
      status: match.status,
      certificate: {
        certificateNumber: match.certificateNumber,
        studentName: match.participantName,
        courseName: match.workshopTitle,
        issuedAt: match.issuedAt,
        grade: 'A',
        result: 'PASS',
        status: match.status,
        revokedAt: match.revokedAt,
        revocationReason: match.revocationReason,
        certificateKind: 'WORKSHOP',
        institutionName: match.institutionName,
        workshopDate: match.workshopDate,
        durationOrCredits: match.durationOrCredits,
        remarks: match.remarks,
      },
    };
  }
}

export const workshopCertificatesStore = new WorkshopCertificatesStore();
