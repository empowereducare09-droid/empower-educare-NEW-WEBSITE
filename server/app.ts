import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Writable } from 'node:stream';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import type { AcademicsRepository } from './academics/academicsRepository.js';
import type { AdminManagementRepository } from './admin/adminRepository.js';
import type { AuditRepository } from './audit/auditService.js';
import type { FirebaseIdentityVerifier } from './auth/firebase.js';
import type { AuthRepository } from './auth/session.js';
import type { ServerEnv } from './config/env.js';
import type { CourseManagementRepository } from './courses/courseRepository.js';
import type { MediaStorageProvider } from './courses/storageProvider.js';
import type { CrmAdmissionsRepository } from './crm/crmRepository.js';
import type { DatabaseClient } from './db/client.js';
import type { CertificatesRepository } from './certificates/certificatesRepository.js';
import type { ExamsRepository } from './exams/examsRepository.js';
import type { FinanceRepository } from './finance/financeRepository.js';
import type { LmsRepository } from './lms/lmsRepository.js';
import { academicsPlugin } from './plugins/academics.js';
import { adminManagementPlugin } from './plugins/adminManagement.js';
import { auditPlugin } from './plugins/audit.js';
import { authenticationPlugin } from './plugins/authentication.js';
import { courseManagementPlugin } from './plugins/courseManagement.js';
import { crmAdmissionsPlugin } from './plugins/crmAdmissions.js';
import { databasePlugin } from './plugins/database.js';
import { errorHandlerPlugin } from './plugins/errorHandler.js';
import { examsAndCertificatesPlugin } from './plugins/exams.js';
import { financePlugin } from './plugins/finance.js';
import { lmsPlugin, type StudentContextResolver } from './plugins/lms.js';
import { securityPlugin } from './plugins/security.js';
import { adminAcademicsRoutes } from './routes/adminAcademics.js';
import { adminAdmissionsRoutes } from './routes/adminAdmissions.js';
import { adminAuditLogsRoutes } from './routes/adminAuditLogs.js';
import { adminBooksAndFounderRoutes } from './routes/adminBooksAndFounder.js';
import { adminCertificatesRoutes } from './routes/adminCertificates.js';
import { adminCmsRoutes } from './routes/adminCms.js';
import { adminCoursesRoutes } from './routes/adminCourses.js';
import { adminCrmRoutes } from './routes/adminCrm.js';
import { adminDashboardRoutes } from './routes/adminDashboard.js';
import { adminExamsRoutes } from './routes/adminExams.js';
import { adminFinanceRoutes } from './routes/adminFinance.js';
import { adminLmsRoutes } from './routes/adminLms.js';
import { adminMediaRoutes } from './routes/adminMedia.js';
import { adminRolesRoutes } from './routes/adminRoles.js';
import { adminSessionsRoutes } from './routes/adminSessions.js';
import { adminStudentsRoutes } from './routes/adminStudents.js';
import { adminUsersRoutes } from './routes/adminUsers.js';
import { authRoutes } from './routes/auth.js';
import { healthRoutes } from './routes/health.js';
import { publicCoursesAndCmsRoutes } from './routes/publicCoursesAndCms.js';
import { publicEnquiriesRoutes } from './routes/publicEnquiries.js';
import { publicVerifyRoutes } from './routes/publicVerify.js';
import { studentExamsRoutes } from './routes/studentExams.js';
import { studentPortalRoutes } from './routes/studentPortal.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE A1.1–A1.5 + PHASE 2 FASTIFY APP FACTORY
 *
 * Builds an isolated, testable Fastify application instance without starting a
 * network listener so both `server/index.ts` and `app.inject()` tests share
 * identical plugin registration, database lifecycle, append-only audit service,
 * authentication, RBAC, admin management, Central Course Master, Website CMS,
 * and published-only public APIs.
 */

export interface BuildAppOptions {
  readonly env: ServerEnv;
  /** Optional injected database client for deterministic tests without external Postgres. */
  readonly databaseClient?: DatabaseClient | null;
  /** Optional injected Firebase verifier for deterministic unit tests. */
  readonly firebaseVerifier?: FirebaseIdentityVerifier;
  /** Optional injected AuthRepository for deterministic unit tests. */
  readonly authRepository?: AuthRepository | null;
  /** Optional injected AuditRepository for deterministic unit tests. */
  readonly auditRepository?: AuditRepository | null;
  /** Optional injected AdminManagementRepository for deterministic unit tests. */
  readonly adminRepository?: AdminManagementRepository | null;
  /** Optional injected CourseManagementRepository for deterministic unit tests. */
  readonly courseRepository?: CourseManagementRepository | null;
  /** Optional injected MediaStorageProvider for deterministic unit tests. */
  readonly mediaStorageProvider?: MediaStorageProvider;
  /** Optional injected CrmAdmissionsRepository for deterministic unit tests. */
  readonly crmRepository?: CrmAdmissionsRepository | null;
  /** Optional injected FinanceRepository for deterministic unit tests. */
  readonly financeRepository?: FinanceRepository | null;
  /** Optional injected AcademicsRepository for deterministic unit tests. */
  readonly academicsRepository?: AcademicsRepository | null;
  /** Optional injected LmsRepository for deterministic unit tests. */
  readonly lmsRepository?: LmsRepository | null;
  /** Optional injected ExamsRepository for deterministic unit tests. */
  readonly examsRepository?: ExamsRepository | null;
  /** Optional injected CertificatesRepository for deterministic unit tests. */
  readonly certificatesRepository?: CertificatesRepository | null;
  /** Optional injected StudentContextResolver for deterministic unit tests. */
  readonly studentContextResolver?: StudentContextResolver;
  /** Optional deterministic clock for idle/absolute timeout testing. */
  readonly now?: () => Date;
  /** Optional writable stream for testing structured Pino log redaction. */
  readonly logStream?: Writable;
}

