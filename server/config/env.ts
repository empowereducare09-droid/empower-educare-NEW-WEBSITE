import { Buffer } from 'node:buffer';
import process from 'node:process';
import { z } from 'zod';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — A1.1 / A1.2 / A1.3 / A1.4 ENVIRONMENT CONFIGURATION
 *
 * Validates all backend runtime, PostgreSQL, Firebase Auth, MFA, Session,
 * Audit IP capture, Trust Proxy, and Rate Limit variables via Zod before the
 * Fastify server starts.
 * - Fails closed in staging and production when required DB, TLS, Firebase, or
 *   MFA encryption configuration is missing or insecure.
 * - Blocks accidental connection to EMPOWER EDU-OS database targets.
 * - Never logs or prints raw environment variable values, private keys, or secrets.
 */

export const ALLOWED_NODE_ENVS = ['development', 'test', 'production'] as const;
export const ALLOWED_APP_ENVS = ['local', 'staging', 'production'] as const;
export const ALLOWED_LOG_LEVELS = [
  'fatal',
  'error',
  'warn',
  'info',
  'debug',
  'trace',
  'silent',
] as const;
export const ALLOWED_DATABASE_SSL_MODES = [
  'disable',
  'require',
  'verify-full',
] as const;

export type NodeEnv = (typeof ALLOWED_NODE_ENVS)[number];
export type AppEnv = (typeof ALLOWED_APP_ENVS)[number];
export type LogLevel = (typeof ALLOWED_LOG_LEVELS)[number];
export type DatabaseSslMode = (typeof ALLOWED_DATABASE_SSL_MODES)[number];

export interface ServerEnv {
  readonly NODE_ENV: NodeEnv;
  readonly APP_ENV: AppEnv;
  readonly API_PORT: number;
  readonly API_HOST: string;
  readonly LOG_LEVEL: LogLevel;
  readonly TRUST_PROXY: boolean;
  readonly CORS_ADMIN_ORIGIN: string;
  readonly CORS_PUBLIC_ORIGIN: string;
  readonly DATABASE_URL: string | null;
  readonly DATABASE_SSL_MODE: DatabaseSslMode;
  readonly DATABASE_POOL_MAX: number;
  readonly DATABASE_IDLE_TIMEOUT_MS: number;
  readonly DATABASE_CONNECTION_TIMEOUT_MS: number;
  readonly DATABASE_STATEMENT_TIMEOUT_MS: number;
  readonly FIREBASE_PROJECT_ID: string | null;
  readonly FIREBASE_CLIENT_EMAIL: string | null;
  readonly FIREBASE_PRIVATE_KEY: string | null;
  readonly MFA_ENCRYPTION_KEY: string | null;
  readonly MFA_ISSUER: string;
  readonly SESSION_IDLE_TIMEOUT_MINUTES: number;
  readonly SESSION_ABSOLUTE_TIMEOUT_HOURS: number;
  readonly AUTH_RATE_LIMIT_MAX: number;
  readonly AUTH_RATE_LIMIT_WINDOW_MS: number;
  readonly MFA_RATE_LIMIT_MAX: number;
  readonly MFA_RATE_LIMIT_WINDOW_MS: number;
  readonly RECOVERY_RATE_LIMIT_MAX: number;
  readonly RECOVERY_RATE_LIMIT_WINDOW_MS: number;
  readonly ADMIN_MUTATION_RATE_LIMIT_MAX: number;
  readonly ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS: number;
  readonly AUDIT_LOG_CAPTURE_IP: boolean;
}

export class EnvValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid backend environment configuration: ${issues.join('; ')}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

type NullableEnvKey =
  | 'DATABASE_URL'
  | 'FIREBASE_PROJECT_ID'
  | 'FIREBASE_CLIENT_EMAIL'
  | 'FIREBASE_PRIVATE_KEY'
  | 'MFA_ENCRYPTION_KEY';

