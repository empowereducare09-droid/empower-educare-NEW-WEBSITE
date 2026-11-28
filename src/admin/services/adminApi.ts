import type {
  AdminUpsertEbookPayload,
  AuthorizedPartnerEbookDto,
} from '../../data/ebooksCatalog';
import type { FounderProfileData } from '../../data/founderProfile';
import { reloadDevPreviewCourseMediaOverridesForTest } from '../../services/courseService';
import { isAdminDevPreviewEnabled } from '../devPreview';
import {
  importDevPreviewBackupFromJson,
  serializeDevPreviewBackup,
  type DevPreviewBackupSummary,
} from './devPreviewPersistence';
import type {
  AcademicBatchDetailDto,
  AcademicBatchSummaryDto,
  AcademicNoticeDto,
  AcademicsOverviewKpisDto,
  AcademicsPaginatedResult,
  AdminCmsPageSummary,
  AdminCmsPageVersionSummary,
  AdminCourseCategorySummary,
  AdminCourseDetail,
  AdminCourseListItem,
  AdminCourseVersionDetail,
  AdminCourseVersionSummary,
  AdminLmsCourseCurriculumDto,
  AdminMediaAssetSummary,
  AdminOverviewResponse,
  AdminPriceHistoryEntry,
  AdminUserStatus,
  AdmissionDto,
  AssignBatchStudentPayload,
  AuditFilterMetaResponse,
  AuthMeResponse,
  BankDepositDto,
  BatchAttendanceSheetDto,
  BatchStudentRosterItemDto,
  BulkImportQuestionRowPayload,
  BulkImportQuestionsResultDto,
  CmsPageContent,
  ConvertLeadToAdmissionPayload,
  CourseCommercialDoc,
  CourseContentCompleteness,
  CourseEnrollmentDto,
  CourseMediaRole,
  CourseModuleDoc,
  CourseOverviewMetrics,
  CoursePricingType,
  CourseStructuredContent,
  CreateAcademicBatchPayload,
  CreateAcademicNoticePayload,
  CreateBankDepositPayload,
  CreateCrmLeadPayload,
  CreateFeePlanPayload,
  CreateLmsAssignmentPayload,
  CreateLmsLessonPayload,
  CreateLmsModulePayload,
  CreateLmsStudyMaterialPayload,
  CreateOfficeExpensePayload,
  CrmCounselorDto,
  CrmDashboardKpisDto,
  CrmDuplicateMatchDto,
  CrmFollowUpChannel,
  CrmFollowUpDto,
  CrmLeadDetailDto,
  CrmLeadDto,
  CrmLeadStatus,
  EnrollExistingStudentPayload,
  FeePaymentReceiptDto,
  FeePaymentSubmissionDto,
  FeeRefundDto,
  FinanceSummaryKpisDto,
  GradeLmsSubmissionPayload,
  IssueFeeRefundPayload,
  ListAcademicBatchesParams,
  ListAcademicNoticesParams,
  ListAdminCoursesParams,
  ListAdminLmsCoursesParams,
  ListAdminSessionsParams,
  ListAdminUsersParams,
  ListAdmissionsParams,
  ListAuditLogsParams,
  ListBankDepositsParams,
  ListCrmLeadsParams,
  ListFeePaymentSubmissionsParams,
  ListFeePlansParams,
  ListFeeReceiptsParams,
  ListFeeRefundsParams,
  ListLmsSubmissionsParams,
  ListOfficeExpensesParams,
  ListStudentsParams,
  PublicFeePaymentSubmitPayload,
  PublicFeePaymentSubmitResponse,
  PublicPlacementRequestPayload,
  PublicPlacementRequestResponse,
  VerifyFeePaymentSubmissionPayload,
  LmsAssignmentDto,
  LmsAssignmentSubmissionDto,
  LmsCourseOverviewItemDto,
  LmsDrmDeviceSummaryDto,
  LmsDrmResetResultDto,
  LmsLessonDto,
  LmsModuleDto,
  LmsPaginatedResult,
  LmsStudyMaterialDto,
  MarkBatchAttendancePayload,
  MediaAccessClassification,
  MediaStorageStatus,
  MfaConfirmResponse,
  MfaEnrollResponse,
  MfaVerifyResponse,
  OfficeExpenseDto,
  PaginatedResponse,
  RecordFeePaymentPayload,
  ReviewOfficeExpensePayload,
  SafeAdminPermissionSummary,
  SafeAdminRoleSummary,
  SafeAdminSessionSummary,
  SafeAdminUserDetail,
  SafeAdminUserSummary,
  SafeAuditLogSummary,
  Student360Dto,
  StudentFeePlanDto,
  StudentSummaryDto,
  UpdateAcademicBatchPayload,
  UpdateAcademicNoticePayload,
  UpdateAdmissionPayload,
  UpdateBankDepositPayload,
  UpdateCrmLeadPayload,
  UpdateFeePlanPayload,
  UpdateLmsAssignmentPayload,
  UpdateLmsLessonPayload,
  UpdateLmsModulePayload,
  UpdateLmsStudyMaterialPayload,
  UpdateOfficeExpensePayload,
  UpdateStudentProfilePayload,
  VoidAndReissueReceiptPayload,
  AdminExamResultDto,
  AssessmentDto,
  AssessmentType,
  BulkGenerateWorkshopCertificatesPayload,
  BulkGenerateWorkshopCertificatesResultDto,
  CertificateDetailDto,
  CertificateEligibilityCandidateDto,
  CertificateStatus,
  CreateAssessmentPayload,
  CreateExamQuestionPayload,
  ExamDifficulty,
  ExamQuestionDto,
  IssueCertificatePayload,
  RevokeCertificatePayload,
  UpdateAssessmentPayload,
  UpdateExamQuestionPayload,
  WorkshopCertificateDto,
} from '../types';
import { devPreviewStore } from './devPreviewData';
import { devPreviewExamsStore } from './devPreviewExamsStore';

/**
 * EMPOWER EDUCARE MASTER ADMIN — CENTRALIZED API CLIENT (PHASE A1.5)
 *
 * SECURITY PROPERTIES:
 * - Always sends HttpOnly session cookies via `credentials: 'include'`.
 * - Never persists session tokens, Firebase tokens, or CSRF tokens in
 *   `localStorage` or `sessionStorage`.
 * - Caches the session-bound CSRF token strictly in process memory and
 *   automatically attaches `X-CSRF-Token` on state-changing requests.
 * - Parses structured backend `{ error: { code, message, requestId } }` responses.
 */

export class AdminApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    requestId?: string | null;
  }) {
    super(options.message);
    this.name = 'AdminApiError';
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId ?? null;
  }
}

type UnauthorizedListener = () => void;

let inMemoryCsrfToken: string | null = null;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function clearInMemoryCsrfToken(): void {
  inMemoryCsrfToken = null;
}

export function subscribeUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  clearInMemoryCsrfToken();
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

function getApiBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_ADMIN_API_BASE_URL === 'string'
      ? import.meta.env.VITE_ADMIN_API_BASE_URL.trim()
      : '';
  return configured.replace(/\/+$/, '');
}

function buildUrl(
  path: string,
  params?: Record<string, string | number | undefined>
): string {
  const base = getApiBaseUrl();
  const query = new URLSearchParams();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') {
        query.set(key, String(value));
      }
    }
  }
  const qs = query.toString();
  return `${base}${path}${qs ? `?${qs}` : ''}`;
}

async function parseErrorResponse(res: Response): Promise<AdminApiError> {
  try {
    const payload = (await res.json()) as {
      error?: { code?: string; message?: string; requestId?: string };
    };
    if (payload && payload.error && typeof payload.error.message === 'string') {
      return new AdminApiError({
        status: res.status,
        code: payload.error.code ?? `HTTP_${res.status}`,
        message: payload.error.message,
        requestId: payload.error.requestId ?? null,
      });
    }
  } catch {
    // Fall through to generic status message when response body is non-JSON.
  }

  return new AdminApiError({
    status: res.status,
    code: `HTTP_${res.status}`,
    message:
      res.status === 401
        ? 'Your administrative session has expired. Please sign in again.'
        : res.status === 403
          ? 'You do not have permission to perform this action.'
          : res.status === 429
            ? 'Too many requests. Please wait briefly and try again.'
            : 'Unable to complete the administrative request.',
  });
}

async function parseJsonSafely<T>(res: Response): Promise<T> {
  const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
  const rawBody = await res.text();
  if (!rawBody.trim()) {
    throw new AdminApiError({
      status: res.status || 500,
      code: 'EMPTY_RESPONSE',
      message: 'Administrative API returned an empty response.',
    });
  }

  const looksLikeHtml = /^\s*</.test(rawBody);
  if (
    looksLikeHtml ||
    (contentType && !contentType.includes('json') && !rawBody.trim().startsWith('{') && !rawBody.trim().startsWith('['))
  ) {
    throw new AdminApiError({
      status: res.status || 503,
      code: 'NON_JSON_RESPONSE',
      message:
        'Administrative API is currently unreachable (received HTML instead of JSON). Please verify the backend API or use Development Preview Mode.',
    });
  }

  try {
    return JSON.parse(rawBody) as T;
  } catch {
    throw new AdminApiError({
      status: res.status || 500,
      code: 'INVALID_JSON_RESPONSE',
      message: 'Administrative API returned an invalid JSON payload.',
    });
  }
}

