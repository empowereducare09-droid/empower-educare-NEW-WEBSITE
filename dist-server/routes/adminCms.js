import { z } from 'zod';
import { requirePermission } from '../auth/rbac.js';
import { CourseRepositoryError } from '../courses/courseRepository.js';
import { sanitizePlainText, updateCmsPageSchema, } from '../courses/sanitization.js';
/**
 * EMPOWER EDUCARE — PHASE 2 WEBSITE CMS ADMIN ROUTES
 *
 * Protected endpoints:
 * - GET  /api/v1/admin/cms/pages
 * - GET  /api/v1/admin/cms/pages/:pageId
 * - PUT  /api/v1/admin/cms/pages/:pageId
 * - POST /api/v1/admin/cms/pages/:pageId/publish
 * - POST /api/v1/admin/cms/pages/:pageId/unpublish
 * - GET  /api/v1/admin/cms/pages/:pageId/versions
 */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pageIdParamsSchema = z.object({
    pageId: z.string().trim().regex(UUID_REGEX, 'Invalid CMS page ID.'),
});
const publishCmsBodySchema = z
    .object({
    changeSummary: z
        .string()
        .trim()
        .min(3)
        .max(300)
        .default('Published verified CMS page update.')
        .transform((v) => sanitizePlainText(v)),
})
    .strict();
const unpublishCmsBodySchema = z
    .object({
    reason: z
        .string()
        .trim()
        .min(3)
        .max(300)
        .transform((v) => sanitizePlainText(v)),
})
    .strict();