const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

function resolveRequestId(req: IncomingMessage): string {
  const headerValue = req.headers['x-request-id'];
  const rawId = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  if (typeof rawId === 'string' && SAFE_REQUEST_ID_PATTERN.test(rawId.trim())) {
    return rawId.trim();
  }
  return randomUUID();
}

function getSafeRequestPath(rawUrl?: string): string {
  if (!rawUrl) return '/';
  const queryIdx = rawUrl.indexOf('?');
  return queryIdx === -1 ? rawUrl : rawUrl.slice(0, queryIdx);
}

function buildLoggerConfig(
  env: ServerEnv,
  logStream?: Writable
): FastifyServerOptions['logger'] {
  const redactPaths = [
    'req.headers.authorization',
    'req.headers.cookie',
    'req.headers["x-api-key"]',
    'req.headers["x-csrf-token"]',
    'res.headers["set-cookie"]',
    '*.password',
    '*.token',
    '*.tokenHash',
    '*.accessToken',
    '*.refreshToken',
    '*.idToken',
    '*.sessionToken',
    '*.csrfToken',
    '*.secret',
    '*.secretBase32',
    '*.mfaSecretEncrypted',
    '*.mfaPendingSecretEncrypted',
    '*.otpauthUri',
    '*.otp',
    '*.totp',
    '*.code',
    '*.recoveryCode',
    '*.recoveryCodes',
    '*.cookie',
    '*.authorization',
    '*.connectionString',
    '*.DATABASE_URL',
    '*.FIREBASE_PRIVATE_KEY',
    '*.MFA_ENCRYPTION_KEY',
    '*.remarks',
    '*.transactionRef',
    '*.reason',
    '*.notes',
    '*.paymentSummaryNote',
    '*.guardianMobile',
    '*.address',
    '*.transferNote',
    '*.attendanceRemarks',
    '*.submissionText',
    '*.facultyFeedback',
    '*.attachmentRef',
    '*.viewOnlyUrl',
    '*.videoEmbedUrl',
    '*.bodyMarkdown',
  ];

  const baseConfig = {
    level: logStream ? 'info' : env.LOG_LEVEL,
    redact: {
      paths: redactPaths,
      censor: '[REDACTED]',
    },
    serializers: {
      // Log only method and pathname — never log full request bodies or sensitive query strings.
      req(req: { method?: string; url?: string; id?: string }) {
        return {
          id: req.id,
          method: req.method,
          path: getSafeRequestPath(req.url),
        };
      },
      res(res: { statusCode?: number }) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
    ...(logStream ? { stream: logStream } : {}),
  };

  if (!logStream && env.NODE_ENV === 'development' && env.APP_ENV === 'local') {
    return {
      ...baseConfig,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      },
    };
  }

  return baseConfig;
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const {
    env,
    databaseClient,
    firebaseVerifier,
    authRepository,
    auditRepository,
    adminRepository,
    courseRepository,
    mediaStorageProvider,
    crmRepository,
    financeRepository,
    academicsRepository,
    lmsRepository,
    examsRepository,
    certificatesRepository,
    studentContextResolver,
    now,
    logStream,
  } = options;

  const app = Fastify({
    logger: buildLoggerConfig(env, logStream),
    trustProxy: env.TRUST_PROXY,
    requestIdHeader: false,
    genReqId: resolveRequestId,
    bodyLimit: 1024 * 256, // 256 KiB cap for structured syllabi and CMS sections
  });

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('X-Request-Id', request.id);
    return payload;
  });

  await app.register(securityPlugin, { env });
  await app.register(errorHandlerPlugin, { env });
  await app.register(databasePlugin, { env, databaseClient });
  await app.register(auditPlugin, { env, auditRepository });
  await app.register(authenticationPlugin, {
    env,
    firebaseVerifier,
    authRepository,
    now,
  });
  await app.register(adminManagementPlugin, { adminRepository });
  await app.register(courseManagementPlugin, {
    courseRepository,
    mediaStorageProvider,
  });
  await app.register(crmAdmissionsPlugin, { crmRepository });
  await app.register(financePlugin, { financeRepository });
  await app.register(academicsPlugin, { academicsRepository });
  await app.register(lmsPlugin, {
    env,
    lmsRepository,
    studentContextResolver,
  });
  await app.register(examsAndCertificatesPlugin, {
    examsRepository,
    certificatesRepository,
  });

  await app.register(healthRoutes);
  await app.register(authRoutes);
  await app.register(adminDashboardRoutes);
  await app.register(adminUsersRoutes);
  await app.register(adminRolesRoutes);
  await app.register(adminSessionsRoutes);
  await app.register(adminAuditLogsRoutes);
  await app.register(adminCoursesRoutes);
  await app.register(adminMediaRoutes);
  await app.register(adminCmsRoutes);
  await app.register(adminBooksAndFounderRoutes);
  await app.register(adminCrmRoutes);
  await app.register(adminAdmissionsRoutes);
  await app.register(adminStudentsRoutes);
  await app.register(adminFinanceRoutes);
  await app.register(adminAcademicsRoutes);
  await app.register(adminLmsRoutes);
  await app.register(adminExamsRoutes);
  await app.register(adminCertificatesRoutes);
  await app.register(studentPortalRoutes);
  await app.register(studentExamsRoutes);
  await app.register(publicCoursesAndCmsRoutes);
  await app.register(publicEnquiriesRoutes);
  await app.register(publicVerifyRoutes);

  return app;
}
