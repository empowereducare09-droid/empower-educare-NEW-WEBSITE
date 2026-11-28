import { requirePermission } from '../auth/rbac.js';
import { CrmRepositoryError } from '../crm/crmRepository.js';
import { adminUpdateAdmissionSchema, listAdmissionsQuerySchema, uuidParamSchema, } from '../crm/crmValidation.js';
function setNoStore(reply) {
    reply.header('Cache-Control', 'no-store');
    reply.header('Pragma', 'no-cache');
}
function sendError(request, reply, statusCode, code, message) {
    return reply.code(statusCode).send({
        error: { code, message, requestId: request.id },
    });
}
export async function adminAdmissionsRoutes(app) {
    // GET /api/v1/admin/admissions
    app.get('/api/v1/admin/admissions', { preHandler: [requirePermission('admissions.view')] }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.crm.repo;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Admissions database is unavailable.');
        }
        const parsed = listAdmissionsQuerySchema.safeParse(request.query);
        if (!parsed.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid query parameters.');
        }
        const result = await repo.listAdmissions(parsed.data);
        return reply.code(200).send(result);
    });
    // GET /api/v1/admin/admissions/:id
    app.get('/api/v1/admin/admissions/:id', { preHandler: [requirePermission('admissions.view')] }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.crm.repo;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Admissions database is unavailable.');
        }
        const parsedParams = uuidParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid admission ID.');
        }
        const admission = await repo.getAdmissionById(parsedParams.data.id);
        if (!admission) {
            return sendError(request, reply, 404, 'ADMISSION_NOT_FOUND', 'Admission record not found.');
        }
        return reply.code(200).send({ admission });
    });
    // PATCH /api/v1/admin/admissions/:id
    app.patch('/api/v1/admin/admissions/:id', {
        config: { rateLimit: app.auth.rateLimits.adminMutation },
        preHandler: [
            app.auth.requireExactAdminOrigin,
            app.auth.requireCsrfProtection,
            requirePermission('admissions.update'),
        ],
    }, async (request, reply) => {
        setNoStore(reply);
        const repo = app.crm.repo;
        const auth = request.adminAuth;
        if (!repo) {
            return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'Admissions database is unavailable.');
        }
        const parsedParams = uuidParamSchema.safeParse(request.params);
        if (!parsedParams.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid admission ID.');
        }
        const parsedBody = adminUpdateAdmissionSchema.safeParse(request.body);
        if (!parsedBody.success) {
            return sendError(request, reply, 400, 'VALIDATION_ERROR', parsedBody.error.issues[0]?.message ?? 'Invalid admission update payload.');
        }
        const now = app.auth.now();
        try {
            const admission = await repo.updateAdmission({
                admissionId: parsedParams.data.id,
                patch: parsedBody.data,
                now,
                onAudit: async (updated, tx) => {
                    await app.audit.record({
                        action: 'admission.updated',
                        actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                        resourceType: 'admission',
                        resourceId: updated.id,
                        outcome: 'success',
                        requestId: request.id,
                        ipAddress: request.ip,
                        userAgent: request.headers['user-agent'],
                        occurredAt: now,
                        metadata: {
                            admissionNumber: updated.admissionNumber,
                            admissionStatus: updated.admissionStatus,
                            digitalAccessStatus: updated.digitalAccessStatus,
                        },
                    }, { tx, critical: true });
                },
            });
            return reply.code(200).send({ admission });
        }
        catch (err) {
            if (err instanceof CrmRepositoryError) {
                return sendError(request, reply, err.statusCode, err.code, err.message);
            }
            throw err;
        }
    });
}
//# sourceMappingURL=adminAdmissions.js.map