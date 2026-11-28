import { devPreviewStore } from '../admin/services/devPreviewData';
import { devPreviewExamsStore } from '../admin/services/devPreviewExamsStore';
import type {
  CertificateDetailDto,
  CertificateEligibilityCandidateDto,
  LmsAssignmentSubmissionDto,
  LmsDrmContentTokenDto,
  LmsDrmDeviceRegistrationResultDto,
  LmsDrmDeviceSummaryDto,
  LmsDrmOfflineVaultSyncResultDto,
  LmsStudyMaterialDto,
  StartedStudentExamAttemptDto,
  Student360Dto,
  StudentAccountSummaryDto,
  StudentCoursePlayerDto,
  StudentDashboardSummaryDto,
  StudentExamListItemDto,
  StudentLessonProgressResultDto,
  SubmitStudentAssignmentPayload,
  SubmittedStudentExamResultDto,
  UpdateStudentLessonProgressPayload,
} from '../admin/types';

/**
 * EMPOWER EDUCARE — PHASE 6.0 STUDENT LEARNING PORTAL CLIENT SERVICE
 *
 * Connects to `/api/v1/student/*` with strict production authentication:
 * - In production (`import.meta.env.PROD === true || MODE === 'production'`),
 *   dev preview fallback is HARD-DISABLED. All requests require a genuine
 *   `Authorization: Bearer <token>` header and surface real server responses
 *   (including 401 authentication required and 403 DIGITAL_ACCESS_LOCKED).
 * - In non-production Development Preview Mode (AI Studio / local dev without
 *   a running backend or Firebase session), uses the stateful `devPreviewStore`
 *   so `/student` opens cleanly with realistic Empower Educare course content.
 */

export const STUDENT_DEV_PREVIEW_BANNER_TEXT =
  'Development Preview Mode — Sample Enrolled Learner Session (Production Auth Unchanged)';

export class StudentPortalApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'StudentPortalApiError';
    this.status = status;
    this.code = code;
  }
}

let inMemoryStudentBearerToken: string | null = null;
let studentDevPreviewTestOverride: boolean | null = null;

export function setStudentBearerToken(token: string | null): void {
  inMemoryStudentBearerToken = token?.trim() ? token.trim() : null;
}

export function getStudentBearerToken(): string | null {
  return inMemoryStudentBearerToken;
}

export function setStudentDevPreviewTestOverride(
  enabled: boolean | null
): void {
  studentDevPreviewTestOverride = enabled;
}

function isProductionRuntime(): boolean {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    if (
      import.meta.env.PROD === true ||
      import.meta.env.MODE === 'production'
    ) {
      return true;
    }
  }
  const nodeEnv =
    typeof globalThis !== 'undefined' &&
    'process' in globalThis &&
    (globalThis as { process?: { env?: Record<string, string | undefined> } })
      .process?.env?.NODE_ENV;
  if (nodeEnv === 'production') {
    return true;
  }
  return false;
}

export function isStudentDevPreviewEnabled(): boolean {
  // Hard invariant: NEVER allow dev preview bypass in production builds.
  if (isProductionRuntime()) {
    return false;
  }

  const mode =
    typeof import.meta !== 'undefined' && import.meta.env
      ? import.meta.env.MODE
      : 'production';

  if (mode === 'test') {
    return studentDevPreviewTestOverride === true;
  }

  if (typeof import.meta !== 'undefined' && import.meta.env) {
    if (import.meta.env.VITE_DISABLE_STUDENT_DEV_PREVIEW === 'true') {
      return false;
    }
    // If an explicit Bearer token is supplied in dev, honor live API calls.
    if (inMemoryStudentBearerToken) {
      return false;
    }
    if (import.meta.env.DEV === true) {
      return true;
    }
  }

  return false;
}

function getApiBase(): string {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as string | undefined)
      : undefined;
  return configured?.trim() ? configured.trim().replace(/\/$/, '') : '';
}

async function studentApiRequest<T>(
  path: string,
  options: {
    readonly method: 'GET' | 'POST' | 'PUT';
    readonly body?: unknown;
    readonly extraHeaders?: Readonly<Record<string, string>>;
  }
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.extraHeaders ?? {}),
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (inMemoryStudentBearerToken) {
    headers.Authorization = `Bearer ${inMemoryStudentBearerToken}`;
  }

  const res = await fetch(`${getApiBase()}${path}`, {
    method: options.method,
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { message: text };
    }
  }

  if (!res.ok) {
    const nestedError =
      parsed.error && typeof parsed.error === 'object'
        ? (parsed.error as Record<string, unknown>)
        : null;
    const code =
      typeof nestedError?.code === 'string'
        ? nestedError.code
        : typeof parsed.code === 'string'
          ? parsed.code
          : res.status === 401
            ? 'UNAUTHENTICATED'
            : res.status === 403
              ? 'DIGITAL_ACCESS_LOCKED'
              : 'REQUEST_FAILED';
    const message =
      typeof nestedError?.message === 'string'
        ? nestedError.message
        : typeof parsed.message === 'string'
          ? parsed.message
          : `Request failed with status ${res.status}.`;
    throw new StudentPortalApiError(res.status, code, message);
  }

  return parsed as T;
}

