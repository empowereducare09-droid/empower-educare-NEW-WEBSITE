import { z } from 'zod';
import { summarizeUserAgent } from '../auth/session.js';
import type { MasterAdminDb, MasterAdminTransaction } from '../db/client.js';
import {
  auditLogs,
  type AuditLogRecord,
  type AuditMetadataMap,
  type AuditOutcome,
} from '../db/schema/audit.js';
import {
  AUDIT_ACTIONS,
  AUDIT_METADATA_ALLOWLIST,
  AUDIT_OUTCOMES,
  AUDIT_RESOURCE_TYPES,
  PROHIBITED_METADATA_KEY_PATTERN,
  PROHIBITED_METADATA_VALUE_PATTERNS,
  type AuditAction,
  type AuditResourceType,
} from './eventCatalogue.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — APPEND-ONLY AUDIT SERVICE (PHASE A1.4)
 *
 * - Validates structured audit events via Zod before persistence.
 * - Enforces explicit per-action metadata allowlists and rejects secret-bearing keys/values.
 * - Inserts strictly via Drizzle ORM parameterized queries on the shared `app.db` pool
 *   (or caller-supplied transaction `tx` for transactional consistency on critical mutations).
 * - Exposes INSERT-only operations — NEVER provides update, delete, or truncate methods.
 * - Never logs full audit event payloads through Pino.
 * - Never exposes database or audit infrastructure internals to HTTP clients.
 */

export class AuditValidationError extends Error {
  readonly code = 'AUDIT_VALIDATION_ERROR';

  constructor(message: string) {
    super(message);
    this.name = 'AuditValidationError';
  }
}

export interface AuditActorInput {
  readonly userId?: string | null;
  readonly firebaseUid?: string | null;
  readonly roles?: readonly string[];
}

export interface AuditEventInput {
  readonly action: AuditAction;
  readonly actor?: AuditActorInput;
  readonly resourceType: AuditResourceType;
  readonly resourceId?: string | null;
  readonly outcome: AuditOutcome;
  readonly requestId?: string | null;
  readonly ipAddress?: string | null;
  readonly userAgent?: string | string[] | null;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly occurredAt?: Date;
}

export interface AuditRecordOptions {
  /**
   * Optional active Drizzle transaction so critical mutations and their required
   * audit log entries commit or roll back atomically together.
   */
  readonly tx?: MasterAdminTransaction;
  /**
   * When true, persistence failure throws so the caller (or enclosing transaction)
   * aborts/rolls back. When false (default for non-critical auth failure telemetry),
   * storage failure is caught cleanly without exposing DB internals to callers.
   */
  readonly critical?: boolean;
}

export interface AuditRecordResult {
  readonly recorded: boolean;
  readonly id?: string;
  readonly reason?: 'AUDIT_STORAGE_UNAVAILABLE' | 'AUDIT_WRITE_FAILED';
}

export interface SanitizedAuditEntry {
  readonly occurredAt: Date;
  readonly actorUserId: string | null;
  readonly actorFirebaseUid: string | null;
  readonly actorRoleSnapshot: string[];
  readonly action: AuditAction;
  readonly resourceType: AuditResourceType;
  readonly resourceId: string | null;
  readonly outcome: AuditOutcome;
  readonly requestId: string | null;
  readonly ipAddress: string | null;
  readonly userAgent: string | null;
  readonly metadata: AuditMetadataMap;
}

export interface AuditRepository {
  insert(
    entry: SanitizedAuditEntry,
    tx?: MasterAdminTransaction
  ): Promise<{ readonly id: string }>;
}

export interface MinimalDiagnosticLogger {
  warn(obj: Record<string, unknown>, msg: string): void;
  error(obj: Record<string, unknown>, msg: string): void;
}

