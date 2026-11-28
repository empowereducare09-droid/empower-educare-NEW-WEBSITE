import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';
import { EnvValidationError, parseEnv, type ServerEnv } from '../config/env.js';
import type { DatabaseClient } from '../db/client.js';

const TEST_ENV: ServerEnv = parseEnv({
  NODE_ENV: 'test',
  APP_ENV: 'local',
  API_PORT: '4000',
  API_HOST: '127.0.0.1',
  LOG_LEVEL: 'silent',
  CORS_ADMIN_ORIGIN: 'https://admin-test.example',
  CORS_PUBLIC_ORIGIN: 'https://public-test.example',
});

const PROD_TEST_ENV: ServerEnv = parseEnv({
  NODE_ENV: 'production',
  APP_ENV: 'production',
  API_PORT: '4000',
  API_HOST: '0.0.0.0',
  LOG_LEVEL: 'silent',
  CORS_ADMIN_ORIGIN: 'https://admin-prod.example',
  CORS_PUBLIC_ORIGIN: 'https://public-prod.example',
  DATABASE_URL: 'postgresql://test_user:test_pass@db.internal:5432/empower_master_admin',
  DATABASE_SSL_MODE: 'verify-full',
  DATABASE_POOL_MAX: '10',
  DATABASE_IDLE_TIMEOUT_MS: '30000',
  DATABASE_CONNECTION_TIMEOUT_MS: '5000',
  DATABASE_STATEMENT_TIMEOUT_MS: '10000',
  FIREBASE_PROJECT_ID: 'empower-educare-prod-test',
  MFA_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
});

function createHealthyDbStub(): DatabaseClient {
  return {
    pool: {} as DatabaseClient['pool'],
    db: {} as DatabaseClient['db'],
    async checkHealth() {
      return { ok: true, latencyMs: 1 };
    },
    async withTransaction(fn) {
      return fn({} as Parameters<Parameters<DatabaseClient['withTransaction']>[0]>[0]);
    },
    async close() {
      return undefined;
    },
  };
}

