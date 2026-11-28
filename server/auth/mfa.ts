import { Buffer } from 'node:buffer';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import * as OTPAuth from 'otpauth';
import type { StoredRecoveryCodeHash } from '../db/schema/admin.js';

/**
 * EMPOWER EDUCARE MASTER ADMIN SYSTEM — TOTP MFA & RECOVERY CODES (PHASE A1.3)
 *
 * - RFC 6238-compatible TOTP (SHA-1, 6 digits, 30s period, ±1 step window).
 * - TOTP secrets encrypted at rest using AES-256-GCM with an explicit 32-byte key.
 * - Single-use recovery codes generated via CSPRNG and stored ONLY as keyed
 *   HMAC-SHA256 hashes (never plaintext).
 * - Constant-time comparisons for recovery code verification.
 * - Fails closed whenever the server-side MFA encryption key is unavailable.
 * - Never logs OTP values, raw secrets, or plaintext recovery codes.
 */

const ENCRYPTION_VERSION = 'v1';
const ENCRYPTION_AAD = Buffer.from('empower-educare-master-admin:totp:v1', 'utf8');
const RECOVERY_HKDF_SALT = Buffer.from('ee-master-admin-mfa-recovery-v1', 'utf8');
const RECOVERY_HKDF_INFO = Buffer.from('recovery-code-hmac-key', 'utf8');

// Unambiguous uppercase alphanumeric alphabet (omits 0, O, 1, I, L)
const RECOVERY_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const TOTP_CODE_PATTERN = /^\d{6}$/;

export class MfaConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MfaConfigurationError';
  }
}

export interface TotpEnrollmentMaterial {
  /** Base32 secret shown once during enrollment — never persisted in plaintext. */
  readonly secretBase32: string;
  /** Standard otpauth:// URI for authenticator app QR generation. */
  readonly otpauthUri: string;
  /** AES-256-GCM ciphertext safe to persist in `admin_users.mfa_pending_secret_encrypted`. */
  readonly encryptedSecret: string;
}

export interface RecoveryCodeBundle {
  /** Plaintext single-use recovery codes shown once upon MFA confirmation — never persisted. */
  readonly plaintextCodes: readonly string[];
  /** Hashed single-use recovery code records persisted in PostgreSQL. */
  readonly hashedRecords: StoredRecoveryCodeHash[];
}

function assertValidKey(encryptionKey: Buffer | null): Buffer {
  if (!encryptionKey || encryptionKey.length !== 32) {
    throw new MfaConfigurationError(
      'MFA encryption key is missing or invalid. MFA operations are disabled (fail-closed).'
    );
  }
  return encryptionKey;
}

/**
 * Encrypts a Base32 TOTP secret using AES-256-GCM with a fresh 96-bit random IV.
 */
