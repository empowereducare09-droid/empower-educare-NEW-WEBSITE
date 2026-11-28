import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { requirePermission } from '../auth/rbac.js';
import { CrmRepositoryError } from '../crm/crmRepository.js';
import {
  adminAssignLeadSchema,
  adminConvertLeadSchema,
  adminCreateLeadSchema,
  adminDuplicateLeadCheckQuerySchema,
  adminLeadStatusTransitionSchema,
  adminLogFollowUpSchema,
  adminUpdateLeadSchema,
  listCrmLeadsQuerySchema,
  uuidParamSchema,
} from '../crm/crmValidation.js';

function setNoStore(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 403 | 404 | 409 | 503,
  code: string,
  message: string
) {
  return reply.code(statusCode).send({
    error: { code, message, requestId: request.id },
  });
}

export async function adminCrmRoutes(app: FastifyInstance): Promise<void> {
  // GET /api/v1/admin/crm/kpis
  app.get(
    '/api/v1/admin/crm/kpis',
    { preHandler: [requirePermission('crm.leads.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const kpis = await repo.getDashboardKpis(request.adminAuth!.userId, app.auth.now());
      return reply.code(200).send({ kpis });
    }
  );

  // GET /api/v1/admin/crm/counselors
  app.get(
    '/api/v1/admin/crm/counselors',
    { preHandler: [requirePermission('crm.leads.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const counselors = await repo.listCounselors();
      return reply.code(200).send({ counselors });
    }
  );

  // GET /api/v1/admin/crm/leads
  app.get(
    '/api/v1/admin/crm/leads',
    { preHandler: [requirePermission('crm.leads.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const parsed = listCrmLeadsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid query parameters.'
        );
      }
      const result = await repo.listLeads({
        ...parsed.data,
        actorUserId: request.adminAuth!.userId,
        now: app.auth.now(),
      });
      return reply.code(200).send(result);
    }
  );

  // POST /api/v1/admin/crm/leads
  app.post(
    '/api/v1/admin/crm/leads',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('crm.leads.create'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const parsed = adminCreateLeadSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid lead payload.'
        );
      }

      const now = app.auth.now();
      const { lead } = await repo.createLead(
        {
          fullName: parsed.data.fullName,
          mobile: parsed.data.mobile,
          email: parsed.data.email,
          cityOrArea: parsed.data.cityOrArea,
          qualification: parsed.data.qualification,
          organizationName: parsed.data.organizationName,
          courseSlug: parsed.data.courseSlug,
          courseTitle: parsed.data.courseTitle,
          learningMode: parsed.data.learningMode,
          source: parsed.data.source,
          sourceDetail: parsed.data.sourceDetail,
          utmSource: null,
          utmMedium: null,
          utmCampaign: null,
          priority: parsed.data.priority,
          temperature: parsed.data.temperature,
          assignedCounselorId: parsed.data.assignedCounselorId ?? auth.userId,
          nextFollowUpAt: parsed.data.nextFollowUpAt,
          nextAction: parsed.data.nextAction,
          message: parsed.data.message,
          remarks: parsed.data.remarks,
          createdByUserId: auth.userId,
          now,
        },
        async (created, tx) => {
          await app.audit.record(
            {
              action: 'crm.lead_created',
              actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
              resourceType: 'crm_lead',
              resourceId: created.id,
              outcome: 'success',
              requestId: request.id,
              ipAddress: request.ip,
              userAgent: request.headers['user-agent'],
              occurredAt: now,
              metadata: {
                leadRef: created.leadRef,
                source: created.source,
                priority: created.priority,
                temperature: created.temperature,
                channel: 'admin_manual',
              },
            },
            { tx, critical: true }
          );
        }
      );

      return reply.code(201).send({ lead });
    }
  );

  // GET /api/v1/admin/crm/leads/duplicates
  app.get(
    '/api/v1/admin/crm/leads/duplicates',
    { preHandler: [requirePermission('crm.leads.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const parsed = adminDuplicateLeadCheckQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid duplicate check query.'
        );
      }
      const matches = await repo.findPotentialDuplicates(parsed.data);
      return reply.code(200).send({ matches });
    }
  );

  // GET /api/v1/admin/crm/leads/:id
  app.get(
    '/api/v1/admin/crm/leads/:id',
    { preHandler: [requirePermission('crm.leads.view')] },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const parsedParams = uuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid lead ID.');
      }
      const lead = await repo.getLeadDetail(parsedParams.data.id);
      if (!lead) {
        return sendError(request, reply, 404, 'LEAD_NOT_FOUND', 'CRM lead not found.');
      }
      return reply.code(200).send({ lead });
    }
  );

  // PATCH /api/v1/admin/crm/leads/:id
  app.patch(
    '/api/v1/admin/crm/leads/:id',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('crm.leads.update'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const parsedParams = uuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid lead ID.');
      }
      const parsedBody = adminUpdateLeadSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid lead update payload.'
        );
      }
      const now = app.auth.now();
      try {
        const lead = await repo.updateLead({
          leadId: parsedParams.data.id,
          patch: parsedBody.data,
          now,
          onAudit: async (updated, tx) => {
            await app.audit.record(
              {
                action: 'crm.lead_updated',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'crm_lead',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  leadRef: updated.leadRef,
                  changedFields: Object.keys(parsedBody.data).join(','),
                  priority: updated.priority,
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(200).send({ lead });
      } catch (err) {
        if (err instanceof CrmRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/crm/leads/:id/assign
  app.post(
    '/api/v1/admin/crm/leads/:id/assign',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('crm.leads.assign'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const parsedParams = uuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid lead ID.');
      }
      const parsedBody = adminAssignLeadSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid counselor assignment payload.'
        );
      }
      const now = app.auth.now();
      try {
        const lead = await repo.assignLead({
          leadId: parsedParams.data.id,
          counselorUserId: parsedBody.data.counselorUserId,
          now,
          onAudit: async (updated, prevCounselorId, tx) => {
            await app.audit.record(
              {
                action: 'crm.lead_assigned',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'crm_lead',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  leadRef: updated.leadRef,
                  previousCounselorId: prevCounselorId ?? 'unassigned',
                  newCounselorId: updated.assignedCounselorId ?? 'unassigned',
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(200).send({ lead });
      } catch (err) {
        if (err instanceof CrmRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/crm/leads/:id/status
  app.post(
    '/api/v1/admin/crm/leads/:id/status',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('crm.leads.update'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const parsedParams = uuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid lead ID.');
      }
      const parsedBody = adminLeadStatusTransitionSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid status transition payload.'
        );
      }
      const now = app.auth.now();
      try {
        const lead = await repo.transitionLeadStatus({
          leadId: parsedParams.data.id,
          nextStatus: parsedBody.data.nextStatus,
          reason: parsedBody.data.reason,
          nextFollowUpAt: parsedBody.data.nextFollowUpAt,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, previousStatus, tx) => {
            await app.audit.record(
              {
                action: 'crm.lead_status_changed',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'crm_lead',
                resourceId: updated.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  leadRef: updated.leadRef,
                  previousStatus,
                  nextStatus: updated.status,
                  reasonProvided: Boolean(parsedBody.data.reason),
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(200).send({ lead });
      } catch (err) {
        if (err instanceof CrmRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/crm/leads/:id/followups
  app.post(
    '/api/v1/admin/crm/leads/:id/followups',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('crm.followups.manage'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const parsedParams = uuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid lead ID.');
      }
      const parsedBody = adminLogFollowUpSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid follow-up payload.'
        );
      }
      const now = app.auth.now();
      try {
        const result = await repo.logFollowUp({
          leadId: parsedParams.data.id,
          channel: parsedBody.data.channel,
          summary: parsedBody.data.summary,
          outcome: parsedBody.data.outcome,
          nextFollowUpAt: parsedBody.data.nextFollowUpAt,
          nextAction: parsedBody.data.nextAction,
          actorUserId: auth.userId,
          now,
          onAudit: async (updated, followUp, tx) => {
            await app.audit.record(
              {
                action: 'crm.followup_logged',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'crm_followup',
                resourceId: followUp.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  leadRef: updated.leadRef,
                  channel: followUp.channel,
                  outcome: followUp.outcome ?? 'logged',
                  hasNextFollowUp: Boolean(followUp.nextFollowUpAt),
                },
              },
              { tx, critical: true }
            );
          },
        });
        return reply.code(201).send(result);
      } catch (err) {
        if (err instanceof CrmRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );

  // POST /api/v1/admin/crm/leads/:id/convert
  app.post(
    '/api/v1/admin/crm/leads/:id/convert',
    {
      config: { rateLimit: app.auth.rateLimits.adminMutation },
      preHandler: [
        app.auth.requireExactAdminOrigin,
        app.auth.requireCsrfProtection,
        requirePermission('crm.leads.convert'),
      ],
    },
    async (request, reply) => {
      setNoStore(reply);
      const repo = app.crm.repo;
      const auth = request.adminAuth!;
      if (!repo) {
        return sendError(request, reply, 503, 'SERVICE_UNAVAILABLE', 'CRM database is unavailable.');
      }
      const parsedParams = uuidParamSchema.safeParse(request.params);
      if (!parsedParams.success) {
        return sendError(request, reply, 400, 'VALIDATION_ERROR', 'Invalid lead ID.');
      }
      const parsedBody = adminConvertLeadSchema.safeParse(request.body);
      if (!parsedBody.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsedBody.error.issues[0]?.message ?? 'Invalid admission conversion payload.'
        );
      }
      const now = app.auth.now();
      try {
        const result = await repo.convertLeadToAdmission(
          {
            leadId: parsedParams.data.id,
            ...parsedBody.data,
            actorUserId: auth.userId,
            now,
          },
          async (admission, lead, tx) => {
            await app.audit.record(
              {
                action: 'crm.lead_converted',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'crm_lead',
                resourceId: lead.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  leadRef: lead.leadRef,
                  admissionNumber: admission.admissionNumber,
                  studentCode: admission.studentCode,
                  courseSlug: admission.courseSlug,
                },
              },
              { tx, critical: true }
            );
            await app.audit.record(
              {
                action: 'admission.created',
                actor: { userId: auth.userId, firebaseUid: auth.firebaseUid, roles: auth.roles },
                resourceType: 'admission',
                resourceId: admission.id,
                outcome: 'success',
                requestId: request.id,
                ipAddress: request.ip,
                userAgent: request.headers['user-agent'],
                occurredAt: now,
                metadata: {
                  admissionNumber: admission.admissionNumber,
                  studentCode: admission.studentCode,
                  courseSlug: admission.courseSlug,
                  learningMode: admission.learningMode,
                },
              },
              { tx, critical: true }
            );
          }
        );
        return reply.code(201).send(result);
      } catch (err) {
        if (err instanceof CrmRepositoryError) {
          return sendError(request, reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }
    }
  );
}
