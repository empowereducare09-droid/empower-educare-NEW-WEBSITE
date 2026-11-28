import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../app.js';
import { EnvValidationError, parseEnv, type ServerEnv } from '../config/env.js';
import {
  buildPoolConfig,
  createDatabaseClient,
  resolvePgSslConfig,
  type DatabaseClient,
} from '../db/client.js';

const LOCAL_ENV_WITH_DB: ServerEnv = parseEnv({
  NODE_ENV: 'test',
  APP_ENV: 'local',
  API_PORT: '4000',
  API_HOST: '127.0.0.1',
  LOG_LEVEL: 'silent',
  CORS_ADMIN_ORIGIN: 'https://admin-test.example',
  CORS_PUBLIC_ORIGIN: 'https://public-test.example',
  DATABASE_URL: 'postgresql://local_dev:local_secret@127.0.0.1:5432/empower_master_admin',
  DATABASE_SSL_MODE: 'disable',
  DATABASE_POOL_MAX: '8',
  DATABASE_IDLE_TIMEOUT_MS: '15000',
  DATABASE_CONNECTION_TIMEOUT_MS: '3000',
  DATABASE_STATEMENT_TIMEOUT_MS: '8000',
});

describe('Admin A1.2 PostgreSQL Foundation', () => {
  const appsToClose: FastifyInstance[] = [];

  afterEach(async () => {
    while (appsToClose.length > 0) {
      const app = appsToClose.pop();
      if (app) {
        await app.close();
      }
    }
  });

  describe('Database Environment Validation (Fail-Closed & Provider-Neutral)', () => {
    it('parses valid PostgreSQL URL, TLS mode, pool max, and timeout configuration', () => {
      expect(LOCAL_ENV_WITH_DB.DATABASE_URL).toContain('/empower_master_admin');
      expect(LOCAL_ENV_WITH_DB.DATABASE_SSL_MODE).toBe('disable');
      expect(LOCAL_ENV_WITH_DB.DATABASE_POOL_MAX).toBe(8);
      expect(LOCAL_ENV_WITH_DB.DATABASE_IDLE_TIMEOUT_MS).toBe(15000);
      expect(LOCAL_ENV_WITH_DB.DATABASE_CONNECTION_TIMEOUT_MS).toBe(3000);
      expect(LOCAL_ENV_WITH_DB.DATABASE_STATEMENT_TIMEOUT_MS).toBe(8000);
    });

    it('fails closed in production and staging when DATABASE_URL is missing or SSL is disabled', () => {
      expect(() =>
        parseEnv({
          NODE_ENV: 'production',
          APP_ENV: 'production',
          API_PORT: '4000',
          API_HOST: '0.0.0.0',
          LOG_LEVEL: 'info',
          CORS_ADMIN_ORIGIN: 'https://admin.example',
          CORS_PUBLIC_ORIGIN: 'https://public.example',
          DATABASE_SSL_MODE: 'verify-full',
          DATABASE_POOL_MAX: '10',
          DATABASE_IDLE_TIMEOUT_MS: '30000',
          DATABASE_CONNECTION_TIMEOUT_MS: '5000',
          DATABASE_STATEMENT_TIMEOUT_MS: '10000',
        })
      ).toThrow(EnvValidationError);

      expect(() =>
        parseEnv({
          NODE_ENV: 'production',
          APP_ENV: 'production',
          API_PORT: '4000',
          API_HOST: '0.0.0.0',
          LOG_LEVEL: 'info',
          CORS_ADMIN_ORIGIN: 'https://admin.example',
          CORS_PUBLIC_ORIGIN: 'https://public.example',
          DATABASE_URL: 'postgresql://user:super_secret_pw@db.example:5432/empower_master_admin',
          DATABASE_SSL_MODE: 'disable',
          DATABASE_POOL_MAX: '10',
          DATABASE_IDLE_TIMEOUT_MS: '30000',
          DATABASE_CONNECTION_TIMEOUT_MS: '5000',
          DATABASE_STATEMENT_TIMEOUT_MS: '10000',
        })
      ).toThrow(EnvValidationError);
    });

    it('rejects non-PostgreSQL protocols, missing DB names, and EDU-OS database targets without leaking secrets', () => {
      const secretToken = 'ULTRA_SECRET_DB_PASS_98765';

      try {
        parseEnv({
          NODE_ENV: 'test',
          APP_ENV: 'local',
          DATABASE_URL: `mysql://admin:${secretToken}@db.example:3306/empower_master_admin`,
        });
        expect.fail('Expected EnvValidationError for mysql:// protocol');
      } catch (err) {
        expect(err).toBeInstanceOf(EnvValidationError);
        expect((err as Error).message).not.toContain(secretToken);
      }

      try {
        parseEnv({
          NODE_ENV: 'test',
          APP_ENV: 'local',
          DATABASE_URL: `postgresql://admin:${secretToken}@db.example:5432/empower_edu_os`,
        });
        expect.fail('Expected EnvValidationError for EDU-OS target');
      } catch (err) {
        expect(err).toBeInstanceOf(EnvValidationError);
        expect((err as Error).message).not.toContain(secretToken);
        expect((err as Error).message).toContain('EMPOWER EDU-OS');
      }
    });

    it('rejects out-of-range pool sizes and timeout settings', () => {
      expect(() =>
        parseEnv({
          NODE_ENV: 'test',
          APP_ENV: 'local',
          DATABASE_POOL_MAX: '0',
        })
      ).toThrow(EnvValidationError);

      expect(() =>
        parseEnv({
          NODE_ENV: 'test',
          APP_ENV: 'local',
          DATABASE_CONNECTION_TIMEOUT_MS: '100',
        })
      ).toThrow(EnvValidationError);
    });
  });

  describe('Pool Configuration & TLS Safeguards', () => {
    it('maps explicit TLS modes accurately', () => {
      expect(resolvePgSslConfig('disable')).toBe(false);
      expect(resolvePgSslConfig('require')).toEqual({ rejectUnauthorized: false });
      expect(resolvePgSslConfig('verify-full')).toEqual({ rejectUnauthorized: true });
    });

    it('builds bounded pool configuration without hardcoding provider details', () => {
      const cfg = buildPoolConfig(LOCAL_ENV_WITH_DB);
      expect(cfg.max).toBe(8);
      expect(cfg.idleTimeoutMillis).toBe(15000);
      expect(cfg.connectionTimeoutMillis).toBe(3000);
      expect(cfg.statement_timeout).toBe(8000);
      expect(cfg.query_timeout).toBe(8000);
      expect(cfg.application_name).toBe('empower-educare-master-admin-api');
    });

    it('handles idempotent close safely and returns safe failure after pool close', async () => {
      const client = createDatabaseClient(LOCAL_ENV_WITH_DB);
      await client.close();
      await client.close(); // Second close must be a safe no-op.

      const health = await client.checkHealth();
      expect(health.ok).toBe(false);
      expect(health.errorCode).toBe('POOL_CLOSED');
    });
  });

  describe('Fastify Database Plugin & Health Readiness Integration', () => {
    it('reuses one shared database handle across health checks and closes pool cleanly on app.close()', async () => {
      const checkHealthSpy = vi.fn().mockResolvedValue({ ok: true, latencyMs: 2 });
      const closeSpy = vi.fn().mockResolvedValue(undefined);

      const mockClient: DatabaseClient = {
        pool: {} as DatabaseClient['pool'],
        db: {} as DatabaseClient['db'],
        checkHealth: checkHealthSpy,
        withTransaction: vi.fn(),
        close: closeSpy,
      };

      const app = await buildApp({
        env: LOCAL_ENV_WITH_DB,
        databaseClient: mockClient,
      });

      expect(app.db.isConfigured).toBe(true);

      const res1 = await app.inject({ method: 'GET', url: '/health/ready' });
      const res2 = await app.inject({ method: 'GET', url: '/health/ready' });

      expect(res1.statusCode).toBe(200);
      expect(res2.statusCode).toBe(200);
      expect(checkHealthSpy).toHaveBeenCalledTimes(2);
      expect(closeSpy).toHaveBeenCalledTimes(0);

      await app.close();
      expect(closeSpy).toHaveBeenCalledTimes(1);
    });

    it('keeps /health/live at 200 while /health/ready returns 503 with zero secret leakage when PostgreSQL is unavailable', async () => {
      const unavailableClient: DatabaseClient = {
        pool: {} as DatabaseClient['pool'],
        db: {} as DatabaseClient['db'],
        async checkHealth() {
          return { ok: false, latencyMs: 12, errorCode: 'ECONNREFUSED' };
        },
        withTransaction: vi.fn(),
        async close() {
          return undefined;
        },
      };

      const app = await buildApp({
        env: LOCAL_ENV_WITH_DB,
        databaseClient: unavailableClient,
      });
      appsToClose.push(app);

      const liveRes = await app.inject({ method: 'GET', url: '/health/live' });
      expect(liveRes.statusCode).toBe(200);
      expect(liveRes.json().status).toBe('ok');

      const readyRes = await app.inject({ method: 'GET', url: '/health/ready' });
      expect(readyRes.statusCode).toBe(503);
      expect(typeof readyRes.headers['x-request-id']).toBe('string');

      const body = readyRes.json();
      expect(body.status).toBe('not_ready');
      expect(body.checks).toEqual({
        application: 'ok',
        database: 'unavailable',
      });
      // Must never expose connection strings, hostnames, passwords, or raw error codes.
      expect(readyRes.body).not.toContain('local_secret');
      expect(readyRes.body).not.toContain('127.0.0.1');
      expect(readyRes.body).not.toContain('ECONNREFUSED');
    });

    it('returns 503 on /health/ready and 200 on /health/live when DATABASE_URL is unconfigured in local mode', async () => {
      const localNoDbEnv = parseEnv({
        NODE_ENV: 'test',
        APP_ENV: 'local',
        LOG_LEVEL: 'silent',
      });

      const app = await buildApp({
        env: localNoDbEnv,
        databaseClient: null,
      });
      appsToClose.push(app);

      const liveRes = await app.inject({ method: 'GET', url: '/health/live' });
      expect(liveRes.statusCode).toBe(200);

      const readyRes = await app.inject({ method: 'GET', url: '/health/ready' });
      expect(readyRes.statusCode).toBe(503);
      expect(readyRes.json().checks).toEqual({
        application: 'ok',
        database: 'not_configured',
      });
    });
  });
});