async function fetchCsrfToken(): Promise<string> {
  const res = await fetch(buildUrl('/api/v1/auth/csrf'), {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    if (res.status === 401) {
      notifyUnauthorized();
    }
    throw await parseErrorResponse(res);
  }

  const data = await parseJsonSafely<{ csrfToken?: string }>(res);
  if (!data.csrfToken) {
    throw new AdminApiError({
      status: 500,
      code: 'CSRF_UNAVAILABLE',
      message: 'Security token could not be initialized.',
    });
  }
  inMemoryCsrfToken = data.csrfToken;
  return data.csrfToken;
}

function runDevPreview<T>(fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    if (err instanceof AdminApiError) {
      throw err;
    }
    const maybe = err as Error & { status?: number; code?: string };
    throw new AdminApiError({
      status: typeof maybe?.status === 'number' ? maybe.status : 400,
      code: typeof maybe?.code === 'string' ? maybe.code : 'DEV_PREVIEW_ERROR',
      message: maybe?.message ?? 'Unable to complete preview request.',
    });
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  params?: Record<string, string | number | undefined>;
  headers?: Record<string, string>;
  requiresCsrf?: boolean;
  suppressUnauthorizedEvent?: boolean;
}

async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const method = options.method ?? 'GET';
  const requiresCsrf =
    options.requiresCsrf ??
    (method === 'POST' || method === 'PUT' || method === 'PATCH');

  const execute = async (csrfToken: string | null): Promise<Response> => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(options.headers ?? {}),
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }

    return fetch(buildUrl(path, options.params), {
      method,
      credentials: 'include',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  };

  let csrf = requiresCsrf ? inMemoryCsrfToken ?? (await fetchCsrfToken()) : null;
  let res = await execute(csrf);

  // If session rotated or CSRF token went stale, fetch a fresh CSRF token once and retry.
  if (requiresCsrf && res.status === 403) {
    const cloned = res.clone();
    const err = await parseErrorResponse(cloned);
    if (err.code === 'CSRF_INVALID') {
      clearInMemoryCsrfToken();
      csrf = await fetchCsrfToken();
      res = await execute(csrf);
    }
  }

  if (!res.ok) {
    const err = await parseErrorResponse(res);
    if (res.status === 401 && !options.suppressUnauthorizedEvent) {
      notifyUnauthorized();
    }
    throw err;
  }

  return parseJsonSafely<T>(res);
}

// -----------------------------------------------------------------------------
// AUTHENTICATION & MFA ENDPOINTS
// -----------------------------------------------------------------------------