type DefaultedSafePolicyKey =
  | 'TRUST_PROXY'
  | 'MFA_ISSUER'
  | 'SESSION_IDLE_TIMEOUT_MINUTES'
  | 'SESSION_ABSOLUTE_TIMEOUT_HOURS'
  | 'AUTH_RATE_LIMIT_MAX'
  | 'AUTH_RATE_LIMIT_WINDOW_MS'
  | 'MFA_RATE_LIMIT_MAX'
  | 'MFA_RATE_LIMIT_WINDOW_MS'
  | 'RECOVERY_RATE_LIMIT_MAX'
  | 'RECOVERY_RATE_LIMIT_WINDOW_MS'
  | 'ADMIN_MUTATION_RATE_LIMIT_MAX'
  | 'ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS'
  | 'AUDIT_LOG_CAPTURE_IP';

type LocalOnlyDefaultKey = Exclude<
  keyof ServerEnv,
  NullableEnvKey | DefaultedSafePolicyKey
>;

const LOCAL_DEV_DEFAULTS: Readonly<Record<LocalOnlyDefaultKey, string>> =
  Object.freeze({
    NODE_ENV: 'development',
    APP_ENV: 'local',
    API_PORT: '4000',
    API_HOST: '127.0.0.1',
    LOG_LEVEL: 'info',
    CORS_ADMIN_ORIGIN: 'http://localhost:3001',
    CORS_PUBLIC_ORIGIN: 'http://localhost:3000',
    DATABASE_SSL_MODE: 'disable',
    DATABASE_POOL_MAX: '10',
    DATABASE_IDLE_TIMEOUT_MS: '30000',
    DATABASE_CONNECTION_TIMEOUT_MS: '5000',
    DATABASE_STATEMENT_TIMEOUT_MS: '10000',
  });

const SAFE_POLICY_DEFAULTS: Readonly<Record<DefaultedSafePolicyKey, string>> =
  Object.freeze({
    TRUST_PROXY: 'false',
    MFA_ISSUER: 'Empower Educare Master Admin',
    SESSION_IDLE_TIMEOUT_MINUTES: '30',
    SESSION_ABSOLUTE_TIMEOUT_HOURS: '8',
    AUTH_RATE_LIMIT_MAX: '10',
    AUTH_RATE_LIMIT_WINDOW_MS: '60000',
    MFA_RATE_LIMIT_MAX: '5',
    MFA_RATE_LIMIT_WINDOW_MS: '300000',
    RECOVERY_RATE_LIMIT_MAX: '3',
    RECOVERY_RATE_LIMIT_WINDOW_MS: '900000',
    ADMIN_MUTATION_RATE_LIMIT_MAX: '30',
    ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS: '60000',
    AUDIT_LOG_CAPTURE_IP: 'false',
  });

const PROHIBITED_EDU_OS_DB_PATTERN = /(^|[^a-z0-9])edu[_-]?os([^a-z0-9]|$)/i;
const FIREBASE_PROJECT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,62}[a-z0-9]$/;
const HEX_32_BYTES_PATTERN = /^[0-9a-fA-F]{64}$/;

/**
 * Decodes an explicit 32-byte encryption key encoded as 64-char hex or base64.
 * Returns null if invalid length or malformed.
 */
export function decodeSymmetricKey32(rawKey: string): Buffer | null {
  const trimmed = rawKey.trim();
  if (!trimmed) return null;

  if (HEX_32_BYTES_PATTERN.test(trimmed)) {
    const buf = Buffer.from(trimmed, 'hex');
    return buf.length === 32 ? buf : null;
  }

  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed) || trimmed.length < 43) {
    return null;
  }
  const buf = Buffer.from(trimmed, 'base64');
  return buf.length === 32 ? buf : null;
}

function createStrictBooleanSchema(fieldName: string) {
  return z
    .string({ error: `${fieldName} is required` })
    .trim()
    .toLowerCase()
    .refine((value) => value === 'true' || value === 'false', {
      message: `${fieldName} must be "true" or "false"`,
    })
    .transform((value) => value === 'true');
}

function createBoundedIntSchema(
  fieldName: string,
  min: number,
  max: number
) {
  return z
    .string({ error: `${fieldName} is required` })
    .trim()
    .regex(/^\d+$/, `${fieldName} must be a positive integer`)
    .transform((value) => Number.parseInt(value, 10))
    .refine((num) => Number.isInteger(num) && num >= min && num <= max, {
      message: `${fieldName} must be an integer between ${min} and ${max}`,
    });
}

