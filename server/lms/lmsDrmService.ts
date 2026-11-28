import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { LmsLicenseTier, LmsStudyMaterialResourceType } from '../db/schema/lms.js';

/**
 * EMPOWER EDUCARE — DUAL-TIER CONTENT SECURITY & DRM SIGNING SERVICE
 *
 * - Issues short-lived HMAC-SHA256 signed content access tokens bound to
 *   studentId + materialId + deviceFingerprintHash + licenseTier.
 * - Never embeds or exposes raw Google Drive or origin storage URLs.
 * - Generates per-user/device AES-GCM-256 vault wrapping metadata (PBKDF2-SHA256 salt
 *   and key identifier, never raw server secret).
 * - Formats Indian Standard Time (Asia/Kolkata / IST) forensic watermarks with
 *   masked mobile numbers (+91-XXXXXX1234).
 */

const EPHEMERAL_FALLBACK_SIGNING_SECRET = randomBytes(32).toString('hex');

const IST_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

export const DEFAULT_DRM_MAX_DEVICES = 2;
export const DRM_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const OFFLINE_VAULT_DEFAULT_TTL_DAYS = 14;

export interface DrmSignedTokenClaims {
  readonly sub: string; // studentId
  readonly mat: string; // materialId
  readonly code: string; // materialCode
  readonly dev: string; // truncated SHA-256 device fingerprint digest
  readonly tier: LmsLicenseTier;
  readonly print: boolean;
  readonly offline: boolean;
  readonly iat: number; // unix seconds
  readonly exp: number; // unix seconds
}

export interface DrmWatermarkPayload {
  readonly licenseTier: LmsLicenseTier;
  readonly holderName: string;
  readonly holderId: string;
  readonly maskedMobile: string;
  readonly partnerInstituteName: string | null;
  readonly licensedTerritory: string | null;
  readonly timestampIst: string;
  readonly noticeText: string;
  readonly watermarkLinePrimary: string;
  readonly watermarkLineSecondary: string;
}

export interface DrmVaultWrappingMetadata {
  readonly algorithm: 'AES-GCM';
  readonly keyLengthBits: 256;
  readonly kdf: 'PBKDF2-SHA256';
  readonly iterations: number;
  readonly keyId: string;
  readonly saltBase64: string;
  readonly vaultExpiresAt: string;
}

export interface DrmProtectedPage {
  readonly pageNumber: number;
  readonly heading: string;
  readonly sections: readonly string[];
  readonly keyTakeaway: string;
}

export interface DrmProtectedDocument {
  readonly materialId: string;
  readonly materialCode: string;
  readonly courseTitle: string;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly resourceType: LmsStudyMaterialResourceType;
  readonly versionLabel: string;
  readonly totalPages: number;
  readonly pages: readonly DrmProtectedPage[];
}

export interface DrmContentTokenResponse {
  readonly contentToken: string;
  readonly streamRef: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly licensePolicy: {
    readonly licenseTier: LmsLicenseTier;
    readonly allowOfflineVault: boolean;
    readonly allowAuthorizedPrint: boolean;
    readonly maxDevices: number;
    readonly activeDeviceCount: number;
  };
  readonly watermark: DrmWatermarkPayload;
  readonly vaultWrapping: DrmVaultWrappingMetadata;
  readonly protectedDocument: DrmProtectedDocument;
}

function resolveDrmSigningSecret(overrideSecret?: string): string {
  const candidate =
    overrideSecret?.trim() ||
    process.env.DRM_SIGNING_SECRET?.trim() ||
    process.env.MFA_ENCRYPTION_KEY?.trim();
  if (candidate && candidate.length >= 16) {
    return candidate;
  }
  return EPHEMERAL_FALLBACK_SIGNING_SECRET;
}

export function hashDeviceFingerprint(deviceFingerprint: string): string {
  return createHash('sha256')
    .update(deviceFingerprint.trim())
    .digest('hex')
    .slice(0, 24);
}

