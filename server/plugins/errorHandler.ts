import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import type { ServerEnv } from '../config/env.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — A1.1 CENTRALIZED ERROR HANDLER
 *
 * - Normalizes validation errors (400), client errors (4xx), not-found (404),
 *   and unexpected failures (500).
 * - Preserves `X-Request-Id` on all error responses.
 * - Never leaks stack traces, SQL errors, internal file paths, or raw request
 *   bodies in production responses.
 */

export interface ErrorHandlerPluginOptions {
  readonly env: ServerEnv;
}

interface SafeErrorResponse {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly requestId: string;
    readonly details?: readonly { readonly field: string; readonly message: string }[];
  };
}

function getSafePathname(rawUrl: string): string {
  const queryIdx = rawUrl.indexOf('?');
  return queryIdx === -1 ? rawUrl : rawUrl.slice(0, queryIdx);
}

async function errorHandlerPluginImpl(
  app: FastifyInstance,
  options: ErrorHandlerPluginOptions
): Promise<void> {
  const { env } = options;

  app.setNotFoundHandler((request, reply) => {
    reply.header('X-Request-Id', request.id);

    const payload: SafeErrorResponse = {
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource was not found.',
        requestId: request.id,
      },
    };

    return reply.code(404).send(payload);
  });

  app.setErrorHandler((error: FastifyError | Error, request, reply) => {
    reply.header('X-Request-Id', request.id);

    // Zod validation errors -> HTTP 400 with safe field-level descriptions only.
    if (error instanceof ZodError) {
      const details = error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : 'request',
        message: issue.message,
      }));

      request.log.warn(
        {
          requestId: request.id,
          method: request.method,
          path: getSafePathname(request.url),
          statusCode: 400,
          validationIssueCount: details.length,
        },
        'Request validation failed'
      );

      const payload: SafeErrorResponse = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed.',
          requestId: request.id,
          details,
        },
      };

      return reply.code(400).send(payload);
    }

    const fastifyErr = error as FastifyError;

    // Fastify schema validation errors -> HTTP 400.
    if (Array.isArray(fastifyErr.validation) && fastifyErr.validation.length > 0) {
      request.log.warn(
        {
          requestId: request.id,
          method: request.method,
          path: getSafePathname(request.url),
          statusCode: 400,
          validationIssueCount: fastifyErr.validation.length,
        },
        'Fastify request validation failed'
      );

      const payload: SafeErrorResponse = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed.',
          requestId: request.id,
        },
      };

      return reply.code(400).send(payload);
    }

    const rawStatus =
      typeof fastifyErr.statusCode === 'number' &&
      Number.isInteger(fastifyErr.statusCode) &&
      fastifyErr.statusCode >= 400 &&
      fastifyErr.statusCode <= 599
        ? fastifyErr.statusCode
        : 500;

    // Controlled 4xx client errors.
    if (rawStatus >= 400 && rawStatus < 500) {
      request.log.warn(
        {
          requestId: request.id,
          method: request.method,
          path: getSafePathname(request.url),
          statusCode: rawStatus,
          errorCode: fastifyErr.code ?? 'CLIENT_ERROR',
        },
        'Client request error'
      );

      const payload: SafeErrorResponse = {
        error: {
          code: fastifyErr.code ?? (rawStatus === 429 ? 'RATE_LIMITED' : 'CLIENT_ERROR'),
          message:
            rawStatus === 404
              ? 'The requested resource was not found.'
              : rawStatus === 429
                ? 'Too many requests. Please try again later.'
                : 'The request could not be processed.',
          requestId: request.id,
        },
      };

      return reply.code(rawStatus).send(payload);
    }

    // Unexpected 5xx errors: log structured diagnostics without logging raw request bodies.
    request.log.error(
      {
        requestId: request.id,
        method: request.method,
        path: getSafePathname(request.url),
        statusCode: rawStatus,
        errorName: error.name,
        errorCode: fastifyErr.code,
        // Retain stack trace in structured server logs only (never sent to HTTP clients).
        err: {
          name: error.name,
          message: error.message,
          stack: env.NODE_ENV === 'production' ? undefined : error.stack,
        },
      },
      'Unhandled server error'
    );

    const payload: SafeErrorResponse = {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
        requestId: request.id,
      },
    };

    return reply.code(500).send(payload);
  });
}

(errorHandlerPluginImpl as unknown as Record<symbol, boolean>)[
  Symbol.for('skip-override')
] = true;

export const errorHandlerPlugin = errorHandlerPluginImpl;