function createOriginSchema(fieldName: string) {
  return z
    .string({ error: `${fieldName} is required` })
    .trim()
    .min(1, `${fieldName} must not be empty`)
    .refine((value) => !value.includes('*'), {
      message: `${fieldName} must not contain wildcard characters`,
    })
    .transform((value, ctx) => {
      let parsed: URL;
      try {
        parsed = new URL(value);
      } catch {
        ctx.addIssue({
          code: 'custom',
          message: `${fieldName} must be a valid http or https origin URL`,
        });
        return z.NEVER;
      }

      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        ctx.addIssue({
          code: 'custom',
          message: `${fieldName} must use http or https protocol`,
        });
        return z.NEVER;
      }

      if (
        (parsed.pathname !== '/' && parsed.pathname !== '') ||
        parsed.search !== '' ||
        parsed.hash !== '' ||
        parsed.username !== '' ||
        parsed.password !== ''
      ) {
        ctx.addIssue({
          code: 'custom',
          message: `${fieldName} must be a bare origin without path, query, hash, or credentials`,
        });
        return z.NEVER;
      }

      return parsed.origin;
    });
}

const databaseUrlSchema = z
  .string()
  .trim()
  .min(1, 'DATABASE_URL must not be empty')
  .transform((value, ctx) => {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      ctx.addIssue({
        code: 'custom',
        message: 'DATABASE_URL must be a valid PostgreSQL connection URL',
      });
      return z.NEVER;
    }

    if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
      ctx.addIssue({
        code: 'custom',
        message: 'DATABASE_URL must use postgresql:// or postgres:// protocol',
      });
      return z.NEVER;
    }

    if (!parsed.hostname) {
      ctx.addIssue({
        code: 'custom',
        message: 'DATABASE_URL must include a database hostname',
      });
      return z.NEVER;
    }

    const dbName = parsed.pathname.replace(/^\/+/, '').trim();
    if (!dbName) {
      ctx.addIssue({
        code: 'custom',
        message: 'DATABASE_URL must specify a target PostgreSQL database name',
      });
      return z.NEVER;
    }

    if (PROHIBITED_EDU_OS_DB_PATTERN.test(dbName)) {
      ctx.addIssue({
        code: 'custom',
        message:
          'DATABASE_URL must target the independent Master Admin database and must not connect to EMPOWER EDU-OS',
      });
      return z.NEVER;
    }

    return value;
  });

const firebaseProjectIdSchema = z
  .string()
  .trim()
  .regex(
    FIREBASE_PROJECT_ID_PATTERN,
    'FIREBASE_PROJECT_ID must be a valid lowercase Firebase project identifier'
  );

const firebaseClientEmailSchema = z
  .string()
  .trim()
  .email('FIREBASE_CLIENT_EMAIL must be a valid service account email address');

const firebasePrivateKeySchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\\n/g, '\n'))
  .refine(
    (value) =>
      value.includes('-----BEGIN PRIVATE KEY-----') &&
      value.includes('-----END PRIVATE KEY-----'),
    {
      message: 'FIREBASE_PRIVATE_KEY must be a valid PEM-formatted private key',
    }
  );

const mfaEncryptionKeySchema = z
  .string()
  .trim()
  .refine((value) => decodeSymmetricKey32(value) !== null, {
    message:
      'MFA_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hex characters or 44-char base64',
  });

