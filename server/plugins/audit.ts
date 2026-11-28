import type { FastifyInstance } from 'fastify';
import {
  createAuditService,
  createDrizzleAuditRepository,
  type AuditRepository,
  type AuditService,
} from '../audit/auditService.js';
import type { ServerEnv } from '../config/env.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — FASTIFY AUDIT PLUGIN (PHASE A1.4)
 *
 * Decorates `app.audit` with an append-only `AuditService` reusing the existing
 * shared PostgreSQL connection pool (`app.db.orm`) — never creates a separate pool.
 * Supports dependency injection of `auditRepository` for deterministic unit tests.
 */

export interface AuditPluginOptions {
  readonly env: ServerEnv;
  /** Optional injected audit repository for deterministic unit tests. */
  readonly auditRepository?: AuditRepository | null;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly audit: AuditService;
  }
}

function hasDrizzleInsert(orm: unknown): boolean {
  return (
    typeof orm === 'object' &&
    orm !== null &&
    'insert' in orm &&
    typeof (orm as { insert?: unknown }).insert === 'function'
  );
}

async function auditPluginImpl(
  app: FastifyInstance,
  options: AuditPluginOptions
): Promise<void> {
  const { env } = options;

  let repo: AuditRepository | null = null;
  if (options.auditRepository !== undefined) {
    repo = options.auditRepository;
  } else if (app.db.orm && hasDrizzleInsert(app.db.orm)) {
    repo = createDrizzleAuditRepository(app.db.orm);
  }

  const service = createAuditService({
    repo,
    captureIpAddress: env.AUDIT_LOG_CAPTURE_IP,
    logger: {
      warn(obj, msg) {
        app.log.warn(obj, msg);
      },
      error(obj, msg) {
        app.log.error(obj, msg);
      },
    },
  });

  app.decorate('audit', service);
}

(auditPluginImpl as unknown as Record<symbol, boolean>)[
  Symbol.for('skip-override')
] = true;

export const auditPlugin = auditPluginImpl;