export function formatIstTimestamp(date: Date): string {
  return `${IST_DATE_TIME_FORMATTER.format(date)} IST`;
}

export function maskIndianMobile(rawMobile: string): string {
  const digits = rawMobile.replace(/\D/g, '');
  if (digits.length >= 4) {
    const lastFour = digits.slice(-4);
    return `+91-XXXXXX${lastFour}`;
  }
  return '+91-XXXXXX0000';
}

export function signDrmContentToken(
  claims: DrmSignedTokenClaims,
  signingSecret?: string
): string {
  const secret = resolveDrmSigningSecret(signingSecret);
  const headerB64 = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'EE-DRM' }),
    'utf8'
  ).toString('base64url');
  const bodyB64 = Buffer.from(JSON.stringify(claims), 'utf8').toString(
    'base64url'
  );
  const sigB64 = createHmac('sha256', secret)
    .update(`${headerB64}.${bodyB64}`)
    .digest('base64url');
  return `${headerB64}.${bodyB64}.${sigB64}`;
}

export function verifyDrmContentToken(
  token: string,
  now: Date = new Date(),
  signingSecret?: string
): DrmSignedTokenClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, bodyB64, sigB64] = parts;
  if (!headerB64 || !bodyB64 || !sigB64) return null;

  const secret = resolveDrmSigningSecret(signingSecret);
  const expectedSig = createHmac('sha256', secret)
    .update(`${headerB64}.${bodyB64}`)
    .digest('base64url');

  const actualBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    actualBuf.length !== expectedBuf.length ||
    !timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(bodyB64, 'base64url').toString('utf8')
    ) as DrmSignedTokenClaims;
    if (
      typeof parsed.sub !== 'string' ||
      typeof parsed.mat !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Math.floor(now.getTime() / 1000) > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function deriveVaultWrappingMetadata(params: {
  readonly studentId: string;
  readonly materialId: string;
  readonly deviceFingerprint: string;
  readonly accessValidUntil: Date | null;
  readonly now: Date;
  readonly signingSecret?: string;
}): DrmVaultWrappingMetadata {
  const secret = resolveDrmSigningSecret(params.signingSecret);
  const saltBytes = createHmac('sha256', secret)
    .update(
      `ee-vault-salt:${params.studentId}:${params.materialId}:${hashDeviceFingerprint(params.deviceFingerprint)}`
    )
    .digest()
    .subarray(0, 16);

  const keyId = `vk_${createHash('sha256')
    .update(`${params.studentId}:${params.materialId}:${params.deviceFingerprint}`)
    .digest('hex')
    .slice(0, 16)}`;

  const defaultExpiry = new Date(
    params.now.getTime() + OFFLINE_VAULT_DEFAULT_TTL_DAYS * 24 * 60 * 60 * 1000
  );
  const vaultExpiresAtDate =
    params.accessValidUntil &&
    params.accessValidUntil.getTime() < defaultExpiry.getTime()
      ? params.accessValidUntil
      : defaultExpiry;

  return {
    algorithm: 'AES-GCM',
    keyLengthBits: 256,
    kdf: 'PBKDF2-SHA256',
    iterations: 120000,
    keyId,
    saltBase64: saltBytes.toString('base64'),
    vaultExpiresAt: vaultExpiresAtDate.toISOString(),
  };
}

export function buildDrmWatermarkPayload(params: {
  readonly licenseTier: LmsLicenseTier;
  readonly studentName: string;
  readonly studentCode: string;
  readonly mobile: string;
  readonly partnerInstituteName?: string | null;
  readonly licensedTerritory?: string | null;
  readonly now: Date;
}): DrmWatermarkPayload {
  const maskedMobile = maskIndianMobile(params.mobile);
  const timestampIst = formatIstTimestamp(params.now);

  if (params.licenseTier === 'FRANCHISEE_PARTNER') {
    const institute =
      params.partnerInstituteName?.trim() ||
      'Empower Educare Authorized Training Partner';
    const territory =
      params.licensedTerritory?.trim() || 'Authorized Partner Batch Territory';
    return {
      licenseTier: 'FRANCHISEE_PARTNER',
      holderName: params.studentName,
      holderId: params.studentCode,
      maskedMobile,
      partnerInstituteName: institute,
      licensedTerritory: territory,
      timestampIst,
      noticeText:
        'Authorized Franchisee Partner Co-Branded Copy — Traceable Institutional License',
      watermarkLinePrimary: `${institute} • ${params.studentCode} • ${territory}`,
      watermarkLineSecondary: `${timestampIst} • Authorized Partner License — Traceable`,
    };
  }

  return {
    licenseTier: 'STUDENT_INDIVIDUAL',
    holderName: params.studentName,
    holderId: params.studentCode,
    maskedMobile,
    partnerInstituteName: null,
    licensedTerritory: null,
    timestampIst,
    noticeText:
      'Read-Only Licensed Copy — Do Not Forward • Download, print, copy, and public sharing are disabled.',
    watermarkLinePrimary: `${params.studentName} • ${maskedMobile} • ${params.studentCode}`,
    watermarkLineSecondary: `${timestampIst} • Read-Only Licensed Copy — Do Not Forward`,
  };
}

export function buildProtectedReaderDocument(params: {
  readonly materialId: string;
  readonly materialCode: string;
  readonly courseTitle: string;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly resourceType: LmsStudyMaterialResourceType;
  readonly versionLabel: string;
  readonly licenseTier: LmsLicenseTier;
}): DrmProtectedDocument {
  const moduleContext = params.moduleTitle ?? 'Complete Course Reference';
  const tierSummary =
    params.licenseTier === 'FRANCHISEE_PARTNER'
      ? 'Co-branded Franchisee Partner delivery license with forensic traceability.'
      : 'Zero-Forward Individual Student license bound to up to 2 verified devices.';

  const pages: DrmProtectedPage[] = [
    {
      pageNumber: 1,
      heading: `${params.title} — Official Curriculum Overview`,
      sections: [
        `Program: ${params.courseTitle} | Scope: ${moduleContext} | Revision: ${params.versionLabel}`,
        `Document Code: ${params.materialCode} (${params.resourceType.replace(/_/g, ' ')}) issued by Empower Educare Academic Council, Varanasi.`,
        `IP Protection Policy: ${tierSummary} Raw source links and external file downloads are concealed server-side.`,
      ],
      keyTakeaway:
        'Master the structured syllabus workflow step-by-step using verified practical exercises and official worksheets.',
    },
    {
      pageNumber: 2,
      heading: 'Practical Concepts, Step-by-Step Procedure & Standards',
      sections: [
        '1. Review prerequisite definitions, statutory compliance rules, and real-world industry case templates before attempting lab tasks.',
        '2. Follow the structured demonstration sequence in the Empower Educare LMS Course Player alongside this protected reference copy.',
        '3. Verify every calculation, ledger entry, formula, or workflow checklist against the faculty rubric before submitting practical assignments.',
      ],
      keyTakeaway:
        'Consistent hands-on execution builds job-ready accuracy and prepares learners for institutional evaluation.',
    },
    {
      pageNumber: 3,
      heading: 'Revision Checklist, Assessment Readiness & Academic Integrity',
      sections: [
        '• Confirm all module exercises are completed and saved in your course progress tracker.',
        '• Prepare short revision notes for faculty Q&A and practical Viva / project submission.',
        '• This digital publication is licensed strictly for enrolled learners or authorized Empower Educare partners; unauthorized forwarding or reproduction is prohibited.',
      ],
      keyTakeaway:
        'Authorized offline study is available only inside the AES-GCM-256 Encrypted Offline Vault within this portal.',
    },
  ];

  return {
    materialId: params.materialId,
    materialCode: params.materialCode,
    courseTitle: params.courseTitle,
    moduleTitle: params.moduleTitle,
    title: params.title,
    resourceType: params.resourceType,
    versionLabel: params.versionLabel,
    totalPages: pages.length,
    pages,
  };
}

export function buildOpaqueDrmStreamRef(
  materialCode: string,
  versionLabel: string
): string {
  const safeCode = materialCode.replace(/[^A-Z0-9-]/gi, '');
  const safeVer = versionLabel.replace(/[^A-Za-z0-9._-]/g, '');
  return `drm://empower-educare/vault/${safeCode}/${safeVer || 'v1'}`;
}

export function buildDrmContentTokenResponse(params: {
  readonly studentId: string;
  readonly studentCode: string;
  readonly studentName: string;
  readonly mobile: string;
  readonly materialId: string;
  readonly materialCode: string;
  readonly courseTitle: string;
  readonly moduleTitle: string | null;
  readonly title: string;
  readonly resourceType: LmsStudyMaterialResourceType;
  readonly versionLabel: string;
  readonly licenseTier: LmsLicenseTier;
  readonly allowOfflineVault: boolean;
  readonly allowAuthorizedPrint: boolean;
  readonly maxDevices: number;
  readonly activeDeviceCount: number;
  readonly deviceFingerprint: string;
  readonly accessValidUntil: Date | null;
  readonly partnerInstituteName?: string | null;
  readonly licensedTerritory?: string | null;
  readonly now: Date;
  readonly signingSecret?: string;
}): DrmContentTokenResponse {
  const effectiveAllowPrint =
    params.licenseTier === 'FRANCHISEE_PARTNER' && params.allowAuthorizedPrint;
  const issuedUnix = Math.floor(params.now.getTime() / 1000);
  const expiresUnix = issuedUnix + DRM_TOKEN_TTL_SECONDS;

  const claims: DrmSignedTokenClaims = {
    sub: params.studentId,
    mat: params.materialId,
    code: params.materialCode,
    dev: hashDeviceFingerprint(params.deviceFingerprint),
    tier: params.licenseTier,
    print: effectiveAllowPrint,
    offline: params.allowOfflineVault,
    iat: issuedUnix,
    exp: expiresUnix,
  };

  const contentToken = signDrmContentToken(claims, params.signingSecret);
  const watermark = buildDrmWatermarkPayload({
    licenseTier: params.licenseTier,
    studentName: params.studentName,
    studentCode: params.studentCode,
    mobile: params.mobile,
    partnerInstituteName: params.partnerInstituteName,
    licensedTerritory: params.licensedTerritory,
    now: params.now,
  });

  const vaultWrapping = deriveVaultWrappingMetadata({
    studentId: params.studentId,
    materialId: params.materialId,
    deviceFingerprint: params.deviceFingerprint,
    accessValidUntil: params.accessValidUntil,
    now: params.now,
    signingSecret: params.signingSecret,
  });

  const protectedDocument = buildProtectedReaderDocument({
    materialId: params.materialId,
    materialCode: params.materialCode,
    courseTitle: params.courseTitle,
    moduleTitle: params.moduleTitle,
    title: params.title,
    resourceType: params.resourceType,
    versionLabel: params.versionLabel,
    licenseTier: params.licenseTier,
  });

  return {
    contentToken,
    streamRef: buildOpaqueDrmStreamRef(
      params.materialCode,
      params.versionLabel
    ),
    issuedAt: params.now.toISOString(),
    expiresAt: new Date(expiresUnix * 1000).toISOString(),
    licensePolicy: {
      licenseTier: params.licenseTier,
      allowOfflineVault: params.allowOfflineVault,
      allowAuthorizedPrint: effectiveAllowPrint,
      maxDevices: params.maxDevices,
      activeDeviceCount: params.activeDeviceCount,
    },
    watermark,
    vaultWrapping,
    protectedDocument,
  };
}