export interface AuditService {
  readonly isConfigured: boolean;
  readonly captureIpAddress: boolean;
  record(
    input: AuditEventInput,
    options?: AuditRecordOptions
  ): Promise<AuditRecordResult>;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_IP_PATTERN = /^[0-9a-fA-F:.]{3,64}$/;

const auditEventBaseSchema = z.object({
  action: z.enum(AUDIT_ACTIONS),
  resourceType: z.enum(AUDIT_RESOURCE_TYPES),
  resourceId: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .nullable()
    .optional(),
  outcome: z.enum(AUDIT_OUTCOMES),
  requestId: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .nullable()
    .optional(),
  actor: z
    .object({
      userId: z
        .string()
        .trim()
        .regex(UUID_PATTERN, 'actor.userId must be a valid UUID')
        .nullable()
        .optional(),
      firebaseUid: z
        .string()
        .trim()
        .min(1)
        .max(128)
        .nullable()
        .optional(),
      roles: z
        .array(
          z
            .string()
            .trim()
            .min(1)
            .max(64)
            .regex(/^[A-Z0-9_]+$/)
        )
        .max(20)
        .optional(),
    })
    .optional(),
});

function sanitizeIpAddress(rawIp: string | null | undefined): string | null {
  if (!rawIp) return null;
  const trimmed = rawIp.trim();
  if (!trimmed || !SAFE_IP_PATTERN.test(trimmed)) {
    return null;
  }
  return trimmed.slice(0, 64);
}

/**
 * Validates and builds a strictly allowlisted flat scalar metadata object.
 * Rejects unknown keys, nested objects/arrays, prohibited secret key names, and
 * secret-like string values.
 */
export function validateAuditMetadata(
  action: AuditAction,
  rawMetadata: Readonly<Record<string, unknown>> | undefined
): AuditMetadataMap {
  if (!rawMetadata) {
    return {};
  }

  const allowedKeys = AUDIT_METADATA_ALLOWLIST[action];
  const sanitized: AuditMetadataMap = {};

  for (const [key, value] of Object.entries(rawMetadata)) {
    if (PROHIBITED_METADATA_KEY_PATTERN.test(key)) {
      throw new AuditValidationError(
        `Prohibited secret-bearing audit metadata key rejected: ${key}`
      );
    }

    if (!allowedKeys.has(key)) {
      throw new AuditValidationError(
        `Audit metadata key "${key}" is not allowlisted for action "${action}"`
      );
    }

    if (value === undefined) {
      continue;
    }

    if (value === null || typeof value === 'boolean') {
      sanitized[key] = value;
      continue;
    }

    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw new AuditValidationError(
          `Audit metadata key "${key}" must be a finite number`
        );
      }
      sanitized[key] = value;
      continue;
    }

    if (typeof value === 'string') {
      const cleaned = value
        .replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ')
        .trim()
        .slice(0, 160);

      for (const forbiddenPattern of PROHIBITED_METADATA_VALUE_PATTERNS) {
        if (forbiddenPattern.test(cleaned)) {
          throw new AuditValidationError(
            `Prohibited secret-like value rejected in audit metadata key "${key}"`
          );
        }
      }

      sanitized[key] = cleaned;
      continue;
    }

    throw new AuditValidationError(
      `Audit metadata key "${key}" must be a scalar value (nested objects/arrays are prohibited)`
    );
  }

  return sanitized;
}

/**
 * Validates and normalizes an `AuditEventInput` into a safe `SanitizedAuditEntry`.
 */