const serverEnvSchema = z
  .object({
    NODE_ENV: z.enum(ALLOWED_NODE_ENVS, {
      error: `NODE_ENV must be one of: ${ALLOWED_NODE_ENVS.join(', ')}`,
    }),
    APP_ENV: z.enum(ALLOWED_APP_ENVS, {
      error: `APP_ENV must be one of: ${ALLOWED_APP_ENVS.join(', ')}`,
    }),
    API_PORT: createBoundedIntSchema('API_PORT', 1, 65535),
    API_HOST: z
      .string({ error: 'API_HOST is required' })
      .trim()
      .min(1, 'API_HOST must not be empty')
      .regex(/^[A-Za-z0-9.:-]+$/, 'API_HOST contains invalid characters'),
    LOG_LEVEL: z.enum(ALLOWED_LOG_LEVELS, {
      error: `LOG_LEVEL must be one of: ${ALLOWED_LOG_LEVELS.join(', ')}`,
    }),
    TRUST_PROXY: createStrictBooleanSchema('TRUST_PROXY'),
    CORS_ADMIN_ORIGIN: createOriginSchema('CORS_ADMIN_ORIGIN'),
    CORS_PUBLIC_ORIGIN: createOriginSchema('CORS_PUBLIC_ORIGIN'),
    DATABASE_URL: databaseUrlSchema.nullable(),
    DATABASE_SSL_MODE: z.enum(ALLOWED_DATABASE_SSL_MODES, {
      error: `DATABASE_SSL_MODE must be one of: ${ALLOWED_DATABASE_SSL_MODES.join(', ')}`,
    }),
    DATABASE_POOL_MAX: createBoundedIntSchema('DATABASE_POOL_MAX', 1, 100),
    DATABASE_IDLE_TIMEOUT_MS: createBoundedIntSchema(
      'DATABASE_IDLE_TIMEOUT_MS',
      1000,
      300000
    ),
    DATABASE_CONNECTION_TIMEOUT_MS: createBoundedIntSchema(
      'DATABASE_CONNECTION_TIMEOUT_MS',
      500,
      60000
    ),
    DATABASE_STATEMENT_TIMEOUT_MS: createBoundedIntSchema(
      'DATABASE_STATEMENT_TIMEOUT_MS',
      500,
      120000
    ),
    FIREBASE_PROJECT_ID: firebaseProjectIdSchema.nullable(),
    FIREBASE_CLIENT_EMAIL: firebaseClientEmailSchema.nullable(),
    FIREBASE_PRIVATE_KEY: firebasePrivateKeySchema.nullable(),
    MFA_ENCRYPTION_KEY: mfaEncryptionKeySchema.nullable(),
    MFA_ISSUER: z
      .string()
      .trim()
      .min(2, 'MFA_ISSUER must be at least 2 characters')
      .max(80, 'MFA_ISSUER must be at most 80 characters')
      .regex(/^[A-Za-z0-9 ._-]+$/, 'MFA_ISSUER contains unsupported characters'),
    SESSION_IDLE_TIMEOUT_MINUTES: createBoundedIntSchema(
      'SESSION_IDLE_TIMEOUT_MINUTES',
      5,
      120
    ),
    SESSION_ABSOLUTE_TIMEOUT_HOURS: createBoundedIntSchema(
      'SESSION_ABSOLUTE_TIMEOUT_HOURS',
      1,
      24
    ),
    AUTH_RATE_LIMIT_MAX: createBoundedIntSchema('AUTH_RATE_LIMIT_MAX', 3, 100),
    AUTH_RATE_LIMIT_WINDOW_MS: createBoundedIntSchema(
      'AUTH_RATE_LIMIT_WINDOW_MS',
      1000,
      900000
    ),
    MFA_RATE_LIMIT_MAX: createBoundedIntSchema('MFA_RATE_LIMIT_MAX', 2, 30),
    MFA_RATE_LIMIT_WINDOW_MS: createBoundedIntSchema(
      'MFA_RATE_LIMIT_WINDOW_MS',
      1000,
      900000
    ),
    RECOVERY_RATE_LIMIT_MAX: createBoundedIntSchema(
      'RECOVERY_RATE_LIMIT_MAX',
      2,
      15
    ),
    RECOVERY_RATE_LIMIT_WINDOW_MS: createBoundedIntSchema(
      'RECOVERY_RATE_LIMIT_WINDOW_MS',
      1000,
      3600000
    ),
    ADMIN_MUTATION_RATE_LIMIT_MAX: createBoundedIntSchema(
      'ADMIN_MUTATION_RATE_LIMIT_MAX',
      5,
      300
    ),
    ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS: createBoundedIntSchema(
      'ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS',
      1000,
      900000
    ),
    AUDIT_LOG_CAPTURE_IP: createStrictBooleanSchema('AUDIT_LOG_CAPTURE_IP'),
  })
  .superRefine((data, ctx) => {
    const isStrictDeployedEnv =
      data.NODE_ENV === 'production' ||
      data.APP_ENV === 'production' ||
      data.APP_ENV === 'staging';

    if (
      (data.FIREBASE_CLIENT_EMAIL && !data.FIREBASE_PRIVATE_KEY) ||
      (!data.FIREBASE_CLIENT_EMAIL && data.FIREBASE_PRIVATE_KEY)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['FIREBASE_PRIVATE_KEY'],
        message:
          'FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY must either both be provided or both omitted (for ADC)',
      });
    }

    if (
      (data.FIREBASE_CLIENT_EMAIL || data.FIREBASE_PRIVATE_KEY) &&
      !data.FIREBASE_PROJECT_ID
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['FIREBASE_PROJECT_ID'],
        message:
          'FIREBASE_PROJECT_ID is required when Firebase service account credentials are provided',
      });
    }

    if (isStrictDeployedEnv) {
      if (!data.CORS_ADMIN_ORIGIN.startsWith('https://')) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ADMIN_ORIGIN'],
          message: 'CORS_ADMIN_ORIGIN must use https in staging and production',
        });
      }
      if (!data.CORS_PUBLIC_ORIGIN.startsWith('https://')) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_PUBLIC_ORIGIN'],
          message: 'CORS_PUBLIC_ORIGIN must use https in staging and production',
        });
      }
      if (!data.DATABASE_URL) {
        ctx.addIssue({
          code: 'custom',
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL is required in staging and production',
        });
      }
      if (data.DATABASE_SSL_MODE === 'disable') {
        ctx.addIssue({
          code: 'custom',
          path: ['DATABASE_SSL_MODE'],
          message:
            'DATABASE_SSL_MODE must be require or verify-full in staging and production',
        });
      }
      if (!data.FIREBASE_PROJECT_ID) {
        ctx.addIssue({
          code: 'custom',
          path: ['FIREBASE_PROJECT_ID'],
          message: 'FIREBASE_PROJECT_ID is required in staging and production',
        });
      }
      if (!data.MFA_ENCRYPTION_KEY) {
        ctx.addIssue({
          code: 'custom',
          path: ['MFA_ENCRYPTION_KEY'],
          message: 'MFA_ENCRYPTION_KEY is required in staging and production',
        });
      }
    }

    if (data.NODE_ENV === 'production' && data.APP_ENV === 'local') {
      ctx.addIssue({
        code: 'custom',
        path: ['APP_ENV'],
        message: 'APP_ENV cannot be local when NODE_ENV is production',
      });
    }
  });