export function encryptTotpSecret(
  secretBase32: string,
  encryptionKey: Buffer | null
): string {
  const key = assertValidKey(encryptionKey);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(ENCRYPTION_AAD);

  const ciphertext = Buffer.concat([
    cipher.update(secretBase32, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return [
    ENCRYPTION_VERSION,
    iv.toString('base64'),
    authTag.toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
}

/**
 * Decrypts a stored AES-256-GCM TOTP secret payload.
 */
export function decryptTotpSecret(
  encryptedPayload: string,
  encryptionKey: Buffer | null
): string {
  const key = assertValidKey(encryptionKey);
  const parts = encryptedPayload.split(':');
  if (parts.length !== 4 || parts[0] !== ENCRYPTION_VERSION) {
    throw new Error('Unsupported or malformed encrypted TOTP payload.');
  }

  const iv = Buffer.from(parts[1] ?? '', 'base64');
  const authTag = Buffer.from(parts[2] ?? '', 'base64');
  const ciphertext = Buffer.from(parts[3] ?? '', 'base64');

  if (iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
    throw new Error('Malformed encrypted TOTP payload components.');
  }

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(ENCRYPTION_AAD);
  decipher.setAuthTag(authTag);

  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return plaintext.toString('utf8');
}

function buildTotpInstance(options: {
  readonly issuer: string;
  readonly accountEmail: string;
  readonly secretBase32: string;
}): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: options.issuer,
    label: options.accountEmail,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(options.secretBase32),
  });
}

/**
 * Generates fresh 160-bit TOTP enrollment material and encrypts the secret at rest.
 */
export function generateTotpEnrollment(options: {
  readonly issuer: string;
  readonly accountEmail: string;
  readonly encryptionKey: Buffer | null;
}): TotpEnrollmentMaterial {
  const key = assertValidKey(options.encryptionKey);
  // 20 bytes = 160 bits of cryptographic randomness per RFC 4226 / RFC 6238
  const secret = new OTPAuth.Secret({ size: 20 });
  const secretBase32 = secret.base32;

  const totp = buildTotpInstance({
    issuer: options.issuer,
    accountEmail: options.accountEmail,
    secretBase32,
  });

  return {
    secretBase32,
    otpauthUri: totp.toString(),
    encryptedSecret: encryptTotpSecret(secretBase32, key),
  };
}

export const TOTP_PERIOD_SECONDS = 30;

export interface TotpVerificationResult {
  readonly valid: boolean;
  /** Exact matched RFC 6238 30-second time-step counter (never the plaintext 6-digit code). */
  readonly matchedStep: number | null;
}

/**
 * Verifies a 6-digit RFC 6238 TOTP code against an encrypted secret and returns
 * the exact matched 30-second time-step counter for server-side replay protection.
 * Preserves the ±1 step clock-skew window.
 */
export function verifyTotpCodeWithStep(options: {
  readonly encryptedSecret: string;
  readonly encryptionKey: Buffer | null;
  readonly issuer: string;
  readonly accountEmail: string;
  readonly code: string;
  readonly timestampMs?: number;
}): TotpVerificationResult {
  const key = assertValidKey(options.encryptionKey);
  const normalizedCode = options.code.trim();
  if (!TOTP_CODE_PATTERN.test(normalizedCode)) {
    return { valid: false, matchedStep: null };
  }

  let secretBase32: string;
  try {
    secretBase32 = decryptTotpSecret(options.encryptedSecret, key);
  } catch {
    return { valid: false, matchedStep: null };
  }

  const totp = buildTotpInstance({
    issuer: options.issuer,
    accountEmail: options.accountEmail,
    secretBase32,
  });

  const effectiveTimestampMs = options.timestampMs ?? Date.now();
  const delta = totp.validate({
    token: normalizedCode,
    window: 1,
    timestamp: effectiveTimestampMs,
  });

  if (delta === null) {
    return { valid: false, matchedStep: null };
  }

  const currentStep = Math.floor(
    effectiveTimestampMs / (TOTP_PERIOD_SECONDS * 1000)
  );
  return {
    valid: true,
    matchedStep: currentStep + delta,
  };
}

/**
 * Verifies a 6-digit RFC 6238 TOTP code against an encrypted secret.
 */
export function verifyTotpCode(options: {
  readonly encryptedSecret: string;
  readonly encryptionKey: Buffer | null;
  readonly issuer: string;
  readonly accountEmail: string;
  readonly code: string;
  readonly timestampMs?: number;
}): boolean {
  return verifyTotpCodeWithStep(options).valid;
}

/**
 * Helper for generating a valid TOTP token for a given Base32 secret (used in tests).
 */
export function generateTotpTokenForSecret(
  secretBase32: string,
  timestampMs?: number
): string {
  const totp = new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
  return totp.generate({ timestamp: timestampMs });
}

function deriveRecoveryHmacKey(encryptionKey: Buffer): Buffer {
  const derived = hkdfSync(
    'sha256',
    encryptionKey,
    RECOVERY_HKDF_SALT,
    RECOVERY_HKDF_INFO,
    32
  );
  return Buffer.from(derived);
}

function normalizeRecoveryCode(rawCode: string): string {
  return rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Computes a domain-separated keyed HMAC-SHA256 digest of a normalized recovery code.
 */
export function hashRecoveryCode(
  rawCode: string,
  encryptionKey: Buffer | null
): string {
  const key = assertValidKey(encryptionKey);
  const normalized = normalizeRecoveryCode(rawCode);
  const hmacKey = deriveRecoveryHmacKey(key);
  return createHmac('sha256', hmacKey).update(normalized, 'utf8').digest('hex');
}

function generateSingleRecoveryCode(): string {
  // 12 chars from 31-symbol alphabet (~59.4 bits of CSPRNG entropy per code)
  const chars: string[] = [];
  const maxByte = 256 - (256 % RECOVERY_ALPHABET.length);

  while (chars.length < 12) {
    const bytes = randomBytes(16);
    for (const byte of bytes) {
      if (byte < maxByte) {
        const ch = RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length];
        if (ch) {
          chars.push(ch);
          if (chars.length === 12) break;
        }
      }
    }
  }

  return `${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`;
}

/**
 * Generates cryptographically secure single-use recovery codes and their secure hashes.
 */
export function generateRecoveryCodes(options: {
  readonly encryptionKey: Buffer | null;
  readonly count?: number;
}): RecoveryCodeBundle {
  const key = assertValidKey(options.encryptionKey);
  const count = options.count ?? 10;

  const plaintextCodes: string[] = [];
  const hashedRecords: StoredRecoveryCodeHash[] = [];
  const seen = new Set<string>();

  while (plaintextCodes.length < count) {
    const code = generateSingleRecoveryCode();
    if (seen.has(code)) continue;
    seen.add(code);
    plaintextCodes.push(code);
    hashedRecords.push({
      hash: hashRecoveryCode(code, key),
      usedAt: null,
    });
  }

  return { plaintextCodes, hashedRecords };
}

/**
 * Verifies and consumes a single-use recovery code in constant time.
 * Previously used codes are strictly rejected.
 */
export function consumeRecoveryCode(options: {
  readonly submittedCode: string;
  readonly storedHashes: readonly StoredRecoveryCodeHash[];
  readonly encryptionKey: Buffer | null;
  readonly now?: Date;
}): {
  readonly valid: boolean;
  readonly updatedHashes: StoredRecoveryCodeHash[];
} {
  const key = assertValidKey(options.encryptionKey);
  const normalized = normalizeRecoveryCode(options.submittedCode);
  if (normalized.length < 8) {
    return {
      valid: false,
      updatedHashes: options.storedHashes.map((entry) => ({ ...entry })),
    };
  }

  const candidateBuf = Buffer.from(hashRecoveryCode(normalized, key), 'hex');
  let matchedIndex = -1;

  for (let i = 0; i < options.storedHashes.length; i += 1) {
    const entry = options.storedHashes[i];
    if (!entry || entry.usedAt !== null) {
      continue;
    }
    if (!/^[0-9a-f]{64}$/i.test(entry.hash)) {
      continue;
    }
    const storedBuf = Buffer.from(entry.hash, 'hex');
    if (
      storedBuf.length === candidateBuf.length &&
      timingSafeEqual(storedBuf, candidateBuf) &&
      matchedIndex === -1
    ) {
      matchedIndex = i;
    }
  }

  if (matchedIndex === -1) {
    return {
      valid: false,
      updatedHashes: options.storedHashes.map((entry) => ({ ...entry })),
    };
  }

  const usedTimestamp = (options.now ?? new Date()).toISOString();
  const updatedHashes: StoredRecoveryCodeHash[] = options.storedHashes.map(
    (entry, idx) =>
      idx === matchedIndex ? { hash: entry.hash, usedAt: usedTimestamp } : { ...entry }
  );

  return { valid: true, updatedHashes };
}