export const adminApi = {
  // Auth
  async getMe(): Promise<AuthMeResponse> {
    return apiRequest<AuthMeResponse>('/api/v1/auth/me', {
      method: 'GET',
      requiresCsrf: false,
      suppressUnauthorizedEvent: true,
    });
  },

  async loginWithFirebaseIdToken(idToken: string): Promise<AuthMeResponse> {
    clearInMemoryCsrfToken();
    return apiRequest<AuthMeResponse>('/api/v1/auth/firebase', {
      method: 'POST',
      body: { idToken },
      requiresCsrf: false,
      suppressUnauthorizedEvent: true,
    });
  },

  async startMfaEnrollment(): Promise<MfaEnrollResponse> {
    return apiRequest<MfaEnrollResponse>('/api/v1/auth/mfa/enroll', {
      method: 'POST',
      requiresCsrf: true,
    });
  },

  async confirmMfaEnrollment(code: string): Promise<MfaConfirmResponse> {
    const res = await apiRequest<MfaConfirmResponse>('/api/v1/auth/mfa/confirm', {
      method: 'POST',
      body: { code },
      requiresCsrf: true,
      suppressUnauthorizedEvent: true,
    });
    // Session rotates on MFA confirmation -> invalidate cached CSRF token.
    clearInMemoryCsrfToken();
    return res;
  },

  async verifyMfa(payload: {
    code?: string;
    recoveryCode?: string;
  }): Promise<MfaVerifyResponse> {
    const res = await apiRequest<MfaVerifyResponse>('/api/v1/auth/mfa/verify', {
      method: 'POST',
      body: payload,
      requiresCsrf: true,
      suppressUnauthorizedEvent: true,
    });
    // Session rotates on MFA verification -> invalidate cached CSRF token.
    clearInMemoryCsrfToken();
    return res;
  },

  async logout(): Promise<{ readonly loggedOut: boolean }> {
    try {
      return await apiRequest<{ readonly loggedOut: boolean }>(
        '/api/v1/auth/logout',
        {
          method: 'POST',
          requiresCsrf: true,
          suppressUnauthorizedEvent: true,
        }
      );
    } finally {
      clearInMemoryCsrfToken();
    }
  },

  // Dashboard overview
  async getOverview(): Promise<AdminOverviewResponse> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getOverview();
    }
    return apiRequest<AdminOverviewResponse>('/api/v1/admin/overview', {
      method: 'GET',
    });
  },

  // Admin Users
  async listUsers(
    params: ListAdminUsersParams = {}
  ): Promise<PaginatedResponse<SafeAdminUserSummary>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listUsers(params);
    }
    return apiRequest<PaginatedResponse<SafeAdminUserSummary>>(
      '/api/v1/admin/users',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 20,
          search: params.search,
          role: params.role,
          status: params.status || undefined,
          sortBy: params.sortBy,
          sortDir: params.sortDir,
        },
      }
    );
  },

  async getUserDetail(
    userId: string
  ): Promise<{ readonly user: SafeAdminUserDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getUserDetail(userId);
    }
    return apiRequest<{ readonly user: SafeAdminUserDetail }>(
      `/api/v1/admin/users/${encodeURIComponent(userId)}`,
      { method: 'GET' }
    );
  },

  async createUser(payload: {
    firebaseUid?: string;
    email: string;
    displayName?: string | null;
    status?: 'pending' | 'active';
    roles: string[];
  }): Promise<{ readonly user: SafeAdminUserSummary }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createUser(payload);
    }
    return apiRequest<{ readonly user: SafeAdminUserSummary }>(
      '/api/v1/admin/users',
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async updateUser(
    userId: string,
    payload: { displayName?: string | null; status?: AdminUserStatus }
  ): Promise<{
    readonly user: SafeAdminUserSummary;
    readonly revokedSessionCount: number;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateUser(userId, payload);
    }
    return apiRequest<{
      readonly user: SafeAdminUserSummary;
      readonly revokedSessionCount: number;
    }>(`/api/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  async updateUserRoles(
    userId: string,
    roles: string[]
  ): Promise<{
    readonly user: SafeAdminUserSummary;
    readonly revokedSessionCount: number;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateUserRoles(userId, roles);
    }
    return apiRequest<{
      readonly user: SafeAdminUserSummary;
      readonly revokedSessionCount: number;
    }>(`/api/v1/admin/users/${encodeURIComponent(userId)}/roles`, {
      method: 'PUT',
      body: { roles },
    });
  },

  async revokeAllUserSessions(
    userId: string
  ): Promise<{ readonly userId: string; readonly revokedCount: number }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.revokeAllUserSessions(userId);
    }
    return apiRequest<{
      readonly userId: string;
      readonly revokedCount: number;
    }>(`/api/v1/admin/users/${encodeURIComponent(userId)}/sessions/revoke-all`, {
      method: 'POST',
    });
  },

  // Roles & Permissions
  async listRoles(): Promise<{
    readonly roles: readonly SafeAdminRoleSummary[];
    readonly customRolesSupported: boolean;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listRoles();
    }
    return apiRequest<{
      readonly roles: readonly SafeAdminRoleSummary[];
      readonly customRolesSupported: boolean;
    }>('/api/v1/admin/roles', { method: 'GET' });
  },

  async listPermissions(): Promise<{
    readonly permissions: readonly SafeAdminPermissionSummary[];
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listPermissions();
    }
    return apiRequest<{
      readonly permissions: readonly SafeAdminPermissionSummary[];
    }>('/api/v1/admin/permissions', { method: 'GET' });
  },

  async updateRolePermissions(
    roleId: string,
    permissions: string[]
  ): Promise<{ readonly role: SafeAdminRoleSummary }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateRolePermissions(roleId, permissions);
    }
    return apiRequest<{ readonly role: SafeAdminRoleSummary }>(
      `/api/v1/admin/roles/${encodeURIComponent(roleId)}/permissions`,
      {
        method: 'PUT',
        body: { permissions },
      }
    );
  },

  // Active Sessions
  async listSessions(
    params: ListAdminSessionsParams = {}
  ): Promise<PaginatedResponse<SafeAdminSessionSummary>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listSessions(params);
    }
    return apiRequest<PaginatedResponse<SafeAdminSessionSummary>>(
      '/api/v1/admin/sessions',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          userId: params.userId,
          status: params.status ?? 'active',
        },
      }
    );
  },

  async revokeSession(
    sessionId: string
  ): Promise<{ readonly session: SafeAdminSessionSummary }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.revokeSession(sessionId);
    }
    return apiRequest<{ readonly session: SafeAdminSessionSummary }>(
      `/api/v1/admin/sessions/${encodeURIComponent(sessionId)}/revoke`,
      { method: 'POST' }
    );
  },

  // Audit Logs (STRICTLY READ-ONLY)
  async getAuditFilterMeta(): Promise<AuditFilterMetaResponse> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getAuditFilterMeta();
    }
    return apiRequest<AuditFilterMetaResponse>(
      '/api/v1/admin/audit-logs/meta/filters',
      { method: 'GET' }
    );
  },

  async listAuditLogs(
    params: ListAuditLogsParams = {}
  ): Promise<PaginatedResponse<SafeAuditLogSummary> & { readonly immutable: boolean }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listAuditLogs(params);
    }
    return apiRequest<
      PaginatedResponse<SafeAuditLogSummary> & { readonly immutable: boolean }
    >('/api/v1/admin/audit-logs', {
      method: 'GET',
      params: {
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 25,
        action: params.action,
        resourceType: params.resourceType,
        outcome: params.outcome || undefined,
        actorUserId: params.actorUserId,
        dateFrom: params.dateFrom,
        dateTo: params.dateTo,
        search: params.search,
      },
    });
  },

  async getAuditLogDetail(
    auditId: string
  ): Promise<{ readonly event: SafeAuditLogSummary; readonly immutable: boolean }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getAuditLogDetail(auditId);
    }
    return apiRequest<{
      readonly event: SafeAuditLogSummary;
      readonly immutable: boolean;
    }>(`/api/v1/admin/audit-logs/${encodeURIComponent(auditId)}`, {
      method: 'GET',
    });
  },

  // ---------------------------------------------------------------------------
  // PHASE 2 — CENTRAL COURSE MANAGEMENT
  // ---------------------------------------------------------------------------

  async getCourseOverview(): Promise<{
    readonly metrics: CourseOverviewMetrics;
    readonly storageStatus: MediaStorageStatus;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getCourseOverview();
    }
    return apiRequest('/api/v1/admin/courses/overview', { method: 'GET' });
  },

  async listCourses(
    params: ListAdminCoursesParams = {}
  ): Promise<PaginatedResponse<AdminCourseListItem>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listCourses(params);
    }
    return apiRequest<PaginatedResponse<AdminCourseListItem>>(
      '/api/v1/admin/courses',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          search: params.search,
          status: params.status || undefined,
          categoryId: params.categoryId || undefined,
          featured: params.featured || undefined,
          aiPowered: params.aiPowered || undefined,
          completeness: params.completeness || undefined,
          pricingType: params.pricingType || undefined,
          sortBy: params.sortBy,
          sortDir: params.sortDir,
        },
      }
    );
  },

  async getCourseDetail(
    courseId: string
  ): Promise<{ readonly course: AdminCourseDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return { course: devPreviewStore.getCourseDetail(courseId) };
    }
    return apiRequest(`/api/v1/admin/courses/${encodeURIComponent(courseId)}`, {
      method: 'GET',
    });
  },

  async createCourse(payload: {
    courseCode: string;
    name: string;
    fullForm?: string | null;
    slug: string;
    courseType?: string | null;
    categoryId?: string | null;
    level?: string | null;
    aiPowered?: boolean | null;
    featured?: boolean;
    displayOrder?: number;
    tagline?: string | null;
    shortDescription?: string | null;
    fullDescription?: string | null;
    hasFreePreview?: boolean;
    hasEbooksPdfs?: boolean;
    hasRecordedVideos?: boolean;
    freePreviewTitle?: string | null;
    freePreviewContent?: string | null;
    bannerImageUrl?: string | null;
    overviewYoutubeUrl?: string | null;
    promoVideoUrl?: string | null;
    youtubePreviewUrl?: string | null;
    studentGuideYoutubeUrl?: string | null;
    studentGuideVideoUrl?: string | null;
  }): Promise<{ readonly course: AdminCourseDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => ({ course: devPreviewStore.createCourse(payload) }));
    }
    return apiRequest('/api/v1/admin/courses', {
      method: 'POST',
      body: payload,
    });
  },

  async updateCourse(
    courseId: string,
    payload: Record<string, unknown>
  ): Promise<{ readonly course: AdminCourseDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => ({ course: devPreviewStore.updateCourse(courseId, payload) }));
    }
    return apiRequest(`/api/v1/admin/courses/${encodeURIComponent(courseId)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  async duplicateCourse(
    courseId: string,
    payload: { courseCode: string; slug: string; name: string }
  ): Promise<{ readonly course: AdminCourseDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => ({
        course: devPreviewStore.duplicateCourse(courseId, payload),
      }));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/duplicate`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async publishCourse(
    courseId: string,
    changeSummary: string
  ): Promise<{ readonly course: AdminCourseDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => ({
        course: devPreviewStore.publishCourse(courseId, changeSummary),
      }));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/publish`,
      {
        method: 'POST',
        body: { changeSummary },
      }
    );
  },

  async unpublishCourse(
    courseId: string,
    reason: string
  ): Promise<{ readonly course: AdminCourseDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => ({
        course: devPreviewStore.unpublishCourse(courseId, reason),
      }));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/unpublish`,
      {
        method: 'POST',
        body: { reason },
      }
    );
  },

  async archiveCourse(
    courseId: string,
    payload: { nextStatus: 'archived' | 'discontinued'; reason: string }
  ): Promise<{ readonly course: AdminCourseDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => ({
        course: devPreviewStore.archiveCourse(courseId, payload),
      }));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/archive`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  // Pricing
  async getCoursePricing(courseId: string): Promise<{
    readonly courseId: string;
    readonly courseCode: string;
    readonly name: string;
    readonly lockVersion: number;
    readonly draftPricing: CourseCommercialDoc;
    readonly publishedPricing: CourseCommercialDoc | null;
    readonly feeVerificationStatus: CourseContentCompleteness;
    readonly priceHistory: readonly AdminPriceHistoryEntry[];
    readonly priceHistoryImmutable: boolean;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.getCoursePricing(courseId));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/pricing`,
      { method: 'GET' }
    );
  },

  async updateCoursePricing(
    courseId: string,
    payload: {
      expectedLockVersion?: number;
      pricingType: CoursePricingType;
      onlineCourseFeeInr: number | null;
      listFeeInr: number | null;
      promotionalFeeInr: number | null;
      discountLabel: string | null;
      discountValidFrom: string | null;
      discountValidUntil: string | null;
      effectiveFrom: string | null;
      installmentNote: string | null;
      paymentTerms: string | null;
      optionalClassroom: {
        available: boolean | null;
        campusLocation: string | null;
        durationMonths: number | null;
        installmentAmountInr: number | null;
        installmentCount: number | null;
        totalClassroomFeeInr: number | null;
        combinedTotalInr: number | null;
        paymentTermsNote: string | null;
      } | null;
      feeVerificationStatus?: CourseContentCompleteness;
      reason: string;
    }
  ): Promise<{
    readonly course: AdminCourseDetail;
    readonly priceHistoryEntry: AdminPriceHistoryEntry;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.updateCoursePricing(courseId, payload));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/pricing`,
      {
        method: 'PUT',
        body: payload,
      }
    );
  },

  // Syllabus
  async getCourseSyllabus(courseId: string): Promise<{
    readonly courseId: string;
    readonly courseCode: string;
    readonly name: string;
    readonly lockVersion: number;
    readonly academic: CourseStructuredContent['academic'];
    readonly syllabusSourceStatus: CourseContentCompleteness;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.getCourseSyllabus(courseId));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/syllabus`,
      { method: 'GET' }
    );
  },

  async updateCourseSyllabus(
    courseId: string,
    payload: {
      expectedLockVersion?: number;
      changeSummary: string;
      durationMonths?: number | null;
      durationLabel?: string | null;
      modules: readonly CourseModuleDoc[];
      practicalTraining?: readonly string[];
      projects?: readonly string[];
      aiIntegrationSummary?: readonly string[];
      finalCapstone?: string | null;
      learningOutcomes?: readonly string[];
      syllabusSourceStatus?: CourseContentCompleteness;
    }
  ): Promise<{ readonly course: AdminCourseDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.updateCourseSyllabus(courseId, payload));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/syllabus`,
      {
        method: 'PUT',
        body: payload,
      }
    );
  },

  async getCourseSyllabusPreview(courseId: string): Promise<{
    readonly previewOnly: true;
    readonly isPublishedLive: boolean;
    readonly draftVersionNumber: number;
    readonly publishedVersionNumber: number | null;
    readonly draftSnapshot: CourseStructuredContent;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.getCourseSyllabusPreview(courseId));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/syllabus/preview`,
      { method: 'GET' }
    );
  },

  // Versions
  async listCourseVersions(
    courseId: string
  ): Promise<{ readonly versions: readonly AdminCourseVersionSummary[] }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.listCourseVersions(courseId));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/versions`,
      { method: 'GET' }
    );
  },

  async getCourseVersionDetail(
    courseId: string,
    versionId: string
  ): Promise<{ readonly version: AdminCourseVersionDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.getCourseVersionDetail(courseId, versionId));
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/versions/${encodeURIComponent(versionId)}`,
      { method: 'GET' }
    );
  },

  async restoreCourseVersion(
    courseId: string,
    versionId: string,
    changeSummary: string
  ): Promise<{ readonly course: AdminCourseDetail }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() =>
        devPreviewStore.restoreCourseVersion(courseId, versionId, changeSummary)
      );
    }
    return apiRequest(
      `/api/v1/admin/courses/${encodeURIComponent(courseId)}/versions/${encodeURIComponent(versionId)}/restore`,
      {
        method: 'POST',
        body: { changeSummary },
      }
    );
  },

  // Categories
  async listCourseCategories(): Promise<{
    readonly categories: readonly AdminCourseCategorySummary[];
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listCourseCategories();
    }
    return apiRequest('/api/v1/admin/course-categories', { method: 'GET' });
  },

  async createCourseCategory(payload: {
    slug: string;
    label: string;
    description?: string | null;
    displayOrder?: number;
    isApproved?: boolean;
  }): Promise<{ readonly category: AdminCourseCategorySummary }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.createCourseCategory(payload));
    }
    return apiRequest('/api/v1/admin/course-categories', {
      method: 'POST',
      body: payload,
    });
  },

  async updateCourseCategory(
    categoryId: string,
    payload: {
      slug?: string;
      label?: string;
      description?: string | null;
      displayOrder?: number;
      isApproved?: boolean;
    }
  ): Promise<{ readonly category: AdminCourseCategorySummary }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.updateCourseCategory(categoryId, payload));
    }
    return apiRequest(
      `/api/v1/admin/course-categories/${encodeURIComponent(categoryId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  // Media Library
  async listMediaAssets(params?: {
    courseId?: string;
    accessClassification?: MediaAccessClassification | '';
  }): Promise<{
    readonly items: readonly AdminMediaAssetSummary[];
    readonly storageStatus: MediaStorageStatus;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listMediaAssets(params);
    }
    return apiRequest('/api/v1/admin/media', {
      method: 'GET',
      params: {
        courseId: params?.courseId || undefined,
        accessClassification: params?.accessClassification || undefined,
      },
    });
  },

  async createMediaAssetMetadata(payload: {
    courseId: string | null;
    moduleNumber: number | null;
    assetRole: CourseMediaRole;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    storageObjectKey: string;
    publicUrl: string | null;
    accessClassification: MediaAccessClassification;
    altText: string | null;
  }): Promise<{
    readonly asset: AdminMediaAssetSummary;
    readonly storageStatus: MediaStorageStatus;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.createMediaAssetMetadata(payload));
    }
    return apiRequest('/api/v1/admin/media/metadata', {
      method: 'POST',
      body: payload,
    });
  },

  // Website CMS
  async listCmsPages(): Promise<{
    readonly pages: readonly AdminCmsPageSummary[];
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listCmsPages();
    }
    return apiRequest('/api/v1/admin/cms/pages', { method: 'GET' });
  },

  async getCmsPage(
    pageId: string
  ): Promise<{ readonly page: AdminCmsPageSummary }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.getCmsPage(pageId));
    }
    return apiRequest(`/api/v1/admin/cms/pages/${encodeURIComponent(pageId)}`, {
      method: 'GET',
    });
  },

  async updateCmsPage(
    pageId: string,
    payload: {
      expectedLockVersion?: number;
      title: string;
      changeSummary: string;
      content: CmsPageContent;
    }
  ): Promise<{ readonly page: AdminCmsPageSummary }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.updateCmsPage(pageId, payload));
    }
    return apiRequest(`/api/v1/admin/cms/pages/${encodeURIComponent(pageId)}`, {
      method: 'PUT',
      body: payload,
    });
  },

  async publishCmsPage(
    pageId: string,
    changeSummary: string
  ): Promise<{ readonly page: AdminCmsPageSummary }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.publishCmsPage(pageId, changeSummary));
    }
    return apiRequest(
      `/api/v1/admin/cms/pages/${encodeURIComponent(pageId)}/publish`,
      {
        method: 'POST',
        body: { changeSummary },
      }
    );
  },

  async unpublishCmsPage(
    pageId: string,
    reason: string
  ): Promise<{ readonly page: AdminCmsPageSummary }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.unpublishCmsPage(pageId, reason));
    }
    return apiRequest(
      `/api/v1/admin/cms/pages/${encodeURIComponent(pageId)}/unpublish`,
      {
        method: 'POST',
        body: { reason },
      }
    );
  },

  async listCmsPageVersions(
    pageId: string
  ): Promise<{ readonly versions: readonly AdminCmsPageVersionSummary[] }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() => devPreviewStore.listCmsPageVersions(pageId));
    }
    return apiRequest(
      `/api/v1/admin/cms/pages/${encodeURIComponent(pageId)}/versions`,
      { method: 'GET' }
    );
  },

  async scheduleCmsPage(
    pageId: string,
    scheduledPublishAt: string,
    changeSummary: string
  ): Promise<{ readonly page: AdminCmsPageSummary }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() =>
        devPreviewStore.scheduleCmsPage(
          pageId,
          scheduledPublishAt,
          changeSummary
        )
      );
    }
    return apiRequest(
      `/api/v1/admin/cms/pages/${encodeURIComponent(pageId)}/schedule`,
      {
        method: 'POST',
        body: { scheduledPublishAt, changeSummary },
      }
    );
  },

  async restoreCmsPageVersion(
    pageId: string,
    versionNumber: number
  ): Promise<{ readonly page: AdminCmsPageSummary }> {
    if (isAdminDevPreviewEnabled()) {
      return runDevPreview(() =>
        devPreviewStore.restoreCmsPageVersion(pageId, versionNumber)
      );
    }
    return apiRequest(
      `/api/v1/admin/cms/pages/${encodeURIComponent(pageId)}/versions/${versionNumber}/restore`,
      { method: 'POST' }
    );
  },

  // ---------------------------------------------------------------------------
  // PHASE 3.0 — CRM LEADS, COUNSELOR WORKSPACE & ADMISSIONS ENGINE
  // ---------------------------------------------------------------------------

  async getCrmKpis(): Promise<{ readonly kpis: CrmDashboardKpisDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getCrmKpis();
    }
    return apiRequest('/api/v1/admin/crm/kpis', { method: 'GET' });
  },

  async listCrmCounselors(): Promise<{
    readonly counselors: readonly CrmCounselorDto[];
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listCounselors();
    }
    return apiRequest('/api/v1/admin/crm/counselors', { method: 'GET' });
  },

  async listCrmLeads(
    params: ListCrmLeadsParams = {}
  ): Promise<PaginatedResponse<CrmLeadDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listCrmLeads(params);
    }
    return apiRequest<PaginatedResponse<CrmLeadDto>>('/api/v1/admin/crm/leads', {
      method: 'GET',
      params: {
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 25,
        search: params.search?.trim() || undefined,
        status: params.status || undefined,
        priority: params.priority || undefined,
        temperature: params.temperature || undefined,
        source: params.source || undefined,
        assignedCounselorId: params.assignedCounselorId || undefined,
        tab: params.tab && params.tab !== 'all' ? params.tab : undefined,
      },
    });
  },

  async checkCrmDuplicateLeads(params: {
    mobile?: string;
    email?: string;
    fullName?: string;
    excludeLeadId?: string;
  }): Promise<{ readonly matches: readonly CrmDuplicateMatchDto[] }> {
    if (isAdminDevPreviewEnabled()) {
      return { matches: devPreviewStore.findPotentialDuplicateLeads(params) };
    }
    return apiRequest<{ readonly matches: readonly CrmDuplicateMatchDto[] }>(
      '/api/v1/admin/crm/leads/duplicates',
      {
        method: 'GET',
        params: {
          mobile: params.mobile?.trim() || undefined,
          email: params.email?.trim() || undefined,
          fullName: params.fullName?.trim() || undefined,
          excludeLeadId: params.excludeLeadId || undefined,
        },
      }
    );
  },

  async getCrmLeadDetail(
    leadId: string
  ): Promise<{ readonly lead: CrmLeadDetailDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getCrmLeadDetail(leadId);
    }
    return apiRequest(`/api/v1/admin/crm/leads/${encodeURIComponent(leadId)}`, {
      method: 'GET',
    });
  },

  async createCrmLead(
    payload: CreateCrmLeadPayload
  ): Promise<{ readonly lead: CrmLeadDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createCrmLead(payload);
    }
    return apiRequest('/api/v1/admin/crm/leads', {
      method: 'POST',
      body: payload,
    });
  },

  async updateCrmLead(
    leadId: string,
    payload: UpdateCrmLeadPayload
  ): Promise<{ readonly lead: CrmLeadDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateCrmLead(leadId, payload);
    }
    return apiRequest(`/api/v1/admin/crm/leads/${encodeURIComponent(leadId)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  async assignCrmLead(
    leadId: string,
    counselorUserId: string | null
  ): Promise<{ readonly lead: CrmLeadDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.assignCrmLead(leadId, counselorUserId);
    }
    return apiRequest(
      `/api/v1/admin/crm/leads/${encodeURIComponent(leadId)}/assign`,
      {
        method: 'POST',
        body: { counselorUserId },
      }
    );
  },

  async transitionCrmLeadStatus(
    leadId: string,
    payload: {
      nextStatus: CrmLeadStatus;
      reason?: string | null;
      nextFollowUpAt?: string | null;
    }
  ): Promise<{ readonly lead: CrmLeadDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.transitionCrmLeadStatus(leadId, payload);
    }
    return apiRequest(
      `/api/v1/admin/crm/leads/${encodeURIComponent(leadId)}/status`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async logCrmFollowUp(
    leadId: string,
    payload: {
      channel: CrmFollowUpChannel;
      summary: string;
      outcome?: string | null;
      nextFollowUpAt?: string | null;
      nextAction?: string | null;
    }
  ): Promise<{ readonly lead: CrmLeadDto; readonly followUp: CrmFollowUpDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.logCrmFollowUp(leadId, payload);
    }
    return apiRequest(
      `/api/v1/admin/crm/leads/${encodeURIComponent(leadId)}/followups`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async convertCrmLeadToAdmission(
    leadId: string,
    payload: ConvertLeadToAdmissionPayload
  ): Promise<{ readonly admission: AdmissionDto; readonly lead: CrmLeadDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.convertCrmLeadToAdmission(leadId, payload);
    }
    return apiRequest(
      `/api/v1/admin/crm/leads/${encodeURIComponent(leadId)}/convert`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  // Admissions Register
  async listAdmissions(
    params: ListAdmissionsParams = {}
  ): Promise<PaginatedResponse<AdmissionDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listAdmissions(params);
    }
    return apiRequest<PaginatedResponse<AdmissionDto>>(
      '/api/v1/admin/admissions',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          search: params.search?.trim() || undefined,
          status: params.status || undefined,
          digitalAccessStatus: params.digitalAccessStatus || undefined,
          learningMode: params.learningMode || undefined,
        },
      }
    );
  },

  async getAdmissionDetail(
    admissionId: string
  ): Promise<{ readonly admission: AdmissionDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getAdmissionDetail(admissionId);
    }
    return apiRequest(
      `/api/v1/admin/admissions/${encodeURIComponent(admissionId)}`,
      { method: 'GET' }
    );
  },

  async updateAdmission(
    admissionId: string,
    payload: UpdateAdmissionPayload
  ): Promise<{ readonly admission: AdmissionDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateAdmission(admissionId, payload);
    }
    return apiRequest(
      `/api/v1/admin/admissions/${encodeURIComponent(admissionId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async enrollExistingStudent(
    payload: EnrollExistingStudentPayload
  ): Promise<{ readonly admission: AdmissionDto; readonly enrollment: CourseEnrollmentDto | null }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewStore.enrollExistingStudent(payload);
      } catch (err) {
        if (err && typeof err === 'object' && 'code' in err && 'status' in err) {
          throw new AdminApiError({
            status: Number((err as { status: number }).status),
            code: String((err as { code: string }).code),
            message: err instanceof Error ? err.message : 'Unable to enroll student.',
          });
        }
        throw err;
      }
    }
    return apiRequest('/api/v1/admin/admissions/enroll-existing', {
      method: 'POST',
      body: payload,
    });
  },

  // ---------------------------------------------------------------------------
  // PHASE 4.0 — STUDENT MANAGEMENT, FEES, RECEIPTS, REFUNDS & OFFICE FINANCE
  // ---------------------------------------------------------------------------

  async listStudents(
    params: ListStudentsParams = {}
  ): Promise<PaginatedResponse<StudentSummaryDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listStudents(params);
    }
    return apiRequest<PaginatedResponse<StudentSummaryDto>>(
      '/api/v1/admin/students',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          search: params.search?.trim() || undefined,
          status: params.status || undefined,
        },
      }
    );
  },

  async getStudent360(studentId: string): Promise<Student360Dto> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getStudent360(studentId);
    }
    return apiRequest<Student360Dto>(
      `/api/v1/admin/students/${encodeURIComponent(studentId)}`,
      { method: 'GET' }
    );
  },

  async updateStudentProfile(
    studentId: string,
    payload: UpdateStudentProfilePayload
  ): Promise<Student360Dto> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateStudentProfile(studentId, payload);
    }
    return apiRequest<Student360Dto>(
      `/api/v1/admin/students/${encodeURIComponent(studentId)}/profile`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async getFinanceSummary(
    month?: string
  ): Promise<{ readonly summary: FinanceSummaryKpisDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getFinanceSummary(month);
    }
    return apiRequest('/api/v1/admin/finance/summary', {
      method: 'GET',
      params: { month: month || undefined },
    });
  },

  async listFeePlans(
    params: ListFeePlansParams = {}
  ): Promise<PaginatedResponse<StudentFeePlanDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listFeePlans(params);
    }
    return apiRequest<PaginatedResponse<StudentFeePlanDto>>(
      '/api/v1/admin/finance/fee-plans',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          studentId: params.studentId || undefined,
          status: params.status || undefined,
          planType: params.planType || undefined,
          search: params.search?.trim() || undefined,
        },
      }
    );
  },

  async getFeePlanDetail(
    feePlanId: string
  ): Promise<{ readonly feePlan: StudentFeePlanDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getFeePlanDetail(feePlanId);
    }
    return apiRequest(
      `/api/v1/admin/finance/fee-plans/${encodeURIComponent(feePlanId)}`,
      { method: 'GET' }
    );
  },

  async createFeePlan(
    payload: CreateFeePlanPayload
  ): Promise<{ readonly feePlan: StudentFeePlanDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createFeePlan(payload);
    }
    return apiRequest('/api/v1/admin/finance/fee-plans', {
      method: 'POST',
      body: payload,
    });
  },

  async updateFeePlan(
    feePlanId: string,
    payload: UpdateFeePlanPayload
  ): Promise<{ readonly feePlan: StudentFeePlanDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateFeePlan(feePlanId, payload);
    }
    return apiRequest(
      `/api/v1/admin/finance/fee-plans/${encodeURIComponent(feePlanId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async recordFeePayment(
    payload: RecordFeePaymentPayload,
    idempotencyKey?: string
  ): Promise<{
    readonly receipt: FeePaymentReceiptDto;
    readonly feePlan: StudentFeePlanDto;
    readonly deduplicated: boolean;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.recordFeePayment(payload);
    }
    const key =
      idempotencyKey ??
      `pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    return apiRequest('/api/v1/admin/finance/payments', {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      body: payload,
    });
  },

  async voidAndReissueReceipt(
    paymentId: string,
    payload: VoidAndReissueReceiptPayload
  ): Promise<{
    readonly voidedReceipt: FeePaymentReceiptDto;
    readonly replacementReceipt: FeePaymentReceiptDto;
    readonly feePlan: StudentFeePlanDto;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.voidAndReissueReceipt(paymentId, payload);
    }
    return apiRequest(
      `/api/v1/admin/finance/receipts/${encodeURIComponent(paymentId)}/void-and-reissue`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async listFeeReceipts(
    params: ListFeeReceiptsParams = {}
  ): Promise<PaginatedResponse<FeePaymentReceiptDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listFeeReceipts(params);
    }
    return apiRequest<PaginatedResponse<FeePaymentReceiptDto>>(
      '/api/v1/admin/finance/receipts',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          studentId: params.studentId || undefined,
          feePlanId: params.feePlanId || undefined,
          paymentMode: params.paymentMode || undefined,
          dateFrom: params.dateFrom || undefined,
          dateTo: params.dateTo || undefined,
          search: params.search?.trim() || undefined,
        },
      }
    );
  },

  async listFeeRefunds(
    params: ListFeeRefundsParams = {}
  ): Promise<PaginatedResponse<FeeRefundDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listFeeRefunds(params);
    }
    return apiRequest<PaginatedResponse<FeeRefundDto>>(
      '/api/v1/admin/finance/refunds',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          studentId: params.studentId || undefined,
          paymentId: params.paymentId || undefined,
        },
      }
    );
  },

  async issueFeeRefund(payload: IssueFeeRefundPayload): Promise<{
    readonly refund: FeeRefundDto;
    readonly feePlan: StudentFeePlanDto;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.issueFeeRefund(payload);
    }
    return apiRequest('/api/v1/admin/finance/refunds', {
      method: 'POST',
      body: payload,
    });
  },

  async listOfficeExpenses(
    params: ListOfficeExpensesParams = {}
  ): Promise<PaginatedResponse<OfficeExpenseDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listOfficeExpenses(params);
    }
    return apiRequest<PaginatedResponse<OfficeExpenseDto>>(
      '/api/v1/admin/finance/expenses',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          category: params.category || undefined,
          approvalStatus: params.approvalStatus || undefined,
          paymentMode: params.paymentMode || undefined,
          dateFrom: params.dateFrom || undefined,
          dateTo: params.dateTo || undefined,
          search: params.search?.trim() || undefined,
        },
      }
    );
  },

  async createOfficeExpense(
    payload: CreateOfficeExpensePayload
  ): Promise<{ readonly expense: OfficeExpenseDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createOfficeExpense(payload);
    }
    return apiRequest('/api/v1/admin/finance/expenses', {
      method: 'POST',
      body: payload,
    });
  },

  async reviewOfficeExpense(
    expenseId: string,
    payload: ReviewOfficeExpensePayload
  ): Promise<{ readonly expense: OfficeExpenseDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.reviewOfficeExpense(expenseId, payload);
    }
    return apiRequest(
      `/api/v1/admin/finance/expenses/${encodeURIComponent(expenseId)}/approval`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async updateOfficeExpense(
    expenseId: string,
    payload: UpdateOfficeExpensePayload
  ): Promise<{ readonly expense: OfficeExpenseDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateOfficeExpense(expenseId, payload);
    }
    return apiRequest(
      `/api/v1/admin/finance/expenses/${encodeURIComponent(expenseId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async listBankDeposits(
    params: ListBankDepositsParams = {}
  ): Promise<PaginatedResponse<BankDepositDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listBankDeposits(params);
    }
    return apiRequest<PaginatedResponse<BankDepositDto>>(
      '/api/v1/admin/finance/bank-deposits',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          dateFrom: params.dateFrom || undefined,
          dateTo: params.dateTo || undefined,
          search: params.search?.trim() || undefined,
        },
      }
    );
  },

  async createBankDeposit(
    payload: CreateBankDepositPayload
  ): Promise<{ readonly deposit: BankDepositDto }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewStore.createBankDeposit(payload);
      } catch (err) {
        if (err && typeof err === 'object' && 'code' in err && 'status' in err) {
          throw new AdminApiError({
            status: Number((err as { status: number }).status),
            code: String((err as { code: string }).code),
            message: err instanceof Error ? err.message : 'Unable to record bank deposit.',
          });
        }
        throw err;
      }
    }
    return apiRequest('/api/v1/admin/finance/bank-deposits', {
      method: 'POST',
      body: payload,
    });
  },

  async listFeePaymentSubmissions(
    params: ListFeePaymentSubmissionsParams = {}
  ): Promise<PaginatedResponse<FeePaymentSubmissionDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listFeePaymentSubmissions(params);
    }
    return apiRequest<PaginatedResponse<FeePaymentSubmissionDto>>(
      '/api/v1/admin/finance/payment-submissions',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          status: params.status || undefined,
          paymentMethod: params.paymentMethod || undefined,
          search: params.search?.trim() || undefined,
        },
      }
    );
  },

  async verifyFeePaymentSubmission(
    submissionId: string,
    payload: VerifyFeePaymentSubmissionPayload
  ): Promise<{
    readonly submission: FeePaymentSubmissionDto;
    readonly receipt: FeePaymentReceiptDto | null;
    readonly feePlan: StudentFeePlanDto | null;
  }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewStore.verifyFeePaymentSubmission(submissionId, payload);
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'PAYMENT_VERIFICATION_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to verify online payment submission.',
        });
      }
    }
    return apiRequest(
      `/api/v1/admin/finance/payment-submissions/${encodeURIComponent(submissionId)}/verify`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async submitPublicFeePayment(
    payload: PublicFeePaymentSubmitPayload
  ): Promise<PublicFeePaymentSubmitResponse> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewStore.submitPublicFeePayment(payload);
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to submit fee payment details.',
        });
      }
    }
    try {
      return await apiRequest<PublicFeePaymentSubmitResponse>(
        '/api/v1/public/fee-payments/submit',
        {
          method: 'POST',
          body: payload,
        }
      );
    } catch (err) {
      if (err instanceof AdminApiError && err.status >= 500) {
        return devPreviewStore.submitPublicFeePayment(payload);
      }
      throw err;
    }
  },

  async submitPublicPlacementRequest(
    payload: PublicPlacementRequestPayload
  ): Promise<PublicPlacementRequestResponse> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewStore.submitPublicPlacementRequest(payload);
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to submit placement assistance request.',
        });
      }
    }
    try {
      return await apiRequest<PublicPlacementRequestResponse>(
        '/api/v1/public/placement-requests',
        {
          method: 'POST',
          body: payload,
        }
      );
    } catch (err) {
      if (err instanceof AdminApiError && err.status >= 500) {
        return devPreviewStore.submitPublicPlacementRequest(payload);
      }
      throw err;
    }
  },

  async updateBankDeposit(
    depositId: string,
    payload: UpdateBankDepositPayload
  ): Promise<{ readonly deposit: BankDepositDto }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewStore.updateBankDeposit(depositId, payload);
      } catch (err) {
        if (err && typeof err === 'object' && 'code' in err && 'status' in err) {
          throw new AdminApiError({
            status: Number((err as { status: number }).status),
            code: String((err as { code: string }).code),
            message: err instanceof Error ? err.message : 'Unable to update bank deposit.',
          });
        }
        throw err;
      }
    }
    return apiRequest(
      `/api/v1/admin/finance/bank-deposits/${encodeURIComponent(depositId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  // ---------------------------------------------------------------------------
  // PHASE 5.0 — ACADEMIC BATCHES, TIMETABLE, ATTENDANCE & NOTICES
  // ---------------------------------------------------------------------------

  async getAcademicsOverview(
    date?: string
  ): Promise<{ readonly kpis: AcademicsOverviewKpisDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getAcademicsOverview(date);
    }
    return apiRequest('/api/v1/admin/academics/overview', {
      method: 'GET',
      params: { date: date || undefined },
    });
  },

  async listAcademicBatches(
    params: ListAcademicBatchesParams = {}
  ): Promise<AcademicsPaginatedResult<AcademicBatchSummaryDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listAcademicBatches(params);
    }
    return apiRequest<AcademicsPaginatedResult<AcademicBatchSummaryDto>>(
      '/api/v1/admin/academics/batches',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          status: params.status || undefined,
          mode: params.mode || undefined,
          courseId: params.courseId || undefined,
          search: params.search?.trim() || undefined,
        },
      }
    );
  },

  async getAcademicBatchDetail(
    batchId: string
  ): Promise<{ readonly batch: AcademicBatchDetailDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getAcademicBatchDetail(batchId);
    }
    return apiRequest(
      `/api/v1/admin/academics/batches/${encodeURIComponent(batchId)}`,
      { method: 'GET' }
    );
  },

  async createAcademicBatch(
    payload: CreateAcademicBatchPayload
  ): Promise<{ readonly batch: AcademicBatchDetailDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createAcademicBatch(payload);
    }
    return apiRequest('/api/v1/admin/academics/batches', {
      method: 'POST',
      body: payload,
    });
  },

  async updateAcademicBatch(
    batchId: string,
    payload: UpdateAcademicBatchPayload
  ): Promise<{ readonly batch: AcademicBatchDetailDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateAcademicBatch(batchId, payload);
    }
    return apiRequest(
      `/api/v1/admin/academics/batches/${encodeURIComponent(batchId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async assignStudentToBatch(
    batchId: string,
    payload: AssignBatchStudentPayload
  ): Promise<{
    readonly batch: AcademicBatchDetailDto;
    readonly assignment: BatchStudentRosterItemDto;
    readonly transferredFromBatchCode: string | null;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.assignStudentToBatch(batchId, payload);
    }
    return apiRequest(
      `/api/v1/admin/academics/batches/${encodeURIComponent(batchId)}/students`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async getBatchAttendanceSheet(
    batchId: string,
    date?: string
  ): Promise<{ readonly sheet: BatchAttendanceSheetDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getBatchAttendanceSheet(batchId, date);
    }
    return apiRequest(
      `/api/v1/admin/academics/batches/${encodeURIComponent(batchId)}/attendance`,
      {
        method: 'GET',
        params: { date: date || undefined },
      }
    );
  },

  async markBatchAttendance(
    batchId: string,
    payload: MarkBatchAttendancePayload
  ): Promise<{ readonly sheet: BatchAttendanceSheetDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.markBatchAttendance(batchId, payload);
    }
    return apiRequest(
      `/api/v1/admin/academics/batches/${encodeURIComponent(batchId)}/attendance`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async listAcademicNotices(
    params: ListAcademicNoticesParams = {}
  ): Promise<AcademicsPaginatedResult<AcademicNoticeDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listAcademicNotices(params);
    }
    return apiRequest<AcademicsPaginatedResult<AcademicNoticeDto>>(
      '/api/v1/admin/academics/notices',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          audience: params.audience || undefined,
          priority: params.priority || undefined,
          batchId: params.batchId || undefined,
          activeOnly:
            params.activeOnly !== undefined ? String(params.activeOnly) : undefined,
          search: params.search?.trim() || undefined,
        },
      }
    );
  },

  async createAcademicNotice(
    payload: CreateAcademicNoticePayload
  ): Promise<{ readonly notice: AcademicNoticeDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createAcademicNotice(payload);
    }
    return apiRequest('/api/v1/admin/academics/notices', {
      method: 'POST',
      body: payload,
    });
  },

  async updateAcademicNotice(
    noticeId: string,
    payload: UpdateAcademicNoticePayload
  ): Promise<{ readonly notice: AcademicNoticeDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateAcademicNotice(noticeId, payload);
    }
    return apiRequest(
      `/api/v1/admin/academics/notices/${encodeURIComponent(noticeId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  // ---------------------------------------------------------------------------
  // PHASE 6.0 — ADMIN LMS CONTENT & GRADING STUDIO
  // ---------------------------------------------------------------------------

  async listAdminLmsCourses(
    params: ListAdminLmsCoursesParams = {}
  ): Promise<LmsPaginatedResult<LmsCourseOverviewItemDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listAdminLmsCourses(params);
    }
    return apiRequest<LmsPaginatedResult<LmsCourseOverviewItemDto>>(
      '/api/v1/admin/lms/courses',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          search: params.search?.trim() || undefined,
        },
      }
    );
  },

  async getAdminLmsCourseCurriculum(
    courseId: string
  ): Promise<{ readonly curriculum: AdminLmsCourseCurriculumDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getAdminLmsCourseCurriculum(courseId);
    }
    return apiRequest(
      `/api/v1/admin/lms/courses/${encodeURIComponent(courseId)}/curriculum`,
      { method: 'GET' }
    );
  },

  async createLmsModule(
    courseId: string,
    payload: CreateLmsModulePayload
  ): Promise<{ readonly module: LmsModuleDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createLmsModule(courseId, payload);
    }
    return apiRequest(
      `/api/v1/admin/lms/courses/${encodeURIComponent(courseId)}/modules`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async updateLmsModule(
    moduleId: string,
    payload: UpdateLmsModulePayload
  ): Promise<{ readonly module: LmsModuleDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateLmsModule(moduleId, payload);
    }
    return apiRequest(
      `/api/v1/admin/lms/modules/${encodeURIComponent(moduleId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async createLmsLesson(
    moduleId: string,
    payload: CreateLmsLessonPayload
  ): Promise<{ readonly lesson: LmsLessonDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createLmsLesson(moduleId, payload);
    }
    return apiRequest(
      `/api/v1/admin/lms/modules/${encodeURIComponent(moduleId)}/lessons`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async updateLmsLesson(
    lessonId: string,
    payload: UpdateLmsLessonPayload
  ): Promise<{ readonly lesson: LmsLessonDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateLmsLesson(lessonId, payload);
    }
    return apiRequest(
      `/api/v1/admin/lms/lessons/${encodeURIComponent(lessonId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async createLmsStudyMaterial(
    courseId: string,
    payload: CreateLmsStudyMaterialPayload
  ): Promise<{ readonly material: LmsStudyMaterialDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createLmsStudyMaterial(courseId, payload);
    }
    return apiRequest(
      `/api/v1/admin/lms/courses/${encodeURIComponent(courseId)}/materials`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async updateLmsStudyMaterial(
    materialId: string,
    payload: UpdateLmsStudyMaterialPayload
  ): Promise<{ readonly material: LmsStudyMaterialDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateLmsStudyMaterial(materialId, payload);
    }
    return apiRequest(
      `/api/v1/admin/lms/materials/${encodeURIComponent(materialId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async createLmsAssignment(
    courseId: string,
    payload: CreateLmsAssignmentPayload
  ): Promise<{ readonly assignment: LmsAssignmentDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.createLmsAssignment(courseId, payload);
    }
    return apiRequest(
      `/api/v1/admin/lms/courses/${encodeURIComponent(courseId)}/assignments`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async updateLmsAssignment(
    assignmentId: string,
    payload: UpdateLmsAssignmentPayload
  ): Promise<{ readonly assignment: LmsAssignmentDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.updateLmsAssignment(assignmentId, payload);
    }
    return apiRequest(
      `/api/v1/admin/lms/assignments/${encodeURIComponent(assignmentId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async listLmsSubmissions(
    params: ListLmsSubmissionsParams = {}
  ): Promise<LmsPaginatedResult<LmsAssignmentSubmissionDto>> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.listLmsSubmissions(params);
    }
    return apiRequest<LmsPaginatedResult<LmsAssignmentSubmissionDto>>(
      '/api/v1/admin/lms/submissions',
      {
        method: 'GET',
        params: {
          page: params.page ?? 1,
          pageSize: params.pageSize ?? 25,
          courseId: params.courseId || undefined,
          assignmentId: params.assignmentId || undefined,
          status: params.status || undefined,
          search: params.search?.trim() || undefined,
        },
      }
    );
  },

  async gradeLmsSubmission(
    submissionId: string,
    payload: GradeLmsSubmissionPayload
  ): Promise<{ readonly submission: LmsAssignmentSubmissionDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.gradeLmsSubmission(submissionId, payload);
    }
    return apiRequest(
      `/api/v1/admin/lms/submissions/${encodeURIComponent(submissionId)}/grade`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async getStudentDrmDevices(studentId: string): Promise<LmsDrmDeviceSummaryDto> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.getStudentDrmDevices(studentId);
    }
    return apiRequest(
      `/api/v1/admin/lms/students/${encodeURIComponent(studentId)}/drm-devices`,
      { method: 'GET' }
    );
  },

  async resetStudentDrmDevices(
    studentId: string,
    payload: { reason?: string } = {}
  ): Promise<LmsDrmResetResultDto> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewStore.resetStudentDrmDevices(studentId, payload.reason);
    }
    return apiRequest(
      `/api/v1/admin/lms/students/${encodeURIComponent(studentId)}/drm-devices/reset`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  // =========================================================================
  // PHASE 7.0 — EXAMINATION ENGINE & QR-VERIFIABLE CERTIFICATES
  // =========================================================================

  async listExamQuestions(params: {
    courseId?: string;
    moduleNumber?: number;
    difficulty?: ExamDifficulty | '';
    search?: string;
  } = {}): Promise<{ readonly questions: readonly ExamQuestionDto[]; readonly total: number }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.listQuestions(params);
    }
    return apiRequest('/api/v1/admin/exams/questions', {
      method: 'GET',
      params: {
        courseId: params.courseId || undefined,
        moduleNumber: params.moduleNumber,
        difficulty: params.difficulty || undefined,
        search: params.search?.trim() || undefined,
      },
    });
  },

  async createExamQuestion(
    payload: CreateExamQuestionPayload
  ): Promise<{ readonly question: ExamQuestionDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.createQuestion(payload);
    }
    return apiRequest('/api/v1/admin/exams/questions', {
      method: 'POST',
      body: payload,
    });
  },

  async updateExamQuestion(
    id: string,
    payload: UpdateExamQuestionPayload
  ): Promise<{ readonly question: ExamQuestionDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.updateQuestion(id, payload);
    }
    return apiRequest(`/api/v1/admin/exams/questions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  async bulkImportExamQuestions(payload: {
    sourceFileType: 'xlsx' | 'xls' | 'csv' | 'manual';
    rows: readonly BulkImportQuestionRowPayload[];
  }): Promise<BulkImportQuestionsResultDto> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.bulkImportQuestions(payload);
    }
    return apiRequest('/api/v1/admin/exams/questions/bulk-import', {
      method: 'POST',
      body: payload,
    });
  },

  async listAssessments(params: {
    courseId?: string;
    assessmentType?: AssessmentType | '';
  } = {}): Promise<{ readonly assessments: readonly AssessmentDto[]; readonly total: number }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.listAssessments(params);
    }
    return apiRequest('/api/v1/admin/exams/assessments', {
      method: 'GET',
      params: {
        courseId: params.courseId || undefined,
        assessmentType: params.assessmentType || undefined,
      },
    });
  },

  async createAssessment(
    payload: CreateAssessmentPayload
  ): Promise<{ readonly assessment: AssessmentDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.createAssessment(payload);
    }
    return apiRequest('/api/v1/admin/exams/assessments', {
      method: 'POST',
      body: payload,
    });
  },

  async updateAssessment(
    id: string,
    payload: UpdateAssessmentPayload
  ): Promise<{ readonly assessment: AssessmentDto }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.updateAssessment(id, payload);
    }
    return apiRequest(
      `/api/v1/admin/exams/assessments/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  async listExamResults(params: {
    courseId?: string;
    assessmentId?: string;
  } = {}): Promise<{ readonly results: readonly AdminExamResultDto[]; readonly total: number }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.listExamResults(params);
    }
    return apiRequest('/api/v1/admin/exams/results', {
      method: 'GET',
      params: {
        courseId: params.courseId || undefined,
        assessmentId: params.assessmentId || undefined,
      },
    });
  },

  async listCertificates(params: {
    courseId?: string;
    status?: CertificateStatus | '';
    search?: string;
  } = {}): Promise<{
    readonly certificates: readonly CertificateDetailDto[];
    readonly eligibilityCandidates: readonly CertificateEligibilityCandidateDto[];
    readonly total: number;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.listCertificates(params);
    }
    return apiRequest('/api/v1/admin/certificates', {
      method: 'GET',
      params: {
        courseId: params.courseId || undefined,
        status: params.status || undefined,
        search: params.search?.trim() || undefined,
      },
    });
  },

  async issueCertificate(
    payload: IssueCertificatePayload
  ): Promise<{ readonly certificate: CertificateDetailDto }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewExamsStore.issueCertificate(payload);
      } catch (err) {
        throw new AdminApiError({
          status: 409,
          code: 'CERTIFICATE_ELIGIBILITY_BLOCKED',
          message:
            err instanceof Error ? err.message : 'Unable to issue certificate.',
        });
      }
    }
    return apiRequest('/api/v1/admin/certificates/issue', {
      method: 'POST',
      body: payload,
    });
  },

  async revokeCertificate(
    certificateId: string,
    payload: RevokeCertificatePayload
  ): Promise<{ readonly certificate: CertificateDetailDto }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewExamsStore.revokeCertificate(
          certificateId,
          payload.revocationReason
        );
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'CERTIFICATE_REVOCATION_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to revoke certificate.',
        });
      }
    }
    return apiRequest(
      `/api/v1/admin/certificates/${encodeURIComponent(certificateId)}/revoke`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async correctAndReissueCertificate(
    certificateId: string,
    payload: {
      readonly correctionReason: string;
      readonly correctedStudentName?: string;
      readonly correctedPercentage?: number;
    }
  ): Promise<{
    readonly revokedCertificate: CertificateDetailDto;
    readonly reissuedCertificate: CertificateDetailDto;
  }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewExamsStore.correctAndReissueCertificate(
          certificateId,
          payload
        );
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'CERTIFICATE_CORRECTION_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to correct and reissue certificate.',
        });
      }
    }
    return apiRequest(
      `/api/v1/admin/certificates/${encodeURIComponent(certificateId)}/correct-reissue`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async listWorkshopCertificates(params: {
    institution?: string;
    batchId?: string;
    status?: CertificateStatus | '';
    search?: string;
  } = {}): Promise<{
    readonly certificates: readonly WorkshopCertificateDto[];
    readonly total: number;
  }> {
    if (isAdminDevPreviewEnabled()) {
      return devPreviewExamsStore.listWorkshopCertificates(params);
    }
    return apiRequest('/api/v1/admin/exams/workshop-certificates', {
      method: 'GET',
      params: {
        institution: params.institution?.trim() || undefined,
        batchId: params.batchId?.trim() || undefined,
        status: params.status || undefined,
        search: params.search?.trim() || undefined,
      },
    });
  },

  async bulkGenerateWorkshopCertificates(
    payload: BulkGenerateWorkshopCertificatesPayload
  ): Promise<BulkGenerateWorkshopCertificatesResultDto> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewExamsStore.bulkGenerateWorkshopCertificates(payload);
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'WORKSHOP_BULK_GENERATION_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to generate workshop certificates.',
        });
      }
    }
    return apiRequest('/api/v1/admin/exams/workshop-certificates/bulk', {
      method: 'POST',
      body: payload,
    });
  },

  async revokeWorkshopCertificate(
    certificateId: string,
    payload: RevokeCertificatePayload
  ): Promise<{ readonly certificate: WorkshopCertificateDto }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return devPreviewExamsStore.revokeWorkshopCertificate(
          certificateId,
          payload.revocationReason
        );
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'WORKSHOP_CERTIFICATE_REVOCATION_FAILED',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to revoke workshop certificate.',
        });
      }
    }
    return apiRequest(
      `/api/v1/admin/exams/workshop-certificates/${encodeURIComponent(certificateId)}/revoke`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  async listAdminBooks(): Promise<{
    readonly books: readonly AuthorizedPartnerEbookDto[];
    readonly total: number;
  }> {
    if (isAdminDevPreviewEnabled()) {
      const books = devPreviewStore.listAdminEbooks();
      return { books, total: books.length };
    }
    return apiRequest('/api/v1/admin/books', { method: 'GET' });
  },

  async createAdminBook(
    payload: AdminUpsertEbookPayload
  ): Promise<{ readonly book: AuthorizedPartnerEbookDto }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return { book: devPreviewStore.createAdminEbook(payload) };
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message:
            err instanceof Error ? err.message : 'Unable to create e-book.',
        });
      }
    }
    return apiRequest('/api/v1/admin/books', {
      method: 'POST',
      body: payload,
    });
  },

  async updateAdminBook(
    bookId: string,
    payload: Partial<AdminUpsertEbookPayload>
  ): Promise<{ readonly book: AuthorizedPartnerEbookDto }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return { book: devPreviewStore.updateAdminEbook(bookId, payload) };
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message:
            err instanceof Error ? err.message : 'Unable to update e-book.',
        });
      }
    }
    return apiRequest(`/api/v1/admin/books/${encodeURIComponent(bookId)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  async assignAdminBookPartnerTemplate(
    bookId: string,
    payload: { fileName: string; partnerCode?: string; notes?: string | null }
  ): Promise<{ readonly book: AuthorizedPartnerEbookDto }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return {
          book: devPreviewStore.assignAdminPartnerDocxTemplate(bookId, payload),
        };
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to attach white-label .docx template.',
        });
      }
    }
    return apiRequest(
      `/api/v1/admin/books/${encodeURIComponent(bookId)}/partner-template`,
      {
        method: 'PUT',
        body: payload,
      }
    );
  },

  async clearAdminBookPartnerTemplate(
    bookId: string
  ): Promise<{ readonly book: AuthorizedPartnerEbookDto }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return { book: devPreviewStore.clearAdminPartnerDocxTemplate(bookId) };
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to remove white-label .docx template.',
        });
      }
    }
    return apiRequest(
      `/api/v1/admin/books/${encodeURIComponent(bookId)}/partner-template`,
      {
        method: 'DELETE',
      }
    );
  },

  async getFounderProfile(): Promise<{ readonly profile: FounderProfileData }> {
    if (isAdminDevPreviewEnabled()) {
      return { profile: devPreviewStore.getFounderProfile() };
    }
    const res = await apiRequest<{ readonly profile: FounderProfileData | null }>(
      '/api/v1/admin/cms/founder-profile',
      { method: 'GET' }
    );
    return {
      profile: res.profile ?? devPreviewStore.getFounderProfile(),
    };
  },

  async updateFounderProfile(
    payload: Partial<FounderProfileData>
  ): Promise<{ readonly profile: FounderProfileData }> {
    if (isAdminDevPreviewEnabled()) {
      try {
        return { profile: devPreviewStore.updateFounderProfile(payload) };
      } catch (err) {
        throw new AdminApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message:
            err instanceof Error
              ? err.message
              : 'Unable to update Founder profile.',
        });
      }
    }
    return apiRequest('/api/v1/admin/cms/founder-profile', {
      method: 'PUT',
      body: payload,
    });
  },

  resetDevPreviewData(): void {
    if (isAdminDevPreviewEnabled()) {
      devPreviewStore.reset();
      devPreviewExamsStore.reset();
    }
  },

  exportDevPreviewBackup(): {
    readonly fileName: string;
    readonly json: string;
    readonly summary: DevPreviewBackupSummary;
  } {
    devPreviewStore.persistNow();
    devPreviewExamsStore.persistNow();
    return serializeDevPreviewBackup();
  },

  importDevPreviewBackup(rawJson: string): DevPreviewBackupSummary {
    const summary = importDevPreviewBackupFromJson(rawJson);
    devPreviewStore.reloadFromStorage();
    devPreviewExamsStore.reloadFromStorage();
    reloadDevPreviewCourseMediaOverridesForTest();
    return summary;
  },
};
