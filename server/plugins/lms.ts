import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ServerEnv } from '../config/env.js';
import {
  createDrizzleLmsRepository,
  type LmsRepository,
} from '../lms/lmsRepository.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — PHASE 6.0 STUDENT LMS PLUGIN
 *
 * Decorates `app.lms` with:
 * - `repo`: Drizzle PostgreSQL or injected in-memory `LmsRepository`
 * - `resolveStudentContext`: Strict server-side student identity resolver
 *
 * Security boundaries for Student Portal context resolution:
 * 1. If a test harness injects `studentContextResolver`, invoke it first.
 * 2. Production & Staging primary path: Verify `Authorization: Bearer <Firebase ID Token>`
 *    server-side via `app.auth.firebaseVerifier.verifyIdToken`, require a verified email,
 *    and resolve the matching student profile from PostgreSQL / repository.
 * 3. Strictly local-dev ONLY (`APP_ENV === 'local' && NODE_ENV === 'development'`):
 *    allows an explicit `x-dev-student-code` header for local preview workflows.
 *    Never active in production, staging, or automated test runs unless explicitly injected.
 */

export interface AuthenticatedStudentContext {
  readonly studentId: string;
  readonly studentCode: string;
  readonly fullName: string;
  readonly email: string | null;
  readonly firebaseUid: string | null;
  readonly authMethod: 'firebase' | 'injected_test' | 'local_dev_preview';
}

export type StudentContextResolver = (
  request: FastifyRequest
) => Promise<AuthenticatedStudentContext | null>;

export interface LmsServices {
  readonly repo: LmsRepository | null;
  resolveStudentContext(
    request: FastifyRequest
  ): Promise<AuthenticatedStudentContext | null>;
}

export interface LmsPluginOptions {
  readonly env: ServerEnv;
  readonly lmsRepository?: LmsRepository | null;
  /** Optional injected resolver for deterministic unit tests (never exposed as HTTP bypass). */
  readonly studentContextResolver?: StudentContextResolver;
}

declare module 'fastify' {
  interface FastifyInstance {
    readonly lms: LmsServices;
  }

  interface FastifyRequest {
    studentAuth: AuthenticatedStudentContext | null;
  }
}

function extractBearerToken(request: FastifyRequest): string | null {
  const raw = request.headers.authorization;
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

async function lmsPluginImpl(
  app: FastifyInstance,
  options: LmsPluginOptions
): Promise<void> {
  const { env } = options;

  const repo: LmsRepository | null =
    options.lmsRepository !== undefined
      ? options.lmsRepository
      : app.db.orm
        ? createDrizzleLmsRepository(app.db.orm)
        : null;

  app.decorateRequest('studentAuth', null);

  const resolveStudentContext = async (
    request: FastifyRequest
  ): Promise<AuthenticatedStudentContext | null> => {
    if (options.studentContextResolver) {
      const injected = await options.studentContextResolver(request);
      if (injected) return injected;
    }

    if (!repo) return null;

    // 1. Primary path (all environments): Verified Firebase ID Token via Bearer header
    const bearerToken = extractBearerToken(request);
    if (bearerToken) {
      try {
        const verified =
          await app.auth.firebaseVerifier.verifyIdToken(bearerToken);
        if (!verified.email || !verified.emailVerified) {
          return null;
        }
        const student = await repo.findStudentByEmail(verified.email);
        if (!student) return null;
        return {
          studentId: student.studentId,
          studentCode: student.studentCode,
          fullName: student.fullName,
          email: student.email,
          firebaseUid: verified.uid,
          authMethod: 'firebase',
        };
      } catch {
        return null;
      }
    }

    // 2. Local development preview ONLY (explicitly disabled in production, staging, and test)
    if (env.APP_ENV === 'local' && env.NODE_ENV === 'development') {
      const devHeader = request.headers['x-dev-student-code'];
      const rawCode = Array.isArray(devHeader) ? devHeader[0] : devHeader;
      if (rawCode && /^[A-Z0-9-]{3,32}$/i.test(rawCode.trim())) {
        const student = await repo.findStudentByCode(rawCode.trim());
        if (student) {
          return {
            studentId: student.studentId,
            studentCode: student.studentCode,
            fullName: student.fullName,
            email: student.email,
            firebaseUid: null,
            authMethod: 'local_dev_preview',
          };
        }
      }
    }

    return null;
  };

  app.decorate(
    'lms',
    Object.freeze({
      repo,
      resolveStudentContext,
    })
  );
}

(lmsPluginImpl as unknown as Record<symbol, boolean>)[
  Symbol.for('skip-override')
] = true;

export const lmsPlugin = lmsPluginImpl;