export function prepareAuditEntry(
  input: AuditEventInput,
  options: { readonly captureIpAddress: boolean }
): SanitizedAuditEntry {
  const parsed = auditEventBaseSchema.safeParse({
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    outcome: input.outcome,
    requestId: input.requestId ?? null,
    actor: input.actor,
  });

  if (!parsed.success) {
    const issueSummary = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'event'}: ${i.message}`)
      .join('; ');
    throw new AuditValidationError(`Invalid audit event: ${issueSummary}`);
  }

  const metadata = validateAuditMetadata(parsed.data.action, input.metadata);
  const sortedRoles = [...new Set(parsed.data.actor?.roles ?? [])].sort();

  return {
    occurredAt: input.occurredAt ?? new Date(),
    actorUserId: parsed.data.actor?.userId ?? null,
    actorFirebaseUid: parsed.data.actor?.firebaseUid ?? null,
    actorRoleSnapshot: sortedRoles,
    action: parsed.data.action,
    resourceType: parsed.data.resourceType,
    resourceId: parsed.data.resourceId ?? null,
    outcome: parsed.data.outcome,
    requestId: parsed.data.requestId ?? null,
    ipAddress: options.captureIpAddress
      ? sanitizeIpAddress(input.ipAddress)
      : null,
    userAgent: summarizeUserAgent(input.userAgent ?? undefined),
    metadata,
  };
}

/**
 * Append-only Drizzle ORM audit repository using the existing shared PostgreSQL pool
 * or a caller-provided transaction (`tx`). Exposes INSERT only.
 */
export function createDrizzleAuditRepository(
  db: MasterAdminDb
): AuditRepository {
  return {
    async insert(
      entry: SanitizedAuditEntry,
      tx?: MasterAdminTransaction
    ): Promise<{ readonly id: string }> {
      const executor = tx ?? db;
      const [inserted] = await executor
        .insert(auditLogs)
        .values({
          occurredAt: entry.occurredAt,
          actorUserId: entry.actorUserId,
          actorFirebaseUid: entry.actorFirebaseUid,
          actorRoleSnapshot: entry.actorRoleSnapshot,
          action: entry.action,
          resourceType: entry.resourceType,
          resourceId: entry.resourceId,
          outcome: entry.outcome,
          requestId: entry.requestId,
          ipAddress: entry.ipAddress,
          userAgent: entry.userAgent,
          metadata: entry.metadata,
        })
        .returning({ id: auditLogs.id });

      if (!inserted) {
        throw new Error('Failed to persist audit log entry.');
      }

      return { id: inserted.id };
    },
  };
}

/**
 * Creates a reusable `AuditService` instance.
 */
export function createAuditService(options: {
  readonly repo: AuditRepository | null;
  readonly captureIpAddress: boolean;
  readonly logger?: MinimalDiagnosticLogger;
}): AuditService {
  const { repo, captureIpAddress, logger } = options;

  return Object.freeze({
    isConfigured: repo !== null,
    captureIpAddress,

    async record(
      input: AuditEventInput,
      recordOptions?: AuditRecordOptions
    ): Promise<AuditRecordResult> {
      // Always validate structure and allowlist first (catches programming bugs deterministically).
      const sanitized = prepareAuditEntry(input, { captureIpAddress });
      const isCritical = recordOptions?.critical === true;

      if (!repo) {
        if (isCritical) {
          throw new Error(
            'Audit storage is unavailable for a critical administrative operation.'
          );
        }
        logger?.warn(
          {
            event: 'audit.storage_unavailable',
            action: sanitized.action,
            requestId: sanitized.requestId,
          },
          'Skipping non-critical audit telemetry because audit storage is unconfigured'
        );
        return { recorded: false, reason: 'AUDIT_STORAGE_UNAVAILABLE' };
      }

      try {
        const created = await repo.insert(sanitized, recordOptions?.tx);
        return { recorded: true, id: created.id };
      } catch (err) {
        // Log minimal safe failure diagnostics only — never log full audit payload or DB credentials.
        logger?.error(
          {
            event: 'audit.write_failed',
            action: sanitized.action,
            critical: isCritical,
            requestId: sanitized.requestId,
            errorName: err instanceof Error ? err.name : 'UnknownError',
          },
          'Failed to persist audit log record'
        );

        if (isCritical) {
          throw err;
        }

        return { recorded: false, reason: 'AUDIT_WRITE_FAILED' };
      }
    },
  });
}

export type { AuditLogRecord };