export const studentPortalService = {
  isDevPreview(): boolean {
    return isStudentDevPreviewEnabled();
  },

  async getDashboard(): Promise<{ readonly dashboard: StudentDashboardSummaryDto }> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewStore.getStudentDashboard();
    }
    return studentApiRequest('/api/v1/student/dashboard', { method: 'GET' });
  },

  async getCoursePlayer(
    courseId: string
  ): Promise<{ readonly player: StudentCoursePlayerDto }> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewStore.getStudentCoursePlayer(courseId);
    }
    return studentApiRequest(
      `/api/v1/student/courses/${encodeURIComponent(courseId)}/player`,
      { method: 'GET' }
    );
  },

  async listCourseMaterials(
    courseId: string
  ): Promise<{ readonly materials: readonly LmsStudyMaterialDto[] }> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewStore.listStudentCourseMaterials(courseId);
    }
    return studentApiRequest(
      `/api/v1/student/courses/${encodeURIComponent(courseId)}/materials`,
      { method: 'GET' }
    );
  },

  async updateLessonProgress(
    lessonId: string,
    payload: UpdateStudentLessonProgressPayload
  ): Promise<{ readonly progress: StudentLessonProgressResultDto }> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewStore.upsertStudentLessonProgress(lessonId, payload);
    }
    return studentApiRequest(
      `/api/v1/student/lessons/${encodeURIComponent(lessonId)}/progress`,
      {
        method: 'PUT',
        body: payload,
      }
    );
  },

  async submitAssignment(
    assignmentId: string,
    payload: SubmitStudentAssignmentPayload
  ): Promise<{ readonly submission: LmsAssignmentSubmissionDto }> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewStore.submitStudentAssignment(assignmentId, payload);
    }
    return studentApiRequest(
      `/api/v1/student/assignments/${encodeURIComponent(assignmentId)}/submit`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async registerDrmDevice(payload: {
    deviceFingerprint: string;
    deviceLabel: string;
    userAgentSummary?: string;
  }): Promise<LmsDrmDeviceRegistrationResultDto> {
    if (isStudentDevPreviewEnabled()) {
      try {
        return devPreviewStore.registerStudentDrmDevice(payload);
      } catch (err) {
        const typed = err as Error & { code?: string; status?: number };
        throw new StudentPortalApiError(
          typed.status ?? 403,
          typed.code ?? 'DEVICE_LIMIT_EXCEEDED',
          typed.message
        );
      }
    }
    return studentApiRequest('/api/v1/student/drm/register-device', {
      method: 'POST',
      body: payload,
    });
  },

  async listDrmDevices(): Promise<LmsDrmDeviceSummaryDto> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewStore.getStudentDrmDevices();
    }
    return studentApiRequest('/api/v1/student/drm/devices', { method: 'GET' });
  },

  async getDrmContentToken(
    materialId: string,
    params: {
      deviceFingerprint: string;
      deviceLabel?: string;
    }
  ): Promise<{ readonly drm: LmsDrmContentTokenDto }> {
    if (isStudentDevPreviewEnabled()) {
      try {
        return devPreviewStore.getDrmContentToken(materialId, params);
      } catch (err) {
        const typed = err as Error & { code?: string; status?: number };
        throw new StudentPortalApiError(
          typed.status ?? 403,
          typed.code ?? 'DRM_ACCESS_DENIED',
          typed.message
        );
      }
    }
    const query = new URLSearchParams();
    if (params.deviceLabel) query.set('deviceLabel', params.deviceLabel);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return studentApiRequest(
      `/api/v1/student/drm/content-token/${encodeURIComponent(materialId)}${qs}`,
      {
        method: 'GET',
        extraHeaders: {
          'x-drm-device-id': params.deviceFingerprint,
        },
      }
    );
  },

  async recordOfflineVaultSync(
    materialId: string,
    payload: {
      deviceFingerprint: string;
      deviceLabel?: string;
    }
  ): Promise<LmsDrmOfflineVaultSyncResultDto> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewStore.syncOfflineVault(materialId, payload);
    }
    return studentApiRequest(
      `/api/v1/student/drm/offline-vault-sync/${encodeURIComponent(materialId)}`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async listExams(): Promise<{
    readonly exams: readonly StudentExamListItemDto[];
    readonly total: number;
  }> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewExamsStore.listStudentExams();
    }
    return studentApiRequest('/api/v1/student/exams', { method: 'GET' });
  },

  async startExamAttempt(
    assessmentId: string,
    payload: { enrollmentId?: string } = {}
  ): Promise<{ readonly attempt: StartedStudentExamAttemptDto }> {
    if (isStudentDevPreviewEnabled()) {
      try {
        return devPreviewExamsStore.startStudentExamAttempt(assessmentId);
      } catch (err) {
        throw new StudentPortalApiError(
          409,
          'EXAM_START_FAILED',
          err instanceof Error ? err.message : 'Unable to start examination.'
        );
      }
    }
    return studentApiRequest(
      `/api/v1/student/exams/${encodeURIComponent(assessmentId)}/start`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async submitExamAttempt(
    assessmentId: string,
    payload: { attemptId: string; answers: Record<string, number> }
  ): Promise<{ readonly result: SubmittedStudentExamResultDto }> {
    if (isStudentDevPreviewEnabled()) {
      try {
        return devPreviewExamsStore.submitStudentExamAttempt(
          assessmentId,
          payload
        );
      } catch (err) {
        throw new StudentPortalApiError(
          409,
          'EXAM_SUBMIT_FAILED',
          err instanceof Error ? err.message : 'Unable to submit examination.'
        );
      }
    }
    return studentApiRequest(
      `/api/v1/student/exams/${encodeURIComponent(assessmentId)}/submit`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async listCertificates(): Promise<{
    readonly certificates: readonly CertificateDetailDto[];
    readonly total: number;
  }> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewExamsStore.listStudentCertificates();
    }
    return studentApiRequest('/api/v1/student/certificates', { method: 'GET' });
  },

  async listCertificateEligibility(): Promise<{
    readonly eligibility: readonly CertificateEligibilityCandidateDto[];
  }> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewExamsStore.listStudentCertificateEligibility();
    }
    return studentApiRequest('/api/v1/student/certificates/eligibility', {
      method: 'GET',
    });
  },

  async getFeeLedger(): Promise<Student360Dto> {
    if (isStudentDevPreviewEnabled()) {
      const { dashboard } = devPreviewStore.getStudentDashboard();
      return devPreviewStore.getStudent360(dashboard.student.studentId);
    }
    return studentApiRequest('/api/v1/student/fees', { method: 'GET' });
  },

  async getAccountSummary(): Promise<{
    readonly account: StudentAccountSummaryDto;
  }> {
    if (isStudentDevPreviewEnabled()) {
      return devPreviewStore.getStudentAccountSummary();
    }
    return studentApiRequest('/api/v1/student/account', { method: 'GET' });
  },

  async updateAccountProfile(payload: {
    readonly email?: string | null;
    readonly cityOrArea?: string | null;
    readonly qualification?: string | null;
    readonly address?: string | null;
  }): Promise<{ readonly account: StudentAccountSummaryDto }> {
    if (isStudentDevPreviewEnabled()) {
      try {
        return devPreviewStore.updateStudentAccountProfile(payload);
      } catch (err) {
        throw new StudentPortalApiError(
          400,
          'PROFILE_UPDATE_FAILED',
          err instanceof Error
            ? err.message
            : 'Unable to update student profile.'
        );
      }
    }
    return studentApiRequest('/api/v1/student/account/profile', {
      method: 'PUT',
      body: payload,
    });
  },

  async createSupportTicket(payload: {
    readonly category: 'ACADEMIC' | 'FEES' | 'LMS_ACCESS' | 'CERTIFICATE' | 'GENERAL';
    readonly subject: string;
    readonly message: string;
    readonly priority?: 'LOW' | 'MEDIUM' | 'HIGH';
  }): Promise<{ readonly ticketId: string }> {
    if (isStudentDevPreviewEnabled()) {
      try {
        const mappedCategory =
          payload.category === 'LMS_ACCESS'
            ? 'TECHNICAL'
            : payload.category === 'GENERAL'
              ? 'ACADEMIC'
              : payload.category;
        const { ticket } = devPreviewStore.submitStudentSupportTicket({
          ...payload,
          category: mappedCategory,
        });
        return { ticketId: ticket.id };
      } catch (err) {
        throw new StudentPortalApiError(
          400,
          'SUPPORT_TICKET_FAILED',
          err instanceof Error
            ? err.message
            : 'Unable to create support request.'
        );
      }
    }
    return studentApiRequest('/api/v1/student/support-tickets', {
      method: 'POST',
      body: payload,
    });
  },

  async changePassword(payload: {
    readonly currentPassword: string;
    readonly newPassword: string;
    readonly confirmPassword: string;
  }): Promise<{ readonly changedAt: string; readonly message: string }> {
    if (isStudentDevPreviewEnabled()) {
      try {
        return devPreviewStore.changeStudentAccountPassword(payload);
      } catch (err) {
        throw new StudentPortalApiError(
          400,
          'PASSWORD_POLICY_ERROR',
          err instanceof Error
            ? err.message
            : 'Unable to update password.'
        );
      }
    }
    return studentApiRequest('/api/v1/student/account/password', {
      method: 'PUT',
      body: payload,
    });
  },
};