describe('Admin A1.1 Backend Foundation', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) {
        await app.close();
      }
    }
  });

  async function createTestApp(
    env: ServerEnv = TEST_ENV,
    databaseClient: DatabaseClient | null = createHealthyDbStub()
  ): Promise<FastifyInstance> {
    const app = await buildApp({ env, databaseClient });
    appsToClose.push(app);
    return app;
  }

  it('1. initializes the Fastify application factory cleanly without listening on a port', async () => {
    const app = await createTestApp();
    await app.ready();

    expect(app.server.listening).toBe(false);
  });

  it('2. returns HTTP 200 for GET /health/live with no secret or env leakage', async () => {
    const app = await createTestApp(TEST_ENV, null);

    const response = await app.inject({
      method: 'GET',
      url: '/health/live',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.status).toBe('ok');
    expect(body.check).toBe('live');
    expect(body.service).toBe('empower-educare-master-admin-api');
    expect(typeof body.timestamp).toBe('string');
    expect(body).not.toHaveProperty('env');
    expect(body).not.toHaveProperty('CORS_ADMIN_ORIGIN');
    expect(body).not.toHaveProperty('DATABASE_URL');
  });

  it('3. returns HTTP 200 for GET /health/ready when PostgreSQL health check succeeds', async () => {
    const app = await createTestApp(TEST_ENV, createHealthyDbStub());

    const response = await app.inject({
      method: 'GET',
      url: '/health/ready',
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.status).toBe('ready');
    expect(body.check).toBe('ready');
    expect(body.checks).toEqual({
      application: 'ok',
      database: 'ok',
    });
  });

  it('4. sets baseline HTTP security headers via @fastify/helmet', async () => {
    const app = await createTestApp(PROD_TEST_ENV);

    const response = await app.inject({
      method: 'GET',
      url: '/health/live',
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
    expect(response.headers['strict-transport-security']).toContain('max-age=31536000');
  });

  it('5. grants exact CORS headers to an allowed origin', async () => {
    const app = await createTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/health/live',
      headers: {
        origin: TEST_ENV.CORS_ADMIN_ORIGIN,
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe(TEST_ENV.CORS_ADMIN_ORIGIN);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
    expect(response.headers['access-control-expose-headers']).toContain('X-Request-Id');
  });

  it('6. denies CORS access headers to an untrusted origin', async () => {
    const app = await createTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/health/live',
      headers: {
        origin: 'https://untrusted-attacker.example',
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('7. returns X-Request-Id on every response and preserves valid caller correlation IDs', async () => {
    const app = await createTestApp();

    const generatedRes = await app.inject({
      method: 'GET',
      url: '/health/live',
    });
    expect(typeof generatedRes.headers['x-request-id']).toBe('string');
    expect(String(generatedRes.headers['x-request-id']).length).toBeGreaterThanOrEqual(8);

    const callerId = 'req-trace-2026-abcd1234';
    const preservedRes = await app.inject({
      method: 'GET',
      url: '/health/ready',
      headers: {
        'x-request-id': callerId,
      },
    });
    expect(preservedRes.headers['x-request-id']).toBe(callerId);

    // Malformed / injection-like header values must be replaced with a fresh UUID.
    const sanitizedRes = await app.inject({
      method: 'GET',
      url: '/health/live',
      headers: {
        'x-request-id': 'bad id with spaces / <script>',
      },
    });
    expect(sanitizedRes.headers['x-request-id']).not.toBe('bad id with spaces / <script>');
    expect(String(sanitizedRes.headers['x-request-id']).length).toBeGreaterThanOrEqual(8);
  });

  it('8. returns a safe structured 404 response with X-Request-Id for unknown routes', async () => {
    const app = await createTestApp();

    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/does-not-exist',
    });

    expect(response.statusCode).toBe(404);
    expect(typeof response.headers['x-request-id']).toBe('string');
    const body = response.json();
    expect(body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource was not found.',
        requestId: response.headers['x-request-id'],
      },
    });
  });

  it('9. hides stack traces and internal error details on unexpected 500 errors in production mode', async () => {
    const app = await createTestApp(PROD_TEST_ENV);

    // Register a test-only route on this isolated Fastify instance to trigger an unexpected failure.
    app.get('/__test/boom', async () => {
      throw new Error('Sensitive internal failure detail /var/secret/db.sql');
    });

    const response = await app.inject({
      method: 'GET',
      url: '/__test/boom',
    });

    expect(response.statusCode).toBe(500);
    expect(typeof response.headers['x-request-id']).toBe('string');

    const rawBody = response.body;
    expect(rawBody).not.toContain('Sensitive internal failure');
    expect(rawBody).not.toContain('/var/secret/db.sql');
    expect(rawBody).not.toContain('Error:');
    expect(rawBody).not.toContain('at ');

    const body = response.json();
    expect(body).toEqual({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
        requestId: response.headers['x-request-id'],
      },
    });
  });

  describe('10. Environment validation rejects malformed and unsafe configuration', () => {
    it('rejects malformed port values', () => {
      expect(() =>
        parseEnv({
          NODE_ENV: 'development',
          APP_ENV: 'local',
          API_PORT: 'not-a-port',
          API_HOST: '127.0.0.1',
          LOG_LEVEL: 'info',
          CORS_ADMIN_ORIGIN: 'http://localhost:3001',
          CORS_PUBLIC_ORIGIN: 'http://localhost:3000',
        })
      ).toThrow(EnvValidationError);

      expect(() =>
        parseEnv({
          NODE_ENV: 'development',
          APP_ENV: 'local',
          API_PORT: '70000',
          API_HOST: '127.0.0.1',
          LOG_LEVEL: 'info',
          CORS_ADMIN_ORIGIN: 'http://localhost:3001',
          CORS_PUBLIC_ORIGIN: 'http://localhost:3000',
        })
      ).toThrow(EnvValidationError);
    });

    it('rejects unsupported log levels', () => {
      expect(() =>
        parseEnv({
          NODE_ENV: 'development',
          APP_ENV: 'local',
          API_PORT: '4000',
          API_HOST: '127.0.0.1',
          LOG_LEVEL: 'verbose',
          CORS_ADMIN_ORIGIN: 'http://localhost:3001',
          CORS_PUBLIC_ORIGIN: 'http://localhost:3000',
        })
      ).toThrow(EnvValidationError);
    });

    it('rejects wildcard origins and origins with path/query suffixes', () => {
      expect(() =>
        parseEnv({
          NODE_ENV: 'development',
          APP_ENV: 'local',
          API_PORT: '4000',
          API_HOST: '127.0.0.1',
          LOG_LEVEL: 'info',
          CORS_ADMIN_ORIGIN: '*',
          CORS_PUBLIC_ORIGIN: 'http://localhost:3000',
        })
      ).toThrow(EnvValidationError);

      expect(() =>
        parseEnv({
          NODE_ENV: 'development',
          APP_ENV: 'local',
          API_PORT: '4000',
          API_HOST: '127.0.0.1',
          LOG_LEVEL: 'info',
          CORS_ADMIN_ORIGIN: 'https://admin.example/extra-path',
          CORS_PUBLIC_ORIGIN: 'http://localhost:3000',
        })
      ).toThrow(EnvValidationError);
    });

    it('refuses silent insecure defaults or plain http origins in production', () => {
      expect(() =>
        parseEnv({
          NODE_ENV: 'production',
          APP_ENV: 'production',
        })
      ).toThrow(EnvValidationError);

      expect(() =>
        parseEnv({
          NODE_ENV: 'production',
          APP_ENV: 'production',
          API_PORT: '4000',
          API_HOST: '0.0.0.0',
          LOG_LEVEL: 'info',
          CORS_ADMIN_ORIGIN: 'http://admin.example',
          CORS_PUBLIC_ORIGIN: 'https://public.example',
        })
      ).toThrow(EnvValidationError);
    });
  });
});