/**
 * Parses and validates raw environment input into an immutable typed `ServerEnv`.
 * Documented local-development defaults are applied ONLY when neither NODE_ENV
 * nor APP_ENV indicates staging or production.
 */
export function parseEnv(
  rawEnv: Readonly<Record<string, string | undefined>>
): ServerEnv {
  const rawNodeEnv = rawEnv.NODE_ENV?.trim();
  const rawAppEnv = rawEnv.APP_ENV?.trim();

  const isLocalFallbackAllowed =
    rawNodeEnv !== 'production' &&
    rawAppEnv !== 'production' &&
    rawAppEnv !== 'staging';

  const pickLocal = (key: LocalOnlyDefaultKey): string | undefined => {
    const provided = rawEnv[key];
    if (provided !== undefined && provided.trim() !== '') {
      return provided;
    }
    return isLocalFallbackAllowed ? LOCAL_DEV_DEFAULTS[key] : undefined;
  };

  const pickPolicy = (key: DefaultedSafePolicyKey): string => {
    const provided = rawEnv[key];
    if (provided !== undefined && provided.trim() !== '') {
      return provided;
    }
    return SAFE_POLICY_DEFAULTS[key];
  };

  const pickNullable = (key: NullableEnvKey): string | null => {
    const provided = rawEnv[key]?.trim();
    return provided ? provided : null;
  };

  const candidate = {
    NODE_ENV: pickLocal('NODE_ENV'),
    APP_ENV: pickLocal('APP_ENV'),
    API_PORT: pickLocal('API_PORT'),
    API_HOST: pickLocal('API_HOST'),
    LOG_LEVEL: pickLocal('LOG_LEVEL'),
    TRUST_PROXY: pickPolicy('TRUST_PROXY'),
    CORS_ADMIN_ORIGIN: pickLocal('CORS_ADMIN_ORIGIN'),
    CORS_PUBLIC_ORIGIN: pickLocal('CORS_PUBLIC_ORIGIN'),
    DATABASE_URL: pickNullable('DATABASE_URL'),
    DATABASE_SSL_MODE: pickLocal('DATABASE_SSL_MODE'),
    DATABASE_POOL_MAX: pickLocal('DATABASE_POOL_MAX'),
    DATABASE_IDLE_TIMEOUT_MS: pickLocal('DATABASE_IDLE_TIMEOUT_MS'),
    DATABASE_CONNECTION_TIMEOUT_MS: pickLocal('DATABASE_CONNECTION_TIMEOUT_MS'),
    DATABASE_STATEMENT_TIMEOUT_MS: pickLocal('DATABASE_STATEMENT_TIMEOUT_MS'),
    FIREBASE_PROJECT_ID: pickNullable('FIREBASE_PROJECT_ID'),
    FIREBASE_CLIENT_EMAIL: pickNullable('FIREBASE_CLIENT_EMAIL'),
    FIREBASE_PRIVATE_KEY: pickNullable('FIREBASE_PRIVATE_KEY'),
    MFA_ENCRYPTION_KEY: pickNullable('MFA_ENCRYPTION_KEY'),
    MFA_ISSUER: pickPolicy('MFA_ISSUER'),
    SESSION_IDLE_TIMEOUT_MINUTES: pickPolicy('SESSION_IDLE_TIMEOUT_MINUTES'),
    SESSION_ABSOLUTE_TIMEOUT_HOURS: pickPolicy('SESSION_ABSOLUTE_TIMEOUT_HOURS'),
    AUTH_RATE_LIMIT_MAX: pickPolicy('AUTH_RATE_LIMIT_MAX'),
    AUTH_RATE_LIMIT_WINDOW_MS: pickPolicy('AUTH_RATE_LIMIT_WINDOW_MS'),
    MFA_RATE_LIMIT_MAX: pickPolicy('MFA_RATE_LIMIT_MAX'),
    MFA_RATE_LIMIT_WINDOW_MS: pickPolicy('MFA_RATE_LIMIT_WINDOW_MS'),
    RECOVERY_RATE_LIMIT_MAX: pickPolicy('RECOVERY_RATE_LIMIT_MAX'),
    RECOVERY_RATE_LIMIT_WINDOW_MS: pickPolicy('RECOVERY_RATE_LIMIT_WINDOW_MS'),
    ADMIN_MUTATION_RATE_LIMIT_MAX: pickPolicy('ADMIN_MUTATION_RATE_LIMIT_MAX'),
    ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS: pickPolicy(
      'ADMIN_MUTATION_RATE_LIMIT_WINDOW_MS'
    ),
    AUDIT_LOG_CAPTURE_IP: pickPolicy('AUDIT_LOG_CAPTURE_IP'),
  };

  const result = serverEnvSchema.safeParse(candidate);
  if (!result.success) {
    // Only report variable names and schema rules — never echo raw values or credentials.
    const safeIssues = result.error.issues.map((issue) => {
      const key = issue.path.length > 0 ? issue.path.join('.') : 'env';
      return `${key}: ${issue.message}`;
    });
    throw new EnvValidationError(safeIssues);
  }

  return Object.freeze(result.data);
}

let cachedEnv: ServerEnv | null = null;

/**
 * Loads, validates, and caches the process environment configuration.
 * Fails startup safely via `EnvValidationError` if any required variable is invalid.
 */
export function loadEnv(): ServerEnv {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}
