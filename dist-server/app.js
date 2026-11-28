import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { academicsPlugin } from './plugins/academics.js';
import { adminManagementPlugin } from './plugins/adminManagement.js';
import { auditPlugin } from './plugins/audit.js';
import { authenticationPlugin } from './plugins/authentication.js';
import { courseManagementPlugin } from './plugins/courseManagement.js';
import { crmAdmissionsPlugin } from './plugins/crmAdmissions.js';
import { databasePlugin } from './plugins/database.js';
import { errorHandlerPlugin } from './plugins/errorHandler.js';
import { financePlugin } from './plugins/finance.js';
import { lmsPlugin } from './plugins/lms.js';
import { securityPlugin } from './plugins/security.js';
import { adminAcademicsRoutes } from './routes/adminAcademics.js';
import { adminAdmissionsRoutes } from './routes/adminAdmissions.js';
import { adminAuditLogsRoutes } from './routes/adminAuditLogs.js';
import { adminCmsRoutes } from './routes/adminCms.js';
import { adminCoursesRoutes } from './routes/adminCourses.js';
import { adminCrmRoutes } from './routes/adminCrm.js';
import { adminDashboardRoutes } from './routes/adminDashboard.js';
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
import { studentPortalRoutes } from './routes/studentPortal.js';
const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;
function resolveRequestId(req) {
    const headerValue = req.headers['x-request-id'];
    const rawId = Array.isArray(headerValue) ? headerValue[0] : headerValue;
    if (typeof rawId === 'string' && SAFE_REQUEST_ID_PATTERN.test(rawId.trim())) {
        return rawId.trim();
    }
    return randomUUID();
}
function getSafeRequestPath(rawUrl) {
    if (!rawUrl)
        return '/';
    const queryIdx = rawUrl.indexOf('?');
    return queryIdx === -1 ? rawUrl : rawUrl.slice(0, queryIdx);
}
function buildLoggerConfig(env, logStream) {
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
            req(req) {
                return {
                    id: req.id,
                    method: req.method,
                    path: getSafeRequestPath(req.url),
                };
            },
            res(res) {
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
export async function buildApp(options) {
    const { env, databaseClient, firebaseVerifier, authRepository, auditRepository, adminRepository, courseRepository, mediaStorageProvider, crmRepository, financeRepository, academicsRepository, lmsRepository, studentContextResolver, now, logStream, } = options;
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
    await app.register(adminCrmRoutes);
    await app.register(adminAdmissionsRoutes);
    await app.register(adminStudentsRoutes);
    await app.register(adminFinanceRoutes);
    await app.register(adminAcademicsRoutes);
    await app.register(adminLmsRoutes);
    await app.register(studentPortalRoutes);
    await app.register(publicCoursesAndCmsRoutes);
    await app.register(publicEnquiriesRoutes);
    return app;
}
//# sourceMappingURL=app.js.map