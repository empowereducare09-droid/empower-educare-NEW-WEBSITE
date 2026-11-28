import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AUDIT_ACTIONS,
  AUDIT_OUTCOMES,
  AUDIT_RESOURCE_TYPES,
} from '../audit/eventCatalogue.js';
import { requireAnyPermission } from '../auth/rbac.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — READ-ONLY AUDIT LOGS ROUTES (PHASE A1.5)
 *
 * Endpoints (STRICTLY READ-ONLY — NO PUT, PATCH, OR DELETE):
 * - GET /api/v1/admin/audit-logs
 * - GET /api/v1/admin/audit-logs/meta/filters
 * - GET /api/v1/admin/audit-logs/:auditId
 *
 * SECURITY & IMMUTABILITY GUARANTEES:
 * - Permission-protected via `admins.view` or `settings.view`.
 * - Enforces append-only immutability: zero application endpoints exist to edit,
 *   delete, clear, or truncate audit log history.
 * - Never exposes passwords, tokens, session hashes, MFA secrets, recovery codes,
 *   or unnecessary personal data.
 */

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const auditIdParamsSchema = z.object({
  auditId: z.string().trim().regex(UUID_REGEX, 'Invalid audit event ID.'),
});

const listAuditLogsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  action: z.enum(AUDIT_ACTIONS).optional(),
  resourceType: z.enum(AUDIT_RESOURCE_TYPES).optional(),
  outcome: z.enum(AUDIT_OUTCOMES).optional(),
  actorUserId: z
    .string()
    .trim()
    .regex(UUID_REGEX, 'Invalid actor user ID.')
    .optional(),
  dateFrom: z.string().datetime({ offset: true }).optional(),
  dateTo: z.string().datetime({ offset: true }).optional(),
  search: z.string().trim().max(120).optional(),
});

function setNoStoreHeaders(reply: FastifyReply): void {
  reply.header('Cache-Control', 'no-store');
  reply.header('Pragma', 'no-cache');
}

function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  statusCode: 400 | 404 | 503,
  code: string,
  message: string
) {
  setNoStoreHeaders(reply);
  return reply.code(statusCode).send({
    error: {
      code,
      message,
      requestId: request.id,
    },
  });
}

export async function adminAuditLogsRoutes(
  app: FastifyInstance
): Promise<void> {
  const auditViewGuard = requireAnyPermission(['admins.view', 'settings.view']);

  /**
   * GET /api/v1/admin/audit-logs/meta/filters
   * Returns authoritative filter options from the central event catalogue.
   */
  app.get(
    '/api/v1/admin/audit-logs/meta/filters',
    {
      preHandler: [auditViewGuard],
    },
    async (_request, reply) => {
      setNoStoreHeaders(reply);
      return reply.code(200).send({
        actions: [...AUDIT_ACTIONS],
        resourceTypes: [...AUDIT_RESOURCE_TYPES],
        outcomes: [...AUDIT_OUTCOMES],
        immutable: true,
      });
    }
  );

  /**
   * GET /api/v1/admin/audit-logs
   */
  app.get(
    '/api/v1/admin/audit-logs',
    {
      preHandler: [auditViewGuard],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const repo = app.adminManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Audit log service is currently unavailable.'
        );
      }

      const parsed = listAuditLogsQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? 'Invalid audit log filter parameters.'
        );
      }

      const dateFrom = parsed.data.dateFrom
        ? new Date(parsed.data.dateFrom)
        : undefined;
      const dateTo = parsed.data.dateTo
        ? new Date(parsed.data.dateTo)
        : undefined;

      if (dateFrom && dateTo && dateFrom.getTime() > dateTo.getTime()) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'dateFrom must be earlier than or equal to dateTo.'
        );
      }

      const result = await repo.listAuditLogs({
        page: parsed.data.page,
        pageSize: parsed.data.pageSize,
        action: parsed.data.action,
        resourceType: parsed.data.resourceType,
        outcome: parsed.data.outcome,
        actorUserId: parsed.data.actorUserId,
        dateFrom,
        dateTo,
        search: parsed.data.search || undefined,
      });

      return reply.code(200).send({
        ...result,
        immutable: true,
      });
    }
  );

  /**
   * GET /api/v1/admin/audit-logs/:auditId
   */
  app.get(
    '/api/v1/admin/audit-logs/:auditId',
    {
      preHandler: [auditViewGuard],
    },
    async (request, reply) => {
      setNoStoreHeaders(reply);

      const repo = app.adminManagement.repo;
      if (!repo) {
        return sendError(
          request,
          reply,
          503,
          'SERVICE_UNAVAILABLE',
          'Audit log service is currently unavailable.'
        );
      }

      const parsed = auditIdParamsSchema.safeParse(request.params);
      if (!parsed.success) {
        return sendError(
          request,
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid audit event ID.'
        );
      }

      const event = await repo.getAuditLogById(parsed.data.auditId);
      if (!event) {
        return sendError(
          request,
          reply,
          404,
          'AUDIT_LOG_NOT_FOUND',
          'Audit event was not found.'
        );
      }

      return reply.code(200).send({
        event,
        immutable: true,
      });
    }
  );
}
