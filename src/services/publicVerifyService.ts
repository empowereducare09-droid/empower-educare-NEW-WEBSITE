import { isAdminDevPreviewEnabled } from '../admin/devPreview';
import { devPreviewExamsStore } from '../admin/services/devPreviewExamsStore';
import type { PublicCertificateVerificationResult } from '../admin/types';

function getApiBase(): string {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;
  return configured?.trim() ? configured.trim().replace(/\/$/, '') : '';
}

/**
 * Public read-only certificate verification client.
 * Calls GET /api/v1/public/verify/:certificateNumber (zero PII).
 * Falls back to devPreviewExamsStore strictly in non-production Development Preview Mode.
 */
export async function verifyPublicCertificateByNumber(
  certificateNumber: string
): Promise<PublicCertificateVerificationResult> {
  const clean = certificateNumber.trim().toUpperCase();
  if (!clean) {
    return { found: false, status: 'NOT_FOUND', certificate: null };
  }

  if (isAdminDevPreviewEnabled()) {
    return devPreviewExamsStore.verifyPublicCertificate(clean);
  }

  const res = await fetch(
    `${getApiBase()}/api/v1/public/verify/${encodeURIComponent(clean)}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    }
  );

  if (!res.ok) {
    let message = `Verification lookup failed (${res.status}).`;
    try {
      const body = (await res.json()) as {
        error?: { message?: string };
        message?: string;
      };
      message = body.error?.message ?? body.message ?? message;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }

  return (await res.json()) as PublicCertificateVerificationResult;
}