function setNoStore(reply) {
    reply.header('Cache-Control', 'no-store');
    reply.header('Pragma', 'no-cache');
}
function sendError(request, reply, statusCode, code, message) {
    setNoStore(reply);
    return reply.code(statusCode).send({
        error: {
            code,
            message,
            requestId: request.id,
        },
    });
}
export async function adminCmsRoutes(app) {
    const requireCriticalAudit = () => app.audit.isConfigured || app.auth.env.APP_ENV !== 'local';
    // GET /api/v1/admin/cms/pages
    app.get('/api/v1/admin/cms/pages', { preHandler: [requirePermission('cms.view')] }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.courseManagement.repo;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Website CMS database is not configured.');
        }
        const pages = await repo.listCmsPages();
        return reply.code(200).send({ pages });
    });
    // GET /api/v1/admin/cms/pages/:pageId
    app.get('/api/v1/admin/cms/pages/:pageId', { preHandler: [requirePermission('cms.view')] }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.courseManagement.repo;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Website CMS database is not configured.');
        }
        const parsedParams = pageIdParamsSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid page ID.');
        }
        const page = await repo.getCmsPageById(parsedParams.data.pageId);
        if (!page) {
            return sendError(request, reply, 404, 'CMS_PAGE_NOT_FOUND', 'CMS page not found.');
        }
        return reply.code(200).send({ page });
    });
    // PUT /api/v1/admin/cms/pages/:pageId
    app.put('/api/v1/admin/cms/pages/:pageId', {
        config: { rateLimit: app.auth.rateLimits.adminMutation },
        preHandler: [
            app.auth.requireExactAdminOrigin,
            app.auth.requireCsrfProtection,
            requirePermission('cms.update'),
        ],
    }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.courseManagement.repo;
        const auth = request.adminAuth;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Website CMS database is not configured.');
        }
        const parsedParams = pageIdParamsSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid page ID.');
        }
        let parsedBody;
        try {
            parsedBody = updateCmsPageSchema.safeParse(request.body);
        }
        catch (err) {
            return sendError(request, reply, 400, 'UNSAFE_CONTENT', err instanceof Error ? err.message : 'Unsafe CMS content rejected.');
        }
        if (!parsedBody.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsedBody.error.issues[0]?.message ?? 'Invalid CMS page update payload.');
        }
        const now = app.auth.now();
        try {
            const page = await repo.updateCmsPageDraft({
                pageId: parsedParams.data.pageId,
                expectedLockVersion: parsedBody.data.expectedLockVersion,
                title: parsedBody.data.title,
                content: parsedBody.data.content,
                changeSummary: parsedBody.data.changeSummary,
                actorUserId: auth.userId,
                now,
                onAudit: async (updated, tx) => {
                    await app.audit.record({
                        action: 'cms.page_updated',
                        actor: {
                            userId: auth.userId,
                            firebaseUid: auth.firebaseUid,
                            roles: auth.roles,
                        },
                        resourceType: 'cms_page',
                        resourceId: updated.id,
                        outcome: 'success',
                        requestId: request.id,
                        ipAddress: request.ip,
                        userAgent: request.headers['user-agent'],
                        occurredAt: now,
                        metadata: {
                            pageSlug: updated.slug,
                            lockVersion: updated.lockVersion,
                            status: updated.status,
                        },
                    }, { tx, critical: requireCriticalAudit() });
                },
            });
            return reply.code(200).send({ page });
        }
        catch (err) {
            if (err instanceof CourseRepositoryError) {
                return sendError(request, reply, err.statusCode, err.code, err.message);
            }
            throw err;
        }
    });
    // POST /api/v1/admin/cms/pages/:pageId/publish
    app.post('/api/v1/admin/cms/pages/:pageId/publish', {
        config: { rateLimit: app.auth.rateLimits.adminMutation },
        preHandler: [
            app.auth.requireExactAdminOrigin,
            app.auth.requireCsrfProtection,
            requirePermission('cms.publish'),
        ],
    }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.courseManagement.repo;
        const auth = request.adminAuth;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Website CMS database is not configured.');
        }
        const parsedParams = pageIdParamsSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid page ID.');
        }
        const parsedBody = publishCmsBodySchema.safeParse(request.body ?? {});
        if (!parsedBody.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsedBody.error.issues[0]?.message ?? 'Invalid publish payload.');
        }
        const now = app.auth.now();
        try {
            const page = await repo.publishCmsPage({
                pageId: parsedParams.data.pageId,
                changeSummary: parsedBody.data.changeSummary,
                actorUserId: auth.userId,
                now,
                onAudit: async (published, previousStatus, tx) => {
                    await app.audit.record({
                        action: 'cms.page_published',
                        actor: {
                            userId: auth.userId,
                            firebaseUid: auth.firebaseUid,
                            roles: auth.roles,
                        },
                        resourceType: 'cms_page',
                        resourceId: published.id,
                        outcome: 'success',
                        requestId: request.id,
                        ipAddress: request.ip,
                        userAgent: request.headers['user-agent'],
                        occurredAt: now,
                        metadata: {
                            pageSlug: published.slug,
                            publishedVersionNumber: published.publishedVersionNumber,
                            previousStatus,
                        },
                    }, { tx, critical: requireCriticalAudit() });
                },
            });
            return reply.code(200).send({ page });
        }
        catch (err) {
            if (err instanceof CourseRepositoryError) {
                return sendError(request, reply, err.statusCode, err.code, err.message);
            }
            throw err;
        }
    });
    // POST /api/v1/admin/cms/pages/:pageId/unpublish
    app.post('/api/v1/admin/cms/pages/:pageId/unpublish', {
        config: { rateLimit: app.auth.rateLimits.adminMutation },
        preHandler: [
            app.auth.requireExactAdminOrigin,
            app.auth.requireCsrfProtection,
            requirePermission('cms.publish'),
        ],
    }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.courseManagement.repo;
        const auth = request.adminAuth;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Website CMS database is not configured.');
        }
        const parsedParams = pageIdParamsSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid page ID.');
        }
        const parsedBody = unpublishCmsBodySchema.safeParse(request.body);
        if (!parsedBody.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsedBody.error.issues[0]?.message ?? 'Reason is required to unpublish.');
        }
        const now = app.auth.now();
        try {
            const page = await repo.unpublishCmsPage({
                pageId: parsedParams.data.pageId,
                reason: parsedBody.data.reason,
                actorUserId: auth.userId,
                now,
                onAudit: async (updated, previousStatus, tx) => {
                    await app.audit.record({
                        action: 'cms.page_unpublished',
                        actor: {
                            userId: auth.userId,
                            firebaseUid: auth.firebaseUid,
                            roles: auth.roles,
                        },
                        resourceType: 'cms_page',
                        resourceId: updated.id,
                        outcome: 'success',
                        requestId: request.id,
                        ipAddress: request.ip,
                        userAgent: request.headers['user-agent'],
                        occurredAt: now,
                        metadata: {
                            pageSlug: updated.slug,
                            previousStatus,
                        },
                    }, { tx, critical: requireCriticalAudit() });
                },
            });
            return reply.code(200).send({ page });
        }
        catch (err) {
            if (err instanceof CourseRepositoryError) {
                return sendError(request, reply, err.statusCode, err.code, err.message);
            }
            throw err;
        }
    });
    // GET /api/v1/admin/cms/pages/:pageId/versions
    app.get('/api/v1/admin/cms/pages/:pageId/versions', { preHandler: [requirePermission('cms.history.view')] }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.courseManagement.repo;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Website CMS database is not configured.');
        }
        const parsedParams = pageIdParamsSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid page ID.');
        }
        const versions = await repo.listCmsPageVersions(parsedParams.data.pageId);
        return reply.code(200).send({ versions });
    });
}
//# sourceMappingURL=adminCms.js.map